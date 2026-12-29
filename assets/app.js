// التشغيل: العرض، الأحداث، والإجراءات.
import * as api from './api.js';
import { buildLecture, gradesCsv, html, lectureToForm, newContest, newLecture, newQuestion, clampPct, normalizeEmail, parseGrade, parsePages, reminderText, safeUrl, TRACKS, upcomingSessions } from './core.js';
import { $, app, can, getPath, isOwner, isStaff, saveAs, setPath, siteUrl, texts, toast, today, ui, loading } from './ui.js';
import { DEFAULT_LOGO } from './defaults.js';
import { landingView, registerView, studentView, verifyView } from './views-public.js';
import { answerKeys, blankPerson, bookLessons, contestRanking, frontDraft, LIVE, myGroups, myTabs, navView, PERMS, personFrom, presetPerms, requestAlert, requestList, subnavView } from './views-staff.js';
import { mountBook, mountTilt, turn } from './book.js';
import { startActivity, stopActivity } from './activity.js';

const THEME_KEY = 'da_wa_dawa_theme';
const BRAND_KEY = 'da_wa_dawa_brand';
const FILE_LIMIT = 5e6;

// ==================== العرض ====================
function currentView() {
  if (!app.ready) return loading;
  if (app.error) return html`<section class="card narrow center"><h2>تعذر الاتصال</h2><p>${app.error}</p><div class="actions"><button type="button" class="btn" data-action="reload">إعادة المحاولة</button></div></section>`;
  if (!app.session) return landingView();
  if (app.session.unverified) return verifyView();
  if (isStaff()) {
    const tab = currentTab();
    return tabNeeds(tab).every(n => app.data[n]) ? tab.view() : loading;
  }
  return app.session.student ? studentView(false) : registerView();
}
const load = name => {
  if (name === 'requests') return api.loadRequests(isOwner() ? '' : app.session.email);
  if (name === 'counts') return api.loadCounts({ students: can('grades') || can('contests'), essays: can('teach') || can('grades') });
  return api.loaders[name]();
};
const tabNeeds = tab => tab.needs?.() || [];
const currentTab = () => myTabs().find(t => t.id === ui.tab) || myTabs()[0];

// تظهر الصفحة بحركة خفيفة عند الانتقال إليها، لا عند كل تحديث فيها
let lastPage = '';
function markPage(view) {
  const page = [app.ready, app.session?.user.uid, ui.tab, ui.auth.mode].join('|');
  view.classList.toggle('enter', page !== lastPage);
  lastPage = page;
}

function render() {
  const view = $('view');
  const openState = new Map([...view.querySelectorAll('details[id]')].map(d => [d.id, d.open]));
  const focusId = view.contains(document.activeElement) ? document.activeElement.id : '';
  view.innerHTML = String(currentView());
  markPage(view);

  openState.forEach((open, id) => { const d = $(id); if (d) d.open = open; });
  view.querySelectorAll('[data-ring]').forEach(e => e.style.setProperty('--pct', `${e.dataset.ring}%`));
  if (focusId) $(focusId)?.focus({ preventScroll: true });
  mountBook();
  mountTilt(view);
  loadAdImages(view);

  renderNav();
}

function renderNav() {
  const s = app.session;
  $('userBox').hidden = !s;
  $('userName').textContent = s ? (s.student?.name || s.role?.name || s.user.displayName || '') : '';
  const nav = $('nav');
  const waiting = s && isOwner() ? app.data.requests?.length || 0 : 0;
  $('alerts').innerHTML = s && app.ready ? String(html`${requestAlert()}`) : '';
  document.title = `${waiting ? `(${waiting}) ` : ''}${pageTitle}`;
  const staff = Boolean(s && isStaff() && app.ready);
  document.body.classList.toggle('has-nav', staff);
  nav.hidden = !staff;
  nav.innerHTML = staff ? String(html`${navView()}`) : '';
  $('subnav').innerHTML = staff ? String(html`${subnavView()}`) : '';
}

// اسم المنصة وشعارها فوق كل الصفحات. تُحفظ نسخة محلية كي لا يظهر القديم لحظة الفتح
let pageTitle = document.title;
function applyBrand(site) {
  const { title, subtitle, bookTitle } = texts(site);
  $('brandTitle').textContent = title;
  $('brandSubtitle').textContent = subtitle;
  document.title = pageTitle = [title, bookTitle && `برنامج ${bookTitle}`].filter(Boolean).join(' | ');
  const logo = site?.logo || DEFAULT_LOGO;
  for (const [el, attr] of [[$('brandLogo'), 'src'], [document.querySelector('link[rel="icon"]'), 'href']]) if (el.getAttribute(attr) !== logo) el.setAttribute(attr, logo);
}
function rememberBrand() {
  applyBrand(app.site);
  try { localStorage.setItem(BRAND_KEY, JSON.stringify({ texts: app.site?.texts, logo: app.site?.logo })); } catch { /* التخزين ممتلئ */ }
}

async function loadAdImages(root) {
  for (const img of root.querySelectorAll('img[data-ad]')) {
    const ad = app.site.ads.find(a => a.id === img.dataset.ad);
    api.loadAdImage(ad).then(src => { if (src) img.src = src; else img.remove(); }).catch(() => img.remove());
  }
}

// ==================== الجلسة ====================
async function openTab(id, force = false) {
  ui.tab = id;
  const tab = currentTab();
  ui.tab = tab.id;
  ui.last[tab.group] = tab.id;
  render();
  const missing = tabNeeds(tab).filter(n => force || !app.data[n] || n === 'counts');
  if (!missing.length) return;
  const loaded = await Promise.all(missing.map(load));
  missing.forEach((n, i) => { app.data[n] = loaded[i]; });
  render();
}

// طلبات إضافة الأشخاص تصل إلى المالك وهو في أي صفحة: عند الدخول، وكل دقيقة ما دامت الصفحة أمامه
async function checkRequests() {
  if (document.hidden || !app.ready || !isOwner()) return;
  const { session } = app;
  const list = await api.loadRequests().catch(() => null);
  if (!list || app.session !== session) return;
  const known = new Set((app.data.requests || []).map(r => r.id));
  const changed = list.length !== known.size || list.some(r => !known.has(r.id));
  app.data.requests = list;
  if (!changed) return;
  renderNav();
  if ($('requestList')) $('requestList').innerHTML = String(html`${requestList()}`);
}
setInterval(checkRequests, 60000);
document.addEventListener('visibilitychange', checkRequests);

async function startSession(user) {
  app.ready = false;
  app.error = '';
  app.data = {};
  render();
  try {
    app.session = !user ? null : user.emailVerified ? await api.loadSession(user) : { user, email: user.email, unverified: true };
    ui.auth = { mode: '', email: '' };
    app.site = await api.loadSite();
    rememberBrand();
    app.program = app.session?.program || null;
    const student = app.session?.student;
    app.keys = student && app.program ? await api.loadStudentKeys(app.program, student) : {};
    if (user && !student) ui.register.name = user.displayName || '';
    if (student) ui.answers = JSON.parse(localStorage.getItem(answersKey()) || '{}');
  } catch (e) {
    if (user || app.site) app.error = errorText(e);
    console.error(e);
  }
  app.ready = true;
  render();
  if (app.session?.student?.active) startActivity(user.uid); else stopActivity();
  if (app.session && isStaff() && !app.error) await run(() => openTab(ui.tab));
  checkRequests();
}
// من فتح رابط التفعيل ثم عاد إلى الصفحة يدخل مباشرة
async function checkVerified() {
  const { session } = app;
  if (document.hidden || !session?.unverified || !await api.checkVerified(session.user)) return false;
  if (app.session === session) await startSession(session.user);
  return true;
}
document.addEventListener('visibilitychange', () => checkVerified().catch(() => {}));
const answersKey = () => `answers_${app.session.user.uid}`;

function errorText(e) {
  const messages = {
    'permission-denied': 'ليست لديك صلاحية لهذا الإجراء، أو تغيّرت الحالة. حدّث الصفحة وحاول مجدداً.',
    'resource-exhausted': 'بلغت المنصة حدها المجاني اليوم. تعود الخدمة صباح الغد.',
    unavailable: 'لا يوجد اتصال بالخادم. تحقق من الإنترنت وحاول مجدداً.',
    'auth/popup-blocked': 'منع المتصفح نافذة الدخول. اسمح بالنوافذ المنبثقة ثم حاول مجدداً.',
    'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت.',
    'auth/unauthorized-domain': 'لم يُضف نطاق الموقع إلى Authorized domains في Firebase.',
    'auth/operation-not-allowed': 'طريقة الدخول هذه غير مفعّلة. استخدم حساب Google.',
    'auth/invalid-email': 'اكتب إيميلاً صحيحاً.',
    'auth/email-already-in-use': 'هذا الإيميل مسجل من قبل. سجّل الدخول، أو اختر «نسيت كلمة المرور؟».',
    'auth/weak-password': 'اختر كلمة مرور أقوى.',
    'auth/password-does-not-meet-requirements': 'اختر كلمة مرور أقوى.',
    'auth/too-many-requests': 'محاولات كثيرة. انتظر قليلاً ثم حاول مجدداً.',
    'auth/user-disabled': 'هذا الحساب موقوف. تواصل مع إدارة البرنامج.',
    ...Object.fromEntries(['invalid-credential', 'invalid-login-credentials', 'wrong-password', 'user-not-found'].map(c =>
      [`auth/${c}`, 'الإيميل أو كلمة المرور غير صحيحة. إن سجلت بحساب Google فادخل به.']))
  };
  return messages[e.code] || e.userMessage || 'حدث خطأ غير متوقع. حاول مجدداً.';
}
const fail = message => { throw Object.assign(new Error(message), { userMessage: message }); };

// ينفذ الإجراء مع تعطيل الزر، فلا يتكرر الإرسال
async function run(action, el) {
  if (el?.disabled) return;
  if (el && 'disabled' in el) el.disabled = true;
  try { await action(); } catch (e) {
    if (!/popup-closed|cancelled-popup/.test(e.code)) { toast(errorText(e)); if (!e.userMessage) console.error(e); }
  } finally { if (el?.isConnected && 'disabled' in el) el.disabled = false; }
}

// ==================== أدوات الإجراءات ====================
const byId = (list, id) => list.find(x => x.id === id);
function contentChanged({ plan, lectures }, message) {
  Object.assign(app.data, { plan, lectures });
  return refreshProgram(message);
}
async function refreshProgram(message) {
  app.program = await api.loadProgram();
  ui.remind.text = null;
  render();
  if (message) toast(message);
}
function done(message) { render(); toast(message); }

const readImage = file => createImageBitmap(file).catch(() => fail('تعذرت قراءة الصورة. جرّب صيغة JPG أو PNG'));
// الشعار دائرة صغيرة: نقتطع مربعاً من وسط الصورة
async function squareImage(file, size) {
  const bitmap = await readImage(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.88);
}
async function resizeImage(file) {
  const bitmap = await readImage(file);
  const canvas = document.createElement('canvas');
  for (const [size, quality] of [[1280, 0.82], [1280, 0.65], [960, 0.65], [720, 0.55]]) {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // خلفية للصور الشفافة
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length < 300000) return url;
  }
  return canvas.toDataURL('image/jpeg', 0.4);
}

async function openPdf(bytes) {
  const { PDFDocument } = await import('./vendor/pdf-lib.js');
  return PDFDocument.load(bytes).catch(() => fail('تعذرت قراءة الملف. قد يكون محمياً أو ليس PDF'));
}
// numbers: ترتيب الصفحات في الملف، ويبدأ من 1
async function takePages(source, numbers) {
  const count = source.getPageCount();
  if (numbers.some(n => n < 1 || n > count)) fail(`أدخل صفحات بين 1 و ${count}`);
  const target = await source.constructor.create();
  (await target.copyPages(source, numbers.map(n => n - 1))).forEach(page => target.addPage(page));
  return target.save();
}
async function cutPdf(file, from, to) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!from && !to) return bytes;
  const first = from || 1, last = to || first;
  if (first > last) fail('رقم أول صفحة أكبر من رقم آخر صفحة');
  return takePages(await openPdf(bytes), Array.from({ length: last - first + 1 }, (_, i) => first + i));
}
function uploadPages(bytes, title) {
  if (bytes.length > FILE_LIMIT) fail(`صفحات «${title}» أكبر من 5 م.ب. اختر صفحات أقل أو نسخة أخف`);
  return api.uploadFile(bytes, `${title.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60)}.pdf`);
}

// ==================== الإجراءات ====================
const actions = {
  'toggle-theme'() {
    const next = document.body.classList.contains('theme-light') ? 'dark' : 'light';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  },
  reload() { location.reload(); },
  book(step) { turn(Number(step)); },
  'sign-in': () => api.signIn(),
  'sign-out': () => api.signOut(),
  auth(mode) { ui.auth = { mode, email: ui.auth.email }; render(); scrollTo(0, 0); if (mode) $('auth.email').focus({ preventScroll: true }); },
  'show-password'(_, el) {
    const field = $('authPassword'), show = field.type === 'password';
    field.type = show ? 'text' : 'password';
    el.textContent = show ? 'إخفاء' : 'إظهار';
  },
  async 'check-verified'() { if (!await checkVerified()) fail('لم يُفعّل بعد. افتح الرابط في الرسالة أولاً'); },
  async 'resend-verification'() { await api.sendVerification(app.session.user); toast('أرسلنا الرسالة من جديد'); },
  tab(id) { scrollTo(0, 0); return openTab(id); },
  group(id) { return actions.tab(ui.last[id] || myGroups().find(g => g.id === id).tabs[0].id); }, // يعود إلى آخر صفحة فتحها في القسم
  refresh: () => openTab(ui.tab, true),

  // ---------- الطالب ----------
  async register() {
    const name = ui.register.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2) fail('اكتب اسمك الكامل');
    if (!ui.register.track) fail('اختر مسارك');
    await api.register(app.session.user, { ...ui.register, name });
    await startSession(app.session.user);
  },
  'go-to'(id) {
    const target = $(id);
    for (let d = target; d; d = d.parentElement?.closest('details')) if (d.tagName === 'DETAILS') d.open = true;
    if (!target) return;
    target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  },
  async 'toggle-lesson'(id) {
    const { student } = app.session;
    const next = !student.lessons[id];
    await api.setLesson(student, id, next);
    student.lessons[id] = next;
    render();
  },
  async 'submit-answers'(id) {
    const { student } = app.session;
    const lecture = app.program.lectures[id];
    const given = ui.answers[id] || {};
    const answers = {};
    for (const [i, q] of lecture.questions.entries()) {
      const value = q.type === 'essay' ? String(given[q.id] ?? '').trim() : given[q.id];
      if (value === undefined || value === '') fail(`أجب عن السؤال ${i + 1} أولاً`);
      answers[q.id] = value;
    }
    if (!confirm('إرسال الإجابات؟ لا يمكن تعديلها بعد الإرسال.')) return;
    await api.submitLecture(student, lecture, answers);
    delete ui.answers[id];
    localStorage.setItem(answersKey(), JSON.stringify(ui.answers));
    student.answers[id] = Object.fromEntries(lecture.mcqIds.map(q => [q, answers[q]]));
    app.keys = await api.loadStudentKeys(app.program, student);
    done('وصلت إجاباتك، تقبل الله منك');
  },
  async download(id, el) {
    const [parts, ...name] = el.dataset.extra.split('|');
    saveAs(name.join('|'), await api.downloadFile({ id, parts: Number(parts) }));
  },

  // ---------- المحاضرات ----------
  'new-lecture'(sectionId) { ui.lecture = newLecture(sectionId || app.data.plan.sections[0].id); render(); scrollTo(0, 0); },
  'edit-lecture'(id) {
    ui.lecture = lectureToForm(byId(app.data.lectures, id));
    render();
    $('lectureForm').scrollIntoView();
  },
  'close-lecture'() { ui.lecture = null; render(); },
  'add-question'() { ui.lecture.questions.push(newQuestion()); render(); },
  'remove-question'(i) { ui.lecture.questions.splice(Number(i), 1); render(); },
  async 'save-lecture'() {
    const { lecture, error } = buildLecture(ui.lecture);
    if (error) fail(error);
    lecture.rev = ui.lecture.rev || 0;
    if (ui.lecture.published) {
      const result = await api.updatePublished(lecture);
      ui.lecture = null;
      await contentChanged(result, 'حُفظ التعديل وظهر للطلاب');
      return;
    }
    await api.saveLecture(lecture, ui.lecture.by || app.session.email);
    ui.lecture = null;
    app.data.lectures = await api.loaders.lectures();
    done(can('content') ? 'حُفظت المحاضرة. افتحها واضغط «نشر للطلاب» لتظهر' : 'وصلت المحاضرة إلى الإدارة لنشرها');
  },
  async 'publish-lecture'(id) { await contentChanged(await api.setPublished(id, true), 'نُشرت المحاضرة'); },
  async 'hide-lecture'(id) { await contentChanged(await api.setPublished(id, false), 'أُخفيت المحاضرة. الإجابات محفوظة ولا تُحتسب حتى تظهر من جديد'); },
  async 'delete-lecture'(id) {
    if (!confirm(`حذف «${byId(app.data.lectures, id).title}» نهائياً؟ لن تُحتسب إجابات الطلاب عنها.`)) return;
    await contentChanged(await api.deleteLecture(id), 'حُذفت المحاضرة');
  },

  // ---------- الأقسام والدروس ----------
  async 'add-section'() {
    const id = `sec-${crypto.randomUUID()}`;
    await contentChanged(await api.addSection(id), 'أُضيف قسم مخفي. اكتب عنوانه، وأظهره عندما يجهز');
    $(`edit_${id}`).open = true;
    $(`edit_${id}`).scrollIntoView();
  },
  async 'section-up'(id) { await contentChanged(await api.moveSectionUp(id), 'رُفع القسم'); },
  async 'delete-section'(id) {
    if (!confirm(`حذف قسم «${byId(app.data.plan.sections, id).title}» ودروسه نهائياً؟ لإخفائه فقط غيّر حالته إلى «مخفي».`)) return;
    const result = await api.deleteSection(id);
    delete ui.sections[id];
    delete ui.lessons[id];
    await contentChanged(result, 'حُذف القسم');
  },
  'add-lesson'(id) { ui.lessons[id].push({ id: `on-${crypto.randomUUID()}`, title: '', date: '', time: '', url: '', file: null }); render(); },
  'remove-lesson'(id, el) { ui.lessons[id].splice(Number(el.dataset.extra), 1); render(); },
  async 'save-lessons'(id) {
    const lessons = ui.lessons[id].map(l => ({ ...l, title: l.title.trim(), url: l.url.trim() }));
    if (lessons.some(l => !l.title)) fail('اكتب عنوان كل درس');
    if (lessons.some(l => l.url && !safeUrl(l.url))) fail('رابط الدرس يجب أن يبدأ بـ https://');
    const result = await api.saveSection(id, { lessons });
    delete ui.lessons[id];
    await contentChanged(result, 'حُفظت دروس القسم');
  },
  async 'save-section'(id) {
    const { title, state, programWeight, inPersonWeight } = ui.sections[id];
    if (!title.trim()) fail('اكتب عنوان القسم');
    const inPerson = clampPct(inPersonWeight);
    const result = await api.saveSection(id, { title: title.trim(), state, programWeight: clampPct(programWeight), inPersonWeight: inPerson, onlineWeight: 100 - inPerson });
    delete ui.sections[id];
    await contentChanged(result, 'حُفظ القسم');
  },
  async 'upload-file'(path) {
    const file = $(`${path}.pdf`).files[0];
    if (!file) fail('اختر ملف PDF أولاً');
    const from = Number($(`${path}.from`).value), to = Number($(`${path}.to`).value);
    toast('جارٍ تجهيز الصفحات ورفعها…');
    const bytes = await cutPdf(file, from, to);
    getPath(path).file = await uploadPages(bytes, (getPath(path).title || 'الدرس').trim());
    done('رُفعت الصفحات. احفظ التغييرات لتظهر');
  },
  async 'share-book'() {
    const file = $('bookFile').files[0];
    if (!file) fail('اختر ملف الكتاب أولاً');
    const before = Number(ui.book.before) || 0;
    const jobs = bookLessons().map(({ id, title }) => ({ id, title, text: (ui.book.pages[id] || '').trim() })).filter(job => job.text);
    if (!jobs.length) fail('اكتب صفحات درس واحد على الأقل');
    for (const job of jobs) job.pages = parsePages(job.text) || fail(`صفحات «${job.title}» غير مفهومة. اكتبها هكذا: 3-26، 86-98`);
    toast('جارٍ قراءة الكتاب…');
    const source = await openPdf(new Uint8Array(await file.arrayBuffer()));
    const count = source.getPageCount();
    const outside = jobs.find(job => job.pages.some(n => n + before > count));
    if (outside) fail(`صفحات «${outside.title}» خارج الملف، فعدد صفحاته ${count}`);
    const files = new Map();
    for (const [i, { id, title, text, pages }] of jobs.entries()) {
      toast(`جارٍ رفع صفحات الدرس ${i + 1} من ${jobs.length}…`);
      const bytes = await takePages(source, pages.map(n => n + before));
      files.set(id, { ...await uploadPages(bytes, title), pages: text });
    }
    const result = await api.setLessonFiles(files);
    // دروس يعدّلها الآن ولم يحفظها: يصلها الملف وتبقى تعديلاته
    for (const lesson of Object.values(ui.lessons).flat()) if (files.has(lesson.id)) lesson.file = files.get(lesson.id);
    ui.book = null;
    await contentChanged(result, `رُفعت صفحات الدروس: ${files.size}`);
  },
  'remove-file'(path) { getPath(path).file = null; render(); },

  // ---------- الدرجات ----------
  async 'grade-essay'(id) {
    const essay = byId(app.data.essays, id);
    const score = parseGrade(ui.grades[id] ?? essay.score);
    if (score === null) fail('اكتب درجة بين 0 و 100');
    await api.gradeEssay(id, score);
    Object.assign(essay, { score, status: 'graded' });
    done('حُفظت الدرجة وتنتظر اعتماد الإدارة');
  },
  async 'approve-essay'(id) {
    const essay = byId(app.data.essays, id);
    const student = app.data.students.find(s => s.essays[essay.questionId] === id);
    await api.approveEssay(essay, student);
    essay.status = 'approved';
    student.grades[essay.questionId] = essay.score;
    done('اعتُمدت الدرجة');
  },
  async 'return-essay'(id) {
    const essay = byId(app.data.essays, id);
    const student = app.data.students.find(s => s.essays[essay.questionId] === id);
    if (essay.status === 'approved' && !confirm('إعادة هذه الإجابة إلى الشيخ؟ تُسحب درجتها من الطالب حتى تعتمدها من جديد.')) return;
    await api.returnEssay(essay, student);
    essay.status = 'pending';
    delete student.grades[essay.questionId];
    done('أُعيدت الإجابة إلى الشيخ');
  },

  // ---------- المسابقات ----------
  'new-contest'() { ui.contest = { ...newContest(), count: '3' }; render(); $('contest.title').focus(); },
  'edit-contest'(id) { const c = byId(app.program.contests, id); ui.contest = { ...structuredClone(c), count: String(c.count) }; render(); scrollTo(0, 0); },
  'cancel-contest'() { ui.contest = null; render(); },
  'criterion-up'(key) {
    const { order } = ui.contest, i = order.indexOf(key);
    order.splice(i - 1, 2, key, order[i - 1]);
    render();
  },
  async 'save-contest'() {
    const { contest } = ui;
    const next = { ...contest, title: contest.title.trim(), note: contest.note.trim(), count: Number(contest.count), id: contest.id || `contest-${crypto.randomUUID()}` };
    if (!next.title) fail('اكتب اسم المسابقة');
    if (next.from && next.to && next.from > next.to) fail('تاريخ البداية بعد تاريخ النهاية');
    await commitContests(list => (contest.id ? list.map(c => (c.id === next.id ? { ...next, winners: c.winners } : c)) : [next, ...list]));
    ui.contest = null;
    done('حُفظت المسابقة');
  },
  async 'announce-winners'(id) {
    const contest = byId(app.program.contests, id);
    const winners = contestRanking(contest).filter(s => s.rank <= contest.count).map(({ name, rank }) => ({ name, rank }));
    if (!confirm(`إعلان الفائزين في صفحة الطلاب؟\n${winners.map(w => `${w.rank}. ${w.name}`).join('\n')}`)) return;
    await commitContests(list => list.map(c => (c.id === id ? { ...c, visible: true, winners } : c)));
    done('أُعلن الفائزون في صفحة الطلاب');
  },
  async 'cancel-winners'(id) {
    await commitContests(list => list.map(c => (c.id === id ? { ...c, winners: null } : c)));
    done('أُلغي الإعلان');
  },
  async 'delete-contest'(id) {
    if (!confirm(`حذف مسابقة «${byId(app.program.contests, id).title}»؟`)) return;
    await commitContests(list => list.filter(c => c.id !== id));
    done('حُذفت المسابقة');
  },

  // ---------- الإعلانات ----------
  async 'save-ad'() {
    const { ad } = ui;
    const title = ad.title.trim();
    if (!title) fail('اكتب عنوان الإعلان');
    if (ad.link && !safeUrl(ad.link)) fail('الرابط يجب أن يبدأ بـ https://');
    const old = byId(app.data.ads, ad.id);
    const next = { id: ad.id || `ad-${crypto.randomUUID()}`, title, text: ad.text.trim(), link: safeUrl(ad.link), image: ad.image,
      visible: old?.visible ?? true, order: old?.order ?? Math.min(0, ...app.data.ads.map(a => a.order)) - 1, version: Date.now() };
    await commitAds(old ? app.data.ads.map(a => (a === old ? next : a)) : [next, ...app.data.ads], [next]);
    ui.ad = null;
    done(old ? 'حُفظ التعديل' : 'نُشر الإعلان في الواجهة');
  },
  'new-ad'() { ui.ad = { id: '', title: '', text: '', link: '', image: '' }; render(); $('ad.title').focus(); },
  'edit-ad'(id) { ui.ad = { ...byId(app.data.ads, id) }; render(); $('adForm').scrollIntoView(); },
  'cancel-ad'() { ui.ad = null; render(); },
  'remove-ad-image'() { ui.ad.image = ''; render(); },
  async 'toggle-ad'(id) {
    const ad = byId(app.data.ads, id);
    const next = { ...ad, visible: !ad.visible };
    await commitAds(app.data.ads.map(a => (a === ad ? next : a)), [next]);
    done(next.visible ? 'ظهر الإعلان في الواجهة' : 'أُخفي الإعلان');
  },
  async 'ad-up'(id) {
    const list = [...app.data.ads];
    const i = list.findIndex(a => a.id === id);
    const upper = { ...list[i], order: list[i - 1].order }, lower = { ...list[i - 1], order: list[i].order };
    list.splice(i - 1, 2, upper, lower);
    await commitAds(list, [upper, lower]);
    render();
  },
  async 'delete-ad'(id) {
    if (!confirm('حذف الإعلان نهائياً؟')) return;
    await commitAds(app.data.ads.filter(a => a.id !== id), [], id);
    done('حُذف الإعلان');
  },

  // ---------- التذكير ----------
  async 'publish-notice'() {
    const text = ui.remind.text.trim();
    if (!text) fail('اكتب الرسالة أولاً');
    await api.setNotice(text);
    app.program.notice = { text };
    done(app.program.portalOpen ? 'ظهر التنبيه في صفحة الطلاب' : 'حُفظ التنبيه، ويظهر عند إظهار صفحة الطلاب');
  },
  async 'clear-notice'() { await api.setNotice(''); app.program.notice = null; done('أُزيل التنبيه'); },

  // ---------- المالك ----------
  async 'save-person'() {
    const { person } = ui;
    const email = normalizeEmail(person.email), name = person.name.trim(), title = person.preset || person.title.trim();
    const perms = PERMS.map(([id]) => id).filter(id => person.perms[id]);
    if (!name || !email) fail('اكتب الاسم وإيميلاً صحيحاً');
    if (email === app.session.email) fail('هذا إيميلك أنت');
    if (!perms.length) fail('اختر صلاحية واحدة على الأقل');
    if (!isOwner()) {
      await api.sendRequest({ email, name, title, perms, by: app.session.email });
      app.data.requests = await load('requests');
      ui.person = null;
      done('وصل الطلب إلى الرئيس. تعمل الصلاحيات بعد موافقته');
      return;
    }
    await api.saveRole({ email, name, title, perms, by: byId(app.data.roles, email)?.by });
    app.data.roles = await api.loaders.roles();
    ui.person = null;
    done('حُفظت الصلاحيات. تظهر لصاحبها عند دخوله أو تحديث الصفحة');
  },
  'new-person'() { ui.person = blankPerson(); render(); $('person.name').focus(); },
  'edit-person'(id) { ui.person = personFrom(byId(app.data.roles, id)); render(); scrollTo(0, 0); },
  'all-perms'(all) { ui.person.perms = Object.fromEntries(PERMS.map(([id]) => [id, Boolean(all)])); render(); },
  'review-requests': () => actions.tab('people'),
  async 'approve-request'(id) {
    const r = byId(app.data.requests, id);
    if (r.email === app.session.email) fail('هذا إيميلك، ولديك كل الصلاحيات. ارفض الطلب');
    await api.approveRequest(r);
    app.data.requests = app.data.requests.filter(x => x.id !== id);
    app.data.roles = await api.loaders.roles();
    done(`تمت الموافقة على ${r.name}`);
  },
  async 'reject-request'(id) {
    await api.rejectRequest(id);
    app.data.requests = app.data.requests.filter(x => x.id !== id);
    done('رُفض الطلب، ولم تُمنح أي صلاحية');
  },
  'cancel-person'() { ui.person = null; render(); },
  async 'delete-person'(id) {
    if (!confirm(`إزالة كل صلاحيات ${id}؟`)) return;
    await api.deleteRole(id);
    app.data.roles = app.data.roles.filter(r => r.id !== id);
    done('أُزيلت الصلاحيات');
  },
  async 'rename-student'(id) {
    const s = byId(app.data.students, id);
    const name = prompt('الاسم الجديد', s.name)?.trim().replace(/\s+/g, ' ');
    if (name === undefined || name === s.name) return;
    if (name.length < 2 || name.length > 60) fail('اكتب اسماً بين حرفين و60 حرفاً');
    await api.renameStudent(id, name);
    s.name = name;
    done('عُدّل الاسم');
  },
  async 'toggle-student'(id) {
    const s = byId(app.data.students, id);
    await api.setActive(id, !s.active);
    s.active = !s.active;
    done(s.active ? 'فُعّل الحساب' : 'أُوقف الحساب');
  },
  async 'delete-student'(id) {
    const s = byId(app.data.students, id);
    if (!confirm(`حذف «${s.name}» وجميع إجاباته نهائياً؟`)) return;
    await api.deleteStudent(s);
    for (const name of ['students', 'accounts']) app.data[name] = app.data[name]?.filter(x => x.id !== id);
    done('حُذف الحساب');
  },
  async 'save-settings'() {
    const { registrationOpen, portalOpen, whatsappUrl } = ui.settings;
    if (whatsappUrl && !safeUrl(whatsappUrl)) fail('رابط واتساب يجب أن يبدأ بـ https://');
    const next = { registrationOpen, portalOpen, whatsappUrl: safeUrl(whatsappUrl) };
    await api.setSettings(next);
    app.site.registrationOpen = registrationOpen;
    Object.assign(app.program, { portalOpen, whatsappUrl: next.whatsappUrl });
    done('حُفظت الإعدادات');
  },
  async 'save-front'() {
    const front = frontDraft();
    if (!front.texts.title) fail('اكتب اسم المنصة');
    await api.setFront(front);
    Object.assign(app.site, front);
    ui.front = null;
    ui.remind.text = null;
    rememberBrand();
    done('حُفظت الواجهة وظهرت للزوار');
  },
  'cancel-front'() { ui.front = null; render(); },
  'reset-logo'() { ui.front.logo = ''; render(); },
  async 'export-csv'() {
    for (const n of ['lectures', 'students', 'accounts', 'activity']) app.data[n] ??= await api.loaders[n]();
    const emails = Object.fromEntries(app.data.accounts.map(a => [a.id, a.email]));
    saveAs(`da-wa-dawa-grades-${today()}.csv`, gradesCsv(app.program, answerKeys(), app.data.students, emails, app.data.activity), 'text/csv;charset=utf-8');
  },
  async 'export-all'() { saveAs(`da-wa-dawa-database-${today()}.json`, JSON.stringify(await api.exportAll(), null, 2), 'application/json'); }
};

// يبدأ من أحدث نسخة في الخادم، فلا يمحو تعديل شخص تعديل غيره
async function commitContests(change) {
  const contests = change((await api.loadProgram()).contests || []);
  if (contests.length > 50) fail('الحد 50 مسابقة. احذف مسابقة قديمة أولاً');
  await api.saveContests(contests);
  app.program.contests = contests;
}
async function commitAds(list, changed, deletedId) {
  if (list.filter(a => a.visible).length > 8) fail('الحد 8 إعلانات ظاهرة. أخفِ إعلاناً أولاً');
  await api.saveAds(list, changed, deletedId);
  app.data.ads = list;
  app.site = await api.loadSite();
}

const changes = {
  async 'ad-image'(el) { if (el.files[0]) { ui.ad.image = await resizeImage(el.files[0]); render(); } },
  async logo(el) { if (el.files[0]) { ui.front.logo = await squareImage(el.files[0], 240); render(); } },
  async 'my-track'(el) {
    const { student } = app.session;
    await api.setTrack(student.id, el.value);
    student.track = el.value;
    done(`مسارك الآن: ${TRACKS[el.value]}`);
  },
  step(el) { if (el.value) actions['go-to'](el.value); },
  async reminders(el) {
    await api.setReminders(app.session.user.uid, el.checked);
    app.session.account.reminders = el.checked;
    toast(el.checked ? 'سيصلك التذكير على الإيميل' : 'أُوقف التذكير');
  }
};

// ==================== الأحداث ====================
// نماذج الدخول: زر Enter يعمل، والخطأ يظهر داخل النموذج
const forms = {
  in: (email, password) => { if (!password) fail('اكتب كلمة المرور'); return api.signInEmail(email, password); },
  up: (email, password) => { if (password.length < 8) fail('كلمة المرور 8 أحرف على الأقل'); return api.signUpEmail(email, password); },
  async reset(email) { await api.resetPassword(email); ui.auth.sent = true; render(); }
};
document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, submit = form.querySelector('[type="submit"]'), error = form.querySelector('.form-error');
  if (submit.disabled) return;
  submit.disabled = true;
  error.textContent = '';
  try {
    const email = normalizeEmail(form.elements.email.value);
    if (!email) fail('اكتب إيميلاً صحيحاً');
    ui.auth.email = email;
    await forms[form.dataset.submit](email, form.elements.password?.value || '');
  } catch (x) {
    if (error.isConnected) error.textContent = errorText(x); else toast(errorText(x));
    if (!x.userMessage && !/^auth\//.test(x.code)) console.error(x);
  }
  submit.disabled = false;
});
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (el) run(() => actions[el.dataset.action]?.(el.dataset.id, el), el);
});

function readBound(el) {
  const path = el.dataset.bind;
  if (el.type === 'radio' && !el.checked) return;
  setPath(path, el.type === 'checkbox' ? el.checked : el.type === 'radio' && el.value !== '' && !isNaN(el.value) ? Number(el.value) : el.value);
  if (path.startsWith('answers.')) localStorage.setItem(answersKey(), JSON.stringify(ui.answers));
}
document.addEventListener('input', e => {
  const path = e.target.dataset.bind;
  if (!path) return;
  readBound(e.target);
  for (const [prefix, id, view] of LIVE) if (path.startsWith(prefix)) { $(id).innerHTML = String(view()); mountBook(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.type === 'file') el.parentElement.querySelector('.file-name').textContent = el.files[0]?.name || 'لم تختر ملفاً';
  if (el.dataset.change) run(() => changes[el.dataset.change](el));
  if (!el.dataset.bind) return;
  readBound(el);
  if (el.dataset.bind === 'remind.session') {
    ui.remind.text = reminderText(upcomingSessions(app.program, today()).find(s => s.id === el.value), siteUrl(), texts().bookTitle);
  }
  if (el.dataset.bind === 'person.preset') {
    if (el.value) ui.person.perms = presetPerms(el.value);
    render();
  }
  if ('render' in el.dataset) render();
});

// ==================== التشغيل ====================
function applyTheme(theme) {
  const light = theme === 'light';
  document.body.classList.toggle('theme-light', light);
  $('themeToggleBtn').textContent = light ? '🌙' : '☀️';
  $('themeToggleBtn').setAttribute('aria-label', light ? 'التبديل إلى الوضع الداكن' : 'التبديل إلى الوضع الفاتح');
}
applyTheme(localStorage.getItem(THEME_KEY) || 'dark');
try { applyBrand(JSON.parse(localStorage.getItem(BRAND_KEY))); } catch { /* نسخة محلية تالفة */ }
if (api.configured) {
  api.init();
  render();
  api.onUser(startSession);
} else {
  app.ready = true;
  render();
}
