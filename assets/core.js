// منطق المنصة الخالص (بلا واجهة): الحساب، التحقق من البيانات، والتصدير.
// يعمل في المتصفح كمتغير عام Core، وفي Node للاختبارات.
'use strict';
const Core = (() => {
  // ---------- عرض آمن: كل قيمة تُدرج في القالب تُهرَّب تلقائياً ----------
  class SafeHtml {
    constructor(value) { this.value = value; }
    toString() { return this.value; }
  }
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escapeHtml = v => String(v).replace(/[&<>"']/g, c => ESC[c]);
  function part(v) {
    if (v === null || v === undefined || v === false) return '';
    if (v instanceof SafeHtml) return v.value;
    if (Array.isArray(v)) return v.map(part).join('');
    return escapeHtml(v);
  }
  function html(strings, ...values) {
    return new SafeHtml(strings.reduce((out, s, i) => out + part(values[i - 1]) + s));
  }

  // ---------- أدوات ----------
  let counter = 0;
  const uid = prefix =>
    `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const round1 = n => Number(n.toFixed(1));
  const clampPct = v => Math.max(0, Math.min(100, Number(v) || 0));

  // يعيد رقماً بين 0 و100 أو null إذا كان الحقل فارغاً أو غير صالح
  function parseGrade(value) {
    const text = String(value ?? '').trim();
    if (!text) return null;
    const n = Number(text);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
  }

  // ---------- محرك النسب ----------
  // لا تُحتسب الدرجة إلا بعد اعتماد الإدارة لها
  const isCounted = sub => Boolean(sub) && sub.adminApproved && typeof sub.score === 'number';

  function sectionRaw(state, student, section) {
    const lectures = state.lectures.filter(l => l.sectionId === section.id && l.approved && l.questions.length);
    const lectureScore = lec => lec.questions.reduce((sum, q) => {
      const sub = state.submissions.find(s => s.studentId === student.id && s.questionId === q.id);
      return sum + (isCounted(sub) ? sub.score : 0);
    }, 0) / lec.questions.length;
    const inPerson = lectures.length ? lectures.reduce((a, l) => a + lectureScore(l), 0) / lectures.length : 0;
    const lessons = section.onlineLessons;
    const online = lessons.length
      ? lessons.filter(l => student.onlineCompleted.includes(l.id)).length / lessons.length * 100 : 0;
    return { inPerson, online, total: (inPerson * section.inPersonWeight + online * section.onlineWeight) / 100 };
  }

  function studentMetrics(state, studentId) {
    const student = state.students.find(s => s.id === studentId);
    const weightSum = state.sections.reduce((a, s) => a + s.programWeight, 0);
    let total = 0;
    const breakdown = state.sections.map(sec => {
      const r = sectionRaw(state, student, sec);
      total += r.total * sec.programWeight;
      return {
        sectionId: sec.id, title: sec.title,
        inPersonPct: round1(r.inPerson), onlinePct: round1(r.online), sectionTotalPct: round1(r.total)
      };
    });
    // القسمة على مجموع الأوزان تمنع تجاوز 100% إذا لم يكن مجموعها 100
    return { overallPct: weightSum ? round1(total / weightSum) : 0, breakdown };
  }

  // المتساوون في النسبة يأخذون المركز نفسه
  function rankStudents(state) {
    const list = state.students
      .map(st => ({ ...st, ...studentMetrics(state, st.id) }))
      .sort((a, b) => b.overallPct - a.overallPct || a.name.localeCompare(b.name, 'ar'));
    list.forEach((st, i) => {
      st.rank = i && list[i - 1].overallPct === st.overallPct ? list[i - 1].rank : i + 1;
    });
    return list;
  }

  // ---------- التحقق من مسودة المحاضرة ----------
  function buildLecture(draft) {
    const t = v => String(v ?? '').trim();
    if (!t(draft.sheikhName) || !t(draft.title)) return { error: 'يرجى إدخال اسم الشيخ وعنوان المحاضرة' };
    const id = uid('lec');
    const questions = [];
    for (const [i, q] of draft.questions.entries()) {
      const n = i + 1;
      if (!t(q.text)) return { error: `يرجى كتابة نص السؤال ${n}` };
      const base = { id: `${id}-q-${n}`, type: q.type, text: t(q.text) };
      if (q.type === 'essay') { questions.push({ ...base, modelAnswer: t(q.modelAnswer) }); continue; }
      const correct = t(q.options[q.correctIndex]);
      const options = q.options.map(t).filter(Boolean);
      if (!correct) return { error: `اكتب نص الإجابة المعتمدة في السؤال ${n}` };
      if (options.length < 2) return { error: `السؤال ${n} يحتاج خيارين على الأقل` };
      if (new Set(options).size !== options.length) return { error: `يوجد خيار مكرر في السؤال ${n}` };
      questions.push({ ...base, options, correctIndex: options.indexOf(correct) });
    }
    return {
      lecture: {
        id, sectionId: Number(draft.sectionId), approved: false,
        title: t(draft.title), sheikhName: t(draft.sheikhName), sheikhDegree: t(draft.sheikhDegree),
        sheikhField: t(draft.sheikhField), sheikhBio: t(draft.sheikhBio),
        topicSummary: t(draft.topicSummary), ibnQayyimIntent: t(draft.ibnQayyimIntent), questions
      }
    };
  }

  // ---------- تنظيف البيانات المحفوظة أو المستوردة ----------
  // يعيد نسخة سليمة البنية، أو null إذا لم تكن البيانات من هذه المنصة
  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const { sections, lectures, students, submissions } = raw;
    if (![sections, lectures, students, submissions].every(Array.isArray) || !sections.length) return null;
    const str = v => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 20000) : '');
    const objects = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x === 'object');
    const uniqueBy = (list, key) => {
      const seen = new Set();
      return list.filter(x => { const k = key(x); if (!k || seen.has(k)) return false; seen.add(k); return true; });
    };
    const out = {};
    out.sections = uniqueBy(objects(sections).map(s => {
      const inPersonWeight = clampPct(s.inPersonWeight);
      return {
        id: Number(s.id), title: str(s.title), open: s.open === true,
        programWeight: clampPct(s.programWeight), inPersonWeight, onlineWeight: 100 - inPersonWeight,
        onlineLessons: uniqueBy(objects(s.onlineLessons).map(l => ({ id: str(l.id), title: str(l.title) })), l => l.id)
      };
    }), s => s.id);
    if (!out.sections.length) return null;
    const sectionIds = new Set(out.sections.map(s => s.id));
    out.lectures = uniqueBy(objects(lectures).map(l => ({
      id: str(l.id), sectionId: Number(l.sectionId), approved: l.approved === true,
      title: str(l.title), sheikhName: str(l.sheikhName), sheikhDegree: str(l.sheikhDegree),
      sheikhField: str(l.sheikhField), sheikhBio: str(l.sheikhBio),
      topicSummary: str(l.topicSummary), ibnQayyimIntent: str(l.ibnQayyimIntent),
      questions: uniqueBy(objects(l.questions).map(q => q.type === 'mcq'
        ? { id: str(q.id), type: 'mcq', text: str(q.text), options: (Array.isArray(q.options) ? q.options : []).map(str), correctIndex: Number(q.correctIndex) || 0 }
        : { id: str(q.id), type: 'essay', text: str(q.text), modelAnswer: str(q.modelAnswer) }), q => q.id)
    })), l => l.id).filter(l => sectionIds.has(l.sectionId));
    out.students = uniqueBy(objects(students).map(s => ({
      id: str(s.id), name: str(s.name),
      onlineCompleted: [...new Set((Array.isArray(s.onlineCompleted) ? s.onlineCompleted : []).map(str))]
    })), s => s.id);
    const studentIds = new Set(out.students.map(s => s.id));
    const questionsById = new Map(out.lectures.flatMap(l => l.questions.map(q => [q.id, { q, l }])));
    out.submissions = uniqueBy(objects(submissions)
      .filter(s => studentIds.has(str(s.studentId)) && questionsById.has(str(s.questionId)))
      .map(s => {
        const { q, l } = questionsById.get(str(s.questionId));
        const score = typeof s.score === 'number' ? clampPct(s.score) : null;
        const graded = score !== null && s.sheikhGraded === true;
        const sub = {
          id: str(s.id) || uid('sub'), studentId: str(s.studentId), lectureId: l.id, questionId: q.id, type: q.type,
          score: graded ? score : null, sheikhGraded: graded, adminApproved: graded && s.adminApproved === true
        };
        if (q.type === 'mcq') sub.answerIndex = Number(s.answerIndex) || 0;
        else sub.answerText = str(s.answerText);
        return sub;
      }), s => `${s.studentId}|${s.questionId}`);
    // معرّفات الإجابات القديمة قد تتكرر لأنها كانت مبنية على الوقت فقط
    const ids = new Set();
    out.submissions.forEach(s => { if (ids.has(s.id)) s.id = uid('sub'); ids.add(s.id); });
    return out;
  }

  // ---------- تصدير CSV (يفتح في Excel) ----------
  function toCsv(rows) {
    const cell = v => {
      let s = String(v ?? '');
      if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // منع تنفيذ الصيغ داخل Excel
      return `"${s.replace(/"/g, '""')}"`;
    };
    return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  }
  function gradesCsv(state) {
    const head = ['المركز', 'الطالب', ...state.sections.map(s => `${s.title} (%)`), 'النسبة العامة (%)'];
    return toCsv([head, ...rankStudents(state).map(st =>
      [st.rank, st.name, ...st.breakdown.map(b => b.sectionTotalPct), st.overallPct])]);
  }

  return { html, escapeHtml, uid, clampPct, parseGrade, studentMetrics, rankStudents, buildLecture, normalizeState, toCsv, gradesCsv };
})();

if (typeof module !== 'undefined') module.exports = Core;
