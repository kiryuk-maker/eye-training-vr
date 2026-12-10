// 種目の共通部品（ランドルト環を答える流れ・8 方向・ブロックストリングの寸法）
// 各種目は次の形：
//   id, name, sub, howto[], muscles, headCheck, pointer('laser'|'hand'|'none'), fixedSec(任意), scored, basis, caution
//   init(ctx) / update(dt, input) → {score, info} / fixation() → 見るべき点(ステージ座標) / result() → {score, lines}
// ctx = { root: Group(ステージ内), fb(text, color), sec: 秒数 }
import { THREE, D2R } from '../engine.js';
import { clamp, pick } from '../util.js';
import { lv } from '../settings.js';
import { sfx } from '../audio.js';
import { C, faceEye } from '../ui.js';
import { vibrate } from '../input.js';
import { DIR_JA, DIRS, makeLandolt } from '../objects.js';
import { recordDir, saveDir } from '../progress.js';

export const worldOf = o => o.getWorldPosition(new THREE.Vector3());
export const firstDir = input => input.dirs[0];

// ================================================================ ランドルト環を答える共通部
export function landoltBase(extra) {
  return {
    scored: true, headCheck: true, pointer: 'none',
    init(ctx) {
      this.ctx = ctx;
      this.c = makeLandolt(); ctx.root.add(this.c); this.c.visible = false;
      Object.assign(this, { gapDeg: lv().gap, score: 0, n: 0, ok: 0, streak: 0, bestStreak: 0, rts: [], minGap: 99, state: 'wait', wait: 0.8, fix: null });
      this.extraInit?.(ctx);
    },
    show(pos, dist) {
      this.dir = pick(DIRS);
      this.c.setup(dist, this.gapDeg, this.dir);
      this.c.position.copy(pos); faceEye(this.c);
      this.c.visible = true; this.trialT = 0; this.state = 'show'; this.fix = pos.clone();
      this.pan = clamp(pos.x / Math.max(0.3, -pos.z) * 1.5, -1, 1);
      sfx.tick(this.pan);
    },
    answer(ok, timeout = false) {
      if (this.trackDir && this.fix) { const lo = Math.atan2(this.fix.x, -this.fix.z) / D2R, la = Math.atan2(this.fix.y, Math.hypot(this.fix.x, this.fix.z)) / D2R; recordDir(lo, la, ok, this.trialT); }
      this.n++; this.c.visible = false; this.state = 'wait'; this.wait = 0.3;
      if (ok) {
        this.ok++; this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak);
        this.rts.push(this.trialT); this.minGap = Math.min(this.minGap, this.gapDeg);
        const pts = 100 + Math.round(Math.max(0, 1.8 - this.trialT) * 80) + Math.round((0.6 - this.gapDeg) * 200) + Math.min(10, this.streak) * 10;
        this.score += pts; sfx.ok(this.pan);
        this.ctx.fb(this.streak >= 3 ? `${this.streak} 連続！ +${pts}` : `+${pts}`, C.green);
        this.gapDeg = Math.max(0.12, this.gapDeg * 0.88);
      } else {
        this.streak = 0; sfx.ng();
        this.ctx.fb(timeout ? '時間切れ' : `ハズレ（正解 ${DIR_JA[this.dir]}）`, C.red);
        this.gapDeg = Math.min(0.9, this.gapDeg * 1.25);
      }
      this.afterAnswer?.(ok);
    },
    limit() { return this.baseLimit * lv().limit * (1 - Math.min(0.35, this.streak * 0.03)); },
    update(dt, input) {
      this.extraUpdate?.(dt);
      if (this.state === 'wait') { this.wait -= dt; if (this.wait <= 0) this.next(); }
      else {
        this.trialT += dt;
        const d = firstDir(input);
        if (d) { this.answer(d.d === this.dir); if (d.d === this.dir) vibrate(d.src, 0.5, 40); }
        else if (this.trialT > this.limit()) this.answer(false, true);
      }
      return { score: this.score, info: `正解 ${this.ok}/${this.n}　連続 ${this.streak}　制限 ${this.limit().toFixed(1)}秒` };
    },
    fixation() { return this.fix; },
    result() {
      if (this.trackDir) saveDir();
      const avg = this.rts.length ? this.rts.reduce((a, b) => a + b, 0) / this.rts.length : 0;
      return {
        score: this.score, lines: [
          `正解 ${this.ok}/${this.n}　最高 ${this.bestStreak} 連続　平均反応 ${avg ? avg.toFixed(2) + ' 秒' : '-'}`,
          `見分けた最小の切れ目 ${this.minGap < 99 ? (this.minGap * 60).toFixed(0) + ' 分角' : '-'}（小さいほど細かく見えている）`,
        ],
      };
    },
    ...extra,
  };
}

// 8 方向の端（名前・左右・上下の角度）。見るだけモードでも使う
// 目の筋肉をしっかり伸ばすため、Quest の見える範囲の端近く（左右 38°・上下 28°）まで動かす
export const STRETCH = [
  ['右', 38, 0], ['左', -38, 0], ['上', 0, 28], ['下', 0, -28],
  ['右上', 32, 24], ['左下', -32, -24], ['左上', -32, 24], ['右下', 32, -24],
];

// ブロックストリング：鼻先〜3.4 m のひもと、赤 40 cm・緑 1 m・黄 2.6 m のビーズ
export const STR_N = new THREE.Vector3(0, -0.055, -0.1);
export const STR_F = new THREE.Vector3(0, -0.24, -3.4);
export const BEADS = [{ z: 0.4, col: 0xff6b6b, name: '赤' }, { z: 1.0, col: 0x6bff9e, name: '緑' }, { z: 2.6, col: 0xffd36b, name: '黄' }];
