// 3D 장면을 만들 때 쓰는 도우미. 재질, 도형, 사람 모형, 불빛, 카메라와 손동작이 들어 있다.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Fog, Group, Mesh, Vector3, CanvasTexture, SRGBColorSpace, ACESFilmicToneMapping, PCFShadowMap,
  MeshStandardMaterial, MeshBasicMaterial, SpriteMaterial, Sprite, AdditiveBlending, BoxGeometry, PlaneGeometry, CylinderGeometry, SphereGeometry, CapsuleGeometry,
  TubeGeometry, CatmullRomCurve3, HemisphereLight, DirectionalLight, TextureLoader,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V = (x, y, z) => new Vector3(x, y, z);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export function stage(canvas, { still = false, onLost, sky, fog, exposure = 1.1, hemi, sun } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = exposure; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(27, 1, 0.5, 160); scene.fog = new Fog(...fog);
  let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)];

  const mats = new Map();
  const mat = (color, roughness = 0.85, extra) => { const key = color + '/' + roughness + JSON.stringify(extra || 0); if (!mats.has(key)) mats.set(key, new MeshStandardMaterial({ color, roughness, ...extra })); return mats.get(key); };
  const lit = (color, power = 1) => mat(color, 0.6, { emissive: color, emissiveIntensity: power });
  const add = (geometry, material, x, y, z, parent = scene, cast = true) => { const m = new Mesh(geometry, typeof material === 'number' ? mat(material) : material); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d, c, x, y, z, parent, cast) => add(new BoxGeometry(w, h, d), c, x, y, z, parent, cast);
  const soft = (w, h, d, c, x, y, z, parent, r = 0.04) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), c, x, y, z, parent);
  const tube = (r, h, c, x, y, z, parent, r2 = r, n = 16) => add(new CylinderGeometry(r2, r, h, n), c, x, y, z, parent);
  const ball = (r, c, x, y, z, parent, cast) => add(new SphereGeometry(r, 18, 13), c, x, y, z, parent, cast);
  const line = (points, r, c, parent, n = 24) => add(new TubeGeometry(new CatmullRomCurve3(points), n, r, 6), c, 0, 0, 0, parent);
  const group = (x, y, z, turn = 0, parent = scene) => { const g = new Group(); g.position.set(x, y, z); g.rotation.y = turn; parent.add(g); return g; };
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
  const glow = paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const halo = (x, y, z, size, color, parent = scene, opacity = 0.6) => { const s = new Sprite(new SpriteMaterial({ map: glow, color, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false })); s.position.set(x, y, z); s.scale.setScalar(size); parent.add(s); return s; };
  const pool = (x, y, z, w, d, color, opacity, parent = scene) => { const p = new Mesh(new PlaneGeometry(w, d), new MeshBasicMaterial({ map: glow, color, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false })); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); parent.add(p); return p.material; };
  // 글자 판. bg 가 없으면 글자만 보인다.
  const sign = (w, h, words, { bg = null, ink = '#fff', font = '"Pretendard Variable",sans-serif', size = 0.6, weight = 700, glowing = 0 } = {}) => {
    const k = 200, map = paint(Math.round(w * k), Math.round(h * k), (g, W, H) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; const rows = [].concat(words); rows.forEach((t, i) => { g.font = `${weight} ${H * size / rows.length}px ${font}`; g.fillText(t, W / 2, H * (i + 0.5) / rows.length + H * 0.03 / rows.length, W * 0.92); }); });
    const m = glowing ? new MeshBasicMaterial({ map, transparent: !bg }) : new MeshStandardMaterial({ map, transparent: !bg, roughness: 0.8 }); if (glowing) m.color.setScalar(glowing); return new Mesh(new PlaneGeometry(w, h), m);
  };
  const photo = async (url) => { const t = await new TextureLoader().loadAsync(url); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
  // 김이나 연기. from() 은 나오는 자리를 준다.
  const steam = (n, from, { color = 0xffffff, rise = 1.2, size = 0.4, speed = 0.3, opacity = 0.3, drift = 0.2 } = {}) => { const list = Array.from({ length: n }, (_, i) => { const s = new Sprite(new SpriteMaterial({ map: glow, color, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.userData = { t: i / n, i }; scene.add(s); return s; }); return (time, power = 1) => { for (const s of list) { const t = (s.userData.t + time * speed) % 1, p = from(s.userData.i); s.position.set(p.x + Math.sin(t * 5 + s.userData.i * 9) * 0.12 + t * drift, p.y + t * rise, p.z); s.scale.setScalar(size * (0.5 + t * 1.6)); s.material.opacity = Math.sin(Math.PI * t) * opacity * power; } }; };

  /* 사람. +z 를 바라본다. seat 이면 앉은 자세이고 y 는 앉는 면의 높이다 */
  const person = (x, y, z, turn, { shirt = 0xffffff, pants = 0x39415c, hair = 0x2d211d, skin = 0xf2c5a2, shoe = 0x2a2a33, apron, hat, scarf, long, seat, k = 1, arms = [-0.25, -0.25] } = {}, parent = scene) => {
    const p = group(x, y, z, turn, parent); p.scale.setScalar(k); const hip = seat ? 0.06 : 0.74, c = mat(shirt), s = mat(skin, 0.7), hr = mat(hair, 0.8);
    const body = group(0, hip, 0, 0, p); add(new CapsuleGeometry(0.17, 0.3, 5, 16), c, 0, 0.3, 0, body).scale.set(1.08, 1, 0.82); add(new CylinderGeometry(0.055, 0.06, 0.12, 12), s, 0, 0.62, 0, body);
    const head = group(0, 0.8, 0, 0, body); ball(0.155, s, 0, 0, 0, head).scale.set(0.95, 1.05, 0.95); const h1 = ball(0.168, hr, 0, 0.035, -0.032, head); h1.scale.set(0.98, 1, 0.93); if (long) soft(0.27, 0.3, 0.11, hr, 0, -0.12, -0.1, head, 0.05);
    for (const e of [-1, 1]) { ball(0.016, 0x2a211f, e * 0.052, 0.005, 0.146, head, false); ball(0.024, 0xeaa58c, e * 0.092, -0.045, 0.118, head, false); } add(new CapsuleGeometry(0.006, 0.035, 3, 6), 0x9c4a3c, 0, -0.06, 0.142, head, false).rotation.z = Math.PI / 2;
    if (hat === 'chef') { tube(0.13, 0.14, 0xffffff, 0, 0.17, -0.01, head, 0.135); ball(0.18, 0xffffff, 0, 0.29, -0.01, head).scale.y = 0.62; } else if (hat === 'band') tube(0.171, 0.055, scarf || 0xd6452f, 0, 0.08, -0.02, head); else if (hat !== undefined) { ball(0.176, hat, 0, 0.06, -0.02, head).scale.set(1, 0.95, 1); add(new CylinderGeometry(0.12, 0.12, 0.02, 20), hat, 0, 0.075, 0.14, head).scale.z = 0.9; }
    if (apron !== undefined) { soft(0.32, 0.36, 0.05, apron, 0, 0.27, 0.125, body, 0.03); soft(0.36, 0.42, 0.08, apron, 0, -0.1, 0.105, body, 0.03); }
    const limb = (list, r, material, at, l1, l2) => { const a = group(at[0], at[1], at[2], 0, list); add(new CapsuleGeometry(r, l1 - r, 4, 10), material, 0, -l1 / 2, 0, a); const b = group(0, -l1, 0, 0, a); add(new CapsuleGeometry(r * 0.9, l2 - r, 4, 10), material, 0, -l2 / 2, 0, b); return { a, b }; };
    const arm = [-1, 1].map((e, i) => { const l = limb(body, 0.052, c, [e * 0.215, 0.48, 0], 0.24, 0.22); ball(0.055, s, 0, -0.25, 0, l.b); l.a.rotation.x = arms[i]; l.a.rotation.z = e * 0.12; l.b.rotation.x = arms[i] * 0.9 - 0.15; return l; });
    const leg = [-1, 1].map((e) => { const l = limb(p, 0.072, mat(pants), [e * 0.095, hip, 0], 0.34, 0.34); soft(0.13, 0.09, 0.25, shoe, 0, -0.38, 0.045, l.b, 0.04); if (seat) { l.a.rotation.x = -1.5; l.b.rotation.x = 1.45; } return l; });
    return { p, body, head, arm, leg, walk(t) { leg.forEach((l, i) => { const v = Math.sin(t + i * Math.PI); l.a.rotation.x = -v * 0.55; l.b.rotation.x = Math.max(0, Math.sin(t + i * Math.PI + 1.4)) * 0.8; arm[i].a.rotation.x = v * 0.5; }); body.position.y = hip + Math.abs(Math.sin(t)) * 0.02; } };
  };
  // 네발짐승(강아지). +z 를 바라본다.
  const dog = (x, y, z, turn, color = 0xe0b27a, parent = scene) => { const d = group(x, y, z, turn, parent), c = mat(color, 0.95); add(new CapsuleGeometry(0.15, 0.3, 5, 14), c, 0, 0.34, 0, d).rotation.x = Math.PI / 2; for (const a of [-1, 1]) for (const b of [-1, 1]) add(new CapsuleGeometry(0.045, 0.16, 4, 8), c, a * 0.085, 0.13, b * 0.16, d); const head = group(0, 0.56, 0.3, 0, d); ball(0.15, c, 0, 0, 0, head); ball(0.085, 0xfff3df, 0, -0.045, 0.12, head).scale.set(1, 0.8, 1); ball(0.032, 0x2a211f, 0, -0.015, 0.2, head); for (const e of [-1, 1]) { ball(0.018, 0x2a211f, e * 0.055, 0.045, 0.133, head); soft(0.07, 0.15, 0.05, 0xb98246, e * 0.135, 0.02, -0.01, head, 0.03).rotation.z = e * 0.25; } const tail = group(0, 0.42, -0.28, 0, d); add(new CapsuleGeometry(0.032, 0.18, 4, 8), c, 0, 0.09, -0.03, tail).rotation.x = -0.5; return { d, head, tail }; };

  /* 빛 */
  scene.background = paint(16, 512, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); sky.forEach((s) => r.addColorStop(...s)); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const ambient = new HemisphereLight(...hemi), key = new DirectionalLight(sun.color, sun.power); key.position.set(...sun.at); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = sun.blur || 4; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; const R = sun.range || 12; Object.assign(key.shadow.camera, { left: -R, right: R, top: R, bottom: -R, far: 60 }); scene.add(ambient, key);

  /* 움직이지 않는 부품은 재질별로 한 덩어리로 합쳐 휴대폰의 부담을 줄인다 */
  const merge = (moving = []) => {
    scene.updateMatrixWorld(true); const skip = new Set(moving), groups = new Map();
    const collect = (node) => { if (skip.has(node)) return; if (node.isMesh && !node.isInstancedMesh && !node.material.transparent) { const k = node.material.uuid + node.castShadow; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(node); } node.children.forEach(collect); }; collect(scene);
    for (const list of groups.values()) { if (list.length < 2) continue; const parts = list.map((m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups(); return g.applyMatrix4(m.matrixWorld); }); const whole = new Mesh(mergeGeometries(parts), list[0].material); whole.castShadow = list[0].castShadow; whole.receiveShadow = true; scene.add(whole); list.forEach((m) => { m.removeFromParent(); m.geometry.dispose(); }); parts.forEach((g) => g.dispose()); }
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  };

  /* 카메라, 손동작, 반복. view(좁은 화면인지) 는 { target, far, near:{target, far} } 를 준다. near 는 고른 것을 가까이 볼 때 쓴다 */
  const play = ({ base = 0.5, pitch: basePitch = 0.2, shift = 0.2, left = -0.5, right = 0.5, view, step }) => {
    let yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0, hoverX = 0, hoverY = 0, intro = still ? 1 : 0, wide = true, now = view(true), zoom = 0, wantZoom = 0, time = 0, last = 0, frame = 0, visible = true, dead = false; const aim = V(0, 0, 0);
    const place = () => { const ease = 1 - Math.pow(1 - intro, 3), z = smooth(zoom), a = base + yaw - (1 - ease) * 0.4 + z * (now.near.yaw || 0), p = basePitch + pitch + (1 - ease) * 0.1 + z * (now.near.pitch || 0), r = now.far + (now.near.far - now.far) * z + (1 - ease) * 4; aim.copy(now.target).lerp(now.near.target, z); camera.position.set(aim.x + Math.sin(a) * Math.cos(p) * r, aim.y + Math.sin(p) * r, aim.z + Math.cos(a) * Math.cos(p) * r); camera.lookAt(aim); };
    const tick = (dt) => { time += dt; intro = Math.min(1, intro + dt / 2.6); zoom += clamp(wantZoom - zoom, -dt / 1.5, dt / 1.5); const k = 1 - Math.exp(-dt * 6); yaw += (wantYaw + hoverX * 0.06 - yaw) * k; pitch += (wantPitch + hoverY * 0.03 - pitch) * k; if (step(dt, time)) renderer.shadowMap.needsUpdate = true; };
    const draw = () => { place(); renderer.render(scene, camera); };
    const size = (w, h, ratio) => { wide = w / h > 1.05; now = view(wide, w / h); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.setViewOffset(w, h, wide ? -w * shift : 0, 0, w, h); camera.updateProjectionMatrix(); draw(); };   // 글자 자리를 비우려고 넓은 화면에서는 장면을 오른쪽에 둔다
    const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && h) size(w, h, Math.min(devicePixelRatio || 1, w / h > 1.05 ? 1.75 : 2)); };
    const loop = (t) => { frame = 0; const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; tick(dt); draw(); wake(); };
    const wake = () => { if (!still && visible && !dead && !document.hidden && !frame) frame = requestAnimationFrame(loop); };
    const jump = (s) => { for (let i = 0; i < s * 20; i++) tick(0.05); draw(); };
    const settle = (s = 6) => { if (still) jump(s); else wake(); };
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: wantYaw, pitch: wantPitch, id: e.pointerId }; if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); if (drag && drag.id === e.pointerId) { wantYaw = clamp(drag.yaw - (e.clientX - drag.x) / r.width * 1.7, left, right); if (e.pointerType === 'mouse') wantPitch = clamp(drag.pitch + (e.clientY - drag.y) / r.height * 0.7, -0.1, 0.3); if (still) settle(1); } else if (e.pointerType === 'mouse' && !still) { hoverX = -((e.clientX - r.left) / r.width - 0.5) * 2; hoverY = ((e.clientY - r.top) / r.height - 0.5) * 2; } });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, () => { drag = null; });
    canvas.addEventListener('webglcontextlost', () => { dead = true; if (onLost) onLost(); });
    document.addEventListener('visibilitychange', () => { last = performance.now(); wake(); }); new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = performance.now(); wake(); }).observe(canvas); new ResizeObserver(resize).observe(canvas); resize();
    return { settle, jump, look(z) { wantZoom = z; if (still) zoom = z; }, get time() { return time; }, get wide() { return wide; }, get info() { return renderer.info.render; },
      // 사진을 찍는다. 3D가 안 되는 기기에 보여줄 그림을 만들 때 쓴다.
      shot(w, h, s = 3, q = 0.86) { intro = 1; jump(s); size(w, h, 1); renderer.shadowMap.needsUpdate = true; draw(); const url = canvas.toDataURL('image/jpeg', q); resize(); return url; } };
  };
  return { renderer, scene, camera, rnd, pick, mat, lit, add, box, soft, tube, ball, line, group, paint, glow, halo, pool, sign, photo, steam, person, dog, ambient, key, merge, play };
}
