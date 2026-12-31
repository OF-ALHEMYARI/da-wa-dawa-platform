// محتوى نوافذ الداشبورد. كل شخص يرى ما مُنح صلاحيته، والقواعد في firestore.rules تفرض ذلك.
// الدوال التي تعيد { title, body, foot… } هي نوافذ سجل واحد (طالب، دورة، محاضرة…)، والبقية قوائم.
import { activitySummary, byTime, CRITERIA, currentStep, dayDate, dayNumber, formatDate, formatLast, formatMinutes, formatTime, gmailLinks, hasContent, html, lessonMinutes, lockedText, rankContest, rankStudents, reminderText, searchKey, sheikhList, studentMetrics, trackOf, TRACKS, trackSteps, upcomingSessions, whatsappLink } from './core.js';
import { BOOK, DEFAULT_LOGO } from './defaults.js';
import { landingView } from './landing.js';
import { app, area, avatar, bar, button, can, check, fileButton, filePicker, icon, input, isOwner, lectureCard, muted, pill, select, siteUrl, stat, texts, today, ui } from './ui.js';

export const PERMS = [
  ['content', 'المحتوى', 'الدورات والمحاضرات والدروس الأونلاين والمشائخ وصفحات الكتاب: إضافة وتعديل ونشر وإخفاء'],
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

const data = () => app.data;
const lecturesById = () => new Map(data().lectures.map(l => [l.id, l]));
const questionOf = essay => lecturesById().get(essay.lectureId)?.questions.find(q => q.id === essay.questionId);
export const answerKeys = () => Object.fromEntries(data().lectures.map(l =>
  [l.id, Object.fromEntries(l.questions.filter(q => q.type === 'mcq').map(q => [q.id, q.correctIndex]))]));
const essayOwner = essay => data().students.find(s => s.essays[essay.questionId] === essay.id);
const table = (label, head, rows) => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${label}"><table>
  <thead><tr>${head.map(h => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`;

// ---------- عناصر القوائم ----------
// سطر في قائمة يفتح نافذة السجل. cells: أعمدة تظهر في الشاشات الواسعة
export const row = ({ seg, lead, title, sub, cells = [], end, actions }) => html`<div class="row">
  <button type="button" class="row-open" data-action="open" data-id="${seg}">${lead}<span class="row-main"><strong>${title}</strong>${sub && html`<small>${sub}</small>`}</span>
    ${cells.map(([label, value]) => html`<span class="row-cell"><small>${label}</small><span>${value}</span></span>`)}${end && html`<span class="row-end">${end}</span>`}${icon('open')}</button>
  ${actions && html`<span class="row-actions">${actions}</span>`}</div>`;
const rows = list => html`<div class="rows">${list}</div>`;
const month = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'long' });
export const dateBadge = date => (date ? html`<span class="date-badge" aria-hidden="true"><b>${Number(date.slice(8))}</b><small>${month.format(new Date(`${date}T12:00:00`))}</small></span>`
  : html`<span class="date-badge empty" aria-hidden="true"><b>؟</b><small>بلا موعد</small></span>`);
const field = (label, value) => value && html`<div class="fact"><dt>${label}</dt><dd>${value}</dd></div>`;
const facts = list => html`<dl class="facts">${list}</dl>`;
const block = (title, body, tools) => html`<section class="block-section"><div class="row-between"><h3>${title}</h3>${tools && html`<div class="actions">${tools}</div>`}</div>${body}</section>`;
const addLine = (seg, label) => button('open', html`${icon('plus')}<span>${label}</span>`, { id: seg, small: true, kind: 'outline add-line' });
const saveBar = (action, label, extra) => html`${button(action, label)}${button('close', 'إلغاء', { kind: 'outline' })}${extra}`;

// ==================== الدورات ====================
// الدورة هي القسم في الخطة: تجمع محاضراته الحضورية ودروسه الأونلاين
const STATES = [['open', 'مفتوحة للطلاب'], ['soon', 'قريباً (العنوان فقط)'], ['done', 'انتهت (تُعرض بلا إجابات جديدة)'], ['hidden', 'مخفية']];
const stateLabel = s => STATES.find(([id]) => id === s)[1];
export const statePill = sec => pill(sec.state === 'open' ? 'open' : sec.state === 'done' ? 'info' : 'locked', stateLabel(sec.state).replace(/ \(.*/, ''));
export const courses = () => data().plan.sections;
export const courseOf = id => courses().find(s => s.id === id);
export const courseLectures = id => data().lectures.filter(l => l.sectionId === id)
  .sort((a, b) => byTime(a, b) || a.title.localeCompare(b.title, 'ar'));
const courseLessons = s => [...s.lessons].sort(byTime);
const ORDER_HINT = 'تُفتح للطالب بالترتيب، ولا يُفتح درس قبل إكمال الذي قبله. الترتيب بالموعد، وما لا موعد له يأتي آخراً.';
const courseOptions = () => courses().map(s => [s.id, s.title]);

export function coursesView() {
  const sum = courses().filter(s => s.state !== 'hidden').reduce((a, s) => a + s.programWeight, 0);
  return html`${sum !== 100 && html`<p class="notice notice-warn">مجموع أوزان الدورات الظاهرة ${sum}%. تُحسب النسبة العامة بالتناسب مع المجموع.</p>`}
    <div class="course-grid">${courses().map((s, i) => {
      const lectures = courseLectures(s.id);
      return html`<button type="button" class="course-card" data-action="open" data-id="course:${s.id}" data-tilt><span class="row-between"><span class="medal-number">${i + 1}</span>${statePill(s)}</span>
        <strong>${s.title}</strong><span class="course-meta"><span>${icon('lectures')} المحاضرات: ${lectures.length}</span><span>${icon('lessons')} الدروس: ${s.lessons.length}</span><span>الوزن: ${s.programWeight}%</span></span></button>`;
    })}</div>`;
}
export function courseWindow(id) {
  const s = courseOf(id);
  if (!s) return null;
  const lectures = courseLectures(id), index = courses().indexOf(s);
  return { title: s.title, hint: `الدورة ${index + 1} من ${courses().length}`, icon: 'courses', tone: 'learn', body: html`
    <div class="grid-3">${stat(lectures.length, 'المحاضرات')}${stat(s.lessons.length, 'الدروس الأونلاين')}${stat(`${s.programWeight}%`, 'وزنها من البرنامج')}</div>
    <div class="state-line">${statePill(s)}<span class="grow muted">${{ open: 'يرى الطلاب محتواها ويجيبون عن أسئلتها.', soon: 'يرى الطلاب عنوانها فقط.', done: 'يرى الطلاب محتواها بلا إجابات جديدة.', hidden: 'لا يراها الطلاب.' }[s.state]}</span>
      ${s.state === 'open' ? button('set-state', 'إنهاء الدورة', { id, extra: 'done', small: true, kind: 'outline' }) : button('set-state', 'فتح الدورة للطلاب', { id, extra: 'open', small: true })}</div>
    ${muted(ORDER_HINT)}
    ${block('المحاضرات الحضورية', lectures.length ? rows(lectures.map(lectureRow)) : muted('لا توجد محاضرات في هذه الدورة.'), addLine(`lecture-form:new.${id}`, 'إضافة محاضرة'))}
    ${block('الدروس الأونلاين', s.lessons.length ? rows(courseLessons(s).map(lessonRow)) : muted('لا توجد دروس في هذه الدورة.'), addLine(`lesson:new.${id}`, 'إضافة درس'))}`,
    foot: html`${button('open', 'تعديل الدورة', { id: `course-form:${id}` })}${index > 0 && button('section-up', 'رفعها للأعلى', { id, kind: 'outline' })}` };
}
export const newCourse = () => ({ title: '', state: 'hidden', programWeight: 20, inPersonWeight: 70 });
export const courseDraft = ({ title, state, programWeight, inPersonWeight }) => ({ title, state, programWeight, inPersonWeight });
export function courseForm(id) {
  const isNew = id === 'new';
  return { title: isNew ? 'دورة جديدة' : 'تعديل الدورة', icon: 'courses', tone: 'learn', size: 'small', body: html`
    ${input('course.title', 'عنوان الدورة')}${select('course.state', 'حالتها', STATES)}
    <div class="grid-2">${input('course.programWeight', 'وزنها من البرنامج %', { type: 'number' })}${input('course.inPersonWeight', 'وزن المسار الحضوري فيها %', { type: 'number' })}</div>
    <p class="hint">المسار الأونلاين يكمل الباقي إلى 100%.</p>`,
    foot: saveBar('save-section', 'حفظ الدورة', !isNew && button('delete-section', 'حذف الدورة', { id, kind: 'danger' })) };
}

// ==================== المحاضرات الحضورية ====================
const lecturePill = l => (!l.published ? pill('pending', 'تنتظر النشر') : hasContent(courseOf(l.sectionId) || {}) ? pill('open', 'ظاهرة') : pill('locked', 'تظهر عند فتح الدورة'));
const when = (x, ...before) => [...before, x.date && formatDate(x.date, x.time)].filter(Boolean).join('، ');
export const lectureRow = l => row({ seg: `lecture:${l.id}`, lead: dateBadge(l.date), title: l.title, sub: when(l, l.sheikhName), cells: [['الأسئلة', l.questions.length], ['الصفحات', l.file ? 'مرفوعة' : 'لا يوجد']], end: lecturePill(l) });
const canEdit = l => can('content') || (!l.published && l.by === app.session.email);
const byCourse = (list, line, empty, addKind, addLabel) => courses().map(s => block(html`${s.title} ${statePill(s)}`, list(s).length ? rows(list(s).map(line)) : muted(empty),
  addLine(`${addKind}:new.${s.id}`, addLabel)));

// من لديه صلاحية المحتوى يدير كل المحاضرات، والشيخ يرى محاضراته فقط
export function lecturesView() {
  if (!can('content')) {
    const mine = data().lectures.filter(l => l.by === app.session.email);
    return mine.length ? rows(mine.map(lectureRow)) : muted('لم تضف محاضرات بعد. اضغط «محاضرة جديدة».');
  }
  const pending = data().lectures.filter(l => !l.published);
  return html`${pending.length > 0 && block(`تنتظر النشر (${pending.length})`, rows(pending.map(lectureRow)))}
    ${byCourse(s => courseLectures(s.id).filter(l => l.published), lectureRow, 'لا توجد محاضرات منشورة في هذه الدورة.', 'lecture-form', 'إضافة محاضرة')}`;
}
export function lectureWindow(id) {
  const l = lecturesById().get(id);
  if (!l) return null;
  return { title: l.title, hint: when(l, courseOf(l.sectionId)?.title), icon: 'lectures', tone: 'learn', body: html`
    <div class="state-line">${lecturePill(l)}<span class="grow muted">${l.published ? 'منشورة للطلاب.' : can('content') ? 'لا يراها الطلاب قبل النشر.' : 'وصلت إلى الإدارة لتنشرها.'}</span></div>
    ${lectureCard(l)}
    ${l.file && html`<div class="actions">${fileButton(l.file)}</div>`}
    ${block(`الأسئلة (${l.questions.length})`, l.questions.length ? html`<ol class="questions">${l.questions.map(q => html`<li>${q.text}<br>${q.type === 'mcq'
      ? html`<small class="muted">${q.options.join('، ')}. الصحيح: <strong class="accent">${q.options[q.correctIndex]}</strong></small>` : html`<small class="muted">إجابة نصية يصححها الشيخ</small>`}</li>`)}</ol>` : muted('بلا أسئلة.'))}`,
    foot: canEdit(l) && html`${can('content') && (l.published ? button('hide-lecture', 'إخفاء عن الطلاب', { id, kind: 'outline' }) : button('publish-lecture', 'نشر للطلاب', { id }))}
      ${button('open', 'تعديل', { id: `lecture-form:${id}`, kind: 'outline' })}${can('content') && button('delete-lecture', 'حذف', { id, kind: 'danger' })}` };
}
export function lectureForm() {
  const form = ui.lecture, sheikhs = can('content') ? sheikhList(data().plan, data().lectures) : [];
  return { title: form.id ? 'تعديل المحاضرة' : 'محاضرة جديدة', icon: 'lectures', tone: 'learn', size: 'large', body: html`
    ${form.published && html`<p class="notice notice-warn">هذه المحاضرة منشورة، ويظهر التعديل للطلاب فور الحفظ. إن كان بعضهم قد أجاب فلا تضف أسئلة ولا تغيّر الخيارات، حتى لا تتأثر درجاتهم.</p>`}
    <div class="grid-2">
      <div>${input('lecture.title', 'عنوان المحاضرة (مطلوب)')}${select('lecture.sectionId', 'الدورة', courseOptions())}
        <div class="grid-2">${input('lecture.date', 'التاريخ', { type: 'date' })}${input('lecture.time', 'الوقت', { type: 'time' })}</div>
        ${area('lecture.topicSummary', 'عن المحاضرة')}${area('lecture.ibnQayyimIntent', 'ماذا أراد الإمام ابن القيم في هذا الفصل؟')}</div>
      <div>${sheikhs.length > 0 && html`<div class="field"><label for="pickSheikh">اختر شيخاً من الدليل، أو اكتب بياناته</label><select id="pickSheikh" data-change="sheikh"><option value="">اختر شيخاً</option>${sheikhs.map(s => html`<option value="${s.key}">${s.name}</option>`)}</select></div>`}
        ${input('lecture.sheikhName', 'اسم الشيخ (مطلوب)')}${input('lecture.sheikhDegree', 'الاختصاص الأكاديمي')}${input('lecture.sheikhField', 'المجال')}${area('lecture.sheikhBio', 'نبذة عن الشيخ')}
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
    <div class="actions">${button('add-question', 'إضافة سؤال', { kind: 'outline' })}</div>`,
    foot: saveBar('save-lecture', can('content') ? 'حفظ' : 'إرسال إلى الإدارة') };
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

// ==================== الدروس الأونلاين ====================
export const lessonRow = l => row({ seg: `lesson:${l.id}`, lead: dateBadge(l.date), title: l.title, sub: l.date && formatDate(l.date, l.time), cells: [['الرابط', l.url ? 'موجود' : 'لا يوجد'], ['الصفحات', l.file ? l.file.pages || 'مرفوعة' : 'لا يوجد']],
  end: l.hidden ? pill('locked', 'مخفي') : l.url && l.file ? pill('open', 'مكتمل') : pill('pending', l.url ? 'بلا صفحات' : l.file ? 'بلا رابط' : 'غير مكتمل') });
export const lessonsView = () => html`${muted(`${ORDER_HINT} والدرس الذي لا رابط له ولا صفحات لا يستطيع الطالب إكماله، فيتوقف عنده.`)}
  ${byCourse(courseLessons, lessonRow, 'لا توجد دروس في هذه الدورة.', 'lesson', 'إضافة درس')}`;
export function lessonDraft(id) {
  if (id.startsWith('new')) return { id: '', sectionId: id.slice(4) || courses()[0].id, title: '', date: '', time: '', url: '', file: null };
  const s = courses().find(x => x.lessons.some(l => l.id === id));
  return s && { ...structuredClone(s.lessons.find(l => l.id === id)), sectionId: s.id };
}
export function lessonForm(id) {
  const { lesson } = ui;
  return { title: lesson.id ? 'الدرس الأونلاين' : 'درس أونلاين جديد', hint: lesson.id && courseOf(lesson.sectionId)?.title, icon: 'lessons', tone: 'learn', size: 'small', body: html`
    ${input('lesson.title', 'العنوان (مطلوب)')}${select('lesson.sectionId', 'الدورة', courseOptions())}
    <div class="grid-2">${input('lesson.date', 'التاريخ', { type: 'date' })}${input('lesson.time', 'الوقت', { type: 'time' })}</div>
    ${input('lesson.url', 'رابط الدرس (Zoom أو YouTube أو غيرهما)', { type: 'url', placeholder: 'https://', max: 500 })}
    ${fileField('lesson', lesson.file)}
    ${check('lesson.hidden', 'إخفاء هذا الدرس عن الطلاب')}`,
    foot: saveBar('save-lesson', 'حفظ الدرس', lesson.id && button('delete-lesson', 'حذف', { id, kind: 'danger' })) };
}
// ملف الكتاب يُختار مرة واحدة، وتُقتطع منه صفحات كل الدروس في المتصفح ثم تُرفع
export const bookLessons = () => courses().flatMap(s => s.lessons);
export const bookDraft = () => ({ before: String(BOOK.before), pages: Object.fromEntries(bookLessons().map(l => [l.id, l.file?.pages ?? BOOK.pages[l.id] ?? ''])) });
export const bookForm = () => ({ title: 'توزيع صفحات الكتاب', hint: 'ملف واحد، ولكل درس صفحاته', icon: 'courses', tone: 'learn', size: 'large', body: html`
    ${muted('اختر ملف الكتاب كاملاً مرة واحدة، فيأخذ كل درس صفحاته منه. لا يُرفع الكتاب كله، بل الصفحات المكتوبة هنا فقط، ولا يفتحها إلا من سجل دخوله.')}
    <div class="grid-2">${filePicker('bookFile', 'ملف الكتاب (PDF)', 'application/pdf')}${input('book.before', 'عدد صفحات الملف قبل الصفحة 1 من الكتاب', { type: 'number' })}</div>
    <h3>صفحات كل درس كما طُبعت في الكتاب</h3>
    <div class="grid-2">${bookLessons().map(l => html`<div class="book-row">${input(`book.pages.${l.id}`, l.title, { max: 100, placeholder: 'مثال: 3-26، 86-98' })}${l.file ? pill('open', 'مرفوعة ✓') : pill('locked', 'بلا ملف')}</div>`)}</div>
    ${muted('الدرس الذي تترك صفحاته فارغة لا يتغير.')}`,
  foot: saveBar('share-book', 'تجهيز الصفحات ورفعها') });

// ==================== المشائخ ====================
export const sheikhs = () => sheikhList(data().plan, data().lectures);
const sheikhOf = key => sheikhs().find(s => s.key === key);
export function sheikhsView() {
  const list = sheikhs();
  const accounts = (data().roles || []).filter(r => !r.owner && r.perms.includes('teach'));
  return html`${list.length === 0 && muted('لا يوجد مشائخ بعد. أضف شيخاً، أو يُضاف وحده عندما تكتب اسمه في محاضرة.')}
    <div class="course-grid">${list.map(s => html`<button type="button" class="course-card sheikh-card" data-action="open" data-id="sheikh:${s.key}" data-tilt>${avatar(s.name)}<strong>${s.name}</strong>
      ${(s.degree || s.field) && html`<small class="muted">${s.degree || s.field}</small>`}<span class="course-meta"><span>${icon('lectures')} المحاضرات: ${s.lectures.length}</span></span></button>`)}</div>
    ${accounts.length > 0 && can('people') && block('حسابات تدخل وتضيف محاضراتها', rows(accounts.map(personRow)))}`;
}
export function sheikhWindow(key) {
  const s = sheikhOf(key);
  if (!s) return null;
  const waiting = s.lectures.filter(l => !l.published).length;
  return { title: s.name, hint: s.degree || 'شيخ', icon: 'sheikhs', tone: 'learn', body: html`
    <div class="person-head">${avatar(s.name)}<div class="grow">${facts([field('الاختصاص', s.degree), field('المجال', s.field)])}${s.bio ? html`<p class="pre">${s.bio}</p>` : muted('لم تُكتب نبذته بعد.')}</div></div>
    <div class="grid-3">${stat(s.lectures.length, 'محاضراته')}${stat(s.lectures.length - waiting, 'منشورة')}${stat(waiting, 'تنتظر النشر')}</div>
    ${block('محاضراته', s.lectures.length ? rows(s.lectures.map(lectureRow)) : muted('لا توجد محاضرات له بعد.'), addLine(`lecture-form:new~${key}`, 'محاضرة جديدة له'))}`,
    foot: html`${button('open', 'تعديل بياناته', { id: `sheikh-form:${key}` })}${s.lectures.length === 0 && button('delete-sheikh', 'حذف من الدليل', { id: key, kind: 'danger' })}` };
}
export const sheikhDraft = key => { const s = key === 'new' ? {} : sheikhOf(key); return s && { name: s.name || '', degree: s.degree || '', field: s.field || '', bio: s.bio || '' }; };
export const sheikhForm = key => ({ title: key === 'new' ? 'شيخ جديد' : 'بيانات الشيخ', hint: key !== 'new' && 'يصل التعديل إلى كل محاضراته', icon: 'sheikhs', tone: 'learn', size: 'small', body: html`
    ${input('sheikh.name', 'الاسم (مطلوب)')}${input('sheikh.degree', 'الاختصاص الأكاديمي')}${input('sheikh.field', 'المجال')}${area('sheikh.bio', 'نبذة عنه', { rows: 4 })}
    ${key === 'new' && can('people') && muted('هذا تعريف يظهر مع محاضراته. ليدخل بنفسه ويضيف محاضراته أعطه حساباً من «الصلاحيات».')}`,
  foot: saveBar('save-sheikh', 'حفظ') });

// ==================== التصحيح ====================
const gradedEssays = () => data().essays.filter(e => e.status === 'graded' && essayOwner(e));
// الشيخ يصحح بلا أسماء، ومن لديه صلاحية الدرجات يعتمد ويرى إجابات كل سؤال
export function essaysView() {
  return html`${can('grades') && approvals()}${can('teach') && grading()}${can('grades') && answersBoard()}`;
}

function approvals() {
  const graded = gradedEssays();
  return html`<section class="card"><h2>درجات تنتظر اعتمادك (${graded.length})</h2>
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
  return html`<section class="card"><h2>تصحيح الإجابات النصية</h2>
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

// ==================== الطلاب ====================
// الأسماء والمسارات والدخول لمن له صلاحية «الطلاب والدرجات». الإيميلات وإيقاف الحسابات وحذفها للمالك وحده
const LIST_LIMIT = 100;
const SORTS = [['name', 'الاسم'], ['last', 'آخر دخول'], ['minutes', 'الأكثر وقتاً'], ['score', 'الأعلى إنجازاً']];
const accountOf = id => data().accounts?.find(a => a.id === id);
export const findStudents = query => { const key = searchKey(query); return data().students.filter(s => searchKey(s.name).includes(key) || accountOf(s.id)?.email.includes(key)); };
export function accountsView() {
  const { students, activity } = data();
  const now = Date.now(), ago = s => dayNumber(now) - dayNumber(activity.get(s.id)?.last || 0);
  return html`<div class="grid-3">${stat(students.length, 'الطلاب')}${stat(students.filter(s => ago(s) === 0).length, 'دخلوا اليوم')}${stat(students.filter(s => ago(s) >= 7).length, 'غائبون منذ أسبوع')}</div>
    ${students.length > 0 && html`<div class="grid-3 filters">${input('list.search', isOwner() ? 'ابحث بالاسم أو الإيميل' : 'ابحث بالاسم', { type: 'search' })}
      ${select('list.track', 'المسار', [['', 'كل المسارات'], ...Object.entries(TRACKS)])}${select('list.sort', 'الترتيب', SORTS)}</div>`}
    ${students.length > 0 && placesView(students)}
    <div id="accountList">${accountList()}</div>
    ${muted(`الوقت هو مدة استخدام المنصة نفسها، ولا يشمل مشاهدة الدرس في Zoom أو YouTube.${isOwner() ? ' والإيميلات لك وحدك، ولا يراها بقية الفريق.' : ''}`)}`;
}
// الدرس الذي يقف عنده كل طالب، والعدد عند كل درس
const stepOf = s => currentStep(trackSteps(app.program, s));
const placeText = s => stepOf(s)?.title || 'أكمل المتاح';
function placesView(students) {
  const places = new Map();
  for (const s of students.filter(x => x.active)) { const step = stepOf(s), key = step?.id || ''; places.set(key, { step, n: (places.get(key)?.n || 0) + 1 }); }
  return html`<details class="q-block" id="places"><summary><span class="grow">أين وصل الطلاب؟</span></summary><ul class="steps">${[...places.values()].sort((a, b) => b.n - a.n).map(({ step, n }) => html`
    <li><span class="grow">${step ? step.title : 'أكملوا كل المتاح'}${step && html`<small>${step.kind === 'online' ? 'درس أونلاين' : 'محاضرة حضورية'}، ${step.section}</small>`}</span><b>${n}</b></li>`)}</ul></details>`;
}
// خطوات الطالب بترتيبها. من له صلاحية الدرجات يُكمل الدرس عنه (لعذر مثلاً) أو يلغي إكماله
function stepsView(s) {
  const steps = trackSteps(app.program, s), current = currentStep(steps);
  return steps.length === 0 ? muted('لم تُفتح دروس مساره بعد.') : html`<ul class="steps">${steps.map(x => html`<li>
    <span class="grow">${x.title}<small>${x.kind === 'online' ? 'درس أونلاين' : 'محاضرة حضورية'}${x.locked && `، ${lockedText(x)}`}</small></span>
    ${x.done ? pill('open', s.answers[x.id] ? 'أجاب ✓' : 'مكتمل ✓') : x.locked ? pill('locked', 'مغلق') : x.open ? pill('pending', x.id === current?.id ? 'يقف هنا' : 'مفتوح') : pill('locked', 'انتهى')}
    ${x.open && !s.answers[x.id] && (x.done ? button('set-step', 'إلغاء الإكمال', { id: x.id, extra: `${s.id}|undo`, small: true, kind: 'outline' })
      : !x.locked && button('set-step', 'احسبه مكتملاً', { id: x.id, extra: `${s.id}|done`, small: true, kind: 'outline' }))}</li>`)}</ul>`;
}
function accountList() {
  const { students, activity } = data();
  if (students.length === 0) return muted('لم يسجل أي طالب بعد.');
  const keys = answerKeys(), { sort, track, search } = ui.list;
  const found = findStudents(search).filter(s => !track || trackOf(s) === track)
    .map(s => ({ s, seen: activity.get(s.id), minutes: activitySummary(activity.get(s.id)).minutes, score: studentMetrics(app.program, keys, s).overallPct }))
    .sort((a, b) => (sort === 'last' ? (b.seen?.last || 0) - (a.seen?.last || 0) : sort === 'minutes' ? b.minutes - a.minutes : sort === 'score' ? b.score - a.score : 0)
      || a.s.name.localeCompare(b.s.name, 'ar'));
  return html`${found.length === 0 && muted('لا توجد نتائج.')}
    ${rows(found.slice(0, LIST_LIMIT).map(({ s, seen, minutes, score }) => row({ seg: `student:${s.id}`, lead: avatar(s.name), title: s.name, sub: seen ? `آخر دخول ${formatLast(seen.last, Date.now())}` : 'لم يدخل بعد',
      cells: [['المسار', TRACKS[trackOf(s)]], ['وصل إلى', placeText(s)], ['الوقت', formatMinutes(minutes)], ['الإنجاز', bar(score)]], end: s.active ? html`<strong class="accent">${score}%</strong>` : pill('pending', 'موقوف') })))}
    ${found.length > LIST_LIMIT && muted(`يظهر أول ${LIST_LIMIT} من ${found.length}. استخدم البحث للوصول إلى البقية.`)}`;
}
export function studentWindow(id) {
  const s = data().students.find(x => x.id === id);
  if (!s) return null;
  const seen = data().activity.get(id), sum = activitySummary(seen), account = accountOf(id);
  const { overallPct, breakdown } = studentMetrics(app.program, answerKeys(), s);
  return { title: s.name, hint: TRACKS[trackOf(s)], icon: 'accounts', tone: 'people', body: html`
    <div class="person-head"><div class="ring" data-ring="${overallPct}" role="img" aria-label="إنجازه ${overallPct}%"><span>${overallPct}%</span></div>
      <div class="grow">${facts([field('الحالة', s.active ? 'فعّال' : pill('pending', 'موقوف')), field('آخر دخول', seen ? formatLast(seen.last, Date.now()) : 'لم يدخل بعد'), account && field('الإيميل', html`<bdi>${account.email}</bdi>`),
        account?.joined && field('سجّل في', formatDate(account.joined.toDate().toLocaleDateString('en-CA'))), account && field('التذكير بالإيميل', account.reminders ? 'موافق' : 'غير موافق')])}</div></div>
    <div class="grid-3">${stat(sum.visits, 'مرات الدخول')}${stat(sum.days, 'أيام الدخول')}${stat(formatMinutes(sum.minutes), 'الوقت')}</div>
    ${block('إنجازه في كل دورة', html`<ul class="progress">${app.program.sections.map((sec, i) => html`<li><span>${sec.title}</span>${bar(breakdown[i].sectionTotalPct)}<b>${breakdown[i].sectionTotalPct}%</b></li>`)}</ul>`)}
    ${block('دروسه بالترتيب', stepsView(s))}
    ${sum.days > 0 && block('سجل الدخول', table('سجل الدخول', ['اليوم', 'أول دخول', 'المرات', 'الوقت'], Object.entries(seen.days).sort(([a], [b]) => b - a).map(([day, v]) => html`
      <tr><td>${formatDate(dayDate(day))}</td><td>${formatTime(v.first.toMillis())}</td><td>${v.n}</td><td>${formatMinutes(v.m)}</td></tr>`)))}`,
    foot: isOwner() && html`${button('rename-student', 'تعديل الاسم', { id, kind: 'outline' })}${button('toggle-student', s.active ? 'إيقاف الحساب' : 'تفعيل الحساب', { id, kind: 'outline' })}${button('delete-student', 'حذف', { id, kind: 'danger' })}` };
}

// ==================== الترتيب ====================
export function gradesView() {
  const { program } = app;
  const ranked = rankStudents(program, answerKeys(), data().students);
  const medals = { 1: '🥇 الأول', 2: '🥈 الثاني', 3: '🥉 الثالث' };
  const podium = ranked.filter(s => s.rank <= 3 && s.overallPct > 0).slice(0, 3);
  return ranked.length === 0 ? muted('لم يسجل أي طالب بعد.') : html`
    <div class="podium">${podium.map(s => html`<div class="podium-card rank-${s.rank}" data-tilt><div class="medal">${medals[s.rank]}</div><h3>${s.name}</h3><div class="podium-score">${s.overallPct}%</div></div>`)}</div>
    ${table('درجات الطلاب', ['المركز', 'الطالب', ...program.sections.map((_, i) => `الدورة ${i + 1}`), 'العامة'], ranked.map(s => html`
      <tr><td>${s.rank}</td><td><button type="button" class="link-btn" data-action="open" data-id="student:${s.id}">${s.name}</button></td>${s.breakdown.map(b => html`<td title="حضوري ${b.inPersonPct}% / أونلاين ${b.onlinePct}%">${b.sectionTotalPct}%</td>`)}<td><strong class="accent">${s.overallPct}%</strong></td></tr>`))}`;
}

// ==================== المسابقات ====================
const MEDALS = ['🥇', '🥈', '🥉'];
const contestScope = c => [c.track ? `المسار ${TRACKS[c.track]}` : 'كل المسارات', c.sectionId ? app.program.sections.find(s => s.id === c.sectionId)?.title || 'دورة مخفية' : 'كل الدورات',
  c.from && `من ${formatDate(c.from)}`, c.to && `إلى ${formatDate(c.to)}`].filter(Boolean).join('، ');
export const contestRanking = c => rankContest(app.program, answerKeys(), data().students, data().activity, c);
export const contests = () => app.program.contests || [];
const contestPill = c => (c.winners ? pill('open', 'أُعلن الفائزون') : c.visible ? pill('info', 'ظاهرة للطلاب') : pill('locked', 'مخفية'));

export const contestsView = () => html`${muted('أنت تحدد أولويات الترتيب، والمنصة ترتب الطلاب بها. ولا يُعلن فائز قبل أن تضغط «إعلان الفائزين».')}
  ${contests().length === 0 ? muted('لا توجد مسابقات بعد.') : rows(contests().map(c => row({ seg: `contest:${c.id}`, lead: html`<span class="avatar">${icon('contests')}</span>`, title: c.title, sub: contestScope(c),
    cells: [['الأولوية الأولى', CRITERIA[c.order[0]].label], ['الفائزون', c.count]], end: contestPill(c) })))}`;
export function contestWindow(id) {
  const c = contests().find(x => x.id === id);
  if (!c) return null;
  const ranked = contestRanking(c), shown = Math.max(10, c.count);
  return { title: c.title, hint: contestScope(c), icon: 'contests', tone: 'people', size: 'large', body: html`
    <div class="state-line">${contestPill(c)}<span class="grow muted">الأولويات: ${c.order.map(key => CRITERIA[key].label).join('، ثم ')}.</span></div>
    ${c.winners && html`<div class="notice"><strong>الفائزون المعلنون:</strong> ${c.winners.map(w => `${MEDALS[w.rank - 1] || `${w.rank}.`} ${w.name}`).join('، ')}</div>`}
    ${ranked.length === 0 ? muted('لا يوجد متنافسون بعد. يظهر الطالب هنا عندما يكون له رصيد في الأولوية الأولى.') : table(`ترتيب ${c.title}`, ['المركز', 'الطالب', ...c.order.map(key => CRITERIA[key].label)], ranked.slice(0, shown).map(s => html`
      <tr class="${s.rank <= c.count ? 'winner' : ''}"><td>${MEDALS[s.rank - 1] || s.rank}</td><td><strong>${s.name}</strong></td>${c.order.map(key => html`<td>${CRITERIA[key].show(s.values[key])}</td>`)}</tr>`))}
    ${ranked.length > shown && muted(`عدد المتنافسين ${ranked.length}، ويظهر أول ${shown}.`)}`,
    foot: html`${button('announce-winners', c.winners ? 'تحديث الفائزين المعلنين' : 'إعلان الفائزين', { id, disabled: ranked.length === 0 })}
      ${c.winners && button('cancel-winners', 'إلغاء الإعلان', { id, kind: 'outline' })}${button('open', 'تعديل', { id: `contest-form:${id}`, kind: 'outline' })}${button('delete-contest', 'حذف', { id, kind: 'danger' })}` };
}
export function contestForm() {
  const c = ui.contest;
  return { title: c.id ? 'تعديل المسابقة' : 'مسابقة جديدة', icon: 'contests', tone: 'people', body: html`
    ${input('contest.title', 'اسم المسابقة (مطلوب)', { max: 100 })}${area('contest.note', 'وصف أو جائزة يراها الطلاب (اختياري)', { rows: 2, max: 400 })}
    <div class="grid-2">${select('contest.track', 'من يتنافس؟', [['', 'كل المسارات'], ['inPerson', 'المسار الحضوري'], ['online', 'المسار الأونلاين']])}
      ${select('contest.sectionId', 'الدرجات من', [['', 'كل الدورات'], ...app.program.sections.map(s => [s.id, s.title])])}
      ${input('contest.from', 'الدخول والوقت من تاريخ (اختياري)', { type: 'date' })}${input('contest.to', 'إلى تاريخ (اختياري)', { type: 'date' })}
      ${select('contest.count', 'عدد الفائزين', [1, 2, 3, 5, 10].map(n => [String(n), n]))}</div>
    <h3>الأولويات</h3>${muted('المركز بالأولوية الأولى. ومن تساووا فيها فبالثانية، وهكذا.')}
    ${c.order.map((key, i) => html`<div class="list-row"><span class="section-number">${i + 1}</span><span class="grow">${CRITERIA[key].label}</span>${i > 0 && button('criterion-up', 'رفع للأعلى', { id: key, small: true, kind: 'outline' })}</div>`)}
    ${check('contest.visible', 'إظهار المسابقة في صفحة الطلاب')}`,
    foot: saveBar('save-contest', 'حفظ المسابقة') };
}

// ==================== الإعلانات ====================
export const adsTabView = () => (data().ads.length === 0 ? muted('لا توجد إعلانات بعد.') : rows(data().ads.map((a, i) => row({ seg: `ad-form:${a.id}`,
  lead: a.image ? html`<img class="ad-thumb" src="${a.image}" alt="">` : html`<span class="avatar">${icon('ads')}</span>`, title: a.title, sub: a.text, end: pill(a.visible ? 'open' : 'locked', a.visible ? 'ظاهر' : 'مخفي'),
  actions: html`${i > 0 && button('ad-up', 'رفع للأعلى', { id: a.id, small: true, kind: 'outline' })}${button('toggle-ad', a.visible ? 'إخفاء' : 'إظهار', { id: a.id, small: true, kind: 'outline' })}` }))));
export function adForm() {
  const { ad } = ui;
  return { title: ad.id ? 'تعديل الإعلان' : 'إعلان جديد', icon: 'ads', tone: 'reach', size: 'small', body: html`
    ${input('ad.title', 'العنوان (مطلوب)', { max: 120 })}${area('ad.text', 'النص', { max: 600 })}
    ${input('ad.link', 'رابط (اختياري)', { type: 'url', placeholder: 'https://', max: 500 })}
    ${filePicker('adImage', 'الصورة', 'image/*', 'ad-image')}
    ${ad.image && html`<img class="ad-preview" src="${ad.image}" alt="معاينة الصورة"><div>${button('remove-ad-image', 'إزالة الصورة', { kind: 'outline', small: true })}</div>`}`,
    foot: saveBar('save-ad', ad.id ? 'حفظ التعديل' : 'نشر الإعلان', ad.id && button('delete-ad', 'حذف', { id: ad.id, kind: 'danger' })) };
}

// ==================== التذكير ====================
export function remindView() {
  const sessions = upcomingSessions(app.program, today());
  const chosen = sessions.find(s => s.id === ui.remind.session) || sessions[0];
  ui.remind.session = chosen?.id || '';
  ui.remind.text ??= reminderText(chosen, siteUrl(), texts().bookTitle);
  return html`${sessions.length > 0 ? select('remind.session', 'الموعد', sessions.map(s => [s.id, `${s.kind === 'online' ? 'أونلاين' : 'حضوري'}، ${formatDate(s.date, s.time)}: ${s.title}`]), true)
      : muted('لا توجد مواعيد قادمة. أضف التواريخ إلى المحاضرات والدروس، أو اكتب رسالة.')}
    ${area('remind.text', 'الرسالة', { rows: 8, max: 1000 })}
    <div class="actions remind-actions" id="sendLinks">${sendLinks()}</div>
    <ul class="muted"><li>واتساب: يفتح والرسالة جاهزة، فتختار مجموعة البرنامج وترسل.</li>
      ${isOwner() && html`<li>الإيميل: يفتح Gmail والرسالة والمستلمون جاهزون، ولا يرى أحدهم إيميل غيره. تصل إلى من وافق على التذكير (${reminderEmails().length}).</li>`}</ul>
    ${app.program.notice && html`<div class="q-block"><strong>المنشور الآن في صفحة الطلاب</strong><p class="pre">${app.program.notice.text}</p>${button('clear-notice', 'إزالة', { kind: 'outline', small: true })}</div>`}`;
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

// ==================== المالك ====================
// المالك (وصفته في الواجهة «الرئيس») يمنح الصلاحيات ويزيلها. من له صلاحية «إضافة أشخاص» يرسل طلباً لا أثر له حتى يوافق
const permList = perms => (perms.includes('admin') ? ALL : perms);
const permPills = perms => (ALL.every(id => permList(perms).includes(id)) ? pill('open', 'كل الصلاحيات') : PERMS.filter(([id]) => perms.includes(id)).map(([, label]) => html`${pill('open', label)} `));
export const roleTitle = r => (r.owner ? 'الرئيس' : r.title || '');
const REQUEST_STATES = { pending: ['pending', 'ينتظر موافقة الرئيس'], approved: ['open', 'وافق الرئيس'], rejected: ['locked', 'لم يوافق الرئيس'] };
export const blankPerson = () => ({ email: '', name: '', preset: 'مدير البرنامج', title: '', editing: false, perms: presetPerms('مدير البرنامج') });
export const presetPerms = title => Object.fromEntries((TITLES[title] || []).map(id => [id, true]));
export const personFrom = r => ({ email: r.id, name: r.name, preset: r.title in TITLES ? r.title : '', title: r.title || '', editing: true, perms: Object.fromEntries(permList(r.perms).map(id => [id, true])) });

const personName = email => data().roles?.find(r => r.id === email)?.name || email;
const personRow = r => row({ seg: `person-form:${r.id}`, lead: avatar(r.name), title: r.name, sub: html`<bdi>${r.id}</bdi>${r.by && html`<br>أضافه ${personName(r.by)} بموافقتك`}`,
  cells: [['الصلاحيات', ALL.every(id => permList(r.perms).includes(id)) ? 'كلها' : PERMS.filter(([id]) => r.perms.includes(id)).map(([, label]) => label).join('، ')]], end: roleTitle(r) && pill('info', roleTitle(r)) });
export function peopleView() {
  const team = isOwner() ? [...data().roles].sort((a, b) => Boolean(b.owner) - Boolean(a.owner)) : [];
  return html`<div id="requestList">${requestList()}</div>
    ${isOwner() ? block(`فريق البرنامج (${team.length})`, rows(team.map(personRow))) : muted('اضغط «إضافة شخص» لترسل طلباً إلى الرئيس. لا تعمل الصلاحيات قبل موافقته.')}`;
}
export function personForm(id) {
  const { person } = ui, known = data().roles?.find(r => r.id === id);
  if (known?.owner) return { title: known.name, hint: 'الرئيس', icon: 'people', tone: 'manage', size: 'small', body: html`<p><bdi>${known.id}</bdi></p>${pill('open', 'كل الصلاحيات')}${muted('للرئيس وحده: ' + OWNER_ONLY.join('، ') + '.')}` };
  return { title: person.editing ? person.name : 'إضافة شخص', hint: person.editing ? html`<bdi>${person.email}</bdi>` : !isOwner() && 'طلب ينتظر موافقة الرئيس', icon: 'people', tone: 'manage', body: html`
    ${!isOwner() && muted('يصل طلبك إلى الرئيس، ولا تعمل الصلاحيات قبل موافقته. الإبقاء على الشخص أو إزالته للرئيس وحده.')}
    <div class="grid-2">${input('person.name', 'الاسم', { max: 100 })}${!person.editing && input('person.email', 'إيميل حسابه في Google', { type: 'email', max: 200 })}
      ${select('person.preset', 'الصفة', [...Object.keys(TITLES).map(t => [t, t]), ['', 'صفة أخرى']])}
      ${!person.preset && input('person.title', 'اكتب الصفة', { max: 60 })}</div>
    <div class="row-between mt"><h3>ما الذي يستطيع فعله؟</h3><div class="actions">${button('all-perms', 'تحديد الكل', { id: 'all', small: true, kind: 'outline' })}${button('all-perms', 'إلغاء الكل', { small: true, kind: 'outline' })}</div></div>
    <div class="grid-2 perms">${PERMS.map(([perm, label, hint]) => check(`person.perms.${perm}`, label, hint))}</div>
    <p class="notice"><strong>للرئيس وحده، ولا تُمنح لأحد:</strong> ${OWNER_ONLY.join('، ')}.</p>`,
    foot: saveBar('save-person', isOwner() ? 'حفظ' : 'إرسال إلى الرئيس للموافقة', person.editing && button('delete-person', 'إزالة من الفريق', { id: person.email, kind: 'danger' })) };
}

export function requestList() {
  const list = data().requests;
  if (!isOwner()) {
    return list.length > 0 && html`<section class="card"><h2>طلباتي</h2>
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
// ==================== الواجهة والإعدادات ====================
const group = (id, title, body, open) => html`<details class="q-block" id="front_${id}" ${open && html`open`}><summary><span class="grow">${title}</span></summary>${body}</details>`;
export function frontView() {
  ui.front ??= { ...texts(), logo: app.site.logo || '', showBook: !app.site.hideBook };
  const custom = Boolean(ui.front.logo);
  return html`
    <section class="card"><h2>النصوص والشعار</h2>
      ${muted('الحقل الذي تتركه فارغاً لا يظهر في الموقع. لا يتغير شيء عند الزوار قبل الحفظ.')}
      ${group('top', 'أعلى الموقع', html`${input('front.title', 'اسم المنصة', { max: 80 })}${input('front.subtitle', 'السطر تحت الاسم', { max: 120 })}
        <div class="logo-row"><img class="brand-logo" src="${ui.front.logo || DEFAULT_LOGO}" alt="الشعار الحالي">${filePicker('logoFile', 'تغيير الشعار', 'image/*', 'logo')}</div>
        ${custom && html`<div class="actions">${button('reset-logo', 'استعادة الشعار الأصلي', { kind: 'outline', small: true })}</div>`}`, true)}
      ${group('hero', 'أول الصفحة', html`${input('front.verse', 'الآية', { max: 200 })}${input('front.heading', 'العنوان الكبير', { max: 100 })}${area('front.intro', 'النص التعريفي', { max: 600 })}
        <div class="grid-2">${input('front.period', 'مدة البرنامج', { max: 60 })}${input('front.bookPlace', 'المكان', { max: 60 })}
          ${input('front.startDate', 'تاريخ البداية (يظهر منه كم بقي)', { type: 'date' })}</div>`)}
      ${group('book', 'الكتاب ثلاثي الأبعاد', html`${check('front.showBook', 'إظهار الكتاب في الصفحة الرئيسية')}
        <div class="grid-2">${input('front.bookTitle', 'اسم الكتاب (ويظهر في رسائل التذكير)', { max: 40 })}${input('front.bookAuthor', 'المؤلف', { max: 60 })}
          ${input('front.bookQuote', 'الاقتباس في أول صفحة', { max: 160 })}${input('front.bookQuoteSource', 'مصدر الاقتباس', { max: 60 })}</div>`)}
      ${group('idea', 'فكرة الكتاب', html`${input('front.ideaHeading', 'العنوان', { max: 80 })}${area('front.ideaQuestion', 'السؤال الذي بدأ به الكتاب', { max: 500 })}${area('front.ideaAnswer', 'الجواب باختصار', { max: 400 })}`)}
      ${group('pairs', 'بطاقات الداء والدواء', html`${input('front.pairsHeading', 'العنوان (اتركه فارغاً لإخفاء البطاقات)', { max: 80 })}
        ${[1, 2, 3, 4].map(n => html`<div class="grid-2 pair-fields">${input(`front.ill${n}`, `الداء ${n}`, { max: 30 })}${input(`front.cure${n}`, `دواؤه`, { max: 30 })}
          ${input(`front.illText${n}`, 'وصف الداء', { max: 90 })}${input(`front.cureText${n}`, 'وصف الدواء', { max: 90 })}</div>`)}`)}
      ${group('how', 'خطوات البرنامج', html`${input('front.howHeading', 'العنوان (اتركه فارغاً لإخفاء الخطوات)', { max: 80 })}
        ${[1, 2, 3, 4, 5].map(n => html`<div class="grid-2 pair-fields">${input(`front.step${n}`, `الخطوة ${n}`, { max: 40 })}${input(`front.stepText${n}`, 'وصفها', { max: 120 })}</div>`)}`)}
      ${group('end', 'الدورات وآخر الصفحة', html`${input('front.topics', 'عنوان قائمة الدورات (اتركه فارغاً لإخفائها)', { max: 60 })}${input('front.closing', 'العنوان في آخر الصفحة', { max: 80 })}
        ${muted('عناوين الدورات في القائمة وداخل الكتاب تتغير من «الدورات».')}`)}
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
    ${landingView({ ...app.site, ...draft }, '', true)}`;
}

export function settingsView() {
  ui.settings ??= { registrationOpen: app.site.registrationOpen, portalOpen: app.program.portalOpen, whatsappUrl: app.program.whatsappUrl, lessonMinutes: lessonMinutes(app.program) };
  return html`<section class="card"><h2>الإظهار والإخفاء</h2>
    ${check('settings.registrationOpen', 'التسجيل مفتوح', 'يستطيع أي شخص إنشاء حساب بالإيميل أو بحساب Google')}
    ${check('settings.portalOpen', 'صفحة الطلاب ظاهرة', 'عند إخفائها يرى الطالب المسجل رسالة «تم تسجيلك» والإعلانات فقط')}
    ${input('settings.whatsappUrl', 'رابط مجموعة واتساب (يظهر للطلاب المسجلين)', { type: 'url', placeholder: 'https://chat.whatsapp.com/...' })}
    ${input('settings.lessonMinutes', 'أقل مدة بين فتح الدرس الأونلاين وإكماله (بالدقائق، حتى 100)', { type: 'number' })}
    <p class="hint">لا يستطيع الطالب أن يضغط «أكملت الدرس» قبل موعد الدرس، ولا قبل أن يفتحه وتمر هذه المدة. اكتب 0 لإلغاء المدة.</p>
    <div class="actions">${button('save-settings', 'حفظ الإعدادات')}</div></section>
    ${isOwner() && html`<section class="card"><h2>نسخة من قاعدة البيانات</h2>
      ${muted('ملف واحد فيه كل بيانات المنصة، ومنها الإيميلات. هذا الزر لك وحدك.')}
      <div class="actions">${button('export-all', 'سحب قاعدة البيانات كاملة')}</div></section>`}`;
}

// أجزاء تُحدَّث أثناء الكتابة دون إعادة عرض الصفحة، فلا يضيع مكان المؤشر: بداية المسار ثم العنصر ثم محتواه
export const LIVE = [
  ['remind.text', 'sendLinks', sendLinks],
  ['list.', 'accountList', accountList],
  ['front.', 'frontPreview', frontPreview]
];
