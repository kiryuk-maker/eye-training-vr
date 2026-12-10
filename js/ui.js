// 文字パネル・ボタン・配置
import { THREE, scene, sph, stage } from './engine.js';
import { sfx } from './audio.js';

export const FONT = '"Noto Sans JP","Noto Sans CJK JP","Hiragino Sans","Meiryo",sans-serif';
export const C = { white: '#eef5fa', cyan: '#7adcea', amber: '#ffc878', dim: '#93a6b4', green: '#7fe6a8', red: '#ff7a7a', violet: '#c3a6ff' };
// 長い文を幅に合わせて折り返す（日本語は 1 文字ずつ測る。句読点・閉じかっこは行の頭にしない）
const NO_HEAD = '、。，．）」』】！？ー';
export function wrapText(ctx, text, maxW) {
  const out = []; let line = '';
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW && line && !NO_HEAD.includes(ch)) { out.push(line); line = ch; } else line += ch;
  }
  if (line) out.push(line);
  return out;
}

export class Panel {
  constructor(wM, hM, pxPerM = 600, bg = true) {
    this.w = wM; this.h = hM; this.bg = bg;
    this.cv = document.createElement('canvas');
    this.cv.width = Math.round(wM * pxPerM); this.cv.height = Math.round(hM * pxPerM);
    this.ctx = this.cv.getContext('2d');
    this.k = this.cv.width / wM;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false }));
    this.mesh.renderOrder = 10; this.mesh.userData.faceEye = true;
    this.key = '';
  }
  frame(opts = {}) {
    const { ctx, cv } = this;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!this.bg) return;
    ctx.fillStyle = opts.fill || 'rgba(8,18,28,0.8)';
    ctx.strokeStyle = opts.stroke || 'rgba(90,176,192,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(3, 3, cv.width - 6, cv.height - 6, 0.05 * this.k); ctx.fill(); ctx.stroke();
  }
  // lines: [{t, s(文字の高さ m), c, b}]。area = [x0,y0,x1,y1]（m）で書く範囲を限定。
  // 少しはみ出す行は横に縮め、大きくはみ出す行は折り返す。全体が高さに入らなければ、全部を同じ割合で小さくする
  text(lines, area = null) {
    const { ctx, cv, k } = this;
    const [x0, y0, x1, y1] = area ? area.map(v => v * k) : [0, 0, cv.width, cv.height];
    const maxW = (x1 - x0) * 0.94;
    const layout = f => {
      const rows = [];
      for (const l of lines) {
        ctx.font = `${l.b ? 700 : 400} ${l.s * f * k}px ${FONT}`;
        const parts = ctx.measureText(l.t).width > maxW / 0.82 ? wrapText(ctx, l.t, maxW) : [l.t];
        parts.forEach(t => rows.push({ ...l, t, s: l.s * f }));
      }
      return rows;
    };
    let rows = layout(1), total = rows.reduce((a, l) => a + l.s * 1.35, 0) * k;
    if (total > (y1 - y0)) { rows = layout((y1 - y0) / total); total = rows.reduce((a, l) => a + l.s * 1.35, 0) * k; }
    let y = y0 + ((y1 - y0) - total) / 2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const l of rows) {
      const px = l.s * k;
      ctx.font = `${l.b ? 700 : 400} ${px}px ${FONT}`;
      ctx.fillStyle = l.c || C.white;
      ctx.fillText(l.t, (x0 + x1) / 2, y + px * 0.675, maxW);
      y += px * 1.35;
    }
  }
  draw(lines, opts = {}) {
    const key = JSON.stringify([lines, opts]);
    if (key === this.key) return;
    this.key = key;
    this.frame(opts); this.text(lines);
    this.tex.needsUpdate = true;
  }
  custom(fn, opts = {}) { this.key = ''; this.frame(opts); fn(this.ctx, this.k, this); this.tex.needsUpdate = true; }
}

// 目（ステージの原点）の方へ向ける。上の向きもステージに合わせる（寝ていて天井を見ているときもねじれない）
const _up = new THREE.Vector3();
export function faceEye(obj) {
  obj.up.copy(_up.set(0, 1, 0).applyQuaternion(stage.quaternion));
  obj.lookAt(stage.localToWorld(new THREE.Vector3(0, 0, 0)));
}
export function place(obj, parent, lon, lat, dist) {
  obj.position.copy(sph(lon, lat, dist)); parent.add(obj); obj.userData.faceEye = true;
  stage.updateMatrixWorld(true); faceEye(obj); return obj;
}

// ------------------------------------------------------------ ボタン
export const buttons = [];
export class Button {
  constructor(label, sub, wM, hM, onClick, accent = '#5ab0c0') {
    this.p = new Panel(wM, hM, 600);
    Object.assign(this, { label, sub, accent, onClick, hover: false, mesh: this.p.mesh });
    this.mesh.userData.button = this;
    this.redraw(); buttons.push(this);
  }
  set(label, sub = this.sub) { this.label = label; this.sub = sub; this.redraw(); }
  redraw() {
    const lines = [{ t: this.label, s: this.p.h * (this.sub ? 0.3 : 0.4), b: true, c: C.white }];
    if (this.sub) lines.push({ t: this.sub, s: this.p.h * 0.18, c: C.cyan });
    this.p.draw(lines, { fill: this.hover ? 'rgba(40,110,130,0.95)' : 'rgba(10,36,46,0.9)', stroke: this.hover ? '#ffc878' : this.accent });
  }
  setHover(h) { if (h !== this.hover) { this.hover = h; this.redraw(); if (h) sfx.tick(); } }
}
export function visibleInScene(o) { while (o) { if (!o.visible) return false; if (o === scene) return true; o = o.parent; } return false; }
