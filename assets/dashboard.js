// الداشبورد: سجل الوحدات والنوافذ، والصفحة الواحدة التي تجمعها، والقائمة الجانبية والبحث.
import { blockingLessons, formatDate, html, lectureToForm, newContest, newLecture, searchKey, sheikhInLecture, upcomingSessions } from './core.js';
import * as v from './views-staff.js';
import { studentView } from './views-public.js';
import { app, avatar, button, can, icon, isOwner, isStaff, loading, muted, today, ui } from './ui.js';
import { packPath } from './windows.js';

const data = () => app.data;
const GROUPS = [['learn', 'التعليم'], ['people', 'الطلاب'], ['reach', 'التواصل والواجهة'], ['manage', 'الإدارة']];
const add = (seg, label) => button('open', label, { id: seg });
const exportButton = () => isOwner() && button('export-csv', 'تصدير إلى Excel', { kind: 'outline' });
const roleNeeds = () => (isOwner() ? ['roles'] : []);
const allLessons = () => v.courses().flatMap(s => s.lessons);

// الوحدات. perms: تكفي واحدة منها. needs: ما يجب تحميله قبل العرض. tile: الرقم والسطر في بطاقتها على الداشبورد
const MODULES = [
  { id: 'courses', group: 'learn', label: 'الدورات', hint: 'كل دورة تجمع محاضراتها ودروسها', perms: ['content'], needs: () => ['plan', 'lectures'], view: v.coursesView, tools: () => add('course-form:new', 'دورة جديدة'),
    wide: true, tile: () => [v.courses().length, `مفتوحة للطلاب: ${v.courses().filter(s => s.state === 'open').length}`, html`<span class="course-strip">${v.courses().map(s => html`<i class="is-${s.state}"></i>`)}</span>`] },
  { id: 'lectures', group: 'learn', label: () => (can('content') ? 'المحاضرات الحضورية' : 'محاضراتي'), hint: 'المسار الحضوري: المحاضرات وأسئلتها', perms: ['content', 'teach'], needs: () => ['plan', 'lectures'], view: v.lecturesView, tools: () => add('lecture-form:new', 'محاضرة جديدة'),
    tile: () => { const mine = data().lectures.filter(l => can('content') || l.by === app.session.email), waiting = mine.filter(l => !l.published).length; return [mine.length, waiting ? `تنتظر النشر: ${waiting}` : mine.length ? 'كلها منشورة' : 'أضف أول محاضرة']; } },
  { id: 'lessons', group: 'learn', label: 'الدروس الأونلاين', hint: 'المسار الأونلاين: الروابط والمواعيد وصفحات الكتاب', perms: ['content'], needs: () => ['plan', 'lectures'], view: v.lessonsView,
    tools: () => html`${add('lesson:new', 'درس جديد')}${button('open', 'توزيع صفحات الكتاب', { id: 'book', kind: 'outline' })}`, tile: () => [allLessons().length, `لها رابط: ${allLessons().filter(l => l.url).length}`] },
  { id: 'sheikhs', group: 'learn', label: 'المشائخ', hint: 'بياناتهم ومحاضراتهم', perms: ['content'], needs: () => ['plan', 'lectures', ...roleNeeds()], view: v.sheikhsView, tools: () => add('sheikh-form:new', 'شيخ جديد'),
    tile: () => [v.sheikhs().length, v.sheikhs().length ? v.sheikhs().slice(0, 2).map(s => s.name).join('، ') : 'أضف أول شيخ'] },
  { id: 'essays', group: 'learn', label: 'التصحيح', hint: 'الإجابات النصية واعتماد درجاتها', perms: ['teach', 'grades'], needs: () => ['lectures', 'essays', ...(can('grades') ? ['students'] : [])], view: v.essaysView,
    tile: () => { const n = data().counts.pending + data().counts.graded; return [n, n ? 'إجابات تنتظر' : 'لا شيء ينتظر']; } },
  { id: 'accounts', group: 'people', label: 'الطلاب', hint: 'مساراتهم ودخولهم وإنجازهم', perms: ['grades'], needs: () => ['lectures', 'students', 'activity', ...(isOwner() ? ['accounts'] : [])], view: v.accountsView, tools: exportButton,
    tile: () => [data().counts.total, `دخلوا اليوم: ${data().counts.today}`] },
  { id: 'grades', group: 'people', label: 'الترتيب', hint: 'لوحة الصدارة والنسب', perms: ['grades'], needs: () => ['lectures', 'students'], view: v.gradesView, tools: exportButton, tile: () => [, 'المراكز والنسب'] },
  { id: 'contests', group: 'people', label: 'المسابقات', hint: 'الأولويات والفائزون', perms: ['contests'], needs: () => ['lectures', 'students', 'activity'], view: v.contestsView, tools: () => add('contest-form:new', 'مسابقة جديدة'),
    tile: () => [v.contests().length, `أُعلن فائزوها: ${v.contests().filter(c => c.winners).length}`] },
  { id: 'ads', group: 'reach', label: 'الإعلانات', hint: 'الصور والإعلانات في الصفحة الرئيسية', perms: ['media'], needs: () => ['ads'], view: v.adsTabView, tools: () => add('ad-form:new', 'إعلان جديد'), tile: () => [app.site.ads.length, 'ظاهرة للزوار'] },
  { id: 'remind', group: 'reach', label: 'التذكير', hint: 'واتساب والإيميل وصفحة الطلاب', perms: ['remind'], needs: () => (isOwner() ? ['students', 'accounts'] : []), view: v.remindView, tile: () => [, 'واتساب وإيميل'] },
  { id: 'front', group: 'reach', label: 'الواجهة', hint: 'اسم المنصة وشعارها ونصوص الصفحة الرئيسية', perms: ['front'], view: v.frontView, tile: () => [, 'النصوص والشعار'] },
  { id: 'people', group: 'manage', label: 'الصلاحيات', hint: 'فريق البرنامج وما يستطيع كل شخص فعله', perms: ['people'], needs: () => ['requests', ...roleNeeds()], view: v.peopleView, tools: () => add('person-form:new', 'إضافة شخص'),
    tile: () => { const n = data().requests.filter(r => r.status === 'pending').length; return [data().roles?.length, n ? `طلبات تنتظر: ${n}` : 'فريق البرنامج']; } },
  { id: 'settings', group: 'manage', label: 'الإعدادات', hint: 'الإظهار والإخفاء ونسخة البيانات', perms: ['settings'], view: v.settingsView, tile: () => [, app.site.registrationOpen ? 'التسجيل مفتوح' : 'التسجيل مغلق'] },
  { id: 'student', group: 'manage', label: () => (app.session.student ? 'صفحتي' : 'معاينة الطالب'), hint: 'المنصة كما يراها الطالب', view: () => studentView(!app.session.student), tile: () => [, 'كما يراها الطلاب'] }
];
const labelOf = m => (typeof m.label === 'function' ? m.label() : m.label);
export const myModules = () => (isStaff() ? MODULES.filter(m => !m.perms || m.perms.some(can)) : []);

const lectureStart = id => {
  if (!id.startsWith('new')) return lectureToForm(data().lectures.find(l => l.id === id));
  const form = newLecture(id[3] === '.' ? id.slice(4) : v.courses()[0].id), sheikh = id[3] === '~' && v.sheikhs().find(s => s.key === id.slice(4));
  return sheikh ? { ...form, ...sheikhInLecture(sheikh) } : form;
};
const CONTENT = ['plan', 'lectures'];
// نوافذ السجلات. draft: اسم مسودتها في ui، و start: كيف تبدأ (undefined إن لم يعد السجل موجوداً)
const RECORDS = {
  course: { perms: ['content'], needs: () => CONTENT, view: v.courseWindow },
  'course-form': { perms: ['content'], needs: () => CONTENT, view: v.courseForm, draft: 'course', start: id => (id === 'new' ? v.newCourse() : v.courseOf(id) && v.courseDraft(v.courseOf(id))) },
  lecture: { perms: ['content', 'teach'], needs: () => CONTENT, view: v.lectureWindow },
  'lecture-form': { perms: ['content', 'teach'], needs: () => CONTENT, view: v.lectureForm, draft: 'lecture', start: id => (id.startsWith('new') || data().lectures.some(l => l.id === id) ? lectureStart(id) : undefined) },
  lesson: { perms: ['content'], needs: () => CONTENT, view: v.lessonForm, draft: 'lesson', start: v.lessonDraft },
  book: { perms: ['content'], needs: () => CONTENT, view: v.bookForm, draft: 'book', start: v.bookDraft },
  sheikh: { perms: ['content'], needs: () => CONTENT, view: v.sheikhWindow },
  'sheikh-form': { perms: ['content'], needs: () => CONTENT, view: v.sheikhForm, draft: 'sheikh', start: v.sheikhDraft },
  student: { perms: ['grades'], needs: () => ['lectures', 'students', 'activity', ...(isOwner() ? ['accounts'] : [])], view: v.studentWindow },
  contest: { perms: ['contests'], needs: () => ['lectures', 'students', 'activity'], view: v.contestWindow },
  'contest-form': { perms: ['contests'], view: v.contestForm, draft: 'contest', start: id => (id === 'new' ? { ...newContest(), count: '3' } : startFrom(v.contests(), id, c => ({ ...c, count: String(c.count) }))) },
  'ad-form': { perms: ['media'], needs: () => ['ads'], view: v.adForm, draft: 'ad', start: id => (id === 'new' ? { id: '', title: '', text: '', link: '', image: '' } : startFrom(data().ads, id)) },
  'person-form': { perms: ['people'], needs: () => ['requests', ...roleNeeds()], view: v.personForm, draft: 'person', start: id => (id === 'new' ? v.blankPerson() : startFrom(data().roles || [], id, v.personFrom)) },
  new: { view: createMenu }, search: { needs: () => (can('content') || can('teach') ? CONTENT : []), view: searchWindow }, inbox: { needs: homeNeeds, view: inboxWindow }, me: { view: meWindow }
};
const startFrom = (list, id, change = x => x) => { const found = list.find(x => x.id === id); return found && change(structuredClone(found)); };
const split = seg => { const i = seg.indexOf(':'); return i < 0 ? [seg, ''] : [seg.slice(0, i), seg.slice(i + 1)]; };
const recordOf = seg => { const r = Object.hasOwn(RECORDS, split(seg)[0]) && RECORDS[split(seg)[0]]; return r && (!r.perms || r.perms.some(can)) ? r : null; };

// ما لا يملك صلاحيته أو ليس نافذة معروفة يُحذف من المسار
export function cleanPath([first = 'home', ...rest]) {
  const base = myModules().some(m => m.id === first) ? first : 'home';
  return base === first || first === 'home' ? [base, ...rest.filter(recordOf)] : ['home'];
}
function homeNeeds() {
  return [...(can('content') || can('teach') ? CONTENT : []), ...(['teach', 'grades', 'contests'].some(can) ? ['counts'] : []), ...(can('people') ? ['requests'] : []), ...roleNeeds()];
}
export const pathNeeds = path => [...new Set([...homeNeeds(), ...(MODULES.find(m => m.id === path[0])?.needs?.() || []), ...path.slice(1).flatMap(seg => recordOf(seg)?.needs?.() || [])])];

// ==================== المسودات ====================
const opened = {}; // لكل مسودة: السجل الذي بدأت منه وشكلها حينها، لنعرف هل تغيّرت
function ensureDraft(seg) {
  const [, id] = split(seg), { draft, start } = recordOf(seg);
  if (!draft || (ui[draft] && opened[draft]?.id === id)) return true;
  const value = start(id);
  if (!value) return false;
  ui[draft] = value;
  opened[draft] = { id, clean: JSON.stringify(value) };
  return true;
}
export function isDirty(seg) { const draft = recordOf(seg)?.draft; return Boolean(draft && ui[draft] && JSON.stringify(ui[draft]) !== opened[draft]?.clean); }
export function dropDraft(seg) { const draft = recordOf(seg)?.draft; if (draft) ui[draft] = null; }

// ==================== ما يُعرض ====================
const ready = needs => (needs?.() || []).every(n => data()[n]);
export function windowModel() {
  const m = MODULES.find(x => x.id === ui.path[0]);
  if (!m) return null;
  const ok = ready(m.needs);
  return { key: m.id, title: labelOf(m), hint: m.hint, icon: m.id, tone: m.group, body: ok ? m.view() : loading, tools: ok && m.tools?.(), refresh: ok && m.needs };
}
export function recordModel() {
  const seg = ui.path.length > 1 && ui.path.at(-1);
  if (!seg) return null;
  const record = recordOf(seg), base = { key: ui.path.join('/'), nested: ui.path.length > 2, icon: 'home', tone: 'learn' };
  if (!ready(record.needs)) return { ...base, title: 'جارٍ الفتح', body: loading };
  const model = ensureDraft(seg) && record.view(split(seg)[1]);
  return { ...base, ...(model || { title: 'لم يعد موجوداً', body: muted('حُذف هذا السجل أو تغيّر.') }) };
}

// ==================== الداشبورد ====================
// ما ينتظر الشخص: العدد، ثم الوصف، ثم الوحدة التي تُفتح
const tasks = () => [
  isOwner() && [data().requests.length, 'طلبات إضافة أشخاص تنتظر موافقتك', 'people'],
  can('grades') && [data().counts.graded, 'درجات تنتظر اعتمادك', 'essays'],
  can('teach') && [data().counts.pending, 'إجابات تنتظر التصحيح', 'essays'],
  can('content') && [data().lectures.filter(l => !l.published).length, 'محاضرات تنتظر النشر', 'lectures'],
  can('content') && [blockingLessons(app.program, Date.now()).length, 'دروس مفتوحة بلا رابط ولا صفحات، ويتوقف الطلاب عندها', 'lessons']
].filter(t => t && t[0] > 0);
const taskList = () => tasks().map(([n, text, id]) => html`<button type="button" class="task" data-action="tab" data-id="${id}"><span class="medal-number">${n}</span><span class="grow">${text}</span>${icon('open')}</button>`);
function tile(m) {
  const [value, text, extra] = m.tile();
  return html`<button type="button" class="tile ${m.wide ? 'tile-wide' : ''}" data-action="tab" data-id="${m.id}" data-tilt><span class="tile-top"><span class="app-icon">${icon(m.id)}</span>${value !== undefined && html`<span class="tile-value">${value}</span>`}</span>
    <strong>${labelOf(m)}</strong><small>${text}</small>${extra}</button>`;
}
const moduleGroups = () => GROUPS.map(([id, label]) => [id, label, myModules().filter(m => m.group === id)]).filter(([, , list]) => list.length);

export function dashboardView() {
  if (!ready(homeNeeds)) return loading;
  const { program, session, site } = app, next = upcomingSessions(program, today()).slice(0, 3), waiting = taskList();
  return html`<div class="dash">
    <section class="dash-head"><div class="grow"><h2>أهلاً ${session.role.name}</h2><p>${formatDate(today())}</p></div>
      ${can('settings') && html`<button type="button" class="chip" data-action="tab" data-id="settings"><i class="dot ${site.registrationOpen ? 'on' : ''}"></i>التسجيل ${site.registrationOpen ? 'مفتوح' : 'مغلق'}</button>
        <button type="button" class="chip" data-action="tab" data-id="settings"><i class="dot ${program.portalOpen ? 'on' : ''}"></i>صفحة الطلاب ${program.portalOpen ? 'ظاهرة' : 'مخفية'}</button>`}</section>
    <aside class="dash-side">
      <section class="panel-card"><h3>ينتظرك الآن</h3>${waiting.length ? waiting : muted('لا شيء ينتظرك الآن.')}</section>
      <section class="panel-card"><div class="row-between"><h3>المواعيد القادمة</h3>${next.length > 0 && can('remind') && button('tab', 'إرسال تذكير', { id: 'remind', small: true, kind: 'outline' })}</div>
        ${next.length === 0 && muted('لا توجد مواعيد قادمة.')}
        ${next.map(s => html`<div class="agenda">${v.dateBadge(s.date)}<div class="grow"><strong>${s.title}</strong><small>${s.kind === 'online' ? 'أونلاين' : 'حضوري'}${s.time && `، الساعة ${s.time}`}</small></div></div>`)}</section>
    </aside>
    <div class="dash-main">${moduleGroups().map(([id, label, list]) => html`<section class="tile-group" data-tone="${id}"><h3>${label}</h3><div class="tiles">${list.map(tile)}</div></section>`)}</div>
  </div>`;
}

// ==================== القائمة والأدوات ====================
const waitingRequests = () => (isOwner() && data().requests?.length) || 0;
const badge = n => n > 0 && html`<span class="badge" aria-label="ينتظرك: ${n}">${n}</span>`;
const navItem = (id, label, n = 0) => html`<button type="button" class="nav-btn ${ui.path[0] === id ? 'active' : ''}" data-action="tab" data-id="${id}" ${ui.path[0] === id && html`aria-current="page"`}>${icon(id)}<span>${label}</span>${badge(n)}</button>`;
export const navView = () => html`${navItem('home', 'الداشبورد')}${moduleGroups().map(([id, label, list]) => html`<div class="nav-group" data-tone="${id}"><span class="nav-label">${label}</span>${list.map(m => navItem(m.id, labelOf(m), m.id === 'people' ? waitingRequests() : 0))}</div>`)}`;
export const toolsView = () => html`<button type="button" class="search-btn" data-action="search">${icon('search')}<span>ابحث عن طالب أو محاضرة أو شيخ</span></button>
  ${creatable().length > 0 && html`<button type="button" class="btn add-btn" data-action="open" data-id="new">${icon('plus')}<span>إضافة</span></button>`}
  <button type="button" class="icon-btn" data-action="open" data-id="inbox" aria-label="ما ينتظرك">${icon('remind')}${badge(ready(homeNeeds) ? tasks().reduce((a, [n]) => a + n, 0) : 0)}</button>
  <button type="button" class="me-btn" data-action="open" data-id="me" aria-label="حسابي">${avatar(app.session.role.name)}</button>`;
// شريط الجوال: الداشبورد، وأهم وحدتين له، والإضافة، والبحث
const DOCK = ['courses', 'accounts', 'lectures', 'essays', 'ads', 'contests', 'remind', 'people', 'settings', 'front', 'student'];
export function dockView() {
  const mine = DOCK.map(id => myModules().find(m => m.id === id)).filter(Boolean).slice(0, 2);
  const item = m => navItem(m.id, labelOf(m).split(' ')[0]);
  return html`${navItem('home', 'الداشبورد')}${mine[0] && item(mine[0])}${creatable().length > 0 && html`<button type="button" class="dock-add" data-action="open" data-id="new" aria-label="إضافة">${icon('plus')}</button>`}${mine[1] && item(mine[1])}
    <button type="button" class="nav-btn" data-action="search">${icon('search')}<span>بحث</span></button>`;
}

const CREATE = [['course-form:new', 'دورة', 'courses', ['content']], ['lecture-form:new', 'محاضرة حضورية', 'lectures', ['content', 'teach']], ['lesson:new', 'درس أونلاين', 'lessons', ['content']], ['sheikh-form:new', 'شيخ', 'sheikhs', ['content']],
  ['contest-form:new', 'مسابقة', 'contests', ['contests']], ['ad-form:new', 'إعلان', 'ads', ['media']], ['person-form:new', 'شخص في الفريق', 'people', ['people']]];
const creatable = () => CREATE.filter(([, , , perms]) => perms.some(can));
const toneOf = id => MODULES.find(m => m.id === id)?.group || 'learn';
function createMenu() {
  return { title: 'إضافة', hint: 'اختر ما تريد إضافته', icon: 'plus', size: 'small', body: html`<div class="tiles">${creatable().map(([seg, label, name]) => html`
    <button type="button" class="tile" data-tone="${toneOf(name)}" data-action="open" data-id="${seg}" data-extra="replace"><span class="tile-top"><span class="app-icon">${icon(name)}</span></span><strong>${label}</strong></button>`)}</div>` };
}
function inboxWindow() { return { title: 'ما ينتظرك', icon: 'remind', tone: 'reach', size: 'small', body: tasks().length ? taskList() : muted('لا شيء ينتظرك الآن.') }; }
function meWindow() {
  const { role, email } = app.session, light = document.body.classList.contains('theme-light');
  return { title: role.name, hint: v.roleTitle(role), icon: 'user', tone: 'manage', size: 'small', body: html`<div class="person-head">${avatar(role.name)}<div class="grow"><bdi>${email}</bdi></div></div>
    <div class="actions stretch">${button('toggle-theme', light ? 'الوضع الداكن' : 'الوضع الفاتح', { kind: 'outline' })}${button('tab', app.session.student ? 'صفحتي' : 'معاينة صفحة الطالب', { id: 'student', kind: 'outline' })}${button('sign-out', 'تسجيل الخروج', { kind: 'danger' })}</div>` };
}

// ==================== البحث ====================
function searchWindow() {
  return { title: 'بحث', icon: 'search', size: 'small', body: html`<label class="sr-only" for="search">ابحث</label><input id="search" type="search" class="search-input" data-bind="search" value="${ui.search}" placeholder="اسم طالب أو محاضرة أو درس أو شيخ" maxlength="80" autocomplete="off">
    <div id="searchResults">${searchResults()}</div>` };
}
const HITS = 6;
export function searchResults() {
  const query = searchKey(ui.search), match = text => searchKey(text).includes(query);
  const line = (path, name, title, sub) => html`<button type="button" class="task" data-tone="${toneOf(name)}" data-action="go" data-id="${packPath(path)}"><span class="app-icon small">${icon(name)}</span><span class="grow"><strong>${title}</strong>${sub && html`<small>${sub}</small>`}</span>${icon('open')}</button>`;
  const modules = myModules().filter(m => !query || match(labelOf(m))).map(m => line([m.id], m.id, labelOf(m), m.hint));
  if (!query) return modules;
  const content = can('content') && data().plan && data().lectures, take = (list, fn) => list.slice(0, HITS).map(fn);
  const hits = [
    ...(can('grades') && data().students ? take(v.findStudents(ui.search), s => line(['accounts', `student:${s.id}`], 'accounts', s.name, 'طالب')) : []),
    ...(content ? [
      ...take(v.sheikhs().filter(s => match(s.name)), s => line(['sheikhs', `sheikh:${s.key}`], 'sheikhs', s.name, 'شيخ')),
      ...take(data().lectures.filter(l => match(`${l.title} ${l.sheikhName}`)), l => line(['lectures', `lecture:${l.id}`], 'lectures', l.title, `محاضرة، ${l.sheikhName}`)),
      ...take(allLessons().filter(l => match(l.title)), l => line(['lessons', `lesson:${l.id}`], 'lessons', l.title, 'درس أونلاين')),
      ...take(v.courses().filter(s => match(s.title)), s => line(['courses', `course:${s.id}`], 'courses', s.title, 'دورة'))] : []),
    ...modules];
  return hits.length ? hits : muted('لا توجد نتائج.');
}
export const needStudentsToSearch = () => can('grades') && !data().students;
