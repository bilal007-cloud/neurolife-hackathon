/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * NeuroLife 3D Brain Map (web only).
 *
 * A procedural brain (no model files) drawn with three.js, which is loaded at runtime from
 * /vendor/three-0.186.1.min.js (copied from the `three` npm package into apps/mobile/public), so the
 * app needs no new npm dependency. Region colours come from the person's own data (see /v1/brain).
 * It is an illustration for learning, not a scan.
 */

export type RegionKey = 'frontal' | 'temporal' | 'parietal' | 'occipital' | 'speech' | 'cerebellum' | 'brainstem' | 'vessels';
export const REGION_KEYS: RegionKey[] = ['frontal', 'temporal', 'parietal', 'occipital', 'speech', 'cerebellum', 'brainstem', 'vessels'];
const SURFACE: RegionKey[] = ['frontal', 'parietal', 'temporal', 'occipital', 'speech', 'cerebellum', 'brainstem'];   // shader order

export type BrainAPI = {
  setValues: (values: Partial<Record<RegionKey, number | null>>, ms?: number) => void;
  setAttention: (keys: RegionKey[]) => void;
  select: (key: RegionKey | null, fly?: boolean) => void;
  showVessels: (on: boolean) => void;
  setActivity: (level: number) => void;
  snapshot: (title: string, subtitle: string) => string;
  exportSTL: () => Blob;
  exportGLB: () => Blob;
  dispose: () => void;
};

let threeP: Promise<any> | null = null;
export function loadThree(): Promise<any> {
  // Not a bundler import on purpose: the file is served as a static asset next to the web app.
  if (!threeP) threeP = (new Function('u', 'return import(u)') as (u: string) => Promise<any>)('/vendor/three-0.186.1.min.js');
  return threeP;
}

/* ------------------------------------------------------------------ colour scale */
const STOPS: [number, number[]][] = [
  [0, [1.0, 0.33, 0.4]], [44, [1.0, 0.4, 0.4]], [54, [1.0, 0.68, 0.26]], [62, [0.36, 0.62, 1.0]], [72, [0.22, 0.84, 0.9]], [84, [0.26, 0.9, 0.55]], [100, [0.4, 1.0, 0.62]],
];
const NO_DATA = [0.36, 0.4, 0.52];
export function valueColor(v: number | null | undefined): number[] {
  if (v == null) return NO_DATA;
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i];
      const t = (v - a) / (b - a);
      return ca.map((c, k) => c + (cb[k] - c) * t);
    }
  }
  return STOPS[STOPS.length - 1][1];
}
export const valueHex = (v: number | null | undefined) =>
  '#' + valueColor(v).map((c) => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0')).join('');

/* ------------------------------------------------------------------ geometry helpers */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const R = rng(7);
const WAVES = Array.from({ length: 8 }, (_, i) => {
  const th = R() * Math.PI * 2, ph = Math.acos(2 * R() - 1);
  return { k: [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)], f: 10 + i * 2.4, p: R() * 6.28, a: 1 / (1 + i * 0.3) };
});
const WAVE_SUM = WAVES.reduce((s, w) => s + w.a, 0);

/** Gyri pattern in 0..1: 1 on a fold's crest, 0 in the thin groove (sulcus) between folds. */
function gyri(x: number, y: number, z: number) {
  let g = 0;
  for (const w of WAVES) g += w.a * Math.sin((x * w.k[0] + y * w.k[1] + z * w.k[2]) * w.f + w.p);
  const a = Math.abs(g / (WAVE_SUM * 0.42));
  const t = Math.max(0, Math.min(1, (a - 0.03) / 0.34));
  return t * t * (3 - 2 * t);
}

const HEMI_X = 0.42;
/** A point of one hemisphere for a unit direction `d`; side = +1 left hemisphere (+x), -1 right. Returns [x,y,z, cavity, medial]. */
function hemiPoint(d: number[], side: number): number[] {
  const [x, y, z] = d;
  const medial = x * side < 0;
  const taper = 1 - 0.16 * z * z;                          // narrower at the front and the back
  let px = x * (medial ? 0.405 : 0.5 * taper);              // the inner wall meets the midline
  let py = y * (y > 0 ? 0.7 : 0.48);                        // domed on top, flatter underneath
  const pz = z * (z > 0 ? 1.1 : 1.06);
  if (y > 0 && !medial) px *= 1 - 0.18 * y * y;             // rounder top edge
  if (y < -0.1 && z > 0.1) py -= 0.1 * (-y) * z;            // temporal pole drops a little at the front
  const lateral = Math.max(0, x * side);
  // Sylvian fissure: a deep groove on the side, from the lower front towards the back
  const groove = py - (-0.05 - 0.3 * pz);
  const sylvian = lateral > 0.3 && pz > -0.5 ? Math.exp(-(groove * groove) / 0.0022) * 0.05 * Math.min(1, (lateral - 0.3) * 3) : 0;
  const cav = gyri(px * 1.3, py * 1.3, pz * 1.3);
  const amp = medial ? 0.014 : 0.05;
  const k = 1 + amp * cav - amp * 0.6 - sylvian;
  return [px * k + side * HEMI_X, py * k + 0.12, pz * k, cav * (1 - Math.min(1, sylvian * 14)), medial ? 1 : 0];
}

const CENTERS: Record<string, number[]> = {
  frontal: [0.42, 0.36, 0.7], parietal: [0.42, 0.72, -0.3], temporal: [0.78, -0.24, 0.08], occipital: [0.36, 0.2, -0.98], speech: [0.86, 0.0, 0.46],
};
function hemiWeights(p: number[], side: number) {
  const w: number[] = [];
  for (const key of ['frontal', 'parietal', 'temporal', 'occipital']) {
    const c = CENTERS[key];
    const dx = p[0] - c[0] * side, dy = p[1] - c[1], dz = p[2] - c[2];
    w.push(Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.16));
  }
  let sp = 0;
  if (side > 0) {
    const c = CENTERS.speech;
    const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2];
    sp = 1.8 * Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.04);
  }
  w.push(sp);
  const s = w.reduce((a, b) => a + b, 0) || 1;
  return w.map((v) => Math.pow(v / s, 1.6));
}

/* ------------------------------------------------------------------ scene */
export async function createBrain(container: HTMLElement, opts: {
  onSelect: (key: RegionKey | null) => void;
  onHover?: (key: RegionKey | null) => void;
  labels: Record<RegionKey, string>;
  compact?: boolean;
}): Promise<BrainAPI> {
  const THREE = await loadThree();
  const W = () => Math.max(10, container.clientWidth), H = () => Math.max(10, container.clientHeight);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W(), H());
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab;outline:none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, W() / H(), 0.1, 100);
  let camDist = opts.compact ? 5.4 : 5.9;
  camera.position.set(0, 0.3, camDist);
  camera.lookAt(0, opts.compact ? -0.12 : 0.06, 0);
  const brain = new THREE.Group();
  scene.add(brain);

  /* ---------- shared shader */
  const uCol = SURFACE.map((k) => new THREE.Vector3(...valueColor(null)));
  const uGlow = SURFACE.map(() => 0);
  const uAttn = SURFACE.map(() => 0);
  const uniforms = {
    uCol: { value: uCol }, uGlow: { value: uGlow }, uAttn: { value: uAttn }, uTime: { value: 0 }, uLight: { value: new THREE.Vector3(0.5, 0.8, 0.9).normalize() },
  };
  const vert = `
    attribute vec4 aW0; attribute vec4 aW1;
    varying vec4 vW0; varying vec4 vW1; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){
      vW0 = aW0; vW1 = aW1; vP = position;
      vec4 mv = modelViewMatrix * vec4(position,1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;
  const frag = `
    uniform vec3 uCol[7]; uniform float uGlow[7]; uniform float uAttn[7]; uniform float uTime; uniform vec3 uLight;
    varying vec4 vW0; varying vec4 vW1; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){
      float w[7]; w[0]=vW0.x; w[1]=vW0.y; w[2]=vW0.z; w[3]=vW0.w; w[4]=vW1.x; w[5]=vW1.y; w[6]=vW1.z;
      float cav = vW1.w;
      vec3 col = vec3(0.0); float tot = 0.0; float glow = 0.0;
      float attn = 0.0;
      for (int i = 0; i < 7; i++) { col += uCol[i] * w[i]; tot += w[i]; glow += uGlow[i] * w[i]; attn += uAttn[i] * w[i]; }
      col /= max(tot, 0.0001); glow /= max(tot, 0.0001); attn /= max(tot, 0.0001);
      vec3 n = normalize(vN);
      float lam = max(dot(n, normalize(uLight)), 0.0);
      float fres = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.4);
      vec3 tissue = mix(col * 0.22, col * 0.95, 0.35 + 0.65 * lam);
      tissue *= 0.3 + 0.85 * cav;
      float scan = smoothstep(0.035, 0.0, abs(fract(vP.y * 0.55 - uTime * 0.18) - 0.5)) * 0.35;
      float pulse = 0.5 + 0.5 * sin(uTime * 3.2);
      vec3 c = tissue + col * fres * 1.15 + col * scan * (0.4 + glow);
      c = mix(c, c * 1.35 + col * (0.25 + 0.2 * pulse), glow);
      c += vec3(1.0) * glow * fres * 0.45;
      float beat = pow(0.5 + 0.5 * sin(uTime * 2.6), 3.0);
      c = mix(c, vec3(1.0, 0.6, 0.2) * (0.75 + 0.35 * lam) * (0.6 + 0.5 * cav), attn * (0.2 + 0.5 * beat));
      c += vec3(1.0, 0.55, 0.15) * attn * fres * (0.3 + 0.7 * beat);
      gl_FragColor = vec4(c, 1.0);
    }`;
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag });

  const exportParts: { pos: Float32Array; idx: Uint32Array; w0: Float32Array; w1: Float32Array }[] = [];

  /* ---------- hemispheres */
  function hemisphere(side: number) {
    const g = new THREE.SphereGeometry(1, 180, 130);
    const pos = g.attributes.position;
    const n = pos.count;
    const w0 = new Float32Array(n * 4), w1 = new Float32Array(n * 4);
    const d = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      d[0] = pos.getX(i); d[1] = pos.getY(i); d[2] = pos.getZ(i);
      const p = hemiPoint(d, side);
      pos.setXYZ(i, p[0], p[1], p[2]);
      const wt = hemiWeights(p, side);
      w0.set([wt[0], wt[1], wt[2], wt[3]], i * 4);
      w1.set([wt[4], 0, 0, p[3]], i * 4);
    }
    g.setAttribute('aW0', new THREE.BufferAttribute(w0, 4));
    g.setAttribute('aW1', new THREE.BufferAttribute(w1, 4));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.userData.kind = 'hemi';
    brain.add(m);
    exportParts.push({ pos: pos.array as Float32Array, idx: Uint32Array.from(g.index.array), w0, w1 });
    return m;
  }
  const hemis = [hemisphere(1), hemisphere(-1)];

  /* ---------- cerebellum and brainstem */
  function solid(g: any, slot: number, shape: (x: number, y: number, z: number) => number[]) {
    const pos = g.attributes.position;
    const n = pos.count;
    const w0 = new Float32Array(n * 4), w1 = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const p = shape(pos.getX(i), pos.getY(i), pos.getZ(i));
      pos.setXYZ(i, p[0], p[1], p[2]);
      w1.set([0, slot === 5 ? 1 : 0, slot === 6 ? 1 : 0, p[3]], i * 4);
    }
    g.setAttribute('aW0', new THREE.BufferAttribute(w0, 4));
    g.setAttribute('aW1', new THREE.BufferAttribute(w1, 4));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.userData.kind = slot === 5 ? 'cerebellum' : 'brainstem';
    brain.add(m);
    const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
    exportParts.push({ pos: pos.array as Float32Array, idx, w0, w1 });
    return m;
  }
  const cerebellum = solid(new THREE.SphereGeometry(1, 140, 90), 5, (x, y, z) => {
    const fol = 0.5 + 0.5 * Math.sin(y * 60 + Math.sin(x * 5 + z * 3) * 1.6);
    const k = 1 + 0.016 * fol;
    const mid = 1 - 0.2 * Math.exp(-(x * x) / 0.012) * Math.max(0, -z);   // notch between the two halves
    const flat = y > 0 ? 0.8 : 1;                                          // flatter top, tucked under the hemispheres
    return [x * 0.54 * k * mid, y * 0.27 * k * flat - 0.43, z * 0.36 * k - 0.6, 0.3 + 0.7 * fol];
  });
  const stemGeo = new THREE.CylinderGeometry(0.115, 0.15, 0.8, 48, 24, false);
  const brainstem = solid(stemGeo, 6, (x, y, z) => {
    const t = y + 0.4;   // 0 bottom .. 0.8 top
    const bulge = 1 + 0.32 * Math.exp(-((t - 0.52) ** 2) / 0.012);   // the pons
    return [x * bulge, y - 0.72, z * bulge - 0.22 - (0.8 - t) * 0.16, 0.8];
  });

  /* ---------- blood vessels (lab factors) */
  const vesselMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...valueColor(null)), transparent: true, opacity: 0.95 });
  const vessels = new THREE.Group();
  vessels.visible = false;
  brain.add(vessels);
  const VR = rng(11);
  for (const side of [1, -1]) {
    for (let b = 0; b < 7; b++) {
      const pts: any[] = [];
      let th = -0.15 + VR() * 0.3, ph = 0.25 + (b / 7) * 0.5 + VR() * 0.05;   // start low on the side
      const dth = 0.06 + VR() * 0.05, dph = (VR() - 0.5) * 0.09;
      for (let s = 0; s < 16; s++) {
        const dir = [Math.cos(th) * Math.cos(ph) * side, Math.sin(th), Math.cos(th) * Math.sin(ph) * (b % 2 ? 1 : -1)];
        const len = Math.hypot(dir[0], dir[1], dir[2]);
        const p = hemiPoint(dir.map((v) => v / len), side);
        const cx = side * HEMI_X, cy = 0.12;
        pts.push(new THREE.Vector3(cx + (p[0] - cx) * 1.025, cy + (p[1] - cy) * 1.025, p[2] * 1.025));
        th += dth + (VR() - 0.5) * 0.05; ph += dph + (VR() - 0.5) * 0.06;
        if (th > 1.3) break;
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      vessels.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.011 + VR() * 0.006, 6, false), vesselMat));
    }
  }

  /* ---------- connectome: arcs and travelling sparks */
  const nodes: number[][] = [];
  for (const side of [1, -1]) for (const k of ['frontal', 'parietal', 'temporal', 'occipital']) nodes.push(CENTERS[k].map((v, i) => (i === 0 ? v * side : v)));
  nodes.push(CENTERS.speech, [0, -0.45, -0.8], [0, -0.6, -0.25]);
  const arcs: any[] = [];
  const arcGeo = new THREE.BufferGeometry();
  const arcPts: number[] = [];
  const AR = rng(5);
  for (let i = 0; i < 26; i++) {
    const a = nodes[Math.floor(AR() * nodes.length)], b = nodes[Math.floor(AR() * nodes.length)];
    if (a === b) continue;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.25, (a[2] + b[2]) / 2];
    const ml = Math.hypot(mid[0], mid[1] - 0.1, mid[2]) || 1;
    const lift = 1.55 / ml;
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a).multiplyScalar(1.08), new THREE.Vector3(mid[0] * lift, mid[1] * lift, mid[2] * lift), new THREE.Vector3(...b).multiplyScalar(1.08));
    arcs.push(c);
    const ps = c.getPoints(40);
    for (let k = 0; k < ps.length - 1; k++) arcPts.push(ps[k].x, ps[k].y, ps[k].z, ps[k + 1].x, ps[k + 1].y, ps[k + 1].z);
  }
  arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(arcPts, 3));
  const arcLines = new THREE.LineSegments(arcGeo, new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false }));
  brain.add(arcLines);
  const SPARKS = 90;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(SPARKS * 3);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const dotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(180,240,255,0.9)'); g.addColorStop(1, 'rgba(120,200,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.11, map: dotTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xbff4ff }));
  brain.add(sparks);
  const sparkState = Array.from({ length: SPARKS }, (_, i) => ({ arc: i % arcs.length, t: AR(), v: 0.18 + AR() * 0.25, dir: AR() > 0.5 ? 1 : -1 }));
  let activity = 0.6;
  let vesselAttn = false;

  /* ---------- ambient dust */
  const dustGeo = new THREE.BufferGeometry();
  const dust = new Float32Array(400 * 3);
  for (let i = 0; i < 400; i++) { const r = 2.6 + AR() * 2.5, th = AR() * 6.28, ph = Math.acos(2 * AR() - 1); dust.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.7, r * Math.sin(ph) * Math.sin(th)], i * 3); }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.035, map: dotTex, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x8fb8ff }));
  scene.add(dustPts);

  /* ---------- hover label */
  const label = document.createElement('div');
  label.style.cssText = 'position:absolute;pointer-events:none;padding:6px 12px;border-radius:999px;background:rgba(10,16,38,.82);border:1px solid rgba(160,200,255,.35);color:#E8F1FF;font:600 13px Inter,system-ui,sans-serif;white-space:nowrap;transform:translate(-50%,-140%);display:none;backdrop-filter:blur(6px)';
  container.appendChild(label);

  /* ---------- colour state with tweening */
  const vals: Record<string, number[]> = {};
  REGION_KEYS.forEach((k) => (vals[k] = valueColor(null)));
  let tween: { from: Record<string, number[]>; to: Record<string, number[]>; t0: number; ms: number } | null = null;
  const shown: Record<string, number[]> = { ...vals };
  function applyColors(c: Record<string, number[]>) {
    REGION_KEYS.forEach((k) => (shown[k] = c[k]));
    SURFACE.forEach((k, i) => uCol[i].set(c[k][0], c[k][1], c[k][2]));
    vesselMat.color.setRGB(c.vessels[0], c.vessels[1], c.vessels[2]);
  }

  /* ---------- selection, rotation, zoom */
  let selected: RegionKey | null = null, hovered: RegionKey | null = null;
  let yaw = 0.55, pitch = 0.12, tYaw = yaw, tPitch = pitch, lastInteract = performance.now() - 5000;
  function glowFor() {
    SURFACE.forEach((k, i) => (uGlow[i] = k === selected ? 1 : k === hovered ? 0.45 : 0));
    vesselMat.opacity = selected === 'vessels' ? 1 : 0.85;
  }
  const regionCenter = (k: RegionKey): number[] =>
    k === 'cerebellum' ? [0, -0.45, -0.8] : k === 'brainstem' ? [0, -0.72, -0.25] : k === 'vessels' ? [0.9, 0.1, 0.1] : k === 'speech' ? CENTERS.speech : CENTERS[k];
  function flyTo(k: RegionKey) {
    const c = regionCenter(k);
    tYaw = -Math.atan2(c[0], c[2]);
    if (k === 'cerebellum' || k === 'brainstem') tYaw = Math.PI * 0.82;
    tPitch = Math.max(-0.5, Math.min(0.6, Math.atan2(c[1] - 0.1, 1.5) * 0.9));
    while (tYaw - yaw > Math.PI) tYaw -= Math.PI * 2;
    while (yaw - tYaw > Math.PI) tYaw += Math.PI * 2;
    lastInteract = performance.now();
  }
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(clientX: number, clientY: number): { key: RegionKey; point: any } | null {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const targets = [...hemis, cerebellum, brainstem, ...(vessels.visible ? vessels.children : [])];
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return null;
    const obj = hit.object;
    if (obj.material === vesselMat) return { key: 'vessels', point: hit.point };
    if (obj.userData.kind === 'cerebellum') return { key: 'cerebellum', point: hit.point };
    if (obj.userData.kind === 'brainstem') return { key: 'brainstem', point: hit.point };
    const g = obj.geometry, a0 = g.attributes.aW0, a1 = g.attributes.aW1;
    const sum = [0, 0, 0, 0, 0];
    for (const vi of [hit.face.a, hit.face.b, hit.face.c]) {
      sum[0] += a0.getX(vi); sum[1] += a0.getY(vi); sum[2] += a0.getZ(vi); sum[3] += a0.getW(vi); sum[4] += a1.getX(vi);
    }
    const keys: RegionKey[] = ['frontal', 'parietal', 'temporal', 'occipital', 'speech'];
    return { key: keys[sum.indexOf(Math.max(...sum))], point: hit.point };
  }

  const el = renderer.domElement;
  const pointers = new Map<number, { x: number; y: number }>();
  let downAt: { x: number; y: number; t: number } | null = null, pinch0 = 0, dist0 = camDist;
  el.addEventListener('pointerdown', (e: PointerEvent) => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = camDist; }
    el.style.cursor = 'grabbing';
    lastInteract = performance.now();
  });
  el.addEventListener('pointermove', (e: PointerEvent) => {
    const prev = pointers.get(e.pointerId);
    if (prev) {
      if (pointers.size === 1) {
        tYaw += (e.clientX - prev.x) * 0.008; tPitch = Math.max(-0.9, Math.min(0.9, tPitch + (e.clientY - prev.y) * 0.006));
        yaw = tYaw; pitch = tPitch;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); camDist = Math.max(3.4, Math.min(9, dist0 * pinch0 / Math.max(20, d))); }
      lastInteract = performance.now();
      return;
    }
    const h = pick(e.clientX, e.clientY);
    const k = h ? h.key : null;
    if (k !== hovered) { hovered = k; glowFor(); opts.onHover?.(k); }
    const r = el.getBoundingClientRect();
    if (k) { label.textContent = opts.labels[k]; label.style.left = `${e.clientX - r.left}px`; label.style.top = `${e.clientY - r.top}px`; label.style.display = 'block'; el.style.cursor = 'pointer'; }
    else { label.style.display = 'none'; el.style.cursor = 'grab'; }
  });
  const up = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    el.style.cursor = 'grab';
    if (downAt && pointers.size === 0 && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 6 && performance.now() - downAt.t < 500) {
      const h = pick(e.clientX, e.clientY);
      selected = h ? h.key : null;
      glowFor();
      opts.onSelect(selected);
    }
    downAt = null;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', (e: PointerEvent) => { pointers.delete(e.pointerId); downAt = null; });
  el.addEventListener('pointerleave', () => { if (!pointers.size) { hovered = null; glowFor(); label.style.display = 'none'; } });
  el.addEventListener('wheel', (e: WheelEvent) => { e.preventDefault(); camDist = Math.max(3.4, Math.min(9, camDist * (1 + e.deltaY * 0.0012))); lastInteract = performance.now(); }, { passive: false });

  const ro = new ResizeObserver(() => { renderer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix(); });
  ro.observe(container);

  /* ---------- loop */
  let raf = 0, last = performance.now();
  const t0 = performance.now();
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    uniforms.uTime.value = (now - t0) / 1000;
    if (now - lastInteract > 4500 && !pointers.size) tYaw += dt * 0.22;
    yaw += (tYaw - yaw) * Math.min(1, dt * 4); pitch += (tPitch - pitch) * Math.min(1, dt * 4);
    brain.rotation.set(pitch, yaw, 0);
    camera.position.z += (camDist - camera.position.z) * Math.min(1, dt * 6);
    if (tween) {
      const p = Math.min(1, (now - tween.t0) / tween.ms), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const c: Record<string, number[]> = {};
      REGION_KEYS.forEach((k) => (c[k] = tween!.from[k].map((v, i) => v + (tween!.to[k][i] - v) * e)));
      applyColors(c);
      if (p >= 1) { REGION_KEYS.forEach((k) => (vals[k] = tween!.to[k])); tween = null; }
    }
    for (let i = 0; i < SPARKS; i++) {
      const s = sparkState[i];
      s.t += s.dir * s.v * dt * (0.35 + activity * 1.3);
      if (s.t > 1 || s.t < 0) { s.arc = Math.floor(Math.random() * arcs.length); s.t = s.dir > 0 ? 0 : 1; }
      const p = arcs[s.arc].getPoint(s.t);
      sparkPos[i * 3] = p.x; sparkPos[i * 3 + 1] = p.y; sparkPos[i * 3 + 2] = p.z;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    dustPts.rotation.y += dt * 0.01;
    if (vesselAttn) { const b = Math.pow(0.5 + 0.5 * Math.sin(uniforms.uTime.value * 2.6), 3); vesselMat.color.setRGB(shown.vessels[0] * (1 - 0.5 * b) + 0.5 * b, shown.vessels[1] * (1 - 0.5 * b) + 0.31 * b, shown.vessels[2] * (1 - 0.5 * b) + 0.1 * b); }
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  /* ---------- export helpers */
  function merged(colors: boolean) {
    // Brain parts plus a round stand, in model units (1 unit = 40 mm when printed).
    const parts = [...exportParts];
    const base = new THREE.CylinderGeometry(0.62, 0.72, 0.16, 64, 1, false);
    base.translate(0, -1.17, -0.32);
    const bp = base.attributes.position;
    parts.push({ pos: bp.array as Float32Array, idx: Uint32Array.from(base.index.array), w0: new Float32Array(bp.count * 4), w1: new Float32Array(bp.count * 4).fill(-1) });
    let nv = 0, ni = 0;
    parts.forEach((p) => { nv += p.pos.length / 3; ni += p.idx.length; });
    const pos = new Float32Array(nv * 3), col = colors ? new Float32Array(nv * 4) : null, idx = new Uint32Array(ni);
    let ov = 0, oi = 0;
    const order: RegionKey[] = ['frontal', 'parietal', 'temporal', 'occipital', 'speech', 'cerebellum', 'brainstem'];
    for (const p of parts) {
      const n = p.pos.length / 3;
      pos.set(p.pos, ov * 3);
      for (let i = 0; i < p.idx.length; i++) idx[oi + i] = p.idx[i] + ov;
      if (col) {
        for (let v = 0; v < n; v++) {
          const w = [p.w0[v * 4], p.w0[v * 4 + 1], p.w0[v * 4 + 2], p.w0[v * 4 + 3], p.w1[v * 4], p.w1[v * 4 + 1], p.w1[v * 4 + 2]];
          const tot = w.reduce((a, b) => a + b, 0);
          let c = [0.16, 0.2, 0.32];
          if (p.w1[v * 4] === -1) c = [0.12, 0.14, 0.22];
          else if (tot > 0) {
            c = [0, 0, 0];
            order.forEach((k, j) => { const kc = vals[k]; c[0] += kc[0] * w[j] / tot; c[1] += kc[1] * w[j] / tot; c[2] += kc[2] * w[j] / tot; });
            const cav = p.w1[v * 4 + 3];
            c = c.map((x) => x * (0.55 + 0.45 * cav));
          }
          col.set([c[0], c[1], c[2], 1], (ov + v) * 4);
        }
      }
      ov += n; oi += p.idx.length;
    }
    return { pos, col, idx };
  }

  return {
    setValues(values, ms = 700) {
      const to: Record<string, number[]> = {};
      REGION_KEYS.forEach((k) => (to[k] = valueColor(values[k] ?? null)));
      const from: Record<string, number[]> = {};
      REGION_KEYS.forEach((k) => (from[k] = shown[k]));
      if (ms <= 0) { REGION_KEYS.forEach((k) => (vals[k] = to[k])); applyColors(to); tween = null; return; }
      tween = { from, to, t0: performance.now(), ms };
    },
    select(key, fly = true) {
      selected = key;
      glowFor();
      if (key === 'vessels') vessels.visible = true;
      if (key && fly) flyTo(key);
    },
    setAttention(keys) {
      SURFACE.forEach((k, i) => (uAttn[i] = keys.includes(k) ? 1 : 0));
      vesselAttn = keys.includes('vessels');
    },
    showVessels(on) { vessels.visible = on; },
    setActivity(level) { activity = Math.max(0, Math.min(1, level)); },
    snapshot(title, subtitle) {
      const saved = uAttn.slice();
      for (let i = 0; i < uAttn.length; i++) uAttn[i] = 0;
      renderer.render(scene, camera);
      saved.forEach((v, i) => (uAttn[i] = v));
      const src = renderer.domElement;
      const c = document.createElement('canvas');
      c.width = 1080; c.height = 1350;
      const x = c.getContext('2d')!;
      const g = x.createRadialGradient(540, 620, 60, 540, 620, 900);
      g.addColorStop(0, '#16224a'); g.addColorStop(1, '#05070f');
      x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
      const s = Math.min(1280 / src.width, 980 / src.height);
      x.drawImage(src, (1080 - src.width * s) / 2, 250 + (980 - src.height * s) / 2, src.width * s, src.height * s);
      x.fillStyle = '#E8F1FF'; x.font = '700 64px Inter, system-ui, sans-serif'; x.fillText(title, 72, 140);
      x.fillStyle = 'rgba(232,241,255,0.7)'; x.font = '500 30px Inter, system-ui, sans-serif'; x.fillText(subtitle, 72, 190);
      x.fillStyle = 'rgba(232,241,255,0.55)'; x.font = '500 22px Inter, system-ui, sans-serif';
      x.fillText('NeuroLife · An illustration of my own check-ins, not a scan.', 72, 1290);
      return c.toDataURL('image/png');
    },
    exportSTL() {
      const { pos, idx } = merged(false);
      const tris = idx.length / 3;
      const buf = new ArrayBuffer(84 + tris * 50);
      const dv = new DataView(buf);
      const head = 'NeuroLife brain map (1 unit = 40 mm, Z up)';
      for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
      dv.setUint32(80, tris, true);
      const S = 40;   // millimetres per unit
      const P = (i: number) => [pos[i * 3] * S, -pos[i * 3 + 2] * S, pos[i * 3 + 1] * S];   // three.js Y-up -> printer Z-up
      let o = 84;
      for (let t = 0; t < tris; t++) {
        const a = P(idx[t * 3]), b = P(idx[t * 3 + 1]), c = P(idx[t * 3 + 2]);
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        for (const q of [n.map((z) => z / l), a, b, c]) { dv.setFloat32(o, q[0], true); dv.setFloat32(o + 4, q[1], true); dv.setFloat32(o + 8, q[2], true); o += 12; }
        dv.setUint16(o, 0, true); o += 2;
      }
      return new Blob([buf], { type: 'model/stl' });
    },
    exportGLB() {
      const { pos, col, idx } = merged(true);
      const S = 0.04;   // metres per unit
      const p = new Float32Array(pos.length);
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length; i++) { p[i] = pos[i] * S; const a = i % 3; mn[a] = Math.min(mn[a], p[i]); mx[a] = Math.max(mx[a], p[i]); }
      const bin: ArrayBuffer[] = [p.buffer, col!.buffer, idx.buffer];
      const offs: number[] = []; let len = 0;
      bin.forEach((b) => { offs.push(len); len += b.byteLength; len = (len + 3) & ~3; });
      const nv = p.length / 3;
      const json = {
        asset: { version: '2.0', generator: 'NeuroLife brain map' },
        scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'NeuroLife brain map' }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }],
        materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.6 } }],
        buffers: [{ byteLength: len }],
        bufferViews: [
          { buffer: 0, byteOffset: offs[0], byteLength: p.byteLength, target: 34962 },
          { buffer: 0, byteOffset: offs[1], byteLength: col!.byteLength, target: 34962 },
          { buffer: 0, byteOffset: offs[2], byteLength: idx.byteLength, target: 34963 },
        ],
        accessors: [
          { bufferView: 0, componentType: 5126, count: nv, type: 'VEC3', min: mn, max: mx },
          { bufferView: 1, componentType: 5126, count: nv, type: 'VEC4' },
          { bufferView: 2, componentType: 5125, count: idx.length, type: 'SCALAR' },
        ],
      };
      let js = new TextEncoder().encode(JSON.stringify(json));
      const jsLen = (js.length + 3) & ~3;
      const jsPad = new Uint8Array(jsLen).fill(0x20); jsPad.set(js); js = jsPad;
      const total = 12 + 8 + jsLen + 8 + len;
      const out = new Uint8Array(total);
      const dv = new DataView(out.buffer);
      dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
      dv.setUint32(12, jsLen, true); dv.setUint32(16, 0x4e4f534a, true); out.set(js, 20);
      let o = 20 + jsLen;
      dv.setUint32(o, len, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8;
      bin.forEach((b, i) => out.set(new Uint8Array(b), o + offs[i]));
      return new Blob([out], { type: 'model/gltf-binary' });
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      container.innerHTML = '';
    },
  };
}
