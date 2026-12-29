// يرسم صورة معاينة الرابط (assets/share.jpg) وأيقونة شاشة الجوال (assets/icon-180.png) من شعار المنصة وخطها.
// التشغيل: node tests/make-images.js ثم ارفع الصورتين. أعد تشغيله إذا تغيّر اسم المنصة أو مدة البرنامج.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { defaultTexts as t } from '../assets/defaults.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const file = (path, type) => `data:${type};base64,${readFileSync(new URL(`../assets/${path}`, import.meta.url)).toString('base64')}`;
const logo = file('logo.jpg', 'image/jpeg');
const star = readFileSync(new URL('../assets/style.css', import.meta.url), 'utf8').match(/--star: (url\("[^"]+"\))/)[1];
const css = `
  @font-face { font-family: Cairo; font-weight: 200 1000; src: url('${file('fonts/cairo-arabic-wght-normal.woff2', 'font/woff2')}'); unicode-range: U+600-6FF, U+FB50-FEFF; }
  @font-face { font-family: Cairo; font-weight: 200 1000; src: url('${file('fonts/cairo-latin-wght-normal.woff2', 'font/woff2')}'); unicode-range: U+20-FF, U+2013-2022; }
  @font-face { font-family: Amiri; font-weight: 700; src: url('${file('fonts/amiri-arabic-700-normal.woff2', 'font/woff2')}'); }
  * { box-sizing: border-box; margin: 0; } body { font-family: Cairo; direction: rtl; color: #f3f4f6; }
  .share { position: relative; width: 1200px; height: 630px; padding: 0 90px; display: flex; align-items: center; gap: 70px; overflow: hidden;
    background: radial-gradient(circle at 12% 20%, rgba(124, 45, 18, .55), transparent 55%), radial-gradient(circle at 92% 90%, rgba(212, 168, 75, .2), transparent 50%), #0f0c0b; }
  .share::before { content: ''; position: absolute; inset: 0; background: ${star}; opacity: .8; }
  .share > * { position: relative; } .share .text { flex: 1; }
  h1 { font-family: Amiri; font-size: 132px; line-height: 1.35; text-wrap: balance; } .name { color: #d4a84b; font-weight: 800; font-size: 36px; margin-bottom: 14px; } .info { font-size: 31px; color: #d6d3d1; margin-top: 22px; line-height: 1.6; }
  .share img { width: 330px; height: 330px; border-radius: 50%; border: 5px solid #d4a84b; box-shadow: 0 0 70px rgba(212, 168, 75, .4); }
  .icon { width: 180px; height: 180px; display: block; }`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const draw = async (body, selector, path, options = {}) => {
  await page.setContent(`<style>${css}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  await page.locator(selector).screenshot({ path: new URL(`../assets/${path}`, import.meta.url).pathname, ...options });
};
await draw(`<div class="share"><img src="${logo}"><div class="text"><p class="name">${t.title}</p><h1>${t.heading}</h1><p class="info">محاضرات حضورية ودروس أونلاين مع كتاب <span style="white-space:nowrap">«${t.bookTitle}»</span><br>${t.period}، ${t.bookPlace}</p></div></div>`, '.share', 'share.jpg', { type: 'jpeg', quality: 86 });
await draw(`<img class="icon" src="${logo}">`, '.icon', 'icon-180.png');
await browser.close();
