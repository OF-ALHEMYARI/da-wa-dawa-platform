// كل تعامل مع Firebase يمر من هنا.
import * as fb from './vendor/firebase.js';
import { firebaseConfig } from './firebase-config.js';
import { buildKey, buildProgram, dayNumber, dayStart, searchKey, sheikhInLecture, uid } from './core.js';
import { defaultPlan, newSection } from './defaults.js';

export const configured = Boolean(firebaseConfig);
export const ALL_PERMS = ['teach', 'content', 'grades', 'contests', 'media', 'remind', 'front', 'settings', 'people'];
let auth, db;

export function init() {
  const app = fb.initializeApp(firebaseConfig);
  auth = fb.getAuth(app);
  auth.languageCode = 'ar';
  db = fb.getFirestore(app);
  if (firebaseConfig.emulators) { // للاختبار المحلي فقط (tests/)
    fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fb.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}

// ==================== الدخول ====================
export const onUser = callback => fb.onAuthStateChanged(auth, callback);
export const signOut = () => fb.signOut(auth);
export function signIn() {
  if (firebaseConfig.emulators) return fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(window.testIdToken));
  const provider = new fb.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return fb.signInWithPopup(auth, provider);
}
// الإيميل وكلمة المرور. لا تقبل القواعد حساباً قبل تفعيل إيميله، والروابط في الرسائل تعيد إلى الموقع
const back = () => ({ url: location.origin + location.pathname });
export const signInEmail = (email, password) => fb.signInWithEmailAndPassword(auth, email, password);
export async function signUpEmail(email, password) {
  const { user } = await fb.createUserWithEmailAndPassword(auth, email, password);
  await sendVerification(user);
}
export const sendVerification = user => fb.sendEmailVerification(user, back());
export const resetPassword = email => fb.sendPasswordResetEmail(auth, email, back());
export async function checkVerified(user) {
  await user.reload();
  if (user.emailVerified) await user.getIdToken(true); // رمز جديد فيه أن الإيميل مفعّل
  return user.emailVerified;
}

// ==================== أدوات ====================
const ref = path => fb.doc(db, path);
const denied = error => error.code === 'permission-denied';
async function get(path) {
  const snap = await fb.getDoc(ref(path));
  return snap.exists() ? snap.data() : null;
}
const getOrNull = path => get(path).catch(e => { if (denied(e)) return null; throw e; });
async function list(name) {
  const snap = await fb.getDocs(fb.collection(db, name));
  return snap.docs.map(d => ({ ...d.data(), id: d.id }));
}
async function commit(fill) {
  const batch = fb.writeBatch(db);
  fill({
    set: (path, data) => batch.set(ref(path), data),
    update: (path, data) => batch.update(ref(path), data),
    delete: path => batch.delete(ref(path))
  });
  await batch.commit();
}

// ==================== الجلسة ====================
export const loadSite = () => get('public/site');
export const loadProgram = () => get('config/program');

export async function loadSession(user) {
  const email = user.email.toLowerCase();
  let [role, student, { signInProvider }] = await Promise.all([get(`roles/${email}`), get(`students/${user.uid}`), user.getIdTokenResult()]);
  // الصلاحيات لمن دخل بحساب Google فقط، كما في القواعد
  const roleNeedsGoogle = Boolean(role) && signInProvider !== 'google.com';
  if (roleNeedsGoogle) role = null;
  if (!role && !roleNeedsGoogle && await claimOwnership(user, email, Boolean(student))) role = await get(`roles/${email}`);
  const [program, account] = await Promise.all([
    getOrNull('config/program'),
    student ? get(`accounts/${user.uid}`) : null
  ]);
  return { user, email, role, roleNeedsGoogle, student: student && { ...student, id: user.uid }, account, program };
}

// أول دخول للمالك: القواعد وحدها تعرف إيميله، فنجرّب قراءة محصورة به ثم ننشئ البيانات الأولى
async function claimOwnership(user, email, registered) {
  const flag = `not_owner_${user.uid}`;
  if (registered && Date.now() - Number(localStorage.getItem(flag)) < 864e5) return false;
  try { await fb.getDocs(fb.collection(db, 'roles')); } catch (e) {
    if (denied(e)) { localStorage.setItem(flag, String(Date.now())); return false; }
    throw e;
  }
  const [site, plan] = await Promise.all([get('public/site'), get('config/plan')]);
  await commit(b => {
    b.set(`roles/${email}`, { name: user.displayName || 'الرئيس', perms: ALL_PERMS, owner: true });
    if (!site) b.set('public/site', { registrationOpen: true, ads: [], outline: outline(defaultPlan) });
    if (!plan) {
      b.set('config/plan', defaultPlan);
      b.set('config/program', { ...buildProgram(defaultPlan, []), portalOpen: false, whatsappUrl: '', notice: null });
    }
  });
  return true;
}
const outline = plan => plan.sections.filter(s => s.state !== 'hidden').map(s => s.title);

// ==================== الطالب ====================
export async function register(user, { name, reminders, track }) {
  const student = { name, track, active: true, answers: {}, essays: {}, lessons: {}, grades: {} };
  await commit(b => {
    b.set(`students/${user.uid}`, student);
    b.set(`accounts/${user.uid}`, { email: user.email, reminders, joined: fb.serverTimestamp() });
  });
}
export const setReminders = (userId, reminders) => fb.updateDoc(ref(`accounts/${userId}`), { reminders });
export const setTrack = (id, track) => fb.updateDoc(ref(`students/${id}`), { track });
// step: الخطوة التي يعدّلها الطالب، وبها تعرف القواعد ما تتحقق منه
export const openLesson = (id, lessonId) => fb.updateDoc(ref(`students/${id}`), { step: lessonId, [`opened.${lessonId}`]: fb.serverTimestamp() });
export const finishStep = (id, stepId) => fb.updateDoc(ref(`students/${id}`), { step: stepId, [`lessons.${stepId}`]: true });
// من الإدارة: إكمال خطوة عن الطالب، أو إلغاء إكمالها فيعيد فتحها من جديد
export function setStep(student, stepId, done) {
  if (done) return fb.updateDoc(ref(`students/${student.id}`), { [`lessons.${stepId}`]: true });
  const { [stepId]: _, ...opened } = student.opened || {};
  return fb.updateDoc(ref(`students/${student.id}`), { [`lessons.${stepId}`]: false, opened });
}

// دخول الطالب ووقته (assets/activity.js)
const readActivity = a => a && { ...a, last: a.last.toMillis() };
export const loadActivity = async id => readActivity(await get(`activity/${id}`));
export function saveActivity(id, { key, next, isFirst, isNewDay }) {
  const last = fb.serverTimestamp(), day = { ...next, first: last };
  if (isFirst) return fb.setDoc(ref(`activity/${id}`), { last, days: { [key]: day } });
  return fb.updateDoc(ref(`activity/${id}`), isNewDay ? { last, [`days.${key}`]: day } : { last, [`days.${key}.n`]: next.n, [`days.${key}.m`]: next.m });
}

// answers: رقم الخيار للاختيارات، ونص للإجابة النصية
export async function submitLecture(student, lecture, answers) {
  const mcq = Object.fromEntries(lecture.mcqIds.map(id => [id, answers[id]]));
  const essays = Object.fromEntries(lecture.essayIds.map(id => [id, uid('essay')]));
  await commit(b => {
    b.update(`students/${student.id}`, {
      last: lecture.id,
      [`answers.${lecture.id}`]: mcq,
      [`times.${lecture.id}`]: fb.serverTimestamp(),
      ...Object.fromEntries(Object.entries(essays).map(([q, id]) => [`essays.${q}`, id]))
    });
    for (const [questionId, id] of Object.entries(essays)) {
      b.set(`essays/${id}`, { lectureId: lecture.id, questionId, text: answers[questionId], status: 'pending', score: null });
    }
  });
}

// مفاتيح الإجابة للمحاضرات التي أجاب عنها الطالب، وتُحفظ محلياً لتقليل القراءة
export async function loadStudentKeys(program, student) {
  const ids = Object.keys(student.answers).filter(id => program.lectures[id]?.mcqIds.length);
  return Object.fromEntries(await Promise.all(ids.map(async id => {
    const cacheKey = `key_${id}_${program.lectures[id].rev}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) return [id, JSON.parse(cached)];
    const key = (await get(`keys/${id}`))?.answers || {};
    localStorage.setItem(cacheKey, JSON.stringify(key));
    return [id, key];
  })));
}

// ==================== لوحة الإدارة ====================
export const loaders = {
  plan: () => get('config/plan'),
  lectures: () => list('lectures'),
  students: () => list('students'),
  essays: () => list('essays'),
  accounts: () => list('accounts'),
  roles: () => list('roles'),
  activity: async () => new Map((await list('activity')).map(a => [a.id, readActivity(a)])),
  ads: async () => (await list('ads')).sort((a, b) => a.order - b.order)
};

// أعداد الصفحة الرئيسية تُطلب من الخادم مباشرة، فلا تُقرأ بيانات كل الطلاب لعرض رقم
const count = async (name, ...filter) => (await fb.getCount(fb.query(fb.collection(db, name), ...filter))).data().count;
export async function loadCounts({ students, essays }) {
  const [total, today, graded, pending] = await Promise.all([
    students && count('students'), students && count('activity', fb.where('last', '>=', new Date(dayStart(dayNumber(Date.now()))))),
    essays && count('essays', fb.where('status', '==', 'graded')), essays && count('essays', fb.where('status', '==', 'pending'))]);
  return { total, today, graded, pending };
}

const stop = message => { throw Object.assign(new Error(message), { userMessage: message }); };
// أي تغيير في المحتوى يبدأ من أحدث نسخة في الخادم، ثم يعيد نشر ما يراه الطلاب في العملية نفسها
export async function changeContent(change) {
  const [plan, lectures] = await Promise.all([loaders.plan(), loaders.lectures()]);
  const writes = [];
  const next = change(plan, lectures, writes) || lectures;
  await commit(b => {
    writes.forEach(([op, ...args]) => b[op](...args));
    b.set('config/plan', plan);
    b.update('config/program', buildProgram(plan, next));
    b.update('public/site', { outline: outline(plan) });
  });
  return { plan, lectures: next };
}
// patch: ما تغيّر فقط، فلا يمحو حفظ الدروس عنوان القسم ولا العكس
export const saveSection = (id, patch) => changeContent(plan => {
  plan.sections = plan.sections.map(s => (s.id === id ? { ...s, ...patch } : s));
});
// files: لكل درس ملف صفحاته الجديد
export const setLessonFiles = files => changeContent(plan => {
  for (const lesson of plan.sections.flatMap(s => s.lessons)) if (files.has(lesson.id)) lesson.file = files.get(lesson.id);
});
export const addSection = (id, patch) => changeContent(plan => { plan.sections.push({ ...newSection(id), ...patch }); });
// درس واحد: يُحفظ في مكانه، أو يُنقل إلى دورة أخرى، أو يُضاف إلى آخرها
export const saveLesson = (sectionId, lesson) => changeContent(plan => {
  const target = plan.sections.find(s => s.id === sectionId) || stop('حُذفت هذه الدورة. حدّث الصفحة');
  const at = target.lessons.findIndex(l => l.id === lesson.id);
  for (const s of plan.sections) if (s !== target) s.lessons = s.lessons.filter(l => l.id !== lesson.id);
  if (at < 0) target.lessons.push(lesson); else target.lessons[at] = lesson;
});
export const deleteLesson = id => changeContent(plan => { for (const s of plan.sections) s.lessons = s.lessons.filter(l => l.id !== id); });
// بيانات الشيخ في الدليل وفي كل محاضراته معاً. key: مفتاح اسمه قبل التعديل، أو فارغ لشيخ جديد
export const saveSheikh = (key, sheikh) => changeContent((plan, lectures, writes) => {
  const newKey = searchKey(sheikh.name), list = plan.sheikhs || [];
  if (newKey !== key && (list.some(s => searchKey(s.name) === newKey) || lectures.some(l => searchKey(l.sheikhName) === newKey))) stop('يوجد شيخ بهذا الاسم');
  const old = list.findIndex(s => searchKey(s.name) === key);
  plan.sheikhs = old < 0 ? [...list, sheikh] : list.map((x, i) => (i === old ? sheikh : x));
  return lectures.map(l => {
    if (!key || searchKey(l.sheikhName) !== key) return l;
    const next = { ...l, ...sheikhInLecture(sheikh) };
    writes.push(['set', `lectures/${l.id}`, next]);
    return next;
  });
});
export const deleteSheikh = key => changeContent(plan => { plan.sheikhs = (plan.sheikhs || []).filter(s => searchKey(s.name) !== key); });
export const moveSectionUp = id => changeContent(plan => {
  const i = plan.sections.findIndex(s => s.id === id);
  if (i > 0) plan.sections.splice(i - 1, 2, plan.sections[i], plan.sections[i - 1]);
});
export const deleteSection = id => changeContent((plan, lectures) => {
  if (lectures.some(l => l.sectionId === id)) stop('في هذه الدورة محاضرات. احذفها أو انقلها إلى دورة أخرى أولاً');
  if (plan.sections.length === 1) stop('يجب أن تبقى دورة واحدة على الأقل');
  plan.sections = plan.sections.filter(s => s.id !== id);
});
export const setPublished = (id, published) => changeContent((plan, lectures, writes) => {
  const next = lectures.map(l => (l.id === id ? { ...l, published, rev: (l.rev || 0) + 1 } : l));
  const lec = next.find(l => l.id === id);
  writes.push(['set', `lectures/${id}`, lec]);
  if (published) writes.push(['set', `keys/${id}`, { answers: buildKey(lec) }]);
  return next;
});
export const deleteLecture = id => changeContent((plan, lectures, writes) => {
  writes.push(['delete', `lectures/${id}`], ['delete', `keys/${id}`]);
  return lectures.filter(l => l.id !== id);
});
// تعديل محاضرة منشورة: تصل إلى الطلاب فور الحفظ
export const updatePublished = lecture => changeContent((plan, lectures, writes) => {
  if (!lectures.some(l => l.id === lecture.id)) stop('حُذفت هذه المحاضرة. حدّث الصفحة');
  const next = lectures.map(l => (l.id === lecture.id ? { ...lecture, by: l.by, published: l.published, rev: (l.rev || 0) + 1 } : l));
  writes.push(['set', `lectures/${lecture.id}`, next.find(l => l.id === lecture.id)], ['set', `keys/${lecture.id}`, { answers: buildKey(lecture) }]);
  return next;
});
// حفظ محاضرة غير منشورة
export const saveLecture = (lecture, by) => fb.setDoc(ref(`lectures/${lecture.id}`), { ...lecture, by, published: false, rev: lecture.rev || 0 });

export const gradeEssay = (id, score) => fb.updateDoc(ref(`essays/${id}`), { score, status: 'graded' });
// إعادة إجابة إلى الشيخ، ولو سبق اعتمادها: تُسحب درجتها من الطالب حتى تُعتمد من جديد
export const returnEssay = (essay, student) => commit(b => {
  b.update(`essays/${essay.id}`, { status: 'pending' });
  if (essay.questionId in student.grades) {
    const { [essay.questionId]: _, ...grades } = student.grades;
    b.update(`students/${student.id}`, { grades });
  }
});
export const approveEssay = (essay, student) => commit(b => {
  b.update(`essays/${essay.id}`, { status: 'approved' });
  b.update(`students/${student.id}`, { [`grades.${essay.questionId}`]: essay.score });
});

export const saveContests = contests => fb.updateDoc(ref('config/program'), { contests });
export const setNotice = text => fb.updateDoc(ref('config/program'), { notice: text ? { text, at: Date.now() } : null });

// الإعلانات: النص في public/site ليقرأه الزائر مرة واحدة، والصورة في ads
export const saveAds = (ads, changed = [], deletedId = '') => commit(b => {
  changed.forEach(({ id, ...data }) => b.set(`ads/${id}`, data));
  if (deletedId) b.delete(`ads/${deletedId}`);
  b.update('public/site', {
    ads: ads.filter(a => a.visible).map(({ id, title, text, link, version, image }) => ({ id, title, text, link, version, hasImage: Boolean(image) }))
  });
});
export async function loadAdImage(ad) {
  const cacheKey = `ad_${ad.id}_${ad.version}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) return cached;
  const image = (await getOrNull(`ads/${ad.id}`))?.image || '';
  try { sessionStorage.setItem(cacheKey, image); } catch { /* المساحة ممتلئة: نعرض الصورة بلا حفظ */ }
  return image;
}

// ==================== ملفات صفحات الكتاب ====================
const PART = 900000;
export async function uploadFile(bytes, name) {
  const id = uid('file');
  const parts = Math.ceil(bytes.length / PART);
  for (let i = 0; i < parts; i++) {
    await fb.setDoc(ref(`files/${id}/parts/${i}`), { data: fb.Bytes.fromUint8Array(bytes.subarray(i * PART, (i + 1) * PART)) });
  }
  const meta = { name, size: bytes.length, parts };
  await fb.setDoc(ref(`files/${id}`), meta);
  return { id, ...meta };
}
export async function downloadFile(file) {
  const parts = await Promise.all(Array.from({ length: file.parts }, (_, i) => get(`files/${file.id}/parts/${i}`)));
  return new Blob(parts.map(p => p.data.toUint8Array()), { type: 'application/pdf' });
}

// ==================== المالك ====================
export const saveRole = ({ email, name, title, perms, by }) => fb.setDoc(ref(`roles/${email}`), { name, title: title || '', perms, ...(by && { by }) });
// طلبات إضافة الأشخاص: من له صلاحية people يرسل، والمالك وحده يوافق أو يرفض
export async function loadRequests(by) {
  const snap = await fb.getDocs(fb.query(fb.collection(db, 'requests'), by ? fb.where('by', '==', by) : fb.where('status', '==', 'pending')));
  return snap.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => b.at.toMillis() - a.at.toMillis());
}
export const sendRequest = person =>
  fb.setDoc(ref(`requests/${uid('req')}`), { ...person, status: 'pending', at: fb.serverTimestamp() });
export const approveRequest = ({ id, email, name, title, perms, by }) => commit(b => {
  b.set(`roles/${email}`, { name, title: title || '', perms, by });
  b.update(`requests/${id}`, { status: 'approved' });
});
export const rejectRequest = id => fb.updateDoc(ref(`requests/${id}`), { status: 'rejected' });
export const deleteRole = email => fb.deleteDoc(ref(`roles/${email}`));
export const renameStudent = (id, name) => fb.updateDoc(ref(`students/${id}`), { name });
export const setFront = front => fb.updateDoc(ref('public/site'), front);
export const setActive = (id, active) => fb.updateDoc(ref(`students/${id}`), { active });
export const deleteStudent = student => commit(b => {
  b.delete(`students/${student.id}`);
  b.delete(`accounts/${student.id}`);
  b.delete(`activity/${student.id}`);
  Object.values(student.essays).forEach(id => b.delete(`essays/${id}`));
});
export const setSettings = ({ registrationOpen, portalOpen, whatsappUrl, lessonMinutes }) => commit(b => {
  b.update('public/site', { registrationOpen });
  b.update('config/program', { portalOpen, whatsappUrl, lessonMinutes });
});
export async function exportAll() {
  const names = ['students', 'accounts', 'activity', 'essays', 'lectures', 'keys', 'roles', 'requests', 'ads'];
  const [site, plan, program, ...lists] = await Promise.all([
    get('public/site'), get('config/plan'), get('config/program'), ...names.map(list)]);
  return { exportedAt: new Date().toISOString(), site, plan, program, ...Object.fromEntries(names.map((n, i) => [n, lists[i]])) };
}
