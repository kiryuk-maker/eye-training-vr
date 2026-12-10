// 3D の小物：光・玉・ランドルト環・数字・棒・パーティクル・片目だけの物
import { THREE, D2R, scene } from './engine.js';
import { rand } from './util.js';
import { FONT } from './ui.js';

const glowTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d'); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv);
})();
export function makeGlow(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(size); return s;
}
export function makeOrb(radius, color) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), new THREE.MeshBasicMaterial({ color, fog: false }));
  const glow = makeGlow(color, radius * 6);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.18, 20), new THREE.MeshBasicMaterial({ color: 0x0a1018, fog: false }));
  dot.position.z = radius * 1.01;
  const face = new THREE.Group(); face.add(dot); face.userData.faceEye = true;
  g.add(core, glow, face);
  g.userData = { core, glow, face, dot, radius };
  g.setColor = c => { core.material.color.set(c); glow.material.color.set(c); };
  return g;
}

// ランドルト環（外径 = 切れ目の 5 倍、太さ = 切れ目）
export const DIRS = ['right', 'up', 'left', 'down'];
export const DIR_ANG = { right: 0, up: Math.PI / 2, left: Math.PI, down: -Math.PI / 2 };
export const DIR_JA = { right: '→', up: '↑', left: '←', down: '↓' };
export function makeLandolt({ ringColor = 0xffffff, backColor = 0x0a141e, halo = true } = {}) {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: backColor, transparent: true, opacity: 0.92, fog: false }));
  const gap = 0.55;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.0, 64, 1, gap / 2, Math.PI * 2 - gap), new THREE.MeshBasicMaterial({ color: ringColor, fog: false }));
  ring.position.z = 0.0005;
  g.add(back, ring);
  let hal = null;
  if (halo) {
    hal = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.22, 48), new THREE.MeshBasicMaterial({ color: 0x5ab0c0, transparent: true, opacity: 0.55, fog: false }));
    hal.position.z = -0.0005; g.add(hal);
  }
  g.userData = { ring, back, hal };
  g.setup = (dist, gapDeg, dir) => {
    const outerR = dist * Math.tan(gapDeg * D2R) * 2.5;
    ring.scale.setScalar(outerR); back.scale.setScalar(outerR * 1.55); if (hal) hal.scale.setScalar(outerR * 1.55);
    ring.rotation.z = DIR_ANG[dir];
  };
  return g;
}

// 数字などのスプライト
export function makeLabelSprite(text, color = '#ffffff', bg = 'rgba(10,30,40,0.92)', ring = '#7adcea') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const x = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const paint = (col, bgc, rc) => {
    x.clearRect(0, 0, 256, 256);
    x.fillStyle = bgc; x.beginPath(); x.arc(128, 128, 120, 0, Math.PI * 2); x.fill();
    x.lineWidth = 10; x.strokeStyle = rc; x.stroke();
    x.fillStyle = col; x.font = `700 ${text.length > 1 ? 130 : 150}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 128, 138); tex.needsUpdate = true;
  };
  paint(color, bg, ring);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: true, fog: false }));
  s.userData.redraw = paint;
  return s;
}

// パーティクル
const bursts = [];
export function burst(worldPos, color, n = 40, speed = 1) {
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos.set([worldPos.x, worldPos.y, worldPos.z], i * 3); vel.push(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(0.4, 1.4) * speed)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.02, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  scene.add(pts); bursts.push({ pts, vel, t: 0 });
}
export function updateBursts(dt) {
  for (let k = bursts.length - 1; k >= 0; k--) {
    const b = bursts[k]; b.t += dt;
    const a = b.pts.geometry.attributes.position;
    for (let i = 0; i < b.vel.length; i++) { a.array[i * 3] += b.vel[i].x * dt; a.array[i * 3 + 1] += b.vel[i].y * dt; a.array[i * 3 + 2] += b.vel[i].z * dt; }
    a.needsUpdate = true; b.pts.material.opacity = 1 - b.t / 0.7;
    if (b.t > 0.7) { scene.remove(b.pts); b.pts.geometry.dispose(); bursts.splice(k, 1); }
  }
}

// レイと点の距離（ワールド座標）
export function rayPointDist(r, wp) {
  const v = wp.clone().sub(r.o); const along = v.dot(r.d);
  if (along <= 0) return Infinity;
  return v.sub(r.d.clone().multiplyScalar(along)).length();
}

// 棒（長さ 1 の円柱を stretch で a→b に伸ばす）
const UP = new THREE.Vector3(0, 1, 0);
export const rod = (r, color) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
export function stretch(m, a, b) {
  m.position.copy(a).lerp(b, 0.5); m.scale.set(1, a.distanceTo(b), 1);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
}

// 片目だけに見せる（'L' = 左目、'R' = 右目）。子どもも含めて設定する
export function eyeOnly(obj, eye) { obj.traverse(o => o.layers.set(eye === 'L' ? 1 : 2)); return obj; }
