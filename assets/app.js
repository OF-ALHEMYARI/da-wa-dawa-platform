// التشغيل: العرض، الأحداث، والإجراءات.
import * as api from './api.js';
import { buildLecture, currentStep, finishBlock, gradesCsv, html, newQuestion, clampPct, lockedText, normalizeEmail, parseGrade, parsePages, reminderText, safeUrl, searchKey, sheikhInLecture, TRACKS, trackSteps, upcomingSessions } from './core.js';
import { $, app, can, icon, getPath, isOwner, isStaff, saveAs, setPath, siteUrl, texts, toast, today, ui, loading } from './ui.js';
import { DEFAULT_LOGO, defaultTexts } from './defaults.js';
import { publicView, registerView, studentView, verifyView } from './views-public.js';
import { flip, mountLanding, pickStep, siteNav } from './landing.js';
import { answerKeys, bookLessons, contestRanking, frontDraft, LIVE as STAFF_LIVE, PERMS, presetPerms, requestList, sheikhs } from './views-staff.js';
import { cleanPath, dashboardView, dockView, dropDraft, isDirty, navView, needStudentsToSearch, pathNeeds, recordModel, searchResults, toolsView, windowModel } from './dashboard.js';
import { goUp, isHome, mountPanel, navigate, onBrowserBack, parseHash, showWindow, unpackPath } from './windows.js';
import { mountBook, mountTilt, turn } from './book.js';
import { startActivity, stopActivity } from './activity.js';

const THEME_KEY = 'da_wa_dawa_theme';
const BRAND_KEY = 'da_wa_dawa_brand';
const FILE_LIMIT = 5e6;
const LIVE = [...STAFF_LIVE, ['search', 'searchResults', searchResults]];

// ==================== العرض ====================
function currentView() {
  if (!app.ready) return loading;
  if (app.error) return html`<section class="card narrow center"><h2>تعذر الاتصال</h2><p>${app.error}</p><div class="actions"><button type="button" class="btn" data-action="reload">إعادة المحاولة</button></div></section>`;
  if (!app.session) return publicView();
  if (app.session.unverified) return verifyView();
  if (isStaff()) return dashboardView();
  return app.session.student ? studentView(false) : registerView();
}
const load = name => {
  if (name === 'requests') return api.loadRequests(isOwner() ? '' : app.session.email);
  if (name === 'counts') return api.loadCounts({ students: can('grades') || can('contests'), essays: can('teach') || can('grades') });
  return api.loaders[name]();
};
// تظهر الصفحة بحركة خفيفة عند الانتقال إليها، لا عند كل تحديث فيها
let lastPage = '';
function markPage(view) {
  const page = [app.ready, app.session?.user.uid, ui.auth.mode].join('|');
  view.classList.toggle('enter', page !== lastPage);
  lastPage = page;
}

// يعيد رسم جزء من الصفحة مع بقاء ما فُتح فيها ومكان المؤشر
function paint(root, content) {
  const openState = new Map([...root.querySelectorAll('details[id]')].map(d => [d.id, d.open]));
  const hadFocus = root.contains(document.activeElement), focusId = hadFocus ? document.activeElement.id : '';
  root.innerHTML = String(html`${content}`);
  openState.forEach((open, id) => { const d = $(id); if (d) d.open = open; });
  root.querySelectorAll('[data-ring]').forEach(e => e.style.setProperty('--pct', `${e.dataset.ring}%`));
  if (hadFocus) ((focusId && $(focusId)) || root.closest('.win'))?.focus({ preventScroll: true });
  mountTilt(root);
  loadAdImages(root);
}

function render() {
  const view = $('view');
  const staff = Boolean(app.ready && !app.error && app.session && isStaff());
  document.body.classList.toggle('panel', staff);
  paint(view, currentView());
  markPage(view);
  renderPanel(staff);
  mountBook();
  mountLanding();
  const visitor = app.ready && !app.error && !app.session && !ui.auth.mode;
  if ($('siteNav')) paint($('siteNav'), visitor && siteNav(app.site));
  $('userBox').hidden = !app.session;
  const s = app.session;
  $('userName').textContent = s ? (s.student?.name || s.role?.name || s.user.displayName || '') : '';
}

// القائمة الجانبية والأدوات والنوافذ المفتوحة فوق الداشبورد
let lastPath = ['home'];
function renderPanel(staff) {
  if (staff) mountPanel();
  if (!$('window')) return;
  renderNav(staff);
  const record = staff && recordModel(), win = staff && windowModel();
  const opened = [showWindow('window', win || null, Boolean(record), paint), showWindow('record', record || null, false, paint)].filter(Boolean).at(-1);
  document.body.classList.toggle('has-window', Boolean(win));
  document.body.classList.toggle('has-record', Boolean(record));
  $('main').inert = Boolean(win || record);
  for (const el of [document.querySelector('header'), $('nav'), $('dock')]) el.inert = Boolean(record);
  // بعد الفتح ينتقل التركيز إلى النافذة، وبعد الإغلاق يعود إلى الزر الذي فتحها
  if (opened) $(record ? 'record' : 'window').focus({ preventScroll: true });
  else if (lastPath.length > ui.path.length || (isHome() && lastPath[0] !== 'home')) {
    (win ? $('window') : document.body).querySelector(`[data-id="${CSS.escape(lastPath.at(-1))}"]`)?.focus({ preventScroll: true });
  }
  lastPath = ui.path;
}
function renderNav(staff = document.body.classList.contains('panel')) {
  const waiting = staff && isOwner() ? app.data.requests?.length || 0 : 0;
  document.title = `${waiting ? `(${waiting}) ` : ''}${pageTitle}`;
  for (const [id, view] of [['nav', navView], ['dock', dockView], ['panelTools', toolsView]]) {
    $(id).hidden = !staff;
    paint($(id), staff ? view() : '');
  }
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
// يعرض المسار المفتوح (ui.path) ويحمّل ما ينقصه. الأعداد في الداشبورد تُحدَّث عند العودة إليها
const COUNTS_AGE = 30000;
let countsAt = 0;
const loadingNow = new Map();
async function route(force = false) {
  const { session } = app;
  ui.path = cleanPath(ui.path);
  render();
  const missing = pathNeeds(ui.path).filter(n => force || !app.data[n] || (n === 'counts' && isHome() && Date.now() - countsAt > COUNTS_AGE));
  if (!missing.length) return;
  await Promise.all(missing.map(async n => {
    if (force || !loadingNow.has(n)) loadingNow.set(n, load(n).finally(() => loadingNow.delete(n)));
    const value = await loadingNow.get(n);
    if (app.session !== session) return;
    app.data[n] = value;
    if (n === 'counts') countsAt = Date.now();
  }));
  if (app.session === session) render();
}
const open = (path, options) => { navigate(path, options); return route(); };
// بعد الحفظ أو الحذف: تُغلق النافذة العليا، أو يحل محلها سجل آخر
function leave(seg) {
  dropDraft(ui.path.at(-1));
  if (seg) navigate([...ui.path.slice(0, -1), seg], { replace: true }); else goUp();
}
onBrowserBack(() => { if (app.session && isStaff()) run(() => route()); });

// طلبات إضافة الأشخاص تصل إلى المالك وهو في أي صفحة: عند الدخول، وكل دقيقة ما دامت الصفحة أمامه
async function checkRequests() {
  if (document.hidden || !app.ready || !isOwner()) return;
  const { session } = app;
  const list = await api.loadRequests().catch(() => null);
  if (!list || app.session !== session) return;
  const known = new Set((app.data.requests || []).map(r => r.id));
  const changed = list.length !== known.size || list.some(r => !known.has(r.id));
  app.data.requests = list;
  if (!changed || !document.body.classList.contains('panel')) return;
  // بلا إعادة عرض النوافذ، فلا يضيع ما يكتبه الآن
  renderNav();
  paint($('view'), currentView());
  if ($('requestList')) paint($('requestList'), requestList());
  const added = list.filter(r => !known.has(r.id));
  if (added.length) toast(`طلب إضافة شخص ينتظر موافقتك: ${added.map(r => r.name).slice(0, 3).join('، ')}`);
}
setInterval(checkRequests, 60000);
document.addEventListener('visibilitychange', checkRequests);

async function startSession(user) {
  app.ready = false;
  app.error = '';
  app.data = {};
  countsAt = 0;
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
  if (app.session && isStaff() && !app.error) {
    ui.path = cleanPath(parseHash());
    await mountPanel(); // التنسيق قبل العرض
  }
  app.ready = true;
  render();
  if (app.session?.student?.active) startActivity(user.uid); else stopActivity();
  if (app.session && isStaff() && !app.error) await run(() => route());
  // خطة نُشرت قبل ترتيب الدروس: تُنشر من جديد مرة واحدة، فتبدأ القواعد بفرض الترتيب
  if (app.program && !app.program.steps && can('content')) api.changeContent(() => {}).then(async () => { app.program = await api.loadProgram(); }).catch(console.error);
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

// ==================== مسار الطالب ====================
// في المعاينة لا يوجد طالب، فتُعرض خطوات من لم يبدأ بعد
const mySteps = () => trackSteps(app.program, app.session.student || { answers: {}, lessons: {} });
const myStep = id => mySteps().find(s => s.id === id);
function nextText() {
  const next = currentStep(mySteps());
  return next ? `المفتوح لك الآن: «${next.title}»` : 'أكملت كل المتاح حالياً';
}
async function lessonOpened(el) {
  const { student } = app.session, id = el.closest('[data-lesson]')?.dataset.lesson, step = id && student && myStep(id);
  if (!step?.open || step.done || step.locked || student.opened?.[id]) return;
  await api.openLesson(student.id, id);
  const now = Date.now();
  (student.opened ??= {})[id] = { toMillis: () => now };
  render();
}

// ==================== الإجراءات ====================
const actions = {
  'toggle-theme'() {
    const next = document.body.classList.contains('theme-light') ? 'dark' : 'light';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
    if (document.body.classList.contains('panel')) render();
  },
  reload() { location.reload(); },
  book(step) { turn(Number(step)); },
  flip(_, el) { flip(el); },
  how: id => pickStep(id),
  'sign-in': () => api.signIn(),
  'sign-out'() { history.replaceState(null, '', location.pathname); return api.signOut(); },
  auth(mode) { ui.auth = { mode, email: ui.auth.email }; render(); scrollTo(0, 0); if (mode) $('auth.email').focus({ preventScroll: true }); },
  'show-password'(_, el) {
    const field = $('authPassword'), show = field.type === 'password';
    field.type = show ? 'text' : 'password';
    el.textContent = show ? 'إخفاء' : 'إظهار';
  },
  async 'check-verified'() { if (!await checkVerified()) fail('لم يُفعّل بعد. افتح الرابط في الرسالة أولاً'); },
  async 'resend-verification'() { await api.sendVerification(app.session.user); toast('أرسلنا الرسالة من جديد'); },
  // التنقل: وحدة من القائمة، أو نافذة سجل فوق المفتوح، أو مسار كامل من البحث
  tab: id => open([id]),
  open: (seg, el) => (el.dataset.extra === 'replace' ? open([...ui.path.slice(0, -1), seg], { replace: true }) : open([...ui.path, seg])),
  go: path => open(unpackPath(path)),
  async search() {
    if (ui.path.at(-1) === 'search') return;
    ui.search = '';
    const shown = open([...ui.path, 'search']);
    $('search')?.focus();
    await shown;
    $('search')?.focus();
  },
  close() {
    const top = ui.path.at(-1);
    if (isHome() || (ui.path.length > 1 && isDirty(top) && !confirm('لم تحفظ ما كتبته. إغلاق النافذة؟'))) return;
    leave();
    return route();
  },
  refresh: () => route(true),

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
  locked: id => toast(lockedText(myStep(id))),
  // يُسجَّل أول فتح للدرس من رابطه أو من صفحاته، والرابط نفسه يعمل في كل حال
  'open-lesson': (_, el) => lessonOpened(el),
  async 'finish-step'(id) {
    const { student } = app.session;
    const reason = finishBlock(app.program, student, myStep(id), Date.now());
    if (reason) fail(reason);
    await api.finishStep(student.id, id);
    student.lessons[id] = true;
    done(`بارك الله فيك. ${nextText()}`);
  },
  async 'submit-answers'(id) {
    const { student } = app.session;
    const lecture = app.program.lectures[id];
    const reason = finishBlock(app.program, student, { ...myStep(id), locked: false }, Date.now());
    if (reason) fail(reason);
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
    done(`وصلت إجاباتك، تقبل الله منك. ${nextText()}`);
  },
  async download(id, el) {
    lessonOpened(el).catch(console.error);
    const [parts, ...name] = el.dataset.extra.split('|');
    saveAs(name.join('|'), await api.downloadFile({ id, parts: Number(parts) }));
  },

  // ---------- المحاضرات ----------
  'add-question'() { ui.lecture.questions.push(newQuestion()); render(); },
  'remove-question'(i) { ui.lecture.questions.splice(Number(i), 1); render(); },
  async 'save-lecture'() {
    const { lecture, error } = buildLecture(ui.lecture);
    if (error) fail(error);
    lecture.rev = ui.lecture.rev || 0;
    const isNew = !ui.lecture.id;
    if (ui.lecture.published) {
      const result = await api.updatePublished(lecture);
      leave();
      await contentChanged(result, 'حُفظ التعديل وظهر للطلاب');
      return;
    }
    await api.saveLecture(lecture, ui.lecture.by || app.session.email);
    app.data.lectures = await api.loaders.lectures();
    leave(isNew ? `lecture:${lecture.id}` : '');
    done(can('content') ? 'حُفظت المحاضرة. اضغط «نشر للطلاب» لتظهر' : 'وصلت المحاضرة إلى الإدارة لنشرها');
  },
  async 'publish-lecture'(id) { await contentChanged(await api.setPublished(id, true), 'نُشرت المحاضرة'); },
  async 'hide-lecture'(id) { await contentChanged(await api.setPublished(id, false), 'أُخفيت المحاضرة. الإجابات محفوظة ولا تُحتسب حتى تظهر من جديد'); },
  async 'delete-lecture'(id) {
    if (!confirm(`حذف «${byId(app.data.lectures, id).title}» نهائياً؟ لن تُحتسب إجابات الطلاب عنها.`)) return;
    const result = await api.deleteLecture(id);
    leave();
    await contentChanged(result, 'حُذفت المحاضرة');
  },

  // ---------- الدورات والدروس والمشائخ ----------
  async 'section-up'(id) { await contentChanged(await api.moveSectionUp(id), 'رُفعت الدورة'); },
  async 'set-state'(id, el) {
    const state = el.dataset.extra;
    if (state === 'done' && !confirm('إنهاء الدورة؟ يبقى محتواها ظاهراً للطلاب، ولا تُقبل إجابات جديدة.')) return;
    await contentChanged(await api.saveSection(id, { state }), state === 'open' ? 'فُتحت الدورة للطلاب' : 'انتهت الدورة');
  },
  async 'delete-section'(id) {
    if (!confirm(`حذف دورة «${byId(app.data.plan.sections, id).title}» ودروسها نهائياً؟ لإخفائها فقط غيّر حالتها إلى «مخفية».`)) return;
    const result = await api.deleteSection(id);
    dropDraft(ui.path.at(-1));
    navigate(ui.path.filter(seg => seg !== `course:${id}` && seg !== `course-form:${id}`), { replace: true });
    await contentChanged(result, 'حُذفت الدورة');
  },
  async 'save-section'() {
    const { title, state, programWeight, inPersonWeight } = ui.course;
    if (!title.trim()) fail('اكتب عنوان الدورة');
    const inPerson = clampPct(inPersonWeight), id = ui.path.at(-1).slice('course-form:'.length), isNew = id === 'new';
    const patch = { title: title.trim(), state, programWeight: clampPct(programWeight), inPersonWeight: inPerson, onlineWeight: 100 - inPerson };
    const newId = isNew && `sec-${crypto.randomUUID()}`;
    const result = await (isNew ? api.addSection(newId, patch) : api.saveSection(id, patch));
    leave(isNew ? `course:${newId}` : '');
    await contentChanged(result, isNew ? 'أُضيفت الدورة' : 'حُفظت الدورة');
  },
  async 'save-lesson'() {
    const { sectionId, ...draft } = ui.lesson;
    const lesson = { ...draft, id: draft.id || `on-${crypto.randomUUID()}`, title: draft.title.trim(), url: draft.url.trim() };
    if (!lesson.title) fail('اكتب عنوان الدرس');
    if (lesson.url && !safeUrl(lesson.url)) fail('رابط الدرس يجب أن يبدأ بـ https://');
    const result = await api.saveLesson(sectionId, lesson);
    leave();
    await contentChanged(result, 'حُفظ الدرس');
  },
  async 'delete-lesson'(id) {
    if (!confirm(`حذف درس «${ui.lesson.title}» نهائياً؟`)) return;
    const result = await api.deleteLesson(id);
    leave();
    await contentChanged(result, 'حُذف الدرس');
  },
  async 'save-sheikh'() {
    const sheikh = Object.fromEntries(Object.entries(ui.sheikh).map(([k, x]) => [k, x.trim().replace(/[^\S\n]+/g, ' ')]));
    if (!sheikh.name) fail('اكتب اسم الشيخ');
    const key = ui.path.at(-1).slice('sheikh-form:'.length), old = key === 'new' ? '' : key, next = `sheikh:${searchKey(sheikh.name)}`;
    const result = await api.saveSheikh(old, sheikh);
    dropDraft(ui.path.at(-1));
    // تغيّر الاسم يغيّر مفتاح نافذته تحت النموذج
    const base = ui.path.slice(0, -1), under = base.at(-1) === `sheikh:${old}`;
    if (under && next !== `sheikh:${old}`) navigate([...base.slice(0, -1), next], { replace: true }); else leave(under ? '' : next);
    await contentChanged(result, 'حُفظت بيانات الشيخ');
  },
  async 'delete-sheikh'(key) {
    if (!confirm('حذف الشيخ من الدليل؟')) return;
    const result = await api.deleteSheikh(key);
    leave();
    await contentChanged(result, 'حُذف من الدليل');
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
    leave();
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
    leave(contest.id ? '' : `contest:${next.id}`);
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
    leave();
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
    leave();
    done(old ? 'حُفظ التعديل' : 'نُشر الإعلان في الواجهة');
  },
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
    leave();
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
      leave();
      done('وصل الطلب إلى الرئيس. تعمل الصلاحيات بعد موافقته');
      return;
    }
    await api.saveRole({ email, name, title, perms, by: byId(app.data.roles, email)?.by });
    app.data.roles = await api.loaders.roles();
    leave();
    done('حُفظت الصلاحيات. تظهر لصاحبها عند دخوله أو تحديث الصفحة');
  },
  'all-perms'(all) { ui.person.perms = Object.fromEntries(PERMS.map(([id]) => [id, Boolean(all)])); render(); },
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
  async 'delete-person'(id) {
    if (!confirm(`إزالة كل صلاحيات ${id}؟`)) return;
    await api.deleteRole(id);
    app.data.roles = app.data.roles.filter(r => r.id !== id);
    leave();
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
  // إكمال درس عن الطالب، أو إلغاء إكماله. el.dataset.extra: الطالب
  async 'set-step'(id, el) {
    const [studentId, value] = el.dataset.extra.split('|'), s = byId(app.data.students, studentId), isDone = value === 'done';
    if (!isDone && !confirm('إلغاء إكمال هذا الدرس؟ يُغلق ما بعده على الطالب حتى يكمله من جديد.')) return;
    await api.setStep(s, id, isDone);
    s.lessons[id] = isDone;
    if (!isDone && s.opened) delete s.opened[id];
    done(isDone ? 'حُسب الدرس مكتملاً، وفُتح ما بعده' : 'أُلغي الإكمال');
  },
  async 'delete-student'(id) {
    const s = byId(app.data.students, id);
    if (!confirm(`حذف «${s.name}» وجميع إجاباته نهائياً؟`)) return;
    await api.deleteStudent(s);
    for (const name of ['students', 'accounts']) app.data[name] = app.data[name]?.filter(x => x.id !== id);
    app.data.counts = null;
    leave();
    done('حُذف الحساب');
  },
  async 'save-settings'() {
    const { registrationOpen, portalOpen, whatsappUrl } = ui.settings, minutes = Math.round(clampPct(ui.settings.lessonMinutes));
    if (whatsappUrl && !safeUrl(whatsappUrl)) fail('رابط واتساب يجب أن يبدأ بـ https://');
    const next = { registrationOpen, portalOpen, whatsappUrl: safeUrl(whatsappUrl), lessonMinutes: minutes };
    await api.setSettings(next);
    app.site.registrationOpen = registrationOpen;
    Object.assign(app.program, { portalOpen, whatsappUrl: next.whatsappUrl, lessonMinutes: minutes });
    done('حُفظت الإعدادات');
  },
  async 'save-front'() {
    const front = frontDraft();
    if (!front.texts.title) fail('اكتب اسم المنصة');
    // يُحفظ ما يخالف النص الأصلي فقط، فيصل إلى الموقع أي تحسين لاحق للنصوص التي لم تُغيّر
    front.texts = Object.fromEntries(Object.entries(front.texts).filter(([k, v]) => v !== defaultTexts[k]));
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
  sheikh(el) {
    const sheikh = sheikhs().find(s => s.key === el.value);
    if (sheikh) { Object.assign(ui.lecture, sheikhInLecture(sheikh)); render(); }
  },
  step(el) {
    if (!el.value) return;
    const step = myStep(el.value.slice(el.value.indexOf('_') + 1));
    if (step?.locked) { el.value = ''; toast(lockedText(step)); } else actions['go-to'](el.value);
  },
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
  const refresh = () => { for (const [prefix, id, view] of LIVE) if (path.startsWith(prefix) && $(id)) { paint($(id), view()); mountBook(); mountLanding(); } };
  refresh();
  // أسماء الطلاب لا تُقرأ للبحث إلا عند كتابة أول حرف
  if (path === 'search' && needStudentsToSearch()) run(async () => { app.data.students = await load('students'); refresh(); });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'search') $('searchResults').querySelector('button')?.click();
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
  $('themeToggleBtn').innerHTML = String(icon(light ? 'moon' : 'sun'));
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
