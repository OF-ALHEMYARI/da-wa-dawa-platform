// لوحة الإدارة. كل شخص يرى التبويبات التي منحه المالك صلاحيتها، والقواعد في firestore.rules تفرض ذلك.
import { formatDate, gmailLinks, hasContent, html, rankStudents, reminderText, upcomingSessions, whatsappLink } from './core.js';
import { app, area, button, can, check, fileButton, input, isOwner, isStaff, lectureCard, muted, pill, select, siteUrl, stat, today, ui } from './ui.js';

export const PERMS = [
  ['content', 'إدارة المحتوى', 'الأقسام والدروس ونشر المحاضرات والإظهار والإخفاء'],
  ['grades', 'الدرجات', 'الصدارة واعتماد درجات الطلاب'],
  ['teach', 'شيخ', 'إضافة المحاضرات وتصحيح الإجابات بلا أسماء'],
  ['media', 'إعلامي', 'رفع الصور والإعلانات في الواجهة'],
  ['remind', 'التذكير', 'نشر التنبيهات وإرسالها بواتساب']
];

// needs: ما يجب تحميله قبل عرض التبويب
export const TABS = [
  { id: 'grades', label: 'الدرجات', perm: 'grades', needs: ['lectures', 'students', 'essays'], view: gradesView },
  { id: 'content', label: 'المحتوى', perm: 'content', needs: ['plan', 'lectures'], view: contentView },
  { id: 'lectures', label: 'المحاضرات', perm: 'teach', needs: ['plan', 'lectures'], view: lecturesView },
  { id: 'essays', label: 'التصحيح', perm: 'teach', needs: ['lectures', 'essays'], view: essaysView },
  { id: 'ads', label: 'الإعلانات', perm: 'media', needs: ['ads'], view: adsTabView },
  { id: 'remind', label: 'التذكير', perm: 'remind', needs: [], ownerNeeds: ['students', 'accounts'], view: remindView },
  { id: 'people', label: 'الصلاحيات', owner: true, needs: ['roles'], view: peopleView },
  { id: 'accounts', label: 'الحسابات', owner: true, needs: ['students', 'accounts'], view: accountsView },
  { id: 'settings', label: 'الإعدادات', owner: true, needs: [], view: settingsView }
];
export const myTabs = () => (isStaff() ? TABS.filter(t => (t.owner ? isOwner() : can(t.perm))) : []);

const data = () => app.data;
const lecturesById = () => new Map(data().lectures.map(l => [l.id, l]));
const questionOf = essay => lecturesById().get(essay.lectureId)?.questions.find(q => q.id === essay.questionId);
export const answerKeys = () => Object.fromEntries(data().lectures.map(l =>
  [l.id, Object.fromEntries(l.questions.filter(q => q.type === 'mcq').map(q => [q.id, q.correctIndex]))]));
const essayOwner = essay => data().students.find(s => s.essays[essay.questionId] === essay.id);
const table = (label, head, rows) => html`<div class="table-wrap" tabindex="0" role="region" aria-label="${label}"><table>
  <thead><tr>${head.map(h => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`;

// ==================== الدرجات ====================
function gradesView() {
  const { program } = app;
  const ranked = rankStudents(program, answerKeys(), data().students);
  const graded = data().essays.filter(e => e.status === 'graded' && essayOwner(e));
  const medals = { 1: '🥇 الأول', 2: '🥈 الثاني', 3: '🥉 الثالث' };
  const podium = ranked.filter(s => s.rank <= 3 && s.overallPct > 0).slice(0, 3);
  return html`
    <div class="grid-3">
      ${stat(ranked.length, 'الطلاب')}
      ${stat(Object.keys(program.lectures).length, 'المحاضرات المنشورة')}
      ${stat(data().essays.filter(e => e.status === 'pending').length, 'إجابات تنتظر الشيخ')}
    </div>
    ${graded.length > 0 && html`<section class="card"><h2>درجات تنتظر اعتمادك (${graded.length})</h2>
      ${graded.map(e => html`<div class="q-block">
        <div class="row-between"><strong>${essayOwner(e).name}</strong><strong class="accent">${e.score}%</strong></div>
        <p class="muted">${questionOf(e)?.text}</p><p class="answer">${e.text}</p>
        <div class="actions">${button('approve-essay', 'اعتماد', { id: e.id, small: true })}${button('return-essay', 'إعادة إلى الشيخ', { id: e.id, small: true, kind: 'outline' })}</div>
      </div>`)}</section>`}
    <section class="card">
      <div class="row-between"><h2>لوحة الصدارة</h2><div class="actions">${button('refresh', 'تحديث', { small: true, kind: 'outline' })}
        ${isOwner() && button('export-csv', 'تصدير إلى Excel', { small: true, kind: 'outline' })}</div></div>
      ${ranked.length === 0 ? muted('لم يسجل أي طالب بعد.') : html`
        <div class="podium">${podium.map(s => html`<div class="podium-card rank-${s.rank}" data-tilt><div class="medal">${medals[s.rank]}</div><h3>${s.name}</h3><div class="podium-score">${s.overallPct}%</div></div>`)}</div>
        ${table('درجات الطلاب', ['المركز', 'الطالب', ...program.sections.map((_, i) => `القسم ${i + 1}`), 'العامة'], ranked.map(s => html`
          <tr><td>${s.rank}</td><td><strong>${s.name}</strong></td>${s.breakdown.map(b => html`<td title="حضوري ${b.inPersonPct}% / أونلاين ${b.onlinePct}%">${b.sectionTotalPct}%</td>`)}<td><strong class="accent">${s.overallPct}%</strong></td></tr>`))}`}
    </section>
    <section class="card"><h2>إجابات كل سؤال</h2>
      ${Object.values(program.lectures).length === 0 && muted('لا توجد محاضرات منشورة بعد.')}
      ${Object.values(program.lectures).map(lec => lec.questions.map((q, i) => {
        const full = lecturesById().get(lec.id)?.questions.find(x => x.id === q.id);
        const answered = data().students.filter(s => s.answers[lec.id]);
        return html`<details class="q-block" id="ins_${q.id}"><summary><span class="grow">${lec.title}<br><small>س${i + 1}: ${q.text}</small></span><small class="muted">${answered.length} إجابة</small></summary>
          ${q.type === 'mcq' && html`<p class="accent">الصحيح: ${full?.options[full.correctIndex]}</p>`}
          ${answered.length > 0 && table('إجابات السؤال', ['الطالب', 'الإجابة'], answered.map(s => html`<tr><td>${s.name}</td>
            <td class="answer-cell">${q.type === 'mcq' ? q.options[s.answers[lec.id][q.id]] : data().essays.find(e => e.id === s.essays[q.id])?.text}</td></tr>`))}
        </details>`;
      }))}
    </section>`;
}

// ==================== المحتوى ====================
const STATES = [['open', 'مفتوح للطلاب'], ['soon', 'قريباً (العنوان فقط)'], ['done', 'انتهى (يُعرض بلا إجابات جديدة)'], ['hidden', 'مخفي']];
const stateLabel = s => STATES.find(([id]) => id === s)[1];

function contentView() {
  const pending = data().lectures.filter(l => !l.published);
  const published = data().lectures.filter(l => l.published);
  const lectureItem = l => html`<details class="q-block" id="pub_${l.id}"><summary><span class="grow">${l.title}</span>${pill(l.published ? 'open' : 'pending', l.published ? 'ظاهرة' : 'مخفية')}</summary>
    ${lectureCard(l)}<ol>${l.questions.map(q => html`<li>${q.text}${q.type === 'mcq' && html`<br><small class="muted">${q.options.join('، ')}. الصحيح: ${q.options[q.correctIndex]}</small>`}</li>`)}</ol>
    <div class="actions">${l.published ? button('hide-lecture', 'إخفاء عن الطلاب', { id: l.id, kind: 'outline', small: true }) : html`
      ${button('publish-lecture', 'نشر للطلاب', { id: l.id, small: true })}${button('edit-lecture', 'تعديل', { id: l.id, kind: 'outline', small: true })}`}
      ${button('delete-lecture', 'حذف', { id: l.id, kind: 'danger', small: true })}</div></details>`;
  const sum = data().plan.sections.reduce((a, s) => a + s.programWeight, 0);
  return html`
    ${ui.lecture && lectureForm()}
    <section class="card"><h2>المحاضرات الحضورية</h2>
      ${data().lectures.length === 0 && muted('لا توجد محاضرات بعد. يضيفها المشايخ من تبويب «المحاضرات».')}
      ${pending.length > 0 && html`<h3>تنتظر النشر (${pending.length})</h3>${pending.map(lectureItem)}`}
      ${published.length > 0 && html`<h3>المنشورة (${published.length})</h3>${published.map(lectureItem)}`}
    </section>
    <section class="card"><h2>الأقسام والدروس الأونلاين</h2>
      ${sum !== 100 && html`<p class="notice notice-warn">مجموع أوزان الأقسام ${sum}%. تُحسب النسبة العامة بالتناسب مع المجموع.</p>`}
      ${data().plan.sections.map(sectionEditor)}
    </section>`;
}

function sectionEditor(saved) {
  const sec = ui.sections[saved.id] ??= structuredClone(saved);
  const p = `sections.${sec.id}`;
  return html`<details class="q-block" id="edit_${sec.id}"><summary><span class="grow">${saved.title}</span>${pill(hasContent(saved) ? 'open' : 'locked', stateLabel(saved.state))}</summary>
    <div class="grid-2">${input(`${p}.title`, 'عنوان القسم')}${select(`${p}.state`, 'حالة القسم', STATES)}</div>
    <div class="grid-weights">${input(`${p}.programWeight`, 'وزنه من البرنامج %', { type: 'number' })}${input(`${p}.inPersonWeight`, 'الحضوري %', { type: 'number' })}
      <p class="hint">الأونلاين يكمل الباقي إلى 100%.</p></div>
    <h3>الدروس الأونلاين</h3>
    ${sec.lessons.map((l, i) => html`<fieldset class="q-block"><legend>الدرس ${i + 1}</legend>
      ${input(`${p}.lessons.${i}.title`, 'العنوان')}
      <div class="grid-2">${input(`${p}.lessons.${i}.date`, 'التاريخ', { type: 'date' })}${input(`${p}.lessons.${i}.time`, 'الوقت', { type: 'time' })}</div>
      ${input(`${p}.lessons.${i}.url`, 'رابط الدرس (Zoom أو YouTube أو غيرهما)', { type: 'url', placeholder: 'https://', max: 500 })}
      ${fileField(`${p}.lessons.${i}`, l.file)}
      <div class="actions">${button('remove-lesson', 'حذف الدرس', { id: sec.id, extra: i, kind: 'danger', small: true })}</div></fieldset>`)}
    <div class="actions">${button('add-lesson', 'إضافة درس', { id: sec.id, kind: 'outline' })}${button('save-section', 'حفظ القسم', { id: sec.id })}</div>
  </details>`;
}

// رفع PDF كامل ثم اقتطاع الصفحات المطلوبة منه في المتصفح
function fileField(path, file) {
  return html`<div class="file-field"><strong>صفحات الكتاب</strong>
    ${file ? html`<div class="actions">${fileButton(file)}${button('remove-file', 'إزالة الملف', { id: path, kind: 'outline', small: true })}</div>` : html`
      <div class="grid-weights"><div class="field"><label for="${path}.pdf">ملف PDF</label><input type="file" id="${path}.pdf" accept="application/pdf"></div>
        <div class="field"><label for="${path}.from">من صفحة</label><input type="number" min="1" id="${path}.from"></div>
        <div class="field"><label for="${path}.to">إلى صفحة</label><input type="number" min="1" id="${path}.to"></div></div>
      <div class="actions">${button('upload-file', 'رفع الصفحات', { id: path, kind: 'outline', small: true })}<small class="muted">أرقام الصفحات بحسب ترتيبها في ملف PDF. اتركها فارغة لرفع الملف كاملاً، والحد 5 م.ب.</small></div>`}
  </div>`;
}

// ==================== المشايخ ====================
function lectureForm() {
  const form = ui.lecture;
  return html`<section class="card" id="lectureForm"><h2>${form.id ? 'تعديل المحاضرة' : 'محاضرة جديدة'}</h2>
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

function lecturesView() {
  const mine = data().lectures.filter(l => l.by === app.session.email);
  return html`
    ${ui.lecture ? lectureForm() : html`<section class="card"><div class="row-between"><h2>محاضراتي</h2>${button('new-lecture', 'محاضرة جديدة')}</div>
      ${mine.length === 0 && muted('لم تضف محاضرات بعد.')}
      ${mine.map(l => html`<div class="list-row"><div class="grow"><strong>${l.title}</strong>${l.date && html`<br><small class="muted">${formatDate(l.date, l.time)}</small>`}</div>
        ${pill(l.published ? 'open' : 'pending', l.published ? 'منشورة' : 'تنتظر النشر')}${!l.published && button('edit-lecture', 'تعديل', { id: l.id, kind: 'outline', small: true })}</div>`)}
    </section>`}`;
}

function essaysView() {
  const open = data().essays.filter(e => e.status !== 'approved').sort((a, b) => a.status === b.status ? a.id.localeCompare(b.id) : a.status === 'pending' ? -1 : 1);
  return html`<section class="card"><div class="row-between"><h2>تصحيح الإجابات النصية</h2>${button('refresh', 'تحديث', { small: true, kind: 'outline' })}</div>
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
  const ad = ui.ad ??= { id: '', title: '', text: '', link: '', image: '' };
  const list = data().ads;
  return html`
    <section class="card" id="adForm"><h2>${ad.id ? 'تعديل الإعلان' : 'إعلان جديد'}</h2>
      ${input('ad.title', 'العنوان (مطلوب)', { max: 120 })}
      ${area('ad.text', 'النص', { max: 600 })}
      ${input('ad.link', 'رابط (اختياري)', { type: 'url', placeholder: 'https://', max: 500 })}
      <div class="field"><label for="adImage">الصورة</label><input type="file" id="adImage" accept="image/*" data-change="ad-image"></div>
      ${ad.image && html`<img class="ad-preview" src="${ad.image}" alt="معاينة الصورة"><div>${button('remove-ad-image', 'إزالة الصورة', { kind: 'outline', small: true })}</div>`}
      <div class="actions">${button('save-ad', ad.id ? 'حفظ التعديل' : 'نشر الإعلان')}${ad.id && button('cancel-ad', 'إلغاء', { kind: 'outline' })}</div>
    </section>
    <section class="card"><h2>الإعلانات (${list.filter(a => a.visible).length} ظاهرة)</h2>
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
  ui.remind.text ??= reminderText(chosen, siteUrl());
  const text = ui.remind.text.trim();
  const active = new Set((data().students || []).filter(s => s.active).map(s => s.id));
  const emails = (data().accounts || []).filter(a => a.reminders && active.has(a.id)).map(a => a.email);
  const mails = isOwner() && text ? gmailLinks(emails, `تذكير: ${chosen?.title || 'برنامج الداء والدواء'}`, text) : [];
  return html`<section class="card"><h2>إرسال تذكير</h2>
    ${sessions.length > 0 ? select('remind.session', 'الموعد', sessions.map(s => [s.id, `${formatDate(s.date, s.time)}: ${s.title}`]), true)
      : muted('لا توجد مواعيد قادمة. أضف التواريخ من تبويب «المحتوى»، أو اكتب رسالة.')}
    ${area('remind.text', 'الرسالة', { rows: 8, max: 1000 })}
    <div class="actions remind-actions">
      <a class="btn" id="waLink" href="${whatsappLink(text)}" target="_blank" rel="noopener noreferrer">إرسال بواتساب</a>
      ${isOwner() && (mails.length === 0 ? button('none', 'إرسال بالإيميل', { disabled: true }) : mails.map((m, i) => html`
        <a class="btn" data-mail="${i}" href="${m.url}" target="_blank" rel="noopener noreferrer">إرسال بالإيميل${mails.length > 1 ? ` (دفعة ${i + 1}: ${m.count})` : ` (${m.count})`}</a>`))}
      ${button('publish-notice', 'نشر في صفحة الطلاب', { kind: 'outline' })}
    </div>
    <ul class="muted"><li>واتساب: يفتح والرسالة جاهزة، فتختار مجموعة البرنامج وترسل.</li>
      ${isOwner() && html`<li>الإيميل: يفتح Gmail والرسالة والمستلمون جاهزون، ولا يرى أحدهم إيميل غيره. تصل إلى من وافق على التذكير (${emails.length}).</li>`}</ul>
    ${app.program.notice && html`<div class="q-block"><strong>المنشور الآن في صفحة الطلاب</strong><p class="pre">${app.program.notice.text}</p>${button('clear-notice', 'إزالة', { kind: 'outline', small: true })}</div>`}
  </section>`;
}

// ==================== المالك ====================
function peopleView() {
  const person = ui.person ??= { email: '', name: '', editing: false, perms: {} };
  return html`
    <section class="card"><h2>${person.editing ? 'تعديل الصلاحيات' : 'إضافة شخص'}</h2>
      ${person.editing ? html`<p><strong>${person.name}</strong><br><bdi class="muted">${person.email}</bdi></p>` : html`<div class="grid-2">${input('person.name', 'الاسم')}${input('person.email', 'إيميل حسابه في Google', { type: 'email' })}</div>`}
      <h3>ما الذي يستطيع فعله؟</h3>
      ${PERMS.map(([id, label, hint]) => check(`person.perms.${id}`, label, hint))}
      <div class="actions">${button('save-person', 'حفظ')}${person.editing && button('cancel-person', 'إلغاء', { kind: 'outline' })}</div>
    </section>
    <section class="card"><h2>المصرح لهم</h2>
      ${data().roles.map(r => html`<div class="list-row"><div class="grow"><strong>${r.name}</strong><br><bdi class="muted">${r.id}</bdi><br>
        ${r.owner ? pill('info', 'المالك: كل الصلاحيات') : PERMS.filter(([id]) => r.perms.includes(id)).map(([, label]) => html`${pill('open', label)} `)}</div>
        ${!r.owner && html`<div class="actions">${button('edit-person', 'تعديل', { id: r.id, small: true, kind: 'outline' })}${button('delete-person', 'إزالة', { id: r.id, small: true, kind: 'danger' })}</div>`}</div>`)}
    </section>`;
}

function accountsView() {
  const accounts = new Map(data().accounts.map(a => [a.id, a]));
  const students = [...data().students].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  return html`<section class="card"><div class="row-between"><h2>حسابات الطلاب (${students.length})</h2><div class="actions">
      ${button('refresh', 'تحديث', { small: true, kind: 'outline' })}${button('export-csv', 'تصدير إلى Excel', { small: true, kind: 'outline' })}${button('export-all', 'سحب قاعدة البيانات كاملة', { small: true })}</div></div>
    ${muted('هذه الصفحة لك وحدك. لا يستطيع بقية المصرح لهم قراءة الإيميلات ولا سحب القاعدة.')}
    ${students.length === 0 && muted('لم يسجل أي طالب بعد.')}
    ${students.map(s => html`<div class="list-row"><div class="grow"><strong>${s.name}</strong> ${!s.active && pill('pending', 'موقوف')}<br><bdi class="muted">${accounts.get(s.id)?.email}</bdi></div>
      <div class="actions">${button('toggle-student', s.active ? 'إيقاف' : 'تفعيل', { id: s.id, small: true, kind: 'outline' })}${button('delete-student', 'حذف', { id: s.id, small: true, kind: 'danger' })}</div></div>`)}
  </section>`;
}

function settingsView() {
  ui.settings ??= { registrationOpen: app.site.registrationOpen, portalOpen: app.program.portalOpen, whatsappUrl: app.program.whatsappUrl };
  return html`<section class="card narrow"><h2>الإظهار والإخفاء</h2>
    ${check('settings.registrationOpen', 'التسجيل مفتوح', 'يستطيع أي شخص الدخول بحساب Google والتسجيل')}
    ${check('settings.portalOpen', 'صفحة الطلاب ظاهرة', 'عند إخفائها يرى الطالب المسجل رسالة «تم تسجيلك» والإعلانات فقط')}
    ${input('settings.whatsappUrl', 'رابط مجموعة واتساب (يظهر للطلاب المسجلين)', { type: 'url', placeholder: 'https://chat.whatsapp.com/...' })}
    <div class="actions">${button('save-settings', 'حفظ الإعدادات')}</div></section>`;
}
