// 設定（難易度・1 種目の秒数・音声）。ブラウザに保存


const SETTINGS_KEY = 'eyeTrainSettings';
export const settings = Object.assign({ level: 1, sec: 45, voice: true }, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
export function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
export const LEVELS = [
  // near: 遠近トレーニングでいちばん近づく距離（m）、swing: ブランコの振れ幅（度）
  { name: 'やさしい', speed: 0.8, limit: 1.3, gap: 0.5, catchSlow: 0.6, schulte: 9, near: 0.38, swing: 55 },
  { name: 'ふつう', speed: 1.0, limit: 1.0, gap: 0.4, catchSlow: 0.0, schulte: 12, near: 0.3, swing: 62 },
  { name: 'むずかしい', speed: 1.25, limit: 0.75, gap: 0.3, catchSlow: -0.5, schulte: 16, near: 0.24, swing: 68 },
];
export const lv = () => LEVELS[settings.level];
