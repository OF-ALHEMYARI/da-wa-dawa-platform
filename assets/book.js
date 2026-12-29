// الكتاب ثلاثي الأبعاد في الصفحة الرئيسية: يميل مع المؤشر، وتُقلَّب صفحاته بالنقر أو السحب أو الأسهم.
import { html } from './core.js';

let page = 0;

// كل ورقة: وجه يظهر يساراً قبل القلب، وظهر يظهر يميناً بعده (اتجاه الكتاب العربي)
export function bookView(titles) {
  const sheets = [
    { front: html`<span class="book-kicker">الإمام ابن قيّم الجوزية</span><strong class="book-title">الداء والدواء</strong><span class="book-rule"></span><span class="book-kicker">المعتكف الثالث • سكاريا</span>`,
      back: html`<p class="book-quote">«ما أنزل الله داءً إلا أنزل له شفاءً»</p><small>رواه البخاري</small>` },
    ...titles.map((title, i) => ({
      front: i === 0 ? html`<strong>${titles.length === 5 ? 'خمس محطات' : 'محطات البرنامج'}</strong><p>من 11 يناير حتى 20 رمضان</p>`
        : html`<p class="book-chapter">${titles[i - 1]}</p>`,
      back: html`<span class="book-number">${i + 1}</span>`
    }))
  ];
  const last = titles.length ? html`<p class="book-chapter">${titles.at(-1)}</p>` : '';
  return html`
    <div class="book-wrap">
      <div class="book-scene" id="book" tabindex="0" role="group" aria-roledescription="كتاب" aria-label="كتاب الداء والدواء، استخدم السهمين لتقليب الصفحات" data-pages="${sheets.length}">
        <div class="book" aria-hidden="true">
          <div class="book-back"></div>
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

export function turn(step) {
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
  let startX = null;
  const tilt = (x, y) => { scene.style.setProperty('--ry', `${x * 22}deg`); scene.style.setProperty('--rx', `${8 - y * 16}deg`); };
  scene.addEventListener('pointermove', e => {
    const r = scene.getBoundingClientRect();
    tilt((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  });
  scene.addEventListener('pointerleave', () => { tilt(0, 0); startX = null; });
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
