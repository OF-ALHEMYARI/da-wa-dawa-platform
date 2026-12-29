// نوافذ الداشبورد: التنقل بينها، وزر الرجوع، والتركيز، والحركة.
// ui.path هو ما هو مفتوح الآن: ['home'] الداشبورد، ['accounts'] نافذة الطلاب، ['accounts', 'student:ID'] نافذة طالب فوقها.
// العنوان يتبعه (#/accounts/student:ID)، فيعمل زر الرجوع في الجوال، وتحديث الصفحة يعيد إلى المكان نفسه.
import { html } from './core.js';
import { $, icon, ui } from './ui.js';

const HOME = ['home'];
export function parseHash() {
  try { return location.hash.startsWith('#/') ? location.hash.slice(2).split('/').filter(Boolean).map(decodeURIComponent) : []; } catch { return []; }
}
const toHash = path => `#/${path.map(encodeURIComponent).join('/')}`;
export const packPath = path => path.map(encodeURIComponent).join('/');
export const unpackPath = text => text.split('/').map(decodeURIComponent);
export const isHome = () => ui.path.length === 1 && ui.path[0] === 'home';
const parentOf = path => (path.length > 1 ? path.slice(0, -1) : HOME);
const same = (a, b) => a.join('/') === b.join('/');

// التراجع في سجل المتصفح لا يتم فوراً، فتنتظر الخطوة التالية انتهاءه
let settled = Promise.resolve(), goingBack = false;
export function navigate(path, { replace = false } = {}) {
  const nested = same(parentOf(path), ui.path);
  scrolls.delete(path.join('/'));
  ui.path = path;
  settled = settled.then(() => history[replace ? 'replaceState' : 'pushState']({ nested: replace ? Boolean(history.state?.nested) : nested }, '', toHash(path)));
}
export function goUp() {
  const target = ui.path = parentOf(ui.path);
  settled = settled.then(() => {
    if (!history.state?.nested) { history.replaceState(null, '', toHash(target)); return null; }
    return new Promise(done => {
      goingBack = true;
      const end = () => { goingBack = false; clearTimeout(timer); removeEventListener('popstate', end); done(); };
      const timer = setTimeout(end, 600);
      addEventListener('popstate', end);
      history.back();
    });
  });
}
export function onBrowserBack(callback) {
  addEventListener('popstate', () => {
    if (goingBack || (location.hash && !location.hash.startsWith('#/'))) return;
    ui.path = parseHash();
    if (!ui.path.length) ui.path = HOME;
    callback();
  });
}

// ==================== الهيكل ====================
const frame = id => html`<div class="win ${id}" id="${id}" role="dialog" aria-modal="true" aria-labelledby="${id}Title" tabindex="-1" inert>
  <div class="win-head" id="${id}Head"></div><div class="win-body" id="${id}Body"></div><div class="win-foot" id="${id}Foot"></div></div>`;
// تُبنى عند دخول أحد الفريق فقط، وتنسيقها في ملف لا يُحمّل للطلاب
let styles;
export function mountPanel() {
  if (styles) return styles;
  styles = new Promise(done => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('panel.css', import.meta.url).href, onload: done, onerror: done });
    document.head.append(link);
  });
  document.querySelector('.header-inner').insertAdjacentHTML('beforeend', '<div class="panel-tools" id="panelTools"></div>');
  document.body.insertAdjacentHTML('beforeend', String(html`<nav id="dock" aria-label="تنقل سريع" hidden></nav>${frame('window')}<div id="scrim" data-action="close"></div>${frame('record')}`));
  // تخرج النافذة من مكان النقرة
  document.addEventListener('pointerdown', e => { point = [e.clientX, e.clientY]; }, true);
  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('panel')) return;
    if (e.key === 'Escape' && !isHome()) $('scrim').click();
    if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); document.querySelector('[data-action="search"]').click(); }
  });
  return styles;
}

let point = null;
const scrolls = new Map(); // مكان التمرير في كل نافذة، فالرجوع إليها لا يبدأ من أعلاها
// model: { key, title, hint, icon, tone, tools, refresh, body, foot, size, nested }، أو null للإغلاق
export function showWindow(id, model, covered, paint) {
  const el = $(id), body = $(`${id}Body`), before = el.dataset.key || '';
  if (before) scrolls.set(before, body.scrollTop);
  el.classList.toggle('open', Boolean(model));
  el.inert = !model || covered;
  if (!model) { el.dataset.key = ''; return ''; }
  const { key, title, hint, tone, tools, refresh, foot, size = '', nested } = model;
  if (!before && point) {
    // offsetLeft لا يتأثر بالحركة، بخلاف getBoundingClientRect
    el.style.setProperty('--ox', `${point[0] - el.offsetLeft}px`);
    el.style.setProperty('--oy', `${point[1] - el.offsetTop}px`);
  }
  el.dataset.size = size;
  el.dataset.tone = tone || '';
  paint($(`${id}Head`), html`<span class="app-icon">${icon(model.icon)}</span><div class="grow"><h2 id="${id}Title">${title}</h2>${hint && html`<p>${hint}</p>`}</div>
    ${tools && html`<div class="win-tools">${tools}</div>`}
    ${refresh && html`<button type="button" class="icon-btn" data-action="refresh" aria-label="تحديث">${icon('refresh')}</button>`}
    <button type="button" class="icon-btn win-close" data-action="close" aria-label="${nested ? 'رجوع' : 'إغلاق'}">${icon(nested ? 'back' : 'close')}</button>`);
  paint(body, model.body);
  paint($(`${id}Foot`), foot || '');
  if (before === key) return '';
  el.dataset.key = key;
  body.scrollTop = scrolls.get(key) || 0;
  if (before) { body.classList.remove('enter'); void body.offsetWidth; body.classList.add('enter'); } else body.classList.remove('enter');
  return key;
}
