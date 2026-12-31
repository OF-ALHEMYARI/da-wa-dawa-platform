// التشغيل: npm run test:rules
import test, { after, before, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

let env;
const OWNER = 'owner@test.com';
const user = (uid, email = `${uid}@test.com`, verified = true, provider = 'google.com') =>
  env.authenticatedContext(uid, { email, email_verified: verified, firebase: { sign_in_provider: provider } }).firestore();
const owner = () => user('owner', OWNER);
const anon = () => env.unauthenticatedContext().firestore();
const ok = assertSucceeds, no = assertFails;
const blank = { name: 'زيد', active: true, answers: {}, essays: {}, lessons: {}, grades: {} };

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dawa', firestore: {
    host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8').replace("== 'OWNER_EMAIL'", `== '${OWNER}'`) } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    const put = (path, data) => setDoc(doc(d, path), data);
    const lec = open => ({ open, mcqIds: ['q1'], essayIds: ['q2'], questions: [] });
    await put('public/site', { registrationOpen: true, ads: [], outline: [] });
    await put('config/plan', { sections: [] });
    await put('config/program', { portalOpen: true, sections: [], lectures: { L: lec(true), done: lec(false) }, notice: null, whatsappUrl: '' });
    await put('keys/L', { answers: { q1: 1 } });
    await put('lectures/L', { published: true, by: 'teach@test.com' });
    await put('ads/on', { visible: true }); await put('ads/off', { visible: false });
    await put('students/s1', blank); await put('accounts/s1', { email: 's1@test.com', reminders: true });
    await put('students/s2', blank); await put('accounts/s2', { email: 's2@test.com', reminders: true });
    for (const p of ['admin', 'teach', 'content', 'grades', 'contests', 'media', 'remind', 'front', 'settings', 'people']) await put(`roles/${p}@test.com`, { name: p, perms: [p] });
  });
});
const submit = (db, uid, { lecture = 'L', answers = { q1: 0 }, essayId = 'e1', extra = {}, essay = {} } = {}) => {
  const b = writeBatch(db);
  b.update(doc(db, `students/${uid}`), { last: lecture, [`answers.${lecture}`]: answers, 'essays.q2': essayId, ...extra });
  b.set(doc(db, `essays/${essayId}`), { lectureId: lecture, questionId: 'q2', text: 'نص', status: 'pending', score: null, ...essay });
  return b.commit();
};
const join = (db, uid, student = {}, account = {}) => {
  const b = writeBatch(db);
  b.set(doc(db, `students/${uid}`), { ...blank, ...student });
  b.set(doc(db, `accounts/${uid}`), { email: `${uid}@test.com`, reminders: true, joined: serverTimestamp(), ...account });
  return b.commit();
};

test('الزائر: الواجهة والإعلانات الظاهرة فقط', async () => {
  const d = anon();
  await ok(getDoc(doc(d, 'public/site'))); await ok(getDoc(doc(d, 'ads/on')));
  for (const p of ['ads/off', 'config/program', 'config/plan', 'students/s1', 'accounts/s1', 'lectures/L', 'keys/L', 'files/x']) await no(getDoc(doc(d, p)));
  await no(setDoc(doc(d, 'public/site'), {}));
});

test('التسجيل: ببياناته هو فقط، ويتوقف عند إغلاقه', async () => {
  await ok(join(user('n1'), 'n1'));
  await no(join(user('n2'), 'n3'));
  await no(join(user('n2'), 'n2', { grades: { q: 100 } }));
  await no(join(user('n2'), 'n2', {}, { email: 'fake@test.com' }));
  await no(join(user('n2', 'n2@test.com', false), 'n2'));
  await no(setDoc(doc(user('n2'), 'students/n2'), blank)); // بلا حساب
  await updateDoc(doc(owner(), 'public/site'), { registrationOpen: false });
  await no(join(user('n2'), 'n2'));
});

test('كلمة المرور: تكفي الطالب بعد تفعيل إيميله، ولا تفتح صلاحيات المالك ولا المصرح لهم', async () => {
  const by = (uid, email, verified = true) => user(uid, email, verified, 'password');
  await no(join(by('n1', 'n1@test.com', false), 'n1'));
  await ok(join(by('n1', 'n1@test.com'), 'n1')); await ok(getDoc(doc(by('n1', 'n1@test.com'), 'config/program')));
  await no(getDocs(collection(by('x', OWNER), 'roles'))); await no(getDocs(collection(by('x', OWNER), 'accounts')));
  await no(getDoc(doc(by('a', 'admin@test.com'), 'config/plan'))); await no(getDocs(collection(by('g', 'grades@test.com'), 'students')));
  await ok(getDoc(doc(by('g', 'grades@test.com'), 'roles/grades@test.com'))); // ليعرف أن عليه الدخول بحساب Google
});

test('الطالب لا يقرأ غيره ولا يمنح نفسه درجة أو صلاحية', async () => {
  const d = user('s1');
  await ok(getDoc(doc(d, 'students/s1'))); await ok(getDoc(doc(d, 'config/program')));
  for (const p of ['students/s2', 'accounts/s2', 'config/plan', 'lectures/L', 'essays/x', 'roles/grades@test.com']) await no(getDoc(doc(d, p)));
  for (const c of ['students', 'accounts', 'roles', 'essays', 'lectures', 'keys', 'ads']) await no(getDocs(collection(d, c)));
  await no(updateDoc(doc(d, 'students/s1'), { 'grades.q2': 100 }));
  await no(updateDoc(doc(d, 'students/s1'), { active: true, name: 'آخر' }));
  await no(setDoc(doc(d, 'roles/s1@test.com'), { name: 'x', perms: ['content'] }));
  await no(updateDoc(doc(d, 'config/program'), { portalOpen: false }));
  await ok(updateDoc(doc(d, 'students/s1'), { 'lessons.on-1': true }));
  await ok(updateDoc(doc(d, 'accounts/s1'), { reminders: false }));
  await no(updateDoc(doc(d, 'accounts/s1'), { email: 'z@test.com' }));
});

test('الإجابات: مرة واحدة، والمفتاح بعدها فقط', async () => {
  const d = user('s1');
  await no(getDoc(doc(d, 'keys/L')));
  await no(submit(d, 's1', { lecture: 'done' }));
  await no(submit(d, 's1', { lecture: 'ghost' }));
  await no(submit(d, 's1', { answers: {} }));
  await no(submit(d, 's1', { answers: { q1: 0, qx: 1 } }));
  await no(submit(d, 's1', { extra: { 'grades.q2': 100 } }));
  await no(submit(d, 's1', { essay: { status: 'approved', score: 100 } }));
  await no(submit(d, 's1', { essay: { student: 's1' } })); // لا تُكتب هوية الطالب في الإجابة
  await no(submit(d, 's2'));
  await ok(submit(d, 's1'));
  await ok(getDoc(doc(d, 'keys/L')));
  await no(submit(d, 's1', { answers: { q1: 1 }, essayId: 'e2' }));
  await no(updateDoc(doc(d, 'students/s1'), { 'answers.L.q1': 1, last: 'L' }));
  await no(setDoc(doc(d, 'essays/e9'), { lectureId: 'L', questionId: 'q2', text: 'x', status: 'pending', score: null }));
  await no(updateDoc(doc(d, 'essays/e1'), { score: 100 }));
});

test('إخفاء صفحة الطلاب والإيقاف يمنعان فعلاً', async () => {
  await ok(updateDoc(doc(owner(), 'config/program'), { portalOpen: false }));
  await no(getDoc(doc(user('s1'), 'config/program')));
  await no(submit(user('s1'), 's1'));
  await ok(getDoc(doc(user('t', 'teach@test.com'), 'config/program')));
  await ok(updateDoc(doc(owner(), 'config/program'), { portalOpen: true }));
  await ok(updateDoc(doc(owner(), 'students/s1'), { active: false }));
  await no(submit(user('s1'), 's1'));
});

test('الشيخ: يصحح بلا أسماء ولا ينشر', async () => {
  const d = user('t', 'teach@test.com');
  await submit(user('s1'), 's1');
  await ok(getDocs(collection(d, 'essays')));
  await no(getDocs(collection(d, 'students'))); await no(getDoc(doc(d, 'students/s1'))); await no(getDocs(collection(d, 'accounts')));
  await no(updateDoc(doc(d, 'essays/e1'), { score: 101, status: 'graded' }));
  await no(updateDoc(doc(d, 'essays/e1'), { score: 90, status: 'approved' }));
  await ok(updateDoc(doc(d, 'essays/e1'), { score: 90, status: 'graded' }));
  await ok(setDoc(doc(d, 'lectures/new'), { published: false, by: 'teach@test.com' }));
  await no(setDoc(doc(d, 'lectures/new2'), { published: true, by: 'teach@test.com' }));
  await no(setDoc(doc(d, 'lectures/L'), { published: false, by: 'teach@test.com' }));
  await no(updateDoc(doc(d, 'config/program'), { lectures: {} }));
});

test('كل صلاحية محصورة في عملها، ولا أحد غير المالك يقرأ الحسابات أو يمنح صلاحيات', async () => {
  const as = p => user(p, `${p}@test.com`);
  for (const p of ['teach', 'content', 'grades', 'media', 'remind']) {
    await no(getDocs(collection(as(p), 'accounts'))); await no(getDoc(doc(as(p), 'accounts/s1')));
    await no(getDocs(collection(as(p), 'roles')));
    await no(setDoc(doc(as(p), `roles/${p}@test.com`), { name: p, perms: ['content', 'grades'] }));
    await no(updateDoc(doc(as(p), 'config/program'), { portalOpen: false }));
    await no(updateDoc(doc(as(p), 'public/site'), { registrationOpen: false }));
    await no(updateDoc(doc(as(p), 'public/site'), { texts: { title: 'x' }, logo: '' }));
    await no(deleteDoc(doc(as(p), 'students/s1'))); await no(updateDoc(doc(as(p), 'students/s1'), { name: 'اسم آخر' }));
  }
  const ad = { title: 'ع', text: '', link: '', image: '', visible: true, order: 1, version: 1 };
  await ok(setDoc(doc(as('media'), 'ads/n'), ad)); await ok(updateDoc(doc(as('media'), 'public/site'), { ads: [{ id: 'n' }] }));
  await no(setDoc(doc(as('media'), 'ads/n'), { ...ad, link: 'javascript:alert(1)' }));
  await no(setDoc(doc(as('grades'), 'ads/n2'), ad)); await no(updateDoc(doc(as('media'), 'config/program'), { notice: { text: 'x' } }));
  await ok(updateDoc(doc(as('remind'), 'config/program'), { notice: { text: 'x', at: 1 } })); await ok(updateDoc(doc(as('remind'), 'config/program'), { notice: null }));
  await ok(updateDoc(doc(as('grades'), 'students/s1'), { 'grades.q2': 80 })); await ok(updateDoc(doc(as('grades'), 'students/s1'), { grades: {} })); await no(updateDoc(doc(as('grades'), 'students/s1'), { 'answers.L': {} }));
  await ok(updateDoc(doc(as('content'), 'config/program'), { sections: [], lectures: {} })); await ok(setDoc(doc(as('content'), 'keys/L'), { answers: {} }));
  await no(getDocs(collection(as('content'), 'students')));
});

test('المالك: كل شيء، ولا يُصنع مالك آخر', async () => {
  const d = owner();
  for (const c of ['students', 'accounts', 'essays', 'lectures', 'keys', 'roles', 'ads', 'files']) await ok(getDocs(collection(d, c)));
  await ok(setDoc(doc(d, `roles/${OWNER}`), { name: 'م', perms: ['teach', 'content', 'grades', 'media', 'remind'], owner: true }));
  await ok(updateDoc(doc(d, 'public/site'), { texts: { title: 'x' }, logo: '', hideBook: false })); await ok(updateDoc(doc(d, 'students/s1'), { name: 'اسم آخر' }));
  await no(setDoc(doc(d, 'roles/a@test.com'), { name: 'م', perms: [], owner: true }));
  await no(setDoc(doc(d, 'roles/A@test.com'), { name: 'م', perms: [] }));
  await ok(setDoc(doc(d, 'roles/a@test.com'), { name: 'م', perms: ['media'] }));
  await no(getDocs(collection(user('fake', OWNER, false), 'accounts'))); // إيميل غير موثق
});

const request = (by, extra = {}) => ({ name: 'خالد', email: 'new@test.com', perms: ['teach'], by, status: 'pending', at: serverTimestamp(), ...extra });

test('الصلاحيات الكاملة: كل الإدارة، بلا حسابات ولا منح صلاحيات ولا إزالة', async () => {
  const d = user('admin');
  for (const c of ['students', 'essays', 'lectures', 'keys', 'ads']) await ok(getDocs(collection(d, c)));
  await ok(updateDoc(doc(d, 'public/site'), { registrationOpen: false })); await ok(updateDoc(doc(d, 'public/site'), { texts: { title: 'x' }, logo: '', hideBook: true }));
  await ok(updateDoc(doc(d, 'config/program'), { portalOpen: false, whatsappUrl: '' }));
  await ok(updateDoc(doc(d, 'config/program'), { sections: [], lectures: {} })); await ok(updateDoc(doc(d, 'config/program'), { notice: null }));
  for (const c of ['accounts', 'roles', 'files', 'requests']) await no(getDocs(collection(d, c)));
  await no(getDoc(doc(d, 'accounts/s1'))); await no(deleteDoc(doc(d, 'students/s1'))); await no(updateDoc(doc(d, 'students/s1'), { active: false }));
  await no(setDoc(doc(d, 'roles/new@test.com'), { name: 'x', perms: ['teach'] })); await no(deleteDoc(doc(d, 'roles/teach@test.com')));
  await no(setDoc(doc(d, 'roles/admin@test.com'), { name: 'x', perms: ['admin'], owner: true }));
});

test('كل صلاحية تفتح بابها وحده', async () => {
  let n = 0; // قيمة جديدة في كل مرة، فالكتابة بلا تغيير مسموحة ولا أثر لها
  const writes = {
    front: d => updateDoc(doc(d, 'public/site'), { texts: { title: `${n++}` } }),
    settings: async d => { await updateDoc(doc(d, 'public/site'), { registrationOpen: n++ }); await updateDoc(doc(d, 'config/program'), { whatsappUrl: `${n++}` }); },
    contests: d => updateDoc(doc(d, 'config/program'), { contests: [{ id: n++ }] }),
    people: d => setDoc(doc(d, `requests/${n++}`), { ...request(''), title: 'شيخ', by: d.by }),
    remind: d => updateDoc(doc(d, 'config/program'), { notice: { text: `${n++}` } }),
    media: d => updateDoc(doc(d, 'public/site'), { ads: [n++] }),
    grades: d => updateDoc(doc(d, 'students/s1'), { grades: { q2: n++ } })
  };
  for (const who of Object.keys(writes)) for (const what of Object.keys(writes)) {
    const d = user(who); d.by = `${who}@test.com`;
    await (who === what ? ok : no)(writes[what](d));
  }
  for (const p of ['grades', 'contests']) for (const c of ['students', 'activity', 'keys']) await ok(getDocs(collection(user(p), c)));
  for (const p of ['front', 'settings', 'people', 'media', 'remind', 'teach']) for (const c of ['students', 'activity', 'accounts']) await no(getDocs(collection(user(p), c)));
});

test('المسار: يختاره الطالب من القائمة، ووقت الإجابة من الخادم', async () => {
  await no(join(user('n1'), 'n1', { track: 'x' })); await ok(join(user('n1'), 'n1', { track: 'online' }));
  const d = user('s1');
  await ok(updateDoc(doc(d, 'students/s1'), { track: 'inPerson' })); await no(updateDoc(doc(d, 'students/s1'), { track: 'all' }));
  await no(updateDoc(doc(d, 'students/s2'), { track: 'online' })); await no(updateDoc(doc(user('grades'), 'students/s1'), { track: 'all' }));
  await no(submit(d, 's1', { extra: { 'times.L': new Date(0) } })); await no(submit(d, 's1', { extra: { 'times.other': serverTimestamp() } }));
  await ok(submit(d, 's1', { extra: { 'times.L': serverTimestamp() } }));
});

test('الدخول والوقت: لليوم الحالي فقط، ولا يزيد على الوقت الفعلي', async () => {
  const day = String(Math.floor((Date.now() + 108e5) / 864e5)), other = String(day - 1);
  const put = (d, uid, today, extra = {}) => setDoc(doc(d, `activity/${uid}`), { last: serverTimestamp(), days: { [day]: { n: 1, m: 0, first: serverTimestamp(), ...today } }, ...extra });
  const change = (d, fields) => updateDoc(doc(d, 'activity/s1'), { last: serverTimestamp(), ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k.startsWith('days') ? k : `days.${day}.${k}`, v])) });
  const d = user('s1');
  await no(put(d, 's2')); await no(put(user('ghost'), 'ghost')); await no(put(d, 's1', { m: 5 })); await no(put(d, 's1', { n: 2 })); await no(put(d, 's1', {}, { x: 1 }));
  await no(put(d, 's1', { first: new Date(0) }));
  await ok(put(d, 's1')); await ok(getDoc(doc(d, 'activity/s1'))); await no(getDoc(doc(user('s2'), 'activity/s1'))); await no(getDocs(collection(d, 'activity')));
  await ok(change(d, { n: 2 })); await no(change(d, { n: 4 })); await no(change(d, { n: 1 })); await no(change(d, { m: 30 })); await no(change(d, { first: serverTimestamp() }));
  await no(change(d, { [`days.${other}`]: { n: 1, m: 0, first: serverTimestamp() } })); await no(updateDoc(doc(d, 'activity/s1'), { [`days.${day}.n`]: 3 }));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'activity/s1'), { last: new Date(Date.now() - 30 * 6e4), days: { [other]: { n: 1, m: 9, first: new Date() } } }));
  await no(change(d, { [`days.${day}`]: { n: 1, m: 40, first: serverTimestamp() } }));
  await ok(change(d, { [`days.${day}`]: { n: 1, m: 28, first: serverTimestamp() } }));
  await no(deleteDoc(doc(d, 'activity/s1'))); await ok(deleteDoc(doc(owner(), 'activity/s1')));
});

test('طلب إضافة شخص: لا أثر له قبل موافقة المالك، ولا يغيّره صاحبه', async () => {
  const d = user('admin');
  await ok(setDoc(doc(d, 'requests/r1'), request('admin@test.com')));
  await no(getDocs(collection(user('new'), 'essays'))); // لم يوافق المالك بعد
  await ok(getDocs(query(collection(d, 'requests'), where('by', '==', 'admin@test.com'))));
  await no(updateDoc(doc(d, 'requests/r1'), { status: 'approved' })); await no(updateDoc(doc(d, 'requests/r1'), { perms: ['admin'] })); await no(deleteDoc(doc(d, 'requests/r1')));
  for (const bad of [{ status: 'approved' }, { by: 'teach@test.com' }, { perms: ['owner'] }, { perms: [] }, { email: 'New@test.com' }, { email: 'a/b@test.com' }, { extra: 1 }]) {
    await no(setDoc(doc(d, 'requests/bad'), request('admin@test.com', bad)));
  }
  for (const p of ['teach', 'content', 'grades', 'contests', 'media', 'remind', 'front', 'settings']) {
    await no(setDoc(doc(user(p), 'requests/x'), request(`${p}@test.com`))); await no(getDoc(doc(user(p), 'requests/r1')));
  }
  await ok(getDocs(query(collection(owner(), 'requests'), where('status', '==', 'pending'))));
  await no(updateDoc(doc(owner(), 'requests/r1'), { perms: ['admin'] }));
  const o = owner(), b = writeBatch(o);
  b.set(doc(o, 'roles/new@test.com'), { name: 'خالد', perms: ['teach'], by: 'admin@test.com' });
  b.update(doc(o, 'requests/r1'), { status: 'approved' });
  await ok(b.commit());
  await ok(getDocs(collection(user('new'), 'essays')));
  await no(deleteDoc(doc(d, 'roles/new@test.com'))); await ok(deleteDoc(doc(owner(), 'roles/new@test.com')));
  await no(getDocs(collection(user('new'), 'essays')));
});

test('ترتيب الدروس: يُفرض في الخادم في المسارات الثلاثة', async () => {
  const past = Date.now() - 864e5, item = (prev, over) => ({ at: past, press: true, start: true, prev, ...over });
  const student = (uid, data) => env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), `students/${uid}`), data));
  const program = data => env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'config/program'), data));
  // قبل نشر الترتيب أول مرة يعمل الموقع كما كان
  await ok(updateDoc(doc(user('s2'), 'students/s2'), { step: 'x', 'opened.x': serverTimestamp() })); await ok(updateDoc(doc(user('s2'), 'students/s2'), { step: 'x', 'lessons.x': true }));
  await program({ steps: {
    a: item({ online: '', both: '' }), L: item({ inPerson: '', both: 'a' }, { press: false, start: false }), b: item({ online: 'a', both: 'L' }),
    M: item({ inPerson: 'L', both: 'b' }, { start: false }), late: item({ online: '', both: '', inPerson: '' }, { at: Date.now() + 864e5, start: false }) } });
  const d = user('s1'), me = doc(d, 'students/s1');
  const start = (id, extra = {}) => updateDoc(me, { step: id, [`opened.${id}`]: serverTimestamp(), ...extra });
  const finish = (id, extra = {}) => updateDoc(me, { step: id, [`lessons.${id}`]: true, ...extra });
  const ago = m => new Date(Date.now() - m * 6e4);

  // المساران معاً: a ثم L ثم b ثم M
  await no(finish('a')); await no(start('b')); await no(finish('b')); await no(submit(d, 's1')); await no(start('ghost')); await no(start('L'));
  await no(updateDoc(me, { step: 'a', 'opened.a': ago(60) })); await no(start('a', { 'opened.b': serverTimestamp() })); await no(start('a', { name: 'آخر' }));
  await ok(start('a')); await no(start('a')); await no(finish('a')); // لم تمر المدة
  await student('s1', { 'opened.a': ago(14) }); await no(finish('a'));
  await student('s1', { 'opened.a': ago(16) }); await no(finish('a', { 'lessons.b': true })); await no(updateDoc(me, { step: 'b', 'lessons.a': true })); await ok(finish('a'));
  await no(updateDoc(me, { step: 'a', 'lessons.a': false }));
  await no(finish('L')); await no(start('b')); await ok(submit(d, 's1')); await ok(start('b')); // المحاضرة ذات الأسئلة لا تكتمل بالزر
  await no(finish('M')); await student('s1', { 'opened.b': ago(16) }); await ok(finish('b')); await ok(finish('M')); await no(finish('late'));

  // المدة من الإعدادات. والحضوري يبدأ بالمحاضرة، والأونلاين لا يجيب عن محاضرة ليست في مساره
  await ok(updateDoc(doc(user('settings'), 'config/program'), { lessonMinutes: 0 })); await no(updateDoc(doc(user('settings'), 'config/program'), { lessonMinutes: 'x' })); await no(updateDoc(doc(user('settings'), 'config/program'), { steps: {} }));
  await ok(updateDoc(doc(user('content'), 'config/program'), { steps: {} , sections: [] }));
  await program({ steps: { a: item({ online: '', both: '' }), b: item({ online: 'a', both: 'a' }), L: item({ inPerson: '' }, { press: false, start: false }), M: item({ inPerson: 'L' }, { start: false }) } });
  const e = user('s2'), two = doc(e, 'students/s2');
  await student('s2', { track: 'online' }); await no(submit(e, 's2', { essayId: 'e2' }));
  await no(updateDoc(two, { step: 'b', 'opened.b': serverTimestamp() })); await ok(updateDoc(two, { step: 'a', 'opened.a': serverTimestamp() })); await ok(updateDoc(two, { step: 'a', 'lessons.a': true })); await ok(updateDoc(two, { step: 'b', 'opened.b': serverTimestamp() }));
  await student('s2', { track: 'inPerson' }); await no(updateDoc(two, { step: 'M', 'lessons.M': true })); await ok(submit(e, 's2', { essayId: 'e2' })); await ok(updateDoc(two, { step: 'M', 'lessons.M': true }));
  // من له صلاحية الدرجات يُكمل عن الطالب أو يلغي، وغيره لا
  await ok(updateDoc(doc(user('grades'), 'students/s2'), { 'lessons.b': true })); await ok(updateDoc(doc(user('grades'), 'students/s2'), { 'lessons.a': false, opened: {} })); await no(updateDoc(doc(user('contests'), 'students/s2'), { 'lessons.b': true }));
});
