// 描画の土台：レンダラー・シーン・カメラ・ステージ（頭の位置と正面に合わせる入れ物）・背景・暗幕
import { rand } from './util.js';
import * as THREE from 'three';

export { THREE };

// ------------------------------------------------------------ 描画の土台
export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(0); // 周辺の文字・環をぼかさない
document.body.appendChild(renderer.domElement);

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03060b);
scene.fog = new THREE.Fog(0x0a1420, 5, 26);

export const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.03, 300);
camera.position.set(0, 1.2, 0);
scene.add(camera);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
});

// 頭の位置・正面に合わせる入れ物。中身は原点＝両目の中点、-Z＝正面
export const stage = new THREE.Group();
scene.add(stage);

export const D2R = Math.PI / 180;
export const IPD = 0.063;
export function sph(lonDeg, latDeg, dist) {
  const lo = lonDeg * D2R, la = latDeg * D2R;
  return new THREE.Vector3(dist * Math.cos(la) * Math.sin(lo), dist * Math.sin(la), -dist * Math.cos(la) * Math.cos(lo));
}
export function toLonLat(v) {
  return [Math.atan2(v.x, -v.z) / D2R, Math.atan2(v.y, Math.hypot(v.x, v.z)) / D2R];
}

// ------------------------------------------------------------ 背景
export const env = new THREE.Group();
scene.add(env);
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; void main(){
      vec3 zen = vec3(0.010,0.016,0.036); vec3 hor = vec3(0.05,0.08,0.12);
      vec3 c = mix(hor, zen, smoothstep(0.0, 0.5, abs(vP.y)));
      gl_FragColor = vec4(c, 1.0); }`,
  }));
  env.add(sky);
  const n = 1500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(0.06, 1), rand(-1, 1)).normalize().multiplyScalar(120);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  env.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xaabbdd, size: 0.2, fog: false, transparent: true, opacity: 0.75 })));
  const grid = new THREE.GridHelper(80, 80, 0x1f6a78, 0x1a5560);
  grid.material.transparent = true; grid.material.opacity = 0.5; grid.position.set(0.5, 0, 0.5);
  env.add(grid);
  scene.add(new THREE.HemisphereLight(0x8899bb, 0x112233, 1.2));
}

// 目を閉じる時間用の暗幕（頭に追従）
export const dimmer = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 12),
  new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
dimmer.renderOrder = 999; dimmer.visible = false;
camera.add(dimmer);
export function setDim(a) { dimmer.material.opacity = a; dimmer.visible = a > 0.005; }

// 片目だけに見せる物（レイヤー 1 = 左目、2 = 右目）。VR では three.js が目ごとに相手のレイヤーを外して描く。
// PC の画面では両方を重ねて表示する（確認用）。
camera.layers.enable(1);
camera.layers.enable(2);
