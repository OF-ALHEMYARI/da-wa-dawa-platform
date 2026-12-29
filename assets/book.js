// الكتاب ثلاثي الأبعاد في الصفحة الرئيسية: يميل مع المؤشر، وتُقلَّب صفحاته بالنقر أو السحب أو الأسهم.
import { html } from './core.js';

let page = 0, touched = false;
// زخرفة الغلاف: نجمة ثمانية داخل إطار
const COVER_ART = html`<svg class="cover-art" viewBox="0 0 200 284" fill="none" stroke="currentColor" aria-hidden="true"><path stroke-width="1.6" d="M14 26a12 12 0 0 0 12-12h148a12 12 0 0 0 12 12v232a12 12 0 0 0-12 12H26a12 12 0 0 0-12-12z"/>
  <path stroke-width=".7" d="M20 31a12 12 0 0 0 11-11h138a12 12 0 0 0 11 11v222a12 12 0 0 0-11 11H31a12 12 0 0 0-11-11z"/>
  <g stroke-width="1.1"><path d="M66 48h68v68H66z"/><path d="M100 34l48 48-48 48-48-48z"/><circle cx="100" cy="82" r="21"/><circle cx="100" cy="82" r="25" stroke-width=".6"/><path stroke-width=".7" d="M100 34v27M100 103v27M52 82h27M121 82h27M66 48l19 19M115 97l19 19M134 48l-19 19M85 97l-19 19"/></g></svg>`;

// كل ورقة: وجه يظهر يساراً قبل القلب، وظهر يظهر يميناً بعده (اتجاه الكتاب العربي)
export function bookView(titles, t) {
  const sheets = [
    { front: html`${COVER_ART}<strong class="book-title">${t.bookTitle}</strong><span class="book-rule"></span><span class="book-kicker">${t.bookAuthor}</span>`,
      back: html`<p class="book-quote">${t.bookQuote}</p><small>${t.bookQuoteSource}</small>` },
    ...titles.map((title, i) => ({
      front: i === 0 ? html`<strong>${titles.length === 5 ? 'خمس محطات' : 'محطات البرنامج'}</strong><p>${t.period}</p>`
        : html`<p class="book-chapter">${titles[i - 1]}</p>`,
      back: html`<span class="book-number">${i + 1}</span>`
    }))
  ];
  const last = titles.length ? html`<p class="book-chapter">${titles.at(-1)}</p>` : '';
  return html`
    <div class="book-wrap">
      <div class="book-scene" id="book" tabindex="0" role="group" aria-roledescription="كتاب" aria-label="كتاب ${t.bookTitle}، استخدم السهمين لتقليب الصفحات" data-pages="${sheets.length}">
        <div class="book" aria-hidden="true">
          <div class="book-back"></div><div class="edge edge-side"></div><div class="edge edge-top"></div><div class="edge edge-bottom"></div>
          <div class="book-block">${last}</div>
          ${sheets.map((s, i) => html`<div class="sheet ${i === 0 ? 'cover' : ''}" data-sheet="${i}">
            <div class="face front">${s.front}</div><div class="face back">${s.back}</div></div>`)}
        </div>
        <div class="book-shadow" aria-hidden="true"></div>
      </div>
      <div class="book-controls">
        <button type="button" class="btn btn-outline btn-sm" data-action="book" data-id="-1">السابق</button>
        <button type="button" class="btn btn-outline btn-sm" data-action="book" data-id="1">اقلب الصفحة</button>
      </div>
      <p class="sr-only" aria-live="polite" id="bookStatus"></p>
      <ol class="sr-only">${titles.map(t => html`<li>${t}</li>`)}</ol>
    </div>`;
}

function show() {
  const scene = document.getElementById('book');
  if (!scene) return;
  const total = Number(scene.dataset.pages);
  page = Math.max(0, Math.min(total, page));
  scene.classList.toggle('is-open', page > 0);
  scene.querySelectorAll('.sheet').forEach((sheet, i) => {
    const turned = i < page;
    sheet.classList.toggle('turned', turned);
    // الأوراق المقلوبة تتراكم يميناً وغير المقلوبة يساراً
    sheet.style.setProperty('--z', `${turned ? i + 1 : total - i}px`);
  });
}

// ينفتح الكتاب وحده مرة عند أول ظهوره، ما لم يسبقه الزائر
function openOnce() {
  if (touched || page > 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setTimeout(() => { if (!touched && page === 0 && document.getElementById('book')) { page = 1; show(); } }, 1100);
}

export function turn(step) {
  touched = true;
  const scene = document.getElementById('book');
  const total = Number(scene.dataset.pages);
  page = step > 0 && page === total ? 0 : page + step;
  show();
  const titles = [...scene.parentElement.querySelectorAll('ol li')].map(li => li.textContent);
  document.getElementById('bookStatus').textContent = page === 0 ? 'غلاف الكتاب' : page === 1 ? 'المقدمة' : `المحطة ${page - 1}: ${titles[page - 2]}`;
}

export function mountBook() {
  const scene = document.getElementById('book');
  if (!scene) return;
  show();
  openOnce();
  let startX = null;
  const tilt = (x, y) => { scene.style.setProperty('--ry', `${x * 22}deg`); scene.style.setProperty('--rx', `${8 - y * 16}deg`); };
  // يتبع المؤشر في أول الصفحة كلها، لا فوق الكتاب وحده
  const area = scene.closest('.hero') || scene;
  area.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const r = area.getBoundingClientRect();
    tilt((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  });
  area.addEventListener('pointerleave', () => tilt(0, 0));
  scene.addEventListener('pointerleave', () => { startX = null; });
  scene.addEventListener('pointerdown', e => { startX = e.clientX; });
  scene.addEventListener('pointerup', e => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    const r = scene.getBoundingClientRect();
    // السحب إلى اليمين يقلب إلى الأمام كما في الكتاب العربي، والنقر على اليمين في كتاب مفتوح يعود
    if (Math.abs(dx) > 25) turn(dx > 0 ? 1 : -1);
    else turn(page > 0 && e.clientX > r.left + r.width / 2 ? -1 : 1);
  });
  scene.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') turn(1);
    else if (e.key === 'ArrowRight') turn(-1);
    else return;
    e.preventDefault();
  });
}

// ميل ثلاثي الأبعاد للبطاقات
export function mountTilt(root) {
  root.querySelectorAll('[data-tilt]').forEach(el => {
    el.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 10}deg`);
      el.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -10}deg`);
    });
    el.addEventListener('pointerleave', () => { el.style.removeProperty('--ry'); el.style.removeProperty('--rx'); });
  });
}
