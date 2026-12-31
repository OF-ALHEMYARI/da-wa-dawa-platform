// منطق المنصة الخالص (بلا واجهة ولا شبكة): القوالب الآمنة، الحساب، النشر، والتصدير.

// ---------- عرض آمن: كل قيمة تُدرج في القالب تُهرَّب تلقائياً ----------
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function part(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof SafeHtml) return v.value;
  if (Array.isArray(v)) return v.map(part).join('');
  return String(v).replace(/[&<>"']/g, c => ESC[c]);
}
export function html(strings, ...values) {
  return new SafeHtml(strings.reduce((out, s, i) => out + part(values[i - 1]) + s));
}

// ---------- أدوات ----------
export const uid = prefix => `${prefix}-${Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(36).padStart(2, '0')).join('')}`;
export const clampPct = v => Math.max(0, Math.min(100, Number(v) || 0));
const round1 = n => Number(n.toFixed(1));
const trim = v => String(v ?? '').trim();

// لا نقبل إلا روابط https، فلا يمر رابط javascript: إلى الصفحة
export function safeUrl(value) {
  try {
    const url = new URL(trim(value));
    return url.protocol === 'https:' ? url.href : '';
  } catch { return ''; }
}

// رقم بين 0 و100، أو null إذا كان الحقل فارغاً أو غير صالح
export function parseGrade(value) {
  const text = trim(value);
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

// «3-26، 86-98» ← أرقام الصفحات بالترتيب، أو null إذا لم يُفهم النص
export function parsePages(value) {
  const text = trim(value).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s*(?:[-–—]|إلى)\s*/g, '-');
  const ranges = text.split(/[\s,،؛;]+/).filter(Boolean).map(part => /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part)).map(m => m && [Number(m[1]), Number(m[2] || m[1])]);
  if (!ranges.length || ranges.some(r => !r || r[0] < 1 || r[0] > r[1])) return null;
  return ranges.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i));
}

// للبحث: توحيد الهمزات والتاء المربوطة والألف المقصورة وحذف التشكيل
export const searchKey = value => trim(value).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');

export function normalizeEmail(value) {
  const email = trim(value).toLowerCase();
  return /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email) ? email : '';
}

// كم بقي على بداية البرنامج، بصيغة العدد الصحيحة. وبعد البداية لا شيء
export function startsIn(start, day) {
  const n = Math.round((Date.parse(start) - Date.parse(day)) / 864e5), rest = n % 100;
  if (!(n >= 0)) return '';
  if (n < 3) return ['يبدأ اليوم', 'يبدأ غداً', 'يبدأ بعد يومين'][n];
  return `يبدأ بعد ${n} ${rest >= 3 && rest <= 10 ? 'أيام' : rest > 10 ? 'يوماً' : 'يوم'}`;
}
export function formatDate(date, time) {
  if (!date) return '';
  const day = new Intl.DateTimeFormat('ar-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(`${date}T12:00:00`));
  return time ? `${day}، الساعة ${time}` : day;
}
export const formatSize = bytes => bytes >= 1e6 ? `${round1(bytes / 1e6)} م.ب` : `${Math.max(1, Math.round(bytes / 1e3))} ك.ب`;

// ---------- النشر: ما يصل إلى الطلاب من الخطة والمحاضرات ----------
// حالات القسم: open مفتوح، done منتهٍ (يُعرض وتُحتسب درجاته بلا إجابات جديدة)، soon قريباً (العنوان فقط)، hidden مخفي
export const hasContent = section => section.state === 'open' || section.state === 'done';

export function buildProgram(plan, lectures) {
  const sections = plan.sections.filter(s => s.state !== 'hidden')
    .map(s => ({ ...s, lessons: hasContent(s) ? s.lessons.filter(l => !l.hidden) : [] }));
  const states = new Map(sections.filter(hasContent).map(s => [s.id, s.state]));
  const published = {};
  for (const lec of lectures) {
    if (!lec.published || !states.has(lec.sectionId)) continue;
    const { by, published: _, ...rest } = lec;
    published[lec.id] = {
      ...rest,
      open: states.get(lec.sectionId) === 'open',
      questions: lec.questions.map(({ correctIndex, modelAnswer, ...q }) => q),
      mcqIds: lec.questions.filter(q => q.type === 'mcq').map(q => q.id),
      essayIds: lec.questions.filter(q => q.type === 'essay').map(q => q.id)
    };
  }
  const program = { sections, lectures: published };
  return { ...program, steps: stepRules(program) };
}
export const buildKey = lecture => Object.fromEntries(
  lecture.questions.filter(q => q.type === 'mcq').map(q => [q.id, q.correctIndex]));

export const sectionLectures = (program, sectionId) => Object.values(program.lectures)
  .filter(l => l.sectionId === sectionId)
  .sort((a, b) => byTime(a, b) || a.title.localeCompare(b.title, 'ar'));
// ترتيب الدروس كما تُفتح للطالب: بالموعد، وما لا موعد له يأتي آخراً
export const byTime = (a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.time || '').localeCompare(b.time || '');

// ---------- المشائخ ----------
// دليل المشائخ في الخطة (plan.sheikhs)، ومعه كل شيخ كُتب اسمه في محاضرة ولم يُضف إلى الدليل. المفتاح اسمه بعد توحيد كتابته
const SHEIKH_FIELDS = { degree: 'sheikhDegree', field: 'sheikhField', bio: 'sheikhBio' };
export function sheikhList(plan, lectures) {
  const found = new Map((plan.sheikhs || []).map(s => [searchKey(s.name), { ...s, key: searchKey(s.name), saved: true, lectures: [] }]));
  for (const lec of lectures) {
    const key = searchKey(lec.sheikhName);
    if (!key) continue;
    if (!found.has(key)) found.set(key, { key, name: trim(lec.sheikhName), degree: '', field: '', bio: '', lectures: [] });
    const sheikh = found.get(key);
    sheikh.lectures.push(lec);
    for (const [to, from] of Object.entries(SHEIKH_FIELDS)) sheikh[to] ||= lec[from] || '';
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}
// حقول الشيخ كما تُكتب داخل محاضرته
export const sheikhInLecture = ({ name, degree, field, bio }) => ({ sheikhName: name, sheikhDegree: degree, sheikhField: field, sheikhBio: bio });

// ---------- مسار الطالب ----------
export const TRACKS = { both: 'حضوري وأونلاين', inPerson: 'حضوري', online: 'أونلاين' };
// من سجل قبل إضافة الاختيار يُعد في المسارين
export const trackOf = student => (student.track in TRACKS ? student.track : 'both');
export const follows = (student, kind) => trackOf(student) === 'both' || trackOf(student) === kind;

// الخطوات بترتيبها: قسماً بعد قسم، ثم بالموعد. prev: الخطوة التي يجب إكمالها قبلها.
// دروس القسم المنتهي لا تُغلق ولا توقف ما بعدها، لأن الإجابة عنها لم تعد ممكنة
function orderedSteps(program, track) {
  let last = null;
  return program.sections.flatMap(sec => [
    ...(track === 'inPerson' ? [] : sec.lessons.map(item => ({ kind: 'online', item }))),
    ...(track === 'online' ? [] : sectionLectures(program, sec.id).map(item => ({ kind: 'inPerson', item })))
  ].sort((a, b) => byTime(a.item, b.item)).map(({ kind, item }) => {
    const open = sec.state === 'open', prev = open ? last : null;
    const step = { kind, id: item.id, title: item.title, date: item.date, time: item.time, target: `${kind === 'online' ? 'lesson' : 'lec'}_${item.id}`,
      // المحاضرة ذات الأسئلة تكتمل بإرسال إجاباتها، وما سواها بزر الإكمال
      press: kind === 'online' || !item.questions.length, ready: kind === 'inPerson' || Boolean(safeUrl(item.url) || item.file),
      at: item.date ? Date.parse(`${item.date}T${item.time || '00:00'}:00+03:00`) : 0, section: sec.title, sectionId: sec.id, open, prev };
    if (open) last = step;
    return step;
  }));
}
// نسخة مختصرة من الترتيب تقرؤها القواعد في firestore.rules، فيُمنع التجاوز في الخادم أيضاً.
// لكل خطوة: موعدها، وهل تكتمل بالزر، وهل يلزم فتحها أولاً، ثم معرّف ما يسبقها في كل مسار
function stepRules(program) {
  const steps = {};
  for (const track of Object.keys(TRACKS)) for (const s of orderedSteps(program, track)) {
    if (s.open) (steps[s.id] ??= { at: s.at, press: s.press, start: s.kind === 'online', prev: {} }).prev[track] = s.prev?.id || '';
  }
  return steps;
}
export const isDone = (student, id) => Boolean(student.answers[id] || student.lessons[id]);
// خطوات الطالب. n رقم الدرس أو المحاضرة في مسارها، و locked: لم يكمل ما قبلها
export function trackSteps(program, student) {
  const count = { online: 0, inPerson: 0 };
  return orderedSteps(program, trackOf(student)).map(s => {
    const done = isDone(student, s.id);
    return { ...s, n: ++count[s.kind], done, locked: !done && Boolean(s.prev) && !isDone(student, s.prev.id) };
  });
}
// الخطوة التي يقف عندها الطالب: أول مفتوحة لم يكملها
export const currentStep = steps => steps.find(s => s.open && !s.done && !s.locked);
// دروس مفتوحة حان موعدها أو بلا موعد، ولا رابط لها ولا صفحات: لا يستطيع أحد إكمالها فيتوقف الطلاب عندها
export const blockingLessons = (program, now) => orderedSteps(program, 'online').filter(s => s.open && !s.ready && s.at <= now);
export const lockedText = step => `${step.kind === 'online' ? 'الدرس مغلق' : 'المحاضرة مغلقة'} حتى تكمل «${step.prev.title}»`;

// أقل مدة بين فتح الدرس الأونلاين وإكماله، ويغيّرها المشرف من «الإعدادات»
export const LESSON_MINUTES = 15;
export const lessonMinutes = program => program.lessonMinutes ?? LESSON_MINUTES;
const minutesText = n => (n === 1 ? 'دقيقة واحدة' : n === 2 ? 'دقيقتين' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'دقائق' : 'دقيقة'}`);
// لماذا لا يستطيع إكمال هذه الخطوة الآن؟ نص فارغ إن كان يستطيع
export function finishBlock(program, student, step, now) {
  if (step.locked) return lockedText(step);
  if (step.at > now) return `${step.kind === 'online' ? 'يبدأ الدرس' : 'تبدأ المحاضرة'} ${formatDate(step.date, step.time)}`;
  if (step.kind !== 'online') return '';
  if (!step.ready) return 'لم يُضف رابط الدرس ولا صفحاته بعد';
  const opened = student.opened?.[step.id]?.toMillis(), wait = lessonMinutes(program);
  if (!opened) return `افتح الدرس أولاً${wait ? `، ثم أكمله بعد ${minutesText(wait)} على الأقل` : ''}`;
  // ثوانٍ زائدة لفرق الساعة بين الجهاز والخادم
  const left = Math.ceil((Math.max(opened, step.at) + wait * 6e4 + (wait ? 5e3 : 0) - now) / 6e4);
  return left > 0 ? `يُفتح الإكمال بعد ${minutesText(left)}` : '';
}
// أين وصل المسار اليوم: آخر موعد حلّ، وإن لم يبدأ بعد فأول موعد قادم
export function trackPosition(steps, kind, today) {
  const dated = steps.filter(s => s.kind === kind && s.date).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const now = dated.findLast(s => s.date <= today);
  return now ? { step: now, started: true } : dated[0] ? { step: dated[0], started: false } : null;
}

// ---------- دخول الطلاب ووقتهم ----------
// اليوم رقم بتوقيت +3 (تركيا واليمن والسعودية)، كما في القواعد
export const dayNumber = ms => Math.floor((ms + 108e5) / 864e5);
export const dayStart = day => day * 864e5 - 108e5;
export const dayDate = day => new Date(day * 864e5).toISOString().slice(0, 10);
const dateDay = date => Date.parse(`${date}T00:00:00Z`) / 864e5;
// activity: { last, days: { رقم اليوم: { n مرات الدخول، m الدقائق، first أول دخول } } }. المدة من تاريخ إلى تاريخ، وكلاهما اختياري
export function activitySummary(activity, from = '', to = '') {
  const days = Object.entries(activity?.days || {}).filter(([d]) => (!from || d >= dateDay(from)) && (!to || d <= dateDay(to)));
  const sum = key => days.reduce((a, [, v]) => a + v[key], 0);
  return { days: days.length, visits: sum('n'), minutes: sum('m') };
}
export const formatMinutes = m => (m >= 60 ? `${Math.floor(m / 60)} س ${m % 60} د` : `${m} د`);
export const formatTime = ms => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Etc/GMT-3' }).format(ms);
export function formatLast(ms, now) {
  const day = dayNumber(ms), today = dayNumber(now);
  return `${day === today ? 'اليوم' : day === today - 1 ? 'أمس' : formatDate(dayDate(day))} ${formatTime(ms)}`;
}

// ---------- محرك النسب ----------
// درجة الاختيارات من مفتاح الإجابة، ودرجة النصي من grades بعد اعتماد الإدارة
export function questionScore(student, keys, lecture, q) {
  if (q.type === 'essay') return student.grades[q.id] ?? null;
  const answer = student.answers[lecture.id]?.[q.id];
  const correct = keys[lecture.id]?.[q.id];
  return answer === undefined || correct === undefined ? null : answer === correct ? 100 : 0;
}

export function studentMetrics(program, keys, student) {
  const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
  let total = 0, weights = 0;
  const breakdown = program.sections.map(sec => {
    const lectures = sectionLectures(program, sec.id).filter(l => l.questions.length);
    const inPerson = mean(lectures.map(l => mean(l.questions.map(q => questionScore(student, keys, l, q) ?? 0))));
    const online = mean(sec.lessons.map(l => (student.lessons[l.id] ? 100 : 0)));
    // من التحق بمسار واحد تُحسب نسبته منه وحده
    const sectionTotal = !follows(student, 'online') ? inPerson : !follows(student, 'inPerson') ? online
      : (inPerson * sec.inPersonWeight + online * sec.onlineWeight) / 100;
    total += sectionTotal * sec.programWeight;
    weights += sec.programWeight;
    return { sectionId: sec.id, inPersonPct: round1(inPerson), onlinePct: round1(online), sectionTotalPct: round1(sectionTotal) };
  });
  return { overallPct: weights ? round1(total / weights) : 0, breakdown };
}

// المتساوون في النسبة يأخذون المركز نفسه
export function rankStudents(program, keys, students) {
  const list = students.filter(s => s.active)
    .map(st => ({ ...st, ...studentMetrics(program, keys, st) }))
    .sort((a, b) => b.overallPct - a.overallPct || a.name.localeCompare(b.name, 'ar'));
  list.forEach((st, i) => { st.rank = i && list[i - 1].overallPct === st.overallPct ? list[i - 1].rank : i + 1; });
  return list;
}

// ---------- المسابقات ----------
// المركز بالأولوية الأولى، ومن تساووا فيها فبالثانية، وهكذا
export const CRITERIA = {
  score: { label: 'الدرجات والإنجاز', show: v => `${v}%` },
  days: { label: 'أيام الدخول', show: v => `${v}` },
  minutes: { label: 'الوقت في المنصة', show: v => formatMinutes(v) },
  early: { label: 'الأسبق في إرسال الإجابات', show: v => (v ? `${formatDate(dayDate(dayNumber(-v)))} ${formatTime(-v)}` : 'لم يرسل') }
};
export const newContest = () => ({ id: '', title: '', note: '', track: '', sectionId: '', from: '', to: '', count: 3, order: Object.keys(CRITERIA), visible: true, winners: null });

export function rankContest(program, keys, students, activity, contest) {
  const lectures = Object.values(program.lectures).filter(l => l.questions.length && (!contest.sectionId || l.sectionId === contest.sectionId));
  const list = students.filter(s => s.active && (!contest.track || follows(s, contest.track))).map(s => {
    const { overallPct, breakdown } = studentMetrics(program, keys, contest.track ? { ...s, track: contest.track } : s);
    const { days, minutes } = activitySummary(activity.get(s.id), contest.from, contest.to);
    const sent = lectures.map(l => s.times?.[l.id]?.toMillis()).filter(Boolean);
    return { id: s.id, name: s.name, values: {
      score: contest.sectionId ? breakdown.find(b => b.sectionId === contest.sectionId)?.sectionTotalPct || 0 : overallPct,
      days, minutes, early: sent.length ? -Math.max(...sent) : 0 } };
  }).filter(s => s.values[contest.order[0]]); // من لا رصيد له في الأولوية الأولى لا ينافس
  // الأسبق أفضل: القيمة سالبة، و0 لمن لم يرسل فيأتي أخيراً
  const value = (s, key) => (key === 'early' ? s.values.early || -Infinity : s.values[key]);
  const compare = (a, b) => { for (const key of contest.order) { const x = value(a, key), y = value(b, key); if (x !== y) return y > x ? 1 : -1; } return 0; };
  list.sort((a, b) => compare(a, b) || a.name.localeCompare(b.name, 'ar'));
  list.forEach((s, i) => { s.rank = i && compare(list[i - 1], s) === 0 ? list[i - 1].rank : i + 1; });
  return list;
}

// ---------- المحاضرة: من النموذج إلى بيانات صالحة ----------
export const newQuestion = () => ({ id: '', type: 'mcq', text: '', options: ['', '', '', ''], correctIndex: 0, modelAnswer: '' });
export const newLecture = sectionId => ({
  id: '', sectionId, title: '', date: '', time: '', sheikhName: '', sheikhDegree: '', sheikhField: '', sheikhBio: '',
  topicSummary: '', ibnQayyimIntent: '', file: null, questions: [newQuestion()]
});
export const lectureToForm = lec => ({
  ...structuredClone(lec),
  questions: lec.questions.map(q => ({ ...newQuestion(), ...q, options: [...(q.options || []), '', '', '', ''].slice(0, 4) }))
});

export function buildLecture(form) {
  if (!trim(form.sheikhName) || !trim(form.title)) return { error: 'اكتب اسم الشيخ وعنوان المحاضرة' };
  const questions = [];
  for (const [i, q] of form.questions.entries()) {
    const n = i + 1;
    if (!trim(q.text)) return { error: `اكتب نص السؤال ${n} أو احذفه` };
    const base = { id: q.id || uid('q'), type: q.type, text: trim(q.text) };
    if (q.type === 'essay') { questions.push({ ...base, modelAnswer: trim(q.modelAnswer) }); continue; }
    const correct = trim(q.options[q.correctIndex]);
    const options = q.options.map(trim).filter(Boolean);
    if (!correct) return { error: `اكتب نص الإجابة الصحيحة في السؤال ${n}` };
    if (options.length < 2) return { error: `السؤال ${n} يحتاج خيارين على الأقل` };
    if (new Set(options).size !== options.length) return { error: `يوجد خيار مكرر في السؤال ${n}` };
    questions.push({ ...base, options, correctIndex: options.indexOf(correct) });
  }
  const out = { id: form.id || uid('lec'), sectionId: form.sectionId, file: form.file || null, questions };
  for (const k of ['title', 'date', 'time', 'sheikhName', 'sheikhDegree', 'sheikhField', 'sheikhBio', 'topicSummary', 'ibnQayyimIntent']) out[k] = trim(form[k]);
  return { lecture: out };
}

// ---------- التذكير ----------
export function upcomingSessions(program, today) {
  const lessons = program.sections.flatMap(s => s.lessons.map(l => ({ ...l, kind: 'online' })));
  const lectures = Object.values(program.lectures).map(l => ({ ...l, kind: 'inPerson' }));
  return [...lessons, ...lectures].filter(x => x.date && x.date >= today)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}
export function reminderText(session, siteUrl, name) {
  if (!session) return '';
  return [
    'السلام عليكم ورحمة الله وبركاته',
    `تذكير ببرنامج «${name}»: ${session.kind === 'online' ? 'الدرس الأونلاين' : 'المحاضرة الحضورية'}`,
    `📖 ${session.title}`,
    session.sheikhName && `🎙️ ${session.sheikhName}`,
    `🗓️ ${formatDate(session.date, session.time)}`,
    safeUrl(session.url) && `🔗 ${safeUrl(session.url)}`,
    `المنصة: ${siteUrl}`
  ].filter(Boolean).join('\n');
}
export const whatsappLink = text => `https://wa.me/?text=${encodeURIComponent(text)}`;

// رسائل Gmail جاهزة، والمستلمون في BCC كي لا يرى أحدهم إيميل غيره. تُقسم حتى لا يطول الرابط فوق ما يقبله Gmail
export function gmailLinks(emails, subject, body, maxLength = 7000) {
  const link = list => `https://mail.google.com/mail/?view=cm&fs=1&bcc=${list.map(encodeURIComponent).join(',')}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const batches = [];
  for (const email of emails) {
    const current = batches.at(-1);
    if (current && current.length < 450 && link([...current, email]).length <= maxLength) current.push(email);
    else batches.push([email]);
  }
  return batches.map(list => ({ count: list.length, url: link(list) }));
}

// ---------- تصدير CSV (يفتح في Excel) ----------
export function toCsv(rows) {
  const cell = v => {
    let s = String(v ?? '');
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // منع تنفيذ الصيغ داخل Excel
    return `"${s.replace(/"/g, '""')}"`;
  };
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
export function gradesCsv(program, keys, students, emails = {}, activity = new Map()) {
  return toCsv([
    ['المركز', 'الطالب', 'الإيميل', 'المسار', ...program.sections.map(s => `${s.title} (%)`), 'النسبة العامة (%)', 'وصل إلى', 'أيام الدخول', 'مرات الدخول', 'الدقائق', 'آخر دخول'],
    ...rankStudents(program, keys, students).map(st => {
      const seen = activity.get(st.id), { days, visits, minutes } = activitySummary(seen);
      return [st.rank, st.name, emails[st.id] || '', TRACKS[trackOf(st)], ...st.breakdown.map(b => b.sectionTotalPct), st.overallPct,
        currentStep(trackSteps(program, st))?.title || 'أكمل المتاح', days, visits, minutes, seen ? `${dayDate(dayNumber(seen.last))} ${formatTime(seen.last)}` : ''];
    })
  ]);
}
