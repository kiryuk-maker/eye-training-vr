// 目の動きの記録と「外眼筋」の見える化
// 注視すべき点（ステージ座標）から左右それぞれの目の向きを計算し、
// 6 本の外眼筋（上直筋・下直筋・内直筋・外直筋・上斜筋・下斜筋）の働きを簡易モデルで推定する。
import { THREE, D2R, IPD } from './engine.js';
import { clamp } from './util.js';
import { C, FONT } from './ui.js';

export const MUSCLES = ['SR', 'IR', 'MR', 'LR', 'SO', 'IO'];
export const MUSCLE_JA = { SR: '上直筋', IR: '下直筋', MR: '内直筋', LR: '外直筋', SO: '上斜筋', IO: '下斜筋' };
export const MUSCLE_ROLE = { SR: '上を見る', IR: '下を見る', MR: '寄り目・内側', LR: '外側を見る', SO: '下＋内側', IO: '上＋内側' };

const EYE_POS = [new THREE.Vector3(-IPD / 2, 0, 0), new THREE.Vector3(IPD / 2, 0, 0)];

// 片目の向き → 6 筋の働き（0〜1）
function activation(lon, lat, isRight) {
  const abd = isRight ? lon : -lon;            // 外向き（外転）が正
  const abdN = clamp(abd / 35, -1, 1);
  const up = clamp(lat / 25, 0, 1), down = clamp(-lat / 25, 0, 1);
  return {
    LR: clamp(abd / 35, 0, 1),
    MR: clamp(-abd / 35, 0, 1),
    SR: up * (0.55 + 0.45 * Math.max(0, abdN)),
    IO: up * (0.55 + 0.45 * Math.max(0, -abdN)),
    IR: down * (0.55 + 0.45 * Math.max(0, abdN)),
    SO: down * (0.55 + 0.45 * Math.max(0, -abdN)),
  };
}

function eyeAngles(p, i) {
  const v = p.clone().sub(EYE_POS[i]);
  return [Math.atan2(v.x, -v.z) / D2R, Math.atan2(v.y, Math.hypot(v.x, v.z)) / D2R];
}

export class EyeLog {
  constructor() { this.reset(); }
  reset() {
    this.travel = 0; this.saccades = 0; this.focus = 0; this.nearTime = 0; this.time = 0;
    this.work = [Object.fromEntries(MUSCLES.map(m => [m, 0])), Object.fromEntries(MUSCLES.map(m => [m, 0]))];
    this.live = [activation(0, 0, false), activation(0, 0, true)];
    this.gaze = [[0, 0], [0, 0]];
    this.prevDir = null; this.vergRef = null; this.prevAct = null;
  }
  // p: 今見るべき点（ステージ座標）。null なら記録しない
  update(p, dt) {
    if (!p) { this.prevDir = null; this.live.forEach(a => MUSCLES.forEach(m => { a[m] *= Math.max(0, 1 - dt * 4); })); return; }
    this.time += dt;
    const dir = p.clone().normalize();
    if (this.prevDir) {
      const d = Math.acos(clamp(dir.dot(this.prevDir), -1, 1)) / D2R;
      this.travel += d;
      if (d > 4) this.saccades++;
    }
    this.prevDir = dir;
    const vL = p.clone().sub(EYE_POS[0]).normalize(), vR = p.clone().sub(EYE_POS[1]).normalize();
    const verg = Math.acos(clamp(vL.dot(vR), -1, 1)) / D2R;
    if (this.vergRef === null) this.vergRef = verg;
    else if (Math.abs(verg - this.vergRef) > 1.5) { this.focus++; this.vergRef = verg; }
    if (p.length() < 0.8) this.nearTime += dt;
    for (let i = 0; i < 2; i++) {
      const [lo, la] = eyeAngles(p, i);
      this.gaze[i] = [lo, la];
      const a = activation(lo, la, i === 1);
      const prev = this.prevAct?.[i];
      MUSCLES.forEach(m => {
        // 姿勢を保つ力＋動かす力
        this.work[i][m] += a[m] * dt + (prev ? Math.abs(a[m] - prev[m]) * 0.6 : 0);
        this.live[i][m] += (a[m] - this.live[i][m]) * Math.min(1, dt * 12);
      });
    }
    this.prevAct = [activation(...this.gaze[0], false), activation(...this.gaze[1], true)];
  }
  add(o) {
    this.travel += o.travel; this.saccades += o.saccades; this.focus += o.focus; this.nearTime += o.nearTime; this.time += o.time;
    for (let i = 0; i < 2; i++) MUSCLES.forEach(m => { this.work[i][m] += o.work[i][m]; });
  }
  ranking() {
    const tot = MUSCLES.map(m => [m, this.work[0][m] + this.work[1][m]]);
    return tot.sort((a, b) => b[1] - a[1]);
  }
  summaryLines() {
    return [
      `目の移動 ${Math.round(this.travel).toLocaleString()}°　視線ジャンプ ${this.saccades} 回　ピント切替 ${this.focus} 回`,
    ];
  }
}

// ---------------------------------------------------------------- 図
// 左目・右目を「自分から見た向き」で並べ、筋肉を色で示す。
// act: [{SR..}, {SR..}] 0〜1、gaze: [[lon,lat],[lon,lat]]
function heat(v) {
  v = clamp(v, 0, 1);
  const r = Math.round(40 + 215 * Math.min(1, v * 1.6));
  const g = Math.round(70 + 150 * v - 60 * Math.max(0, v - 0.6));
  const b = Math.round(90 - 70 * v);
  return `rgb(${r},${g},${b})`;
}
export function drawEyes(ctx, x, y, w, h, act, gaze, opts = {}) {
  const labels = opts.labels ?? false;
  const R = Math.min(w / (labels ? 8.4 : 6.4), h / (labels ? 4.4 : 3.5));
  for (let i = 0; i < 2; i++) {
    const cx = x + w * (i === 0 ? 0.26 : 0.74), cy = y + h * 0.57;
    const outer = i === 0 ? -1 : 1;      // 外側（耳側）の向き
    const a = act[i];
    const bar = (m, x0, y0, x1, y1) => {
      ctx.strokeStyle = heat(a[m]); ctx.lineWidth = R * 0.32; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    };
    // 直筋 4 本
    bar('SR', cx - R * 0.45, cy - R * 1.32, cx + R * 0.45, cy - R * 1.32);
    bar('IR', cx - R * 0.45, cy + R * 1.32, cx + R * 0.45, cy + R * 1.32);
    bar('LR', cx + outer * R * 1.32, cy - R * 0.45, cx + outer * R * 1.32, cy + R * 0.45);
    bar('MR', cx - outer * R * 1.32, cy - R * 0.45, cx - outer * R * 1.32, cy + R * 0.45);
    // 斜筋 2 本（上斜筋は上の鼻側、下斜筋は下の耳側に描く）
    const arc = (m, ang) => {
      ctx.strokeStyle = heat(a[m]); ctx.lineWidth = R * 0.26; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.32, ang - 0.32, ang + 0.32); ctx.stroke();
    };
    arc('SO', outer > 0 ? -Math.PI * 0.75 : -Math.PI * 0.25);
    arc('IO', outer > 0 ? Math.PI * 0.25 : Math.PI * 0.75);
    // 眼球
    ctx.fillStyle = '#e9eef2'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    const [lo, la] = gaze[i];
    const ix = cx + clamp(lo / 45, -1, 1) * R * 0.55, iy = cy - clamp(la / 45, -1, 1) * R * 0.55;
    ctx.fillStyle = '#3c7f95'; ctx.beginPath(); ctx.arc(ix, iy, R * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b1218'; ctx.beginPath(); ctx.arc(ix, iy, R * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(ix - R * 0.1, iy - R * 0.1, R * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.dim; ctx.font = `700 ${R * 0.42}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(i === 0 ? '左目' : '右目', cx, cy - R * (labels ? 2.15 : 1.78));
    if (labels) {
      ctx.font = `400 ${R * 0.3}px ${FONT}`; ctx.fillStyle = C.white;
      ctx.fillText('上直筋', cx, cy - R * 1.72);
      ctx.fillText('下直筋', cx, cy + R * 1.72);
      ctx.textAlign = outer > 0 ? 'left' : 'right';
      ctx.fillText('外直筋', cx + outer * R * 1.6, cy);
      ctx.textAlign = 'center';
      ctx.fillText('内直筋', cx - outer * R * 1.85, cy + (i === 0 ? -R * 0.75 : R * 0.75));
    }
  }
}

// 記録 → 図用に正規化
export function normalizedWork(log) {
  let mx = 1e-6;
  for (let i = 0; i < 2; i++) MUSCLES.forEach(m => { mx = Math.max(mx, log.work[i][m]); });
  return log.work.map(w => Object.fromEntries(MUSCLES.map(m => [m, w[m] / mx])));
}

// 結果パネル：左に文字（＋最近のスコア推移）、右に「今回よく使った筋肉」
export function drawResultPanel(ctx, k, p, lines, log, spark = null) {
  const W = p.w;
  p.text(lines, [0.05, 0.03, W * 0.58, spark ? 0.84 : 0.97]);
  if (spark && spark.length > 1) {
    const gx = 0.12 * k, gw = (W * 0.58 - 0.2) * k, gy = 0.96 * k, gh = 0.1 * k, mx = Math.max(...spark, 1), mn = Math.min(...spark, 0);
    const pt = (v, i) => [gx + gw * i / (spark.length - 1), gy - gh * (v - mn) / Math.max(1, mx - mn)];
    ctx.strokeStyle = '#3d8fa0'; ctx.lineWidth = 3; ctx.beginPath();
    spark.forEach((v, i) => { const [x, y] = pt(v, i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
    spark.forEach((v, i) => {
      const [x, y] = pt(v, i), last = i === spark.length - 1;
      ctx.fillStyle = last ? '#ffc878' : '#7adcea'; ctx.beginPath(); ctx.arc(x, y, last ? 7 : 4, 0, 7); ctx.fill();
    });
    ctx.fillStyle = C.dim; ctx.font = `400 ${0.032 * k}px ${FONT}`; ctx.textAlign = 'left';
    ctx.fillText(`最近 ${spark.length} 回の推移`, gx, gy - gh - 0.03 * k);
  }
  const x0 = W * 0.6, cx = (x0 + W) / 2 * k;
  ctx.fillStyle = C.violet; ctx.font = `700 ${0.055 * k}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('今回よく使った目の筋肉', cx, 0.08 * k);
  drawEyes(ctx, x0 * k, 0.13 * k, (W - x0 - 0.04) * k, 0.55 * k, normalizedWork(log), [[0, 0], [0, 0]], { labels: true });
  ctx.font = `400 ${0.042 * k}px ${FONT}`;
  if (log.travel < 30 && log.focus < 2) { // ほとんど目を動かしていない（休む種目など）
    ctx.fillStyle = C.dim; ctx.fillText('目をほとんど動かさない内容でした', cx, 0.82 * k);
    return;
  }
  log.ranking().slice(0, 3).forEach(([m], i) => {
    ctx.fillStyle = i === 0 ? C.amber : C.white;
    ctx.fillText(`${i + 1}. ${MUSCLE_JA[m]}（${MUSCLE_ROLE[m]}）`, cx, (0.75 + i * 0.07) * k);
  });
}
