// لوحة الإدارة. كل شخص يرى الصفحات التي مُنح صلاحيتها، والقواعد في firestore.rules تفرض ذلك.
import { activitySummary, CRITERIA, dayDate, dayNumber, formatDate, formatLast, formatMinutes, formatTime, gmailLinks, hasContent, html, rankContest, rankStudents, reminderText, searchKey, studentMetrics, trackOf, TRACKS, upcomingSessions, whatsappLink } from './core.js';
import { BOOK, DEFAULT_LOGO } from './defaults.js';
import { heroView, studentView, topicsView } from './views-public.js';
import { app, area, button, can, check, fileButton, filePicker, icon, input, isOwner, isStaff, lectureCard, muted, pill, select, siteUrl, stat, texts, today, ui } from './ui.js';

export const PERMS = [
  ['content', 'المحتوى', 'المحاضرات الحضورية والدروس الأونلاين والأقسام وصفحات الكتاب: إضافة وتعديل ونشر وإخفاء'],
  ['teach', 'التدريس', 'إضافة محاضراته، وتصحيح الإجابات النصية بلا أسماء'],
  ['grades', 'الطلاب والدرجات', 'أسماء الطلاب ومساراتهم ودخولهم وإجاباتهم ودرجاتهم، واعتماد التصحيح'],
  ['contests', 'المسابقات', 'إنشاء المسابقات وتحديد أولوياتها وإعلان الفائزين، ويرى أسماء الطلاب ودرجاتهم ودخولهم'],
  ['media', 'الإعلانات', 'رفع الصور والإعلانات في الصفحة الرئيسية'],
  ['remind', 'التذكير', 'نشر التنبيهات وإرسالها بواتساب'],
  ['front', 'الواجهة', 'اسم المنصة وشعارها ونصوص الصفحة الرئيسية والكتاب'],
  ['settings', 'الإعدادات', 'فتح التسجيل وإغلاقه، وإظهار صفحة الطلاب وإخفاؤها، ورابط واتساب'],
  ['people', 'إضافة أشخاص', 'يطلب إضافة شخص بصلاحيات، ولا يُضاف قبل موافقة الرئيس']
];
const ALL = PERMS.map(([id]) => id);
// الصفة تحدد صلاحيات مقترحة، ويمكن تعديل كل واحدة بعدها
export const TITLES = { 'مدير البرنامج': ALL, 'مشرف المحتوى': ['content'], 'شيخ': ['teach'], 'مسؤول الطلاب': ['grades', 'contests'], 'إعلامي': ['media'], 'مسؤول التواصل': ['media', 'remind'] };
const OWNER_ONLY = ['الموافقة على الأشخاص، وتعديل صلاحياتهم وإزالتهم', 'إيميلات الطلاب، وإيقاف حساباتهم وحذفها', 'سحب قاعدة البيانات'];

// أقسام اللوحة، وفي كل قسم صفحات قليلة. يرى الشخص ما تسمح به صلاحيته فقط
const GROUPS = [
  { id: 'home', label: 'الرئيسية' },
  { id: 'content', label: 'المحتوى' },
  { id: 'students', label: 'الطلاب' },
  { id: 'reach', label: 'التواصل' },
  { id: 'manage', label: 'الإدارة' }
];
// perms: تكفي واحدة منها. needs: ما يجب تحميله قبل عرض الصفحة
const TABS = [
  { id: 'home', group: 'home', label: 'نظرة عامة', needs: homeNeeds, view: homeView },
  { id: 'student', group: 'home', label: () => (app.session.student ? 'صفحتي' : 'معاينة الطالب'), view: () => studentView(!app.session.student) },
  { id: 'inperson', group: 'content', label: 'المسار الحضوري', perms: ['content', 'teach'], needs: () => ['plan', 'lectures'], view: inPersonView },
  { id: 'online', group: 'content', label: 'المسار الأونلاين', perms: ['content'], needs: () => ['plan', 'lectures'], view: onlineView },
  { id: 'sections', group: 'content', label: 'الأقسام', perms: ['content'], needs: () => ['plan', 'lectures'], view: sectionsView },
  { id: 'accounts', group: 'students', label: 'الطلاب', perms: ['grades'], needs: () => ['lectures', 'students', 'activity', ...(isOwner() ? ['accounts'] : [])], view: accountsView },
  { id: 'grades', group: 'students', label: 'الترتيب', perms: ['grades'], needs: () => ['lectures', 'students'], view: gradesView },
  { id: 'contests', group: 'students', label: 'المسابقات', perms: ['contests'], needs: () => ['lectures', 'students', 'activity'], view: contestsView },
  { id: 'essays', group: 'students', label: 'التصحيح', perms: ['teach', 'grades'], needs: () => ['lectures', 'essays', ...(can('grades') ? ['students'] : [])], view: essaysView },
  { id: 'ads', group: 'reach', label: 'الإعلانات', perms: ['media'], needs: () => ['ads'], view: adsTabView },
  { id: 'remind', group: 'reach', label: 'التذكير', perms: ['remind'], needs: () => (isOwner() ? ['students', 'accounts'] : []), view: remindView },
  { id: 'front', group: 'manage', label: 'الواجهة', perms: ['front'], view: frontView },
  { id: 'people', group: 'manage', label: 'الصلاحيات', perms: ['people'], needs: () => ['requests', ...(isOwner() ? ['roles'] : [])], view: peopleView },
  { id: 'settings', group: 'manage', label: 'الإعدادات', perms: ['settings'], view: settingsView }
];
export const myTabs = () => (isStaff() ? TABS.filter(t => !t.perms || t.perms.some(can)) : []);
export const myGroups = () => GROUPS.map(g => ({ ...g, tabs: myTabs().filter(t => t.group === g.id) })).filter(g => g.tabs.length);

const badge = n => n > 0 && html` <span class="badge" aria-label="طلبات تنتظر موافقتك">${n}</span>`;
const waitingRequests = tab => (isOwner() && (tab === 'people' || tab === 'manage') ? data().requests?.length || 0 : 0);
export const navView = () => myGroups().map(g => {
  const active = g.tabs.some(t => t.id === ui.tab);
  return html`<button type="button" class="nav-btn ${active ? 'active' : ''}" data-action="group" data-id="${g.id}" ${active && html`aria-current="true"`}>${icon(g.id)}<span>${g.label}</span>${badge(waitingRequests(g.id))}</button>`;
});
export function subnavView() {
  const tabs = myGroups().find(g => g.tabs.some(t => t.id === ui.tab))?.tabs || [];
  return tabs.length > 1 && html`<div class="segments">${tabs.map(t => html`<button type="button" class="segment ${t.id === ui.tab ? 'active' : ''}" data-action="tab" data-id="${t.id}" ${t.id === ui.tab && html`aria-current="page"`}>${typeof t.label === 'function' ? t.label() : t.label}${badge(waitingRequests(t.id))}</button>`)}</div>`;
}

const data = () => app.data;
const lecturesById = () => new Map(data().lectures.map(l => [l.id, l]));
const questionOf = essay => lecturesById().get(essay.lectureId)?.questions.find(q => q.id === essay.questionId);
export const answerKeys = () => Object.fromEntries(data().lectures.map(l =>
  [l.id, Object.fromEntries(l.questions.filter(q => q.type === 'mcq').map(q => [q.id, q.correctIndex]))]));
const essayOwner = essay => data().students.find(s => s.essays[essay.questionId] === essay.id);
const table = (label, head, rows) => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${label}"><table>
  <thead><tr>${head.map(h => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`;

// ==================== الرئيسية ====================
function homeNeeds() {
  return [...(can('content') ? ['lectures'] : []), ...(can('teach') || can('grades') ? ['counts'] : []), ...(isOwner() ? ['requests'] : [])];
}
const gradedEssays = () => data().essays.filter(e => e.status === 'graded' && essayOwner(e));

function homeView() {
  const { program, session } = app;
  const tasks = [
    isOwner() && [data().requests.length, 'طلبات إضافة أشخاص تنتظر موافقتك', 'people'],
    can('grades') && [data().counts.graded, 'درجات تنتظر اعتمادك', 'essays'],
    can('teach') && [data().counts.pending, 'إجابات تنتظر التصحيح', 'essays'],
    can('content') && [data().lectures.filter(l => !l.published).length, 'محاضرات تنتظر النشر', 'inperson']
  ].filter(t => t && t[0] > 0);
  const next = upcomingSessions(program, today())[0];
  return html`
    <section class="card"><div class="row-between"><h2>أهلاً ${session.role.name}</h2>${roleTitle(session.role) && pill('info', roleTitle(session.role))}</div>
      ${tasks.length === 0 && muted('لا شيء ينتظرك الآن.')}
      ${tasks.map(([n, text, tab]) => html`<div class="list-row"><span class="section-number">${n}</span><span class="grow">${text}</span>${button('tab', 'فتح', { id: tab, small: true })}</div>`)}</section>
    ${can('grades') && html`<div class="grid-3">
      ${stat(data().counts.total, 'الطلاب')}${stat(data().counts.today, 'دخلوا اليوم')}${stat(Object.keys(program.lectures).length, 'المحاضرات المنشورة')}</div>`}
    <div class="grid-2">
      <section class="card"><h2>الموعد القادم</h2>
        ${next ? html`<p><strong>${next.title}</strong><br><small class="muted">${next.kind === 'online' ? 'أونلاين' : 'حضوري'}، ${formatDate(next.date, next.time)}</small></p>` : muted('لا توجد مواعيد قادمة.')}
        ${next && can('remind') && html`<div class="actions">${button('tab', 'إرسال تذكير', { id: 'remind', small: true })}</div>`}</section>
      ${can('settings') && html`<section class="card"><h2>حالة المنصة</h2>
        <div class="list-row"><span class="grow">التسجيل</span>${app.site.registrationOpen ? pill('open', 'مفتوح') : pill('locked', 'مغلق')}</div>
        <div class="list-row"><span class="grow">صفحة الطلاب</span>${program.portalOpen ? pill('open', 'ظاهرة') : pill('locked', 'مخفية')}</div>
        <div class="actions">${button('tab', 'تغيير', { id: 'settings', small: true, kind: 'outline' })}</div></section>`}
    </div>`;
}

// ==================== الترتيب ====================
function gradesView() {
  const { program } = app;
  const ranked = rankStudents(program, answerKeys(), data().students);
  const medals = { 1: '🥇 الأول', 2: '🥈 الثاني', 3: '🥉 الثالث' };
  const podium = ranked.filter(s => s.rank <= 3 && s.overallPct > 0).slice(0, 3);
  return html`
    <section class="card">
      <div class="row-between"><h2>لوحة الصدارة</h2><div class="actions">${button('refresh', 'تحديث', { small: true, kind: 'outline' })}
        ${isOwner() && button('export-csv', 'تصدير إلى Excel', { small: true, kind: 'outline' })}</div></div>
      ${ranked.length === 0 ? muted('لم يسجل أي طالب بعد.') : html`
        <div class="podium">${podium.map(s => html`<div class="podium-card rank-${s.rank}" data-tilt><div class="medal">${medals[s.rank]}</div><h3>${s.name}</h3><div class="podium-score">${s.overallPct}%</div></div>`)}</div>
        ${table('درجات الطلاب', ['المركز', 'الطالب', ...program.sections.map((_, i) => `القسم ${i + 1}`), 'العامة'], ranked.map(s => html`
          <tr><td>${s.rank}</td><td><strong>${s.name}</strong></td>${s.breakdown.map(b => html`<td title="حضوري ${b.inPersonPct}% / أونلاين ${b.onlinePct}%">${b.sectionTotalPct}%</td>`)}<td><strong class="accent">${s.overallPct}%</strong></td></tr>`))}`}
    </section>`;
}

// ==================== المسابقات ====================
const MEDALS = ['🥇', '🥈', '🥉'];
const contestScope = c => [c.track ? `المسار ${TRACKS[c.track]}` : 'كل المسارات', c.sectionId ? app.program.sections.find(s => s.id === c.sectionId)?.title || 'قسم مخفي' : 'كل الأقسام',
  c.from && `من ${formatDate(c.from)}`, c.to && `إلى ${formatDate(c.to)}`].filter(Boolean).join('، ');
export const contestRanking = c => rankContest(app.program, answerKeys(), data().students, data().activity, c);

function contestsView() {
  if (ui.contest) return contestForm(ui.contest);
  const list = app.program.contests || [];
  return html`<section class="card"><div class="row-between"><h2>المسابقات</h2><div class="actions">${button('refresh', 'تحديث', { small: true, kind: 'outline' })}${button('new-contest', 'مسابقة جديدة')}</div></div>
      ${muted('أنت تحدد أولويات الترتيب، والمنصة ترتب الطلاب بها. ولا يُعلن فائز قبل أن تضغط «إعلان الفائزين».')}
      ${list.length === 0 && muted('لا توجد مسابقات بعد.')}</section>
    ${list.map(contestCard)}`;
}
function contestCard(c) {
  const ranked = contestRanking(c);
  return html`<section class="card" id="contest_${c.id}"><div class="row-between"><h2>${c.title}</h2>${c.winners ? pill('open', 'أُعلن الفائزون') : c.visible ? pill('info', 'ظاهرة للطلاب') : pill('locked', 'مخفية')}</div>
    <p class="muted">${contestScope(c)}</p>
    <p>الأولويات: ${c.order.map((key, i) => html`${i > 0 && ' ثم '}<strong>${CRITERIA[key].label}</strong>`)}</p>
    ${c.winners && html`<div class="notice"><strong>الفائزون المعلنون:</strong> ${c.winners.map(w => `${MEDALS[w.rank - 1] || `${w.rank}.`} ${w.name}`).join('، ')}</div>`}
    ${ranked.length === 0 ? muted('لا يوجد متنافسون بعد. يظهر الطالب هنا عندما يكون له رصيد في الأولوية الأولى.') : table(`ترتيب ${c.title}`, ['المركز', 'الطالب', ...c.order.map(key => CRITERIA[key].label)], ranked.slice(0, Math.max(10, c.count)).map(s => html`
      <tr class="${s.rank <= c.count ? 'winner' : ''}"><td>${MEDALS[s.rank - 1] || s.rank}</td><td><strong>${s.name}</strong></td>${c.order.map(key => html`<td>${CRITERIA[key].show(s.values[key])}</td>`)}</tr>`))}
    ${ranked.length > Math.max(10, c.count) && muted(`عدد المتنافسين ${ranked.length}، ويظهر أول ${Math.max(10, c.count)}.`)}
    <div class="actions">${button('announce-winners', c.winners ? 'تحديث الفائزين المعلنين' : 'إعلان الفائزين', { id: c.id, disabled: ranked.length === 0 })}
      ${c.winners && button('cancel-winners', 'إلغاء الإعلان', { id: c.id, kind: 'outline', small: true })}${button('edit-contest', 'تعديل', { id: c.id, kind: 'outline', small: true })}${button('delete-contest', 'حذف', { id: c.id, kind: 'danger', small: true })}</div></section>`;
}
function contestForm(c) {
  return html`<section class="card" id="contestForm"><h2>${c.id ? 'تعديل المسابقة' : 'مسابقة جديدة'}</h2>
    ${input('contest.title', 'اسم المسابقة (مطلوب)', { max: 100 })}${area('contest.note', 'وصف أو جائزة يراها الطلاب (اختياري)', { rows: 2, max: 400 })}
    <div class="grid-2">${select('contest.track', 'من يتنافس؟', [['', 'كل المسارات'], ['inPerson', 'المسار الحضوري'], ['online', 'المسار الأونلاين']])}
      ${select('contest.sectionId', 'الدرجات من', [['', 'كل الأقسام'], ...app.program.sections.map(s => [s.id, s.title])])}
      ${input('contest.from', 'الدخول والوقت من تاريخ (اختياري)', { type: 'date' })}${input('contest.to', 'إلى تاريخ (اختياري)', { type: 'date' })}
      ${select('contest.count', 'عدد الفائزين', [1, 2, 3, 5, 10].map(n => [String(n), n]))}</div>
    <h3>الأولويات</h3>${muted('المركز بالأولوية الأولى. ومن تساووا فيها فبالثانية، وهكذا.')}
    ${c.order.map((key, i) => html`<div class="list-row"><span class="section-number">${i + 1}</span><span class="grow">${CRITERIA[key].label}</span>${i > 0 && button('criterion-up', 'رفع للأعلى', { id: key, small: true, kind: 'outline' })}</div>`)}
    ${check('contest.visible', 'إظهار المسابقة في صفحة الطلاب')}
    <div class="actions">${button('save-contest', 'حفظ المسابقة')}${button('cancel-contest', 'إلغاء', { kind: 'outline' })}</div></section>`;
}

// ==================== المساران: الحضوري والأونلاين ====================
const STATES = [['open', 'مفتوح للطلاب'], ['soon', 'قريباً (العنوان فقط)'], ['done', 'انتهى (يُعرض بلا إجابات جديدة)'], ['hidden', 'مخفي']];
const stateLabel = s => STATES.find(([id]) => id === s)[1];
const statePill = sec => pill(hasContent(sec) ? 'open' : 'locked', stateLabel(sec.state));

// المسار الحضوري: من لديه صلاحية المحتوى يدير كل المحاضرات، والشيخ يرى محاضراته فقط
function inPersonView() {
  if (ui.lecture) return lectureForm();
  if (!can('content')) return myLecturesView();
  const pending = data().lectures.filter(l => !l.published).length;
  return html`<section class="card"><div class="row-between"><h2>المسار الحضوري</h2>${button('new-lecture', 'محاضرة جديدة')}</div>
      ${muted('محاضرات المشايخ وأسئلتها وصفحات الكتاب لكل محاضرة، مرتبة بحسب الأقسام.')}
      ${pending > 0 && html`<p class="notice">محاضرات تنتظر النشر: <strong>${pending}</strong></p>`}</section>
    ${data().plan.sections.map(sec => {
      const list = data().lectures.filter(l => l.sectionId === sec.id).sort((a, b) => a.published - b.published || (a.date || '9').localeCompare(b.date || '9'));
      return html`<section class="card" id="track_${sec.id}"><div class="row-between"><h2>${sec.title}</h2>${statePill(sec)}</div>
        ${list.length === 0 && muted('لا توجد محاضرات في هذا القسم.')}${list.map(l => lectureItem(l, sec))}
        <div class="actions">${button('new-lecture', 'إضافة محاضرة هنا', { id: sec.id, kind: 'outline', small: true })}</div></section>`;
    })}`;
}
const lectureItem = (l, sec) => html`<details class="q-block" id="pub_${l.id}"><summary><span class="grow">${l.title}${l.date && html`<br><small class="muted">${formatDate(l.date, l.time)}</small>`}</span>
    ${!l.published ? pill('pending', 'تنتظر النشر') : hasContent(sec) ? pill('open', 'ظاهرة') : pill('locked', 'تظهر عند فتح القسم')}</summary>
  ${lectureCard(l)}<ol>${l.questions.map(q => html`<li>${q.text}${q.type === 'mcq' && html`<br><small class="muted">${q.options.join('، ')}. الصحيح: ${q.options[q.correctIndex]}</small>`}</li>`)}</ol>
  ${l.file && html`<div class="actions">${fileButton(l.file)}</div>`}
  <div class="actions">${l.published ? button('hide-lecture', 'إخفاء عن الطلاب', { id: l.id, kind: 'outline', small: true }) : button('publish-lecture', 'نشر للطلاب', { id: l.id, small: true })}
    ${button('edit-lecture', 'تعديل', { id: l.id, kind: 'outline', small: true })}${button('delete-lecture', 'حذف', { id: l.id, kind: 'danger', small: true })}</div></details>`;

function myLecturesView() {
  const mine = data().lectures.filter(l => l.by === app.session.email);
  return html`<section class="card"><div class="row-between"><h2>محاضراتي</h2>${button('new-lecture', 'محاضرة جديدة')}</div>
    ${mine.length === 0 && muted('لم تضف محاضرات بعد.')}
    ${mine.map(l => html`<div class="list-row"><div class="grow"><strong>${l.title}</strong>${l.date && html`<br><small class="muted">${formatDate(l.date, l.time)}</small>`}</div>
      ${pill(l.published ? 'open' : 'pending', l.published ? 'منشورة' : 'تنتظر النشر')}${!l.published && button('edit-lecture', 'تعديل', { id: l.id, kind: 'outline', small: true })}</div>`)}
  </section>`;
}

// المسار الأونلاين: دروس كل قسم
function onlineView() {
  return html`<section class="card"><h2>المسار الأونلاين</h2>
      ${muted('دروس كل قسم: الرابط والموعد وصفحات الكتاب. افتح القسم وعدّل دروسه ثم احفظ.')}
      ${data().plan.sections.map(lessonsEditor)}</section>${bookCard()}`;
}
// ملف الكتاب يُختار مرة واحدة، وتُقتطع منه صفحات كل الدروس في المتصفح ثم تُرفع
export const bookLessons = () => data().plan.sections.flatMap(s => s.lessons);
function bookCard() {
  const lessons = bookLessons();
  ui.book ??= { before: String(BOOK.before), pages: Object.fromEntries(lessons.map(l => [l.id, l.file?.pages ?? BOOK.pages[l.id] ?? ''])) };
  return html`<section class="card" id="bookCard"><h2>توزيع صفحات الكتاب على الدروس</h2>
    ${muted('اختر ملف الكتاب كاملاً مرة واحدة، فيأخذ كل درس صفحاته منه. لا يُرفع الكتاب كله، بل الصفحات المكتوبة هنا فقط، ولا يفتحها إلا من سجل دخوله.')}
    <div class="grid-2">${filePicker('bookFile', 'ملف الكتاب (PDF)', 'application/pdf')}${input('book.before', 'عدد صفحات الملف قبل الصفحة 1 من الكتاب', { type: 'number' })}</div>
    <h3>صفحات كل درس كما طُبعت في الكتاب</h3>
    <div class="grid-2">${lessons.map(l => html`<div class="book-row">${input(`book.pages.${l.id}`, l.title, { max: 100, placeholder: 'مثال: 3-26، 86-98' })}${l.file ? pill('open', 'مرفوعة ✓') : pill('locked', 'بلا ملف')}</div>`)}</div>
    ${muted('الدرس الذي تترك صفحاته فارغة لا يتغير.')}
    <div class="actions">${button('share-book', 'تجهيز الصفحات ورفعها')}</div></section>`;
}
function lessonsEditor(sec) {
  const lessons = ui.lessons[sec.id] ??= structuredClone(sec.lessons);
  const p = `lessons.${sec.id}`;
  return html`<details class="q-block" id="online_${sec.id}"><summary><span class="grow">${sec.title}<br><small class="muted">عدد الدروس: ${sec.lessons.length}</small></span>${statePill(sec)}</summary>
    ${lessons.length === 0 && muted('لا توجد دروس في هذا القسم.')}
    ${lessons.map((l, i) => html`<fieldset class="q-block"><legend>الدرس ${i + 1}</legend>
      ${input(`${p}.${i}.title`, 'العنوان')}
      <div class="grid-2">${input(`${p}.${i}.date`, 'التاريخ', { type: 'date' })}${input(`${p}.${i}.time`, 'الوقت', { type: 'time' })}</div>
      ${input(`${p}.${i}.url`, 'رابط الدرس (Zoom أو YouTube أو غيرهما)', { type: 'url', placeholder: 'https://', max: 500 })}
      ${fileField(`${p}.${i}`, l.file)}
      ${check(`${p}.${i}.hidden`, 'إخفاء هذا الدرس عن الطلاب')}
      <div class="actions">${button('remove-lesson', 'حذف الدرس', { id: sec.id, extra: i, kind: 'danger', small: true })}</div></fieldset>`)}
    <div class="actions">${button('add-lesson', 'إضافة درس', { id: sec.id, kind: 'outline' })}${button('save-lessons', 'حفظ دروس القسم', { id: sec.id })}</div>
  </details>`;
}

// الأقسام مشتركة بين المسارين: العنوان والحالة والأوزان والترتيب
function sectionsView() {
  const sum = data().plan.sections.filter(s => s.state !== 'hidden').reduce((a, s) => a + s.programWeight, 0);
  return html`<section class="card"><h2>الأقسام</h2>
    ${muted('كل قسم يجمع محاضراته الحضورية ودروسه الأونلاين. من هنا تفتحه للطلاب أو تخفيه، وتحدد وزن كل مسار.')}
    ${sum !== 100 && html`<p class="notice notice-warn">مجموع أوزان الأقسام الظاهرة ${sum}%. تُحسب النسبة العامة بالتناسب مع المجموع.</p>`}
    ${data().plan.sections.map(sectionEditor)}
    <div class="actions">${button('add-section', 'إضافة قسم', { kind: 'outline' })}</div></section>`;
}
function sectionEditor({ id, title, state, programWeight, inPersonWeight }, index) {
  ui.sections[id] ??= { title, state, programWeight, inPersonWeight };
  const p = `sections.${id}`;
  return html`<details class="q-block" id="edit_${id}"><summary><span class="grow">${title}</span>${statePill({ state })}</summary>
    <div class="grid-2">${input(`${p}.title`, 'عنوان القسم')}${select(`${p}.state`, 'حالة القسم', STATES)}</div>
    <div class="grid-weights">${input(`${p}.programWeight`, 'وزنه من البرنامج %', { type: 'number' })}${input(`${p}.inPersonWeight`, 'المسار الحضوري %', { type: 'number' })}
      <p class="hint">المسار الأونلاين يكمل الباقي إلى 100%.</p></div>
    <div class="actions">${button('save-section', 'حفظ القسم', { id })}
      ${index > 0 && button('section-up', 'رفع القسم للأعلى', { id, kind: 'outline' })}${button('delete-section', 'حذف القسم', { id, kind: 'danger' })}</div>
  </details>`;
}

// رفع PDF كامل ثم اقتطاع الصفحات المطلوبة منه في المتصفح
function fileField(path, file) {
  return html`<div class="file-field"><strong>صفحات الكتاب</strong>
    ${file ? html`<div class="actions">${fileButton(file)}${button('remove-file', 'إزالة الملف', { id: path, kind: 'outline', small: true })}</div>` : html`
      <div class="grid-weights">${filePicker(`${path}.pdf`, 'ملف PDF', 'application/pdf')}
        <div class="field"><label for="${path}.from">من صفحة</label><input type="number" min="1" id="${path}.from"></div>
        <div class="field"><label for="${path}.to">إلى صفحة</label><input type="number" min="1" id="${path}.to"></div></div>
      <div class="actions">${button('upload-file', 'رفع الصفحات', { id: path, kind: 'outline', small: true })}<small class="muted">أرقام الصفحات بحسب ترتيبها في ملف PDF. اتركها فارغة لرفع الملف كاملاً، والحد 5 م.ب.</small></div>`}
  </div>`;
}

function lectureForm() {
  const form = ui.lecture;
  return html`<section class="card" id="lectureForm"><h2>${form.id ? 'تعديل المحاضرة' : 'محاضرة جديدة'}</h2>
    ${form.published && html`<p class="notice notice-warn">هذه المحاضرة منشورة، ويظهر التعديل للطلاب فور الحفظ. إن كان بعضهم قد أجاب فلا تضف أسئلة ولا تغيّر الخيارات، حتى لا تتأثر درجاتهم.</p>`}
    <div class="grid-2">
      <div>${input('lecture.title', 'عنوان المحاضرة (مطلوب)')}${select('lecture.sectionId', 'القسم', data().plan.sections.map(s => [s.id, s.title]))}
        <div class="grid-2">${input('lecture.date', 'التاريخ', { type: 'date' })}${input('lecture.time', 'الوقت', { type: 'time' })}</div>
        ${area('lecture.topicSummary', 'عن المحاضرة')}${area('lecture.ibnQayyimIntent', 'ماذا أراد الإمام ابن القيم في هذا الفصل؟')}</div>
      <div>${input('lecture.sheikhName', 'اسم الشيخ (مطلوب)')}${input('lecture.sheikhDegree', 'الاختصاص الأكاديمي')}${input('lecture.sheikhField', 'المجال')}${area('lecture.sheikhBio', 'نبذة عن الشيخ')}
        ${fileField('lecture', form.file)}</div>
    </div>
    <h3>الأسئلة</h3>
    ${form.questions.length === 0 && muted('بلا أسئلة.')}
    ${form.questions.map((q, i) => html`<fieldset class="q-block"><legend>السؤال ${i + 1}</legend>
      ${select(`lecture.questions.${i}.type`, 'نوعه', [['mcq', 'اختيارات (تصحيح تلقائي)'], ['essay', 'إجابة نصية (يصححها الشيخ بلا أسماء)']], true)}
      ${input(`lecture.questions.${i}.text`, 'نص السؤال', { max: 600 })}
      ${q.type === 'essay' ? area(`lecture.questions.${i}.modelAnswer`, 'إجابة نموذجية تظهر للمصحح (اختياري)') : html`
        <p class="hint">حدد الدائرة بجانب الإجابة الصحيحة. الخيارات الفارغة لا تظهر.</p>
        ${q.options.map((opt, o) => html`<div class="choice-row">
          <input type="radio" name="correct_${i}" id="correct_${i}_${o}" value="${o}" data-bind="lecture.questions.${i}.correctIndex" ${q.correctIndex === o && html`checked`} aria-label="الخيار ${o + 1} هو الصحيح">
          <input id="lecture.questions.${i}.options.${o}" data-bind="lecture.questions.${i}.options.${o}" value="${opt}" maxlength="300" placeholder="الخيار ${o + 1}" aria-label="نص الخيار ${o + 1}"></div>`)}`}
      <div class="actions">${button('remove-question', 'حذف السؤال', { id: i, kind: 'danger', small: true })}</div></fieldset>`)}
    <div class="actions">${button('add-question', 'إضافة سؤال', { kind: 'outline' })}${button('save-lecture', can('content') ? 'حفظ' : 'إرسال إلى الإدارة')}${button('close-lecture', 'إلغاء', { kind: 'outline' })}</div>
  </section>`;
}

// ==================== التصحيح ====================
// الشيخ يصحح بلا أسماء، ومن لديه صلاحية الدرجات يعتمد ويرى إجابات كل سؤال
function essaysView() {
  return html`${can('grades') && approvals()}${can('teach') && grading()}${can('grades') && answersBoard()}`;
}

function approvals() {
  const graded = gradedEssays();
  return html`<section class="card"><div class="row-between"><h2>درجات تنتظر اعتمادك (${graded.length})</h2>${button('refresh', 'تحديث', { small: true, kind: 'outline' })}</div>
    ${graded.length === 0 && muted('لا توجد درجات للاعتماد الآن.')}
    ${graded.map(e => html`<div class="q-block">
      <div class="row-between"><strong>${essayOwner(e).name}</strong><strong class="accent">${e.score}%</strong></div>
      <p class="muted">${questionOf(e)?.text}</p><p class="answer">${e.text}</p>
      <div class="actions">${button('approve-essay', 'اعتماد', { id: e.id, small: true })}${button('return-essay', 'إعادة إلى الشيخ', { id: e.id, small: true, kind: 'outline' })}</div>
    </div>`)}</section>`;
}
function answersBoard() {
  const { program } = app;
  return html`<section class="card"><h2>إجابات كل سؤال</h2>
      ${Object.values(program.lectures).length === 0 && muted('لا توجد محاضرات منشورة بعد.')}
      ${Object.values(program.lectures).map(lec => lec.questions.map((q, i) => {
        const full = lecturesById().get(lec.id)?.questions.find(x => x.id === q.id);
        const answered = data().students.filter(s => s.answers[lec.id]);
        return html`<details class="q-block" id="ins_${q.id}"><summary><span class="grow">${lec.title}<br><small>س${i + 1}: ${q.text}</small></span><small class="muted">${answered.length} إجابة</small></summary>
          ${q.type === 'mcq' && html`<p class="accent">الصحيح: ${full?.options[full.correctIndex]}</p>`}
          ${answered.length > 0 && (q.type === 'mcq'
            ? table('إجابات السؤال', ['الطالب', 'الإجابة'], answered.map(s => html`<tr><td>${s.name}</td><td class="answer-cell">${q.options[s.answers[lec.id][q.id]]}</td></tr>`))
            : table('إجابات السؤال', ['الطالب', 'الإجابة', 'الدرجة'], answered.map(s => {
              const e = data().essays.find(x => x.id === s.essays[q.id]);
              return html`<tr><td>${s.name}</td><td class="answer-cell">${e?.text}</td><td>${e?.status === 'approved'
                ? html`<strong>${s.grades[q.id]}%</strong><br>${button('return-essay', 'إعادة التصحيح', { id: e.id, small: true, kind: 'outline' })}` : e?.status === 'graded' ? 'تنتظر اعتمادك' : 'عند الشيخ'}</td></tr>`;
            })))}
        </details>`;
      }))}
    </section>`;
}
function grading() {
  const open = data().essays.filter(e => e.status !== 'approved' && !(can('grades') && e.status === 'graded')).sort((a, b) => a.status === b.status ? a.id.localeCompare(b.id) : a.status === 'pending' ? -1 : 1);
  return html`<section class="card"><div class="row-between"><h2>تصحيح الإجابات النصية</h2>${!can('grades') && button('refresh', 'تحديث', { small: true, kind: 'outline' })}</div>
    ${muted('تظهر الإجابات بلا أسماء، وتعتمد الإدارة الدرجة بعدك.')}
    ${open.length === 0 && muted('لا توجد إجابات للتصحيح الآن.')}
    ${open.map(e => {
      const q = questionOf(e);
      return html`<div class="q-block"><div class="row-between"><strong>${q?.text || 'سؤال محذوف'}</strong>${e.status === 'graded' && pill('pending', `${e.score}%، تنتظر الإدارة`)}</div>
        <p class="answer">${e.text}</p>
        ${q?.modelAnswer && html`<details><summary>الإجابة النموذجية</summary><p>${q.modelAnswer}</p></details>`}
        <div class="actions"><label for="grades.${e.id}">الدرجة من 100</label>
          <input class="input-num" type="number" inputmode="numeric" min="0" max="100" id="grades.${e.id}" data-bind="grades.${e.id}" value="${ui.grades[e.id] ?? e.score ?? ''}">
          ${button('grade-essay', 'حفظ الدرجة', { id: e.id, small: true })}</div></div>`;
    })}</section>`;
}

// ==================== الإعلامي ====================
function adsTabView() {
  const { ad } = ui;
  const list = data().ads;
  return html`
    ${ad && html`<section class="card" id="adForm"><h2>${ad.id ? 'تعديل الإعلان' : 'إعلان جديد'}</h2>
      ${input('ad.title', 'العنوان (مطلوب)', { max: 120 })}
      ${area('ad.text', 'النص', { max: 600 })}
      ${input('ad.link', 'رابط (اختياري)', { type: 'url', placeholder: 'https://', max: 500 })}
      ${filePicker('adImage', 'الصورة', 'image/*', 'ad-image')}
      ${ad.image && html`<img class="ad-preview" src="${ad.image}" alt="معاينة الصورة"><div>${button('remove-ad-image', 'إزالة الصورة', { kind: 'outline', small: true })}</div>`}
      <div class="actions">${button('save-ad', ad.id ? 'حفظ التعديل' : 'نشر الإعلان')}${button('cancel-ad', 'إلغاء', { kind: 'outline' })}</div>
    </section>`}
    <section class="card"><div class="row-between"><h2>الإعلانات (${list.filter(a => a.visible).length} ظاهرة)</h2>${!ad && button('new-ad', 'إعلان جديد')}</div>
      ${list.length === 0 && muted('لا توجد إعلانات بعد.')}
      ${list.map((a, i) => html`<div class="list-row">
        ${a.image && html`<img class="ad-thumb" src="${a.image}" alt="">`}<div class="grow"><strong>${a.title}</strong><br>${pill(a.visible ? 'open' : 'locked', a.visible ? 'ظاهر' : 'مخفي')}</div>
        <div class="actions">${i > 0 && button('ad-up', 'رفع للأعلى', { id: a.id, small: true, kind: 'outline' })}
          ${button('toggle-ad', a.visible ? 'إخفاء' : 'إظهار', { id: a.id, small: true, kind: 'outline' })}${button('edit-ad', 'تعديل', { id: a.id, small: true, kind: 'outline' })}${button('delete-ad', 'حذف', { id: a.id, small: true, kind: 'danger' })}</div></div>`)}
    </section>`;
}

// ==================== التذكير ====================
function remindView() {
  const sessions = upcomingSessions(app.program, today());
  const chosen = sessions.find(s => s.id === ui.remind.session) || sessions[0];
  ui.remind.session = chosen?.id || '';
  ui.remind.text ??= reminderText(chosen, siteUrl(), texts().bookTitle);
  return html`<section class="card"><h2>إرسال تذكير</h2>
    ${sessions.length > 0 ? select('remind.session', 'الموعد', sessions.map(s => [s.id, `${s.kind === 'online' ? 'أونلاين' : 'حضوري'}، ${formatDate(s.date, s.time)}: ${s.title}`]), true)
      : muted('لا توجد مواعيد قادمة. أضف التواريخ من أحد المسارين، أو اكتب رسالة.')}
    ${area('remind.text', 'الرسالة', { rows: 8, max: 1000 })}
    <div class="actions remind-actions" id="sendLinks">${sendLinks()}</div>
    <ul class="muted"><li>واتساب: يفتح والرسالة جاهزة، فتختار مجموعة البرنامج وترسل.</li>
      ${isOwner() && html`<li>الإيميل: يفتح Gmail والرسالة والمستلمون جاهزون، ولا يرى أحدهم إيميل غيره. تصل إلى من وافق على التذكير (${reminderEmails().length}).</li>`}</ul>
    ${app.program.notice && html`<div class="q-block"><strong>المنشور الآن في صفحة الطلاب</strong><p class="pre">${app.program.notice.text}</p>${button('clear-notice', 'إزالة', { kind: 'outline', small: true })}</div>`}
  </section>`;
}

function reminderEmails() {
  const active = new Set((data().students || []).filter(s => s.active).map(s => s.id));
  return (data().accounts || []).filter(a => a.reminders && active.has(a.id)).map(a => a.email);
}
function sendLinks() {
  const text = ui.remind.text.trim();
  const chosen = upcomingSessions(app.program, today()).find(s => s.id === ui.remind.session);
  const mails = isOwner() && text ? gmailLinks(reminderEmails(), `تذكير: ${chosen?.title || texts().bookTitle}`, text) : [];
  return html`<a class="btn" id="waLink" href="${whatsappLink(text)}" target="_blank" rel="noopener noreferrer">إرسال بواتساب</a>
    ${isOwner() && (mails.length === 0 ? button('none', 'إرسال بالإيميل', { disabled: true }) : mails.map((m, i) => html`
      <a class="btn" data-mail="${i}" href="${m.url}" target="_blank" rel="noopener noreferrer">إرسال بالإيميل${mails.length > 1 ? ` (دفعة ${i + 1}: ${m.count})` : ` (${m.count})`}</a>`))}
    ${button('publish-notice', 'نشر في صفحة الطلاب', { kind: 'outline' })}`;
}

// أجزاء تُحدَّث أثناء الكتابة دون إعادة عرض الصفحة، فلا يضيع مكان المؤشر: بداية المسار ثم العنصر ثم محتواه
export const LIVE = [
  ['remind.text', 'sendLinks', sendLinks],
  ['list.', 'accountList', accountList],
  ['front.', 'frontPreview', frontPreview]
];

// ==================== المالك ====================
// المالك (وصفته في الواجهة «الرئيس») يمنح الصلاحيات ويزيلها. من له صلاحية «إضافة أشخاص» يرسل طلباً لا أثر له حتى يوافق
const permList = perms => (perms.includes('admin') ? ALL : perms);
const permPills = perms => (ALL.every(id => permList(perms).includes(id)) ? pill('open', 'كل الصلاحيات') : PERMS.filter(([id]) => perms.includes(id)).map(([, label]) => html`${pill('open', label)} `));
export const roleTitle = r => (r.owner ? 'الرئيس' : r.title || '');
const REQUEST_STATES = { pending: ['pending', 'ينتظر موافقة الرئيس'], approved: ['open', 'وافق الرئيس'], rejected: ['locked', 'لم يوافق الرئيس'] };
export const blankPerson = () => ({ email: '', name: '', preset: 'مدير البرنامج', title: '', editing: false, perms: presetPerms('مدير البرنامج') });
export const presetPerms = title => Object.fromEntries((TITLES[title] || []).map(id => [id, true]));
export const personFrom = r => ({ email: r.id, name: r.name, preset: r.title in TITLES ? r.title : '', title: r.title || '', editing: true, perms: Object.fromEntries(permList(r.perms).map(id => [id, true])) });

function peopleView() {
  const { person } = ui;
  return html`
    <div id="requestList">${requestList()}</div>
    ${person ? personForm(person) : !isOwner() && html`<section class="card"><div class="row-between"><h2>إضافة شخص</h2>${button('new-person', 'إضافة شخص')}</div>
      ${muted('يصل طلبك إلى الرئيس، ولا تعمل الصلاحيات قبل موافقته.')}</section>`}
    ${isOwner() && html`<section class="card"><div class="row-between"><h2>فريق البرنامج</h2>${!person && button('new-person', 'إضافة شخص')}</div>
      ${[...data().roles].sort((a, b) => Boolean(b.owner) - Boolean(a.owner)).map(r => html`<div class="list-row"><div class="grow"><strong>${r.name}</strong>${roleTitle(r) && html` ${pill('info', roleTitle(r))}`}<br><bdi class="muted">${r.id}</bdi><br>
        ${r.owner ? pill('open', 'كل الصلاحيات') : permPills(r.perms)}${r.by && html`<br><small class="muted">أضافه ${personName(r.by)} بموافقتك</small>`}</div>
        ${!r.owner && html`<div class="actions">${button('edit-person', 'تعديل', { id: r.id, small: true, kind: 'outline' })}${button('delete-person', 'إزالة', { id: r.id, small: true, kind: 'danger' })}</div>`}</div>`)}
    </section>`}`;
}
function personForm(person) {
  return html`<section class="card" id="personForm"><h2>${person.editing ? 'تعديل الصلاحيات' : 'إضافة شخص'}</h2>
    ${!isOwner() && muted('يصل طلبك إلى الرئيس، ولا تعمل الصلاحيات قبل موافقته. الإبقاء على الشخص أو إزالته للرئيس وحده.')}
    <div class="grid-2">${input('person.name', 'الاسم', { max: 100 })}
      ${person.editing ? html`<div class="field"><label>الإيميل</label><p><bdi class="muted">${person.email}</bdi></p></div>` : input('person.email', 'إيميل حسابه في Google', { type: 'email', max: 200 })}
      ${select('person.preset', 'الصفة', [...Object.keys(TITLES).map(t => [t, t]), ['', 'صفة أخرى']])}
      ${!person.preset && input('person.title', 'اكتب الصفة', { max: 60 })}</div>
    <div class="row-between mt"><h3>ما الذي يستطيع فعله؟</h3><div class="actions">${button('all-perms', 'تحديد الكل', { id: 'all', small: true, kind: 'outline' })}${button('all-perms', 'إلغاء الكل', { small: true, kind: 'outline' })}</div></div>
    <div class="grid-2 perms">${PERMS.map(([id, label, hint]) => check(`person.perms.${id}`, label, hint))}</div>
    <p class="notice"><strong>للرئيس وحده، ولا تُمنح لأحد:</strong> ${OWNER_ONLY.join('، ')}.</p>
    <div class="actions">${button('save-person', isOwner() ? 'حفظ' : 'إرسال إلى الرئيس للموافقة')}${button('cancel-person', 'إلغاء', { kind: 'outline' })}</div>
  </section>`;
}
const personName = email => data().roles?.find(r => r.id === email)?.name || email;

export function requestList() {
  const list = data().requests;
  if (!isOwner()) {
    return list.length > 0 && html`<section class="card"><div class="row-between"><h2>طلباتي</h2>${button('refresh', 'تحديث', { small: true, kind: 'outline' })}</div>
      ${list.map(r => html`<div class="list-row"><div class="grow"><strong>${r.name}</strong>${r.title && html` ${pill('info', r.title)}`}<br><bdi class="muted">${r.email}</bdi><br>${permPills(r.perms)}</div>${pill(...REQUEST_STATES[r.status])}</div>`)}</section>`;
  }
  return list.length > 0 && html`<section class="notice-card"><h2>طلبات تنتظر موافقتك (${list.length})</h2>
    ${list.map(r => {
      const now = data().roles?.find(x => x.id === r.email);
      return html`<div class="q-block"><strong>${r.name}</strong>${r.title && html` ${pill('info', r.title)}`}<br><bdi class="muted">${r.email}</bdi>
        <p>يطلب إضافته: <strong>${personName(r.by)}</strong> <bdi class="muted">${r.by}</bdi></p>
        <p>الصلاحيات المطلوبة: ${permPills(r.perms)}</p>
        ${now && html`<p class="notice notice-warn">هذا الشخص مضاف من قبل، وصلاحياته الآن: ${now.owner ? 'الرئيس' : permPills(now.perms)}. الموافقة تستبدلها.</p>`}
        <div class="actions">${button('approve-request', 'موافقة', { id: r.id })}${button('reject-request', 'رفض', { id: r.id, kind: 'danger' })}</div></div>`;
    })}</section>`;
}
// إشعار المالك في كل صفحات اللوحة
export const requestAlert = () => isOwner() && data().requests?.length > 0 && ui.tab !== 'people' && html`
  <section class="notice-card row-between"><div><strong>لديك ${data().requests.length === 1 ? 'طلب إضافة شخص' : `${data().requests.length} طلبات إضافة أشخاص`}</strong>
    <p>${data().requests.map(r => r.name).slice(0, 3).join('، ')}: لا تعمل الصلاحيات قبل موافقتك.</p></div>${button('review-requests', 'مراجعة', { small: true })}</section>`;

// ==================== الطلاب ====================
// الأسماء والمسارات والدخول لمن له صلاحية «الطلاب والدرجات». الإيميلات وإيقاف الحسابات وحذفها للمالك وحده
const LIST_LIMIT = 100;
const SORTS = [['name', 'الاسم'], ['last', 'آخر دخول'], ['minutes', 'الأكثر وقتاً'], ['score', 'الأعلى إنجازاً']];
function accountsView() {
  const { students, activity } = data();
  const now = Date.now(), ago = s => dayNumber(now) - dayNumber(activity.get(s.id)?.last || 0);
  return html`<div class="grid-3">${stat(students.length, 'الطلاب')}${stat(students.filter(s => ago(s) === 0).length, 'دخلوا اليوم')}${stat(students.filter(s => ago(s) >= 7).length, 'غائبون منذ أسبوع')}</div>
    <section class="card"><div class="row-between"><h2>الطلاب</h2><div class="actions">
      ${button('refresh', 'تحديث', { small: true, kind: 'outline' })}${isOwner() && button('export-csv', 'تصدير إلى Excel', { small: true, kind: 'outline' })}</div></div>
    ${students.length > 0 && html`<div class="grid-3 filters">${input('list.search', isOwner() ? 'ابحث بالاسم أو الإيميل' : 'ابحث بالاسم', { type: 'search' })}
      ${select('list.track', 'المسار', [['', 'كل المسارات'], ...Object.entries(TRACKS)])}${select('list.sort', 'الترتيب', SORTS)}</div>`}
    <div id="accountList">${accountList()}</div>
    ${muted('الوقت هو مدة استخدام المنصة نفسها. لا يشمل مشاهدة الدرس في Zoom أو YouTube لأنها خارج المنصة.')}
    ${isOwner() && muted('الإيميلات لك وحدك، ولا يراها بقية الفريق.')}
  </section>`;
}
function accountList() {
  const { students, accounts, activity } = data();
  if (students.length === 0) return muted('لم يسجل أي طالب بعد.');
  const byId = new Map((accounts || []).map(a => [a.id, a]));
  const query = searchKey(ui.list.search), keys = answerKeys(), { sort, track } = ui.list;
  const found = students.filter(s => (!track || trackOf(s) === track) && (!query || searchKey(s.name).includes(query) || byId.get(s.id)?.email.includes(query)))
    .map(s => ({ s, seen: activity.get(s.id), sum: activitySummary(activity.get(s.id)), score: studentMetrics(app.program, keys, s).overallPct }))
    .sort((a, b) => (sort === 'last' ? (b.seen?.last || 0) - (a.seen?.last || 0) : sort === 'minutes' ? b.sum.minutes - a.sum.minutes : sort === 'score' ? b.score - a.score : 0)
      || a.s.name.localeCompare(b.s.name, 'ar'));
  return html`${found.length === 0 && muted('لا توجد نتائج.')}
    ${found.slice(0, LIST_LIMIT).map(({ s, seen, sum, score }) => {
      const account = byId.get(s.id), lectures = Object.values(app.program.lectures).filter(l => s.answers[l.id]);
      return html`<details class="q-block" id="acc_${s.id}"><summary><span class="grow">${s.name}<br><small class="muted">${TRACKS[trackOf(s)]}، ${seen ? `آخر دخول ${formatLast(seen.last, Date.now())}` : 'لم يدخل بعد'}</small></span>${s.active ? html`<span class="accent">${score}%</span>` : pill('pending', 'موقوف')}</summary>
        <div class="grid-3 mt">${stat(sum.visits, 'مرات الدخول')}${stat(sum.days, 'أيام الدخول')}${stat(formatMinutes(sum.minutes), 'الوقت')}</div>
        ${sum.days > 0 && table('سجل الدخول', ['اليوم', 'أول دخول', 'المرات', 'الوقت'], Object.entries(seen.days).sort(([a], [b]) => b - a).map(([day, v]) => html`
          <tr><td>${formatDate(dayDate(day))}</td><td>${formatTime(v.first.toMillis())}</td><td>${v.n}</td><td>${formatMinutes(v.m)}</td></tr>`))}
        <ul>${account && html`<li>الإيميل: <bdi>${account.email}</bdi></li><li>تاريخ التسجيل: ${account.joined ? formatDate(account.joined.toDate().toLocaleDateString('en-CA')) : 'غير معروف'}</li>
          <li>التذكير بالإيميل: ${account.reminders ? 'موافق' : 'غير موافق'}</li>`}
          <li>الدروس الأونلاين المكتملة: ${Object.values(s.lessons).filter(Boolean).length}</li>
          <li>المحاضرات التي أجاب عنها: ${lectures.length ? lectures.map(l => l.title).join('، ') : 'لا شيء بعد'}</li></ul>
        ${isOwner() && html`<div class="actions">${button('rename-student', 'تعديل الاسم', { id: s.id, small: true, kind: 'outline' })}${button('toggle-student', s.active ? 'إيقاف الحساب' : 'تفعيل الحساب', { id: s.id, small: true, kind: 'outline' })}${button('delete-student', 'حذف', { id: s.id, small: true, kind: 'danger' })}</div>`}</details>`;
    })}
    ${found.length > LIST_LIMIT && muted(`يظهر أول ${LIST_LIMIT} من ${found.length}. استخدم البحث للوصول إلى البقية.`)}`;
}

function frontView() {
  ui.front ??= { ...texts(), logo: app.site.logo || '', showBook: !app.site.hideBook };
  const custom = Boolean(ui.front.logo);
  return html`
    <section class="card"><h2>نصوص الواجهة والشعار</h2>
      ${muted('الحقل الذي تتركه فارغاً لا يظهر في الموقع. لا يتغير شيء عند الزوار قبل الحفظ.')}
      <h3>أعلى الموقع</h3>
      ${input('front.title', 'اسم المنصة', { max: 80 })}${input('front.subtitle', 'السطر تحت الاسم', { max: 120 })}
      <div class="logo-row"><img class="brand-logo" src="${ui.front.logo || DEFAULT_LOGO}" alt="الشعار الحالي">${filePicker('logoFile', 'تغيير الشعار', 'image/*', 'logo')}</div>
      ${custom && html`<div class="actions">${button('reset-logo', 'استعادة الشعار الأصلي', { kind: 'outline', small: true })}</div>`}
      <h3>الصفحة الرئيسية</h3>
      ${input('front.verse', 'الآية', { max: 200 })}${input('front.heading', 'العنوان الكبير', { max: 100 })}${area('front.intro', 'النص التعريفي', { max: 600 })}${input('front.topics', 'عنوان قائمة الأقسام (اتركه فارغاً لإخفائها)', { max: 60 })}
      <h3>الكتاب ثلاثي الأبعاد</h3>
      ${check('front.showBook', 'إظهار الكتاب في الصفحة الرئيسية')}
      <div class="grid-2">${input('front.bookTitle', 'اسم الكتاب (ويظهر في رسائل التذكير)', { max: 40 })}${input('front.bookAuthor', 'المؤلف', { max: 60 })}
        ${input('front.bookPlace', 'السطر أسفل الغلاف', { max: 60 })}${input('front.period', 'مدة البرنامج', { max: 60 })}
        ${input('front.bookQuote', 'الاقتباس في أول صفحة', { max: 160 })}${input('front.bookQuoteSource', 'مصدر الاقتباس', { max: 60 })}</div>
      ${muted('عناوين الأقسام في القائمة وداخل الكتاب تتغير من «المحتوى» ثم «الأقسام».')}
      <div class="actions">${button('save-front', 'حفظ ونشر')}${button('cancel-front', 'تراجع عن التغييرات', { kind: 'outline' })}</div>
    </section>
    <section class="card"><h2>المعاينة قبل الحفظ</h2><div id="frontPreview">${frontPreview()}</div></section>`;
}
export function frontDraft() {
  const { logo, showBook, ...t } = ui.front;
  return { texts: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.trim()])), logo, hideBook: !showBook };
}
function frontPreview() {
  const draft = frontDraft();
  return html`<div class="preview-brand"><img class="brand-logo" src="${draft.logo || DEFAULT_LOGO}" alt=""><div><strong>${draft.texts.title}</strong><br><small>${draft.texts.subtitle}</small></div></div>
    ${heroView({ ...app.site, ...draft }, true)}${topicsView({ ...app.site, ...draft })}`;
}

function settingsView() {
  ui.settings ??= { registrationOpen: app.site.registrationOpen, portalOpen: app.program.portalOpen, whatsappUrl: app.program.whatsappUrl };
  return html`<section class="card narrow"><h2>الإظهار والإخفاء</h2>
    ${check('settings.registrationOpen', 'التسجيل مفتوح', 'يستطيع أي شخص إنشاء حساب بالإيميل أو بحساب Google')}
    ${check('settings.portalOpen', 'صفحة الطلاب ظاهرة', 'عند إخفائها يرى الطالب المسجل رسالة «تم تسجيلك» والإعلانات فقط')}
    ${input('settings.whatsappUrl', 'رابط مجموعة واتساب (يظهر للطلاب المسجلين)', { type: 'url', placeholder: 'https://chat.whatsapp.com/...' })}
    <div class="actions">${button('save-settings', 'حفظ الإعدادات')}</div></section>
    ${isOwner() && html`<section class="card narrow"><h2>نسخة من قاعدة البيانات</h2>
      ${muted('ملف واحد فيه كل بيانات المنصة، ومنها الإيميلات. هذا الزر لك وحدك.')}
      <div class="actions">${button('export-all', 'سحب قاعدة البيانات كاملة')}</div></section>`}`;
}
