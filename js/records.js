// 毎日の記録・目のレベル・ベスト・スコア履歴（ブラウザの localStorage に保存）
import { C, FONT } from './ui.js';

const LOG_KEY = 'eyeTrainLog', BEST_KEY = 'eyeTrainBest2';
export const store = JSON.parse(localStorage.getItem(LOG_KEY) || '{"days":{}}');
export const best = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
store.hist ||= {}; store.exp ||= 0; store.played ||= {}; // played: 種目ごとの最後に遊んだ日
const saveStore = () => localStorage.setItem(LOG_KEY, JSON.stringify(store));

// 日付 → YYYY-MM-DD（毎日の記録のキー）
export const dateKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// offset 日前の日付
export function dayKey(offset = 0) { const d = new Date(); d.setDate(d.getDate() - offset); return dateKey(d); }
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

// 月のカレンダー：遊んだ日に色（長いほど明るい）と分数、★ = 視機能テストを受けた日（marks に YYYY-MM-DD）
export function drawCalendarPanel(ctx, k, p, year, month, marks = new Set()) {
  const W = p.w, x0 = 0.08, cw = (W - 0.16) / 7, top = 0.27, ch = 0.122;
  const days = new Date(year, month + 1, 0).getDate(), start = new Date(year, month, 1).getDay();
  const key = d => dateKey(new Date(year, month, d)), todayKey = today();
  let total = 0, played = 0;
  for (let d = 1; d <= days; d++) { const r = store.days[key(d)]; if (r) { total += r.sec; played++; } }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left'; ctx.fillStyle = C.white; ctx.font = `700 ${0.075 * k}px ${FONT}`;
  ctx.fillText(`${year}年 ${month + 1}月`, x0 * k, 0.09 * k);
  ctx.textAlign = 'right'; ctx.fillStyle = C.green; ctx.font = `700 ${0.045 * k}px ${FONT}`;
  ctx.fillText(`${played} 日・合計 ${Math.round(total / 60)} 分　いまの連続 ${streak()} 日`, (W - x0) * k, 0.09 * k);
  ctx.textAlign = 'center'; ctx.font = `700 ${0.038 * k}px ${FONT}`;
  '日月火水木金土'.split('').forEach((w, i) => { ctx.fillStyle = i === 0 ? C.red : i === 6 ? C.cyan : C.dim; ctx.fillText(w, (x0 + cw * (i + 0.5)) * k, 0.2 * k); });
  for (let d = 1; d <= days; d++) {
    const i = start + d - 1, x = (x0 + cw * (i % 7)) * k, y = (top + ch * Math.floor(i / 7)) * k;
    const r = store.days[key(d)], min = r ? r.sec / 60 : 0, t = Math.min(1, min / 20);
    ctx.fillStyle = r ? `rgb(${Math.round(47 + 208 * t)},${Math.round(111 + 89 * t)},${Math.round(124 - 4 * t)})` : '#122630';
    ctx.beginPath(); ctx.roundRect(x + 0.006 * k, y + 0.006 * k, (cw - 0.012) * k, (ch - 0.012) * k, 0.015 * k); ctx.fill();
    if (key(d) === todayKey) { ctx.strokeStyle = C.amber; ctx.lineWidth = 0.008 * k; ctx.stroke(); }
    ctx.textAlign = 'left'; ctx.fillStyle = r ? '#0b1a20' : C.dim; ctx.font = `700 ${0.03 * k}px ${FONT}`;
    ctx.fillText(String(d), x + 0.02 * k, y + 0.03 * k);
    if (r) { ctx.textAlign = 'center'; ctx.font = `700 ${0.04 * k}px ${FONT}`; ctx.fillText(`${min < 1 ? '<1' : Math.round(min)}分`, x + cw * k / 2, y + ch * 0.62 * k); }
    if (marks.has(key(d))) { ctx.textAlign = 'right'; ctx.fillStyle = r ? '#7a2a00' : C.amber; ctx.font = `700 ${0.036 * k}px ${FONT}`; ctx.fillText('★', x + (cw - 0.02) * k, y + 0.032 * k); }
  }
  ctx.textAlign = 'left'; ctx.fillStyle = C.dim; ctx.font = `400 ${0.032 * k}px ${FONT}`;
  ctx.fillText('色が明るいほど長く遊んだ日（20分で最大）　★ 視機能テスト　記録はこの端末のブラウザだけに保存', x0 * k, (p.h - 0.04) * k);
}

// 種目ごとの最後に遊んだ日（今日のおすすめで使う）
export function markPlayed(id) { store.played[id] = today(); saveStore(); }
export function daysSincePlayed(id) {
  const d = store.played[id]; if (!d) return Infinity;
  const [y, m, dd] = d.split('-').map(Number), t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((t - new Date(y, m - 1, dd)) / 864e5);
}
