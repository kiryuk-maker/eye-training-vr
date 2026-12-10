// 伸びを数字で残す：視機能テストの記録・方向別の得意／苦手・レーダーチャート
import { clamp } from './util.js';
import { C, FONT } from './ui.js';

// ------------------------------------------------------------ 方向（8 方向）
export const SECTOR_JA = ['右', '右上', '上', '左上', '左', '左下', '下', '右下'];
export function sectorOf(lon, lat) {
  const a = Math.atan2(lat, lon);
  return ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
}
const DIR_KEY = 'eyeTrainDir';
const dirStore = JSON.parse(localStorage.getItem(DIR_KEY) || 'null') || { s: Array.from({ length: 8 }, () => ({ n: 0, ok: 0, rt: 0, rtN: 0 })) };
let dirDirty = false;
// 1 回の回答を記録（視線を向けた方向・正誤・反応時間 秒）
export function recordDir(lon, lat, ok, rtSec) {
  if (Math.hypot(lon, lat) < 9) return; // 正面付近は方向がはっきりしないので数えない
  const s = dirStore.s[sectorOf(lon, lat)];
  s.n++; if (ok) { s.ok++; s.rt += rtSec; s.rtN++; }
  if (s.n > 40) { for (const k of ['n', 'ok', 'rt', 'rtN']) s[k] *= 0.95; } // 最近の結果を重く
  dirDirty = true;
}
export function saveDir() { if (dirDirty) { localStorage.setItem(DIR_KEY, JSON.stringify(dirStore)); dirDirty = false; } }
// 方向ごとの成績と「苦手度」（正答率の低さ＋反応の遅さ。データが少ない方向は全体平均に寄せる）
export function dirAnalysis() {
  const S = dirStore.s;
  const N = S.reduce((a, s) => a + s.n, 0), OK = S.reduce((a, s) => a + s.ok, 0);
  const RT = S.reduce((a, s) => a + s.rt, 0), RTN = S.reduce((a, s) => a + s.rtN, 0);
  const accAll = N ? OK / N : 0.8, rtAll = RTN ? RT / RTN : 1.2;
  const P = 3; // 事前の重み
  const per = S.map((s, i) => {
    const acc = (s.ok + P * accAll) / (s.n + P), rt = (s.rt + P * rtAll) / (s.rtN + P);
    return { i, name: SECTOR_JA[i], n: s.n, acc, rt, weak: (accAll - acc) * 2 + (rt / rtAll - 1) };
  });
  const ready = N >= 24;
  const weakest = ready ? per.filter(p => p.weak > 0.04).sort((a, b) => b.weak - a.weak).slice(0, 2) : [];
  return { per, ready, total: Math.round(N), accAll, rtAll, weakest };
}

// ------------------------------------------------------------ 視機能テストの記録
const TEST_KEY = 'eyeTrainTests';
export const tests = JSON.parse(localStorage.getItem(TEST_KEY) || '[]');
// 4 項目を 0〜100 点に（数字の意味は README）。値が無いときは '-' と 0 点
const valid = v => v != null && isFinite(v);
function axis(key, name, unit, better, fmt, score) {
  return { key, name, unit, better, fmt: v => (valid(v) ? fmt(v) : '-'), score: v => (valid(v) ? clamp(score(v), 0, 1) * 100 : 0) };
}
export const AXES = [
  axis('npc', '寄り目', 'cm', 'low', v => `${v.toFixed(1)} cm`, v => (25 - v) / 20),
  axis('stereo', '立体視', '秒角', 'low', v => `${Math.round(v)} 秒角`, v => Math.log(1200 / v) / Math.log(1200 / 40)),
  axis('peri', '周辺視野', '%', 'high', v => `${Math.round(v)} %`, v => v / 100),
  axis('rt', '反応速度', 'ms', 'low', v => `${Math.round(v)} ms`, v => (2000 - v) / 1400),
];
export const testTotal = r => (r ? Math.round(AXES.reduce((a, ax) => a + ax.score(r[ax.key]), 0) / AXES.length) : null);
export function saveTest(rec) {
  tests.push(rec); if (tests.length > 40) tests.shift();
  localStorage.setItem(TEST_KEY, JSON.stringify(tests));
}
export function daysSinceTest() {
  if (!tests.length) return null;
  return Math.floor((Date.now() - tests[tests.length - 1].at) / 864e5);
}
// 改善の言い方（前回比）
export function diffText(ax, now, prev) {
  if (prev == null || now == null) return '';
  const d = now - prev, good = ax.better === 'low' ? d < 0 : d > 0;
  if (Math.abs(d) < (ax.key === 'npc' ? 0.3 : ax.key === 'peri' ? 1 : ax.key === 'rt' ? 15 : 5)) return '前回と同じくらい';
  const v = ax.key === 'npc' ? Math.abs(d).toFixed(1) : Math.round(Math.abs(d));
  return `${good ? '▲' : '▼'} 前回より ${v} ${ax.unit}${good ? ' 良く' : ' 低め'}`;
}

// ------------------------------------------------------------ 図
// レーダーチャート。sets: [{rec, color, dash, fill}]（rec = テスト記録）
export function drawRadar(ctx, cx, cy, R, sets) {
  const n = AXES.length, ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
  ctx.lineWidth = 2;
  for (const f of [0.25, 0.5, 0.75, 1]) {
    ctx.strokeStyle = f === 1 ? '#3d6f7c' : '#22404a'; ctx.beginPath();
    for (let i = 0; i <= n; i++) { const a = ang(i % n), x = cx + Math.cos(a) * R * f, y = cy + Math.sin(a) * R * f; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  }
  for (let i = 0; i < n; i++) { const a = ang(i); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke(); }
  for (const s of sets) {
    if (!s.rec) continue;
    ctx.beginPath();
    AXES.forEach((ax, i) => {
      const v = s.rec[ax.key] == null ? 0 : ax.score(s.rec[ax.key]) / 100, a = ang(i);
      const x = cx + Math.cos(a) * R * Math.max(0.03, v), y = cy + Math.sin(a) * R * Math.max(0.03, v);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    if (s.fill) { ctx.fillStyle = s.fill; ctx.fill(); }
    ctx.setLineDash(s.dash ? [R * 0.06, R * 0.05] : []); ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 3; ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  AXES.forEach((ax, i) => {
    const a = ang(i), x = cx + Math.cos(a) * R * 1.34, y = cy + Math.sin(a) * R * 1.17;
    ctx.fillStyle = C.white; ctx.font = `700 ${R * 0.16}px ${FONT}`; ctx.fillText(ax.name, x, y);
  });
}
// 8 方向の得意・苦手
export function drawDirMap(ctx, cx, cy, R, an) {
  const col = w => {
    const t = clamp(w / 0.35, -1, 1);
    return t > 0 ? `rgb(${Math.round(120 + 135 * t)},${Math.round(200 - 110 * t)},${Math.round(150 - 70 * t)})` : `rgb(${Math.round(120 + 7 * t)},${Math.round(200 + 30 * -t)},${Math.round(150 + 18 * -t)})`;
  };
  for (const p of an.per) {
    const a = -p.i * Math.PI / 4; // 画面は y 下向き
    ctx.fillStyle = an.ready ? col(p.weak) : '#2a4752';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a - Math.PI / 8 + 0.03, a + Math.PI / 8 - 0.03); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.white; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lx = cx + Math.cos(a) * R * 1.5, ly = cy + Math.sin(a) * R * 1.34;
    ctx.font = `700 ${R * 0.22}px ${FONT}`; ctx.fillText(p.name, lx, ly - R * 0.08);
    if (an.ready) { ctx.font = `400 ${R * 0.16}px ${FONT}`; ctx.fillStyle = C.dim; ctx.fillText(`${Math.round(p.acc * 100)}% ${p.rt.toFixed(2)}s`, lx, ly + R * 0.13); }
  }
  ctx.fillStyle = '#0b1218'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.22, 0, 7); ctx.fill();
  ctx.fillStyle = C.dim; ctx.font = `400 ${R * 0.12}px ${FONT}`; ctx.fillText('正面', cx, cy);
}

// 「目の記録」画面（左：テストの推移、右：方向別）
export function drawRecordsPanel(ctx, k, p) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = C.white; ctx.font = `700 ${0.07 * k}px ${FONT}`; ctx.fillText('目の記録', 0.08 * k, 0.09 * k);
  // 左：テストの推移
  const last = tests[tests.length - 1], first = tests.length > 1 ? tests[0] : null;
  ctx.fillStyle = C.cyan; ctx.font = `700 ${0.045 * k}px ${FONT}`; ctx.fillText('視機能テスト', 0.08 * k, 0.18 * k);
  if (!last) {
    ctx.fillStyle = C.dim; ctx.font = `400 ${0.042 * k}px ${FONT}`;
    ctx.fillText('まだ記録がありません。「テストを受ける」から始めましょう', 0.08 * k, 0.3 * k);
  } else {
    drawRadar(ctx, 0.5 * k, 0.43 * k, 0.19 * k, [
      { rec: first, color: '#6b7f8c', dash: true, width: 2 },
      { rec: last, color: '#ffc878', fill: 'rgba(255,200,120,0.22)', width: 4 },
    ]);
    ctx.textAlign = 'left'; ctx.font = `400 ${0.032 * k}px ${FONT}`;
    ctx.fillStyle = '#ffc878'; ctx.fillText('━ 最新', 0.08 * k, 0.3 * k);
    if (first) { ctx.fillStyle = '#8fa3b0'; ctx.fillText('━ 初回', 0.08 * k, 0.35 * k); }
    // 表（最近 5 回）
    const rows = tests.slice(-5), y0 = 0.72;
    const xs = [0.08, 0.3, 0.46, 0.6, 0.74, 0.9];
    ctx.fillStyle = C.dim; ctx.font = `400 ${0.03 * k}px ${FONT}`; ctx.textAlign = 'left';
    ['日付', '寄り目', '立体視', '周辺', '反応', '総合'].forEach((t, i) => ctx.fillText(t, xs[i] * k, y0 * k));
    rows.forEach((r, j) => {
      const y = (y0 + 0.055 * (j + 1)) * k, dt = new Date(r.at);
      const tot = testTotal(r);
      ctx.fillStyle = j === rows.length - 1 ? C.amber : C.white; ctx.font = `400 ${0.032 * k}px ${FONT}`;
      [`${dt.getMonth() + 1}/${dt.getDate()}`, ...AXES.map(ax => ax.fmt(r[ax.key]).replace(' 秒角', '″').replace(/ /g, '')), `${tot}点`]
        .forEach((t, i) => ctx.fillText(t, xs[i] * k, y));
    });
  }
  // 右：方向別
  const an = dirAnalysis(), x0 = p.w * 0.56;
  ctx.textAlign = 'left'; ctx.fillStyle = C.cyan; ctx.font = `700 ${0.045 * k}px ${FONT}`;
  ctx.fillText('視線の方向ごとの得意・苦手', x0 * k, 0.18 * k);
  drawDirMap(ctx, (x0 + 0.48) * k, 0.53 * k, 0.15 * k, an);
  ctx.textAlign = 'left'; ctx.font = `400 ${0.036 * k}px ${FONT}`;
  const msg = !an.ready ? [`データ集め中（${an.total}/24 回）`, '視線ジャンプか視機能テストで集まります']
    : an.weakest.length ? [`苦手：${an.weakest.map(w => w.name).join('・')}`, '視線ジャンプでこの方向に多めに出します']
    : ['大きな苦手はありません', '正答率と反応時間がそろっています'];
  ctx.fillStyle = an.weakest.length ? C.amber : C.green; ctx.fillText(msg[0], x0 * k, 0.85 * k);
  ctx.fillStyle = C.dim; ctx.font = `400 ${0.032 * k}px ${FONT}`; ctx.fillText(msg[1], x0 * k, 0.91 * k);
  if (an.ready) ctx.fillText(`緑＝得意・赤＝苦手（正答率・平均反応）`, x0 * k, 0.25 * k);
}

// ------------------------------------------------------------ 種目ごとの測定の履歴（融像・首ふりなど）
// 最近 30 回をブラウザに保存。last() は前回の記録（無ければ null）
export function history(key, max = 30) {
  const k = 'eyeTrainHist_' + key;
  const list = JSON.parse(localStorage.getItem(k) || '[]');
  return {
    list,
    last: () => list[list.length - 1] ?? null,
    push(rec) { list.push(rec); if (list.length > max) list.shift(); localStorage.setItem(k, JSON.stringify(list)); },
  };
}
