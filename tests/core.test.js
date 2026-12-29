// التشغيل: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../assets/core.js');
const { defaultState } = require('../assets/data.js');
const fresh = () => structuredClone(defaultState);

test('القوالب تهرّب مدخلات المستخدم', () => {
  const out = String(Core.html`<p title="${'"x'}">${'<img src=x onerror=1>'}</p>${[Core.html`<b>${'&'}</b>`]}`);
  assert.equal(out, '<p title="&quot;x">&lt;img src=x onerror=1&gt;</p><b>&amp;</b>');
});

test('حساب النسبة يطابق المعادلة الموثقة', () => {
  const m = Core.studentMetrics(fresh(), 'st-1');
  // القسم 1: 96×70% + 75×30% = 89.7، القسم 2: 50×30% = 15
  assert.deepEqual(m.breakdown.slice(0, 2).map(b => b.sectionTotalPct), [89.7, 15]);
  assert.equal(m.overallPct, 20.9);
});

test('الدرجة غير المعتمدة لا تُحتسب', () => {
  const s = fresh();
  s.submissions.find(x => x.id === 'sub-2').adminApproved = false;
  assert.equal(Core.studentMetrics(s, 'st-1').breakdown[0].inPersonPct, 50);
});

test('النسبة العامة لا تتجاوز 100% مهما كان مجموع الأوزان', () => {
  const s = fresh();
  s.lectures = [];
  s.sections.forEach(x => { x.programWeight = 100; x.inPersonWeight = 0; x.onlineWeight = 100; });
  s.students[0].onlineCompleted = s.sections.flatMap(x => x.onlineLessons.map(l => l.id));
  assert.equal(Core.studentMetrics(s, 'st-1').overallPct, 100);
});

test('المتساوون يأخذون المركز نفسه', () => {
  const s = fresh();
  s.submissions = [];
  s.students.forEach(x => { x.onlineCompleted = []; });
  assert.deepEqual(Core.rankStudents(s).map(x => x.rank), [1, 1, 1, 1]);
});

test('الدرجة الفارغة ليست صفراً', () => {
  assert.equal(Core.parseGrade(''), null);
  assert.equal(Core.parseGrade('  '), null);
  assert.equal(Core.parseGrade('0'), 0);
  assert.equal(Core.parseGrade('101'), null);
  assert.equal(Core.parseGrade('abc'), null);
});

test('المحاضرة: الخيارات الفارغة تُحذف ويبقى مؤشر الإجابة صحيحاً', () => {
  const q = { type: 'mcq', text: 'س', options: ['', 'أ', '', 'ب'], correctIndex: 3 };
  const base = { sheikhName: 'ش', title: 'ع', sectionId: '1' };
  const { lecture } = Core.buildLecture({ ...base, questions: [q] });
  assert.deepEqual(lecture.questions[0].options, ['أ', 'ب']);
  assert.equal(lecture.questions[0].correctIndex, 1);
  for (const bad of [{ correctIndex: 0 }, { options: ['', '', '', 'ب'] }, { options: ['ب', 'أ', '', 'ب'] }])
    assert.ok(Core.buildLecture({ ...base, questions: [{ ...q, ...bad }] }).error);
});

test('البيانات السليمة لا تتغير عند التحميل، والتالفة تُرفض', () => {
  assert.deepEqual(Core.studentMetrics(Core.normalizeState(fresh()), 'st-1'), Core.studentMetrics(fresh(), 'st-1'));
  for (const bad of [null, 5, {}, [], { sections: [], lectures: [], students: [], submissions: [] }])
    assert.equal(Core.normalizeState(bad), null);
  const s = fresh();
  s.submissions.push({ studentId: 'ghost', questionId: 'q-1-1' }, null, { ...s.submissions[0], id: 'dup' });
  assert.equal(Core.normalizeState(s).submissions.length, 5);
});

test('ملف CSV يعطّل الصيغ', () => {
  assert.match(Core.toCsv([['=1+1', 'a"b', -5]]), /"'=1\+1","a""b","-5"/);
});
