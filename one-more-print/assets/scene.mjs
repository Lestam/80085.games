// Live 3D: the shop's own models, not stand-ins. Hero row + one-model viewer.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const plastic = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .46, clearcoat: .12, clearcoatRoughness: .5, side: THREE.DoubleSide });

// vase-mode files are solid: the slicer leaves the top open. Show them the way they come off the printer.
function openTop(g) {
  const P = g.attributes.position, I = g.index.array; let top = -Infinity; for (let i = 0; i < P.count; i++) top = Math.max(top, P.getY(i));
  g.computeBoundingBox(); const lim = top - (g.boundingBox.max.y - g.boundingBox.min.y) * .004, keep = [];
  for (let i = 0; i < I.length; i += 3) if (P.getY(I[i]) < lim || P.getY(I[i + 1]) < lim || P.getY(I[i + 2]) < lim) keep.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(keep); return I.length - keep.length;
}

async function load(id, mm, color, pot) {
  const root = (await loader.loadAsync(`/one-more-print/models/${id}.glb`)).scene, mat = plastic(color);
  root.traverse(o => { if (o.isMesh) { if (pot) openTop(o.geometry); if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.material = mat; o.castShadow = o.receiveShadow = true; } });
  let box = new THREE.Box3().setFromObject(root); const s = mm / (box.max.y - box.min.y);
  root.scale.multiplyScalar(s); box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3()); root.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  const g = new THREE.Group(); g.add(root);
  return { g, mat, w: Math.max(box.max.x - box.min.x, box.max.z - box.min.z), h: mm };
}

function stage(el, mapSize) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.toneMapping = THREE.NoToneMapping;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; el.append(r.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16, 1, 10, 6000), pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .62; pm.dispose();
  const sun = new THREE.DirectionalLight('#fff3e2', 2.1); sun.castShadow = true; sun.shadow.mapSize.set(mapSize, mapSize); sun.shadow.radius = 7; sun.shadow.bias = -.0004; sun.shadow.normalBias = .6;
  scene.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), new THREE.ShadowMaterial({ color: '#1c0f22', opacity: .3 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  return { r, scene, cam, sun, floor };
}

/** draws only while visible; `step(dt)` returns true while something still moves */
function loop(el, r, step) {
  let seen = true, id = 0, t = 0;
  const tick = now => { id = 0; const dt = Math.min(.05, (now - t) / 1000); t = now; if (step(dt)) wake(); };
  const wake = () => { if (!id && seen && !document.hidden) { if (performance.now() - t > 100) t = performance.now(); id = requestAnimationFrame(tick); } };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(el);
  document.addEventListener('visibilitychange', wake);
  return wake;
}
const spring = t => 1 - Math.exp(-6 * t) * Math.cos(9 * t);

const FOOT = .112; // where the front edge of the models stands, share of the hero height from the bottom
export function hero(el, list) {
  const small = el.clientWidth < 700, { r, scene, cam, sun, floor } = stage(el, small ? 1024 : 2048);
  // night photo: neutral key, pink lamp on the left, violet on the right. Day photo: sun and a bright room
    const lamps = []; for (const [c, x, y, z, n] of [['#ff2fa8', -420, 190, -150, 2.6], ['#9a3dff', 420, 190, -150, 2.8], ['#ff5cc0', -300, 60, 160, .5]]) { const l = new THREE.DirectionalLight(c, n); l.position.set(x, y, z); lamps.push(l); }
  const world = new THREE.Group(); world.add(sun, sun.target); scene.add(world); floor.material.depthWrite = false;
  world.add(...lamps);
  const items = list.filter(i => !small || i.sm).map((i, n) => ({ ...i, n, spin: (n % 2 ? -1 : 1) * .32, v: 0, up: 0, age: -1, pivot: new THREE.Group() }));
  const lilac = new THREE.MeshStandardMaterial({ color: '#b79be6', roughness: .55 });
  const GAP = small ? 8 : 5;
  for (const i of items) {
    i.w = i.mm * i.ratio;
    i.slot = i.pod ? i.w + 12 : i.w; world.add(i.pivot);
    if (i.pod) {
      const R = i.slot / 2, b = 3, p = [[0, i.pod]]; for (let a = 0; a <= 6; a++) { const q = a / 6 * Math.PI / 2; p.push([R - b + b * Math.sin(q), i.pod - b + b * Math.cos(q)]); } p.push([R, 0]);
      const pod = new THREE.Mesh(new THREE.LatheGeometry(p.reverse().map(x => new THREE.Vector2(...x)), 72), lilac); pod.castShadow = pod.receiveShadow = true; i.podMesh = pod; world.add(pod);
    }
  }
  const total = items.reduce((s, i) => s + i.slot, 0) + GAP * (items.length - 1); let x = -total / 2;
  for (const i of items) { i.x = x + i.slot / 2; x += i.slot + GAP; i.z = [-14, 12, -6, 14, -10, 8][i.n % 6]; i.pivot.position.set(i.x, i.pod, i.z); i.podMesh?.position.set(i.x, 0, i.z); }
  sun.position.set(-total * .55, 420, 330); const c = sun.shadow.camera; Object.assign(c, { left: -total * .75, right: total * .75, top: 260, bottom: -200, near: 10, far: 1400 });

  // soft reflections: the flipped world goes into a small texture, gets blurred, and lies under the real picture
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
  const glass = new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, uniforms: { t: { value: mirror.texture }, px: { value: new THREE.Vector2() }, foot: { value: FOOT }, power: { value: 1 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float foot, power;
      void main(){ float d = clamp((foot + .05 - v.y) / (foot + .05), 0., 1.), k = 1.2 + 9. * d; vec4 c = vec4(0.); float w = 0.;
        for (int y = -4; y <= 4; y++) for (int x = -3; x <= 3; x++) { float g = exp(-float(x * x) * .16 - float(y * y) * .1); c += texture2D(t, v + vec2(float(x) * .55, float(y)) * px * k) * g; w += g; }
        c /= w; float a = c.a; if (a < .002) discard; gl_FragColor = vec4(c.rgb / a, 1.);
        #include <colorspace_fragment>
        float f = a * power * mix(.85, .16, d); gl_FragColor = vec4(gl_FragColor.rgb * f, f); }` });
  const sheet = new THREE.Scene(); sheet.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glass)); sheet.children[0].frustumCulled = false; r.autoClear = false;
  const solids = on => world.traverse(o => { if (o.isMesh) o.receiveShadow = on; });
  const draw = () => {
    floor.visible = false; solids(false); r.shadowMap.autoUpdate = false; world.scale.y = -1; r.setRenderTarget(mirror); r.setClearColor(0, 0); r.clear(); r.render(scene, cam);
    floor.visible = true; solids(true); r.shadowMap.autoUpdate = true; world.scale.y = 1; r.setRenderTarget(null); r.clear(); r.render(sheet, cam); r.render(scene, cam);
  };
  const light = () => {
    const night = document.documentElement.dataset.mode === 'dark'; for (const l of lamps) l.visible = night;
    scene.environmentIntensity = night ? .34 : .7; sun.color.set(night ? '#ffeef8' : '#fff4e0'); sun.intensity = night ? 1.55 : 2;
    floor.material.color.set(night ? '#080208' : '#39443a'); floor.material.opacity = night ? .6 : .34; glass.uniforms.power.value = night ? 1 : .5;
  };
  light();
  const layers = [...el.parentElement.querySelectorAll('[data-depth]')].map(n => [n, +n.dataset.depth]); let my = 0, ty = 0;

  let W = 1, H = 1;
  const fit = () => {
    W = el.clientWidth; H = el.clientHeight; r.setSize(W, H, false); cam.aspect = W / H; mirror.setSize(Math.ceil(W / 2), Math.ceil(H / 2)); glass.uniforms.px.value.set(2 / W, 2 / H);
    // the row fills the width, but never grows taller than its share of the hero
    const tall = 128, share = +getComputedStyle(el).getPropertyValue('--share') || .46, vh = Math.max(tall / share, total * 1.07 / cam.aspect), d = vh / 2 / Math.tan(cam.fov * Math.PI / 360);
    const y = vh / 2 - vh * FOOT; cam.position.set(0, y + d * .13, d); cam.lookAt(0, y, 0); cam.far = d * 4; cam.updateProjectionMatrix();
  };
  fit();
  const ray = new THREE.Raycaster(), p = new THREE.Vector2(9, 9); let hot = null, held = null, moved = 0, mx = 0, tx = 0;
  const at = e => { const b = el.getBoundingClientRect(); p.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(p, cam); return items.find(i => i.box && ray.ray.intersectsBox(i.box)); };
  const wake = loop(el, r, dt => {
    let busy = !calm; mx += (tx - mx) * .05; my += (ty - my) * .05; if (Math.abs(tx - mx) + Math.abs(ty - my) > .002) busy = true;
    for (const [n, k] of layers) n.style.transform = `translate3d(${(-mx * k).toFixed(2)}px,${(-my * k * .45).toFixed(2)}px,0)`;
    for (const i of items) {
      if (!i.g) continue; const on = i === hot || i === held;
      if (i.age < 3) { i.age += dt; busy = true; if (i.age > 0) i.pivot.scale.setScalar(calm ? 1 : Math.max(.001, spring(i.age))); }
      i.up += ((on ? 1 : 0) - i.up) * Math.min(1, 9 * dt); i.v *= Math.exp(-2.2 * dt);
      if (Math.abs(i.v) > .02 || Math.abs((on ? 1 : 0) - i.up) > .01 || i === held) busy = true;
      if (i !== held) i.pivot.rotation.y += (i.v + (calm ? 0 : i.spin * (1 + i.up * 1.6))) * dt;
      i.pivot.position.y = i.pod + i.up * 7; i.pivot.rotation.z = i.up * -.05;
    }
    scene.rotation.y = mx * .07; draw(); return busy;
  });
  el.addEventListener('pointermove', e => {
    if (held) { const dx = e.movementX; moved += Math.abs(dx); held.pivot.rotation.y += dx * .012; held.v = held.v * .6 + dx * .012 * 60 * .4; }
    else if (e.pointerType === 'mouse') { hot = at(e); el.style.cursor = hot ? 'grab' : ''; } wake();
  });
  el.addEventListener('pointerdown', e => { held = at(e) || null; moved = 0; if (held) { el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; held.v = 0; } });
  const drop = e => { if (held && moved < 5 && e.type === 'pointerup') location.href = held.url; held = null; el.style.cursor = ''; wake(); };
  el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop); el.addEventListener('pointerleave', () => { if (!held) hot = null; wake(); });
  // the whole first screen listens, not only the row of models
  if (!calm) { const box = el.parentElement; box.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; tx = e.clientX / innerWidth - .5; ty = (e.clientY - box.getBoundingClientRect().top) / box.clientHeight - .5; wake(); }); box.addEventListener('pointerleave', () => { tx = ty = 0; wake(); }); }
  new ResizeObserver(() => { fit(); draw(); wake(); }).observe(el);
  // centre first, then outwards
  (async () => { for (const i of [...items].sort((a, b) => Math.abs(a.x) - Math.abs(b.x))) { const m = await load(i.id, i.mm, i.plastic, i.pot); i.g = m.g; i.pivot.add(m.g); i.pivot.scale.setScalar(.001); i.age = 0; i.box = new THREE.Box3(new THREE.Vector3(i.x - i.w / 2, i.pod, i.z - i.w / 2), new THREE.Vector3(i.x + i.w / 2, i.pod + i.mm, i.z + i.w / 2)); wake(); } el.dataset.ready = 1; })();
  return () => { light(); draw(); wake(); };
}

export async function viewer(el, id, mm, color, pot) {
  const { r, scene, cam, sun, floor } = stage(el, 2048), m = await load(id, mm, color, pot), tilt = new THREE.Group(); tilt.add(m.g); scene.add(tilt);
  sun.position.set(-160, 260, 200); Object.assign(sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 10, far: 900 });
  const rad = Math.hypot(m.w, mm) / 2;
  const fit = () => { const W = el.clientWidth, H = el.clientHeight; if (!W) return; r.setSize(W, H, false); cam.aspect = W / H; const d = rad * 1.22 / Math.tan(cam.fov * Math.PI / 360) / Math.min(1, cam.aspect); cam.position.set(0, mm * .5 + d * .24, d); cam.lookAt(0, mm * .48, 0); cam.far = d * 4; cam.updateProjectionMatrix(); };
  let v = .5, held = false, rx = 0;
  const wake = loop(el, r, dt => { if (!held) { v += ((calm ? 0 : .5) - v) * Math.min(1, 2 * dt); m.g.rotation.y += v * dt; } tilt.rotation.x += (rx - tilt.rotation.x) * .2; floor.visible = Math.abs(tilt.rotation.x) < .04; r.render(scene, cam); return !calm || held || Math.abs(v) > .02 || Math.abs(rx - tilt.rotation.x) > .002; });
  el.addEventListener('pointerdown', e => { held = true; el.setPointerCapture(e.pointerId); wake(); });
  el.addEventListener('pointermove', e => { if (!held) return; m.g.rotation.y += e.movementX * .011; v = e.movementX * .5; if (e.pointerType === 'mouse') rx = Math.max(-.5, Math.min(1.1, rx + e.movementY * .006)); wake(); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { held = false; wake(); });
  el.tabIndex = 0; el.addEventListener('keydown', e => { const k = { ArrowLeft: -.25, ArrowRight: .25 }[e.key]; if (k) { m.g.rotation.y += k; e.preventDefault(); wake(); } });
  new ResizeObserver(() => { fit(); r.render(scene, cam); wake(); }).observe(el); fit(); wake();
  return c => { m.mat.color.set(c); wake(); r.render(scene, cam); };
}
