// 見るだけモード：音声ガイドに合わせて、光る玉を目で追うだけ（操作なし）
// 動画と違い、その場で 3D に描くので奥行きが正確（頭の位置・目の幅に合う）。
// 種目は眼科・視能訓練やリハビリで使われる動きを参考にしている（README に出典）。
import { THREE, setDim, sph } from '../engine.js';
import { clamp, fmtDist, logLerp, rand, smooth, wave } from '../util.js';
import { beep, sfx, speak } from '../audio.js';
import { C, faceEye, Panel, place } from '../ui.js';
import { makeGlow, makeLabelSprite, makeOrb } from '../objects.js';
import { STRETCH } from '../games/common.js';

const INTRO = 5;                                   // 種目の前の説明（秒）

// 種目：sec 秒。pos(t) があれば玉をそこへ動かすだけ。複雑なものは init/update を持つ
export const EX = {
  stretch: {
    name: '目のストレッチ', sec: 32, desc: '上下左右・ななめの端で止まる玉を、目だけで追う',
    voice: '目のストレッチです。玉を目だけで追って、端で止めます',
    pos(t) {
      const k = Math.floor(t / 4) % 8, lt = t % 4, f = lt < 1 ? smooth(0, 1, lt) : lt < 3 ? 1 : 1 - smooth(3, 4, lt);
      return sph(STRETCH[k][1] * f, STRETCH[k][2] * f, 1.8);
    },
    step: { len: 4, say: STRETCH.map(s => s[0]) },
  },
  pursuit3d: {
    name: '奥行きのある追従', sec: 30, desc: '左右に大きく、上下にも波打ちながら、近づいたり遠ざかったりする玉を追う',
    voice: '左右に動きながら、近づいたり遠ざかったりします',
    pos: t => sph(34 * Math.sin(2 * Math.PI * t / 6), 16 * Math.sin(2 * Math.PI * t / 4.5), logLerp(3, 0.6, wave(t, 7.5))),
  },
  depth8: {
    name: '寝かせた8の字', sec: 30, desc: '床と平行に寝かせた「8」の字。手前と奥を行き来する',
    voice: '床に寝かせた8の字です。手前と奥を、なめらかに追いましょう',
    pos(t) {
      const u = 2 * Math.PI * t / 10;
      return new THREE.Vector3(1.05 * Math.sin(u), -0.3 + 0.25 * Math.sin(2 * u), -(1.6 + 0.9 * Math.sin(2 * u)));
    },
  },
  pushup: {
    name: '鉛筆プッシュアップ', sec: 33, desc: '鼻に向かって近づく玉を、1つに見えたまま追う（3回）',
    caution: '2つに見えたら、そこで遠くを見て休む。無理に寄せない',
    voice: '近づく玉を、1つに見えたまま追います。2つに見えたら、遠くを見て休みましょう',
    pos(t) {
      const lt = t % 11;
      const d = lt < 1 ? 2.5 : lt < 7 ? logLerp(2.5, 0.12, smooth(1, 7, lt)) : lt < 8 ? 0.12 : logLerp(0.12, 2.5, smooth(8, 11, lt));
      return sph(0, -5, d);
    },
  },
  jump: {
    name: '遠近ジャンプ', sec: 30, desc: '手前（35cm）と奥（5m）に交互に出る玉へ、すばやく目を合わせ直す',
    voice: '手前と奥に、交互に出ます。高い音が手前、低い音が奥です',
    init(s) { s.near = makeOrb(0.012, 0xff8a8a); s.far = makeOrb(0.08, 0x8affc0); s.g.add(s.near, s.far); s.k = -1; },
    update(s, t) {
      const k = Math.floor(t / 2.5), isNear = k % 2 === 0;
      s.near.position.copy(sph(-4, -8, 0.35)); s.far.position.copy(sph(5, 3, 5));
      s.near.visible = isNear; s.far.visible = !isNear;
      if (k !== s.k) { s.k = k; beep(isNear ? 1100 : 440, 0.12, 0.08); }
      s.fix = (isNear ? s.near : s.far).position;
      [s.near, s.far].forEach(o => faceEye(o.userData.face));
    },
  },
  brock: {
    name: 'ブロックストリング', sec: 36, desc: '鼻から伸びるひもの上で、光ったビーズを見つめる（ひもが X に見えれば上手）',
    voice: 'ブロックストリングです。光ったビーズを見つめると、ひもがXの形に見えます',
    init(s) {
      const N = new THREE.Vector3(0, -0.055, -0.1), F = new THREE.Vector3(0, -0.24, -3.4);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0022, N.distanceTo(F), 8), new THREE.MeshBasicMaterial({ color: 0xe8f0f6, fog: false }));
      cyl.position.copy(N.clone().lerp(F, 0.5)); cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), F.clone().sub(N).normalize());
      s.g.add(cyl);
      s.beads = [[0.4, 0xff6b6b], [1.0, 0x6bff9e], [2.6, 0xffd36b]].map(([z, col]) => {
        const p = N.clone().lerp(F, (z - 0.1) / 3.3), r = 0.006 + 0.006 * z;
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), new THREE.MeshBasicMaterial({ color: col, fog: false }));
        m.position.copy(p); const gl = makeGlow(col, r * 7); m.add(gl); s.g.add(m); return { m, gl, p };
      });
      s.k = -1;
    },
    update(s, t) {
      const ORDER = [2, 1, 0, 1], NAMES = ['赤', '緑', '黄'];
      const k = Math.floor(t / 4.5), b = ORDER[k % 4];
      if (k !== s.k) { s.k = k; speak(NAMES[b]); }
      s.beads.forEach((x, i) => { x.gl.visible = i === b; x.m.scale.setScalar(i === b ? 1.3 : 1); });
      s.fix = s.beads[b].p;
    },
  },
  spiral: {
    name: '立体らせん', sec: 30, desc: '回りながら近づいたり遠ざかったりする玉を追う',
    voice: '回りながら、近づいたり遠ざかったりします',
    pos(t) {
      const a = 2 * Math.PI * t / 4;
      return sph(22 * Math.cos(a), 17 * Math.sin(a), logLerp(3.2, 0.45, wave(t, 10)));
    },
  },
  saccade3d: {
    name: '立体の視線ジャンプ', sec: 30, desc: '近く・遠く・上下左右に跳ぶ玉へ、すばやく目を移す',
    voice: '近く、遠く、上下左右に跳びます。すばやく目を移しましょう',
    init(s) { s.orb = makeOrb(0.02, 0xffc860); s.g.add(s.orb); s.k = -1; s.lo = 0; s.la = 0; },
    update(s, t) {
      const k = Math.floor(t / 1.3);
      if (k !== s.k) {
        s.k = k; let lo, la, n = 0;
        do { lo = rand(-33, 33); la = rand(-22, 22); n++; } while (n < 30 && Math.hypot(lo - s.lo, la - s.la) < 18);
        s.lo = lo; s.la = la; s.d = logLerp(0.45, 4, Math.random());
        s.orb.position.copy(sph(lo, la, s.d)); sfx.tick(clamp(lo / 25, -1, 1));
      }
      faceEye(s.orb.userData.face); s.fix = s.orb.position;
    },
    info: s => `いま ${fmtDist(s.d || 1)}`,
  },
  vor: {
    name: '見つめたまま首ふり', sec: 36, noHeadCheck: true,
    desc: '「E」を見つめたまま、顔をゆっくり振る（目が揺れないようにする練習）',
    caution: '首や肩を痛めている人・めまいの発作中の人はやらない。めまいがしたらすぐ止める',
    voice: '「E」を見つめたまま、顔をゆっくり左右に振ってください。めまいがしたら止めましょう',
    init(s) { s.e = makeLabelSprite('E', '#ffffff', 'rgba(6,14,20,0.95)', '#7adcea'); s.g.add(s.e); s.ph = -1; s.tick = -1; },
    update(s, t) {
      const ph = t < 12 ? 0 : t < 24 ? 1 : 2, d = ph === 2 ? 0.5 : 1.6;
      if (ph !== s.ph) {
        s.ph = ph;
        if (ph === 1) speak('今度は、顔をゆっくり上下に振ってください');
        if (ph === 2) speak('近くのEで、もう一度、左右に振ってください');
      }
      s.e.position.copy(sph(0, 0, d)); s.e.scale.setScalar(d * 0.035);
      const tk = Math.floor(t); if (tk !== s.tick) { s.tick = tk; beep(tk % 2 ? 660 : 880, 0.05, 0.04); } // 1 秒ごとの合図（この速さで振る）
      s.fix = s.e.position;
    },
    info: s => (s.ph === 1 ? '上下に振る（1秒ごとの音に合わせて）' : '左右に振る（1秒ごとの音に合わせて）'),
  },
  peripheral: {
    name: 'まわりを感じる', sec: 24, desc: '真ん中の点を見たまま、まわりで光る点を「感じる」（目は動かさない）',
    caution: '光がゆっくり点きます（光の点滅に敏感な人は注意）',
    voice: '真ん中を見たまま、目を動かさずに、まわりの光を感じましょう',
    init(s) {
      s.center = makeOrb(0.014, 0x9fe8f0); s.center.position.copy(sph(0, 0, 1.8)); s.g.add(s.center);
      s.dots = Array.from({ length: 6 }, () => { const m = makeGlow(0xbfe8ff, 0.16); m.material.opacity = 0; s.g.add(m); return { m, life: 0 }; });
      s.spawn = 0;
    },
    update(s, t, dt) {
      faceEye(s.center.userData.face);
      s.spawn -= dt;
      if (s.spawn <= 0) {
        s.spawn = 1.0; const d = s.dots.find(x => x.life <= 0); // 1 秒に 1 回（ゆっくり点いて消える）
        if (d) { const a = rand(0, Math.PI * 2), e = rand(25, 40); d.m.position.copy(sph(e * Math.cos(a), e * Math.sin(a) * 0.65, 1.8)); d.life = 0.8; }
      }
      s.dots.forEach(x => { x.life -= dt; x.m.material.opacity = clamp(x.life / 0.8, 0, 1) * 0.9; });
      s.fix = s.center.position;
    },
  },
  far2020: {
    name: '遠くを眺める', sec: 20, desc: '6メートル以上先を、20秒ぼんやり眺める（20-20-20 ルール）',
    voice: '遠くを、20秒ぼんやり眺めましょう。目のピントがゆるみます',
    init(s) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 16), new THREE.MeshBasicMaterial({ color: 0xf4ecd0, fog: false }));
      m.position.copy(sph(0, 5, 25)); m.add(makeGlow(0xf4ecd0, 8)); s.g.add(m); s.fix = m.position;
    },
    update() {},
  },
  rest: {
    name: '目を閉じて休む', sec: 20, noHeadCheck: true, desc: '目を閉じて、ゆっくり呼吸する',
    voice: '目を閉じて、ゆっくり呼吸しましょう',
    init(s) { s.b = 0; s.inhale = false; s.end = false; },
    update(s, t, dt) {
      setDim(0.9 * smooth(0, 2, t) * (1 - smooth(18, 20, t)));
      s.b -= dt; if (s.b <= 0 && t < 17) { s.inhale = !s.inhale; (s.inhale ? sfx.breathIn : sfx.breathOut)(); s.b = 4; }
      if (t > 17 && !s.end) { s.end = true; speak('ゆっくり目を開けてください。おつかれさまでした'); }
      s.fix = null;
    },
    info: s => (s.inhale ? '吸って…' : '吐いて…'),
    cleanup() { setDim(0); },
  },
};

export const WATCH_COURSES = [
  { key: 'loosen', name: 'ほぐし', sub: 'ストレッチ・追従・8の字', list: ['stretch', 'pursuit3d', 'depth8'] },
  { key: 'depth', name: '奥行き・寄り目', sub: 'プッシュアップ・遠近・ブロック・らせん', list: ['pushup', 'jump', 'brock', 'spiral'] },
  { key: 'quick', name: 'すばやさ・安定', sub: '視線ジャンプ・首ふり・まわり', list: ['saccade3d', 'vor', 'peripheral'] },
  { key: 'relax', name: 'リラックス', sub: '遠くを眺める・目を閉じる', list: ['far2020', 'rest'] },
];
WATCH_COURSES.push({ key: 'all', name: '全コース', sub: '', list: WATCH_COURSES.flatMap(c => c.list) });
for (const c of WATCH_COURSES) {
  const sec = c.list.reduce((a, k) => a + EX[k].sec + INTRO, 0);
  c.min = Math.max(1, Math.round(sec / 60));
  if (!c.sub) c.sub = `全${c.list.length}種目`;
}

// コース 1 つを「種目」として遊べる形にする（main.js の流れにそのまま乗る）
export function makeWatch(course) {
  return {
    id: `watch_${course.key}`, name: `見るだけ：${course.name}`, sub: course.sub, scored: false, untimed: true, watch: true,
    headCheck: true, pointer: 'none', timeText: `約${course.min}分（B/Y でいつでも止める）`,
    howto: ['音声ガイドに合わせて、光る玉を目だけで追うだけ。操作はいりません', `内容：${course.list.map(k => EX[k].name).join('・')}`, 'つらいときは B/Y でいつでも止められます'],
    muscles: '種目ごとに変わります（上の表示で働いている筋肉が光る）',
    basis: '視能訓練（プッシュアップ・ブロックストリング・遠近）、めまいのリハビリ（首ふり）、疲れ目対策（20-20-20）の動きを参考にしたもの',
    caution: course.list.includes('vor') ? '首ふりの種目でめまいがしたら止める。2つに見えたら無理をしない' : '2つに見えたら無理をしない。つらいときは B/Y で止める',
    init(ctx) {
      this.ctx = ctx; this.i = -1; this.done = false; this.s = null; this.finished = [];
      this.card = new Panel(1.8, 0.42, 500); place(this.card.mesh, ctx.root, 0, 14, 2.0);
      this.next();
    },
    next() {
      if (this.s) { this.ex.cleanup?.(this.s); this.ctx.root.remove(this.s.g); this.finished.push(this.ex.name); }
      this.i++;
      if (this.i >= course.list.length) { this.done = true; this.s = null; return; }
      const ex = this.ex = EX[course.list[this.i]];
      const s = this.s = { g: new THREE.Group(), fix: null, step: -1 };
      this.ctx.root.add(s.g);
      if (ex.init) ex.init(s);
      else { s.orb = makeOrb(0.03, 0xffc860); s.g.add(s.orb); }
      this.t = -INTRO; this.headCheck = !ex.noHeadCheck;
      this.card.draw([
        { t: `${this.i + 1}/${course.list.length}　${ex.name}`, s: 0.085, b: true, c: C.amber },
        { t: ex.desc, s: 0.045, c: C.white },
        ...(ex.caution ? [{ t: `注意：${ex.caution}`, s: 0.04, b: true, c: C.amber }] : []),
      ], { stroke: '#ffc878' });
      this.card.mesh.visible = true;
      speak(ex.voice);
      this.move(0, 0);
    },
    move(t, dt) {
      const ex = this.ex, s = this.s;
      if (ex.update) ex.update(s, t, dt);
      else { s.orb.position.copy(ex.pos(t)); faceEye(s.orb.userData.face); s.fix = s.orb.position; }
      if (ex.step) { const k = Math.floor(t / ex.step.len) % ex.step.say.length; if (k !== s.step) { s.step = k; speak(ex.step.say[k]); } }
    },
    update(dt) {
      if (this.done) return { score: 0, info: '', done: true };
      this.t += dt;
      const ex = this.ex, label = `${this.i + 1}/${course.list.length}　${ex.name}`;
      if (this.t < 0) return { score: 0, info: `まもなく：${ex.name}`, sub: label };
      this.card.mesh.visible = this.t < (this.ex.caution ? 3 : 1.5); // 始まったら説明は少しして消す（注意があるときは長めに）
      this.move(this.t, dt);
      if (this.t >= ex.sec) { sfx.level(); this.next(); if (this.done) return { score: 0, info: '', done: true }; }
      const extra = ex.info?.(this.s);
      return { score: 0, info: extra || ex.desc, sub: `${label}　残り ${Math.max(0, Math.ceil(ex.sec - Math.max(0, this.t)))} 秒`, done: this.done };
    },
    fixation() { return this.t >= 0 && this.s ? this.s.fix : null; },
    result() {
      if (this.s) { this.ex.cleanup?.(this.s); }
      setDim(0);
      const all = this.finished.length === course.list.length;
      return {
        score: 0, lines: [
          `${course.name}コース　${all ? '完了！' : `${this.finished.length}/${course.list.length} 種目で終了`}`,
          this.finished.length ? `やった種目：${this.finished.join('・')}` : 'まだ種目をやっていません',
        ],
      };
    },
  };
}
