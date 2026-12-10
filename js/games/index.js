// 種目の一覧（メニューの並び順）とおまかせコース
import { warmup, pursuit, saccade } from './move.js';
import { depth, swing, brock } from './depth.js';
import { fusion, vorRead } from './clinic.js';
import { schulte, catcher } from './play.js';
import { cooldown } from './rest.js';

export const GAMES = [warmup, pursuit, saccade, depth, swing, brock, fusion, vorRead, schulte, catcher, cooldown];
// おまかせコースは、説明を聞きながらじっくり行う「医療をもとにした種目」（clinic）を除いた通しメニュー
export const COURSE = GAMES.filter(g => !g.clinic);

// 種目ごとの「もとにした方法」（説明画面に出す）と「注意」。医療についての書き方はここと clinic.js にまとめ、
// README の表と合わせる。どれも視力そのものを上げる根拠はない、という前提で書く。
const DOUBLE = '2つに見えたら無理をしない。外したあとも二重に見えるときは中止して眼科へ';
const NOTES = {
  warmup: { basis: '目の体操（疲れ目対策として紹介される運動）。視力を上げる根拠はありません' },
  pursuit: { basis: 'なめらかに目で追う動き（追従眼球運動）の練習。視力を上げる根拠はありません' },
  saccade: { basis: '視線ジャンプ（サッカード）の練習。読書や、脳震盪後の視機能リハビリでも練習される動き' },
  depth: { basis: '寄り目・開き目（輻輳・開散）の練習', caution: DOUBLE },
  swing: { basis: '奥行きと上下の追従の練習', caution: '乗り物酔いしやすい人は短めに' },
  brock: { basis: '輻輳不全の視能訓練で使われる方法（ブロックストリング）。自宅だけでの効果は限定的とされます', caution: DOUBLE },
  schulte: { basis: '探す・跳ぶ・寄せるを組み合わせた遊び' },
  catch: { basis: '近づく物の追従と手の動きを組み合わせた遊び', caution: '手を伸ばすので、まわりに物や人がないか確かめる' },
  cooldown: { basis: '休憩（遠くを見る・目を閉じる）。20-20-20 ルールなどの疲れ目対策' },
};
GAMES.forEach(g => Object.assign(g, NOTES[g.id] || {}));
