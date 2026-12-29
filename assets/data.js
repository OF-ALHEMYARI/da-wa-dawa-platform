// البيانات التجريبية التي تظهر عند أول تشغيل. الأسماء هنا أمثلة وليست أشخاصاً حقيقيين.
'use strict';
const defaultState = {
  sections: [
    {
      id: 1, title: 'القسم 1: التأسيس، الدعاء، وكسر الغفلة',
      open: true, programWeight: 20, inPersonWeight: 70, onlineWeight: 30,
      onlineLessons: [
        { id: 'on-1-1', title: 'الدعاء سلاح المؤمن: لماذا ندعو ولا يُستجاب لنا؟ (14 يناير)' },
        { id: 'on-1-2', title: 'الدعاء والقدر: كيف يردّ الدعاء البلاء؟ (19 يناير)' },
        { id: 'on-1-3', title: 'ميزان القلب: الرجاء الصادق وجناحا الخوف والرجاء (26 يناير)' },
        { id: 'on-1-4', title: 'مفاتيح التوبة الصادقة: ورشة كسر الغفلة عملياً (2 فبراير)' }
      ]
    },
    {
      id: 2, title: 'القسم 2: آثار الذنوب والعقوبات الصامتة',
      open: true, programWeight: 20, inPersonWeight: 70, onlineWeight: 30,
      onlineLessons: [
        { id: 'on-2-1', title: 'حرمان العلم والرزق: العلاقة الخفية بين المعصية وضيق الحياة' },
        { id: 'on-2-2', title: 'ذنوب الخلوات: السوس الذي يأكل الحسنات بصمت' }
      ]
    },
    {
      id: 3, title: 'القسم 3: مداخل القلب وحراسته',
      open: false, programWeight: 20, inPersonWeight: 70, onlineWeight: 30,
      onlineLessons: [
        { id: 'on-3-1', title: 'إدارة الخواطر: كيف توقف المعصية قبل أن تولد؟' },
        { id: 'on-3-2', title: 'غض البصر في زمن الشاشات' }
      ]
    },
    {
      id: 4, title: 'القسم 4: أمراض القلوب والتعلق والشهوات',
      open: false, programWeight: 20, inPersonWeight: 70, onlineWeight: 30,
      onlineLessons: [
        { id: 'on-4-1', title: 'العشق والتعلق بغير الله: لماذا يُعذّب القلب بما يحب؟' },
        { id: 'on-4-2', title: 'الكبر والعجب والرياء: أمراض الصالحين الخفية' }
      ]
    },
    {
      id: 5, title: 'القسم 5: الدواء الأعظم، المحبة، والختام',
      open: false, programWeight: 20, inPersonWeight: 70, onlineWeight: 30,
      onlineLessons: [
        { id: 'on-5-1', title: 'التوبة النصوح: شروطها وعلامات قبولها' },
        { id: 'on-5-2', title: 'القرآن كشفاء: كيف تتداوى بآيات الله في رمضان؟' }
      ]
    }
  ],
  lectures: [
    {
      id: 'lec-1', sectionId: 1, approved: true,
      title: 'لكل داء دواء: لماذا نمرض روحياً ولا نشعر؟ (الافتتاحية - 11 يناير)',
      sheikhName: 'د. عبد الله المنصور',
      sheikhDegree: 'دكتوراه في العقيدة والتزكية - جامعة أم القرى',
      sheikhField: 'التزكية وأمراض القلوب',
      sheikhBio: 'أستاذ جامعي وباحث في تراث الإمام ابن القيم، له عدة سلاسل تربوية للشباب الجامعي.',
      topicSummary: 'تشخيص ظاهرة قسوة القلب والغفلة عن وجود المرض الروحي، وكيف يبدأ الإنسان رحلة الشفاء.',
      ibnQayyimIntent: 'أراد الإمام ابن القيم في مطلع كتابه أن يفتح باب الأمل لكل مبتلى، مؤكداً أن الله ما أنزل داءً إلا وأنزل له شفاء، وأن أول العلاج هو صدق اللجوء والدعاء.',
      questions: [
        {
          id: 'q-1-1', type: 'mcq',
          text: 'ما هو أخطر مرض روحي نبّه إليه ابن القيم في مقدمة الداء والدواء؟',
          options: [
            'الغفلة عن وجود المرض وعدم الشعور بألم الذنب',
            'كثرة النسيان في المسائل الفقهية',
            'الفتور المؤقت بعد العبادات الشاقة',
            'عدم حفظ المتون العلمية كاملة'
          ],
          correctIndex: 0
        },
        {
          id: 'q-1-2', type: 'essay',
          text: 'اشرح بأسلوبك كيف يجتمع الدعاء مع حسن الظن بالله دون الوقوع في الغرور؟',
          modelAnswer: 'حسن الظن الصادق يحمل صاحبه على العمل الصالح وترك المعصية مع رجاء الرحمة، أما الغرور فهو التمني مع الإصرار على الذنب.'
        }
      ]
    },
    {
      id: 'lec-2', sectionId: 1, approved: false,
      title: 'وهم المغفرة: الفرق الدقيق بين حسن الظن والغرور (23 يناير)',
      sheikhName: 'الشيخ محمد العتيبي',
      sheikhDegree: 'ماجستير في الفقه وأصوله',
      sheikhField: 'التربية الإيمانية والوعظ',
      sheikhBio: 'خطيب ومحاضر تربوي مهتم ببناء الوعي الإيماني لطلبة الجامعات.',
      topicSummary: 'بيان التلبيس الشيطاني بآيات الرحمة والمغفرة مع الاستمرار في المعاصي.',
      ibnQayyimIntent: 'أراد ابن القيم أن يكشف الخدعة النفسية التي تمنع التوبة، موضحاً أن الرجاء الحقيقي لا يكون إلا بعد بذل الأسباب.',
      questions: [
        {
          id: 'q-2-1', type: 'mcq',
          text: 'أي العبارات التالية تعبر بدقة عن الفرق بين الرجاء والتمني عند ابن القيم؟',
          options: [
            'الرجاء يقترن بالعمل الصالح، والتمني يقترن بالكسل والإصرار',
            'كلاهما بمعنى واحد في لغة السلف',
            'التمني أعلى درجة من الرجاء',
            'الرجاء يغني عن الخوف من الله'
          ],
          correctIndex: 0
        }
      ]
    }
  ],
  students: [
    { id: 'st-1', name: 'أحمد العلي', onlineCompleted: ['on-1-1', 'on-1-2', 'on-1-3', 'on-2-1'] },
    { id: 'st-2', name: 'سارة الحسن', onlineCompleted: ['on-1-1', 'on-1-2', 'on-1-3', 'on-1-4'] },
    { id: 'st-3', name: 'عمر الخطيب', onlineCompleted: ['on-1-1', 'on-1-2'] },
    { id: 'st-4', name: 'فاطمة الزهراء', onlineCompleted: ['on-1-1'] }
  ],
  submissions: [
    { id: 'sub-1', studentId: 'st-1', lectureId: 'lec-1', questionId: 'q-1-1', type: 'mcq', answerIndex: 0, score: 100, sheikhGraded: true, adminApproved: true },
    { id: 'sub-2', studentId: 'st-1', lectureId: 'lec-1', questionId: 'q-1-2', type: 'essay', answerText: 'حسن الظن يدفعني للاستقامة والتوبة والعمل، بينما الغرور يجعلني أؤجل التوبة وأعتمد على مجرد الأماني.', score: 92, sheikhGraded: true, adminApproved: true },
    { id: 'sub-3', studentId: 'st-2', lectureId: 'lec-1', questionId: 'q-1-1', type: 'mcq', answerIndex: 0, score: 100, sheikhGraded: true, adminApproved: true },
    { id: 'sub-4', studentId: 'st-2', lectureId: 'lec-1', questionId: 'q-1-2', type: 'essay', answerText: 'الدعاء يحتاج قلباً حاضراً وتركاً للموانع، وحسن الظن يعني أن أعمل بالأسباب وأرجو القبول من الله.', score: null, sheikhGraded: false, adminApproved: false },
    { id: 'sub-5', studentId: 'st-3', lectureId: 'lec-1', questionId: 'q-1-1', type: 'mcq', answerIndex: 1, score: 0, sheikhGraded: true, adminApproved: true }
  ]
};

if (typeof module !== 'undefined') module.exports = { defaultState };
