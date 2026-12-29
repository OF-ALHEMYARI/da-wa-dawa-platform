// الواجهة التعريفية: الكتاب، وفكرته، والداء ودواؤه في بطاقات تنقلب، وخطوات البرنامج.
// كل نص هنا من defaultTexts، ويُعدّل من «الواجهة» في الداشبورد.
import { html, startsIn } from './core.js';
import { configured } from './api.js';
import { defaultOutline } from './defaults.js';
import { bookView } from './book.js';
import { app, button, icon, texts, today } from './ui.js';

const PAIRS = [['asleep', 'dua'], ['broken', 'repent'], ['student', 'people'], ['chained', 'heart']];
const STEPS = 5;
const canRegister = site => configured && site?.registrationOpen !== false;
const enterButtons = (site, preview) => html`<div class="actions hero-actions">${canRegister(site) && button('auth', 'إنشاء حساب', { id: 'up', disabled: preview })}
  ${button('auth', 'تسجيل الدخول', { id: 'in', kind: 'outline', disabled: preview })}</div>`;

// preview: معاينة المالك قبل الحفظ
export function heroView(site, preview = false) {
  const t = texts(site), starts = startsIn(t.startDate, today());
  return html`
    <section class="hero ${site?.hideBook ? 'hero-single' : ''}" id="hero">
      <canvas class="sparks" aria-hidden="true"></canvas>
      <div class="hero-text">
        ${t.verse && html`<p class="verse">${t.verse}</p>`}
        ${t.heading && html`<h2 class="hero-title">${t.heading}</h2>`}
        ${t.intro && html`<p class="hero-intro pre">${t.intro}</p>`}
        ${configured ? enterButtons(site, preview) : html`<p class="notice">يُفتح التسجيل قريباً.</p>`}
        <ul class="hero-meta">${starts && html`<li class="starts">${starts}</li>`}${t.period && html`<li>${icon('calendar')}${t.period}</li>`}${t.bookPlace && html`<li>${icon('place')}${t.bookPlace}</li>`}</ul>
      </div>
      ${!site?.hideBook && bookView(site?.outline || defaultOutline, t)}
    </section>`;
}

function ideaView(t) {
  return (t.ideaHeading || t.ideaQuestion) && html`<section class="idea" id="idea">
    ${t.ideaHeading && html`<h2 class="section-title">${t.ideaHeading}</h2>`}
    ${t.ideaQuestion && html`<blockquote class="question-text" data-words>${t.ideaQuestion.split(/\s+/).map(word => html`<span>${word}</span> `)}</blockquote>`}
    ${t.ideaAnswer && html`<p class="idea-answer">${t.ideaAnswer}</p>`}</section>`;
}
const face = (kind, label, name, title, text) => html`<span class="flip-face ${kind}"><span class="orb">${icon(name)}</span><small>${label}</small><strong>${title}</strong><span class="flip-text">${text}</span></span>`;
function pairsView(t) {
  const pairs = PAIRS.map((icons, i) => ({ icons, ill: t[`ill${i + 1}`], illText: t[`illText${i + 1}`], cure: t[`cure${i + 1}`], cureText: t[`cureText${i + 1}`] })).filter(p => p.ill && p.cure);
  return t.pairsHeading && pairs.length > 0 && html`<section class="pairs" id="pairs"><h2 class="section-title">${t.pairsHeading}</h2>
    <div class="flip-grid">${pairs.map(p => html`<button type="button" class="flip rise" data-action="flip" aria-pressed="false"><span class="flip-inner">
      ${face('ill', 'الداء', p.icons[0], p.ill, p.illText)}${face('cure', 'الدواء', p.icons[1], p.cure, p.cureText)}</span></button>`)}</div></section>`;
}

// شاشة جوال تعرض ما يراه الطالب في كل خطوة. رسم توضيحي، ومعناه مكتوب في الخطوات نفسها
const SCREENS = [
  html`<b>إنشاء حساب</b><i class="m-field"></i><i class="m-field"></i><span class="m-btn">إنشاء الحساب</span><span class="m-ok">${icon('check')} تم تسجيلك</span>`,
  html`<b>اختر مسارك</b><span class="m-choice">حضوري</span><span class="m-choice on">أونلاين</span><span class="m-choice">المساران معاً</span>`,
  html`<b>درس اليوم</b><span class="m-card"><span class="m-play">${icon('play')}</span><i class="m-line"></i><i class="m-line short"></i></span><span class="m-file">${icon('courses')} صفحات الكتاب PDF</span><span class="m-btn">دخول الدرس</span>`,
  html`<b>سؤال المحاضرة</b><i class="m-line"></i><i class="m-line short"></i><span class="m-choice">الخطوات</span><span class="m-choice on">اللحظات ${icon('check')}</span><span class="m-choice">الخطرات</span>`,
  html`<b>إنجازك</b><span class="m-ring"><b>72%</b></span><span class="m-bars"><i></i><i></i><i></i><i></i><i></i></span><span class="m-ok">${icon('contests')} المركز الثاني</span>`
];
function howView(t) {
  const steps = Array.from({ length: STEPS }, (_, i) => ({ i, title: t[`step${i + 1}`], text: t[`stepText${i + 1}`] })).filter(s => s.title);
  return t.howHeading && steps.length > 0 && html`<section class="how" id="how"><h2 class="section-title">${t.howHeading}</h2>
    <div class="how-grid">
      <ol class="steps">${steps.map((s, n) => html`<li><button type="button" class="step ${n === 0 ? 'on' : ''}" data-action="how" data-id="${s.i}">
        <span class="step-number">${n + 1}</span><span class="grow"><strong>${s.title}</strong><span class="step-text">${s.text}</span></span></button></li>`)}</ol>
      <div class="phone-scene" aria-hidden="true"><div class="phone">${steps.map((s, n) => html`<div class="screen ${n === 0 ? 'on' : ''}" data-screen="${s.i}">${SCREENS[s.i]}</div>`)}</div></div>
    </div></section>`;
}

// محاور البرنامج: عناوين الدورات الظاهرة، من «الدورات»
function topicsView(site, t) {
  const titles = site?.outline || defaultOutline;
  return t.topics && titles.length > 0 && html`<section class="topics" id="topics"><h2 class="section-title">${t.topics}</h2>
    <ol class="topic-list">${titles.map((title, i) => html`<li class="topic rise" data-tilt><span class="topic-number">${i + 1}</span><strong>${title}</strong></li>`)}</ol></section>`;
}
const closingView = (site, t, preview) => t.closing && html`<section class="closing"><h2 class="section-title">${t.closing}</h2>${t.period && html`<p>${t.period}</p>`}${configured && enterButtons(site, preview)}</section>`;

export function landingView(site, ads = '', preview = false) {
  const t = texts(site);
  return html`<div class="landing">${heroView(site, preview)}${ads}${ideaView(t)}${pairsView(t)}${howView(t)}${topicsView(site, t)}${closingView(site, t, preview)}</div>`;
}
// روابط الصفحة في أعلاها للزائر
export function siteNav(site) {
  const t = texts(site), links = [['idea', 'فكرة الكتاب', t.ideaHeading], ['how', 'كيف يسير البرنامج', t.howHeading], ['topics', t.topics, t.topics]].filter(l => l[2]);
  return html`${links.map(([id, label]) => html`<button type="button" class="site-link" data-action="go-to" data-id="${id}">${label}</button>`)}${configured && button('auth', 'دخول', { id: 'in', small: true })}`;
}

// ==================== الحركة ====================
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let watcher, stepTimer, frame = 0;
export function mountLanding() {
  watcher?.disconnect();
  clearInterval(stepTimer);
  const landing = document.querySelector('.landing');
  if (!landing) return;
  landing.querySelectorAll('[data-words] span').forEach((word, i) => word.style.setProperty('--i', i));
  landing.querySelectorAll('.rise').forEach((el, i) => el.style.setProperty('--i', i % 5));
  watcher = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (target.id === 'how') { clearInterval(stepTimer); if (isIntersecting && !calm.matches && !target.dataset.held) stepTimer = setInterval(nextStep, 4200); return; }
    if (!isIntersecting) return;
    watcher.unobserve(target);
    target.classList.add('in');
    // البطاقة الأولى تنقلب وحدها مرة، فيفهم الزائر أن البطاقات تُقلب
    if (target.id === 'pairs' && !calm.matches) setTimeout(() => { const first = target.querySelector('.flip'); if (first?.isConnected && !target.querySelector('[aria-pressed="true"]')) flip(first); }, 1300);
  }), { threshold: 0.35 });
  landing.querySelectorAll('.pairs, .topics, .how').forEach(el => watcher.observe(el));
  mountSparks(landing.querySelector('.sparks'));
  lightWords();
}
export const flip = el => el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');

const TURNS = ['18deg', '-15deg', '13deg', '-18deg', '15deg'];
function showStep(id) {
  document.querySelector('.phone').style.setProperty('--turn', TURNS[id]);
  document.querySelectorAll('.step').forEach(el => el.classList.toggle('on', el.dataset.id === id));
  document.querySelectorAll('.screen').forEach(el => el.classList.toggle('on', el.dataset.screen === id));
}
function nextStep() {
  const all = [...document.querySelectorAll('.step')], at = all.findIndex(el => el.classList.contains('on'));
  if (all.length) showStep(all[(at + 1) % all.length].dataset.id);
}
// اختيار الزائر يوقف التنقل التلقائي
export function pickStep(id) {
  clearInterval(stepTimer);
  $how().dataset.held = '1';
  showStep(id);
}
const $how = () => document.getElementById('how');

// كلمات السؤال تضيء واحدة بعد أخرى مع النزول في الصفحة
function lightWords() {
  frame = 0;
  const text = document.querySelector('[data-words]');
  if (!text) return;
  const r = text.getBoundingClientRect(), from = innerHeight * 0.92, to = innerHeight * 0.45;
  const p = calm.matches ? 1 : Math.min(1, Math.max(0, (from - r.top) / (from - to + r.height * 0.5)));
  text.style.setProperty('--lit', (p * (text.childElementCount + 4)).toFixed(2));
}
document.addEventListener('scroll', () => { frame ||= requestAnimationFrame(lightWords); }, { capture: true, passive: true });

// شرر يصعد من الكتاب: يبدأ جمراً وينتهي نوراً
function mountSparks(canvas) {
  if (!canvas || calm.matches) return;
  const ctx = canvas.getContext('2d'), hero = canvas.parentElement, scale = Math.min(2, devicePixelRatio || 1);
  let w = 0, h = 0, visible = true, last = 0;
  const size = () => { w = hero.clientWidth; h = hero.clientHeight; canvas.width = w * scale; canvas.height = h * scale; ctx.setTransform(scale, 0, 0, scale, 0, 0); };
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && canvas.isConnected) requestAnimationFrame(draw); });
  const fresh = (life = 0) => {
    const book = hero.querySelector('.book-wrap'), center = book ? book.offsetLeft + book.offsetWidth / 2 : w / 2, base = book ? book.offsetTop + book.offsetHeight * 0.75 : h;
    return { x: center + (Math.random() - 0.5) * Math.min(w * 0.42, 460), y: base, r: 0.7 + Math.random() * 1.7, up: 16 + Math.random() * 30, sway: Math.random() * 6.3, life, end: 5 + Math.random() * 6 };
  };
  size();
  const sparks = Array.from({ length: w < 700 ? 22 : 44 }, () => fresh(Math.random() * 8));
  function draw(now) {
    if (!canvas.isConnected) { seen.disconnect(); return; }
    if (!visible || document.hidden) { last = 0; if (visible) setTimeout(() => requestAnimationFrame(draw), 500); return; }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (hero.clientWidth !== w || hero.clientHeight !== h) size();
    ctx.clearRect(0, 0, w, h);
    const light = document.body.classList.contains('theme-light');
    for (const [i, s] of sparks.entries()) {
      s.life += dt;
      const t = s.life / s.end;
      if (t >= 1) { sparks[i] = fresh(); continue; }
      const x = s.x + Math.sin(s.sway + s.life * 0.8) * 16, y = s.y - s.up * s.life, a = Math.sin(Math.PI * t) * (light ? 0.75 : 0.9);
      // من الجمر (18°) إلى الذهب (44°)
      ctx.fillStyle = `hsla(${18 + 26 * t}, 88%, ${(light ? 42 : 58) + 12 * t}%, ${a})`;
      ctx.beginPath(); ctx.arc(x, y, s.r * (1 - t * 0.4), 0, 6.3); ctx.fill();
      ctx.fillStyle = `hsla(${18 + 26 * t}, 90%, 60%, ${a * 0.16})`;
      ctx.beginPath(); ctx.arc(x, y, s.r * 4, 0, 6.3); ctx.fill();
    }
    requestAnimationFrame(draw);
  }
  seen.observe(canvas);
}
