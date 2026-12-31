// التشغيل: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Core from '../assets/core.js';
import { BOOK, defaultPlan } from '../assets/defaults.js';

const lecture = (over = {}) => ({
  id: 'L', sectionId: '1', title: 'محاضرة', date: '2027-01-11', time: '', sheikhName: 'ش', published: true, by: 'sheikh@x.com', rev: 1,
  questions: [
    { id: 'q1', type: 'mcq', text: 'س', options: ['أ', 'ب'], correctIndex: 1 },
    { id: 'q2', type: 'essay', text: 'س', modelAnswer: 'SECRET_MODEL' }
  ], ...over
});
const student = (over = {}) => ({ id: 's', name: 'زيد', active: true, answers: {}, essays: {}, lessons: {}, grades: {}, ...over });
const plan = () => structuredClone(defaultPlan);
const keys = { L: { q1: 1 } };

test('القوالب تهرّب مدخلات المستخدم', () => {
  const out = String(Core.html`<p title="${'"x'}">${'<img src=x onerror=1>'}</p>${[Core.html`<b>${'&'}</b>`]}`);
  assert.equal(out, '<p title="&quot;x">&lt;img src=x onerror=1&gt;</p><b>&amp;</b>');
});

test('الروابط: https فقط', () => {
  assert.equal(Core.safeUrl('javascript:alert(1)'), '');
  assert.equal(Core.safeUrl('http://a.com'), '');
  assert.equal(Core.safeUrl(' https://a.com/x '), 'https://a.com/x');
});

test('المنشور للطلاب لا يحوي الإجابات ولا إيميل الشيخ ولا الأقسام المخفية', () => {
  const p = plan();
  p.sections[1].state = 'hidden';
  const program = Core.buildProgram(p, [lecture(), lecture({ id: 'draft', published: false }), lecture({ id: 'soon', sectionId: '3' })]);
  const text = JSON.stringify(program);
  assert.doesNotMatch(text, /correctIndex|modelAnswer|sheikh@x\.com|SECRET_MODEL/);
  assert.deepEqual(Object.keys(program.lectures), ['L']);
  assert.deepEqual(program.lectures.L.mcqIds, ['q1']);
  assert.equal(program.sections.length, 4);
  assert.ok(!text.includes(p.sections[1].title));
  assert.deepEqual(program.sections.find(s => s.id === '3').lessons, []); // «قريباً» عنوان فقط
});

test('حساب النسبة: 70% حضوري و30% أونلاين', () => {
  const program = Core.buildProgram(plan(), [lecture()]);
  const st = student({ answers: { L: { q1: 1 } }, grades: { q2: 50 }, lessons: { 'on-1-1': true, 'on-1-2': true } });
  const m = Core.studentMetrics(program, keys, st);
  // حضوري (100+50)/2=75، أونلاين 2/4=50، القسم 75×70%+50×30%=67.5، العام 67.5×20%=13.5
  assert.deepEqual(m.breakdown[0], { sectionId: '1', inPersonPct: 75, onlinePct: 50, sectionTotalPct: 67.5 });
  assert.equal(m.overallPct, 13.5);
});

test('إجابة خاطئة أو نص غير معتمد لا يمنحان درجة', () => {
  const program = Core.buildProgram(plan(), [lecture()]);
  const m = Core.studentMetrics(program, keys, student({ answers: { L: { q1: 0 } }, essays: { q2: 'e' } }));
  assert.equal(m.breakdown[0].inPersonPct, 0);
});

test('الصدارة: المتساوون بالمركز نفسه، والموقوف لا يظهر', () => {
  const program = Core.buildProgram(plan(), []);
  const list = [student({ id: 'a' }), student({ id: 'b' }), student({ id: 'c', active: false }), student({ id: 'd', lessons: { 'on-1-1': true } })];
  assert.deepEqual(Core.rankStudents(program, {}, list).map(s => [s.id, s.rank]), [['d', 1], ['a', 2], ['b', 2]]);
});

test('الدرجة الفارغة ليست صفراً', () => {
  for (const v of ['', '  ', '101', '-1', 'abc', null]) assert.equal(Core.parseGrade(v), null);
  assert.equal(Core.parseGrade('0'), 0);
});

test('نموذج المحاضرة: حذف الخيارات الفارغة مع بقاء الإجابة الصحيحة', () => {
  const q = { ...Core.newQuestion(), text: 'س', options: ['', 'أ', '', 'ب'], correctIndex: 3 };
  const form = over => ({ ...Core.newLecture('1'), sheikhName: 'ش', title: 'ع', questions: [{ ...q, ...over }] });
  const built = Core.buildLecture(form()).lecture.questions[0];
  assert.deepEqual([built.options, built.correctIndex], [['أ', 'ب'], 1]);
  for (const bad of [{ correctIndex: 0 }, { options: ['', '', '', 'ب'] }, { options: ['ب', 'أ', '', 'ب'] }, { text: ' ' }]) assert.ok(Core.buildLecture(form(bad)).error);
  const again = Core.buildLecture(Core.lectureToForm(lecture())).lecture; // التعديل يبقي معرّفات الأسئلة
  assert.deepEqual(again.questions.map(x => x.id), ['q1', 'q2']);
});

test('التذكير: أقرب موعد، وتقسيم المستلمين دون فقد أحد', () => {
  const program = Core.buildProgram(plan(), [lecture()]);
  const [next] = Core.upcomingSessions(program, '2027-01-12');
  assert.equal(next.id, 'on-1-1');
  assert.match(Core.reminderText(next, 'https://x/', 'اسم'), /«اسم»[^]*14 يناير/);
  const emails = Array.from({ length: 700 }, (_, i) => `student.number.${i}@gmail.com`);
  const links = Core.gmailLinks(emails, 'تذكير', Core.reminderText(next, 'https://x/', 'اسم'));
  assert.equal(links.reduce((a, l) => a + l.count, 0), 700);
  assert.ok(links.every(l => l.url.length <= 7000));
});

test('ملف CSV يعطّل الصيغ', () => {
  assert.match(Core.toCsv([['=1+1', 'a"b', -5]]), /"'=1\+1","a""b","-5"/);
});

test('البحث يتجاهل الهمزات والتشكيل', () => {
  assert.equal(Core.searchKey(' أَحمد  الآنسة '), Core.searchKey('احمد الانسه'));
  assert(Core.searchKey('مصطفى').includes(Core.searchKey('مصطفي')));
});

test('مسار واحد: تُحسب النسبة منه وحده، وخطوات المسار وموضعه بالتاريخ', () => {
  const sec = (id, lessons) => ({ id, title: `قسم ${id}`, state: 'open', programWeight: 50, inPersonWeight: 70, onlineWeight: 30, lessons });
  const program = { sections: [sec('1', [{ id: 'a', title: 'أ', date: '2027-01-14' }, { id: 'b', title: 'ب', date: '2027-01-19' }]), sec('2', [{ id: 'c', title: 'ج', date: '' }])],
    lectures: { L: { id: 'L', sectionId: '1', title: 'م', date: '2027-01-16', questions: [{ id: 'q', type: 'mcq' }] } } };
  const student = { lessons: { a: true, b: true }, answers: {}, grades: {}, essays: {} };
  const pct = track => Core.studentMetrics(program, { L: { q: 0 } }, { ...student, track }).overallPct;
  assert.equal(pct('online'), 50); assert.equal(pct('inPerson'), 0); assert.equal(pct('both'), 15); assert.equal(pct(undefined), 15);
  const steps = Core.trackSteps(program, student);
  assert.deepEqual(steps.map(s => [s.id, s.kind, s.n, s.done]), [['a', 'online', 1, true], ['L', 'inPerson', 1, false], ['b', 'online', 2, true], ['c', 'online', 3, false]]);
  assert.deepEqual(Core.trackSteps(program, { ...student, track: 'inPerson' }).map(s => s.id), ['L']);
  assert.equal(Core.trackPosition(steps, 'online', '2027-01-20').step.id, 'b');
  assert.deepEqual([Core.trackPosition(steps, 'online', '2027-01-01')].map(p => [p.step.id, p.started]), [['a', false]]);
  assert.equal(Core.trackPosition([], 'online', '2027-01-01'), null);
});

test('الدخول والوقت: مجموع المدة المطلوبة، واليوم بتوقيت +3', () => {
  assert.equal(Core.dayDate(Core.dayNumber(Date.parse('2027-01-10T21:30:00Z'))), '2027-01-11');
  assert.equal(Core.dayNumber(Core.dayStart(20000)), 20000); assert.equal(Core.dayNumber(Core.dayStart(20000) - 1), 19999);
  const d = Core.dayNumber(Date.parse('2027-01-11T10:00:00Z'));
  const activity = { days: { [d]: { n: 2, m: 40 }, [d + 1]: { n: 1, m: 25 }, [d + 9]: { n: 1, m: 5 } } };
  assert.deepEqual(Core.activitySummary(activity), { days: 3, visits: 4, minutes: 70 });
  assert.deepEqual(Core.activitySummary(activity, '2027-01-12', '2027-01-19'), { days: 1, visits: 1, minutes: 25 });
  assert.deepEqual(Core.activitySummary(undefined), { days: 0, visits: 0, minutes: 0 });
  assert.equal(Core.formatMinutes(70), '1 س 10 د'); assert.equal(Core.formatLast(Date.parse('2027-01-11T15:41:00Z'), Date.parse('2027-01-11T16:00:00Z')), 'اليوم 18:41');
});

test('المسابقات: الأولوية الأولى تحكم، والتالية تفصل بين المتساوين', () => {
  const program = { sections: [{ id: '1', title: 'أ', state: 'open', programWeight: 100, inPersonWeight: 50, onlineWeight: 50, lessons: [{ id: 'a' }, { id: 'b' }] }],
    lectures: { L: { id: 'L', sectionId: '1', title: 'م', questions: [{ id: 'q', type: 'mcq' }] } } };
  const at = ms => ({ toMillis: () => ms });
  const s = (id, over) => ({ id, name: id, active: true, answers: { L: { q: 0 } }, lessons: { a: true, b: true }, grades: {}, essays: {}, times: { L: at(2000) }, ...over });
  const students = [s('late'), s('early', { times: { L: at(1000) } }), s('half', { lessons: { a: true } }), s('zero', { answers: {}, lessons: {}, times: {} }), s('off', { active: false }), s('online', { track: 'online', answers: {}, times: {} })];
  const day = Core.dayNumber(Date.parse('2027-01-12T10:00:00Z'));
  const activity = new Map([['half', { days: { [day]: { n: 1, m: 90 } } }], ['late', { days: { [day - 5]: { n: 3, m: 300 }, [day]: { n: 1, m: 10 } } }]]);
  const rank = over => Core.rankContest(program, { L: { q: 0 } }, students, activity, { ...Core.newContest(), ...over }).map(x => `${x.rank}:${x.id}`);
  assert.deepEqual(rank({ order: ['score', 'early', 'days', 'minutes'] }), ['1:early', '2:late', '3:online', '4:half']);
  assert.deepEqual(rank({ order: ['score', 'days', 'minutes', 'early'] }), ['1:late', '2:early', '3:online', '4:half']);
  assert.deepEqual(rank({ order: ['minutes', 'score', 'days', 'early'], from: '2027-01-10', to: '2027-01-13' }), ['1:half', '2:late']);
  assert.deepEqual(rank({ track: 'inPerson', order: ['early', 'score', 'days', 'minutes'] }), ['1:early', '2:late', '3:half']); // تساويا في وقت الإرسال والدرجة، ففصلت أيام الدخول
  assert.deepEqual(rank({ track: 'online', order: ['score', 'minutes', 'days', 'early'] }), ['1:late', '2:early', '3:online', '4:half']);
});

test('صفحات الكتاب: مدى أو أكثر، بأرقام عربية أو لاتينية', () => {
  assert.deepEqual(Core.parsePages('3-5، 8'), [3, 4, 5, 8]);
  assert.deepEqual(Core.parsePages(' ٣ – ٥ ,٨ إلى ٩'), [3, 4, 5, 8, 9]);
  for (const bad of ['', '5-3', '0-2', 'a', '3-', '1-2-3', '3.5']) assert.equal(Core.parsePages(bad), null, bad);
  for (const [id, text] of Object.entries(BOOK.pages)) assert.ok(Core.parsePages(text), id);
  assert.deepEqual(Object.keys(BOOK.pages), defaultPlan.sections.flatMap(s => s.lessons.map(l => l.id)));
});

test('دليل المشائخ: من الخطة ومن المحاضرات معاً، بلا تكرار', () => {
  const list = Core.sheikhList({ sheikhs: [{ name: 'الشيخ أحمد', degree: 'دكتوراه', field: '', bio: '' }, { name: 'بكر', degree: '', field: '', bio: '' }] }, [
    lecture({ id: 'a', sheikhName: 'الشيخ احمد ', sheikhDegree: 'ماجستير', sheikhField: 'التزكية' }), lecture({ id: 'b', sheikhName: 'عمرو', sheikhBio: 'نبذة' }), lecture({ id: 'c', sheikhName: '' })]);
  assert.deepEqual(list.map(s => [s.name, s.degree, s.field, s.bio, Boolean(s.saved), s.lectures.map(l => l.id).join()]),
    [['الشيخ أحمد', 'دكتوراه', 'التزكية', '', true, 'a'], ['بكر', '', '', '', true, ''], ['عمرو', '', '', 'نبذة', false, 'b']]);
  assert.deepEqual(Core.sheikhList({}, []), []);
  assert.equal(Core.sheikhInLecture(list[0]).sheikhDegree, 'دكتوراه');
});

test('كم بقي على البداية، بصيغة العدد الصحيحة', () => {
  const left = day => Core.startsIn('2027-01-11', day);
  assert.deepEqual(['2027-01-12', '2027-01-11', '2027-01-10', '2027-01-09', '2027-01-08', '2027-01-01', '2026-12-31', '2026-12-29', '2026-10-03', '2026-09-30'].map(left),
    ['', 'يبدأ اليوم', 'يبدأ غداً', 'يبدأ بعد يومين', 'يبدأ بعد 3 أيام', 'يبدأ بعد 10 أيام', 'يبدأ بعد 11 يوماً', 'يبدأ بعد 13 يوماً', 'يبدأ بعد 100 يوم', 'يبدأ بعد 103 أيام']);
  assert.equal(Core.startsIn('', '2027-01-01'), '');
});

// ---------- ترتيب الدروس ----------
const ordered = () => {
  const sec = (id, state, lessons) => ({ id, title: `قسم ${id}`, state, programWeight: 50, inPersonWeight: 70, onlineWeight: 30, lessons });
  const on = (id, date, url = 'https://x.com/') => ({ id, title: id, date, time: '', url, file: null });
  return Core.buildProgram({ sections: [sec('0', 'done', [on('old', '2026-12-01')]), sec('1', 'open', [on('b', '2027-01-19'), on('a', '2027-01-14'), on('z', '')]), sec('2', 'open', [on('c', '', '')]), sec('3', 'soon', [on('s', '')])] },
    [lecture({ date: '2027-01-16' }), lecture({ id: 'M', date: '2027-01-20', time: '20:00', questions: [] })]);
};
const states = (program, over) => Core.trackSteps(program, student(over)).map(s => `${s.id}${s.done ? '+' : s.locked ? '-' : ''}`).join(' ');

test('الدروس مغلقة حتى يكتمل ما قبلها: أونلاين وحضوري والمساران معاً', () => {
  const p = ordered();
  assert.equal(states(p, { track: 'online' }), 'old a b- z- c-'); // القسم المنتهي لا يوقف ما بعده
  assert.equal(states(p, { track: 'online', lessons: { a: true } }), 'old a+ b z- c-');
  assert.equal(states(p, { track: 'online', lessons: { a: false } }), 'old a b- z- c-');
  assert.equal(states(p, { track: 'online', lessons: { a: true, b: true, z: true } }), 'old a+ b+ z+ c'); // وبين قسم وآخر
  assert.equal(states(p, { track: 'inPerson' }), 'L M-');
  assert.equal(states(p, { track: 'inPerson', answers: { L: { q1: 0 } } }), 'L+ M');
  assert.equal(states(p, { track: 'both' }), 'old a L- b- M- z- c-');
  assert.equal(states(p, { track: 'both', lessons: { a: true } }), 'old a+ L b- M- z- c-');
  const steps = Core.trackSteps(p, student({ track: 'online' }));
  assert.equal(Core.currentStep(steps).id, 'a');
  assert.equal(Core.lockedText(steps[2]), 'الدرس مغلق حتى تكمل «a»');
  assert.deepEqual(p.steps.b, { at: Date.parse('2027-01-18T21:00:00Z'), press: true, start: true, prev: { both: 'L', online: 'a' } });
  assert.deepEqual([p.steps.L.press, p.steps.M.press, p.steps.M.start, 'old' in p.steps, 's' in p.steps], [false, true, false, false, false]);
  assert.deepEqual(Core.blockingLessons(p, 0).map(s => s.id), ['c']);
});

test('إكمال الدرس: بعد موعده وفتحه ومرور المدة', () => {
  const p = ordered(), start = Date.parse('2027-01-14T00:00:00+03:00'), min = 6e4;
  const why = (id, now, over = {}, program = p) => { const st = student({ track: 'both', ...over }); return Core.finishBlock(program, st, Core.trackSteps(program, st).find(s => s.id === id), now); };
  const opened = ms => ({ opened: { a: { toMillis: () => ms } } });
  assert.match(why('b', start), /مغلق حتى تكمل «محاضرة»/);
  assert.match(why('a', start - min), /يبدأ الدرس الخميس، 14 يناير/);
  assert.match(why('a', start), /افتح الدرس أولاً، ثم أكمله بعد 15 دقيقة/);
  assert.match(why('a', start + 5 * min, opened(start)), /بعد 11 دقيقة/);
  assert.match(why('a', start + 5 * min, opened(start - 60 * min)), /بعد 11 دقيقة/); // من فتحه قبل الموعد تُحسب مدته من الموعد
  assert.equal(why('a', start + 16 * min, opened(start)), '');
  assert.equal(why('a', start + 1, opened(start), { ...p, lessonMinutes: 0 }), '');
  assert.match(why('c', start * 2, { track: 'online', lessons: { z: true } }), /لم يُضف رابط الدرس/);
  assert.equal(why('M', start * 2, { track: 'inPerson', answers: { L: {} } }), '');
});
