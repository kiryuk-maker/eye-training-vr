// 遊びの種目：3D数字さがし・流星キャッチ
// ================================================================ 7. 3D数字さがし
import { THREE, D2R, sph, stage } from '../engine.js';
import { clamp, pick, rand } from '../util.js';
import { lv } from '../settings.js';
import { sfx } from '../audio.js';
import { C, faceEye } from '../ui.js';
import { vibrate } from '../input.js';
import { burst, makeLabelSprite, makeOrb, rayPointDist } from '../objects.js';
import { worldOf } from './common.js';

export const schulte = {
  id: 'schulte', name: '3D数字さがし', sub: '視野探索・遠近', scored: true,
  howto: ['手前から奥までちらばった数字を 1 から順にレーザーで撃とう', '近い数字と遠い数字で、ピントの合わせ直しが必要'],
  muscles: '6本すべて（探す・跳ぶ・寄る）', headCheck: true, pointer: 'laser',
  init(ctx) {
    this.ctx = ctx; Object.assign(this, { score: 0, found: 0, rounds: 0, wrong: 0, times: [] });
    this.newRound();
  },
  newRound() {
    if (this.group) this.ctx.root.remove(this.group);
    this.group = new THREE.Group(); this.ctx.root.add(this.group);
    const N = lv().schulte, pts = [];
    let guard = 0;
    while (pts.length < N && guard++ < 4000) {
      const lon = rand(-34, 34), lat = rand(-20, 17);
      if (pts.every(p => Math.hypot(p.lon - lon, p.lat - lat) > 8.5)) pts.push({ lon, lat });
    }
    this.items = pts.map((p, i) => {
      const dist = rand(0.7, 4.2), ang = rand(3.2, 4.4);
      const s = makeLabelSprite(String(i + 1));
      s.scale.setScalar(2 * dist * Math.tan(ang / 2 * D2R));
      s.position.copy(sph(p.lon, p.lat, dist)); this.group.add(s);
      return { s, n: i + 1, done: false, dist };
    });
    this.nextN = 1; this.roundT = 0; this.hintT = 0;
  },
  update(dt, input) {
    this.roundT += dt; this.hintT += dt;
    const target = this.items[this.nextN - 1];
    // ヒント：6 秒見つからなければ脈打つ
    this.items.forEach(it => { if (!it.done) it.s.material.opacity = 1; });
    if (this.hintT > 6 && target) target.s.material.opacity = 0.55 + 0.45 * Math.abs(Math.sin(this.hintT * 5));
    for (const ti of input.triggers) {
      const r = input.rays[ti]; if (!r) continue;
      let best = null, bd = 1e9;
      for (const it of this.items) {
        if (it.done) continue;
        const wp = worldOf(it.s), dd = rayPointDist(r, wp);
        if (dd < it.s.scale.x * 0.55) { const along = wp.clone().sub(r.o).length(); if (along < bd) { bd = along; best = it; } }
      }
      if (!best) continue;
      const wp = worldOf(best.s), pan = clamp(best.s.position.x / Math.max(0.5, -best.s.position.z), -1, 1);
      if (best.n === this.nextN) {
        best.done = true; best.s.userData.redraw('#0b1a12', 'rgba(127,230,168,0.35)', 'rgba(127,230,168,0.5)');
        this.found++; this.nextN++; this.hintT = 0; this.score += 50; sfx.hit(pan); burst(wp, 0x7fe6a8, 24, 0.6); vibrate(r.src, 0.5, 40);
        if (this.nextN > this.items.length) {
          const bonus = Math.max(0, Math.round(500 - this.roundT * 12));
          this.score += bonus; this.rounds++; this.times.push(this.roundT); sfx.level();
          this.ctx.fb(`クリア！ ${this.roundT.toFixed(1)}秒　ボーナス +${bonus}`, C.amber);
          this.newRound();
        }
      } else {
        this.wrong++; this.score = Math.max(0, this.score - 20); sfx.ng(); this.ctx.fb(`次は ${this.nextN}`, C.red); vibrate(r.src, 0.9, 120);
      }
    }
    return { score: this.score, info: `次は ${this.nextN}　クリア ${this.rounds} 回` };
  },
  fixation() { const t = this.items[this.nextN - 1]; return t ? t.s.position : null; },
  result() {
    const bestT = this.times.length ? Math.min(...this.times).toFixed(1) + ' 秒' : '-';
    return { score: this.score, lines: [`見つけた数字 ${this.found} 個　クリア ${this.rounds} 回（最速 ${bestT}）　お手つき ${this.wrong}`] };
  },
};

// ================================================================ 8. 流星キャッチ
export const catcher = {
  id: 'catch', name: '流星キャッチ', sub: '接近の追従＋手', scored: true,
  howto: ['遠くから飛んでくる玉を、最後まで目で追って手でタッチ！', '赤い玉はさわらないで。手元に来たときが高得点'],
  muscles: '内直筋（近づく物への寄り目）＋直筋', headCheck: false, pointer: 'hand',
  init(ctx) {
    this.ctx = ctx; Object.assign(this, { orbs: [], t: 0, spawnT: 0.6, score: 0, hits: 0, miss: 0, reds: 0, total: 0, nice: 0 });
  },
  spawn() {
    const red = Math.random() < 0.18 && this.t > 6;
    const col = red ? 0xff5a5a : pick([0xffc860, 0x7adcea, 0xb9a0ff]);
    const o = makeOrb(0.05, col);
    const from = sph(rand(-28, 28), rand(-4, 16), 9);
    const to = new THREE.Vector3(rand(-0.28, 0.28), rand(-0.26, -0.06), -0.42);
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(rand(-1.2, 1.2), rand(-0.3, 0.8), 0));
    o.userData.fly = { from, to, mid, t: 0, dur: Math.max(1.9, 3.4 + lv().catchSlow - this.t * 0.025), red };
    o.position.copy(from); this.ctx.root.add(o); this.orbs.push(o); if (!red) this.total++;
  },
  update(dt, input) {
    this.t += dt; this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawn(); this.spawnT = Math.max(0.9, 1.8 - this.t * 0.02); }
    const hands = input.hands.map(h => ({ ...h, l: stage.worldToLocal(h.p.clone()) }));
    for (let k = this.orbs.length - 1; k >= 0; k--) {
      const o = this.orbs[k], f = o.userData.fly;
      f.t += dt;
      const u = f.t / f.dur, e = u * u * (1.6 - 0.6 * u);
      const a = f.from.clone().lerp(f.mid, e), b = f.mid.clone().lerp(f.to, e);
      o.position.copy(a.lerp(b, e));
      if (u > 1) o.position.copy(f.to).add(new THREE.Vector3(0, -0.4 * (u - 1), 0.6 * (u - 1)));
      faceEye(o.userData.face);
      let hit = null;
      for (const h of hands) if (h.l.distanceTo(o.position) < 0.1) { hit = h; break; }
      if (!hit && !input.xr && input.triggers.length && input.rays.length) {
        if (o.position.length() < 1.4 && rayPointDist(input.rays[0], worldOf(o)) < 0.08) hit = { src: null };
      }
      const wp = worldOf(o), pan = clamp(o.position.x / 0.4, -1, 1);
      if (hit) {
        if (f.red) { this.score = Math.max(0, this.score - 150); this.reds++; sfx.bad(); this.ctx.fb('赤はダメ！ -150', C.red); vibrate(hit.src, 1, 200); }
        else {
          const timing = clamp(1 - Math.abs(u - 1) * 2, 0, 1);
          const pts = 100 + Math.round(timing * 100); this.score += pts; this.hits++; if (timing > 0.7) this.nice++;
          sfx.hit(pan); this.ctx.fb(timing > 0.7 ? `ナイス！ +${pts}` : `+${pts}`, C.green); vibrate(hit.src, 0.8, 70);
        }
        burst(wp, f.red ? 0xff5a5a : o.userData.core.material.color.getHex());
        this.ctx.root.remove(o); this.orbs.splice(k, 1); continue;
      }
      if (u > 1.5) { if (!f.red) { this.miss++; this.ctx.fb('のがした', C.dim); } this.ctx.root.remove(o); this.orbs.splice(k, 1); }
    }
    return { score: this.score, info: `キャッチ ${this.hits}/${this.total}　ナイス ${this.nice}` };
  },
  fixation() {
    const live = this.orbs.filter(o => !o.userData.fly.red);
    if (!live.length) return null;
    return live.reduce((a, b) => (a.userData.fly.t / a.userData.fly.dur > b.userData.fly.t / b.userData.fly.dur ? a : b)).position;
  },
  result() { return { score: this.score, lines: [`キャッチ ${this.hits}/${this.total}（ナイス ${this.nice}）　赤にタッチ ${this.reds} 回`] }; },
};
