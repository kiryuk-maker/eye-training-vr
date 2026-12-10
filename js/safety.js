// 安全のための注意書き（はじめて使うときに読む 3 ページ）・休憩の声かけ・1 日の使いすぎの目安
// 医療についての書き方は、README の「安全のために」と合わせること。
import { C, FONT, wrapText } from './ui.js';
import { store, today } from './records.js';

// 注意書きを変えたら番号を上げる → もう一度読んでもらう
export const SAFETY_VERSION = 1;
const ACK_KEY = 'eyeTrainSafetyAck';
export const safetyAcked = () => Number(localStorage.getItem(ACK_KEY) || 0) >= SAFETY_VERSION;
export const ackSafety = () => localStorage.setItem(ACK_KEY, String(SAFETY_VERSION));

// [文, 強調] 強調: 'b' = 太字、'a' = 注意の色
export const SAFETY_PAGES = [
  {
    title: 'はじめに必ずお読みください（1/3）', lines: [
      ['このアプリは医療機器ではありません', 'b'],
      ['視力（近視・遠視・乱視・老眼）を回復させるものではありません。目の病気の診断・治療の代わりにもなりません'],
      ['表示される数値は VR の中での目安で、医療用の検査結果ではありません'],
      ['見え方が気になる・視力が落ちたと感じるときは、まず眼科を受診してください'],
      ['「医療をもとにした種目」は、視能訓練やめまいのリハビリで使われる方法を参考にしたものです。病気の治療として行うときは、眼科・視能訓練士・耳鼻咽喉科の指導のもとで行うのが基本です'],
    ],
  },
  {
    title: '使う前に医師に相談してほしい人（2/3）', lines: [
      ['斜視・弱視がある、治療中、または治療したことがある'],
      ['目の手術を受けた（白内障・レーシック・網膜など）、目の病気で通院中'],
      ['てんかんがある、光の点滅や模様で気分が悪くなったことがある（約4000人に1人に起こるとされます）'],
      ['めまいの病気（メニエール病など）、頭を打ったあと、首や肩の痛みがある'],
      ['妊娠中・高齢・心臓の病気や重い持病がある（メーカーの健康と安全の注意より）'],
      ['子どもは保護者のもとで短時間に。Quest 2 の説明書では 13 歳未満は使わないこととされています', 'a'],
    ],
  },
  {
    title: 'やめる目安と使い方（3/3）', lines: [
      ['すぐ外して休む：めまい・吐き気・頭痛・目の痛み・ものが二重に見える・かすむ・けいれん・気分が悪い', 'a'],
      ['外したあとも二重に見える・見え方がおかしい・症状が続く → 車の運転などは控えて、受診してください'],
      ['1回 15〜20分まで。20分ごとに外して、6m以上先を20秒ほど眺める（20-20-20）'],
      ['座って、まわりに物や人がない場所で使う。レンズの間隔（IPD）を自分の目に合わせる'],
      ['寄り目・開き目の練習は、二重に見えたら無理をしない。痛みが出る前にやめる'],
    ],
  },
];

export function drawSafetyPage(ctx, k, p, idx) {
  const page = SAFETY_PAGES[idx], W = p.w * k, x0 = 0.1 * k, maxW = W - 0.2 * k;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillStyle = C.amber; ctx.font = `700 ${0.075 * k}px ${FONT}`;
  ctx.fillText(page.title, x0, 0.06 * k);
  let y = 0.2 * k;
  for (const [t, st] of page.lines) {
    ctx.font = `${st === 'b' ? 700 : 400} ${0.046 * k}px ${FONT}`;
    ctx.fillStyle = st === 'a' ? C.amber : C.white;
    const rows = wrapText(ctx, t, maxW - 0.05 * k);
    ctx.fillText('・', x0 - 0.045 * k, y);
    rows.forEach((r, i) => ctx.fillText(r, x0, y + i * 0.062 * k));
    y += rows.length * 0.062 * k + 0.03 * k;
  }
}

// ------------------------------------------------------------ 休憩と 1 日の目安
export const BREAK_SEC = 20 * 60;   // 続けて遊んだ時間がこれをこえたら休憩をすすめる
export const DAY_MIN = 30;          // 1 日の合計がこれをこえたら注意（メニュー・プレイ中）
export const DAY_MAX = 60;          // これをこえたら、始める前に「やりすぎ」の確認画面を出す
export const BREAK_LINES = [
  { t: '20分たちました。休憩しましょう', s: 0.08, b: true, c: C.amber },
  { t: 'ヘッドセットを外して、6m以上先を20秒ほど眺めてください', s: 0.05, c: C.white },
];
export const todayMinutes = (extraSec = 0) => ((store.days[today()]?.sec || 0) + extraSec) / 60;
export const DAY_WARN_LINES = [
  { t: '今日は30分をこえました', s: 0.08, b: true, c: C.amber },
  { t: '続けすぎると目が疲れます。そろそろ休みましょう', s: 0.05, c: C.white },
];
export const DAY_STOP_LINES = [
  { t: '今日は60分をこえました', s: 0.08, b: true, c: C.red },
  { t: '目を休めるため、今日はここまでにしましょう', s: 0.05, c: C.white },
];
