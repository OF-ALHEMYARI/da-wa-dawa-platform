// رحلة كاملة في متصفح حقيقي مع محاكي Firebase. التشغيل: npm run test:e2e
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const { PDFDocument } = await import('../assets/vendor/pdf-lib.js');

const SHOTS = new URL('./shots/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const path = req.url.split('?')[0].replace('/da-wa-dawa-platform/', '/').replace(/^\/$/, '/index.html');
  let body;
  try { body = readFileSync(new URL(`..${path}`, import.meta.url)); } catch { res.writeHead(404, { 'content-type': 'text/html' }).end(readFileSync(new URL('../404.html', import.meta.url))); return; }
  if (path === '/index.html') body = String(body).replace('connect-src ', 'connect-src http://127.0.0.1:9099 http://127.0.0.1:8080 ');
  if (path.endsWith('firebase-config.js')) body = "export const firebaseConfig = { apiKey: 'demo', projectId: 'demo-dawa', emulators: true };";
  res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/plain' }).end(body);
}).listen(5055);

const browser = await chromium.launch();
const problems = [];
const XSS = '"><img src=x onerror="window.PWN=1">';
async function person(uid, email, name, viewport = { width: 1200, height: 900 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, locale: 'ar' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(`${uid}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/403|permission/i.test(m.text()) && !(uid === 'em' && /400/.test(m.text()))) problems.push(`${uid}: ${m.text()}`); });
  page.on('dialog', d => (d.type() === 'prompt' ? d.accept(api.answer) : api.refuse ? d.dismiss() : d.accept()));
  await page.addInitScript(t => { window.testIdToken = t; }, JSON.stringify({ sub: uid, email, email_verified: true, name }));
  await page.goto('http://localhost:5055/');
  // ما يراه الشخص الآن: نافذة السجل، وإلا فنافذة الوحدة، وإلا فالصفحة
  const top = () => page.evaluate(() => (document.querySelector('#record.open') ? '#record' : document.querySelector('#window.open') ? '#window' : '#view'));
  const inTop = async selector => { const inside = page.locator(`${await top()} ${selector}`); return (await inside.count() ? inside : page.locator(selector)).first(); };
  const api = {
    page, inTop,
    act: async (a, id) => (await inTop(`[data-action="${a}"]${id === undefined ? '' : `[data-id="${id}"]`}`)).click(),
    open: (...segs) => segs.reduce((before, seg) => before.then(async () => (await inTop(`[data-action="open"][data-id^="${seg}"]`)).click()), Promise.resolve()),
    esc: () => page.keyboard.press('Escape'),
    // الجوال بلا قائمة جانبية، فيُفتح القسم من عنوانه
    tab: async id => {
      if (page.viewportSize().width > 1000 && await top() !== '#record') await page.click(`#nav [data-id="${id}"]`);
      else await page.evaluate(x => { location.hash = `#/${x}`; }, id);
      await page.waitForFunction(x => (x === 'home' ? !document.querySelector('.win.open') : document.querySelector('#window.open')?.dataset.key === x) && ![...document.querySelectorAll('.win.open, #view')].some(e => e.textContent.includes('جارٍ التحميل')), id);
    },
    nav: () => page.locator('#nav .nav-btn > span:not(.badge)').allInnerTexts(),
    fill: (path, v) => page.fill(`[id="${path}"]`, v),
    toast: text => page.waitForFunction(t => document.querySelector('#toast.show')?.textContent.includes(t), text).catch(async () => { throw new Error(`toast «${text}» ≠ «${await page.textContent('#toast')}»`); }),
    sees: async text => page.waitForFunction(t => (document.querySelector('#record.open') || document.querySelector('#window.open') || document.getElementById('view')).innerText.includes(t), text).catch(async () => { throw new Error(`«${text}» غير ظاهر: ${(await api.text()).slice(0, 500)}`); }),
    text: async () => page.innerText(await top()),
    shot: async name => {
      const over = await page.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll('.win.open .win-body')].map(e => e.scrollWidth - e.clientWidth)));
      if (over > 0) problems.push(`${name}: تجاوز أفقي ${over}`);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}${name}.png`, fullPage: !name.startsWith('phone') && await top() === '#view' });
    },
    login: async () => { await page.click('[data-action="auth"][data-id="in"]'); await page.click('[data-action="sign-in"]'); await page.waitForSelector('#userBox:not([hidden])', { state: 'attached' }); }
  };
  return api;
}
const MODULES = ['courses', 'lectures', 'lessons', 'sheikhs', 'essays', 'accounts', 'grades', 'contests', 'ads', 'remind', 'front', 'people', 'settings', 'student'];
const phone = { width: 375, height: 780 };

try {
  // الزائر: الكتاب والواجهة
  const guest = await person('guest', 'guest@test.com', 'زائر', phone);
  await guest.sees('تسجيل الدخول');
  assert.equal(await guest.page.isVisible('#nav'), false);
  await guest.sees('محاور البرنامج'); assert.equal(await guest.page.locator('.topic').count(), 5);
  await guest.shot('landing-phone'); await guest.act('toggle-theme'); await guest.shot('landing-light'); await guest.act('toggle-theme');
  await guest.page.waitForFunction(() => document.querySelectorAll('.sheet.turned').length === 1); // ينفتح وحده مرة
  await guest.act('book', '1'); await guest.act('book', '1');
  assert.equal(await guest.page.locator('.sheet.turned').count(), 3);
  await guest.page.waitForTimeout(1000);
  await guest.shot('landing-phone-open');
  // البطاقة تنقلب من الداء إلى الدواء، واختيار خطوة يعرض شاشتها
  const card = guest.page.locator('.flip').nth(1); await card.click(); assert.equal(await card.getAttribute('aria-pressed'), 'true'); await card.click(); assert.equal(await card.getAttribute('aria-pressed'), 'false');
  await guest.act('how', '3'); assert.equal(await guest.page.locator('.screen.on').getAttribute('data-screen'), '3'); assert.equal(await guest.page.locator('.step.on').count(), 1);
  await guest.page.waitForTimeout(1200); await guest.shot('phone-landing-how'); await guest.page.evaluate(() => scrollTo(0, 0));

  await guest.page.click('.site-footer a'); await guest.page.waitForSelector('.legal h1'); assert.equal(await guest.page.evaluate(() => document.fonts.ready.then(() => document.styleSheets.length)), 1);
  await guest.shot('privacy'); await guest.page.click('.legal .btn'); await guest.sees('تسجيل الدخول');

  // ملف قديم في المتصفح بعد التحديث: تُجلب الملفات من جديد. وإن بقي الخلل ظهرت رسالة واضحة. والرابط الخاطئ له صفحة
  const raw = await browser.newPage({ viewport: phone });
  let stale = 1;
  await raw.route('**/assets/core.js', route => (stale-- > 0 ? route.fulfill({ contentType: 'text/javascript', body: 'export const old = 1;' }) : route.continue()));
  await raw.goto('http://localhost:5055/'); await raw.waitForSelector('.topic', { timeout: 8000 });
  stale = 99; await raw.reload(); await raw.waitForSelector('text=تعذر فتح المنصة', { timeout: 8000 });
  stale = 0; await raw.click('#view button'); await raw.waitForSelector('.topic', { timeout: 8000 });
  await raw.goto('http://localhost:5055/da-wa-dawa-platform/x/y'); await raw.waitForSelector('text=الصفحة غير موجودة'); await raw.screenshot({ path: `${SHOTS}phone-404.png` }); await raw.close();

  // المالك: التهيئة عند أول دخول
  const owner = await person('owner', 'owner@test.com', 'عمر');
  await owner.login();
  await owner.sees('لا شيء ينتظرك');
  assert.deepEqual(await owner.nav(), ['الداشبورد', 'الدورات', 'المحاضرات الحضورية', 'الدروس الأونلاين', 'المشائخ', 'التصحيح', 'الطلاب', 'الترتيب', 'المسابقات', 'الإعلانات', 'التذكير', 'الواجهة', 'الصلاحيات', 'الإعدادات', 'معاينة الطالب']);
  assert.equal(await owner.page.locator('.tile').count(), 14); await owner.shot('home'); await owner.tab('people');
  for (const [name, email, perm] of [['الشيخ خالد', 'Sheikh@test.com', 'شيخ'], ['الإعلامي', 'media@test.com', 'إعلامي'], ['المشرف', 'admin@test.com', 'مشرف المحتوى']]) {
    await owner.open('person-form:new'); await owner.fill('person.name', name); await owner.fill('person.email', email);
    await owner.page.selectOption('[id="person.preset"]', perm);
    await owner.act('save-person'); await owner.toast('حُفظت الصلاحيات'); await owner.sees(email.toLowerCase());
  }
  await owner.shot('people');

  // الطالب: تسجيل وصفحة مخفية
  const student = await person('st1', 'st1@test.com', 'زيد', phone);
  await student.login();
  await student.sees('خطوة واحدة'); await student.shot('register-phone');
  await student.fill('register.name', `زيد ${XSS}`);
  await student.act('register'); await student.toast('اختر مسارك'); await student.page.check('#track_both'); await student.act('register');
  await student.sees('تم تسجيلك'); assert(!(await student.text()).includes('الدعاء سلاح'));
  assert.equal(await student.page.isVisible('#nav'), false);

  // التسجيل بالإيميل: أخطاء واضحة، ثم تفعيل، ثم استعادة كلمة المرور
  const mail = await person('em', 'unused@test.com', 'x', phone);
  const outbox = async type => (await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-dawa/oobCodes')).json()).oobCodes.filter(c => c.requestType === type).at(-1);
  const submit = async (email, password) => { await mail.fill('auth.email', email); if (password !== undefined) await mail.fill('authPassword', password); await mail.page.keyboard.press('Enter'); };
  const error = text => mail.page.waitForFunction(t => document.querySelector('.form-error')?.textContent.includes(t), text);
  await mail.act('auth', 'up'); await mail.shot('auth-up-phone');
  await submit('mail', 'password1'); await error('إيميلاً صحيحاً'); await submit('Mail@test.com', '123'); await error('8 أحرف');
  await mail.act('show-password'); assert.equal(await mail.page.getAttribute('#authPassword', 'type'), 'text');
  await submit('Mail@test.com', 'password1'); await mail.sees('فعّل إيميلك'); await mail.sees('mail@test.com'); await mail.shot('auth-verify-phone');
  await mail.act('check-verified'); await mail.toast('لم يُفعّل بعد'); await mail.page.reload(); await mail.sees('فعّل إيميلك');
  await fetch((await outbox('VERIFY_EMAIL')).oobLink); await mail.act('check-verified'); await mail.sees('خطوة واحدة');
  await mail.act('sign-out'); await mail.act('auth', 'in'); await mail.shot('auth-in-phone');
  await submit('mail@test.com', 'wrong-pass'); await error('غير صحيحة');
  await mail.act('auth', 'reset'); assert.equal(await mail.page.inputValue('[id="auth.email"]'), 'mail@test.com'); await submit('mail@test.com'); await mail.sees('راجع إيميلك');
  await fetch(`${(await outbox('PASSWORD_RESET')).oobLink}&newPassword=password2`);
  await mail.act('auth', 'in'); await submit('mail@test.com', 'password1'); await error('غير صحيحة'); await submit('mail@test.com', 'password2'); await mail.sees('خطوة واحدة');
  await mail.act('sign-out'); await mail.act('auth', 'up'); await submit('mail@test.com', 'password3'); await error('مسجل من قبل');
  await mail.page.context().close();

  // الشيخ: محاضرة مع صفحات من الكتاب
  const sheikh = await person('sh', 'sheikh@test.com', 'خالد');
  await sheikh.login(); await sheikh.sees('لا شيء ينتظرك');
  assert.deepEqual(await sheikh.nav(), ['الداشبورد', 'محاضراتي', 'التصحيح', 'معاينة الطالب']); await sheikh.tab('lectures'); await sheikh.sees('لم تضف محاضرات بعد');
  await sheikh.open('lecture-form:new');
  await sheikh.fill('lecture.title', 'لكل داء دواء'); await sheikh.fill('lecture.sheikhName', `خالد ${XSS}`);
  await sheikh.fill('lecture.date', '2027-01-11'); await sheikh.fill('lecture.time', '20:00');
  await sheikh.fill('lecture.questions.0.text', 'ما أول العلاج؟');
  await sheikh.fill('lecture.questions.0.options.0', 'الغفلة'); await sheikh.fill('lecture.questions.0.options.2', 'صدق اللجوء');
  await sheikh.act('save-lecture'); // الخيار الصحيح المحدد هو الأول
  await sheikh.toast('وصلت المحاضرة'); await sheikh.sees('وصلت إلى الإدارة'); await sheikh.open('lecture-form:');
  await sheikh.page.check('#correct_0_1');
  await sheikh.act('add-question');
  assert.equal(await sheikh.page.inputValue('[id="lecture.title"]'), 'لكل داء دواء');
  await sheikh.page.selectOption('[id="lecture.questions.1.type"]', 'essay');
  await sheikh.fill('lecture.questions.1.text', 'اشرح حسن الظن'); await sheikh.fill('lecture.questions.1.modelAnswer', 'MODEL_SECRET');
  const pdf = await PDFDocument.create();
  for (let i = 1; i <= 12; i++) pdf.addPage([300 + i, 400]).drawText(`p${i}`);
  await sheikh.page.setInputFiles('[id="lecture.pdf"]', { name: 'book.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
  await sheikh.fill('lecture.from', '3'); await sheikh.fill('lecture.to', '5');
  await sheikh.act('upload-file'); await sheikh.toast('رُفعت الصفحات');
  await sheikh.shot('sheikh-form');
  await sheikh.act('save-lecture'); await sheikh.toast('وصلت المحاضرة');

  // المشرف: ينشر ولا يرى الحسابات
  const admin = await person('ad', 'admin@test.com', 'مشرف');
  await admin.login(); await admin.sees('محاضرات تنتظر النشر');
  assert.deepEqual(await admin.nav(), ['الداشبورد', 'الدورات', 'المحاضرات الحضورية', 'الدروس الأونلاين', 'المشائخ', 'معاينة الطالب']);
  await admin.act('tab', 'lectures'); await admin.sees('تنتظر النشر (1)'); await admin.open('lecture:'); await admin.act('publish-lecture'); await admin.toast('نُشرت'); await admin.sees('منشورة للطلاب'); await admin.shot('lecture');
  // ما لا يملك صلاحيته لا يُفتح بعنوانه ولا يُحمّل
  await admin.page.goto('http://localhost:5055/#/accounts/student:x'); await admin.sees('ينتظرك الآن'); assert.equal(await admin.page.locator('.win.open').count(), 0);
  await admin.tab('lessons'); await admin.open('lesson:on-1-1');
  await admin.fill('lesson.url', 'javascript:alert(1)'); await admin.act('save-lesson'); await admin.toast('https://');
  await admin.fill('lesson.url', 'https://zoom.us/j/1'); await admin.act('save-lesson'); await admin.toast('حُفظ الدرس'); await admin.sees('بلا صفحات');
  await admin.open('lesson:new.1'); assert.equal(await admin.page.inputValue('[id="lesson.sectionId"]'), '1'); await admin.fill('lesson.title', 'درس مسودة'); await admin.page.check('[id="lesson.hidden"]'); await admin.act('save-lesson'); await admin.sees('درس مسودة');
  // توزيع الكتاب: ملف واحد، ولكل درس صفحاته
  const book = await PDFDocument.create(); for (let i = 1; i <= 640; i++) book.addPage([i, 400]);
  await admin.open('book'); await admin.act('share-book'); await admin.toast('اختر ملف الكتاب');
  await admin.page.setInputFiles('#bookFile', { name: 'book.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await book.save()) });
  assert.equal(await admin.page.textContent('#record .file-name'), 'book.pdf'); assert.equal(await admin.page.locator('.book-row').count(), 13); await admin.shot('book');
  await admin.fill('book.pages.on-1-2', 'صفحة'); await admin.act('share-book'); await admin.toast('غير مفهومة'); await admin.fill('book.pages.on-1-2', '26-36');
  await admin.fill('book.pages.on-5-2', '600'); await admin.act('share-book'); await admin.toast('خارج الملف'); await admin.fill('book.pages.on-5-2', '6-8، 549');
  await admin.act('share-book'); await admin.toast('رُفعت صفحات الدروس: 12'); await admin.sees('مكتمل'); await admin.sees('36-50، 86-98'); await admin.shot('lessons');
  await admin.open('lesson:on-1-3'); const [cut] = await Promise.all([admin.page.waitForEvent('download'), admin.act('download')]);
  const cutPages = (await PDFDocument.load(readFileSync(await cut.path()))).getPages().map(p => p.getWidth() - 73);
  assert.deepEqual([cutPages.length, cutPages[0], cutPages[14], cutPages[15], cutPages.at(-1)], [28, 36, 50, 86, 98]);
  await admin.esc(); await admin.tab('student'); assert(!(await admin.page.textContent('#window')).includes('درس مسودة'));
  await admin.tab('lessons'); await admin.page.click('.row:has-text("درس مسودة") .row-open'); await admin.act('delete-lesson'); await admin.toast('حُذف الدرس'); assert(!(await admin.text()).includes('درس مسودة'));

  // تعديل محاضرة منشورة يصل دون إخفائها. والإغلاق قبل الحفظ يسأل، وزر الرجوع يغلق النافذة العليا وحدها
  await admin.tab('lectures'); await admin.open('lecture:', 'lecture-form:'); await admin.sees('هذه المحاضرة منشورة'); await admin.fill('lecture.time', '21:30');
  admin.refuse = true; await admin.esc(); await admin.page.waitForTimeout(300); assert.equal(await admin.page.inputValue('[id="lecture.time"]'), '21:30'); admin.refuse = false;
  await admin.act('save-lecture'); await admin.toast('ظهر للطلاب'); await admin.sees('ظاهرة'); await admin.sees('21:30');
  await admin.open('lecture-form:'); await admin.fill('lecture.time', '05:00'); await admin.esc(); await admin.sees('منشورة للطلاب'); await admin.open('lecture-form:'); assert.equal(await admin.page.inputValue('[id="lecture.time"]'), '21:30');
  await admin.page.goBack(); await admin.sees('منشورة للطلاب'); await admin.page.goBack(); await admin.page.waitForSelector('#record:not(.open)', { state: 'attached' }); await admin.sees('المحاضرات الحضورية');
  await admin.page.goForward(); await admin.sees('منشورة للطلاب'); await admin.page.reload(); await admin.sees('منشورة للطلاب'); await admin.esc(); await admin.esc(); await admin.sees('ينتظرك الآن');

  // الدورات: إضافة وترتيب وحذف. وحفظ عنوان الدورة لا يمس دروسها، ومحاضرة في دورة غير مفتوحة لا تُعرض كأنها ظاهرة
  await admin.tab('courses'); await admin.shot('courses'); await admin.open('course-form:new'); await admin.act('save-section'); await admin.toast('اكتب عنوان'); await admin.fill('course.title', `دورة إضافية ${XSS}`); await admin.act('save-section'); await admin.toast('أُضيفت الدورة');
  await admin.sees('الدورة 6 من 6'); await admin.act('section-up'); await admin.toast('رُفعت الدورة'); await admin.sees('الدورة 5 من 6');
  await admin.open('course-form:'); await admin.act('delete-section'); await admin.toast('حُذفت الدورة'); assert.equal(await admin.page.locator('.course-card').count(), 5); assert.equal(await admin.page.locator('#record.open').count(), 0);
  await admin.open('course:1'); await admin.shot('course'); await admin.open('course-form:1'); await admin.act('delete-section'); await admin.toast('في هذه الدورة محاضرات');
  await admin.page.selectOption('[id="course.state"]', 'soon'); await admin.act('save-section'); await admin.toast('حُفظت الدورة'); await admin.sees('تظهر عند فتح الدورة'); await admin.sees('الدعاء سلاح');
  await admin.act('set-state', '1'); await admin.toast('فُتحت الدورة للطلاب'); await admin.sees('ظاهرة'); await admin.esc();
  await admin.open('course:3', 'lecture-form:new.3'); assert.equal(await admin.page.inputValue('[id="lecture.sectionId"]'), '3'); await admin.esc(); await admin.esc();

  // المشائخ: يُجمعون من المحاضرات، ويصل تعديل بيانات الشيخ إلى محاضراته
  await admin.tab('sheikhs'); assert.equal(await admin.page.locator('.sheikh-card').count(), 1);
  await admin.open('sheikh-form:new'); await admin.fill('sheikh.name', 'الشيخ سالم'); await admin.fill('sheikh.degree', 'ماجستير في الفقه'); await admin.act('save-sheikh'); await admin.toast('حُفظت بيانات الشيخ'); await admin.sees('ماجستير في الفقه');
  await admin.open('lecture-form:new~'); assert.equal(await admin.page.inputValue('[id="lecture.sheikhName"]'), 'الشيخ سالم'); assert.equal(await admin.page.inputValue('[id="lecture.sheikhDegree"]'), 'ماجستير في الفقه');
  await admin.page.selectOption('#pickSheikh', { index: 2 }); assert((await admin.page.inputValue('[id="lecture.sheikhName"]')).startsWith('خالد')); await admin.esc(); await admin.esc();
  await admin.page.click('.sheikh-card:has-text("خالد")'); await admin.open('sheikh-form:'); await admin.fill('sheikh.name', 'الشيخ سالم'); await admin.act('save-sheikh'); await admin.toast('يوجد شيخ بهذا الاسم');
  await admin.fill('sheikh.name', `خالد العمري ${XSS}`); await admin.fill('sheikh.degree', 'دكتوراه في العقيدة'); await admin.act('save-sheikh'); await admin.toast('حُفظت بيانات الشيخ'); await admin.sees('خالد العمري'); await admin.sees('لكل داء دواء'); await admin.shot('sheikh');
  await admin.esc(); assert.equal(await admin.page.locator('.sheikh-card').count(), 2); await admin.page.click('.sheikh-card:has-text("سالم")'); await admin.act('delete-sheikh'); await admin.toast('حُذف من الدليل'); assert.equal(await admin.page.locator('.sheikh-card').count(), 1);
  // البحث يفتح السجل مباشرة
  await admin.act('search'); await admin.page.keyboard.type('لكل داء'); await admin.sees('محاضرة، خالد العمري'); await admin.page.keyboard.press('Enter'); await admin.sees('دكتوراه في العقيدة'); assert.match(admin.page.url(), /#\/lectures\/lecture/); await admin.esc();

  // الإعلامي: صورة كبيرة تُضغط وتظهر للزائر
  const media = await person('md', 'media@test.com', 'إعلامي');
  await media.login(); assert.deepEqual(await media.nav(), ['الداشبورد', 'الإعلانات', 'معاينة الطالب']); await media.act('open', 'new'); await media.open('ad-form:new');
  const png = await media.page.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1500; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 2400, 1500); g.addColorStop(0, '#7c2d12'); g.addColorStop(1, '#d4a84b'); x.fillStyle = g; x.fillRect(0, 0, 2400, 1500); x.fillStyle = '#fff'; x.font = '160px sans-serif'; x.fillText('11 يناير', 900, 800); return c.toDataURL().split(',')[1]; });
  await media.fill('ad.title', `انطلاق البرنامج ${XSS}`); await media.fill('ad.text', 'اللقاء الأول 11 يناير');
  await media.page.setInputFiles('#adImage', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await media.page.waitForSelector('.ad-preview'); assert.equal(await media.page.inputValue('[id="ad.text"]'), 'اللقاء الأول 11 يناير');
  await media.act('save-ad'); await media.toast('نُشر الإعلان'); await media.tab('ads'); await media.sees('انطلاق'); await media.shot('ads-tab');
  await guest.page.reload(); await guest.sees('انطلاق البرنامج'); await guest.page.waitForSelector('.ad img[src^="data:image/jpeg"]');
  await guest.shot('landing-phone-ads');
  await media.act('toggle-ad'); await media.toast('أُخفي'); await guest.page.reload(); await guest.sees('الدخول'); assert(!(await guest.text()).includes('انطلاق'));
  await media.act('toggle-ad'); await media.toast('ظهر');

  // المالك: نصوص الواجهة والشعار، مع معاينة قبل الحفظ
  await owner.tab('front'); await owner.page.click('#front_hero > summary'); await owner.page.click('#front_pairs > summary'); await owner.fill('front.ill1', 'داء مجرَّب'); assert((await owner.page.innerText('#frontPreview')).includes('داء مجرَّب')); await owner.fill('front.heading', `عنوان جديد ${XSS}`); await owner.fill('front.verse', ''); await owner.fill('front.title', 'منصة الاختبار');
  assert((await owner.page.innerText('#frontPreview')).includes('عنوان جديد')); assert.equal(await owner.page.locator('#frontPreview .verse').count(), 0);
  await owner.page.setInputFiles('#logoFile', { name: 'l.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await owner.page.waitForSelector('#frontPreview .brand-logo[src^="data:image/jpeg"]'); await owner.shot('front');
  await guest.page.reload(); await guest.sees('لكل داءٍ دواء');
  await owner.act('save-front'); await owner.toast('حُفظت الواجهة'); assert.equal(await owner.page.textContent('#brandTitle'), 'منصة الاختبار');
  await guest.page.reload(); await guest.sees('عنوان جديد'); assert.equal(await guest.page.title(), 'منصة الاختبار | برنامج الداء والدواء');
  assert(await guest.page.locator('#brandLogo[src^="data:image/jpeg"]').count()); assert.equal(await guest.page.locator('.verse').count(), 0);
  // لا يُحفظ إلا ما تغيّر، والنص القديم المحفوظ يحل محله الجديد
  const siteDoc = await (await fetch('http://127.0.0.1:8080/v1/projects/demo-dawa/databases/(default)/documents/public/site', { headers: { authorization: 'Bearer owner' } })).json();
  assert.deepEqual(Object.keys(siteDoc.fields.texts.mapValue.fields).sort(), ['heading', 'ill1', 'title', 'verse']);
  await owner.page.click('#front_book > summary'); await owner.page.uncheck('[id="front.showBook"]'); await owner.act('save-front'); await owner.toast('حُفظت الواجهة'); await guest.page.reload(); await guest.sees('عنوان جديد');
  assert.equal(await guest.page.locator('#book').count(), 0); await guest.shot('landing-phone-nobook');
  await owner.page.check('[id="front.showBook"]'); await owner.act('save-front'); await owner.toast('حُفظت الواجهة'); await guest.page.reload(); await guest.page.waitForSelector('#book');

  // المالك: إظهار صفحة الطلاب والتذكير
  await owner.tab('settings'); await owner.page.check('[id="settings.portalOpen"]'); await owner.fill('settings.whatsappUrl', 'https://chat.whatsapp.com/abc');
  await owner.act('save-settings'); await owner.toast('حُفظت الإعدادات');
  await owner.page.reload(); await owner.sees('صفحة الطلاب ظاهرة'); await owner.tab('home'); await owner.sees('إرسال تذكير');
  await owner.tab('remind');
  const wa = await owner.page.getAttribute('#waLink', 'href'); assert(decodeURIComponent(wa).includes('لكل داء دواء') && wa.startsWith('https://wa.me/?text='));
  assert((await owner.page.getAttribute('[data-mail="0"]', 'href')).includes('bcc=st1%40test.com'));
  // الرابط يتبع النص أثناء الكتابة، والنقرة الأولى بعد الكتابة تعمل
  await owner.page.click('[id="remind.text"]'); await owner.page.keyboard.press('Control+End'); await owner.page.keyboard.type(' نص مضاف');
  assert.equal(await owner.page.evaluate(() => document.activeElement.id), 'remind.text');
  await owner.page.context().route('https://wa.me/**', r => r.fulfill({ body: 'wa' }));
  const [waPage] = await Promise.all([owner.page.context().waitForEvent('page'), owner.page.click('#waLink')]);
  await waPage.waitForLoadState(); assert(decodeURIComponent(waPage.url()).includes('نص مضاف')); await waPage.close();
  await owner.act('publish-notice'); await owner.toast('ظهر التنبيه'); await owner.shot('remind');

  // الطالب: يجيب، ويحمّل الصفحات، ولا تصله الإجابات قبل الإرسال
  const seen = [];
  student.page.on('response', async r => { if (r.url().includes(':8080')) seen.push(await r.text().catch(() => '')); });
  await student.page.reload(); await student.sees('يبدأ المسار الأونلاين'); await student.sees('وأنت في المحاضرة 1');
  await student.act('go-to'); await student.sees('تظهر الأسئلة عند بداية المحاضرة'); assert.equal(await student.page.locator('[id^="lec_"] textarea').count(), 0);
  // بدأت المحاضرة ثم الدرس الأول، وما بعدهما لم يحن موعده
  await admin.tab('lectures'); await admin.open('lecture:', 'lecture-form:'); await admin.fill('lecture.date', '2026-01-11'); await admin.act('save-lecture'); await admin.toast('ظهر للطلاب'); await admin.esc();
  await admin.tab('lessons'); await admin.open('lesson:on-1-1'); await admin.fill('lesson.date', '2026-01-14'); await admin.act('save-lesson'); await admin.toast('حُفظ الدرس');
  // الدروس بالترتيب: المغلق يظهر عنوانه فقط، ويُظهر إشعاراً عند الضغط أو الاختيار
  await student.page.reload(); await student.sees('الدرس مغلق حتى تكمل «لكل داء دواء»'); await student.shot('student-phone');
  assert.equal(await student.page.locator('.step-locked').count(), 4); assert.equal(await student.page.locator('.lesson').count(), 0);
  await student.act('locked', 'on-1-1'); await student.toast('الدرس مغلق حتى تكمل «لكل داء دواء»');
  await student.page.selectOption('#pickStep', 'lesson_on-1-3'); await student.toast('الدرس مغلق حتى تكمل «الدعاء والقدر'); assert.equal(await student.page.inputValue('#pickStep'), '');
  assert(!seen.join().includes('correctIndex') && !seen.join().includes('MODEL_SECRET'));
  await student.act('go-to');
  const [download] = await Promise.all([student.page.waitForEvent('download'), student.page.click('[id^="lec_"] [data-action="download"]')]);
  const got = await PDFDocument.load(readFileSync(await download.path()));
  assert.deepEqual(got.getPages().map(p => p.getWidth()), [303, 304, 305]);
  await student.act('submit-answers'); await student.toast('أجب عن السؤال 1');
  await student.page.click('.option:has-text("الغفلة")'); await student.page.fill('[id^="lec_"] textarea', `إجابتي ${XSS}`);
  await student.page.reload(); await student.act('go-to'); assert((await student.page.inputValue('[id^="lec_"] textarea')).startsWith('إجابتي')); // المسودة محفوظة
  await student.shot('student-phone-questions');
  await student.act('submit-answers'); await student.toast('وصلت إجاباتك'); await student.sees('الصحيح: صدق اللجوء');
  // الدرس الأونلاين: لا يكتمل قبل فتحه ومرور المدة، ثم يُفتح ما بعده
  assert.equal(await student.page.locator('.step-locked').count(), 3); await student.shot('student-phone-open');
  await student.act('finish-step', 'on-1-1'); await student.toast('افتح الدرس أولاً');
  await student.page.context().route('https://zoom.us/**', r => r.fulfill({ body: 'zoom' }));
  const [zoom] = await Promise.all([student.page.context().waitForEvent('page'), student.act('open-lesson')]); await zoom.close();
  await student.sees('يُفتح الإكمال بعد 16 دقيقة'); await student.act('finish-step', 'on-1-1'); await student.toast('يُفتح الإكمال بعد');
  await owner.tab('settings'); await owner.fill('settings.lessonMinutes', '0'); await owner.act('save-settings'); await owner.toast('حُفظت الإعدادات');
  await student.page.reload(); await student.sees('أين وصل المسار؟'); await student.act('finish-step', 'on-1-1'); await student.toast('المفتوح لك الآن: «الدعاء والقدر'); await student.sees('أكملته ✓');
  assert.equal(await student.page.locator('.step-locked').count(), 2); await student.act('finish-step', 'on-1-2'); await student.toast('يبدأ الدرس'); await student.shot('student-phone-next');
  await student.page.selectOption('#myTrack', 'online'); await student.toast('مسارك الآن: أونلاين'); await student.sees('25%'); assert(!(await student.page.textContent('#view')).includes('صدق اللجوء')); await student.shot('student-phone-online');
  await student.page.selectOption('#myTrack', 'both'); await student.toast('مسارك الآن: حضوري وأونلاين');

  // التصحيح بلا أسماء ثم الاعتماد
  await sheikh.tab('essays'); await sheikh.act('refresh'); await sheikh.sees('إجابتي'); assert(!(await sheikh.text()).includes('زيد'));
  await sheikh.act('grade-essay'); await sheikh.toast('بين 0 و 100');
  await sheikh.page.fill('.input-num', '80'); await sheikh.act('grade-essay'); await sheikh.toast('حُفظت الدرجة'); await sheikh.shot('essays');
  await student.page.reload(); await student.sees('أين وصل المسار؟'); assert(!(await student.page.textContent('#view')).includes('درجتك: 80%'));
  await owner.tab('essays'); await owner.act('refresh'); await owner.sees('إجابتي'); await owner.shot('approve'); await owner.act('approve-essay'); await owner.toast('اعتُمدت'); await owner.tab('grades');
  // حضوري (0+80)/2=40، أونلاين 1/4=25، القسم 40×70%+25×30%=35.5، العام 7.1
  await owner.sees('35.5%'); await owner.sees('7.1%'); await owner.shot('grades');
  await student.page.reload(); await student.sees('7.1%');
  assert((await student.page.textContent('#view')).includes('درجتك: 80%'));

  // تصحيح درجة معتمدة: تعود إلى الشيخ وتُسحب من الطالب ثم تُعتمد من جديد
  await owner.tab('essays'); await owner.page.locator('[id^="ins_"]').last().locator('summary').click(); await owner.act('return-essay'); await owner.toast('أُعيدت الإجابة');
  await student.page.reload(); await student.sees('أين وصل المسار؟'); assert(!(await student.page.textContent('#view')).includes('درجتك: 80%'));
  await sheikh.act('refresh'); await sheikh.page.waitForFunction(() => !document.getElementById('window').innerText.includes('80%، تنتظر الإدارة')); await sheikh.page.fill('.input-num', '100'); await sheikh.act('grade-essay'); await sheikh.toast('حُفظت الدرجة');
  await owner.act('refresh'); await owner.sees('اعتمادك (1)'); await owner.act('approve-essay'); await owner.toast('اعتُمدت');
  await student.page.reload(); await student.sees('أين وصل المسار؟'); assert((await student.page.textContent('#view')).includes('درجتك: 100%'));

  // الدخول والوقت: دخول واحد مهما حدّث الصفحة، ثم دخول ثانٍ ووقت بعد انقطاع
  const store = async (path, init) => (await fetch(`http://127.0.0.1:8080/v1/projects/demo-dawa/databases/(default)/documents/${path}`, { ...init, headers: { authorization: 'Bearer owner', 'content-type': 'application/json' } })).json();
  const visits = async () => { const [doc] = (await store('activity')).documents; const [day] = Object.values(doc.fields.days.mapValue.fields); const f = day.mapValue.fields; return { doc, n: +f.n.integerValue, m: +f.m.integerValue }; };
  const seen1 = await visits(); assert.deepEqual([seen1.n, seen1.m], [1, 0]);
  await store(seen1.doc.name.split('/documents/')[1] + '?updateMask.fieldPaths=last', { method: 'PATCH', body: JSON.stringify({ fields: { last: { timestampValue: new Date(Date.now() - 40 * 6e4).toISOString() } } }) });
  await student.page.evaluate(id => localStorage.setItem(`time_${id}`, String(7.5 * 6e4)), seen1.doc.name.split('/').at(-1));
  await student.page.reload(); await student.sees('أين وصل المسار؟'); await student.page.waitForTimeout(800);
  const seen2 = await visits(); assert.deepEqual([seen2.n, seen2.m], [2, 7]);

  // المسابقات: أولويات يحددها، ثم إعلان الفائزين في صفحة الطالب
  await owner.tab('contests'); await owner.open('contest-form:new'); await owner.act('save-contest'); await owner.toast('اكتب اسم المسابقة');
  await owner.fill('contest.title', `مسابقة الأسبوع ${XSS}`); await owner.fill('contest.note', 'الجائزة كتاب'); await owner.act('criterion-up', 'days');
  assert((await owner.page.locator('#record .list-row').first().innerText()).includes('أيام الدخول')); await owner.shot('contest-form');
  await owner.act('save-contest'); await owner.toast('حُفظت المسابقة'); await owner.sees('زيد');
  await student.page.reload(); await student.sees('مسابقة الأسبوع'); await student.sees('الجائزة كتاب'); assert(!(await student.text()).includes('الفائزون'));
  await owner.act('announce-winners'); await owner.toast('أُعلن الفائزون'); await owner.sees('الفائزون المعلنون'); await owner.shot('contests');
  await student.page.reload(); await student.sees('🥇 زيد'); await student.shot('student-phone-contest');
  await owner.open('contest-form:'); await owner.act('save-contest'); await owner.toast('حُفظت المسابقة'); await owner.sees('الفائزون المعلنون');
  await owner.act('cancel-winners'); await owner.toast('أُلغي الإعلان'); await owner.act('delete-contest'); await owner.toast('حُذفت المسابقة'); await owner.sees('لا توجد مسابقات بعد');

  // سحب القاعدة: المالك وحده
  await owner.tab('accounts'); await owner.act('refresh'); await owner.page.waitForTimeout(400); await owner.sees('آخر دخول اليوم');
  await owner.page.click('[id="list.search"]'); await owner.page.keyboard.type('غير موجود'); await owner.sees('لا توجد نتائج');
  await owner.fill('list.search', 'ST1@'); await owner.sees('زيد'); await owner.fill('list.search', '');
  await owner.page.selectOption('[id="list.track"]', 'online'); await owner.sees('لا توجد نتائج'); await owner.page.selectOption('[id="list.track"]', ''); await owner.sees('آخر دخول اليوم');
  await owner.open('student:'); await owner.sees('لكل داء دواء'); await owner.sees('st1@test.com'); await owner.sees('مرات الدخول'); await owner.sees('7 د'); await owner.sees('يقف هنا'); await owner.shot('accounts');
  // الإدارة تُكمل الدرس عن الطالب أو تلغيه، ويصل ذلك إلى صفحته
  await owner.act('set-step', 'on-1-2'); await owner.toast('حُسب الدرس مكتملاً'); await student.page.reload(); await student.sees('وأنت في الدرس 3'); await owner.act('set-step', 'on-1-2'); await owner.toast('أُلغي الإكمال'); await student.page.reload(); await student.sees('وأنت في الدرس 2');
  owner.answer = 'زيد بن ثابت'; await owner.act('rename-student'); await owner.toast('عُدّل الاسم'); await owner.sees('زيد بن ثابت'); await owner.esc();
  const [csv] = await Promise.all([owner.page.waitForEvent('download'), owner.act('export-csv')]);
  assert(readFileSync(await csv.path(), 'utf8').includes('st1@test.com'));
  await owner.tab('settings'); const [json] = await Promise.all([owner.page.waitForEvent('download'), owner.act('export-all')]);
  const dump = JSON.parse(readFileSync(await json.path(), 'utf8'));
  assert.equal(dump.accounts[0].email, 'st1@test.com'); assert.equal(dump.essays.length, 1);
  await owner.act('search'); await owner.page.keyboard.type('زيد'); await owner.sees('طالب'); await owner.page.keyboard.press('Enter'); await owner.sees('سجل الدخول');
  await owner.act('toggle-student'); await owner.toast('أُوقف'); await student.page.reload(); await student.sees('حسابك موقوف');
  await owner.act('delete-student'); await owner.toast('حُذف الحساب');

  // صلاحيات كاملة: يضيف أشخاصاً بطلب ينتظر المالك، ولا يرى الحسابات ولا يزيل أحداً
  await owner.tab('people'); await owner.open('person-form:new'); await owner.fill('person.name', 'المساعد'); await owner.fill('person.email', 'helper@test.com');
  assert.equal(await owner.page.locator('.perms input:checked').count(), await owner.page.locator('.perms input').count()); await owner.shot('person-form');
  await owner.act('save-person'); await owner.toast('حُفظت الصلاحيات'); await owner.sees('helper@test.com'); await owner.sees('مدير البرنامج'); await owner.tab('grades');
  const helper = await person('hp', 'helper@test.com', 'مساعد'); await helper.login(); await helper.sees('التسجيل مفتوح'); assert.equal((await helper.nav()).length, 15);
  await helper.tab('accounts'); assert.equal(await helper.page.locator('[data-action="delete-student"], [data-action="export-csv"]').count(), 0);
  await helper.tab('settings'); assert.equal(await helper.page.locator('[data-action="export-all"]').count(), 0); await helper.act('save-settings'); await helper.toast('حُفظت الإعدادات');
  await helper.tab('front'); await helper.act('save-front'); await helper.toast('حُفظت الواجهة');
  const ask = async (name, email) => { await helper.tab('people'); await helper.open('person-form:new'); await helper.fill('person.name', name); await helper.fill('person.email', email); await helper.page.selectOption('[id="person.preset"]', ''); await helper.fill('person.title', 'مساعد الشيخ'); await helper.page.click('[data-action="all-perms"][data-id=""]'); await helper.page.check('[id="person.perms.teach"]');
    await helper.act('save-person'); await helper.toast('وصل الطلب إلى الرئيس'); await helper.sees(email); };
  await ask(`شيخ جديد ${XSS}`, 'New@test.com'.toLowerCase()); await helper.sees('ينتظر موافقة الرئيس'); assert.equal(await helper.page.locator('[data-action="delete-person"]').count(), 0); await helper.shot('people-helper');
  const added2 = await person('nw', 'new@test.com', 'جديد'); await added2.login(); await added2.sees('خطوة واحدة');
  // يصل الإشعار والمالك في تبويب آخر وبلا تحديث للصفحة
  await owner.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await owner.toast('طلب إضافة شخص ينتظر موافقتك'); assert.equal(await owner.page.innerText('#nav [data-id="people"] .badge'), '1'); assert((await owner.page.title()).startsWith('(1)')); assert.equal(await owner.page.getAttribute('#window', 'data-key'), 'grades'); await owner.shot('request-alert');
  await owner.tab('people'); await owner.sees('طلبات تنتظر موافقتك (1)'); await owner.sees('المساعد'); await owner.shot('request-review');
  await owner.act('approve-request'); await owner.toast('تمت الموافقة'); await owner.sees('أضافه المساعد'); await owner.sees('مساعد الشيخ'); assert(!(await owner.page.title()).startsWith('('));
  await added2.page.reload(); await added2.sees('لا شيء ينتظرك');
  await ask('شخص آخر', 'other@test.com'); await owner.page.reload(); await owner.act('open', 'inbox'); await owner.sees('طلبات إضافة أشخاص'); await owner.act('tab', 'people'); await owner.act('reject-request'); await owner.toast('رُفض الطلب'); assert(!(await owner.text()).includes('other@test.com'));
  await helper.act('refresh'); await helper.sees('لم يوافق الرئيس'); await helper.sees('وافق الرئيس');
  await owner.open('person-form:new@test.com'); await owner.act('delete-person'); await owner.toast('أُزيلت'); await added2.page.reload(); await added2.sees('خطوة واحدة');

  // الشاشات على الجوال وبالوضع الفاتح
  await owner.page.setViewportSize(phone);
  for (const t of ['home', ...MODULES]) { await owner.tab(t); await owner.shot(`phone-${t}`); }
  for (const [t, ...segs] of [['courses', 'course:1', 'lecture:'], ['lectures', 'lecture:', 'lecture-form:'], ['sheikhs', 'sheikh:', 'sheikh-form:'], ['lessons', 'book'], ['people', 'person-form:helper']]) { await owner.tab(t); await owner.open(...segs); await owner.shot(`phone-${t}-open`); }
  // إعادة العرض لا تقفز بالنافذة إلى أعلى على الجوال
  await owner.tab('lectures'); await owner.open('lecture-form:new'); await owner.page.locator('[data-action="add-question"]').scrollIntoViewIfNeeded(); const scrolled = () => owner.page.evaluate(() => document.getElementById('recordBody').scrollTop);
  const before = await scrolled(); await owner.act('add-question'); assert(before > 300 && await scrolled() >= before - 50); await owner.esc();
  await owner.act('open', 'me'); await owner.act('toggle-theme'); await owner.shot('phone-me-light'); await owner.tab('student'); await owner.shot('phone-student-light'); await owner.tab('home'); await owner.shot('phone-home-light');
  await guest.page.setViewportSize({ width: 1200, height: 800 }); await guest.page.reload(); await guest.sees('الدخول'); await guest.shot('landing-desktop');
  await guest.act('book', '1'); await guest.act('book', '1'); await guest.page.waitForTimeout(1200); await guest.shot('landing-desktop-open');

  for (const p of [guest, owner, student, sheikh, admin, media, helper, added2]) assert.equal(await p.page.evaluate(() => window.PWN), undefined, 'XSS');
  assert.deepEqual(problems, []);
  console.log('E2E OK');
} catch (e) {
  console.error('E2E FAIL', e, problems);
  process.exitCode = 1;
} finally { await browser.close(); server.close(); }
