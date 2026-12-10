// 入力（コントローラー・マウス・キー）と頭の向き（正面合わせ・ずれ・回転の速さ）
import { THREE, camera, D2R, renderer, scene, stage } from './engine.js';
import { clamp } from './util.js';
import { audioInit, sfx } from './audio.js';
import { buttons, faceEye, visibleInScene } from './ui.js';

export const controllers = [];
const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i);
  const laser = new THREE.Line(laserGeo, new THREE.LineBasicMaterial({ color: 0x9fe8f0, transparent: true, opacity: 0.8 }));
  laser.scale.z = 6; c.add(laser);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.01, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  c.add(dot);
  c.userData = { laser, dot, source: null, trigger: false, prevStick: 0, prevBtn: [] };
  c.addEventListener('connected', e => { c.userData.source = e.data; });
  c.addEventListener('disconnected', () => { c.userData.source = null; });
  c.addEventListener('selectstart', () => { c.userData.trigger = true; });
  scene.add(c);
  const grip = renderer.xr.getControllerGrip(i);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 12), new THREE.MeshBasicMaterial({ color: 0x7adcea, transparent: true, opacity: 0.45 }));
  grip.add(hand);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.11, 16), new THREE.MeshStandardMaterial({ color: 0x334455, roughness: 0.6 }));
  body.rotation.x = Math.PI / 2; body.position.z = 0.04; grip.add(body);
  grip.userData.hand = hand;
  scene.add(grip);
  controllers.push({ ray: c, grip });
}
export function setLaserMode(mode) { // 'laser' | 'hand'
  controllers.forEach(({ ray, grip }) => {
    ray.userData.laser.visible = mode === 'laser';
    grip.userData.hand.material.opacity = mode === 'hand' ? 0.7 : 0.25;
    grip.userData.hand.scale.setScalar(mode === 'hand' ? 1.4 : 1);
  });
}

const mouse = { ndc: new THREE.Vector2(0, 0), click: false, inside: false };
const setNdc = e => { mouse.ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); mouse.inside = true; };
renderer.domElement.addEventListener('pointermove', setNdc);
renderer.domElement.addEventListener('pointerdown', e => { audioInit(); setNdc(e); mouse.click = true; });
const keyQueue = [];
addEventListener('keydown', e => {
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  if (map[e.key]) { keyQueue.push(map[e.key]); e.preventDefault(); }
  if (e.key === 'Escape') keyQueue.push('back');
  if (e.key === 'r') keyQueue.push('recenter');
  audioInit();
});

export const raycaster = new THREE.Raycaster();
export function gatherInput() {
  const input = { rays: [], triggers: [], dirs: [], back: false, recenter: false, hands: [], xr: renderer.xr.isPresenting };
  if (input.xr) {
    controllers.forEach(({ ray, grip }, i) => {
      const u = ray.userData;
      if (!u.source) { ray.visible = false; return; }
      ray.visible = true;
      const o = new THREE.Vector3().setFromMatrixPosition(ray.matrixWorld);
      const d = new THREE.Vector3(0, 0, -1).transformDirection(ray.matrixWorld);
      input.rays.push({ o, d, i, src: u.source });
      if (u.trigger) { input.triggers.push(input.rays.length - 1); u.trigger = false; }
      input.hands.push({ p: new THREE.Vector3().setFromMatrixPosition(grip.matrixWorld), src: u.source });
      const gp = u.source.gamepad;
      if (gp) {
        let ax = gp.axes[2] ?? 0, ay = gp.axes[3] ?? 0;
        if (Math.hypot(gp.axes[0] ?? 0, gp.axes[1] ?? 0) > Math.hypot(ax, ay)) { ax = gp.axes[0]; ay = gp.axes[1]; }
        const m = Math.hypot(ax, ay);
        if (m > 0.75 && u.prevStick < 0.45) input.dirs.push({ d: Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : (ay > 0 ? 'down' : 'up'), src: u.source });
        u.prevStick = m;
        const pressed = gp.buttons.map(b => b.pressed);
        if (pressed[4] && !u.prevBtn[4]) input.recenter = true;
        if (pressed[5] && !u.prevBtn[5]) input.back = true;
        u.prevBtn = pressed;
      }
    });
  } else {
    controllers.forEach(({ ray }) => { ray.visible = false; });
    if (mouse.inside) {
      raycaster.setFromCamera(mouse.ndc, camera);
      input.rays.push({ o: raycaster.ray.origin.clone(), d: raycaster.ray.direction.clone(), i: -1, src: null });
      if (mouse.click) input.triggers.push(0);
    }
  }
  mouse.click = false;
  while (keyQueue.length) {
    const k = keyQueue.shift();
    if (k === 'back') input.back = true; else if (k === 'recenter') input.recenter = true; else input.dirs.push({ d: k, src: null });
  }
  return input;
}

export function handleButtons(input) {
  const vis = buttons.filter(b => visibleInScene(b.mesh));
  const hovered = new Set();
  input.rays.forEach((r, ri) => {
    raycaster.set(r.o, r.d);
    const hit = raycaster.intersectObjects(vis.map(b => b.mesh), false)[0];
    if (r.i >= 0) controllers[r.i].ray.userData.laser.scale.z = hit ? hit.distance : 6;
    if (hit) {
      const b = hit.object.userData.button; hovered.add(b);
      if (input.triggers.includes(ri)) {
        sfx.click(); vibrate(r.src, 0.4, 30); setTimeout(() => b.onClick(), 0);
        input.triggers = input.triggers.filter(t => t !== ri);
      }
    }
  });
  buttons.forEach(b => b.setHover(hovered.has(b)));
}
export function vibrate(src, strength = 0.5, ms = 60) {
  const h = src?.gamepad?.hapticActuators?.[0];
  if (h?.pulse) h.pulse(strength, ms);
}

// ------------------------------------------------------------ 頭の向き
const headPos = new THREE.Vector3(), headDir = new THREE.Vector3(), headQuat = new THREE.Quaternion(), headScale = new THREE.Vector3();
function readHead() {
  const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  cam.updateMatrixWorld(true);
  cam.matrixWorld.decompose(headPos, headQuat, headScale);
  headDir.set(0, 0, -1).applyQuaternion(headQuat);
}
// 正面を合わせ直す。ふつうは左右の向きだけ合わせる（上下に傾いた画面にしない）。
// 頭が大きく傾いているとき（寝ている・天井を見ている）は、頭の向きそのものに合わせる → 天井側に画面が来る
export const LIE_DEG = 35;
export let lying = false;
export function recenter() {
  readHead();
  stage.position.copy(headPos);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(headQuat);
  lying = Math.acos(clamp(up.y, -1, 1)) / D2R > LIE_DEG;
  if (lying) stage.quaternion.copy(headQuat);
  else stage.rotation.set(0, Math.atan2(-headDir.x, -headDir.z), 0);
  stage.updateMatrixWorld(true);
  stage.traverse(o => { if (o.userData.faceEye) faceEye(o); });
}
export function headDeviationDeg() {
  readHead();
  const local = headDir.clone().applyQuaternion(stage.quaternion.clone().invert());
  return Math.acos(clamp(-local.z, -1, 1)) / D2R;
}

// 頭の回転の速さ（度/秒、ステージ座標）。メインループで毎フレーム updateHeadMotion(dt) を呼ぶ
export const headMotion = { yaw: 0, pitch: 0, yawRate: 0, pitchRate: 0, speed: 0 };
let prevYaw = null, prevPitch = 0;
export function updateHeadMotion(dt) {
  readHead();
  const f = headDir.clone().applyQuaternion(stage.quaternion.clone().invert());
  const yaw = Math.atan2(f.x, -f.z) / D2R, pitch = Math.asin(clamp(f.y, -1, 1)) / D2R;
  if (prevYaw !== null && dt > 0) {
    let dy = yaw - prevYaw; if (dy > 180) dy -= 360; if (dy < -180) dy += 360;
    const k = Math.min(1, dt / 0.06); // 少しなめらかにする
    headMotion.yawRate += (dy / dt - headMotion.yawRate) * k;
    headMotion.pitchRate += ((pitch - prevPitch) / dt - headMotion.pitchRate) * k;
    headMotion.speed = Math.hypot(headMotion.yawRate, headMotion.pitchRate);
  }
  prevYaw = yaw; prevPitch = pitch; headMotion.yaw = yaw; headMotion.pitch = pitch;
}
