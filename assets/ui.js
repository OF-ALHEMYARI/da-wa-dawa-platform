// الحالة المشتركة وعناصر الواجهة المتكررة.
import { formatSize, html, safeUrl } from './core.js';
import { defaultTexts, OLD_TEXTS } from './defaults.js';

export const $ = id => document.getElementById(id);

// app: بيانات من الخادم. ui: ما يكتبه المستخدم ويختاره.
export const app = { ready: false, site: null, session: null, keys: {}, data: {} };
export const ui = { path: ['home'], auth: { mode: '', email: '' }, register: { name: '', reminders: true, track: '' }, answers: {}, search: '',
  lecture: null, lesson: null, course: null, sheikh: null, ad: null, person: null, contest: null, book: null, settings: null, front: null, // مسودات النماذج
  grades: {}, remind: { session: '', text: null }, list: { search: '', track: '', sort: 'name' } };

export const isOwner = () => Boolean(app.session?.role?.owner);
export const can = perm => isOwner() || Boolean(app.session?.role?.perms.some(p => p === perm || p === 'admin'));
export const isStaff = () => Boolean(app.session?.role);
export const siteUrl = () => location.origin + location.pathname;
export const texts = (site = app.site) => ({ ...defaultTexts, ...Object.fromEntries(Object.entries(site?.texts || {}).filter(([k, v]) => v !== OLD_TEXTS[k])) });
export const today = () => new Date().toLocaleDateString('en-CA');

// ---------- الربط: data-bind="lecture.questions.0.text" يكتب في ui مباشرة ----------
export const getPath = path => path.split('.').reduce((o, k) => o?.[k], ui);
export function setPath(path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => (o[k] ??= {}), ui)[last] = value;
}

export const input = (path, label, { type = 'text', placeholder = '', max = 300 } = {}) => html`
  <div class="field"><label for="${path}">${label}</label>
    <input id="${path}" type="${type}" data-bind="${path}" value="${getPath(path) ?? ''}" placeholder="${placeholder}" maxlength="${max}" ${type === 'number' && html`min="0" max="100"`} ${type === 'url' && html`dir="ltr"`} ${type === 'email' && html`dir="ltr"`}></div>`;
export const area = (path, label, { rows = 3, max = 2000, placeholder = '' } = {}) => html`
  <div class="field"><label for="${path}">${label}</label>
    <textarea id="${path}" rows="${rows}" data-bind="${path}" maxlength="${max}" placeholder="${placeholder}">${getPath(path) ?? ''}</textarea></div>`;
// زر عربي بدل زر المتصفح الذي يظهر بلغة الجهاز
export const filePicker = (id, label, accept, change = '') => html`
  <div class="field"><label for="${id}">${label}</label>
    <label class="file-pick"><input type="file" class="sr-only" id="${id}" accept="${accept}" data-change="${change}">
      <span class="btn btn-outline btn-sm">اختر ملفاً</span><span class="file-name muted">لم تختر ملفاً</span></label></div>`;
// render: إعادة العرض بعد الاختيار
export const select = (path, label, options, render = false) => html`
  <div class="field"><label for="${path}">${label}</label>
    <select id="${path}" data-bind="${path}" ${render && html`data-render`}>${options.map(([v, text]) => html`
      <option value="${v}" ${v === getPath(path) && html`selected`}>${text}</option>`)}</select></div>`;
export const check = (path, label, hint = '', render = false) => html`
  <label class="option"><input type="checkbox" id="${path}" data-bind="${path}" ${render && html`data-render`} ${getPath(path) && html`checked`}>
    <span>${label}${hint && html`<small class="muted block">${hint}</small>`}</span></label>`;

export const button = (action, label, { id = '', kind = '', small = false, disabled = false, extra = '' } = {}) => html`
  <button type="button" class="btn ${kind && `btn-${kind}`} ${small ? 'btn-sm' : ''}" data-action="${action}" data-id="${id}" data-extra="${extra}" ${disabled && html`disabled`}>${label}</button>`;
export const linkButton = (url, label, kind = '', action = '') => safeUrl(url) && html`
  <a class="btn btn-sm ${kind && `btn-${kind}`}" ${action && html`data-action="${action}"`} href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
export const fileButton = file => file && button('download', `صفحات الكتاب ${file.pages ? `${file.pages} ` : ''}(PDF، ${formatSize(file.size)})`,
  { id: file.id, extra: `${file.parts}|${file.name}`, small: true, kind: 'outline' });
export const pill = (kind, text) => html`<span class="pill pill-${kind}">${text}</span>`;
const ICONS = {
  home: 'M4 4h6.5v7H4zM13.5 4H20v4.5h-6.5zM13.5 12H20v8h-6.5zM4 14.5h6.5V20H4z',
  courses: 'M12 6.5C10 5 7 4.5 3.5 4.8v13.4C7 18 10 18.5 12 20m0-13.5C14 5 17 4.5 20.5 4.8v13.4C17 18 14 18.5 12 20m0-13.5V20',
  lectures: 'M12 3.5a3 3 0 0 1 3 3V11a3 3 0 0 1-6 0V6.5a3 3 0 0 1 3-3zM5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v3.5M8.5 20.5h7',
  lessons: 'M3.5 5h17v11.5h-17zM9 20h6M12 16.5V20M10.5 8.3v4.4l3.8-2.2z',
  sheikhs: 'M12 13a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4M4.5 20.5c.6-3.8 3.4-5.6 7.5-5.6s6.9 1.8 7.5 5.6M7.9 7.6c2.5 1 5.7 1 8.2 0',
  essays: 'M13 4.5H5.5v15h13V11.5M9 15l.6-2.8 8.3-8.3 2.2 2.2-8.3 8.3z',
  accounts: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c.3-3.7 2.8-5.8 6.5-5.8s6.2 2.1 6.5 5.8M16 4.4a3.3 3.3 0 0 1 0 6.3M18 14.6c2.1.8 3.3 2.7 3.5 5.4',
  grades: 'M3.5 20.5h17M4.5 20.5v-6H9.5M9.5 20.5V6h5v14.5M14.5 10.5h5v10',
  contests: 'M8 4.5h8v5a4 4 0 0 1-8 0zM8 6H4.8c0 3 1.2 4.6 3.5 4.9M16 6h3.2c0 3-1.2 4.6-3.5 4.9M12 13.5V17M8.5 20.5h7M10 17h4v3.5h-4z',
  ads: 'M4 10v4h3.5L15 18.5v-13L7.5 10zM7.5 14l1.3 5.5h2.4M18 9.2a4 4 0 0 1 0 5.6',
  remind: 'M6.5 17v-6a5.5 5.5 0 0 1 11 0v6l1.5 1.5H5zM10 20.5a2.2 2.2 0 0 0 4 0',
  front: 'M3.5 4.5h17v15h-17zM3.5 9h17M9 9v10.5',
  people: 'M12 3.5l7 2.5v5.5c0 4.4-2.9 7.4-7 9-4.1-1.6-7-4.6-7-9V6zM9 11.8l2.2 2.2 3.8-4',
  settings: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 9.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6M8.5 19.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6',
  student: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  search: 'M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6M15.8 15.8l4.7 4.7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  lock: 'M6 10.5h12v9.5H6zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
  back: 'M5 12h14M13 6l6 6-6 6',
  open: 'M14.5 6l-6 6 6 6',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4.5V9H15',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  play: 'M8.5 5.5v13l10-6.5z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4',
  moon: 'M19.5 14.3A8 8 0 0 1 9.7 4.5a8 8 0 1 0 9.8 9.8z',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7',
  place: 'M12 21c4.2-4.6 6.5-8 6.5-11a6.5 6.5 0 0 0-13 0c0 3 2.3 6.4 6.5 11M12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6',
  asleep: 'M3 10.5c2.4 3 5.4 4.5 9 4.5s6.6-1.5 9-4.5M5.7 13.3l-1.7 2.5M12 15v3.2M18.3 13.3l1.7 2.5',
  dua: 'M18.7 14.9A7.9 7.9 0 1 1 9.6 4.4a6.5 6.5 0 0 0 9.1 10.5M16.8 3.6v5M14.3 6.1h5',
  broken: 'M12 20C6.5 16.2 3.5 13 3.5 9.3A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8.5 1.7C20.5 13 17.5 16.2 12 20M12 7.6l-2 3.4 3.5 2.2L11.5 17',
  heart: 'M12 20C6.5 16.2 3.5 13 3.5 9.3A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8.5 1.7C20.5 13 17.5 16.2 12 20',
  repent: 'M8.5 5L4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11H9',
  chained: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  user: 'M12 12.5a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4M4.5 20.5c.6-3.9 3.4-5.8 7.5-5.8s6.9 1.9 7.5 5.8'
};
export const icon = name => html`<svg class="icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
// حرف من الاسم في دائرة بارزة
export const avatar = name => html`<span class="avatar" aria-hidden="true">${[...name.trim().replace(/^(الشيخ|الدكتور|الأستاذ|د\.|أ\.)\s+/, '')][0] || '؟'}</span>`;
// شريط نسبة. العرض يُضبط من data-ring بعد العرض لأن سياسة الصفحة تمنع style داخل HTML
export const bar = pct => html`<span class="bar" data-ring="${pct}"></span>`;
export const loading = html`<p class="loading" role="status">جارٍ التحميل…</p>`;
export const muted = text => html`<p class="muted">${text}</p>`;
export const stat = (value, label) => html`<div class="stat-box"><div class="val">${value}</div><div class="lbl">${label}</div></div>`;

export const lectureCard = lec => html`
  <div class="sheikh-bio-box"><strong>${lec.sheikhName}</strong>
    ${lec.sheikhDegree && html`<br>${lec.sheikhDegree}`}
    ${lec.sheikhField && html`<br>المجال: ${lec.sheikhField}`}
    ${lec.sheikhBio && html`<br><small>${lec.sheikhBio}</small>`}</div>
  ${lec.topicSummary && html`<p>${lec.topicSummary}</p>`}
  ${lec.ibnQayyimIntent && html`<div class="ibn-qayyim-box"><strong>ماذا أراد الإمام ابن القيم؟</strong><br>${lec.ibnQayyimIntent}</div>`}`;

let toastTimer;
export function toast(message) {
  const t = $('toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 5000);
}

export function saveAs(name, content, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
