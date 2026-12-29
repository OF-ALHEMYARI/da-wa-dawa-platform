// يبدأ المنصة. بعد كل تحديث قد يحتفظ المتصفح دقائق ببعض الملفات القديمة فلا تتوافق مع الجديدة،
// وعندها تُجلب الملفات كلها من جديد مرة واحدة ثم يعاد فتح الصفحة.
const KEY = 'da_wa_dawa_refreshed';
const home = new URL('.', import.meta.url).href;

function showFailure() {
  const view = document.getElementById('view');
  view.innerHTML = `<section class="card narrow center"><h2>تعذر فتح المنصة</h2><p>تحقق من اتصالك بالإنترنت ثم أعد المحاولة.</p>
    <div class="actions"><button type="button" class="btn">إعادة المحاولة</button></div></section>`;
  view.querySelector('button').addEventListener('click', () => { sessionStorage.removeItem(KEY); location.reload(); });
}

try {
  await import('./app.js');
  sessionStorage.removeItem(KEY);
} catch (error) {
  console.error(error);
  const files = performance.getEntriesByType('resource').map(e => e.name).filter(name => name.startsWith(home) && name.endsWith('.js'));
  if (sessionStorage.getItem(KEY)) showFailure();
  else {
    sessionStorage.setItem(KEY, '1');
    Promise.all(files.map(file => fetch(file, { cache: 'reload' }))).then(() => location.reload(), showFailure);
  }
}
