// ما يراه الزائر والمسجل الجديد والطالب.
import { CRITERIA, currentStep, finishBlock, follows, formatDate, hasContent, html, lockedText, questionScore, studentMetrics, trackOf, trackPosition, TRACKS, trackSteps } from './core.js';
import { landingView } from './landing.js';
import { app, area, button, check, fileButton, getPath, icon, input, lectureCard, linkButton, muted, pill, stat, texts, today, ui } from './ui.js';

const GOOGLE = html`<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9A23.9 23.9 0 0 0 24 0 24 24 0 0 0 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9a11 11 0 0 1-4.8 7.2l7.7 6A23.8 23.8 0 0 0 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2A24 24 0 0 0 24 48z"/></svg>`;

export function adsView() {
  const ads = app.site?.ads || [];
  return ads.length > 0 && html`
    <section class="ads-section" aria-label="الإعلانات"><h2 class="section-title">الإعلانات</h2>
      <div class="ads">${ads.map(ad => html`
        <article class="ad card" data-tilt>
          ${ad.hasImage && html`<img data-ad="${ad.id}" alt="${ad.title}">`}
          <div class="ad-body"><h3>${ad.title}</h3>${ad.text && html`<p class="pre">${ad.text}</p>`}${linkButton(ad.link, 'التفاصيل')}</div>
        </article>`)}</div>
    </section>`;
}

export const publicView = () => (ui.auth.mode ? authView() : landingView(app.site, adsView()));

// ==================== الدخول ====================
const googleButton = html`<button type="button" class="btn btn-google" data-action="sign-in">${GOOGLE} المتابعة بحساب Google</button>`;
const linkAction = (action, id, label) => html`<button type="button" class="link-btn" data-action="${action}" data-id="${id}">${label}</button>`;
// كلمة المرور تُقرأ من الحقل عند الإرسال ولا تُحفظ في حالة الصفحة
const passwordField = isNew => html`<div class="field"><label for="authPassword">كلمة المرور</label>
  <div class="password"><input id="authPassword" name="password" type="password" dir="ltr" maxlength="100" autocomplete="${isNew ? 'new-password' : 'current-password'}">
    <button type="button" class="link-btn" data-action="show-password" aria-controls="authPassword">إظهار</button></div>
  ${isNew && html`<p class="hint">8 أحرف على الأقل.</p>`}</div>`;
const AUTH = {
  in: { title: 'تسجيل الدخول', submit: 'دخول' },
  up: { title: 'إنشاء حساب', submit: 'إنشاء الحساب' },
  reset: { title: 'استعادة كلمة المرور', submit: 'إرسال رابط الاستعادة' }
};
function authView() {
  const { mode, email, sent } = ui.auth;
  if (sent) return html`<section class="card auth"><h2>راجع إيميلك</h2>
    <p>إن كان <bdi>${email}</bdi> مسجلاً فستصلك رسالة فيها رابط لاختيار كلمة مرور جديدة.</p>${muted('إن لم تجدها خلال دقائق فابحث في البريد غير المرغوب (Spam).')}
    <div class="actions">${button('auth', 'العودة إلى تسجيل الدخول', { id: 'in' })}</div></section>`;
  return html`<section class="card auth"><h2>${AUTH[mode].title}</h2>
    ${mode === 'reset' ? muted('اكتب إيميلك لنرسل إليك رابطاً تختار منه كلمة مرور جديدة.') : html`${googleButton}<p class="divider"><span>أو بالإيميل</span></p>`}
    <form data-submit="${mode}" novalidate>
      <div class="field"><label for="auth.email">الإيميل</label><input id="auth.email" name="email" type="email" dir="ltr" data-bind="auth.email" value="${email}" maxlength="200" autocomplete="email" inputmode="email"></div>
      ${mode !== 'reset' && passwordField(mode === 'up')}
      ${mode === 'in' && linkAction('auth', 'reset', 'نسيت كلمة المرور؟')}
      <p class="form-error" role="alert"></p>
      <button type="submit" class="btn">${AUTH[mode].submit}</button>
    </form>
    ${mode === 'up' && html`<p class="hint">بإنشاء الحساب توافق على <a href="privacy.html" class="accent">سياسة الخصوصية</a>.</p>`}
    <p class="auth-switch">${mode === 'in' ? html`ليس لديك حساب؟ ${linkAction('auth', 'up', 'إنشاء حساب')}` : html`لديك حساب؟ ${linkAction('auth', 'in', 'تسجيل الدخول')}`}</p>
    ${linkAction('auth', '', 'العودة إلى الصفحة الرئيسية')}</section>`;
}
export const verifyView = () => html`<section class="card auth"><h2>فعّل إيميلك</h2>
  <p>أرسلنا رابط التفعيل إلى <bdi><strong>${app.session.email}</strong></bdi>. افتحه، ثم عد إلى هنا.</p>
  ${muted('إن لم تجد الرسالة خلال دقائق فابحث في البريد غير المرغوب (Spam).')}
  <div class="actions">${button('check-verified', 'فعّلته، أكمل')}${button('resend-verification', 'إعادة إرسال الرسالة', { kind: 'outline' })}</div>
  <p class="auth-switch">${linkAction('sign-out', '', 'استخدام إيميل آخر')}</p></section>`;
const googleNotice = () => app.session.roleNeedsGoogle && html`<section class="notice-card row-between"><span>لديك صلاحيات إدارية، وتعمل عند الدخول بحساب Google.</span>${googleButton}</section>`;

const TRACK_CHOICES = [
  ['online', 'أونلاين', 'الدروس عن بُعد عبر الرابط'],
  ['inPerson', 'حضوري', 'محاضرات المشايخ في المكان وأسئلتها'],
  ['both', 'المساران معاً', 'الدروس الأونلاين والمحاضرات الحضورية']
];
export function registerView() {
  if (!app.site?.registrationOpen) {
    return html`${googleNotice()}<section class="card narrow"><h2>التسجيل مغلق حالياً</h2>${muted('تابع الإعلانات لمعرفة موعد فتحه.')}</section>${adsView()}`;
  }
  return html`${googleNotice()}
    <section class="card narrow">
      <h2>خطوة واحدة لإكمال التسجيل</h2>
      ${input('register.name', 'اسمك الكامل', { max: 60 })}
      <fieldset class="tracks"><legend>اختر مسارك</legend>${TRACK_CHOICES.map(([id, label, hint]) => html`
        <label class="option track"><input type="radio" name="track" id="track_${id}" value="${id}" data-bind="register.track" ${ui.register.track === id && html`checked`}>
          <span>${label}<small class="muted block">${hint}</small></span></label>`)}</fieldset>
      ${check('register.reminders', 'أرسلوا لي تذكيراً بالدروس على الإيميل', app.session.email)}
      <div class="actions">${button('register', 'إكمال التسجيل')}</div>
      ${muted('يظهر اسمك ودرجاتك وأوقات دخولك لإدارة البرنامج فقط، ويصحح الشيخ إجاباتك بلا اسم.')}
    </section>`;
}

const waiting = student => html`${googleNotice()}
  <section class="card narrow center"><h2>تم تسجيلك يا ${student.name}</h2>
    ${muted('ستظهر هنا دروسك وأسئلتك عند بدء البرنامج.')}</section>${adsView()}`;

// ==================== صفحة الطالب ====================
export function studentView(preview) {
  const { program, session } = app;
  const student = preview ? { id: 'preview', name: 'معاينة', active: true, answers: {}, essays: {}, lessons: {}, grades: {} } : session.student;
  if (!student.active) return html`<section class="card narrow"><h2>حسابك موقوف</h2>${muted('تواصل مع إدارة البرنامج.')}</section>`;
  if (!program || (!program.portalOpen && !preview)) return waiting(student);

  const m = studentMetrics(program, app.keys, student);
  const steps = trackSteps(program, student);
  const next = currentStep(steps);
  return html`${!preview && googleNotice()}
    ${preview && html`<p class="notice">هذه معاينة لما يراه الطالب، ولا يُحفظ منها شيء. ${!program.portalOpen && 'صفحة الطلاب مخفية عنهم الآن.'}</p>`}
    ${program.notice && html`<section class="notice-card"><strong>تنبيه من الإدارة</strong><p class="pre">${program.notice.text}</p></section>`}
    <section class="card student-head">
      <div class="ring" data-ring="${m.overallPct}" role="img" aria-label="إنجازك ${m.overallPct}%"><span>${m.overallPct}%</span></div>
      <div class="grow"><h2>أهلاً ${student.name}</h2><p class="muted">مسارك: ${TRACKS[trackOf(student)]}</p></div>
      ${linkButton(program.whatsappUrl, 'انضم لمجموعة واتساب', 'outline')}
    </section>
    ${positionView(student, steps, next)}
    ${contestsCard(program, student)}
    ${program.sections.map((sec, i) => sectionView(program, student, sec, m.breakdown[i], i, steps, next, preview))}
    ${adsView()}
    ${!preview && html`<section class="card"><h2>إعداداتي</h2>
      <div class="field"><label for="myTrack">مساري</label><select id="myTrack" data-change="my-track">${Object.entries(TRACKS).map(([id, label]) => html`<option value="${id}" ${id === trackOf(student) && html`selected`}>${label}</option>`)}</select></div>
      ${session.account && html`<label class="option"><input type="checkbox" id="reminders" data-change="reminders" ${session.account.reminders && html`checked`}> <span>تذكيري بالدروس على الإيميل</span></label>`}</section>`}`;
}

// رسالة أول الصفحة: أين وصل المسار الآن، وأين وصل الطالب، ومن أين يواصل
const KIND = { online: ['المسار الأونلاين', 'الدرس'], inPerson: ['المسار الحضوري', 'المحاضرة'] };
const stepName = s => html`${KIND[s.kind][1]} ${s.n}: <strong>${s.title}</strong>`;
function positionView(student, steps, next) {
  if (!steps.length) return html`<section class="card">${muted('لم تُفتح دروس مسارك بعد. ستظهر هنا عند بدايتها.')}</section>`;
  const places = Object.keys(KIND).filter(kind => follows(student, kind)).map(kind => ({ kind, at: trackPosition(steps, kind, today()) })).filter(p => p.at);
  const current = places.map(p => p.at).filter(at => at.started).map(at => at.step).sort((a, b) => b.date.localeCompare(a.date))[0];
  return html`<section class="card position"><h2>أين وصل المسار؟</h2>
    ${places.map(({ kind, at: { step, started } }) => html`<p>${started ? html`${KIND[kind][0]} الآن في ${stepName(step)}` : html`يبدأ ${KIND[kind][0]} ${formatDate(step.date, step.time)}. أوله ${stepName(step)}`}</p>`)}
    <p>${next ? html`وأنت في ${stepName(next)}` : 'وأنت أنجزت كل المتاح حالياً، بارك الله فيك.'}</p>
    ${muted('تُفتح الدروس بالترتيب: يُفتح كل درس بعد أن تكمل الذي قبله.')}
    <div class="actions">${next && button('go-to', steps.some(s => s.done) ? 'واصل من حيث توقفت' : 'ابدأ من أول المسار', { id: next.target })}
      ${current && !current.locked && current.id !== next?.id && button('go-to', 'انتقل إلى الموضع الحالي', { id: current.target, kind: 'outline' })}</div>
    <div class="field"><label for="pickStep">أو انتقل إلى درس مفتوح</label><select id="pickStep" data-change="step"><option value="">اختر درساً أو محاضرة</option>
      ${[...new Set(steps.map(s => s.section))].map(section => html`<optgroup label="${section}">${steps.filter(s => s.section === section).map(s => html`
        <option value="${s.target}">${s.locked && '🔒 '}${KIND[s.kind][1]} ${s.n}: ${s.title}${s.done ? ' ✓' : ''}</option>`)}</optgroup>`)}</select></div></section>`;
}

function contestsCard(program, student) {
  const list = (program.contests || []).filter(c => c.visible && (!c.track || follows(student, c.track)));
  return list.length > 0 && html`<section class="card"><h2>المسابقات</h2>${list.map(c => html`<div class="q-block"><strong>${c.title}</strong>
    ${c.note && html`<p class="pre">${c.note}</p>`}
    ${c.winners ? html`<p class="accent">الفائزون</p><ul class="winners">${c.winners.map(w => html`<li>${['🥇', '🥈', '🥉'][w.rank - 1] || `${w.rank}.`} ${w.name}</li>`)}</ul>`
      : html`<p class="muted">${c.to && `تنتهي ${formatDate(c.to)}. `}الترتيب بـ${c.order.map(key => CRITERIA[key].label).join('، ثم ')}.</p>`}</div>`)}</section>`;
}

function sectionView(program, student, sec, pct, index, steps, next, preview) {
  const title = html`<span class="section-number">${index + 1}</span><span class="grow">${sec.title}</span>`;
  if (!hasContent(sec)) return html`<section class="card section-row locked">${title}${pill('locked', 'قريباً')}</section>`;
  const [lectures, lessons] = ['inPerson', 'online'].map(kind => steps.filter(s => s.kind === kind && s.sectionId === sec.id));
  return html`
    <details class="card section" id="sec_${sec.id}" ${sec.id === next?.sectionId && html`open`}>
      <summary class="section-row">${title}${sec.state === 'done' && pill('locked', 'انتهى')}<span class="accent">${pct.sectionTotalPct}%</span></summary>
      ${trackOf(student) === 'both' && html`<div class="grid-3 mt">${stat(`${pct.sectionTotalPct}%`, 'إنجاز القسم')}${stat(`${pct.inPersonPct}%`, 'المحاضرات')}${stat(`${pct.onlinePct}%`, 'الأونلاين')}</div>`}
      ${!lectures.length && !lessons.length && muted('لا شيء في مسارك في هذا القسم بعد.')}
      ${lectures.length > 0 && html`<h3>المحاضرات الحضورية</h3>${lectures.map(s => (s.locked ? lockedView(s) : lectureView(program, student, s, preview)))}`}
      ${lessons.length > 0 && html`<h3>الدروس الأونلاين</h3>${lessons.map(s => (s.locked ? lockedView(s) : lessonView(program, student, s, sec.lessons.find(l => l.id === s.id), preview)))}`}
    </details>`;
}

// درس لم يكمل ما قبله: عنوانه فقط، والضغط عليه يُظهر الإشعار
const lockedView = s => html`<button type="button" class="step-locked" id="${s.target}" data-action="locked" data-id="${s.id}">${icon('lock')}
  <span class="grow"><strong>${s.title}</strong>${s.date && html`<small>${formatDate(s.date, s.time)}</small>`}<small>${lockedText(s)}</small></span>${pill('locked', s.kind === 'online' ? 'مغلق' : 'مغلقة')}</button>`;
// زر الإكمال. ما يمنعه الآن مكتوب تحته، ويظهر إشعاراً عند الضغط
function finishView(program, student, s, preview) {
  if (s.done) return pill('open', s.kind === 'online' ? 'أكملته ✓' : 'أكملتها ✓');
  if (!s.open) return pill('locked', 'انتهى');
  const reason = finishBlock(program, student, s, Date.now());
  return html`${button('finish-step', s.kind === 'online' ? 'أكملت الدرس' : 'أكملت المحاضرة', { id: s.id, small: true, kind: reason ? 'outline' : '', disabled: preview })}${reason && html`<small class="muted step-note">${reason}</small>`}`;
}
const lessonView = (program, student, s, lesson, preview) => html`<div class="lesson" id="${s.target}" data-lesson="${s.id}">
  <div class="grow"><strong>${s.title}</strong>${s.date && html`<br><small class="muted">${formatDate(s.date, s.time)}</small>`}</div>
  <div class="actions">${linkButton(lesson.url, 'فتح الدرس', '', 'open-lesson')}${fileButton(lesson.file)}${finishView(program, student, s, preview)}</div></div>`;

function lectureView(program, student, s, preview) {
  const lec = program.lectures[s.id], given = student.answers[lec.id];
  // أسئلة المحاضرة تظهر عند بدايتها
  const early = s.at > Date.now(), canAnswer = lec.open && !early;
  const status = !lec.questions.length ? s.done && pill('open', 'أكملتها ✓') : given ? pill('open', 'أجبت ✓') : lec.open ? pill('pending', `${lec.questions.length} أسئلة`) : pill('locked', 'انتهى وقت الإجابة');
  return html`
    <details class="q-block" id="lec_${lec.id}">
      <summary><span class="grow">${lec.title}${lec.date && html`<br><small class="muted">${formatDate(lec.date, lec.time)}</small>`}</span>${status}</summary>
      ${lectureCard(lec)}
      ${lec.file && html`<div class="actions">${fileButton(lec.file)}</div>`}
      ${lec.questions.map((q, i) => given ? answeredView(student, lec, q, i) : canAnswer && questionView(lec, q, i))}
      ${!given && lec.open && early && lec.questions.length > 0 && muted(`تظهر الأسئلة عند بداية المحاضرة: ${formatDate(lec.date, lec.time)}.`)}
      ${!lec.questions.length && html`<div class="actions">${finishView(program, student, s, preview)}</div>`}
      ${!given && canAnswer && lec.questions.length > 0 && html`<div class="actions">${button('submit-answers', 'إرسال الإجابات', { id: lec.id, disabled: preview })}
        <small class="muted">تُرسل مرة واحدة ولا يمكن تعديلها.</small></div>`}
    </details>`;
}

function questionView(lec, q, i) {
  const path = `answers.${lec.id}.${q.id}`;
  if (q.type === 'essay') return area(path, `${i + 1}. ${q.text}`, { rows: 5, max: 5000, placeholder: 'اكتب إجابتك هنا' });
  return html`<fieldset class="question"><legend>${i + 1}. ${q.text}</legend>${q.options.map((opt, o) => html`
    <label class="option"><input type="radio" name="${path}" id="${path}.${o}" value="${o}" data-bind="${path}" ${getPath(path) === o && html`checked`}> <span>${opt}</span></label>`)}</fieldset>`;
}

function answeredView(student, lec, q, i) {
  const score = questionScore(student, app.keys, lec, q);
  const correct = app.keys[lec.id]?.[q.id];
  const mine = student.answers[lec.id]?.[q.id];
  return html`<div class="question"><strong>${i + 1}. ${q.text}</strong>${q.type === 'essay'
    ? html`<p class="notice">${score === null ? 'وصلت إجابتك، وتظهر الدرجة بعد التصحيح.' : html`درجتك: <strong>${score}%</strong>`}</p>`
    : html`<p>إجابتك: ${q.options[mine]} ${score === null ? '' : score ? pill('open', 'صحيحة') : pill('pending', 'غير صحيحة')}</p>
      ${score === 0 && html`<p class="accent">الصحيح: ${q.options[correct]}</p>`}`}</div>`;
}
