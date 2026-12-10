// 奥行きを使う種目：遠近トレーニング・ブランコ・ブロックストリング
// ================================================================ 4. 遠近トレーニング（奥行きが変わる）
import { THREE, D2R, sph } from '../engine.js';
import { fmtDist, pick, rand, smooth } from '../util.js';
import { lv } from '../settings.js';
import { beep, sfx, speak } from '../audio.js';
import { C, faceEye } from '../ui.js';
import { vibrate } from '../input.js';
import { DIR_JA, DIRS, makeGlow, makeLandolt, makeOrb, rod, stretch } from '../objects.js';
import { BEADS, firstDir, landoltBase, STR_F, STR_N } from './common.js';

export const depth = {
  id: 'depth', name: '遠近トレーニング', sub: '奥行きの追従・ジャンプ', scored: true,
  howto: ['前半：近づいたり遠ざかったりする玉を目で追い、「C」が出たら向きを答える', '後半：手前と奥に交互に出る「C」へ、すばやく目を寄せ直す', '玉が2つに見えたら無理せず、遠ざかるのを待とう'],
  muscles: '内直筋（寄り目）⇔ 外直筋（開き目）', headCheck: true, pointer: 'none',
  init(ctx) {
    this.ctx = ctx;
    this.orb = makeOrb(0.016, 0x9fe8f0); ctx.root.add(this.orb);
    this.c = makeLandolt(); this.c.visible = false; ctx.root.add(this.c);
    Object.assign(this, {
      t: 0, half: ctx.sec / 2, phase: 0, score: 0, gapDeg: lv().gap, ok: [0, 0], n: [0, 0], nearest: 99, rts: [],
      cT: 2.0, cShow: 0, cAns: true, d: 4, pos: new THREE.Vector3(0, 0, -4), near: true, state: 'wait', wait: 0.6,
    });
  },
  judge(ok, d, src) {
    const ph = this.phase; this.n[ph]++;
    if (ok) {
      this.ok[ph]++; this.nearest = Math.min(this.nearest, d);
      const pts = 100 + (d < 0.6 ? 50 : 0) + (ph ? Math.round(Math.max(0, 1.6 - this.trialT) * 80) : 0);
      this.score += pts; sfx.ok(); vibrate(src, 0.5, 40);
      this.ctx.fb(`+${pts}（${fmtDist(d)}）`, C.green);
      this.gapDeg = Math.max(0.15, this.gapDeg * 0.9);
    } else {
      sfx.ng(); this.ctx.fb(`ハズレ（正解 ${DIR_JA[this.dir]}）`, C.red);
      this.gapDeg = Math.min(0.9, this.gapDeg * 1.2);
    }
  },
  update(dt, input) {
    this.t += dt;
    const d0 = firstDir(input);
    if (this.phase === 0 && this.t >= this.half) {
      this.phase = 1; this.orb.visible = false; this.c.visible = false; this.state = 'wait'; this.wait = 0.8;
      sfx.level(); this.ctx.fb('後半：遠近ジャンプ', C.cyan); speak('後半。手前と奥に、交互に出ます');
    }
    if (this.phase === 0) {
      // 遠く（4.5 m）⇔ 近く（lv().near）を対数でなめらかに往復しながら、少し左右上下にも動く
      const P = 9 / lv().speed, u = 0.5 + 0.5 * Math.cos(2 * Math.PI * this.t / P);
      this.d = Math.exp(Math.log(lv().near) + (Math.log(4.5) - Math.log(lv().near)) * u);
      this.pos = sph(7 * Math.sin(2 * Math.PI * this.t / 13), -4 + 3 * Math.sin(2 * Math.PI * this.t / 7), this.d);
      this.orb.position.copy(this.pos); faceEye(this.orb.userData.face);
      this.cT -= dt;
      if (this.cT <= 0 && this.cShow <= 0) { this.dir = pick(DIRS); this.cShow = 1.2; this.cAns = false; this.trialT = 0; this.cT = rand(1.8, 2.8); }
      if (this.cShow > 0) {
        this.cShow -= dt; this.trialT += dt;
        this.c.setup(this.d, this.gapDeg, this.dir); this.c.position.copy(this.pos); faceEye(this.c);
        this.c.visible = !this.cAns && this.cShow > 0; this.orb.visible = !this.c.visible;
        if (d0 && !this.cAns) { this.cAns = true; this.judge(d0.d === this.dir, this.d, d0.src); }
        if (this.cShow <= 0 && !this.cAns) { this.cAns = true; this.n[0]++; this.ctx.fb('見のがした', C.dim); this.gapDeg = Math.min(0.9, this.gapDeg * 1.1); }
      } else { this.c.visible = false; this.orb.visible = true; }
      return { score: this.score, info: `前半：奥行きの追従　いま ${fmtDist(this.d)}${this.d < 0.6 ? '　寄り目！' : ''}　正解 ${this.ok[0]}/${this.n[0]}` };
    }
    // 後半：手前と奥に交互
    if (this.state === 'wait') {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.near = !this.near;
        const d = this.near ? rand(lv().near + 0.04, 0.5) : rand(3.5, 6);
        this.d = d; this.pos = this.near ? sph(rand(-8, 8), rand(-10, -2), d) : sph(rand(-14, 14), rand(-3, 8), d);
        this.dir = pick(DIRS); this.c.setup(d, this.gapDeg, this.dir); this.c.position.copy(this.pos); faceEye(this.c);
        this.c.visible = true; this.state = 'show'; this.trialT = 0;
        beep(this.near ? 1100 : 440, 0.12, 0.1); // 高い音 = 手前、低い音 = 奥
      }
    } else {
      this.trialT += dt;
      const limit = 2.6 * lv().limit;
      if (d0 || this.trialT > limit) {
        if (d0) { this.judge(d0.d === this.dir, this.d, d0.src); if (d0.d === this.dir) this.rts.push(this.trialT); }
        else { this.n[1]++; sfx.ng(); this.ctx.fb('時間切れ', C.red); this.gapDeg = Math.min(0.9, this.gapDeg * 1.2); }
        this.c.visible = false; this.state = 'wait'; this.wait = 0.3;
      }
    }
    return { score: this.score, info: `後半：遠近ジャンプ（${this.near ? '手前' : '奥'}）　正解 ${this.ok[1]}/${this.n[1]}` };
  },
  fixation() { return this.pos; },
  result() {
    const avg = this.rts.length ? (this.rts.reduce((a, b) => a + b, 0) / this.rts.length).toFixed(2) + ' 秒' : '-';
    return {
      score: this.score, lines: [
        `前半（奥行きの追従）正解 ${this.ok[0]}/${this.n[0]}　後半（遠近ジャンプ）正解 ${this.ok[1]}/${this.n[1]}・平均 ${avg}`,
        `「C」が読めたいちばん近い距離 ${this.nearest < 99 ? fmtDist(this.nearest) : '-'}`,
      ],
    };
  },
};

// ================================================================ 5. ブランコ（大きく前後に揺れる）
// 目の高さより少し上に支点、ロープ 2.2 m。いちばん手前で約 50 cm、奥で約 4 m、下では足元近くまで来る
const SW = { pivot: new THREE.Vector3(0, 1.0, -2.4), L: 2.2, half: 0.3, floor: -1.2 };
export const swing = {
  id: 'swing', name: 'ブランコ', sub: '大きな前後の揺れを追う', scored: false,
  howto: ['ブランコが大きく前後に揺れます。座面の光る玉を、目だけでずっと追いかけよう', '手前に来たら寄り目、奥へ行ったら遠くを見る。だんだん大きく揺れます'],
  muscles: '内直筋・外直筋（寄り目⇔開き目）＋上下の直筋', headCheck: true, pointer: 'none',
  init(ctx) {
    this.ctx = ctx; const r = ctx.root, P = SW.pivot, w = SW.half + 0.2;
    // 枠：上の横棒と、前後に開いた 4 本の脚
    const bar = rod(0.03, 0x6f8796); stretch(bar, new THREE.Vector3(-w - 0.1, P.y, P.z), new THREE.Vector3(w + 0.1, P.y, P.z)); r.add(bar);
    for (const sx of [-1, 1]) for (const dz of [-0.9, 0.9]) {
      const leg = rod(0.03, 0x6f8796); stretch(leg, new THREE.Vector3(sx * w, P.y, P.z), new THREE.Vector3(sx * (w + 0.25), SW.floor, P.z + dz)); r.add(leg);
    }
    this.ropes = [rod(0.008, 0xc9b48a), rod(0.008, 0xc9b48a)]; this.ropes.forEach(m => r.add(m));
    this.seat = new THREE.Mesh(new THREE.BoxGeometry(SW.half * 2, 0.035, 0.2), new THREE.MeshStandardMaterial({ color: 0xb07a4a, roughness: 0.6 }));
    r.add(this.seat);
    this.orb = makeOrb(0.045, 0xffc860); r.add(this.orb);
    Object.assign(this, { t: 0, sec: ctx.sec, swings: 0, side: 0, nearest: 99, pos: new THREE.Vector3(0, 0, -2) });
  },
  update(dt) {
    this.t += dt; const t = this.t, P = SW.pivot;
    const T = 2 * Math.PI * Math.sqrt(SW.L / 9.8) / lv().speed; // ふつうで約 3 秒で 1 往復
    const amp = lv().swing * Math.min(1, 0.45 + t / 12) * (1 - 0.8 * smooth(this.sec - 4, this.sec, t)); // だんだん大きく、最後はゆっくり止まる
    const th = amp * D2R * Math.sin(2 * Math.PI * t / T);  // 正 = 手前へ
    const dir = new THREE.Vector3(0, -Math.cos(th), Math.sin(th));
    const seatC = P.clone().addScaledVector(dir, SW.L);
    [-1, 1].forEach((sx, i) => stretch(this.ropes[i], new THREE.Vector3(sx * SW.half * 0.9, P.y, P.z), seatC.clone().add(new THREE.Vector3(sx * SW.half * 0.9, 0, 0))));
    this.seat.position.copy(seatC); this.seat.rotation.set(-th, 0, 0);
    this.pos = seatC.clone().addScaledVector(dir, -0.065);
    this.orb.position.copy(this.pos); faceEye(this.orb.userData.face);
    const dist = this.pos.length(); this.nearest = Math.min(this.nearest, dist);
    // 端まで来たら数える（手前で高い音、奥で低い音）
    const edge = th > amp * D2R * 0.85 ? 1 : th < -amp * D2R * 0.85 ? -1 : 0;
    if (edge && edge !== this.side) { this.side = edge; if (edge > 0) this.swings++; beep(edge > 0 ? 880 : 520, 0.08, 0.05); }
    return { score: 0, info: `いま ${fmtDist(dist)}${dist < 0.8 ? '　寄り目！' : dist > 3.5 ? '　遠くを見る' : ''}　往復 ${this.swings} 回` };
  },
  fixation() { return this.pos; },
  result() {
    return { score: 0, lines: [`往復 ${this.swings} 回　いちばん近づいた距離 ${fmtDist(this.nearest)}`, '手前に来ても玉が1つに見えていれば、寄り目ができています'] };
  },
};

// ================================================================ 6. ブロックストリング
function strAt(z) { const t = (z - (-STR_N.z)) / ((-STR_F.z) - (-STR_N.z)); return STR_N.clone().lerp(STR_F, t); }
export const brock = landoltBase({
  id: 'brock', name: 'ブロックストリング', sub: '寄り目・遠近', baseLimit: 3.0,
  howto: ['鼻から伸びるひもの上で、光ったビーズを見つめよう', 'ひもがビーズの所で「X」に交差して見えたら上手に寄れている', 'ビーズの「C」の向きをスティックで答える'],
  muscles: '内直筋（寄り目）と外直筋（開き目）',
  extraInit(ctx) {
    const len = STR_N.distanceTo(STR_F);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0022, len, 8), new THREE.MeshBasicMaterial({ color: 0xe8f0f6, fog: false }));
    cyl.position.copy(STR_N.clone().lerp(STR_F, 0.5));
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), STR_F.clone().sub(STR_N).normalize());
    ctx.root.add(cyl);
    this.beads = BEADS.map(b => {
      const p = strAt(b.z), r = 0.006 + 0.006 * b.z;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), new THREE.MeshBasicMaterial({ color: b.col, fog: false }));
      m.position.copy(p); const g = makeGlow(b.col, r * 7); g.visible = false; m.add(g);
      ctx.root.add(m); return { ...b, p, r, m, g };
    });
    this.cur = -1;
  },
  next() {
    let k; do { k = Math.floor(Math.random() * 3); } while (k === this.cur);
    this.cur = k; const b = this.beads[k];
    this.beads.forEach((x, i) => { x.g.visible = i === k; x.m.scale.setScalar(i === k ? 1.25 : 1); });
    const dist = b.p.length();
    // C はビーズのすぐ上に出す
    const pos = b.p.clone().add(new THREE.Vector3(0, b.r + dist * Math.tan(this.gapDeg * D2R) * 4.5, 0));
    this.show(pos, dist);
    this.fix = b.p.clone();
  },
});
