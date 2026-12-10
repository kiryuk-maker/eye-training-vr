// 今日のおすすめ：ストレッチ → 2〜3 種目 → クールダウン。
// 苦手な方向・視機能テストで低い項目・しばらくやっていない種目から選び、今日もう遊んだ時間が長ければ短くする。
import { settings } from './settings.js';
import { daysSincePlayed } from './records.js';
import { AXES, dirAnalysis, tests } from './progress.js';
import { todayMinutes } from './safety.js';
import { GAMES } from './games/index.js';

const G = id => GAMES.find(g => g.id === id);
const POOL = ['pursuit', 'saccade', 'depth', 'swing', 'brock', 'schulte', 'catch'];   // 真ん中に入れる候補
const FOR_AXIS = { npc: 'depth', stereo: 'brock', peri: 'schulte', rt: 'saccade' };    // テストの項目 → のばす種目

export function buildToday() {
  const n = todayMinutes() >= 20 ? 2 : 3, picks = [], reasons = [];
  const add = (id, why) => { if (picks.length < n && !picks.includes(id)) { picks.push(id); if (why) reasons.push(why); } };
  const an = dirAnalysis();
  if (an.weakest.length) add('saccade', `苦手な方向（${an.weakest.map(w => w.name).join('・')}）を練習`);
  const last = tests[tests.length - 1];
  if (last) {
    const [ax, sc] = AXES.map(a => [a, a.score(last[a.key])]).sort((a, b) => a[1] - b[1])[0];
    if (sc < 70) add(FOR_AXIS[ax.key], `視機能テストの「${ax.name}」をのばす`);
  }
  // しばらくやっていない順（同じなら日替わりで入れ替わるように）
  const seed = new Date().getDate();
  const rest = POOL.slice().sort((a, b) => (daysSincePlayed(b) - daysSincePlayed(a)) || ((a.charCodeAt(0) * seed) % 7 - (b.charCodeAt(0) * seed) % 7));
  let noted = false;
  for (const id of rest) {
    const d = daysSincePlayed(id);
    add(id, !noted && d >= 2 ? (noted = true, d === Infinity ? `まだやっていない「${G(id).name}」` : `${d}日やっていない「${G(id).name}」`) : null);
  }
  const list = [G('warmup'), ...picks.map(G), G('cooldown')];
  const min = Math.round(list.reduce((a, g) => a + (g.fixedSec ?? settings.sec), 0) / 60);
  if (n === 2) reasons.push('今日はもう遊んでいるので短め');
  return { list, min, reasons };
}
