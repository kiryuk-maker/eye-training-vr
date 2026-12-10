// 効果音と音声ガイド
import { clamp } from './util.js';
import { settings } from './settings.js';

let actx = null;
export function audioInit() {
  if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); setTimeout(preloadVoices, 0); }
  if (actx.state === 'suspended') actx.resume();
}
export function beep(freq, dur = 0.12, vol = 0.12, type = 'sine', pan = 0, slide = 0, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator(), g = actx.createGain(), p = actx.createStereoPanner();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  p.pan.value = clamp(pan, -1, 1);
  o.connect(g).connect(p).connect(actx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  ok: (pan = 0) => { beep(880, 0.12, 0.12, 'sine', pan); beep(1320, 0.16, 0.1, 'sine', pan, 0, 0.07); },
  ng: () => beep(180, 0.25, 0.12, 'square', 0, 0.7),
  tick: (pan = 0) => beep(1500, 0.04, 0.05, 'sine', pan),
  count: () => beep(880, 0.12, 0.1),
  go: () => beep(1320, 0.3, 0.12),
  hit: (pan = 0) => beep(660, 0.1, 0.14, 'triangle', pan, 2),
  bad: () => beep(140, 0.35, 0.14, 'sawtooth', 0, 0.6),
  end: () => [784, 659, 523, 1046].forEach((f, i) => beep(f, 0.3, 0.1, 'sine', 0, 0, i * 0.14)),
  click: () => beep(1000, 0.05, 0.08),
  level: () => [660, 880, 1100].forEach((f, i) => beep(f, 0.12, 0.09, 'triangle', 0, 0, i * 0.07)),
  breathIn: () => beep(392, 1.2, 0.05, 'sine', 0, 1.5),
  breathOut: () => beep(587, 1.6, 0.05, 'sine', 0, 0.66),
};
// 音声ガイド：録音済み（voice/index.json）を優先。無い文言は端末の読み上げで（無ければ何もしない）
let voiceMap = null, voiceSrc = null, speakId = 0;
const voiceBuf = new Map();
fetch('./voice/index.json').then(r => (r.ok ? r.json() : null)).then(m => { voiceMap = m; preloadVoices(); }).catch(() => {});
function loadVoice(text) {
  const f = voiceMap?.[text]; if (!f || !actx) return Promise.resolve(null);
  if (!voiceBuf.has(text)) {
    voiceBuf.set(text, fetch('./voice/' + f).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).catch(() => null));
  }
  return voiceBuf.get(text);
}
function preloadVoices() { if (voiceMap && actx) Object.keys(voiceMap).forEach(loadVoice); }
let jaVoice = null;
function pickVoice() { const vs = speechSynthesis.getVoices(); jaVoice = vs.find(v => v.lang?.startsWith('ja')) || null; }
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
export function speak(text) {
  if (!settings.voice) return;
  const id = ++speakId;
  if (voiceMap?.[text] && actx) {
    loadVoice(text).then(buf => {
      if (!buf || id !== speakId) return;
      try { voiceSrc?.stop(); } catch (e) { /* 止め済み */ }
      const s = actx.createBufferSource(), g = actx.createGain();
      s.buffer = buf; g.gain.value = 0.9; s.connect(g).connect(actx.destination); s.start(); voiceSrc = s;
    });
    return;
  }
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; if (jaVoice) u.voice = jaVoice; u.rate = 1.05; u.volume = 0.9;
    speechSynthesis.speak(u);
  } catch (e) { /* 音声なしで続行 */ }
}
