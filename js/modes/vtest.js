// 視機能テスト（週 1 回・約 3 分）：寄り目の限界・立体視力・周辺視野・反応速度を数字で残す
import { THREE, D2R, IPD, sph } from '../engine.js';
import { clamp, geomean, mean, pick, rand, shuffle } from '../util.js';
import { sfx, speak } from '../audio.js';
import { C, faceEye, FONT, Panel, place } from '../ui.js';
import { vibrate } from '../input.js';
import { DIR_JA, DIRS, eyeOnly, makeLabelSprite, makeLandolt, makeOrb } from '../objects.js';
import { AXES, diffText, drawRadar, recordDir, saveDir, saveTest, tests, testTotal } from '../progress.js';

const firstLR = input => input.dirs.find(d => d.d === 'left' || d.d === 'right');
const ROW = {
  npc: ['寄り目の限界', '2つに見え始めた距離', '近いほど良い'],
  stereo: ['立体視力', '見分けられた奥行きの差', '小さいほど良い'],
  peri: ['周辺視野', '外側の光に気づけた割合', '大きいほど良い'],
  rt: ['反応速度', '視線を移して「C」を読むまで', '速いほど良い'],
};

// ---------------------------------------------------------------- 1. 寄り目の限界（近点輻輳）
const NPC = {
  key: 'npc', title: '寄り目の限界',
  lines: ['小さな「E」が、ゆっくり目に近づいてきます', 'ずっと見つめて、2つに分かれて見えた瞬間にトリガー', '3回はかります（近くまで1つに見えるほど良い）'],
  voice: 'ひとつめ。寄り目の限界をはかります。2つに見えたら、トリガーを引いてください',
  init(s) {
    s.t = makeLabelSprite('E', '#ffffff', 'rgba(6,14,20,0.95)', '#ffc878'); s.t.scale.setScalar(0.02); s.g.add(s.t);
    s.dir = sph(0, -6, 1); s.vals = []; s.d = 0.6; s.hold = 1.2;
  },
  update(s, dt, input, T) {
    const rec = cm => {
      s.vals.push(cm); sfx.ok(); vibrate(input.rays[0]?.src, 0.5, 40);
      T.fb(`${s.vals.length}回目　${cm.toFixed(1)} cm`, C.green); s.hold = 1.6; s.d = 0.6;
    };
    if (s.hold > 0) { s.hold -= dt; s.d = 0.6; }
    else {
      s.d -= 0.045 * dt;
      if (input.triggers.length) rec(s.d * 100);
      else if (s.d <= 0.04) rec(4);
    }
    s.t.position.copy(s.dir).multiplyScalar(s.d);
    return { done: s.vals.length >= 3 && s.hold <= 0.8, info: `${Math.min(3, s.vals.length + 1)}/3 回目　いま ${Math.round(s.d * 100)} cm` };
  },
  fixation(s) { return s.t.position; },
  value(s) { return mean(s.vals); },
};

// ---------------------------------------------------------------- 2. 立体視力
const STEREO = {
  key: 'stereo', title: '立体視力',
  lines: ['白い玉が左右に2つ出ます。どちらが手前に見えますか？', 'スティックの ← か → で答える（わからなければ勘でOK）', '正解するほど奥行きの差が小さくなります'],
  voice: 'ふたつめ。立体視力です。手前に見える玉の方へ、スティックを倒してください',
  init(s) {
    const mk = () => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: 0xdde8ef, fog: false })); m.visible = false; s.g.add(m); return m; };
    Object.assign(s, { a: mk(), b: mk(), eta: 700, n: 0, N: 18, ok: 0, okRun: 0, fast: true, levels: [], revs: [], lastStep: 0, wait: 0.6, showing: false, fixP: sph(0, 0, 2) });
  },
  trial(s) {
    const D0 = rand(1.7, 2.3), dd = s.eta / 206265 * D0 * D0 / IPD, la = rand(-2, 2), lo = rand(4, 5.5);
    const nearLeft = Math.random() < 0.5;
    const put = (m, lon, d) => { m.position.copy(sph(lon, la, d)); m.scale.setScalar(d * Math.tan(0.55 * D2R)); m.visible = true; };
    put(s.a, -lo, nearLeft ? D0 - dd / 2 : D0 + dd / 2);
    put(s.b, lo, nearLeft ? D0 + dd / 2 : D0 - dd / 2);
    s.ans = nearLeft ? 'left' : 'right'; s.tt = 0; s.showing = true; s.fixP = sph(0, la, D0);
  },
  step(s, dirn) {
    if (s.lastStep && dirn !== s.lastStep) s.revs.push(s.eta);
    s.lastStep = dirn; s.eta = clamp(s.eta * (dirn < 0 ? 0.7 : 1.45), 15, 2400);
  },
  update(s, dt, input, T) {
    if (!s.showing) { s.wait -= dt; if (s.wait <= 0) this.trial(s); }
    else {
      s.tt += dt;
      const d = firstLR(input);
      if (d || s.tt > 5) {
        const ok = !!d && d.d === s.ans;
        s.n++; s.levels.push(s.eta); s.a.visible = s.b.visible = false; s.showing = false; s.wait = 0.45;
        if (ok) {
          s.ok++; sfx.ok(); T.fb(`正解（差 ${Math.round(s.eta)} 秒角）`, C.green); vibrate(d.src, 0.4, 30);
          if (s.fast) this.step(s, -1); else if (++s.okRun >= 2) { s.okRun = 0; this.step(s, -1); }
        } else {
          sfx.ng(); T.fb(d ? `ハズレ（手前は${s.ans === 'left' ? '左' : '右'}）` : '時間切れ', C.red);
          s.fast = false; s.okRun = 0; this.step(s, +1);
        }
      }
    }
    return { done: s.n >= s.N, info: `${Math.min(s.N, s.n + 1)}/${s.N}　手前に見えるのは ← ？ → ？` };
  },
  fixation(s) { return s.fixP; },
  value(s) { return s.revs.length >= 3 ? geomean(s.revs.slice(-4)) : geomean(s.levels.slice(-6)); },
};

// ---------------------------------------------------------------- 3. 周辺視野
const ECC = [15, 25, 35, 45];
const PERI = {
  key: 'peri', title: '周辺視野',
  lines: ['真ん中の点を見つめたまま、目を動かさないで', 'まわりのどこかで一瞬だけ小さな光が出ます', '光った方向（↑↓←→）をスティックで答える'],
  voice: 'みっつめ。周辺視野です。真ん中を見たまま、光った方向を答えてください',
  init(s) {
    s.center = makeOrb(0.016, 0x9fe8f0); s.center.position.copy(sph(0, 0, 2)); s.g.add(s.center);
    s.flash = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), new THREE.MeshBasicMaterial({ color: 0x7d8d9a, fog: false }));
    s.flash.visible = false; s.g.add(s.flash);
    s.list = shuffle(DIRS.flatMap(d => ECC.map(e => ({ d, e }))));
    Object.assign(s, { i: 0, phase: 'pre', wait: 1.0, wsum: 0, wok: 0, ring: Object.fromEntries(ECC.map(e => [e, [0, 0]])) });
  },
  update(s, dt, input, T) {
    faceEye(s.center.userData.face);
    if (s.phase === 'pre') {
      s.wait -= dt;
      if (s.wait <= 0) {
        const { d, e } = s.list[s.i];
        const lon = d === 'right' ? e : d === 'left' ? -e : 0, lat = d === 'up' ? e * 0.62 : d === 'down' ? -e * 0.62 : 0;
        s.flash.position.copy(sph(lon, lat, 2)); s.flash.scale.setScalar(2 * Math.tan(0.5 * D2R)); s.flash.visible = true;
        s.phase = 'resp'; s.tt = 0;
      }
    } else {
      s.tt += dt;
      if (s.tt > 0.15) s.flash.visible = false; // 視線を動かすより早く消える
      const d = input.dirs[0];
      if (d || s.tt > 2.5) {
        const { d: ans, e } = s.list[s.i], ok = !!d && d.d === ans;
        s.wsum += e; s.ring[e][1]++;
        if (ok) { s.wok += e; s.ring[e][0]++; sfx.ok(); T.fb('正解', C.green); } else { sfx.ng(); T.fb(d ? `ハズレ（${DIR_JA[ans]}）` : '見えなかった', C.red); }
        s.i++; s.phase = 'pre'; s.wait = rand(0.6, 1.4); s.flash.visible = false;
      }
    }
    return { done: s.i >= s.list.length, info: `${Math.min(s.list.length, s.i + 1)}/${s.list.length}　真ん中を見たまま、光った方向は？` };
  },
  fixation(s) { return s.center.position; },
  value(s) { return 100 * s.wok / Math.max(1, s.wsum); },
};

// ---------------------------------------------------------------- 4. 反応速度（視線ジャンプ＋読み取り）
const RT = {
  key: 'rt', title: '反応速度',
  lines: ['真ん中の点が消えたら、まわりに「C」が出ます', 'すばやく目を移して、切れ目の向きをスティックで答える', '8方向に出ます。方向ごとの得意・苦手も記録します'],
  voice: 'よっつめ。反応速度です。Cが出たら、すばやく向きを答えてください',
  init(s) {
    s.center = makeOrb(0.016, 0x9fe8f0); s.center.position.copy(sph(0, 0, 2)); s.g.add(s.center);
    s.c = makeLandolt(); s.c.visible = false; s.g.add(s.c);
    Object.assign(s, { list: shuffle([0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]), i: 0, phase: 'pre', wait: 1.0, rts: [], ok: 0 });
  },
  update(s, dt, input, T) {
    faceEye(s.center.userData.face);
    if (s.phase === 'pre') {
      s.wait -= dt;
      if (s.wait <= 0) {
        const a = s.list[s.i] * 45 * D2R;
        s.lon = 20 * Math.cos(a); s.lat = 20 * Math.sin(a) * 0.75;
        s.dir = pick(DIRS); s.c.setup(2, 0.22, s.dir); s.c.position.copy(sph(s.lon, s.lat, 2)); faceEye(s.c);
        s.c.visible = true; s.center.visible = false; s.phase = 'resp'; s.tt = 0; sfx.tick(clamp(s.lon / 20, -1, 1));
      }
    } else {
      s.tt += dt;
      const d = input.dirs[0];
      if (d || s.tt > 3) {
        const ok = !!d && d.d === s.dir;
        recordDir(s.lon, s.lat, ok, s.tt);
        if (ok) { s.ok++; s.rts.push(s.tt); sfx.ok(clamp(s.lon / 20, -1, 1)); T.fb(`${Math.round(s.tt * 1000)} ms`, C.green); vibrate(d.src, 0.4, 30); }
        else { sfx.ng(); T.fb(d ? `ハズレ（${DIR_JA[s.dir]}）` : '時間切れ', C.red); }
        s.i++; s.phase = 'pre'; s.wait = rand(0.7, 1.3); s.c.visible = false; s.center.visible = true;
      }
    }
    return { done: s.i >= s.list.length, info: `${Math.min(s.list.length, s.i + 1)}/${s.list.length}　点が消えたら「C」へ目を移す` };
  },
  fixation(s) { return s.phase === 'resp' ? s.c.position : s.center.position; },
  value(s) { return s.rts.length ? mean(s.rts) * 1000 : 3000; },
  extra(s) { return { rtAcc: Math.round(100 * s.ok / s.list.length) }; },
};

// ---------------------------------------------------------------- 0. 両眼チェック（ワース4灯の考え方）
// 赤 1 つは左目だけ、緑 2 つは右目だけ、白 1 つは両目に見せる。両目で見えていれば 4 つ、
// 片目が休んでいる（抑制）と 2 つか 3 つ、両目の位置がずれていると白が二重になって 5 つに見える。
const WORTH_KEY = { up: 4, left: 2, right: 3, down: 5 };
export const WORTH_SHORT = { 4: '4つ（OK）', 2: '2つ（右目が休んでいる？）', 3: '3つ（左目が休んでいる？）', 5: '5つ（二重？）' };
const WORTH = {
  key: 'worth', title: '両眼チェック',
  lines: ['光る点がいくつに見えるか、スティックで答えます（遠く・近くの2回）', '↑ 4つ　　← 2つ　　→ 3つ　　↓ 5つ', '色は気にせず、見えた数だけを答えてください'],
  voice: 'はじめに、両目で見えているかを確かめます。光る点がいくつ見えるか、スティックで答えてください',
  init(s) {
    s.dots = new THREE.Group(); s.g.add(s.dots);
    const dot = (col, x, y, eye) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: col, fog: false }));
      m.position.set(x, y, 0); if (eye) eyeOnly(m, eye); s.dots.add(m);
    };
    dot(0xff5050, 0, 1, 'L'); dot(0x40ff70, -1, 0, 'R'); dot(0x40ff70, 1, 0, 'R'); dot(0xffffff, 0, -1, null); // ひし形
    s.k = 0; s.ans = []; s.wait = 0.8;
    s.put = () => { const d = [3, 0.4][s.k]; s.dots.position.copy(sph(0, 0, d)); s.dots.scale.setScalar(d * Math.tan(1.5 * D2R)); faceEye(s.dots); };
    s.put();
  },
  update(s, dt, input, T) {
    s.wait -= dt;
    const d = input.dirs[0];
    if (d && s.wait <= 0) {
      const n = WORTH_KEY[d.d]; s.ans.push(n); sfx.ok(); T.fb(`${s.k ? '近く' : '遠く'}：${n}つ`, C.green);
      s.k++; s.wait = 0.8;
      if (s.k < 2) s.put();
    }
    return { done: s.k >= 2, info: `${s.k ? '近く（40 cm）' : '遠く（3 m）'}：点はいくつ？　↑4つ ←2つ →3つ ↓5つ` };
  },
  fixation(s) { return s.dots.position; },
  value(s) { return s.ans.slice(); },
};

const PARTS = [WORTH, NPC, STEREO, PERI, RT];

export const vtest = {
  id: 'vtest', name: '視機能テスト', sub: '5項目・約4分', scored: false, untimed: true, headCheck: true, pointer: 'none',
  howto: ['両目で見えているかの確認と、寄り目の限界・立体視力・周辺視野・反応速度を数字ではかります', '週に1回くらい受けると、伸びがレーダーチャートで分かります', '各項目の前に説明が出ます。トリガーで次へ進みます'],
  muscles: '測定（両目の連携・内直筋の寄せる力・視野・視線ジャンプ）',
  basis: '眼科の検査（ワース4灯・近点輻輳・立体視・視野・反応）の考え方を使った簡易チェック。医療用の検査ではありません',
  caution: '周辺視野の項目で光が一瞬点きます（光の点滅に敏感な人は注意）',
  timeText: '約4分',
  init(ctx) {
    this.ctx = ctx; this.k = -1; this.s = null; this.finished = false; this.saved = false; this.rec = { at: Date.now() }; this.extra = {};
    this.prev = tests.length ? tests[tests.length - 1] : null;
    this.intro = new Panel(1.8, 0.66, 500);
    place(this.intro.mesh, ctx.root, 0, 3, 2.0);
    this.nextPart();
  },
  nextPart() {
    if (this.s) { this.ctx.root.remove(this.s.g); this.rec[PARTS[this.k].key] = PARTS[this.k].value(this.s); Object.assign(this.extra, PARTS[this.k].extra?.(this.s) || {}); }
    this.k++; this.s = null;
    if (this.k >= PARTS.length) { this.finished = true; return; }
    const P = PARTS[this.k];
    this.intro.draw([
      { t: `${this.k + 1}/${PARTS.length}　${P.title}`, s: 0.09, b: true, c: C.amber },
      ...P.lines.map(t => ({ t, s: 0.052, c: C.white })),
      { t: 'トリガーを引くと始まります', s: 0.05, b: true, c: C.green },
    ], { stroke: '#ffc878' });
    this.intro.mesh.visible = true; this.introT = 0;
    speak(P.voice);
  },
  update(dt, input) {
    if (this.finished) return { score: 0, info: '', done: true };
    const P = PARTS[this.k];
    if (!this.s) {
      this.introT += dt;
      if (this.introT > 0.6 && input.triggers.length) {
        this.intro.mesh.visible = false;
        this.s = { g: new THREE.Group() }; this.ctx.root.add(this.s.g); P.init(this.s); sfx.go();
      }
      return { score: 0, info: 'トリガーで開始', sub: `項目 ${this.k + 1}/${PARTS.length}　${P.title}` };
    }
    const r = P.update(this.s, dt, input, { fb: this.ctx.fb });
    if (r.done) { sfx.level(); this.nextPart(); }
    return { score: 0, info: r.info, sub: `項目 ${this.k + 1}/${PARTS.length}　${P.title}`, done: this.finished };
  },
  fixation() { return this.s ? PARTS[this.k].fixation(this.s) : null; },
  result() {
    const rec = Object.assign(this.rec, this.extra);
    if (!this.saved) { this.saved = true; saveTest(rec); saveDir(); }
    const prev = this.prev, first = tests.length > 2 ? tests[0] : null;
    const T = testTotal(rec), Tp = testTotal(prev);
    const lines = AXES.map(ax => `${ROW[ax.key][0]} ${ax.fmt(rec[ax.key])}　${diffText(ax, rec[ax.key], prev?.[ax.key])}`);
    if (rec.worth?.length === 2) lines.unshift(`両眼チェック 遠く ${WORTH_SHORT[rec.worth[0]]}・近く ${WORTH_SHORT[rec.worth[1]]}`);
    return {
      score: T, lines,
      panel: (ctx, k, p) => {
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = C.white; ctx.font = `700 ${0.075 * k}px ${FONT}`; ctx.fillText('視機能テスト　結果', 0.08 * k, 0.1 * k);
        ctx.fillStyle = C.amber; ctx.font = `700 ${0.062 * k}px ${FONT}`;
        ctx.fillText(`総合 ${T} 点${Tp != null ? `（前回 ${Tp} 点・${T - Tp >= 0 ? '+' : ''}${T - Tp}）` : '（初回の記録）'}`, 0.08 * k, 0.2 * k);
        const w = rec.worth;
        if (w?.length === 2) { // 両眼チェック
          const ok = w.every(n => n === 4);
          ctx.font = `400 ${0.034 * k}px ${FONT}`; ctx.fillStyle = ok ? C.green : C.amber;
          ctx.fillText(ok ? '両眼チェック：遠く・近くとも 4つ（両目で見えている）'
            : `両眼チェック：遠く ${WORTH_SHORT[w[0]]}・近く ${WORTH_SHORT[w[1]]} → 気になるときは眼科で両眼視の検査を`, 0.08 * k, 0.265 * k, p.w * 0.6 * k);
        }
        AXES.forEach((ax, i) => {
          const y = (0.33 + i * 0.145) * k;
          ctx.fillStyle = C.cyan; ctx.font = `700 ${0.05 * k}px ${FONT}`; ctx.fillText(ROW[ax.key][0], 0.08 * k, y);
          ctx.fillStyle = C.white; ctx.font = `700 ${0.055 * k}px ${FONT}`; ctx.fillText(ax.fmt(rec[ax.key]) + (ax.key === 'rt' ? `（正解 ${rec.rtAcc}%）` : ''), 0.42 * k, y);
          const dtx = diffText(ax, rec[ax.key], prev?.[ax.key]);
          ctx.font = `400 ${0.036 * k}px ${FONT}`;
          ctx.fillStyle = dtx.startsWith('▲') ? C.green : dtx.startsWith('▼') ? C.red : C.dim;
          ctx.fillText(dtx || ROW[ax.key][1], 0.42 * k, y + 0.055 * k);
          ctx.fillStyle = C.dim; ctx.fillText(ROW[ax.key][2], 0.08 * k, y + 0.055 * k);
        });
        ctx.fillStyle = C.dim; ctx.font = `400 ${0.032 * k}px ${FONT}`;
        ctx.fillText('VR の中での目安です（医療用の検査ではありません）。体調や時間帯でも変わります', 0.08 * k, (p.h - 0.05) * k);
        // レーダー
        const cx = p.w * 0.77 * k, cy = 0.5 * k, R = 0.27 * k;
        drawRadar(ctx, cx, cy, R, [
          { rec: first, color: '#6b7f8c', dash: true, width: 2 },
          { rec: prev, color: '#7adcea', dash: true, width: 3 },
          { rec, color: '#ffc878', fill: 'rgba(255,200,120,0.22)', width: 4 },
        ]);
        ctx.font = `400 ${0.034 * k}px ${FONT}`; ctx.textAlign = 'center';
        const leg = [['今回', '#ffc878'], prev && ['前回', '#7adcea'], first && ['初回', '#8fa3b0']].filter(Boolean);
        leg.forEach(([t, c], i) => { ctx.fillStyle = c; ctx.fillText(`━ ${t}`, cx + (i - (leg.length - 1) / 2) * 0.17 * k, (p.h - 0.08) * k); });
      },
    };
  },
};
