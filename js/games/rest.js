// 休む種目：クールダウン
// ================================================================ 9. クールダウン
import { THREE, setDim, sph } from '../engine.js';
import { smooth } from '../util.js';
import { sfx, speak } from '../audio.js';
import { makeGlow } from '../objects.js';

export const cooldown = {
  id: 'cooldown', name: 'クールダウン', sub: '遠くを見る・目を閉じる', fixedSec: 40, scored: false,
  howto: ['はじめは遠くの月をぼんやり眺めます', '合図で目を閉じて、ゆっくり深呼吸（音声と音で案内します）'],
  muscles: 'ゆるめる（ピントを遠くへ）', headCheck: false, pointer: 'none',
  init(ctx) {
    this.ctx = ctx; this.t = 0; this.phase = -1;
    this.moonPos = sph(0, 9, 60);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 16), new THREE.MeshBasicMaterial({ color: 0xf4ecd0, fog: false }));
    moon.position.copy(this.moonPos); moon.add(makeGlow(0xf4ecd0, 16)); ctx.root.add(moon);
    this.breathT = 0; this.inhale = true;
  },
  update(dt) {
    this.t += dt; const t = this.t;
    const phase = t < 14 ? 0 : t < 34 ? 1 : 2;
    if (phase !== this.phase) {
      this.phase = phase;
      if (phase === 0) speak('遠くの月を、ぼんやり眺めましょう');
      if (phase === 1) speak('目を閉じて、ゆっくり深呼吸しましょう');
      if (phase === 2) speak('ゆっくり目を開けてください。おつかれさまでした');
    }
    this.breathT -= dt;
    if (this.breathT <= 0 && phase < 2) { this.inhale = !this.inhale; (this.inhale ? sfx.breathIn : sfx.breathOut)(); this.breathT = 4; }
    setDim(phase === 1 ? 0.9 * smooth(14, 16, t) : phase === 2 ? 0.9 * (1 - smooth(34, 36, t)) : 0);
    const info = phase === 0 ? `遠くを眺める（${this.inhale ? '吸って' : '吐いて'}）` : phase === 1 ? `目を閉じて深呼吸（${this.inhale ? '吸って' : '吐いて'}）` : 'ゆっくり目を開けて';
    return { score: 0, info };
  },
  fixation() { return this.phase === 0 ? this.moonPos : null; },
  result() { setDim(0); return { score: 0, lines: ['目の力が抜けて、すっきりしましたか？'] }; },
};
