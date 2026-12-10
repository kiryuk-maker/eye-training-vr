// フリーモード：手で押せるブランコ（振り子の物理）
// 運動方程式 θ'' = -(g/L)·sinθ - c·θ' を小さな刻みで解く。θ が正 = 自分の方へ振れる。
// 手（コントローラー）が座面に当たったら、ロープに直角な方向の速さを手の速さに合わせる（押す・受け止める）。
// ロープはたるまない棒として扱うので、勢いがつけば支点の上を越えて一回転する。体には当たらない（すり抜ける）。
import { THREE } from '../engine.js';
import { clamp } from '../util.js';
import { beep, sfx, speak } from '../audio.js';
import { C, faceEye } from '../ui.js';
import { vibrate } from '../input.js';
import { makeOrb, rod, stretch } from '../objects.js';

const G = 9.8;
const P = new THREE.Vector3(0, 1.25, -1.6); // 支点（目の位置が原点）
const L = 1.8;                               // ロープの長さ（いちばん下で目の 55 cm 下・1.6 m 先）
const HALF = 0.3, DEPTH = 0.2;               // 座面の半幅・奥行き
const DRAG = 0.05;                           // 空気の抵抗（1 秒あたり）
const PUMP = 1.0;                            // トリガーで「こぐ」ときに足す速さ（m/s）

export const freeSwing = {
  id: 'free', name: 'フリーモード：ブランコ', sub: '手で押して遊ぶ', scored: false, untimed: true, free: true,
  headCheck: false, pointer: 'laser', timeText: '時間制限なし（B/Y でおわる）',
  howto: ['ブランコを手で押して、大きく揺らそう（コントローラーを座面に当てて押す）。手を止めて当てれば受け止められる', 'トリガーを引くと、いま動いている向きに「こぐ」（勢いが足される）。タイミングよくこげば一回転も！', '揺れる玉を目で追おう。ブランコは体をすり抜けるので、ぶつかる心配はない'],
  muscles: '寄り目⇔遠く（ブランコの前後）＋上下の追従',
  basis: '遊び（奥行き・上下の追従）。視力を上げる根拠はありません',
  caution: '乗り物酔いしやすい人は短めに。腕を振るので、まわりに物や人がないか確かめる',
  init(ctx) {
    this.ctx = ctx; const r = ctx.root, w = HALF + 0.2, floor = -1.25;
    const bar = rod(0.03, 0x6f8796); stretch(bar, new THREE.Vector3(-w - 0.1, P.y, P.z), new THREE.Vector3(w + 0.1, P.y, P.z)); r.add(bar);
    for (const sx of [-1, 1]) for (const dz of [-0.85, 0.85]) {
      const leg = rod(0.03, 0x6f8796); stretch(leg, new THREE.Vector3(sx * w, P.y, P.z), new THREE.Vector3(sx * (w + 0.25), floor, P.z + dz)); r.add(leg);
    }
    this.ropes = [rod(0.008, 0xc9b48a), rod(0.008, 0xc9b48a)]; this.ropes.forEach(m => r.add(m));
    this.seat = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.04, DEPTH), new THREE.MeshStandardMaterial({ color: 0xb07a4a, roughness: 0.6 }));
    r.add(this.seat);
    this.orb = makeOrb(0.045, 0xffc860); r.add(this.orb);
    // 最初は手前に引いた位置で止めておく（押すと動き出す）
    Object.assign(this, {
      th: 35 * Math.PI / 180, w: 0, held: true, t: 0, hands: new Map(),
      pushes: 0, swings: 0, loops: 0, base: 0, pumps: 0, pumpCool: 0, maxAmp: 0, maxSpeed: 0, ampNow: 0, lastSign: 0, cool: 0, pos: new THREE.Vector3(),
    });
    this.place();
  },
  // 座面の中心・ロープの向き（支点→座面）・接線（θ が増える向き）
  frameOf(th) {
    const rope = new THREE.Vector3(0, -Math.cos(th), Math.sin(th)), tan = new THREE.Vector3(0, Math.sin(th), Math.cos(th));
    return { c: P.clone().addScaledVector(rope, L), rope, tan };
  },
  place() {
    const { c, rope } = this.frameOf(this.th);
    [-1, 1].forEach((sx, i) => stretch(this.ropes[i], new THREE.Vector3(sx * HALF * 0.9, P.y, P.z), c.clone().add(new THREE.Vector3(sx * HALF * 0.9, 0, 0))));
    this.seat.position.copy(c); this.seat.rotation.set(-this.th, 0, 0);
    this.pos = c.clone().addScaledVector(rope, -0.07);
    this.orb.position.copy(this.pos); faceEye(this.orb.userData.face);
  },
  // 速さ s（接線方向 m/s）を変えたときの共通処理
  setSpeed(s, src, how) {
    const old = this.w * L, d = s - old;
    this.w = s / L; this.held = false;
    if (Math.abs(d) > 0.25 && this.cool <= 0) {
      this.cool = 0.25; vibrate(src, clamp(Math.abs(d) / 3, 0.2, 1), 40 + Math.abs(d) * 30);
      beep(how === 'push' ? 520 : 300, 0.08, clamp(Math.abs(d) * 0.05, 0.03, 0.15), 'triangle');
      if (how === 'push') { this.pushes++; if (this.pushes === 1) speak('ナイス。戻ってきたら、また押そう'); }
      if (Math.abs(d) > 1.6) this.ctx.fb(how === 'push' ? 'いい押し！' : 'キャッチ！', C.green);
    }
  },
  update(dt, input) {
    this.t += dt; this.cool -= dt;
    // ---- 手：位置と速さ（ステージ座標）
    const seen = new Set();
    for (const h of input.hands) {
      const p = this.ctx.root.worldToLocal(h.p.clone());
      const st = this.hands.get(h.src) || { p: p.clone(), v: new THREE.Vector3() };
      const vNow = p.clone().sub(st.p).divideScalar(Math.max(dt, 1e-3));
      st.v.lerp(vNow, 0.5); st.p.copy(p); this.hands.set(h.src, st); seen.add(h.src);
      // 座面との当たり
      const { c, rope, tan } = this.frameOf(this.th), rel = p.clone().sub(c);
      const dx = rel.x, dtan = rel.dot(tan), dn = rel.dot(rope);
      if (Math.abs(dx) < HALF + 0.06 && Math.abs(dtan) < DEPTH / 2 + 0.07 && dn > -0.35 && dn < 0.12) {
        const sSeat = this.w * L, sHand = st.v.dot(tan), side = -dtan; // side > 0：座面が手より「θ が増える側」
        if ((side > 0 && sSeat < sHand) || (side < 0 && sSeat > sHand)) {
          const s = sHand + 0.2 * (sHand - sSeat); // 少しだけ弾む
          this.setSpeed(s, h.src, Math.abs(sHand) > Math.abs(sSeat) * 0.6 && Math.abs(sHand) > 0.3 ? 'push' : 'catch');
        }
      }
    }
    for (const k of [...this.hands.keys()]) if (!seen.has(k)) this.hands.delete(k);
    // ---- トリガー：こぐ（いま動いている向きに勢いを足す。止まっていれば奥へ押し出す）
    this.pumpCool -= dt;
    if (input.triggers.length && this.pumpCool <= 0) {
      this.pumpCool = 0.6; // 連打しすぎない（1 こぎ 0.6 秒）
      const s = this.w * L, dir = Math.abs(s) < 0.2 ? -1 : Math.sign(s);
      this.pumps++;
      this.setSpeed(s + dir * PUMP, input.rays[input.triggers[0]]?.src, 'push');
    }
    // ---- 振り子の物理（小さな刻みで）
    if (!this.held) {
      const n = 6, h = dt / n;
      for (let i = 0; i < n; i++) {
        this.w += (-(G / L) * Math.sin(this.th) - DRAG * this.w) * h;
        this.th += this.w * h;
      }
      // 一回転を数える：いちばん下から 360° 回りきったら 1 回（てっぺんを越えて戻った場合は数えない）
      if (Math.abs(this.th - this.base) >= 2 * Math.PI) {
        this.base += 2 * Math.PI * Math.sign(this.th - this.base); this.loops++; sfx.level(); vibrate(input.hands[0]?.src, 0.6, 120);
        this.ctx.fb(`一回転！（${this.loops} 回目）`, C.amber);
        if (this.loops === 1) speak('すごい、一回転しました');
      }
    }
    // ---- 記録
    const sign = Math.sign(this.w);
    const rel = Math.atan2(Math.sin(this.th), Math.cos(this.th)); // いちばん下を 0 とした角度（-180〜180°）
    if (sign && sign !== this.lastSign) { // 端で向きが変わった
      this.ampNow = Math.abs(rel) * 180 / Math.PI; this.maxAmp = Math.max(this.maxAmp, this.ampNow);
      if (sign < 0) this.swings++;
      this.lastSign = sign;
    }
    const speed = Math.abs(this.w * L); this.maxSpeed = Math.max(this.maxSpeed, speed);
    this.place();
    const dist = this.pos.length();
    const msg = this.held ? 'まずは座面を手で押すか、トリガーでこごう'
      : `振れ幅 ${Math.round(this.ampNow)}°（最高 ${Math.round(this.maxAmp)}°）　速さ ${speed.toFixed(1)} m/s　往復 ${this.swings}${this.loops ? `　一回転 ${this.loops}` : ''}`;
    return { score: 0, info: msg, sub: `いま ${dist < 1 ? Math.round(dist * 100) + ' cm' : dist.toFixed(1) + ' m'}　B/Y：おわる（結果へ）` };
  },
  fixation() { return this.pos; },
  result() {
    const hgt = L * (1 - Math.cos(this.maxAmp * Math.PI / 180));
    return {
      score: 0, lines: [
        this.loops ? `一回転 ${this.loops} 回！　最高速度 ${this.maxSpeed.toFixed(1)} m/s` : `いちばん大きな振れ幅 ${Math.round(this.maxAmp)}°（高さ ${hgt.toFixed(2)} m）　最高速度 ${this.maxSpeed.toFixed(1)} m/s`,
        `往復 ${this.swings} 回　押した回数 ${this.pushes} 回（うちトリガーでこいだ ${this.pumps} 回）`,
      ],
    };
  },
};
