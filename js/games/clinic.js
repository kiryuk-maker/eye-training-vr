// 医療（視能訓練・めまいのリハビリ）で使われる方法をもとにした種目
//   融像トレーニング：左右の目に別々の絵を見せ、ずらし量（プリズム量 Δ）を変えて、1つに見えたまま寄せる・開く力を練習する
//   首ふり読み取り　：「C」を見つめたまま首を振り、首ふり中にどれだけ細かく読めるかを練習する（注視安定化・動的視力）
// どちらも医療用の検査・治療の代わりにはならない。数値は VR の中での目安。
import { THREE, D2R, IPD, renderer, sph } from '../engine.js';
import { clamp, geomean, mean, pick } from '../util.js';
import { lv, settings } from '../settings.js';
import { beep, sfx, speak } from '../audio.js';
import { C, faceEye, Panel, place } from '../ui.js';
import { headMotion, vibrate } from '../input.js';
import { DIRS, eyeOnly, makeLandolt, makeOrb } from '../objects.js';
import { history } from '../progress.js';
import { firstDir } from './common.js';

// 説明パネル（絵の下に出す）
function stepPanel(root) { const p = new Panel(1.5, 0.3, 500); place(p.mesh, root, 0, -17, 1.4); return p; }
function drawStep(p, title, lines) {
  p.draw([{ t: title, s: 0.07, b: true, c: C.amber }, ...lines.map(t => ({ t, s: 0.04, c: C.white }))], { stroke: '#ffc878' });
}

// ================================================================ 融像トレーニング
const F_DIST = 1.5;                               // 絵までの距離（m）
const VERG0 = 2 * Math.atan(IPD / 2 / F_DIST);    // この距離でもともと必要な寄り目の角度（rad）
const F_STEPS = {
  check: {
    title: '両目チェック', lines: ['絵が1つに見えて、上の赤い「L」と下の青い「R」が両方見えますか？', '両方見える → トリガー　　片方しか見えない → スティックを下へ'],
    voice: '絵が1つに見えて、上の赤いLと下の青いRが、両方見えたらトリガーを引いてください',
  },
  bo: {
    title: '寄せる力', lines: ['絵がだんだん手前に寄ってきます。1つに見え続けるように目を寄せよう', '2つに分かれたら、トリガー'],
    voice: '寄せる力です。絵が1つに見え続けるように目を寄せて、2つに分かれたらトリガーを引いてください',
  },
  boRec: { title: '寄せる力（戻り）', lines: ['ずらしが少しずつ戻ります', 'また1つに見えたら、トリガー'], voice: 'また1つに見えたら、トリガーを引いてください' },
  bi: {
    title: '開く力', lines: ['絵がだんだん奥へ離れていきます。1つに見え続けるように目をゆるめよう', '2つに分かれたら、トリガー'],
    voice: '開く力です。絵が1つに見え続けるように目をゆるめて、2つに分かれたらトリガーを引いてください',
  },
  biRec: { title: '開く力（戻り）', lines: ['ずらしが少しずつ戻ります', 'また1つに見えたら、トリガー'], voice: 'また1つに見えたら、トリガーを引いてください' },
  flip: {
    title: '切り替え（30秒）', lines: ['寄せる・開くが交互に切り替わります', '1つに見えたら、すぐトリガー → 次に切り替わる'],
    voice: '最後は切り替えです。絵が1つに見えたら、すぐにトリガーを引いてください',
  },
};
const F_ORDER = ['check', 'bo', 'boRec', 'bi', 'biRec', 'flip'];
const F_MAX = { bo: 40, bi: 20 };        // ずらしの上限（Δ）。これ以上は求めない
const F_RATE = { bo: 1.5, bi: 1.0 };     // ずらしを増やす速さ（Δ/秒）
const F_FLIP = [8, -4];                  // 切り替えの 2 つの量（寄せる 8Δ ⇔ 開く 4Δ）

// 共通の絵（二重丸・十字・四すみの形）に、片目だけの印（左目＝上の赤い L、右目＝下の青い R）を足す
function fusionPicture(eye) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const x = cv.getContext('2d');
  x.fillStyle = 'rgba(6,14,22,0.92)'; x.beginPath(); x.arc(256, 256, 252, 0, 7); x.fill();
  x.strokeStyle = '#e8f2f8'; x.lineWidth = 10; x.beginPath(); x.arc(256, 256, 205, 0, 7); x.stroke();
  x.lineWidth = 6; x.beginPath(); x.arc(256, 256, 110, 0, 7); x.stroke();
  x.beginPath(); x.moveTo(256, 190); x.lineTo(256, 322); x.moveTo(190, 256); x.lineTo(322, 256); x.stroke();
  x.fillStyle = '#ffc878'; x.fillRect(244, 244, 24, 24);
  x.fillStyle = '#7adcea';
  const at = a => [256 + 160 * Math.cos(a), 256 + 160 * Math.sin(a)];
  let [cx, cy] = at(-Math.PI * 3 / 4); x.beginPath(); x.arc(cx, cy, 22, 0, 7); x.fill();                              // ●
  [cx, cy] = at(-Math.PI / 4); x.beginPath(); x.moveTo(cx, cy - 24); x.lineTo(cx + 24, cy + 18); x.lineTo(cx - 24, cy + 18); x.fill(); // ▲
  [cx, cy] = at(Math.PI / 4); x.fillRect(cx - 20, cy - 20, 40, 40);                                                        // ■
  [cx, cy] = at(Math.PI * 3 / 4); x.beginPath();                                                                            // ★
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 10 : 25, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  x.fill();
  x.font = '700 76px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (eye === 'L') { x.fillStyle = '#ff6b6b'; x.fillText('L', 256, 92); } else { x.fillStyle = '#6bb8ff'; x.fillText('R', 256, 420); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  m.renderOrder = 5;
  return eyeOnly(m, eye);
}
const fmtPD = v => (v == null ? '-' : `${Math.round(v)}Δ`);

export const fusion = {
  id: 'fusion', name: '融像トレーニング', sub: '左右別の絵で寄せる・開く', clinic: true, scored: false, untimed: true,
  headCheck: true, pointer: 'none', timeText: '約3分（B/Y でいつでも止める）',
  howto: ['左右の目に、少しずつずらした絵を見せます。1つの絵に見え続けるように、目を寄せたりゆるめたりします', '2つに分かれたらトリガー、また1つに戻ったらトリガー。最後に「切り替え」をします', '上の赤い「L」と下の青い「R」が両方見えていれば、両目を使えています'],
  muscles: '内直筋（寄せる）・外直筋（開く）と、左右の像を1つにまとめる力（融像）',
  basis: '輻輳不全の視能訓練（ベクトグラムやコンピューターを使う融像訓練）を参考にした方法。自宅だけでの効果は限定的とされます',
  caution: '斜視・弱視の治療中は医師の許可なく行わない。2つに見えたまま戻らない・頭痛がするときはすぐ中止',
  init(ctx) {
    this.ctx = ctx; const r = ctx.root;
    this.picL = fusionPicture('L'); this.picR = fusionPicture('R'); r.add(this.picL, this.picR);
    this.panel = stepPanel(r);
    Object.assign(this, { i: -1, pd: 0, t: 0, since: 0, zeroT: 0, pause: 0, res: { supp: null }, flips: 0, misses: 0, fi: 0, done: false });
    this.prev = history('fusion').last();
    this.setPd(0); this.next();
  },
  next() {
    this.i++; this.t = 0; this.since = 0; this.zeroT = 0;
    if (this.i >= F_ORDER.length) { this.done = true; return; }
    const key = F_ORDER[this.i], st = F_STEPS[key];
    drawStep(this.panel, `${this.i + 1}/${F_ORDER.length}　${st.title}`, st.lines);
    speak(st.voice);
    this.pause = key.endsWith('Rec') ? 0 : 1.5; // 新しい課題の前は、ずらし 0 で少し休む
  },
  // ずらし量 pd（Δ、正 = 寄せる）。左目の絵を右へ、右目の絵を左へ半分ずつ動かすと、寄り目が必要になる
  setPd(pd) {
    this.pd = pd;
    const half = Math.atan(pd / 100) / 2 / D2R;
    this.picL.position.copy(sph(half, 0, F_DIST)); this.picR.position.copy(sph(-half, 0, F_DIST));
    faceEye(this.picL); faceEye(this.picR);
  },
  update(dt, input) {
    if (this.done) return { score: 0, info: '', done: true };
    const key = F_ORDER[this.i], st = F_STEPS[key], trig = input.triggers.length > 0, d = firstDir(input);
    const label = `${this.i + 1}/${F_ORDER.length}　${st.title}`;
    this.t += dt; this.since += dt;
    if (this.pause > 0) {
      this.pause -= dt; this.setPd(this.pd * Math.max(0, 1 - dt * 6));
      return { score: 0, info: '目を楽にして、1つの絵を見る', sub: label };
    }
    let pd = this.pd;
    const src = input.rays[input.triggers[0]]?.src;
    if (key === 'check') {
      if (trig) { this.res.supp = false; sfx.ok(); this.next(); }
      else if (d?.d === 'down') {
        this.res.supp = true; sfx.ng(); this.ctx.fb('片方の印が見えない：片目が休んでいる可能性', C.amber);
        speak('片方の目が休んでいるかもしれません。無理をせず、気になるときは眼科で相談してください'); this.next();
      } else if (this.t > 25) this.next();
    } else if (key === 'bo' || key === 'bi') {
      const out = key === 'bo' ? 1 : -1;
      pd = out > 0 ? Math.min(F_MAX.bo, pd + F_RATE.bo * dt) : Math.max(-F_MAX.bi, pd - F_RATE.bi * dt);
      if (trig) { this.res[key] = Math.abs(pd); sfx.tick(); vibrate(src, 0.5, 40); this.ctx.fb(`${fmtPD(Math.abs(pd))} で2つに`, C.cyan); this.next(); }
      else if (Math.abs(pd) >= F_MAX[key]) {
        this.res[key] = F_MAX[key]; this.res[key + 'Max'] = true; sfx.level();
        this.ctx.fb(`上限（${F_MAX[key]}Δ）まで1つに見えた！`, C.green); this.i++; this.next(); // 戻りの測定は飛ばす
      }
    } else if (key === 'boRec' || key === 'biRec') {
      pd = pd > 0 ? Math.max(0, pd - 2 * dt) : Math.min(0, pd + 2 * dt);
      if (trig) { this.res[key] = Math.abs(pd); sfx.ok(); vibrate(src, 0.4, 30); this.ctx.fb(`${fmtPD(Math.abs(pd))} で1つに戻った`, C.green); this.next(); }
      else if (pd === 0 && (this.zeroT += dt) > 3) { this.res[key] = 0; this.ctx.fb('ずらし0まで戻りました。目を閉じて少し休もう', C.amber); this.next(); }
    } else if (key === 'flip') {
      pd += (F_FLIP[this.fi] - pd) * Math.min(1, dt * 8);
      if (trig && this.since > 0.35) { this.flips++; this.fi ^= 1; this.since = 0; sfx.tick(this.fi ? -0.5 : 0.5); vibrate(src, 0.3, 25); }
      else if (this.since > 10) { this.misses++; this.fi ^= 1; this.since = 0; this.ctx.fb('むずかしければ、次へ切り替えます', C.dim); }
      if (this.t >= 30) { this.res.flips = this.flips; this.res.misses = this.misses; sfx.level(); this.next(); }
    }
    this.setPd(pd);
    const now = `いま ${fmtPD(Math.abs(pd))}（${pd >= 0 ? '寄せる' : '開く'}）`;
    const info = key === 'check' ? 'L と R が両方見える → トリガー　片方だけ → スティック↓'
      : key === 'flip' ? `切り替え ${this.flips} 回　残り ${Math.max(0, Math.ceil(30 - this.t))} 秒`
        : key.endsWith('Rec') ? `${now}　1つに戻ったらトリガー` : `${now}　2つに分かれたらトリガー`;
    return { score: 0, info, sub: renderer.xr.isPresenting ? label : `${label}（PC では左右の絵が重なって見えます）`, done: this.done };
  },
  // 2 つの絵が 1 つに重なって見える点（寄り目の角度から逆算）。目の記録・筋肉の図に使う
  fixation() {
    const v = VERG0 + Math.atan(this.pd / 100);
    return v <= 0.002 ? new THREE.Vector3(0, 0, -50) : new THREE.Vector3(0, 0, -(IPD / 2) / Math.tan(v / 2));
  },
  result() {
    const r = this.res, p = this.prev, complete = r.flips != null;
    if (complete) history('fusion').push({ at: Date.now(), bo: r.bo ?? null, boRec: r.boRec ?? null, bi: r.bi ?? null, biRec: r.biRec ?? null, flips: r.flips, supp: r.supp });
    const was = (now, before) => (now != null && before != null ? `（前回 ${fmtPD(before)}）` : '');
    const brk = k => (r[k + 'Max'] ? `${fmtPD(r[k])}以上` : fmtPD(r[k]));
    const lines = [
      `寄せる力：${brk('bo')} で2つに → ${fmtPD(r.boRec)} で戻る${was(r.bo, p?.bo)}`,
      `開く力：${brk('bi')} で2つに → ${fmtPD(r.biRec)} で戻る${was(r.bi, p?.bi)}`,
      `切り替え：${r.flips ?? '-'} 回／30秒${r.flips != null && p?.flips != null ? `（前回 ${p.flips} 回）` : ''}`,
      r.supp === true ? '両目チェック：片方の印が見えなかった（片目が休んでいる可能性）→ 気になるときは眼科へ'
        : r.supp === false ? '両目チェック：L・R とも見えた（両目を使えている）' : '両目チェック：回答なし',
      'Δ（プリズム）は左右の絵のずらし量。大きいほど、たくさん寄せる・開くことができた',
    ];
    if (!complete) lines.unshift('とちゅうで終了（記録は保存していません）');
    return { score: 0, lines };
  },
};

// ================================================================ 首ふり読み取り（注視安定化・動的視力）
const V_DIST = 1.5, V_STILL = 12, V_SHAKE = 16;
export const vorRead = {
  id: 'vor', name: '首ふり読み取り', sub: '首を振りながら読む', clinic: true, scored: false, untimed: true,
  headCheck: false, pointer: 'none', timeText: '約2分（B/Y でいつでも止める）',
  howto: ['「C」を見つめたまま、顔を左右に小さく振ります（目は「C」から離さない）', 'はじめは顔を止めて答える → 次に、音に合わせて首を振りながら答える', '首を振っている間だけ「C」が出ます。切れ目の向きをスティックで'],
  muscles: '頭と逆向きに目を動かす反射（前庭動眼反射）＋外直筋・内直筋',
  basis: 'めまいのリハビリ（前庭リハビリ）の注視安定化練習（VOR×1）と、動的視力検査をもとにした練習',
  caution: '首・肩を痛めている人、めまいの発作中の人はやらない。座って（寝たままではやらない）、左右20°くらいの小さな首ふりで。気分が悪くなったらすぐやめる',
  init(ctx) {
    this.ctx = ctx; const r = ctx.root, pos = sph(0, 0, V_DIST);
    this.c = makeLandolt(); this.c.position.copy(pos); this.c.visible = false; r.add(this.c); faceEye(this.c);
    this.mark = makeOrb(0.012, 0x9fe8f0); this.mark.position.copy(pos); r.add(this.mark); faceEye(this.mark.userData.face); // 「C」が出ていない間に見る点
    this.panel = stepPanel(r);
    this.xr = renderer.xr.isPresenting;
    this.thr = [40, 60, 80][settings.level];    // 「C」を出す首の速さ（°/秒）
    this.beat = 0.6 / lv().speed;                // 首ふりの合図の間隔（秒）
    Object.assign(this, {
      phase: 'still', gap: lv().gap * 0.9, levels: { still: [], shake: [] }, ok: { still: 0, shake: 0 }, n: { still: 0, shake: 0 },
      showing: false, showT: 0, wait: 1.5, calm: 0, beatT: 0, side: 1, speeds: [], done: false, prev: history('vor').last(),
      fast: true, // はじめは大きく縮め、1 回まちがえたら細かく（測る回数が少なくても、その人の見え方に近づける）
    });
    this.phaseText();
  },
  phaseText() {
    const still = this.phase === 'still';
    drawStep(this.panel, still ? '1/2　顔を止めて読む' : '2/2　首を振りながら読む', still
      ? ['顔を動かさず、「C」の切れ目の向きをスティックで答える', `${V_STILL} 回`]
      : ['音に合わせて、顔を左右に小さく振る（左右20°くらい）。目は「C」の場所から離さない', `「C」は首を振っている間だけ出ます。${V_SHAKE} 回`]);
    speak(still ? '顔を止めたまま、Cの向きを答えてください' : '次は、音に合わせて顔を左右に小さく振りながら、Cの向きを答えてください。目はCから離さないで');
  },
  show() {
    this.dir = pick(DIRS); this.c.setup(V_DIST, this.gap, this.dir);
    this.c.visible = true; this.mark.visible = false; this.showing = true; this.showT = 0;
    this.levels[this.phase].push(this.gap);
    if (this.phase === 'shake') this.speeds.push(this.xr ? Math.abs(headMotion.yawRate) : this.thr);
  },
  judge(ok, src) {
    const ph = this.phase; this.n[ph]++;
    if (ok) { this.ok[ph]++; sfx.ok(); vibrate(src, 0.4, 30); this.gap *= this.fast ? 0.7 : 0.85; }
    else { sfx.ng(); this.ctx.fb('ハズレ', C.red); this.fast = false; this.gap *= 1.25; }
    this.gap = clamp(this.gap, 0.08, 1.2);
    this.c.visible = false; this.mark.visible = true; this.showing = false; this.wait = ph === 'still' ? 0.6 : 0.4;
  },
  threshold(ph) { const L = this.levels[ph]; return L.length ? geomean(L.slice(-6)) : null; },
  update(dt, input) {
    if (this.done) return { score: 0, info: '', done: true };
    const still = this.phase === 'still', d = firstDir(input);
    // PC では首の速さを測れないので、首を振っている扱いにする
    const sp = this.xr ? headMotion.speed : 0, yr = this.xr ? Math.abs(headMotion.yawRate) : (still ? 0 : this.thr + 10);
    if (!still && (this.beatT -= dt) <= 0) { // 首ふりの合図（左右交互の音）
      this.beatT = this.beat; this.side = -this.side;
      beep(this.side > 0 ? 880 : 660, 0.05, 0.05, 'sine', this.side * 0.6);
    }
    if (this.showing) {
      this.showT += dt;
      const showMax = still ? 4 : 0.4; // 首ふり中は一瞬だけ見せる
      if (!still && this.showT > showMax) { this.c.visible = false; this.mark.visible = true; }
      if (d) this.judge(d.d === this.dir, d.src);
      else if (this.showT > showMax + 2) { this.judge(false); this.ctx.fb('時間切れ', C.red); }
    } else if ((this.wait -= dt) <= 0) {
      if (still) { this.calm = sp < 15 ? this.calm + dt : 0; if (this.calm > 0.3) this.show(); }
      else if (yr >= this.thr) this.show();
    }
    if (!this.showing && still && this.n.still >= V_STILL) {
      this.phase = 'shake'; this.gap = Math.min(1.2, (this.threshold('still') || this.gap) * 1.3); this.fast = true; this.wait = 2.5; this.phaseText();
    } else if (!this.showing && !still && this.n.shake >= V_SHAKE) { this.done = true; sfx.level(); }
    const info = still
      ? (this.xr && sp >= 15 ? '顔を止めてください' : `顔を止めて「C」を読む　${this.n.still}/${V_STILL}`)
      : `首の速さ ${Math.round(yr)}°/秒（目標 ${this.thr} 以上）　${this.n.shake}/${V_SHAKE}`;
    return { score: 0, info, sub: this.xr ? (still ? '1/2　顔を止めて読む' : '2/2　首を振りながら読む') : 'PC では首の速さを測れないため、自動で「C」を出します', done: this.done };
  },
  fixation() { return this.c.position; },
  result() {
    const st = this.threshold('still'), dy = this.threshold('shake'), p = this.prev;
    const loss = st && dy ? Math.log10(dy / st) : null; // logMAR の差（0.1 = 視力表の 1 段）
    const complete = this.n.shake >= V_SHAKE;
    const avg = this.speeds.length ? Math.round(mean(this.speeds)) : null;
    if (complete) history('vor').push({ at: Date.now(), still: st, shake: dy, loss, speed: avg });
    const am = g => (g == null ? '-' : `${(g * 60).toFixed(1)}分角`);
    const steps = v => `${Math.max(0, v * 10).toFixed(1)} 段`;
    const lines = [
      `読めた切れ目　顔を止めて ${am(st)}・首ふり中 ${am(dy)}`,
      `首ふりで ${loss == null ? '-' : steps(loss)} 見えにくくなった${loss != null && p?.loss != null ? `（前回 ${steps(p.loss)}）` : ''}`,
      `首の速さ 平均 ${avg ?? '-'}°/秒　正解 ${this.ok.still}/${this.n.still}・${this.ok.shake}/${this.n.shake}`,
      loss != null && loss >= 0.3 ? '首ふりで見えにくくなる差が大きめです' : '1段 = 視力表の1行ぶん（小さいほど、首を振っても見えている）',
      '首を振るとめまい・視界の揺れがあるときは、耳鼻咽喉科（めまい外来）へ',
      '医療用の検査はもっと速い首ふり（120〜180°/秒）で行います。検査の代わりにはなりません',
    ];
    if (!complete) lines.unshift('とちゅうで終了（記録は保存していません）');
    return { score: 0, lines };
  },
};
