// 画面の流れ：（はじめては注意事項）→ メニュー → 説明 → カウント → プレイ → 結果。ほかに「目の記録」「見るだけモード」画面
import { THREE, camera, renderer, scene, setDim, stage } from './engine.js';
import { clamp } from './util.js';
import { lv, saveSettings, settings } from './settings.js';
import { audioInit, sfx, speak } from './audio.js';
import { Button, C, Panel, place } from './ui.js';
import { gatherInput, handleButtons, headDeviationDeg, recenter, setLaserMode, updateHeadMotion } from './input.js';
import { updateBursts } from './objects.js';
import { drawEyes, drawResultPanel, EyeLog } from './eyes.js';
import { addToLog, best, dateKey, drawCalendarPanel, drawStatsPanel, levelInfo, markPlayed, pushHist, streak, updateBest } from './records.js';
import { daysSinceTest, drawRecordsPanel, tests } from './progress.js';
import { GAMES, COURSE } from './games/index.js';
import { buildToday } from './plan.js';
import { vtest } from './modes/vtest.js';
import { WATCH_COURSES, makeWatch } from './modes/watch.js';
import { freeSwing } from './modes/free.js';
import { ackSafety, BREAK_LINES, BREAK_SEC, DAY_MAX, DAY_MIN, DAY_STOP_LINES, DAY_WARN_LINES, drawSafetyPage, safetyAcked, SAFETY_PAGES, todayMinutes } from './safety.js';

const D = 2.4;        // メニューの距離（m）
const D2 = 2.2;       // 説明・結果パネルの距離
const screen = () => { const g = new THREE.Group(); stage.add(g); return g; };

// ================================================================ メニュー（最初の画面はシンプルに）
// 大きな「今日のおすすめ」、その下に 4 つの入口、いちばん下に小さな設定と記録パネル
const menuRoot = screen();
const title = new Panel(2.1, 0.34, 500);
place(title.mesh, menuRoot, 0, 24, D);
function drawTitle() { // 1 日の使いすぎの目安をこえたら、2 行目で休むようにすすめる
  const min = todayMinutes(), over = min >= DAY_MIN;
  title.draw([
    { t: '目のトレーニング VR', s: 0.13, b: true, c: C.white },
    { t: over ? `今日は ${Math.round(min)} 分使いました。続けるより、目を休めましょう` : 'めまい・頭痛・目の痛み・二重に見えるときは、すぐ中止してください', s: 0.045, b: over, c: C.amber },
  ]);
}
let todayPlan = null;
const todayBtn = new Button('', '', 1.6, 0.34, () => startList(todayPlan.list, true), '#7fe6a8');
place(todayBtn.mesh, menuRoot, 0, 12.5, D);
const whyPanel = new Panel(2.0, 0.13, 500, false);
place(whyPanel.mesh, menuRoot, 0, 6.5, D);
function drawToday() {
  todayPlan = buildToday();
  todayBtn.set(`今日のおすすめ（約${todayPlan.min}分）`, todayPlan.list.map(g => g.name).join(' → '));
  whyPanel.draw([{ t: todayPlan.reasons.length ? `えらんだ理由：${todayPlan.reasons.join('／')}` : 'えらんだ理由：まんべんなく', s: 0.042, c: C.dim }]);
}
const MENU_COLS = [-27, -9, 9, 27];
[
  new Button('種目をえらぶ', `${GAMES.length}種目・おまかせコース`, 0.76, 0.27, () => toPick()),
  new Button('見るだけモード', '音声に合わせて目で追う', 0.76, 0.27, () => toWatchList(), '#c3a6ff'),
  new Button('はかる', '視機能テスト・融像・首ふり', 0.76, 0.27, () => toMeasure(), '#ffc878'),
  new Button('記録・カレンダー', 'レベル・遊んだ日', 0.76, 0.27, () => toRecords(), '#c3a6ff'),
].forEach((b, i) => place(b.mesh, menuRoot, MENU_COLS[i], -1, D));
// 小さな設定（難易度・秒数・音声・注意事項）
const lvBtn = new Button('', '', 0.56, 0.15, () => { settings.level = (settings.level + 1) % 3; saveSettings(); drawSettings(); });
const secBtn = new Button('', '', 0.56, 0.15, () => { settings.sec = { 30: 45, 45: 60, 60: 30 }[settings.sec]; saveSettings(); drawSettings(); drawToday(); });
const voiceBtn = new Button('', '', 0.56, 0.15, () => { settings.voice = !settings.voice; saveSettings(); drawSettings(); if (settings.voice) speak('音声ガイド、オン'); });
const safetyBtn = new Button('注意事項', '', 0.56, 0.15, () => toSafety(), '#ff7a7a');
[lvBtn, secBtn, voiceBtn, safetyBtn].forEach((b, i) => place(b.mesh, menuRoot, -21 + i * 14, -8.5, D));
function drawSettings() {
  lvBtn.set(`難易度：${lv().name}`); secBtn.set(`1種目：${settings.sec}秒`); voiceBtn.set(`音声：${settings.voice ? 'ON' : 'OFF'}`);
}
drawSettings();
const stats = new Panel(2.1, 0.42, 500);
place(stats.mesh, menuRoot, 0, -18, D);
const exitBtn = new Button('VR を終了', 'ブラウザに戻る', 0.5, 0.25, () => session?.end(), '#ff7a7a');
place(exitBtn.mesh, menuRoot, 36, -18, D);

// ================================================================ 種目をえらぶ（分類ごと）
const pickRoot = screen();
const PICK = [
  ['目を動かす', ['warmup', 'pursuit', 'saccade']],
  ['奥行き・寄り目', ['depth', 'swing', 'brock']],
  ['医療をもとにした種目', ['fusion', 'vor']],
  ['遊び・休む', ['schulte', 'catch', 'free', 'cooldown']],
];
const byId = id => (id === 'free' ? freeSwing : GAMES.find(g => g.id === id));
PICK.forEach(([name, ids], c) => {
  const head = new Panel(0.76, 0.12, 500, false);
  head.draw([{ t: name, s: 0.06, b: true, c: c === 2 ? C.amber : C.cyan }]);
  place(head.mesh, pickRoot, MENU_COLS[c], 19, D);
  ids.forEach((id, r) => {
    const g = byId(id);
    place(new Button(g.name.replace('フリーモード：', 'フリー：'), g.sub, 0.76, 0.24, () => startList([g]), c === 2 ? '#ffc878' : undefined).mesh, pickRoot, MENU_COLS[c], 13 - r * 6.6, D);
  });
});
const courseBtn = new Button('おまかせコース', `${COURSE.length}種目を通しで・約8分`, 1.1, 0.22, () => startList(COURSE.slice(), true), '#7fe6a8');
const pickBack = new Button('メニュー', '', 0.7, 0.2, () => toMenu());
place(courseBtn.mesh, pickRoot, -9, -16, D); place(pickBack.mesh, pickRoot, 14, -16, D);

// ================================================================ はかる（測定と記録）
const measureRoot = screen();
const measurePanel = new Panel(2.0, 0.24, 500, false);
measurePanel.draw([
  { t: 'はかる', s: 0.09, b: true, c: C.white },
  { t: '数字は VR の中での目安で、医療用の検査ではありません', s: 0.042, c: C.dim },
]);
place(measurePanel.mesh, measureRoot, 0, 16, D2);
const testBtn = new Button('視機能テスト', '', 0.9, 0.26, () => startList([vtest]), '#ffc878');
const fusionBtn = new Button('融像トレーニング', '寄せる・開く力（Δ）', 0.9, 0.26, () => startList([byId('fusion')]), '#ffc878');
const vorBtn = new Button('首ふり読み取り', '首を振りながら読む', 0.9, 0.26, () => startList([byId('vor')]), '#ffc878');
[testBtn, fusionBtn, vorBtn].forEach((b, i) => place(b.mesh, measureRoot, -24 + i * 24, 6, D2));
const measureRec = new Button('記録を見る', '', 0.7, 0.2, () => toRecords(), '#c3a6ff');
const measureBack = new Button('メニュー', '', 0.7, 0.2, () => toMenu());
place(measureRec.mesh, measureRoot, -10, -6, D2); place(measureBack.mesh, measureRoot, 10, -6, D2);
function drawTestBtn() {
  const d = daysSinceTest();
  testBtn.set('視機能テスト', d === null ? '5項目・約4分（未受験）' : d >= 7 ? `前回 ${d}日前・受けどき！` : d === 0 ? '今日受けた・約4分' : `前回 ${d}日前・約4分`);
}

// ================================================================ 説明
const infoRoot = screen();
const infoPanel = new Panel(2.1, 0.95, 500);
place(infoPanel.mesh, infoRoot, 0, 6, D2);
const goBtn = new Button('スタート', 'トリガーで開始', 0.8, 0.24, () => beginCountdown(), '#7fe6a8');
place(goBtn.mesh, infoRoot, 0, -13.5, D2);

// ================================================================ 結果
const resultRoot = screen();
const resultPanel = new Panel(2.3, 1.0, 480);
place(resultPanel.mesh, resultRoot, 0, 6, D2);
const nextBtn = new Button('次へ', '', 0.8, 0.2, () => afterResult(), '#7fe6a8');
const menuBtn = new Button('メニュー', '', 0.8, 0.2, () => toMenu());
place(nextBtn.mesh, resultRoot, -11, -17, D2); place(menuBtn.mesh, resultRoot, 11, -17, D2);

// ================================================================ 目の記録（テストの推移・方向別）
const recRoot = screen();
const recPanel = new Panel(2.3, 1.0, 480);
place(recPanel.mesh, recRoot, 0, 6, D2);
const recTest = new Button('テストを受ける', '', 0.8, 0.2, () => startList([vtest]), '#ffc878');
const recCal = new Button('カレンダー', '遊んだ日', 0.7, 0.2, () => toCalendar(), '#7fe6a8');
const recBack = new Button('メニュー', '', 0.7, 0.2, () => toMenu());
[recTest, recCal, recBack].forEach((b, i) => place(b.mesh, recRoot, -16 + i * 16, -17, D2));

// ================================================================ カレンダー（遊んだ日）
const calRoot = screen();
const calPanel = new Panel(2.3, 1.12, 480);
place(calPanel.mesh, calRoot, 0, 7, D2);
let calY = 0, calM = 0;
function drawCalendar() {
  const marks = new Set(tests.map(t => dateKey(new Date(t.at))));
  calPanel.custom((ctx, k, p) => drawCalendarPanel(ctx, k, p, calY, calM, marks));
}
const calMove = n => { const d = new Date(calY, calM + n, 1); calY = d.getFullYear(); calM = d.getMonth(); drawCalendar(); };
const calPrev = new Button('← 前の月', '', 0.6, 0.2, () => calMove(-1));
const calNext = new Button('次の月 →', '', 0.6, 0.2, () => calMove(1));
const calBack = new Button('目の記録へ', '', 0.6, 0.2, () => toRecords(), '#c3a6ff');
[calPrev, calBack, calNext].forEach((b, i) => place(b.mesh, calRoot, -16 + i * 16, -20, D2));

// ================================================================ 見るだけモード（コースを選ぶ）
const watchRoot = screen();
const watchPanel = new Panel(2.1, 0.42, 500);
place(watchPanel.mesh, watchRoot, 0, 13, D2);
watchPanel.draw([
  { t: '見るだけモード', s: 0.09, b: true, c: C.white },
  { t: '音声ガイドに合わせて、光る玉を目だけで追うだけ。奥行きのある動きが中心です', s: 0.045, c: C.cyan },
  { t: '眼科の視能訓練やリハビリで使われる動きを参考にしています（視力そのものを上げるものではありません）', s: 0.036, c: C.dim },
]);
WATCH_COURSES.forEach((c, i) => {
  const all = c.key === 'all';
  const b = new Button(all ? `${c.name}（約${c.min}分）` : `${c.name}コース（約${c.min}分）`, c.sub, all ? 1.5 : 0.95, 0.22, () => startList([makeWatch(c)]), all ? '#7fe6a8' : '#c3a6ff');
  if (all) place(b.mesh, watchRoot, 0, -15.5, D2);
  else place(b.mesh, watchRoot, i % 2 ? 13 : -13, 3 - Math.floor(i / 2) * 7.5, D2);
});
const watchBack = new Button('メニュー', '', 0.8, 0.2, () => toMenu());
place(watchBack.mesh, watchRoot, 0, -23, D2);

// ================================================================ 注意事項（はじめて使うときは必ず表示）
const safetyRoot = screen();
const safetyPanel = new Panel(2.3, 1.12, 480);
place(safetyPanel.mesh, safetyRoot, 0, 7, D2);
const safetyPrev = new Button('前へ', '', 0.6, 0.2, () => drawSafety(safetyPage - 1));
const safetyNext = new Button('', '', 0.9, 0.2, () => {
  if (safetyPage < SAFETY_PAGES.length - 1) return drawSafety(safetyPage + 1);
  ackSafety(); toMenu();
}, '#7fe6a8');
place(safetyPrev.mesh, safetyRoot, -14, -20, D2); place(safetyNext.mesh, safetyRoot, 8, -20, D2);
let safetyPage = 0;
function drawSafety(i) {
  safetyPage = clamp(i, 0, SAFETY_PAGES.length - 1);
  safetyPanel.custom((ctx, k, p) => drawSafetyPage(ctx, k, p, safetyPage));
  safetyPrev.mesh.visible = safetyPage > 0;
  const last = safetyPage === SAFETY_PAGES.length - 1;
  safetyNext.set(last ? (safetyAcked() ? '閉じる' : '読みました（はじめる）') : '次へ', `${safetyPage + 1}/${SAFETY_PAGES.length}`);
}

// ================================================================ プレイしすぎの確認（1 日 DAY_MAX 分をこえて始めようとしたとき）
const overRoot = screen();
const overPanel = new Panel(2.0, 0.6, 500);
place(overPanel.mesh, overRoot, 0, 8, D2);
let overList = null;
const overStop = new Button('今日はやめる', 'メニューへ', 0.8, 0.22, () => toMenu(), '#7fe6a8');
const overGo = new Button('それでも続ける', '短めにしましょう', 0.8, 0.22, () => { dayGoAhead = new Date().toDateString(); const l = overList; overList = null; startList(...l); }, '#ff7a7a');
place(overStop.mesh, overRoot, -12, -12, D2); place(overGo.mesh, overRoot, 12, -12, D2);
function toOver(args) {
  leave(); overList = args;
  overPanel.draw([
    ...DAY_STOP_LINES,
    { t: `今日の合計 ${Math.round(todayMinutes())} 分（目安は1日30分まで）`, s: 0.05, c: C.amber },
    { t: '目の疲れ・頭痛・二重に見えるなどがあるときは、続けないでください', s: 0.042, c: C.dim },
  ], { stroke: '#ff7a7a' });
  show('over', overRoot); recenter();
  speak('今日は60分をこえました。目を休めるため、今日はここまでにしましょう');
}

// ================================================================ プレイ中の表示
const hud = new Panel(1.9, 0.36, 450);
place(hud.mesh, stage, 0, 26, 2.3);
const warn = new Panel(1.5, 0.28, 500);
warn.mesh.material.depthTest = false; warn.mesh.renderOrder = 20;
place(warn.mesh, stage, 0, -8, 1.6);
warn.draw([{ t: '頭は正面のまま、目だけで！', s: 0.08, b: true, c: C.amber }, { t: '正面に向き直ると再開します', s: 0.05, c: C.dim }], { stroke: '#ffc878' });
const fbPanel = new Panel(1.4, 0.18, 500, false);
place(fbPanel.mesh, stage, 0, -21, D2);
let fbT = 0;
function fb(text, color) { fbPanel.draw([{ t: text, s: 0.085, b: true, c: color }]); fbT = 1.0; }
const bigCount = new Panel(0.7, 0.4, 400, false);
place(bigCount.mesh, stage, 0, 0, D2);
// 休憩のお知らせ（続けて BREAK_SEC 遊ぶごとに、12 秒間表示）
const notice = new Panel(1.7, 0.26, 500);
notice.mesh.material.depthTest = false; notice.mesh.renderOrder = 30;
place(notice.mesh, stage, 0, 16, 2.0); notice.mesh.visible = false;
let noticeT = 0, breakT = 0;
function showNotice(lines, stroke = '#ffc878') { notice.draw(lines, { stroke }); noticeT = 12; }
// 1 日のプレイしすぎ：30 分・60 分をこえた瞬間に 1 回ずつ知らせる（日付が変わったらやり直し）
let dayWarned = { day: '', level: 0 }, dayGoAhead = '';
function checkDayLimit(extraSec) {
  const day = new Date().toDateString(), min = todayMinutes(extraSec);
  if (dayWarned.day !== day) dayWarned = { day, level: min >= DAY_MAX ? 2 : min >= DAY_MIN ? 1 : 0 }; // 開いた時点の分は知らせ済み扱い
  if (min >= DAY_MAX && dayWarned.level < 2) { dayWarned.level = 2; showNotice(DAY_STOP_LINES, '#ff7a7a'); speak('今日は60分をこえました。目を休めるため、今日はここまでにしましょう'); }
  else if (min >= DAY_MIN && dayWarned.level < 1) { dayWarned.level = 1; showNotice(DAY_WARN_LINES); speak('プレイ時間が今日30分をこえました。そろそろ休みましょう'); }
}

// ================================================================ 状態と画面の切り替え
// state: safety | menu | pick | measure | info | count | play | result | records | calendar | watchlist | over
let state = 'menu', queue = [], game = null, gameRoot = null, countT = 0, playT = 0, playSec = 45;
let isCourse = false, lastCount = -1, headBad = false, headBadCount = 0, hudT = 0, lastList = [];
let eyeLog = new EyeLog(), courseLog = new EyeLog(), courseScores = [];
let showCourseSummary = false, afterResultFn = null, courseTotal = 0;
let session = null; // VR セッション（VR の中なら値あり）
const ROOTS = [menuRoot, pickRoot, measureRoot, infoRoot, resultRoot, recRoot, watchRoot, safetyRoot, calRoot, overRoot];

function show(next, root) {
  state = next;
  ROOTS.forEach(r => { r.visible = r === root; });
  hud.mesh.visible = state === 'play' || state === 'count';
  bigCount.mesh.visible = state === 'count';
  warn.mesh.visible = false;
}
function cleanupGame() {
  if (gameRoot) { stage.remove(gameRoot); gameRoot = null; }
  game = null; setDim(0); setLaserMode('laser');
}
function leave() { cleanupGame(); queue = []; }
function toMenu() {
  leave();
  stats.custom(drawStatsPanel); drawTestBtn(); drawTitle(); drawToday();
  show('menu', menuRoot); recenter();
}
function toRecords() { leave(); recPanel.custom(drawRecordsPanel); show('records', recRoot); recenter(); }
function toCalendar() { leave(); const d = new Date(); calY = d.getFullYear(); calM = d.getMonth(); drawCalendar(); show('calendar', calRoot); recenter(); }
function toPick() { leave(); show('pick', pickRoot); recenter(); }
function toMeasure() { leave(); drawTestBtn(); show('measure', measureRoot); recenter(); }
function toWatchList() { leave(); show('watchlist', watchRoot); recenter(); }
function toSafety() { leave(); drawSafety(0); show('safety', safetyRoot); recenter(); }

function startList(list, course = false) {
  if (todayMinutes() >= DAY_MAX && dayGoAhead !== new Date().toDateString()) return toOver([list, course]);
  lastList = list.slice(); queue = list.slice(); isCourse = course; courseTotal = list.length; courseLog = new EyeLog(); courseScores = []; nextInQueue();
}
function nextInQueue() {
  cleanupGame();
  const g = queue.shift(); if (!g) return toMenu();
  game = g; recenter();
  const idx = GAMES.indexOf(g) + 1, note = g.note?.();
  infoPanel.draw([
    { t: `${isCourse ? `コース ${courseTotal - queue.length}/${courseTotal}　` : ''}${idx ? idx + '. ' : ''}${g.name}`, s: 0.11, b: true, c: C.white },
    ...g.howto.map(t => ({ t, s: 0.058, c: C.cyan })),
    ...(note ? [{ t: note, s: 0.05, b: true, c: C.amber }] : []),
    { t: `主に使う筋肉：${g.muscles}`, s: 0.05, c: C.violet },
    ...(g.basis ? [{ t: `もとにした方法：${g.basis}`, s: 0.04, c: C.dim }] : []),
    ...(g.caution ? [{ t: `注意：${g.caution}`, s: 0.046, b: true, c: C.amber }] : []),
    { t: `${g.timeText ?? (g.fixedSec ?? settings.sec) + ' 秒'}${g.headCheck ? '　頭が正面からずれると一時停止' : ''}`, s: 0.045, c: C.dim },
  ]);
  show('info', infoRoot);
  speak(g.name);
}
function beginCountdown() {
  recenter();
  gameRoot = new THREE.Group(); stage.add(gameRoot);
  playSec = game.untimed ? Infinity : game.fixedSec ?? settings.sec;
  game.init({ root: gameRoot, fb, sec: playSec });
  stage.updateMatrixWorld(true);
  countT = 3.0; lastCount = -1; playT = 0; headBadCount = 0; headBad = false;
  eyeLog = new EyeLog();
  setLaserMode(game.pointer === 'hand' ? 'hand' : 'laser');
  show('count', null);
}

function finishGame() {
  const r = game.result(); r.score = Math.round(r.score);
  markPlayed(game.id);
  const key = `${game.id}_${settings.level}`;
  const isBest = game.scored && updateBest(key, r.score);
  const xp = addToLog(playT, eyeLog);
  courseLog.add(eyeLog); courseScores.push({ name: game.name, score: r.score, scored: game.scored });
  const h = game.scored ? pushHist(key, r.score) : null;
  sfx.end();
  if (xp.levelUp) setTimeout(() => { sfx.level(); speak('レベルアップしました'); }, 900);
  afterResultFn = null;
  if (r.panel) { // 視機能テストなど、結果画面を自分で描くもの
    resultPanel.custom(r.panel);
    nextBtn.set('目の記録へ'); afterResultFn = toRecords;
  } else {
    const lines = [{ t: `${game.name}　結果`, s: 0.085, b: true, c: C.white }];
    if (game.scored) {
      lines.push({ t: `${r.score} 点${isBest ? '　ベスト更新！' : ''}`, s: 0.11, b: true, c: isBest ? C.amber : C.green });
      const diff = h.prev === null ? '' : `　前回 ${h.prev} 点（${r.score - h.prev >= 0 ? '+' : ''}${r.score - h.prev}）`;
      lines.push({ t: `ベスト（${lv().name}）${best[key] ?? '-'} 点${diff}`, s: 0.04, c: C.dim });
    }
    r.lines.forEach(t => lines.push({ t, s: 0.042, c: C.cyan }));
    eyeLog.summaryLines().forEach(t => lines.push({ t, s: 0.04, c: C.white }));
    if (game.headCheck) lines.push({ t: `頭が動いた回数 ${headBadCount}`, s: 0.038, c: C.dim });
    const L = levelInfo();
    lines.push({
      t: xp.levelUp ? `レベルアップ！ 目のレベル ${L.lv}（+${xp.gained} 経験値）` : `目のレベル ${L.lv}　+${xp.gained} 経験値（次まで ${L.need - L.cur}）`,
      s: 0.045, b: xp.levelUp, c: xp.levelUp ? C.amber : C.green,
    });
    lines.push({ t: queue.length ? 'まばたきを数回して、次へ' : '外したら遠くを眺めて目を休めましょう', s: 0.04, c: C.dim });
    resultPanel.custom((ctx, k, p) => drawResultPanel(ctx, k, p, lines, eyeLog, h?.hist));
    if (isCourse && !queue.length) showCourseSummary = true;
    nextBtn.set(queue.length ? '次の種目へ' : (isCourse ? 'コースのまとめ' : 'もう一度'));
  }
  cleanupGame(); show('result', resultRoot);
}
function courseSummary() {
  showCourseSummary = false;
  const scored = courseScores.filter(s => s.scored);
  const lines = [
    { t: 'コース　完了！', s: 0.09, b: true, c: C.white },
    { t: `合計 ${scored.reduce((a, b) => a + b.score, 0)} 点`, s: 0.1, b: true, c: C.amber },
    ...scored.map(s => ({ t: `${s.name}　${s.score} 点`, s: 0.04, c: C.cyan })),
    ...courseLog.summaryLines().map(t => ({ t, s: 0.04, c: C.white })),
    { t: `連続 ${streak()} 日目。1日1〜2回、無理なく続けましょう`, s: 0.042, c: C.green },
  ];
  resultPanel.custom((ctx, k, p) => drawResultPanel(ctx, k, p, lines, courseLog));
  nextBtn.set('もう一度'); isCourse = false;
  speak('コース完了です。おつかれさまでした');
}
function afterResult() {
  if (afterResultFn) { const f = afterResultFn; afterResultFn = null; return f(); }
  if (queue.length) return nextInQueue();
  if (showCourseSummary) return courseSummary();
  startList(lastList, lastList.length > 1);
}

// ================================================================ メインループ
function drawHud(st) {
  hud.custom((ctx, k, p) => {
    p.text([
      { t: `${game.name}${game.scored ? `　${st.score} 点` : ''}`, s: 0.075, b: true, c: C.white },
      { t: st.info, s: 0.045, c: C.cyan },
      { t: game.untimed ? (st.sub || '') : `残り ${Math.max(0, Math.ceil(playSec - playT))} 秒`, s: 0.045, c: C.dim },
    ], [0.03, 0.02, p.w * 0.66, p.h - 0.02]);
    drawEyes(ctx, p.w * 0.66 * k, 0.02 * k, p.w * 0.32 * k, (p.h - 0.04) * k, eyeLog.live, eyeLog.gaze);
  });
}
function updateCount(dt) {
  countT -= dt;
  const n = Math.ceil(countT);
  if (n !== lastCount) { lastCount = n; if (n > 0) sfx.count(); else sfx.go(); bigCount.draw([{ t: n > 0 ? String(n) : 'GO!', s: 0.25, b: true, c: C.amber }]); }
  hud.draw([{ t: game.name, s: 0.08, b: true, c: C.white }, { t: game.timeText ?? `${playSec} 秒`, s: 0.05, c: C.dim }]);
  if (countT <= -0.4) { state = 'play'; bigCount.mesh.visible = false; }
}
function updatePlay(dt, input) {
  // 頭が正面からずれたら止める（目だけを動かすため）。戻すときは少し余裕を持たせる
  const dev = game.headCheck && input.xr ? headDeviationDeg() : 0;
  const bad = dev > (headBad ? 10 : 15);
  if (bad && !headBad) { headBadCount++; sfx.bad(); }
  headBad = bad; warn.mesh.visible = bad;
  if (bad) return;
  const half = playSec / 2;
  if (playT < half && playT + dt >= half && game.id !== 'cooldown') { fb('まばたきを2回して、目をうるおそう', C.cyan); speak('まばたき'); }
  playT += dt;
  const st = game.update(dt, input);
  eyeLog.update(game.fixation(), dt);
  if ((hudT -= dt) <= 0) { hudT = 1 / 15; drawHud(st); }
  if (playT >= playSec || st.done) finishGame();
}
const clock = new THREE.Clock();
let xrCentered = false;
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  const input = gatherInput();
  if (input.xr) updateHeadMotion(dt);
  if (input.xr && !xrCentered) { xrCentered = true; setTimeout(recenter, 300); }
  if (!input.xr) xrCentered = false;
  if (input.recenter) recenter();
  // フリー・見るだけ・医療をもとにした種目は B/Y で結果へ。はじめての注意事項は読むまで閉じない
  if (input.back && state === 'play' && (game.free || game.watch || game.clinic)) finishGame();
  else if (input.back && state !== 'menu' && !(state === 'safety' && !safetyAcked())) toMenu();
  handleButtons(input);
  exitBtn.mesh.visible = !!session; // VR の中だけ出す
  if (state === 'count') updateCount(dt);
  else if (state === 'play') {
    updatePlay(dt, input);
    if ((breakT += dt) >= BREAK_SEC) { breakT = 0; showNotice(BREAK_LINES); speak('20分たちました。ヘッドセットを外して、遠くを見て休みましょう'); }
    checkDayLimit(playT);
  }
  noticeT -= dt; notice.mesh.visible = noticeT > 0;
  if (fbT > 0) { fbT -= dt; fbPanel.mesh.visible = true; fbPanel.mesh.material.opacity = clamp(fbT / 0.3, 0, 1); }
  else fbPanel.mesh.visible = false;
  updateBursts(dt);
  renderer.render(scene, camera);
});

// ================================================================ VR 開始
const vrBtn = document.getElementById('vr'), msg = document.getElementById('msg');
(async () => {
  const ok = navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  const pcHelp = 'PC 確認モード：マウス＝レーザー／クリック＝トリガー／矢印キー＝スティック／Esc＝メニュー';
  if (ok) { vrBtn.disabled = false; msg.textContent = `Quest のブラウザで「VR で開始」を押してください。${pcHelp}`; }
  else msg.textContent = window.isSecureContext ? `この端末では VR が使えません（${pcHelp}）` : `VR には https で開く必要があります（${pcHelp}）`;
})();
vrBtn.addEventListener('click', async () => {
  audioInit();
  if (session) { session.end(); return; }
  session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
  session.addEventListener('end', () => { session = null; vrBtn.textContent = 'VR で開始'; toMenu(); camera.position.set(0, 1.2, 0); camera.rotation.set(0, 0, 0); setTimeout(recenter, 50); });
  await renderer.xr.setSession(session);
  vrBtn.textContent = 'VR を終了';
});
if (safetyAcked()) toMenu(); else toSafety();

// 動作確認用（URL に ?debug を付けたときだけ）
if (location.search.includes('debug')) {
  window.__eye = {
    GAMES, vtest, WATCH_COURSES, makeWatch, toPick, toMeasure, buildToday, toRecords, toCalendar, toWatchList, toSafety, drawSafety, startList, beginCountdown, afterResult, camera, renderer, scene, THREE,
    get state() { return state; }, get game() { return game; }, get log() { return eyeLog; },
    skip(sec) { playT = Math.max(playT, playSec - sec); }, go() { countT = -1; }, breakNow() { breakT = BREAK_SEC; },
    show(name) { // パネルの中身を画面に重ねて表示（確認用）
      document.getElementById('dbg')?.remove();
      const p = { hud, result: resultPanel, info: infoPanel, stats, title, records: recPanel, calendar: calPanel, watch: watchPanel, safety: safetyPanel, notice }[name]; if (!p) return;
      const img = new Image(); img.id = 'dbg'; img.src = p.cv.toDataURL();
      img.style.cssText = 'position:fixed;left:0;top:0;width:100vw;background:#222;z-index:9'; document.body.appendChild(img);
    },
  };
}
