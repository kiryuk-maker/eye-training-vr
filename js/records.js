// 毎日の記録・目のレベル・ベスト・スコア履歴（ブラウザの localStorage に保存）
import { C, FONT } from './ui.js';

const LOG_KEY = 'eyeTrainLog', BEST_KEY = 'eyeTrainBest2';
export const store = JSON.parse(localStorage.getItem(LOG_KEY) || '{"days":{}}');
export const best = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
store.hist ||= {}; store.exp ||= 0;
const saveStore = () => localStorage.setItem(LOG_KEY, JSON.stringify(store));

// offset 日前の日付（YYYY-MM-DD）
export function dayKey(offset = 0) {
  const d = new Date(); d.setDate(d.getDate() - offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const today = () => dayKey(0);

// 目のレベル：動かした量（移動・ジャンプ・ピント切替）で経験値がたまる
const expOf = log => Math.round(log.travel / 40 + log.saccades * 2 + log.focus * 3);
export function levelInfo(exp = store.exp) {
  let lv = 1, need = 120, base = 0;
  while (exp >= base + need) { base += need; lv++; need = Math.round(need * 1.18); }
  return { lv, cur: exp - base, need };
}
// 1 種目ぶんを記録。extraExp は動画視聴など、目の記録が無いもの用
export function addToLog(sec, log, extraExp = 0) {
  const d = store.days[today()] ||= { sec: 0, travel: 0, saccades: 0, focus: 0, games: 0 };
  d.sec += sec; d.travel += log.travel; d.saccades += log.saccades; d.focus += log.focus; d.games++;
  const before = levelInfo().lv, gained = expOf(log) + Math.round(extraExp);
  store.exp += gained; saveStore();
  return { gained, levelUp: levelInfo().lv > before };
}
export function pushHist(key, score) {
  const h = store.hist[key] ||= [];
  const prev = h.length ? h[h.length - 1] : null;
  h.push(score); if (h.length > 20) h.shift();
  saveStore();
  return { prev, hist: h.slice(-10) };
}
export function updateBest(key, score) {
  if (score <= (best[key] ?? 0)) return false;
  best[key] = score; localStorage.setItem(BEST_KEY, JSON.stringify(best)); return true;
}
export function streak() {
  let s = 0, off = store.days[today()] ? 0 : 1;
  while (store.days[dayKey(off)]) { s++; off++; }
  return s;
}

// メニュー下の記録パネル（目のレベル・連続日数・今日・7日間のグラフ）
export function drawStatsPanel(ctx, k, p) {
  const H = p.h * k, d = store.days[today()], L = levelInfo();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = C.amber; ctx.font = `700 ${0.065 * k}px ${FONT}`;
  ctx.fillText(`目のレベル ${L.lv}`, 0.08 * k, 0.085 * k);
  ctx.fillStyle = '#1d3540'; ctx.fillRect(0.5 * k, 0.07 * k, 0.32 * k, 0.03 * k);
  ctx.fillStyle = '#ffc878'; ctx.fillRect(0.5 * k, 0.07 * k, 0.32 * k * L.cur / L.need, 0.03 * k);
  ctx.fillStyle = C.green; ctx.font = `700 ${0.045 * k}px ${FONT}`;
  ctx.fillText(`連続 ${streak()} 日`, 0.08 * k, 0.17 * k);
  ctx.fillStyle = C.white; ctx.font = `400 ${0.042 * k}px ${FONT}`;
  ctx.fillText(d ? `今日 ${Math.round(d.sec / 60 * 10) / 10} 分・${d.games} 回` : '今日：まだ', 0.42 * k, 0.17 * k);
  if (d) {
    ctx.fillText(`目の移動 ${Math.round(d.travel).toLocaleString()}°`, 0.08 * k, 0.25 * k);
    ctx.fillText(`ジャンプ ${d.saccades} 回・ピント切替 ${d.focus} 回`, 0.08 * k, 0.32 * k);
  }
  // 7 日間のグラフ（分）
  const gx = 0.95 * k, gw = 1.05 * k, gy = 0.33 * k, gh = 0.22 * k;
  ctx.fillStyle = C.dim; ctx.font = `400 ${0.035 * k}px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('この7日間（分）', gx + gw / 2, 0.07 * k);
  const vals = [6, 5, 4, 3, 2, 1, 0].map(o => (store.days[dayKey(o)]?.sec || 0) / 60);
  const mx = Math.max(3, ...vals);
  vals.forEach((v, i) => {
    const bw = gw / 7 * 0.6, x = gx + gw / 7 * (i + 0.2), h = gh * v / mx;
    ctx.fillStyle = i === 6 ? '#ffc878' : '#3d8fa0'; ctx.fillRect(x, gy - h, bw, Math.max(2, h));
    ctx.fillStyle = C.dim; ctx.fillText('日月火水木金土'[new Date(Date.now() - (6 - i) * 864e5).getDay()], x + bw / 2, gy + 0.035 * k);
    if (v > 0) { ctx.fillStyle = C.white; ctx.fillText(v.toFixed(1), x + bw / 2, gy - h - 0.025 * k); }
  });
  ctx.textAlign = 'left'; ctx.fillStyle = C.dim; ctx.font = `400 ${0.03 * k}px ${FONT}`;
  ctx.fillText('A/X：正面を合わせ直す　B/Y：メニューへ', 0.08 * k, H - 0.035 * k);
}
