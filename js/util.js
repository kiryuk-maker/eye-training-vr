// 数の小物


export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
export const geomean = a => Math.exp(mean(a.map(Math.log)));
// a→b を対数で補間（距離をなめらかに変えるとき。近くでゆっくり、遠くで速く）
export const logLerp = (a, b, u) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * clamp(u, 0, 1));
export const wave = (t, T) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t / T); // 周期 T で 0 → 1 → 0
export const fmtDist = d => (d < 1 ? `${Math.round(d * 100)} cm` : `${d.toFixed(1)} m`);
