// 目を動かす種目：ストレッチ・ロックオン追従・視線ジャンプ
// ================================================================ 1. 目のストレッチ
import { THREE, D2R, sph } from '../engine.js';
import { clamp, pick, rand, smooth } from '../util.js';
import { lv } from '../settings.js';
import { sfx, speak } from '../audio.js';
import { C, faceEye } from '../ui.js';
import { vibrate } from '../input.js';
import { DIR_JA, DIRS, makeLandolt, makeOrb, rayPointDist } from '../objects.js';
import { dirAnalysis } from '../progress.js';
import { firstDir, landoltBase, STRETCH, worldOf } from './common.js';

export const warmup = {
  id: 'warmup', name: '目のストレッチ', sub: '準備運動・40秒', fixedSec: 40, scored: false,
  howto: ['玉が上下左右・ななめの端まで動いて止まります', '目だけで追い、端で2秒キープ。最後はぐるっと回します'],
  muscles: '6本すべて（端まで動かして伸ばす）', headCheck: true, pointer: 'none',
  init(ctx) {
    this.ctx = ctx; this.t = 0; this.orb = makeOrb(0.055, 0x9fe8f0); ctx.root.add(this.orb); this.lastStep = -1;
    this.pos = new THREE.Vector3(0, 0, -2.2);
  },
  update(dt) {
    this.t += dt;
    const t = this.t, STEP = 3.4;
    let lo = 0, la = 0, info = '';
    if (t < STRETCH.length * STEP) {
      const k = Math.floor(t / STEP), lt = t - k * STEP, [name, L, A] = STRETCH[k];
      if (k !== this.lastStep) { this.lastStep = k; speak(name); sfx.tick(clamp(L / 30, -1, 1)); }
      const f = lt < 1.0 ? smooth(0, 1.0, lt) : lt < 2.6 ? 1 : 1 - smooth(2.6, 3.4, lt);
      lo = L * f; la = A * f;
      info = lt >= 1.0 && lt < 2.6 ? `${name}でキープ…` : `${name}へ`;
    } else {
      const lt = t - STRETCH.length * STEP;
      if (this.lastStep !== 99 && lt < 0.1) { this.lastStep = 99; speak('ぐるっと回します'); }
      if (this.lastStep === 99 && lt > 6) { this.lastStep = 100; speak('反対回り'); }
      const dir = lt < 6 ? 1 : -1, ph = (lt % 6) / 6 * Math.PI * 2 * dir;
      const a = smooth(0, 0.8, lt % 6) * (1 - smooth(5.4, 6, lt % 6));
      lo = 33 * a * Math.sin(ph); la = 24 * a * Math.cos(ph);
      info = dir > 0 ? '時計回り' : '反時計回り';
    }
    this.pos = sph(lo, la, 2.2); this.orb.position.copy(this.pos); faceEye(this.orb.userData.face);
    return { score: 0, info };
  },
  fixation() { return this.pos; },
  result() { return { score: 0, lines: ['ストレッチ完了！目の準備ができました'] }; },
};

// ================================================================ 2. ロックオン追従＋動体視力
export const pursuit = {
  id: 'pursuit', name: 'ロックオン追従', sub: '追従＋動体視力', scored: true,
  howto: ['近づいたり遠ざかったりしながら動く玉に、レーザーを当て続けよう（3秒ごとにコンボUP）', '玉に「C」が出たら切れ目の向きをスティックで！（動体視力）'],
  muscles: '直筋4本（左右・上下の追従）', headCheck: true, pointer: 'laser',
  init(ctx) {
    this.ctx = ctx; const r = ctx.root;
    this.orb = makeOrb(0.065, 0xffc860); r.add(this.orb);
    // コンボの進み具合の輪：一周分を作っておき、描く範囲だけ変える（1 区画 = 6 頂点）
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.116, 64, 1, Math.PI / 2, Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0x7fe6a8, fog: false }));
    this.orb.userData.face.add(this.ring);
    this.c = makeLandolt({ ringColor: 0x0a1018, halo: false }); this.c.userData.back.visible = false; this.c.position.z = 0.066;
    this.orb.userData.face.add(this.c); this.c.visible = false;
    // 軌跡
    this.trailN = 40; this.trail = [];
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trailN * 3), 3));
    this.trailPts = new THREE.Points(tg, new THREE.PointsMaterial({ color: 0xffc860, size: 0.012, transparent: true, opacity: 0.45, depthWrite: false, fog: false }));
    r.add(this.trailPts);
    Object.assign(this, { t: 0, onT: 0, score: 0, combo: 0, dist: 2.4, seg: -1, cT: rand(3, 4.5), cShow: 0, cAns: false, dva: 0, dvaN: 0, pos: new THREE.Vector3() });
  },
  path(t) {
    const segLen = 9, seg = Math.floor(t / segLen), lt = t - seg * segLen, sp = (1 + seg * 0.2) * lv().speed;
    const ph = 2 * Math.PI / 6 * sp * lt, a = smooth(0, 1.2, lt);
    switch (seg % 5) {
      case 0: return [seg, 34 * a * Math.sin(ph), 12 * a * Math.sin(ph * 2)]; // 横に大きく＋上下の波
      case 1: return [seg, 10 * a * Math.sin(ph * 2), 24 * a * Math.sin(ph)]; // 縦に大きく＋左右の波
      case 2: return [seg, 30 * a * Math.sin(ph), 22 * a * Math.cos(ph) * a];
      case 3: return [seg, 34 * a * Math.sin(ph * 0.7), 20 * a * Math.sin(ph * 1.4)];
      default: return [seg, a * (22 * Math.sin(ph * 0.83) + 12 * Math.sin(ph * 1.71 + 1)), a * (15 * Math.sin(ph * 1.13 + 2) + 9 * Math.sin(ph * 2.07))];
    }
  },
  update(dt, input) {
    this.t += dt;
    const [seg, lo, la] = this.path(this.t);
    if (seg !== this.seg) {
      if (this.seg >= 0) { sfx.level(); this.ctx.fb(['横の追従', '縦の追従', '円', '8の字', 'ランダム'][seg % 5] + '　スピードUP', C.cyan); }
      this.seg = seg;
    }
    // 奥行きも変える（1.3〜4.4 m をゆっくり往復）
    this.dist = 2.4 * Math.exp(0.6 * Math.sin(2 * Math.PI * this.t / 11));
    this.pos = sph(lo, la, this.dist);
    this.orb.position.copy(this.pos); faceEye(this.orb.userData.face);
    // 軌跡
    this.trail.unshift(this.pos.clone()); if (this.trail.length > this.trailN) this.trail.pop();
    const ta = this.trailPts.geometry.attributes.position;
    this.trail.forEach((p, i) => ta.setXYZ(i, p.x, p.y, p.z)); ta.needsUpdate = true; this.trailPts.geometry.setDrawRange(0, this.trail.length);
    // ロックオン
    const wp = worldOf(this.orb);
    let locked = false;
    const tol = 0.11 * this.dist / 2.4; // 当たり判定は見かけの角度で一定（遠くても近くても同じ難しさ）
    for (const r of input.rays) if (rayPointDist(r, wp) < tol) { locked = true; vibrate(r.src, 0.1, 16); }
    const prevLvl = Math.floor(this.combo / 3);
    if (locked) { this.onT += dt; this.combo += dt; this.score += dt * 100 * (1 + Math.min(4, Math.floor(this.combo / 3))); }
    else this.combo = 0;
    const lvl = Math.floor(this.combo / 3);
    if (locked && lvl > prevLvl) { sfx.ok(clamp(lo / 30, -1, 1)); this.ctx.fb(`コンボ ×${1 + Math.min(4, lvl)}`, C.green); }
    this.orb.setColor(locked ? 0x7fe6a8 : 0xffc860);
    this.ring.geometry.setDrawRange(0, Math.floor(64 * (this.combo % 3) / 3) * 6);
    this.ring.visible = locked;
    // 動体視力チャレンジ
    this.cT -= dt;
    if (this.cT <= 0 && this.cShow <= 0) {
      this.dir = pick(DIRS); this.c.setup(this.dist, Math.max(0.22, lv().gap * 0.8), this.dir);
      this.c.visible = true; this.orb.userData.dot.visible = false; this.cShow = 0.9; this.cAns = false; this.dvaN++;
      this.cT = rand(3, 4.5);
    }
    if (this.cShow > -0.6) {
      this.cShow -= dt;
      if (this.cShow <= 0) { this.c.visible = false; this.orb.userData.dot.visible = true; }
      const d = firstDir(input);
      if (d && !this.cAns && this.dir) {
        this.cAns = true;
        if (d.d === this.dir) { this.dva++; this.score += 150; sfx.ok(); this.ctx.fb('動体視力 +150', C.amber); vibrate(d.src, 0.6, 50); }
        else { sfx.ng(); this.ctx.fb(`動体視力 ×（${DIR_JA[this.dir]}）`, C.red); }
      }
    }
    return { score: Math.round(this.score), info: `命中率 ${Math.round(100 * this.onT / Math.max(0.01, this.t))}%　動体視力 ${this.dva}/${this.dvaN}` };
  },
  fixation() { return this.pos; },
  result() {
    return { score: Math.round(this.score), lines: [`レーザー命中率 ${Math.round(100 * this.onT / Math.max(0.01, this.t))}%　動体視力 ${this.dva}/${this.dvaN} 正解`] };
  },
};

// ================================================================ 3. 視線ジャンプ
export const saccade = landoltBase({
  id: 'saccade', name: '視線ジャンプ', sub: 'サッカード', baseLimit: 2.2,
  howto: ['あちこち（近く・遠くも）に出る「C」の切れ目の向きをスティックで答えよう', '連続正解で制限時間が短くなる。頭は動かさない'],
  muscles: '直筋4本＋斜筋（素早い視線移動）', trackDir: true,
  note() {
    const an = dirAnalysis();
    return an.weakest.length ? `苦手な方向（${an.weakest.map(p => p.name).join('・')}）に多めに出します` : '';
  },
  extraInit() { this.weak = dirAnalysis().weakest.map(p => p.i); },
  next() {
    let lon, lat, tries = 0;
    const focus = this.weak.length && Math.random() < 0.5; // 半分は苦手な方向へ
    do {
      if (focus) {
        const a = (pick(this.weak) * 45 + rand(-18, 18)) * D2R, r = rand(15, 31);
        lon = r * Math.cos(a); lat = clamp(r * Math.sin(a) * 0.68, -19, 19);
      } else { lon = rand(-32, 32); lat = rand(-18, 18); }
      tries++;
    } while (tries < 40 && Math.hypot(lon - (this.pl ?? 0), lat - (this.pt ?? 0)) < 16);
    this.pl = lon; this.pt = lat;
    const d = Math.exp(Math.log(0.6) + Math.random() * Math.log(4 / 0.6)); // 0.6〜4 m（「C」の見かけの大きさは同じ）
    this.show(sph(lon, lat, d), d);
  },
});
