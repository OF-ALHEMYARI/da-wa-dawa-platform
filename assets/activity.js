// دخول الطالب ووقته داخل المنصة، بأقل عدد من الكتابات: واحدة عند الدخول، ثم واحدة كل 5 دقائق نشاط.
// الوقت يُحسب والصفحة أمامه وهو يستخدمها. القواعد تمنع زيادة دقائق أكثر مما مضى فعلاً.
import { loadActivity, saveActivity } from './api.js';
import { dayNumber } from './core.js';

const MINUTE = 6e4, TICK = MINUTE / 2;
const NEW_VISIT = 30 * MINUTE; // انقطاع أطول من هذا يُعد دخولاً جديداً
const FLUSH = 5 * MINUTE, IDLE = 3 * MINUTE;
let me = null, lastInput = Date.now();

export async function startActivity(id) {
  if (me?.id === id) return;
  const mine = me = { id, key: `time_${id}`, at: Date.now(), data: null, busy: true };
  mine.pending = Number(localStorage.getItem(mine.key)) || 0;
  try { mine.data = await loadActivity(id); await save(mine); } catch { /* بلا اتصال: يحاول مع النبضة التالية */ }
  mine.busy = false;
}
export const stopActivity = () => { me = null; };

async function save(mine, retry = true) {
  const now = Date.now(), key = dayNumber(now), { data } = mine;
  const day = data?.days[key];
  const visit = !day || now - data.last > NEW_VISIT;
  if (!visit && mine.pending < FLUSH) return;
  const minutes = data ? Math.min(Math.floor(mine.pending / MINUTE), Math.max(0, Math.floor((now - data.last) / MINUTE))) : 0;
  const next = { n: (day?.n || 0) + (visit ? 1 : 0), m: (day?.m || 0) + minutes };
  try {
    await saveActivity(mine.id, { key, next, isFirst: !data, isNewDay: !day });
    mine.data = { last: now, days: { ...data?.days, [key]: next } };
    mine.pending = data ? Math.min(mine.pending - minutes * MINUTE, MINUTE) : mine.pending;
    localStorage.setItem(mine.key, String(mine.pending));
  } catch (e) { // جهاز آخر سجّل قبل هذا: نبدأ من أحدث نسخة
    if (e.code !== 'permission-denied' || !retry) throw e;
    mine.data = await loadActivity(mine.id);
    await save(mine, false);
  }
}

async function tick() {
  const mine = me, now = Date.now();
  if (!mine) return;
  const passed = Math.min(now - mine.at, 2 * TICK);
  mine.at = now;
  if (document.hidden || now - lastInput > IDLE) return;
  mine.pending += passed;
  localStorage.setItem(mine.key, String(mine.pending));
  if (mine.busy) return;
  mine.busy = true;
  await save(mine).catch(() => {});
  mine.busy = false;
}
setInterval(tick, TICK);
const touched = () => { lastInput = Date.now(); };
for (const type of ['pointerdown', 'keydown', 'scroll', 'visibilitychange']) document.addEventListener(type, touched, { passive: true, capture: true });
