// الحالة المشتركة وعناصر الواجهة المتكررة.
import { formatSize, html, safeUrl } from './core.js';
import { defaultTexts } from './defaults.js';

export const $ = id => document.getElementById(id);

// app: بيانات من الخادم. ui: ما يكتبه المستخدم ويختاره.
export const app = { ready: false, site: null, session: null, keys: {}, data: {} };
export const ui = { tab: '', last: {}, preview: false, auth: { mode: '', email: '' }, register: { name: '', reminders: true, track: '' }, answers: {}, sections: {}, lessons: {}, lecture: null, ad: null,
  person: null, contest: null, book: null, grades: {}, remind: { session: '', text: null }, settings: null, front: null, list: { search: '', track: '', sort: 'name' } };

export const isOwner = () => Boolean(app.session?.role?.owner);
export const can = perm => isOwner() || Boolean(app.session?.role?.perms.some(p => p === perm || p === 'admin'));
export const isStaff = () => Boolean(app.session?.role);
export const siteUrl = () => location.origin + location.pathname;
export const texts = (site = app.site) => ({ ...defaultTexts, ...site?.texts });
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
export const linkButton = (url, label, kind = '') => safeUrl(url) && html`
  <a class="btn btn-sm ${kind && `btn-${kind}`}" href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
export const fileButton = file => file && button('download', `صفحات الكتاب ${file.pages ? `${file.pages} ` : ''}(PDF، ${formatSize(file.size)})`,
  { id: file.id, extra: `${file.parts}|${file.name}`, small: true, kind: 'outline' });
export const pill = (kind, text) => html`<span class="pill pill-${kind}">${text}</span>`;
const ICONS = {
  home: 'M3 11.5 12 4l9 7.5M5.5 9.8V20h13V9.8M10 20v-5.5h4V20',
  content: 'M12 6.5C10 5 7 4.5 3.5 4.8v13.4C7 18 10 18.5 12 20m0-13.5C14 5 17 4.5 20.5 4.8v13.4C17 18 14 18.5 12 20m0-13.5V20',
  students: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c.3-3.7 2.8-5.8 6.5-5.8s6.2 2.1 6.5 5.8M16 4.4a3.3 3.3 0 0 1 0 6.3M18 14.6c2.1.8 3.3 2.7 3.5 5.4',
  reach: 'M4 10v4h3.5L15 18.5v-13L7.5 10zM7.5 14l1.3 5.5h2.4M18 9.2a4 4 0 0 1 0 5.6',
  manage: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 9.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6M8.5 19.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6'
};
export const icon = name => html`<svg class="icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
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
