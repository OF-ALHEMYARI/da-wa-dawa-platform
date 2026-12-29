// الحالة المشتركة وعناصر الواجهة المتكررة.
import { formatSize, html, safeUrl } from './core.js';
import { defaultTexts } from './defaults.js';

export const $ = id => document.getElementById(id);

// app: بيانات من الخادم. ui: ما يكتبه المستخدم ويختاره.
export const app = { ready: false, site: null, session: null, keys: {}, data: {} };
export const ui = { tab: '', preview: false, register: { name: '', reminders: true }, answers: {}, sections: {}, lessons: {}, lecture: null, ad: null,
  person: null, grades: {}, remind: { session: '', text: null }, settings: null, front: null, accountSearch: '' };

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
export const fileButton = file => file && button('download', `صفحات الكتاب (PDF، ${formatSize(file.size)})`,
  { id: file.id, extra: `${file.parts}|${file.name}`, small: true, kind: 'outline' });
export const pill = (kind, text) => html`<span class="pill pill-${kind}">${text}</span>`;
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
