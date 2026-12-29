# دليل التسليم التقني للمهندس (Engineering Handoff Guide)

هذا الملف موجه للمهندس المستلم لتوضيح البنية التقنية للنسخة التجريبية الحالية (`index.html`) وكيفية تطويرها إلى نظام إنتاجي (Production) عند الحاجة.

---

## 1. البنية الحالية
- **التقنية:** HTML وCSS وJavaScript بلا تبعيات خارجية ولا خطوة بناء. الخط مستضاف داخل المستودع.
- **التخزين:** `localStorage` تحت المفتاح `da_wa_dawa_platform_v5`. تمر كل بيانات محفوظة أو مستوردة على `Core.normalizeState`.
- **الأمان:** تُبنى الواجهة بالقالب `Core.html` الذي يهرّب كل قيمة تلقائياً، وتمنع سياسة CSP في `index.html` أي سكربت مضمّن أو خارجي. لا تستخدم `onclick`، بل `data-action`.
- **ما لا تحميه هذه النسخة:** الإجابات الصحيحة والبيانات كلها تصل إلى المتصفح، والبوابات بلا دخول. الحل في الخادم وقواعد الصلاحيات لا في الواجهة.

---

## 2. هيكل البيانات (Data Schema)
يمكن تحويل كائن `state` مباشرة إلى جداول في PostgreSQL / Supabase أو مجموعات في Firebase Firestore:

- `sections[]`: `{ id, title, open, programWeight, inPersonWeight, onlineWeight, onlineLessons: [{ id, title }] }`
- `lectures[]`: `{ id, sectionId, approved, title, sheikhName, sheikhDegree, sheikhField, sheikhBio, topicSummary, ibnQayyimIntent, questions: [...] }`
  - `questions[]` (MCQ): `{ id, type: 'mcq', text, options: [4 strings], correctIndex }`
  - `questions[]` (Essay): `{ id, type: 'essay', text, modelAnswer }`
- `students[]`: `{ id, name, onlineCompleted: [lessonId...] }`
- `submissions[]`: `{ id, studentId, lectureId, questionId, type, answerIndex?, answerText?, score, sheikhGraded, adminApproved }`

---

## 3. معادلات محرك النسب والأوزان (Scoring Engine)
1. **وزن السؤال داخل المحاضرة:** `questionWeight = 100 / lecture.questions.length`
2. **درجة المحاضرة الحضورية للطالب (من 100%):** مجموع `(sub.score / 100) * questionWeight` لكل أسئلة المحاضرة، ولا تُحتسب إلا الدرجات المعتمدة من الإدارة (`adminApproved`).
3. **نسبة الحضوري في القسم (`inPersonPct`):** متوسط درجات المحاضرات الحضورية المعتمدة في القسم.
4. **نسبة الأونلاين في القسم (`onlinePct`):** `(عدد الدروس المكتملة / إجمالي دروس القسم الأونلاين) * 100`.
5. **نسبة القسم الكلية (`sectionTotalPct`):**
   `inPersonPct * (inPersonWeight / 100) + onlinePct * (onlineWeight / 100)`
6. **النسبة الإجمالية في البرنامج (`overallPct`):**
   مجموع `sectionTotalPct * (programWeight / 100)` عبر جميع الأقسام، مقسوماً على مجموع الأوزان إذا لم يكن 100.

---

## 4. توصيات التطوير للإصدار الإنتاجي (Next Steps)
1. **المصادقة والصلاحيات (RBAC):** فصل تسجيل الدخول إلى 3 أدوار (`admin`, `sheikh`, `student`) عبر Supabase Auth أو Firebase Auth أو JWT.
2. **قاعدة البيانات:** ترحيل `defaultState` إلى الجداول المذكورة أعلاه، مع تطبيق Row-Level Security (RLS) لضمان عدم وصول واجهة الشيخ إلى `student_name` في استعلامات التقييم الأعمى (Blind Grading).
3. **الإشعارات اللحظية:** ربط اعتماد المحاضرات والإجابات بـ WebSockets / Realtime Subscriptions أو إشعارات تليجرام/واتساب.
