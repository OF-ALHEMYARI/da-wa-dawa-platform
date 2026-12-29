// واجهة المنصة: العرض والأحداث والحفظ المحلي.
'use strict';
const { html } = Core;
const STORAGE_KEY = 'da_wa_dawa_platform_v5';
const DRAFT_KEY = 'da_wa_dawa_draft';
const THEME_KEY = 'da_wa_dawa_theme';
const $ = id => document.getElementById(id);

// ==================== التخزين ====================
const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } }
};
const parse = text => { try { return JSON.parse(text); } catch { return null; } };

const newQuestion = () => ({ type: 'mcq', text: '', options: ['', '', '', ''], correctIndex: 0, modelAnswer: '' });
const newDraft = () => ({
  sheikhName: '', sheikhDegree: '', sheikhField: '', sheikhBio: '',
  sectionId: state.sections[0].id, title: '', topicSummary: '', ibnQayyimIntent: '', questions: [newQuestion()]
});
function loadDraft() {
  const d = parse(storage.get(DRAFT_KEY));
  const ok = d && Array.isArray(d.questions) && d.questions.length &&
    d.questions.every(q => q && Array.isArray(q.options) && q.options.length === 4);
  return ok ? { ...newDraft(), ...d } : newDraft();
}

let startupMessage = '';
function loadState() {
  const saved = storage.get(STORAGE_KEY);
  if (!saved) return structuredClone(defaultState);
  const clean = Core.normalizeState(parse(saved));
  if (clean) return clean;
  storage.set(STORAGE_KEY + '_corrupt', saved);
  startupMessage = 'تعذرت قراءة البيانات المحفوظة، فعُرضت البيانات التجريبية';
  return structuredClone(defaultState);
}

let state = loadState();
let draft = loadDraft();
const ui = { portal: 'student', admin: 'leaderboard', sheikh: 'create', studentId: null, sectionId: null };

function saveState() {
  if (!storage.set(STORAGE_KEY, JSON.stringify(state))) {
    showToast('تعذر الحفظ في هذا المتصفح. نزّل نسخة احتياطية قبل إغلاق الصفحة');
    return false;
  }
  return true;
}
const saveDraft = () => storage.set(DRAFT_KEY, JSON.stringify(draft));

// يحفظ ثم يعيد العرض ثم يعرض الرسالة (ما لم يفشل الحفظ)
function commit(message) {
  const ok = saveState();
  render();
  if (ok && message) showToast(message);
}

// ==================== أدوات الواجهة ====================
let toastTimer;
function showToast(message) {
  const t = $('toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 4000);
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const today = () => new Date().toLocaleDateString('en-CA');

const pill = (kind, text) => html`<span class="pill pill-${kind}">${text}</span>`;
const stat = (value, label) => html`<div class="stat-box"><div class="val">${value}</div><div class="lbl">${label}</div></div>`;
const empty = text => html`<p class="muted">${text}</p>`;
const tabs = (action, items, current) => html`
  <div class="sub-tabs">${items.map(([id, label]) => html`
    <button type="button" class="sub-btn ${id === current ? 'active' : ''}" data-action="${action}" data-id="${id}" aria-pressed="${id === current}">${label}</button>`)}
  </div>`;
const questionWeight = lec => (100 / Math.max(1, lec.questions.length)).toFixed(1);
const findQuestion = sub => state.lectures.find(l => l.id === sub.lectureId)?.questions.find(q => q.id === sub.questionId);
const findStudent = id => state.students.find(s => s.id === id);

const lectureCard = lec => html`
  <div class="sheikh-bio-box">
    <strong>الشيخ:</strong> ${lec.sheikhName}
    ${lec.sheikhDegree && html`<br><strong>الاختصاص الأكاديمي:</strong> ${lec.sheikhDegree}`}
    ${lec.sheikhField && html`<br><strong>المجال:</strong> ${lec.sheikhField}`}
    ${lec.sheikhBio && html`<br><small>${lec.sheikhBio}</small>`}
  </div>
  ${lec.topicSummary && html`<p><strong>عن المحاضرة:</strong> ${lec.topicSummary}</p>`}
  ${lec.ibnQayyimIntent && html`<div class="ibn-qayyim-box"><strong>ماذا أراد الإمام ابن القيم في كتاب الداء والدواء؟</strong><br>${lec.ibnQayyimIntent}</div>`}`;

// ==================== بوابة الإدارة ====================
const ADMIN_TABS = [
  ['leaderboard', 'الصدارة'], ['students', 'الطلاب'], ['stages', 'المراحل'], ['weights', 'الأوزان'],
  ['approvals', 'الاعتمادات'], ['inspector', 'الأسئلة والإجابات'], ['data', 'البيانات']
];
const pendingLectures = () => state.lectures.filter(l => !l.approved);
const pendingGrades = () => state.submissions.filter(s => s.sheikhGraded && !s.adminApproved);
const ungradedEssays = () => state.submissions.filter(s => s.type === 'essay' && !s.sheikhGraded);

const adminViews = {
  leaderboard() {
    const ranked = Core.rankStudents(state);
    const medals = { 1: 'المركز الأول 🥇', 2: 'المركز الثاني 🥈', 3: 'المركز الثالث 🥉' };
    return html`
      <div class="grid-3">
        ${stat(state.students.length, 'الطلاب المسجلون')}
        ${stat(state.lectures.filter(l => l.approved).length, 'المحاضرات المعتمدة')}
        ${stat(`${state.sections.filter(s => s.open).length} / ${state.sections.length}`, 'المراحل المفتوحة')}
      </div>
      <div class="card">
        <div class="row-between"><h2>لوحة الصدارة</h2>
          ${ranked.length > 0 && html`<button type="button" class="btn btn-outline btn-sm" data-action="export-csv">تصدير الدرجات إلى Excel</button>`}</div>
        ${ranked.length === 0 ? empty('لا يوجد طلاب بعد. أضفهم من تبويب «الطلاب».') : html`
        <div class="podium">${ranked.filter(st => st.rank <= 3 && st.overallPct > 0).slice(0, 3).map(st => html`
          <div class="podium-card rank-${st.rank}">
            <div class="medal">${medals[st.rank]}</div>
            <h3>${st.name}</h3>
            <div class="podium-score">${st.overallPct}%</div>
          </div>`)}
        </div>
        <div class="table-wrap" tabindex="0" role="region" aria-label="جدول الدرجات"><table>
          <thead><tr><th>المركز</th><th>الطالب</th>${state.sections.map((s, i) => html`<th title="${s.title}">القسم ${i + 1}</th>`)}<th>النسبة العامة</th></tr></thead>
          <tbody>${ranked.map(st => html`
            <tr><td><strong>${st.rank}</strong></td><td>${st.name}</td>
              ${st.breakdown.map(b => html`<td title="حضوري ${b.inPersonPct}% / أونلاين ${b.onlinePct}%">${b.sectionTotalPct}%</td>`)}
              <td><strong class="accent">${st.overallPct}%</strong></td></tr>`)}
          </tbody></table></div>`}
      </div>`;
  },

  students() {
    return html`
      <div class="card">
        <h2>الطلاب (${state.students.length})</h2>
        <label for="newStudent">إضافة طلاب (اسم في كل سطر)</label>
        <textarea id="newStudent" rows="3"></textarea>
        <button type="button" class="btn mt" data-action="add-students">إضافة</button>
      </div>
      <div class="card">
        ${state.students.length === 0 ? empty('لا يوجد طلاب بعد.') : state.students.map(st => html`
          <div class="list-row">
            <input id="name_${st.id}" value="${st.name}" aria-label="اسم الطالب" data-change="rename-student" data-id="${st.id}">
            <button type="button" class="btn btn-danger btn-sm" data-action="delete-student" data-id="${st.id}" aria-label="حذف ${st.name}">حذف</button>
          </div>`)}
      </div>`;
  },

  stages() {
    return html`
      <div class="card">
        <div class="row-between"><h2>المراحل</h2>
          <button type="button" class="btn" data-action="open-next">فتح المرحلة التالية</button></div>
        ${state.sections.map(sec => html`
          <div class="list-row">
            <div class="grow"><strong>${sec.title}</strong><br>${pill(sec.open ? 'open' : 'locked', sec.open ? 'مفتوح للطلاب' : 'مغلق')}</div>
            <button type="button" class="btn btn-sm ${sec.open ? 'btn-outline' : ''}" data-action="toggle-stage" data-id="${sec.id}">${sec.open ? 'إغلاق' : 'فتح'}</button>
          </div>`)}
      </div>`;
  },

  weights() {
    const sum = state.sections.reduce((a, s) => a + s.programWeight, 0);
    const field = (sec, name, label) => html`
      <div><label for="${name}_${sec.id}">${label}</label>
      <input type="number" min="0" max="100" id="${name}_${sec.id}" value="${sec[name]}" data-change="weight" data-id="${sec.id}" data-field="${name}"></div>`;
    return html`
      <div class="card">
        <h2>الأوزان والنسب</h2>
        <p class="muted">وزن الحضوري ووزن الأونلاين يكمل أحدهما الآخر إلى 100% داخل كل قسم.</p>
        <p class="${sum === 100 ? 'notice' : 'notice notice-warn'}">مجموع أوزان الأقسام: <strong>${sum}%</strong>${sum !== 100 && '. يُفضّل أن يكون 100%. تُحسب النسبة العامة حالياً بالتناسب مع هذا المجموع.'}</p>
        ${state.sections.map(sec => html`
          <fieldset class="q-block"><legend>${sec.title}</legend>
            <div class="grid-weights">
              ${field(sec, 'programWeight', 'من البرنامج %')}
              ${field(sec, 'inPersonWeight', 'الحضوري %')}
              ${field(sec, 'onlineWeight', 'الأونلاين %')}
            </div></fieldset>`)}
      </div>`;
  },

  approvals() {
    const lecs = pendingLectures(), subs = pendingGrades();
    return html`
      <div class="card">
        <h2>محاضرات بانتظار الاعتماد (${lecs.length})</h2>
        ${lecs.length === 0 ? empty('لا توجد محاضرات بانتظار الاعتماد.') : lecs.map(l => html`
          <div class="q-block">
            <h3>${l.title}</h3>
            ${lectureCard(l)}
            <ol>${l.questions.map(q => html`<li>${q.text}${q.type === 'mcq' && html`<br><small class="muted">الخيارات: ${q.options.join('، ')}. الإجابة المعتمدة: ${q.options[q.correctIndex]}</small>`}</li>`)}</ol>
            <div class="actions">
              <button type="button" class="btn" data-action="approve-lecture" data-id="${l.id}">اعتماد ونشر للطلاب</button>
              <button type="button" class="btn btn-danger" data-action="delete-lecture" data-id="${l.id}">رفض وحذف</button>
            </div>
          </div>`)}
      </div>
      <div class="card">
        <h2>درجات بانتظار الاعتماد (${subs.length})</h2>
        ${subs.length === 0 ? empty('لا توجد درجات بانتظار الاعتماد.') : subs.map(sub => html`
          <div class="q-block">
            <div><strong>${findStudent(sub.studentId)?.name}</strong> • درجة الشيخ: <strong class="accent">${sub.score}%</strong></div>
            <p class="muted">السؤال: ${findQuestion(sub)?.text}</p>
            <p class="answer">${sub.answerText}</p>
            <div class="actions">
              <button type="button" class="btn btn-sm" data-action="approve-grade" data-id="${sub.id}">اعتماد الدرجة</button>
              <button type="button" class="btn btn-outline btn-sm" data-action="return-grade" data-id="${sub.id}">إعادة إلى الشيخ</button>
            </div>
          </div>`)}
      </div>`;
  },

  inspector() {
    const status = sub => sub.adminApproved ? pill('open', 'معتمدة')
      : pill('pending', sub.sheikhGraded ? 'بانتظار الإدارة' : 'بانتظار الشيخ');
    if (!state.lectures.length) return html`<div class="card">${empty('لا توجد محاضرات بعد.')}</div>`;
    return state.lectures.map(lec => html`
      <div class="card">
        <h2>${lec.title}</h2>
        <div class="actions">${pill(lec.approved ? 'open' : 'pending', lec.approved ? 'معتمدة' : 'بانتظار الاعتماد')}
          ${lec.approved && html`<button type="button" class="btn btn-outline btn-sm" data-action="unapprove-lecture" data-id="${lec.id}">إخفاء عن الطلاب</button>`}
          <button type="button" class="btn btn-danger btn-sm" data-action="delete-lecture" data-id="${lec.id}">حذف</button></div>
        ${lec.questions.map((q, i) => {
          const subs = state.submissions.filter(s => s.questionId === q.id);
          return html`
            <details class="q-block" id="det_${q.id}">
              <summary>س${i + 1} (${q.type === 'mcq' ? 'اختيارات' : 'نصي'}، ${questionWeight(lec)}%): ${q.text} <small class="muted">الإجابات: ${subs.length}</small></summary>
              ${q.type === 'mcq' && html`<p class="accent">الإجابة المعتمدة: <strong>${q.options[q.correctIndex]}</strong></p>`}
              ${subs.length === 0 ? empty('لم يجب أي طالب بعد.') : html`
                <div class="table-wrap" tabindex="0" role="region" aria-label="إجابات السؤال"><table>
                  <thead><tr><th>الطالب</th><th>الإجابة</th><th>الدرجة</th><th>الحالة</th></tr></thead>
                  <tbody>${subs.map(sub => html`<tr>
                    <td><strong>${findStudent(sub.studentId)?.name}</strong></td>
                    <td class="answer-cell">${sub.type === 'mcq' ? q.options[sub.answerIndex] ?? '-' : sub.answerText}</td>
                    <td>${sub.score === null ? '-' : `${sub.score}%`}</td><td>${status(sub)}</td></tr>`)}
                  </tbody></table></div>`}
            </details>`;
        })}
      </div>`);
  },

  data() {
    return html`
      <div class="card"><h2>النسخ الاحتياطي</h2>
        <p class="muted">البيانات محفوظة في هذا المتصفح فقط، ومسح بيانات المتصفح يحذفها. نزّل نسخة بعد كل تعديل مهم.</p>
        <div class="actions">
          <button type="button" class="btn" data-action="export-json">تنزيل نسخة احتياطية</button>
          <button type="button" class="btn btn-outline" data-action="import-json">استعادة من ملف</button>
          <button type="button" class="btn btn-outline" data-action="export-csv">تصدير الدرجات إلى Excel</button>
        </div></div>
      <div class="card"><h2>بدء جديد</h2>
        <p class="muted">كلا الخيارين يحذف البيانات الحالية من هذا المتصفح.</p>
        <div class="actions">
          <button type="button" class="btn btn-danger" data-action="start-empty">بدء برنامج فارغ</button>
          <button type="button" class="btn btn-danger" data-action="reset-demo">إعادة البيانات التجريبية</button>
        </div></div>`;
  }
};

// ==================== بوابة المشايخ ====================
const sheikhViews = {
  create() {
    const w = (100 / draft.questions.length).toFixed(1);
    const input = (name, label, placeholder) => html`
      <label for="d_${name}">${label}</label><input id="d_${name}" value="${draft[name]}" placeholder="${placeholder}" data-input="draft" data-field="${name}">`;
    const area = (name, label, placeholder) => html`
      <label for="d_${name}">${label}</label><textarea id="d_${name}" rows="3" placeholder="${placeholder}" data-input="draft" data-field="${name}">${draft[name]}</textarea>`;
    return html`
      <div class="card">
        <h2>محاضرة حضورية جديدة</h2>
        <p class="muted">تُحفظ المسودة تلقائياً أثناء الكتابة.</p>
        <div class="grid-2">
          <div>
            ${input('sheikhName', 'اسم الشيخ (مطلوب)', 'مثال: د. خالد السالم')}
            ${input('sheikhDegree', 'الاختصاص الجامعي الأكاديمي', 'مثال: دكتوراه في الحديث')}
            ${input('sheikhField', 'المجال', 'مثال: تزكية النفوس')}
            ${area('sheikhBio', 'نبذة تعريفية عن الشيخ', 'نبذة مختصرة تظهر للطلاب')}
          </div>
          <div>
            <label for="d_sectionId">القسم</label>
            <select id="d_sectionId" data-input="draft" data-field="sectionId">${state.sections.map(s => html`
              <option value="${s.id}" ${s.id === Number(draft.sectionId) && html`selected`}>${s.title}</option>`)}</select>
            ${input('title', 'عنوان المحاضرة (مطلوب)', 'مثال: آفة التسويف وطول الأمل (30 يناير)')}
            ${area('topicSummary', 'شرح بسيط عن الموضوع', 'أبرز محاور المحاضرة')}
            ${area('ibnQayyimIntent', 'ماذا أراد الإمام ابن القيم في كتاب الداء والدواء؟', 'المقصد التربوي في هذا الفصل')}
          </div>
        </div>
      </div>
      <div class="card">
        <h2>أسئلة المحاضرة <small class="muted">(${w}% لكل سؤال)</small></h2>
        ${draft.questions.map((q, i) => html`
          <fieldset class="q-block"><legend>السؤال ${i + 1}</legend>
            <label for="q_type_${i}">نوع السؤال</label>
            <select id="q_type_${i}" data-change="question-type" data-index="${i}">
              <option value="mcq" ${q.type === 'mcq' && html`selected`}>اختيارات متعددة (تصحيح تلقائي)</option>
              <option value="essay" ${q.type === 'essay' && html`selected`}>إجابة نصية (تقييم أعمى)</option>
            </select>
            <label for="q_text_${i}">نص السؤال</label>
            <input id="q_text_${i}" value="${q.text}" data-input="question" data-index="${i}" data-field="text">
            ${q.type === 'mcq' ? html`
              <p class="hint">اكتب الخيارات وحدد الدائرة بجانب الإجابة الصحيحة. الخيارات الفارغة لا تظهر للطلاب.</p>
              ${q.options.map((opt, o) => html`
                <div class="choice-row">
                  <input type="radio" name="correct_${i}" id="q_ok_${i}_${o}" ${q.correctIndex === o && html`checked`} data-change="question-correct" data-index="${i}" data-option="${o}" aria-label="الخيار ${o + 1} هو الإجابة الصحيحة">
                  <input id="q_opt_${i}_${o}" value="${opt}" placeholder="الخيار ${o + 1}" aria-label="نص الخيار ${o + 1}" data-input="question-option" data-index="${i}" data-option="${o}">
                </div>`)}` : html`
              <label for="q_model_${i}">الإجابة النموذجية (اختياري، تظهر للشيخ وقت التقييم)</label>
              <textarea id="q_model_${i}" rows="2" data-input="question" data-index="${i}" data-field="modelAnswer">${q.modelAnswer}</textarea>`}
            ${draft.questions.length > 1 && html`<button type="button" class="btn btn-danger btn-sm mt" data-action="remove-question" data-id="${i}">حذف السؤال ${i + 1}</button>`}
          </fieldset>`)}
        <div class="actions">
          <button type="button" class="btn btn-outline" data-action="add-question">إضافة سؤال</button>
          <button type="button" class="btn" data-action="submit-lecture">إرسال للاعتماد</button>
        </div>
      </div>`;
  },

  blind() {
    // الرقم ثابت لكل إجابة، والاسم لا يُعرض في هذه البوابة
    const essays = state.submissions.filter(s => s.type === 'essay')
      .map((sub, i) => ({ sub, number: 101 + i }))
      .sort((a, b) => a.sub.sheikhGraded - b.sub.sheikhGraded);
    return html`
      <div class="card">
        <h2>التقييم الأعمى للإجابات النصية</h2>
        <p class="muted">تظهر الإجابات بلا أسماء. قيّم كل إجابة من 0 إلى 100، ثم تعتمد الإدارة الدرجة.</p>
        ${essays.length === 0 ? empty('لا توجد إجابات نصية حالياً.') : essays.map(({ sub, number }) => {
          const q = findQuestion(sub);
          return html`
            <div class="q-block">
              <div class="row-between">${pill('info', `إجابة رقم ${number}`)}
                ${sub.adminApproved ? pill('open', `معتمدة: ${sub.score}%`) : sub.sheikhGraded ? pill('pending', `${sub.score}%، بانتظار الإدارة`) : pill('pending', 'بانتظار التقييم')}</div>
              <p><strong>السؤال: ${q?.text}</strong></p>
              <p class="answer">${sub.answerText}</p>
              ${q?.modelAnswer && html`<details><summary>الإجابة النموذجية</summary><p>${q.modelAnswer}</p></details>`}
              ${!sub.adminApproved && html`<div class="actions">
                <label for="grade_${sub.id}">الدرجة (0 – 100)</label>
                <input class="input-num" type="number" inputmode="numeric" min="0" max="100" id="grade_${sub.id}" value="${sub.score ?? ''}">
                <button type="button" class="btn btn-sm" data-action="save-grade" data-id="${sub.id}">حفظ الدرجة</button>
              </div>`}
            </div>`;
        })}
      </div>`;
  }
};

// ==================== بوابة الطلاب ====================
function studentView() {
  const student = findStudent(ui.studentId) || state.students[0];
  if (!student) return html`<div class="card"><h2>لا يوجد طلاب بعد</h2>${empty('أضف الطلاب من بوابة الإدارة، تبويب «الطلاب».')}</div>`;
  ui.studentId = student.id;
  const m = Core.studentMetrics(state, student.id);
  const open = state.sections.filter(s => s.open);
  const sec = open.find(s => s.id === ui.sectionId) || open[0];
  ui.sectionId = sec?.id ?? null;
  const sm = sec && m.breakdown.find(b => b.sectionId === sec.id);
  const lectures = sec ? state.lectures.filter(l => l.sectionId === sec.id && l.approved) : [];

  const question = (lec, q, i) => {
    const sub = state.submissions.find(s => s.studentId === student.id && s.questionId === q.id);
    const key = `${student.id}_${q.id}`;
    let body;
    if (sub) {
      const answer = q.type === 'mcq' ? q.options[sub.answerIndex] : sub.answerText;
      body = html`<p class="answer">${answer}</p><p class="notice">${sub.adminApproved
        ? html`درجتك: <strong>${sub.score}%</strong>` : 'أُرسلت إجابتك، وتظهر الدرجة بعد التقييم والاعتماد.'}</p>`;
    } else if (q.type === 'mcq') {
      body = html`<div role="radiogroup" aria-label="${q.text}">${q.options.map((opt, o) => html`
          <label class="option"><input type="radio" name="ans_${key}" id="ans_${key}_${o}" value="${o}" data-keep> <span>${opt}</span></label>`)}</div>
        <button type="button" class="btn btn-sm mt" data-action="answer-mcq" data-id="${q.id}">إرسال الإجابة</button>`;
    } else {
      body = html`<textarea id="txt_${key}" rows="4" aria-label="${q.text}" placeholder="اكتب إجابتك هنا (تُعرض للشيخ بلا اسمك)" data-keep></textarea>
        <button type="button" class="btn btn-sm mt" data-action="answer-essay" data-id="${q.id}">إرسال الإجابة</button>`;
    }
    return html`<div class="q-block"><strong>س${i + 1} (${questionWeight(lec)}%): ${q.text}</strong>${body}</div>`;
  };

  return html`
    <div class="card row-between">
      <h2>مسار الطالب</h2>
      <div><label for="studentSwitcher">عرض المسار باسم</label>
        <select id="studentSwitcher" data-change="switch-student">${state.students.map(s => html`
          <option value="${s.id}" ${s.id === student.id && html`selected`}>${s.name}</option>`)}</select></div>
    </div>
    <div class="grid-3">
      ${stat(`${m.overallPct}%`, 'نسبتك في البرنامج كاملاً')}
      ${sec && stat(`${sm.inPersonPct}%`, `الحضوري في هذا القسم (وزنه ${sec.inPersonWeight}%)`)}
      ${sec && stat(`${sm.onlinePct}%`, `الأونلاين في هذا القسم (وزنه ${sec.onlineWeight}%)`)}
    </div>
    <div class="roadmap">${state.sections.map((s, i) => html`
      <button type="button" class="stage-node ${s.open ? 'open' : 'locked'} ${s.id === sec?.id ? 'selected' : ''}" ${!s.open && html`disabled`} data-action="select-section" data-id="${s.id}" aria-pressed="${s.id === sec?.id}">
        ${pill(s.open ? 'open' : 'locked', s.open ? 'مفتوح' : 'مغلق 🔒')}
        <span class="stage-title">${s.title}</span>
        <span class="progress-bar"><span class="progress-fill" data-width="${m.breakdown[i].sectionTotalPct}"></span></span>
        <span class="muted">الإنجاز: ${m.breakdown[i].sectionTotalPct}%</span>
      </button>`)}
    </div>
    ${!sec ? html`<div class="card">${empty('لم تُفتح أي مرحلة بعد.')}</div>` : html`
    <div class="grid-2">
      <div class="card">
        <h2>المحاضرات الحضورية</h2>
        ${lectures.length === 0 ? empty('لم تُنشر محاضرات في هذا القسم بعد.') : lectures.map(lec => html`
          <article class="lecture"><h3>${lec.title}</h3>${lectureCard(lec)}${lec.questions.map((q, i) => question(lec, q, i))}</article>`)}
      </div>
      <div class="card">
        <h2>الدروس الأونلاين</h2>
        ${sec.onlineLessons.length === 0 ? empty('لا توجد دروس أونلاين في هذا القسم.') : sec.onlineLessons.map(l => {
          const done = student.onlineCompleted.includes(l.id);
          return html`<div class="list-row"><strong class="grow">${l.title}</strong>
            <button type="button" class="btn btn-sm ${done ? '' : 'btn-outline'}" data-action="toggle-lesson" data-id="${l.id}" aria-pressed="${done}">${done ? 'مكتمل ✓' : 'تحديد كمكتمل'}</button></div>`;
        })}
      </div>
    </div>`}`;
}

// ==================== العرض ====================
function badge(id, count) {
  $(id).textContent = count;
  $(id).hidden = count === 0;
}

function render() {
  const view = $('view');
  // نحتفظ بما كتبه المستخدم ولم يرسله، وبالأقسام المفتوحة وموضع التركيز
  const kept = [...view.querySelectorAll('[data-keep]')].map(e => [e.id, e.value, e.checked]);
  const opened = [...view.querySelectorAll('details[id][open]')].map(e => e.id);
  const focusId = view.contains(document.activeElement) ? document.activeElement.id : '';

  const content = ui.portal === 'admin' ? html`${tabs('admin-tab', ADMIN_TABS, ui.admin)}${adminViews[ui.admin]()}`
    : ui.portal === 'sheikh' ? html`${tabs('sheikh-tab', [['create', 'إضافة محاضرة'], ['blind', 'تقييم الإجابات']], ui.sheikh)}${sheikhViews[ui.sheikh]()}`
    : studentView();
  view.innerHTML = String(content);

  kept.forEach(([id, value, checked]) => {
    const e = $(id);
    if (!e) return;
    if (e.type === 'radio') e.checked = checked; else e.value = value;
  });
  opened.forEach(id => $(id)?.setAttribute('open', ''));
  view.querySelectorAll('[data-width]').forEach(e => { e.style.width = `${e.dataset.width}%`; });
  if (focusId) $(focusId)?.focus({ preventScroll: true });

  document.querySelectorAll('.nav-btn').forEach(b => {
    const on = b.dataset.id === ui.portal;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  badge('adminBadge', pendingLectures().length + pendingGrades().length);
  badge('sheikhBadge', ungradedEssays().length);
}

// ==================== الإجراءات ====================
const byId = (list, id) => list.find(x => String(x.id) === id);

function submitAnswer(questionId, read) {
  const lec = state.lectures.find(l => l.approved && l.questions.some(q => q.id === questionId));
  const sec = lec && state.sections.find(s => s.id === lec.sectionId);
  if (!sec?.open) { render(); showToast('هذا السؤال لم يعد متاحاً'); return; }
  if (state.submissions.some(s => s.studentId === ui.studentId && s.questionId === questionId)) { render(); return; }
  const q = lec.questions.find(x => x.id === questionId);
  const result = read(q);
  if (result.error) { showToast(result.error); return; }
  state.submissions.push({ id: Core.uid('sub'), studentId: ui.studentId, lectureId: lec.id, questionId, type: q.type, ...result.data });
  commit(result.message);
}

function replaceState(next, message) {
  state = next;
  ui.studentId = ui.sectionId = null;
  draft = newDraft();
  saveDraft();
  commit(message);
}

const actions = {
  'toggle-theme'() {
    const next = document.body.classList.contains('theme-light') ? 'dark' : 'light';
    storage.set(THEME_KEY, next);
    applyTheme(next);
  },
  portal(id) { history.pushState(null, '', `#${id}`); ui.portal = id; render(); },
  'admin-tab'(id) { ui.admin = id; render(); },
  'sheikh-tab'(id) { ui.sheikh = id; render(); },
  'select-section'(id) { ui.sectionId = Number(id); render(); },

  'toggle-stage'(id) {
    const sec = byId(state.sections, id);
    sec.open = !sec.open;
    commit(`تم ${sec.open ? 'فتح' : 'إغلاق'} ${sec.title}`);
  },
  'open-next'() {
    const next = state.sections.find(s => !s.open);
    if (!next) { showToast('جميع المراحل مفتوحة بالفعل'); return; }
    next.open = true;
    commit(`تم فتح ${next.title}`);
  },
  'add-students'() {
    const names = [...new Set($('newStudent').value.split('\n').map(n => n.trim()).filter(Boolean))];
    if (!names.length) { showToast('اكتب اسماً واحداً على الأقل'); return; }
    const existing = new Set(state.students.map(s => s.name));
    const fresh = names.filter(n => !existing.has(n));
    fresh.forEach(name => state.students.push({ id: Core.uid('st'), name, onlineCompleted: [] }));
    commit(`أُضيف ${fresh.length}${fresh.length < names.length ? `، وتُخطي ${names.length - fresh.length} لأن الاسم موجود` : ''}`);
  },
  'delete-student'(id) {
    const st = byId(state.students, id);
    if (!confirm(`حذف «${st.name}» مع جميع إجاباته ودرجاته؟`)) return;
    state.students = state.students.filter(s => s !== st);
    state.submissions = state.submissions.filter(s => s.studentId !== id);
    commit('تم حذف الطالب');
  },
  'approve-lecture'(id) { byId(state.lectures, id).approved = true; commit('نُشرت المحاضرة في بوابة الطلاب'); },
  'unapprove-lecture'(id) { byId(state.lectures, id).approved = false; commit('أُخفيت المحاضرة عن الطلاب، وإجاباتهم محفوظة'); },
  'delete-lecture'(id) {
    const lec = byId(state.lectures, id);
    if (!confirm(`حذف محاضرة «${lec.title}» مع أسئلتها وإجاباتها؟`)) return;
    state.lectures = state.lectures.filter(l => l !== lec);
    state.submissions = state.submissions.filter(s => s.lectureId !== id);
    commit('تم حذف المحاضرة');
  },
  'approve-grade'(id) { byId(state.submissions, id).adminApproved = true; commit('اعتُمدت الدرجة'); },
  'return-grade'(id) {
    Object.assign(byId(state.submissions, id), { score: null, sheikhGraded: false, adminApproved: false });
    commit('أُعيدت الإجابة إلى الشيخ');
  },

  'add-question'() { draft.questions.push(newQuestion()); saveDraft(); render(); },
  'remove-question'(id) { draft.questions.splice(Number(id), 1); saveDraft(); render(); },
  'submit-lecture'() {
    const { lecture, error } = Core.buildLecture(draft);
    if (error) { showToast(error); return; }
    state.lectures.push(lecture);
    draft = newDraft();
    saveDraft();
    commit('أُرسلت المحاضرة إلى الإدارة للاعتماد');
  },
  'save-grade'(id) {
    const score = Core.parseGrade($(`grade_${id}`).value);
    if (score === null) { showToast('أدخل درجة بين 0 و 100'); return; }
    Object.assign(byId(state.submissions, id), { score, sheikhGraded: true, adminApproved: false });
    commit('حُفظت الدرجة وأُرسلت للاعتماد');
  },

  'answer-mcq'(id) {
    submitAnswer(id, q => {
      const picked = [...document.getElementsByName(`ans_${ui.studentId}_${q.id}`)].find(r => r.checked);
      if (!picked) return { error: 'اختر إجابة أولاً' };
      const answerIndex = Number(picked.value);
      const right = answerIndex === q.correctIndex;
      return {
        data: { answerIndex, score: right ? 100 : 0, sheikhGraded: true, adminApproved: true },
        message: right ? 'إجابة صحيحة' : 'سُجلت إجابتك، وهي غير صحيحة'
      };
    });
  },
  'answer-essay'(id) {
    submitAnswer(id, q => {
      const answerText = $(`txt_${ui.studentId}_${q.id}`).value.trim();
      if (!answerText) return { error: 'اكتب إجابتك أولاً' };
      return { data: { answerText, score: null, sheikhGraded: false, adminApproved: false }, message: 'أُرسلت إجابتك للتقييم' };
    });
  },
  'toggle-lesson'(id) {
    const st = findStudent(ui.studentId);
    st.onlineCompleted = st.onlineCompleted.includes(id) ? st.onlineCompleted.filter(x => x !== id) : [...st.onlineCompleted, id];
    commit();
  },

  'export-csv'() { download(`da-wa-dawa-grades-${today()}.csv`, Core.gradesCsv(state), 'text/csv;charset=utf-8'); },
  'export-json'() { download(`da-wa-dawa-backup-${today()}.json`, JSON.stringify(state, null, 2), 'application/json'); },
  'import-json'() { $('importFile').click(); },
  'start-empty'() {
    if (!confirm('سيُحذف جميع الطلاب والمحاضرات والإجابات من هذا المتصفح، وتبقى الأقسام والدروس الأونلاين. هل تريد المتابعة؟')) return;
    replaceState({ sections: state.sections, lectures: [], students: [], submissions: [] }, 'البرنامج فارغ الآن. ابدأ بإضافة الطلاب');
  },
  'reset-demo'() {
    if (!confirm('سيُحذف كل ما أدخلته وتعود البيانات التجريبية. هل تريد المتابعة؟')) return;
    replaceState(structuredClone(defaultState), 'عادت البيانات التجريبية');
  }
};

const changes = {
  'switch-student'(el) { ui.studentId = el.value; render(); },
  'rename-student'(el) {
    const st = byId(state.students, el.dataset.id);
    const name = el.value.trim();
    if (name) st.name = name;
    commit(name ? 'حُفظ الاسم' : 'الاسم لا يمكن أن يكون فارغاً');
  },
  weight(el) {
    const sec = byId(state.sections, el.dataset.id);
    const value = Core.clampPct(el.value);
    sec[el.dataset.field] = value;
    if (el.dataset.field === 'inPersonWeight') sec.onlineWeight = 100 - value;
    if (el.dataset.field === 'onlineWeight') sec.inPersonWeight = 100 - value;
    commit('حُدّثت الأوزان والنسب');
  },
  'question-type'(el) { draft.questions[el.dataset.index].type = el.value; saveDraft(); render(); },
  'question-correct'(el) { draft.questions[el.dataset.index].correctIndex = Number(el.dataset.option); saveDraft(); }
};

const inputs = {
  draft(el) { draft[el.dataset.field] = el.value; },
  question(el) { draft.questions[el.dataset.index][el.dataset.field] = el.value; },
  'question-option'(el) { draft.questions[el.dataset.index].options[el.dataset.option] = el.value; }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (el) actions[el.dataset.action](el.dataset.id);
});
document.addEventListener('change', e => {
  const name = e.target.dataset.change;
  if (name) changes[name](e.target);
});
document.addEventListener('input', e => {
  const name = e.target.dataset.input;
  if (name) { inputs[name](e.target); saveDraft(); }
});

$('importFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const next = Core.normalizeState(parse(await file.text()));
  if (!next) { showToast('هذا الملف ليس نسخة احتياطية صالحة من المنصة'); return; }
  if (!confirm(`في الملف ${next.students.length} طالباً و${next.lectures.length} محاضرة. ستحل محل البيانات الحالية. هل تريد المتابعة؟`)) return;
  replaceState(next, 'استُعيدت النسخة الاحتياطية');
});

// مزامنة التبويبات المفتوحة في المتصفح نفسه، بلا مقاطعة من يكتب
addEventListener('storage', e => {
  if (e.key !== STORAGE_KEY || !e.newValue) return;
  const next = Core.normalizeState(parse(e.newValue));
  if (!next) return;
  state = next;
  if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) render();
});

// ==================== التشغيل ====================
function applyTheme(theme) {
  const light = theme === 'light';
  document.body.classList.toggle('theme-light', light);
  $('themeToggleBtn').textContent = light ? 'الوضع الداكن 🌙' : 'الوضع الفاتح ☀️';
}
function readHash() {
  const id = location.hash.slice(1);
  if (['student', 'sheikh', 'admin'].includes(id)) ui.portal = id;
  render();
}
addEventListener('hashchange', readHash);
applyTheme(storage.get(THEME_KEY) || 'dark');
readHash();
if (startupMessage) showToast(startupMessage);
