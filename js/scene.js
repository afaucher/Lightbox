// Lightbox 3D view: walnut box, extruded pieces, beams built from the solver's tubes, bloom.
// Board millimetres map to world units: X = x - W/2, Z = y - H/2, Y up. Beams travel at BEAM_Y.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { W, H, FR, TAU, D2R, TS, RAD, FCOL, COLV, CHC, CHCC, outline, isGlass, mF, mPer, wv, srcState, srcWindow, glyphD, cname, chans } from './solver.js';

export const BEAM_Y = 15, WALL_H = 50, NEAR_H = 22;
const PH = 40;                       // piece height
const MAXS = 16;                     // sources the beam shader can address (x3 bands)
const X = x => x - W / 2, Z = y => y - H / 2;
const ELEV = 62 * D2R, FOV = 34, TOP_FOV = 24;

/* ---------- small helpers ---------- */
function rnd(seed) { let x = seed; return () => (x = x * 16807 % 2147483647) / 2147483647; }
const srgb = s => { const c = s.split(',').map(v => +v / 255); return new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); };
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const FONT = 'Archivo, system-ui, sans-serif';
// planar UVs chosen by each face's dominant normal, in units of S mm per texture repeat
function boxUV(g, S, ox = 0, oz = 0) {
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) + ox, y = p.getY(i), z = p.getZ(i) + oz;
    let u, v; if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y * 3 + 0.37 * x; } else { u = x; v = y * 3 + 0.37 * z; }
    uv[i * 2] = u / S; uv[i * 2 + 1] = v / S;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
function stadium(len, rad) { const s = new THREE.Shape(), a = Math.max(0, len / 2 - rad); s.moveTo(-a, -rad); s.lineTo(a, -rad); s.absarc(a, 0, rad, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-a, rad); s.absarc(-a, 0, rad, Math.PI / 2, Math.PI * 1.5, false); return s; }
// a shape in the (z, y) plane extruded toward +x, from x0 to x0+d (piece frame: x = 2D x, z = 2D y)
function faceExtrude(shape, d, x0) { const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 12 }); g.rotateY(-Math.PI / 2); g.translate(x0 + d, 0, 0); return g; }
function extrudeOutline(pts, h, y0 = 0) { const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 1 }); g.rotateX(Math.PI / 2); g.translate(0, h + y0, 0); return g; }

/* ---------- procedural walnut ---------- */
function woodCanvas(w, h, o) {
  const c = canvas(w, h), g = c.getContext('2d'), r = rnd(o.seed || 7), s = o.s || 1;
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, o.c0); gr.addColorStop(1, o.c1); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < o.n; i++) {
    const y = r() * h, a = o.a0 + r() * o.a1, amp = (2 + r() * 6) * s, f = (.004 + r() * .01) / s, ph = r() * 9;
    g.strokeStyle = `rgba(${r() < .6 ? o.dark : o.light},${a})`; g.lineWidth = (.5 + r() * 2.2) * s; g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w + 20 * s; x += 20 * s) g.lineTo(x, y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1) * amp * .3); g.stroke();
  }
  // a few darker figure streaks
  for (let i = 0; i < o.n / 12; i++) { const y = r() * h, x0 = r() * w, l = (80 + r() * 300) * s; const lg = g.createLinearGradient(x0, 0, x0 + l, 0); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(.5, `rgba(${o.dark},.18)`); lg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = lg; g.fillRect(x0, y, l, (2 + r() * 5) * s); }
  return { c, g };
}
function makeFloorTex() {
  const K = 1.5, w = Math.round(W * K), h = Math.round(H * K);
  const { c, g } = woodCanvas(w, h, { c0: '#3a2617', c1: '#2c1c11', n: 420, a0: .05, a1: .1, dark: '16,9,4', light: '104,70,42', s: K, seed: 11 });
  // planks along x with faint seams
  const np = 5; for (let k = 1; k < np; k++) { const y = Math.round(k * h / np); g.fillStyle = 'rgba(10,6,3,.55)'; g.fillRect(0, y - 1, w, 2); g.fillStyle = 'rgba(150,105,65,.08)'; g.fillRect(0, y + 1, w, 1); }
  // soft darkening toward the walls (cheap ambient occlusion)
  const sh = (x0, y0, x1, y1) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, 'rgba(0,0,0,.5)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; };
  const e = 30 * K; sh(0, 0, 0, e); g.fillRect(0, 0, w, e); sh(0, 0, e, 0); g.fillRect(0, 0, e, h); sh(w, 0, w - e, 0); g.fillRect(w - e, 0, e, h); sh(0, h, 0, h - e * .6); g.fillRect(0, h - e * .6, w, e * .6);
  const t = ctex(c); return t;
}
function woodTex(seed, c0, c1, light) { const { c } = woodCanvas(1024, 256, { c0, c1, n: 110, a0: .06, a1: .12, dark: '22,12,5', light, s: 1, seed }); const t = ctex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

/* ---------- beam shaders ---------- */
const BEAM_HEAD = `
attribute vec3 row; attribute float iw; attribute float sc; attribute float side;
uniform vec4 uS[${MAXS * 3}]; uniform vec3 uCol[3]; uniform float uGain;
varying vec3 vC; varying float vSide;
vec3 bandCol(int ch){ return ch==0 ? uCol[0] : (ch==1 ? uCol[1] : uCol[2]); }
float powerAt(out int ch){ int i = int(sc + .5); ch = i - 3 * (i / 3); return max(dot(row, uS[i].xyz), 0.); }
`;
const coreVS = BEAM_HEAD + `
void main(){ int ch; float I = powerAt(ch) * iw; float al = 1. - exp(-7.5 * pow(I + 1e-9, .85)); vC = bandCol(ch) * al * uGain; vSide = side;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const coreFS = `varying vec3 vC; varying float vSide; void main(){ gl_FragColor = vec4(vC, 1.); }`;
// halo: triangle profile across the blurred width. uH is the blur margin (mm); the part over the core is dimmed by uHole,
// so the averaged glow doesn't wash out the live colour of the core underneath.
const haloVS = BEAM_HEAD + `uniform float uK; uniform float uH; varying float vCf;
void main(){ int ch; float I = powerAt(ch) * iw; vC = bandCol(ch) * (1. - exp(-uK * I)) * uGain; vSide = side; vCf = clamp(1. - uH * iw, 0., .95);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const haloFS = `uniform float uHole; varying vec3 vC; varying float vSide; varying float vCf;
void main(){ float a = abs(vSide), f = (1. - a) * mix(uHole, 1., smoothstep(vCf * .5, vCf + .1, a)); gl_FragColor = vec4(vC * f, 1.); }`;
const spotVS = `attribute vec3 row; attribute float sc; attribute float sz;
uniform vec4 uS[${MAXS * 3}]; uniform vec3 uCol[3]; uniform float uGain; uniform float uScale;
varying vec3 vC;
void main(){ int i = int(sc + .5); int ch = i - 3 * (i / 3); float P = max(dot(row, uS[i].xyz), 0.);
  vec3 c = ch==0 ? uCol[0] : (ch==1 ? uCol[1] : uCol[2]); vC = c * (1. - exp(-5. * P)) * uGain;
  vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp(sz * uScale / -mv.z, 1., 256.); gl_Position = projectionMatrix * mv; }`;
const spotFS = `varying vec3 vC; void main(){ vec2 d = gl_PointCoord - .5; float r2 = dot(d, d) * 4.; if (r2 > 1.) discard; float f = exp(-r2 * 4.5) - .011; gl_FragColor = vec4(vC * max(f, 0.), 1.); }`;
// plain coloured glow sprites (bulbs, apertures)
const glowVS = `attribute vec3 color; attribute float sz; uniform float uScale; varying vec3 vC;
void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp(sz * uScale / -mv.z, 1., 256.); gl_Position = projectionMatrix * mv; }`;

class Layer {
  constructor(kind) { this.kind = kind; this.cap = 0; this.n = 0; this.ni = 0; this.geo = new THREE.BufferGeometry(); this.grow(4096, 6144); }
  grow(nv, ni) {
    const nc = Math.max(nv, this.cap * 2), nic = Math.max(ni, (this.icap || 0) * 2), old = this.a;
    this.a = { pos: new Float32Array(nc * 3), row: new Float32Array(nc * 3), iw: new Float32Array(nc), sc: new Float32Array(nc), side: new Float32Array(nc), idx: new Uint32Array(nic) };
    this.cap = nc; this.icap = nic;
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.a.pos, 3)); g.setAttribute('row', new THREE.BufferAttribute(this.a.row, 3));
    g.setAttribute('iw', new THREE.BufferAttribute(this.a.iw, 1)); g.setAttribute('sc', new THREE.BufferAttribute(this.a.sc, 1)); g.setAttribute('side', new THREE.BufferAttribute(this.a.side, 1));
    g.setIndex(new THREE.BufferAttribute(this.a.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);
    this.dirtyGeo = true; void old;
  }
  begin() { this.n = 0; this.ni = 0; }
  ensure(nv, ni) { if (this.n + nv > this.cap || this.ni + ni > this.icap) { const a = this.a, n = this.n, k = this.ni; this.grow(this.n + nv + 1024, this.ni + ni + 2048); this.a.pos.set(a.pos.subarray(0, n * 3)); this.a.row.set(a.row.subarray(0, n * 3)); this.a.iw.set(a.iw.subarray(0, n)); this.a.sc.set(a.sc.subarray(0, n)); this.a.side.set(a.side.subarray(0, n)); this.a.idx.set(a.idx.subarray(0, k)); } }
  v(x, y, z, r0, r1, r2, iw, sc, side) { const a = this.a, i = this.n++; a.pos[i * 3] = x; a.pos[i * 3 + 1] = y; a.pos[i * 3 + 2] = z; a.row[i * 3] = r0; a.row[i * 3 + 1] = r1; a.row[i * 3 + 2] = r2; a.iw[i] = iw; a.sc[i] = sc; a.side[i] = side; return i; }
  q(a, b, c, d) { const I = this.a.idx; I[this.ni++] = a; I[this.ni++] = b; I[this.ni++] = c; I[this.ni++] = b; I[this.ni++] = d; I[this.ni++] = c; }
  end() { const g = this.geo; for (const k of ['position', 'row', 'iw', 'sc', 'side']) { const at = g.attributes[k]; at.needsUpdate = true; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); } g.index.needsUpdate = true; g.index.clearUpdateRanges(); g.index.addUpdateRange(0, this.ni); g.setDrawRange(0, this.ni); }
}

/* ---------- the scene ---------- */
export class Scene3D {
  constructor(host) {
    this.host = host; this.needsRender = true; this.frames = 0; this.levelVersion = -1; this.outVersion = -1; this.levelId = null;
    this.top = false; this.camT = 0; this.camAnim = null; this.meshes = new Map(); this.dials = new Map(); this.plates = new Map(); this.badges = new Map();
    this.fontsReady = false; this.ms = []; this.renderMs = 0;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown';
    this.slow = /SwiftShader|llvmpipe|Software/i.test(this.gpu);
    this.dpr = Math.min(this.slow ? 1 : 2, window.devicePixelRatio || 1);
    r.setPixelRatio(this.dpr); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    r.domElement.className = 'gl'; r.domElement.setAttribute('aria-label', 'Light box puzzle board'); host.prepend(r.domElement);
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x120c08);
    this.bloomScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 20, 12000); this.camera.up.set(0, 0, -1);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(r), 0.04).texture; pm.dispose();
    this.raycaster = new THREE.Raycaster();
    this.materials(); this.lights(); this.buildBox(); this.beamsInit(); this.selInit(); this.post();
    this.resize();
    document.fonts?.ready?.then(() => { this.fontsReady = true; this.plateKeys = {}; for (const b of this.plates.values()) b.key = ''; for (const b of this.badges.values()) b.key = ''; this.needsRender = true; });
  }
  /* ----- materials ----- */
  materials() {
    const env = .9;
    this.M = {
      brass: new THREE.MeshStandardMaterial({ color: 0xd2a45a, metalness: 1, roughness: .32, envMapIntensity: env }),
      brassDark: new THREE.MeshStandardMaterial({ color: 0x8c6532, metalness: 1, roughness: .42, envMapIntensity: env }),
      mirror: new THREE.MeshStandardMaterial({ color: 0xf2f6f8, metalness: 1, roughness: .035, envMapIntensity: 1.2 }),
      black: new THREE.MeshStandardMaterial({ color: 0x080605, metalness: .3, roughness: .25, envMapIntensity: .6 }),
      groove: new THREE.MeshStandardMaterial({ color: 0x0c0806, roughness: .9 }),
      split: new THREE.MeshPhysicalMaterial({ color: 0xd8e6ee, metalness: .55, roughness: .05, transmission: .55, thickness: 3, ior: 1.5, envMapIntensity: 1.1, depthWrite: false }),
      polar: new THREE.MeshPhysicalMaterial({ color: 0x4a4d55, metalness: 0, roughness: .12, transmission: .75, thickness: 3, ior: 1.5, envMapIntensity: .9, depthWrite: false }),
      wave: new THREE.MeshPhysicalMaterial({ color: 0xa894e6, metalness: 0, roughness: .1, transmission: .85, thickness: 3, ior: 1.5, envMapIntensity: .9, depthWrite: false }),
      crown: new THREE.MeshPhysicalMaterial({ color: 0xf0f8ff, metalness: 0, roughness: .03, transmission: 1, thickness: 30, ior: 1.5, envMapIntensity: 1.1, specularIntensity: 1, attenuationColor: new THREE.Color(0xd8f0ff), attenuationDistance: 400, depthWrite: false }),
      flint: new THREE.MeshPhysicalMaterial({ color: 0xfff1c8, metalness: 0, roughness: .03, transmission: 1, thickness: 30, ior: 1.62, envMapIntensity: 1.1, specularIntensity: 1, attenuationColor: new THREE.Color(0xffe2a0), attenuationDistance: 260, depthWrite: false }),
      cover: new THREE.MeshPhysicalMaterial({ color: 0xcfe2ee, metalness: 0, roughness: .06, transparent: true, opacity: .14, envMapIntensity: 1.3, depthWrite: false }),
      bulbOff: new THREE.MeshStandardMaterial({ color: 0x6a5a48, metalness: 0, roughness: .15, transparent: true, opacity: .55, emissive: 0x000000 }),
      bulbOn: new THREE.MeshStandardMaterial({ color: 0xfff2c0, metalness: 0, roughness: .15, emissive: 0xffd27a, emissiveIntensity: 2.4 }),
      selRing: null
    };
    this.edgeCrown = new THREE.LineBasicMaterial({ color: 0xd8f2ff, transparent: true, opacity: .55, depthWrite: false });
    this.edgeFlint = new THREE.LineBasicMaterial({ color: 0xffeab0, transparent: true, opacity: .6, depthWrite: false });
    this.filterM = {}; for (const k in FCOL) this.filterM[k] = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(FCOL[k]), metalness: 0, roughness: .08, transmission: .7, thickness: 3, ior: 1.5, envMapIntensity: .8, emissive: new THREE.Color(FCOL[k]), emissiveIntensity: .08, depthWrite: false });
    const wt = woodTex(3, '#6b4527', '#56361d', '170,120,72'), rt = woodTex(5, '#3b2414', '#2e1b0f', '120,82,50'), bt = woodTex(9, '#4e301a', '#3a2312', '150,104,62');
    this.M.wall = new THREE.MeshStandardMaterial({ map: wt, roughness: .62, metalness: 0, envMapIntensity: .35 });
    this.M.rim = new THREE.MeshStandardMaterial({ map: rt, roughness: .5, metalness: 0, envMapIntensity: .45 });
    this.M.block = new THREE.MeshStandardMaterial({ map: bt, roughness: .55, metalness: 0, envMapIntensity: .4 });
    this.M.table = new THREE.MeshStandardMaterial({ map: wt, roughness: .6, envMapIntensity: .35 });
  }
  lights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xffe2c0, 0x1a1009, .5));
    const k = this.key = new THREE.DirectionalLight(0xffd7a8, 2.1); k.position.set(-420, 900, -380); k.target.position.set(0, 0, 40);
    k.castShadow = true; k.shadow.mapSize.set(this.slow ? 1024 : 2048, this.slow ? 1024 : 2048); k.shadow.bias = -0.0004; k.shadow.normalBias = .6; k.shadow.radius = 4;
    const c = k.shadow.camera; c.left = -640; c.right = 640; c.top = 460; c.bottom = -460; c.near = 200; c.far = 2400;
    s.add(k, k.target);
    const f = new THREE.DirectionalLight(0xbfd2ff, .25); f.position.set(500, 500, 900); s.add(f);
  }
  /* ----- the box ----- */
  buildBox() {
    const g = this.boxGroup = new THREE.Group(), M = this.M;
    const ft = makeFloorTex();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: ft, roughness: .58, metalness: 0, envMapIntensity: .3 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor); this.floor = floor;
    const mats = [M.wall, M.wall, M.rim, M.wall, M.wall, M.wall];
    const wall = (x0, x1, z0, z1, h) => { const geo = boxUV(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), 400, x0, z0); const m = new THREE.Mesh(geo, M.wall); m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    const L = -W / 2, R = W / 2, T = -H / 2, B = H / 2;
    // far wall, near (cut-down) wall
    wall(L - FR, R + FR, T - FR, T, WALL_H); wall(L - FR, R + FR, B, B + FR, NEAR_H);
    // side walls slope down toward the near wall so the floor stays in view
    const side = (x0) => {
      const s = new THREE.Shape(); s.moveTo(T, 0); s.lineTo(B + FR, 0); s.lineTo(B + FR, NEAR_H); s.lineTo(B - 150, WALL_H); s.lineTo(T, WALL_H); s.lineTo(T, 0);
      let geo = new THREE.ExtrudeGeometry(s, { depth: FR, bevelEnabled: false }); geo.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); geo.translate(x0 + FR, 0, 0);
      geo = boxUV(geo, 400); const m = new THREE.Mesh(geo, M.wall); m.castShadow = m.receiveShadow = true; g.add(m);
    };
    side(L - FR); side(R);
    // dark rim caps on top of the walls, brass corner plates
    const cap = (x0, x1, z0, z1, y) => { const m = new THREE.Mesh(boxUV(new THREE.BoxGeometry(x1 - x0, 2, z1 - z0), 400, x0, z0), M.rim); m.position.set((x0 + x1) / 2, y + 1, (z0 + z1) / 2); m.receiveShadow = true; g.add(m); };
    cap(L - FR, R + FR, T - FR, T, WALL_H); cap(L - FR, R + FR, B, B + FR, NEAR_H);
    cap(L - FR, L, T, B - 150, WALL_H); cap(R, R + FR, T, B - 150, WALL_H);
    for (const [x, z, y] of [[L - FR / 2, T - FR / 2, WALL_H], [R + FR / 2, T - FR / 2, WALL_H], [L - FR / 2, B + FR / 2, NEAR_H], [R + FR / 2, B + FR / 2, NEAR_H]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(FR + 2, 1.5, FR + 2), M.brass); m.position.set(x, y + 2.6, z); g.add(m); }
    // table under the box
    const tbl = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: .85, metalness: 0, envMapIntensity: .2 }));
    tbl.rotation.x = -Math.PI / 2; tbl.position.y = -.6; tbl.receiveShadow = true; g.add(tbl);
    this.scene.add(g);
  }
  /* ----- post-processing: bloom from a separate, time-averaged glow scene ----- */
  post() {
    const r = this.renderer, samples = this.slow ? 0 : 4;
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }));
    this.bloomComposer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    this.bloomComposer.renderToScreen = false;
    this.bloomComposer.addPass(new RenderPass(this.bloomScene, this.camera, null, new THREE.Color(0), 1));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), .95, .55, 0); this.bloomComposer.addPass(this.bloomPass);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.mix = new ShaderPass(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tBloom: { value: this.bloomPass.renderTargetsHorizontal[0].texture }, uK: { value: 1 } },   // the blurred glow only, not the sharp glow scene under it
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D tDiffuse; uniform sampler2D tBloom; uniform float uK; varying vec2 vUv; void main(){ vec4 b = texture2D(tDiffuse, vUv); gl_FragColor = vec4(b.rgb + texture2D(tBloom, vUv).rgb * uK, b.a); }'
    }), 'tDiffuse');
    this.composer.addPass(this.mix); this.composer.addPass(new OutputPass());
  }
  resize() {
    const r = this.host.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.renderer.setSize(w, h, false); this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h);
    this.bloomComposer.setPixelRatio(this.dpr * .5); this.bloomComposer.setSize(w, h);
    this.fit(); this.needsRender = true;
  }
  /* ----- camera: fit the whole box, tilted or straight down ----- */
  fit() {
    const cam = this.camera, k = this.camAnim ? this.camAnim.k : (this.top ? 1 : 0), e = ELEV + (Math.PI / 2 - .0005 - ELEV) * k;
    cam.fov = FOV + (TOP_FOV - FOV) * k; cam.aspect = this.w / this.h; cam.updateProjectionMatrix();
    const dir = new THREE.Vector3(0, Math.sin(e), Math.cos(e)), L = -W / 2 - FR - 4, R = W / 2 + FR + 4, T = -H / 2 - FR - 4, B = H / 2 + FR + 4;
    const pts = [[L, 0, T], [R, 0, T], [L, 0, B], [R, 0, B], [L, WALL_H + 8, T], [R, WALL_H + 8, T], [L, NEAR_H + 4, B], [R, NEAR_H + 4, B]].map(p => new THREE.Vector3(...p));
    const tgt = new THREE.Vector3(0, 0, 0), v = new THREE.Vector3(), mx = .985, my = .975;
    const place = d => { cam.position.copy(tgt).addScaledVector(dir, d); cam.lookAt(tgt); cam.updateMatrixWorld(); };
    const ext = () => { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } return { x0, x1, y0, y1 }; };
    let d = 2000;
    for (let it = 0; it < 3; it++) {
      let lo = 300, hi = 30000; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; place(m); const b = ext(); if (Math.max(-b.x0, b.x1) / mx > 1 || Math.max(-b.y0, b.y1) / my > 1 || (b.x1 - b.x0) / 2 / mx > 1 || (b.y1 - b.y0) / 2 / my > 1) lo = m; else hi = m; } d = hi; place(d);
      const b = ext(), cy = (b.y0 + b.y1) / 2, cx = (b.x0 + b.x1) / 2, hh = d * Math.tan(cam.fov * D2R / 2), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), rt = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      // shift the target so the box sits centred (project the screen offset onto the floor plane)
      void up; void rt; tgt.x += cx * hh * cam.aspect; tgt.z -= cy * hh / Math.max(.3, Math.sin(e));
    }
    place(d); this.camDist = d;
  }
  setTop(on) { if (on === this.top) return; this.top = on; const from = this.camAnim ? this.camAnim.k : (on ? 0 : 1); this.camAnim = { from, to: on ? 1 : 0, t0: performance.now(), k: from }; this.needsRender = true; }
  stepCamera() {
    if (!this.camAnim) return false; const a = this.camAnim, u = Math.min(1, (performance.now() - a.t0) / 450), s = u * u * (3 - 2 * u);
    a.k = a.from + (a.to - a.from) * s; this.fit(); if (u >= 1) { this.camAnim = null; this.fit(); } return true;
  }
  /* ----- picking ----- */
  ndc(cx, cy) { const r = this.renderer.domElement.getBoundingClientRect(); return { x: (cx - r.left) / r.width * 2 - 1, y: -((cy - r.top) / r.height * 2 - 1), over: cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom }; }
  toBoard(cx, cy, h = BEAM_Y) {
    const n = this.ndc(cx, cy); this.raycaster.setFromCamera(new THREE.Vector2(n.x, n.y), this.camera);
    const ro = this.raycaster.ray.origin, rd = this.raycaster.ray.direction; const t = rd.y < -1e-6 ? (h - ro.y) / rd.y : 1e5;
    const x = ro.x + rd.x * t + W / 2, y = ro.z + rd.z * t + H / 2;
    return { x, y, over: n.over, inside: n.over && x > -FR && x < W + FR && y > -FR && y < H + FR };
  }
  toScreen(x, y, h = BEAM_Y) { const v = new THREE.Vector3(X(x), h, Z(y)).project(this.camera), r = this.renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }
  pxPerMm() { const a = this.toScreen(W / 2 - 50, H / 2), b = this.toScreen(W / 2 + 50, H / 2); return Math.hypot(b.x - a.x, b.y - a.y) / 100; }
  pickMesh(cx, cy) {
    const n = this.ndc(cx, cy); this.raycaster.setFromCamera(new THREE.Vector2(n.x, n.y), this.camera);
    const objs = []; for (const m of this.meshes.values()) if (m.pickable && m.group.visible) objs.push(m.group);
    const hit = this.raycaster.intersectObjects(objs, true)[0]; if (!hit) return null; let o = hit.object; while (o && o.userData.pid == null) o = o.parent; return o ? o.userData.pid : null;
  }

  /* ----- pieces ----- */
  visKey(p) {
    const q = p.props;
    switch (p.type) {
      case 'lens': case 'concave': case 'prism': case 'rprism': case 'slab': return p.type + q.R + '|' + (q.B > .01);
      case 'block': return 'block' + q.h; case 'wall': return 'wall' + q.w + 'x' + q.h; case 'filter': return 'filter' + q.c; case 'table': return 'table' + q.r;
      case 'det': return 'det' + q.aw + '|' + this.wallOf(p); case 'src': return 'src' + q.w + q.c + (q.mod ? q.mod.kind : '') + '|' + this.wallOf(p);
      default: return p.type;
    }
  }
  // which wall a source or detector backs onto: 0 none, 1 far (top), 2 near (bottom), 3 left, 4 right
  wallOf(p) {
    const back = p.type === 'det' ? 34 : 28, bx = p.x - Math.cos(p.rot) * back, by = p.y - Math.sin(p.rot) * back;
    if (p.type === 'src' && (p.x < 1 || p.x > W - 1 || p.y < 1 || p.y > H - 1)) return p.y < 1 ? 1 : p.y > H - 1 ? 2 : p.x < 1 ? 3 : 4;
    if (by < 1) return 1; if (by > H - 1) return 2; if (bx < 1) return 3; if (bx > W - 1) return 4; return 0;
  }
  box(g, sx, sy, sz, x, y, z, mat, cast = true) { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; }
  buildPiece(p) {
    const g = new THREE.Group(), q = p.props, M = this.M, info = { group: g, pid: p.id, key: this.visKey(p) };
    g.userData.pid = p.id;
    switch (p.type) {
      case 'mirror': {
        this.box(g, 4, 34, 60, 0, 21, 0, M.mirror); this.box(g, 6.5, 3, 63, 0, 39.5, 0, M.brass);
        for (const s of [-1, 1]) this.box(g, 6.5, 37, 2.2, 0, 19.5, s * 31.1, M.brass);
        this.box(g, 18, 3.2, 28, 0, 1.6, 0, M.brassDark); this.box(g, 9, 3, 9, 0, 4.5, 0, M.brassDark);
        break;
      }
      case 'split': {
        const m = this.box(g, 3, 34, 52, 0, 21, 0, M.split, false); m.renderOrder = 1;
        this.box(g, 6, 3, 55, 0, 39.5, 0, M.brass); for (const s of [-1, 1]) this.box(g, 6, 37, 2.2, 0, 19.5, s * 27.1, M.brass);
        this.box(g, 16, 3.2, 26, 0, 1.6, 0, M.brassDark);
        break;
      }
      case 'filter': case 'polar': case 'wave': {
        const mat = p.type === 'filter' ? this.filterM[q.c] : M[p.type];
        const m = this.box(g, 3, 30, 48, 0, 21, 0, mat, false); m.renderOrder = 1;
        this.box(g, 8, 5, 54, 0, 2.5, 0, M.brassDark); for (const s of [-1, 1]) this.box(g, 6, 34, 2.4, 0, 19, s * 25.2, M.brass);
        this.box(g, 6, 2.4, 54, 0, 37.2, 0, M.brass);
        if (p.type !== 'filter') { this.box(g, 2, 6, 2, 0, 41, 0, M.brassDark); info.dial = true; }
        break;
      }
      case 'block': { const m = new THREE.Mesh(boxUV(new THREE.BoxGeometry(16, 30, q.h), 200), M.block); m.position.y = 15; m.castShadow = m.receiveShadow = true; g.add(m); break; }
      case 'wall': { const m = new THREE.Mesh(boxUV(new THREE.BoxGeometry(q.w, WALL_H, q.h), 400), [M.wall, M.wall, M.rim, M.wall, M.wall, M.wall]); m.position.y = WALL_H / 2; m.castShadow = m.receiveShadow = true; g.add(m); break; }
      case 'lens': case 'concave': case 'prism': case 'rprism': case 'slab': {
        const flint = q.B > .01, geo = extrudeOutline(outline(p), PH - 2, 1.5), m = new THREE.Mesh(geo, flint ? M.flint : M.crown); m.renderOrder = 1; g.add(m);
        const ed = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), flint ? this.edgeFlint : this.edgeCrown); ed.renderOrder = 2; g.add(ed);
        if (p.type === 'lens' || p.type === 'concave') { for (const s of [-1, 1]) { this.box(g, 14, 9, 5, 0, 4.5, s * 42.4, M.brass); this.box(g, 10, 1.5, 3, 0, PH - .2, s * 41.4, M.brassDark); } }
        else { const sh = new THREE.Mesh(extrudeOutline(outline(p), 1.4, 0), M.brassDark); sh.receiveShadow = true; g.add(sh); }
        break;
      }
      case 'table': {
        const r = q.r, disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3, 72), [M.block, M.block, M.block]); disc.position.y = 1.5; disc.receiveShadow = true; g.add(disc);
        const ring = new THREE.Mesh(new THREE.RingGeometry(r - 10, r - .5, 96, 1), new THREE.MeshStandardMaterial({ map: this.degreeTex(), metalness: .9, roughness: .35, transparent: true })); ring.rotation.x = -Math.PI / 2; ring.position.y = 3.05; g.add(ring);
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 2, 24), M.brass); pin.position.y = 4; g.add(pin);
        const groove = new THREE.Mesh(new THREE.RingGeometry(r, r + 6, 96), M.groove); groove.rotation.x = -Math.PI / 2; groove.position.y = .15; info.groove = groove; this.scene.add(groove);
        break;
      }
      case 'det': {
        const wall = this.wallOf(p), hD = wall === 2 ? 34 : wall ? WALL_H : 40, hw = q.aw / 2 + 6; info.hD = hD; info.wall = wall;
        this.box(g, 30, hD, 2 * hw, -15, hD / 2, 0, M.brassDark);
        const bez = new THREE.Mesh(faceExtrude(stadium(q.aw + 10, 11), 1.8, 0), M.brass); bez.position.y = BEAM_Y; g.add(bez);
        const apM = new THREE.MeshStandardMaterial({ color: 0x05070a, metalness: .2, roughness: .08, emissive: 0x000000, envMapIntensity: 1.4 });
        const ap = new THREE.Mesh(faceExtrude(stadium(q.aw, 7), 1.6, 1.2), apM); ap.position.y = BEAM_Y; g.add(ap); info.apM = apM;
        break;
      }
      case 'src': {
        const hw = q.w / 2 + 6; this.box(g, 28, 30, 2 * hw, -12, 15, 0, M.brassDark);
        const bez = new THREE.Mesh(faceExtrude(stadium(q.w + 14, 10), 1.8, .3), M.brass); bez.position.y = BEAM_Y; g.add(bez);
        const hole = new THREE.Mesh(faceExtrude(stadium(q.w + 6, 6.5), 1.4, 1.2), M.black); hole.position.y = BEAM_Y; g.add(hole);
        const emM = new THREE.MeshBasicMaterial({ color: 0xffffff }); const em = new THREE.Mesh(faceExtrude(stadium(Math.max(4, q.w), 2.5), .6, 2.5), emM); em.position.y = BEAM_Y; g.add(em); info.emM = emM;
        break;
      }
    }
    info.pickable = !(p.type === 'table' || p.type === 'wall');
    this.scene.add(g); return info;
  }
  degreeTex() {
    if (this._deg) return this._deg; const N = 512, c = canvas(N, N), g = c.getContext('2d'), m = N / 2;
    g.translate(m, m); const R = m - 2;
    g.fillStyle = '#c99a50'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.arc(0, 0, R * .87, 0, TAU, true); g.fill();
    for (let i = 0; i < 72; i++) { const a = i * TAU / 72, big = i % 6 === 0; g.strokeStyle = big ? '#2a1a0c' : 'rgba(42,26,12,.7)'; g.lineWidth = big ? 4 : 2; g.beginPath(); g.moveTo(Math.cos(a) * R * (big ? .875 : .92), Math.sin(a) * R * (big ? .875 : .92)); g.lineTo(Math.cos(a) * R * .995, Math.sin(a) * R * .995); g.stroke(); }
    return this._deg = ctex(c);
  }
  dialTex(kind) {
    const key = '_dial' + kind; if (this[key]) return this[key]; const N = 256, c = canvas(N, N), g = c.getContext('2d'), m = N / 2;
    const gr = g.createRadialGradient(m * .8, m * .7, 10, m, m, m); gr.addColorStop(0, kind === 'wave' ? '#2d2640' : '#24201c'); gr.addColorStop(1, '#0e0b09'); g.fillStyle = gr; g.beginPath(); g.arc(m, m, m - 2, 0, TAU); g.fill();
    g.strokeStyle = '#d6aa62'; g.lineWidth = 10; g.beginPath(); g.arc(m, m, m - 7, 0, TAU); g.stroke();
    for (let i = 0; i < 24; i++) { const a = i * TAU / 24, big = i % 6 === 0; g.strokeStyle = big ? '#f0dcb4' : 'rgba(240,220,180,.55)'; g.lineWidth = big ? 5 : 3; g.beginPath(); g.moveTo(m + Math.sin(a) * (m - 16), m - Math.cos(a) * (m - 16)); g.lineTo(m + Math.sin(a) * (m - (big ? 40 : 30)), m - Math.cos(a) * (m - (big ? 40 : 30))); g.stroke(); }
    if (kind === 'wave') { g.fillStyle = '#cbbcff'; g.font = `700 46px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('λ/2', m, m + 52); }
    return this[key] = ctex(c);
  }
  makeDial(p) {
    const g = new THREE.Group(), R = 13;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2.4, 40), this.M.brass); rim.position.y = 1.2; g.add(rim);
    const face = new THREE.Mesh(new THREE.CircleGeometry(R - .6, 40), new THREE.MeshStandardMaterial({ map: this.dialTex(p.type), roughness: .5, metalness: 0, emissiveMap: this.dialTex(p.type), emissive: 0xffffff, emissiveIntensity: .35 })); face.rotation.x = -Math.PI / 2; face.position.y = 2.45; g.add(face);
    const nd = new THREE.Group(); const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 2 * R - 7), new THREE.MeshStandardMaterial({ color: p.type === 'wave' ? 0xd6caff : 0xfff4dc, emissive: p.type === 'wave' ? 0x8a78d0 : 0xd8c8a8, emissiveIntensity: .7, roughness: .4 })); nd.add(bar);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1.6, 16), this.M.brass); nd.add(hub); nd.position.y = 3; g.add(nd); g.userData.needle = nd;
    this.scene.add(g); return g;
  }
  syncPieces(sim, ui) {
    const seen = new Set();
    for (const p of sim.pieces) {
      seen.add(p.id); let m = this.meshes.get(p.id); const key = this.visKey(p);
      if (m && m.key !== key) { this.dropPiece(p.id); m = null; }
      if (!m) { m = this.buildPiece(p); this.meshes.set(p.id, m); this.shadowDirty = true; }
      const lift = (ui && ui.drag && ui.drag.p === p && ui.drag.mode === 'move') || p._lift ? 9 : 0, onT = p.on ? 3 : 0;
      m.group.position.set(X(p.x), lift + onT, Z(p.y)); m.group.rotation.y = -p.rot; m.group.visible = !p._hide;   // a piece carried from the tray shows once it is over the box
      if (m.groove) m.groove.position.set(X(p.x), .15, Z(p.y));
      if (m.dial) { let d = this.dials.get(p.id); if (!d) { d = this.makeDial(p); this.dials.set(p.id, d); } d.visible = !p._hide; d.position.set(X(p.x), 44 + lift + onT, Z(p.y)); d.userData.needle.rotation.y = -p.props.ax * D2R; }
    }
    for (const id of [...this.meshes.keys()]) if (!seen.has(id)) this.dropPiece(id);
  }
  dropPiece(id) {
    const m = this.meshes.get(id); if (!m) return; this.scene.remove(m.group); if (m.groove) this.scene.remove(m.groove);
    m.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); this.meshes.delete(id);
    const d = this.dials.get(id); if (d) { this.scene.remove(d); this.dials.delete(id); }
    for (const map of [this.plates, this.badges]) { const b = map.get(id); if (b) { this.scene.remove(b.mesh); if (b.glowIdx != null) b.dead = true; b.mesh.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose?.(); } }); map.delete(id); } }
    this.shadowDirty = true;
  }
  clearPieces() { for (const id of [...this.meshes.keys()]) this.dropPiece(id); }
  /* ----- level-wide objects: sealed glass covers ----- */
  buildLevel(sim) {
    this.clearPieces(); if (this.zoneGroup) { this.scene.remove(this.zoneGroup); this.zoneGroup.traverse(o => o.isMesh && o.geometry.dispose()); }
    const zg = this.zoneGroup = new THREE.Group(), M = this.M, Y = 52;
    for (const z of sim.lvl.zones || []) {
      const w = z[2] - z[0], d = z[3] - z[1], cx = X((z[0] + z[2]) / 2), cz = Z((z[1] + z[3]) / 2);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d), M.cover); plate.position.set(cx, Y, cz); plate.renderOrder = 2; zg.add(plate);
      const lab = canvas(1024, Math.round(1024 * d / w)), lg = lab.getContext('2d');
      lg.strokeStyle = 'rgba(220,235,245,.10)'; lg.lineWidth = 14; for (let x = -lab.height; x < lab.width; x += 60) { lg.beginPath(); lg.moveTo(x, lab.height); lg.lineTo(x + lab.height, 0); lg.stroke(); }
      lg.fillStyle = 'rgba(235,244,250,.75)'; lg.font = `600 ${Math.round(1024 / w * 16)}px ${FONT}`; lg.fillText('Sealed glass cover', 1024 / w * 12, 1024 / w * 26);
      const tm = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: ctex(lab), transparent: true, depthWrite: false })); tm.rotation.x = -Math.PI / 2; tm.position.set(cx, Y + 1.1, cz); tm.renderOrder = 3; zg.add(tm);
      for (const [sx, sz, lx, lz] of [[w + 6, 4, 0, -d / 2], [w + 6, 4, 0, d / 2], [4, d, -w / 2, 0], [4, d, w / 2, 0]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(sx, 3, sz), M.brass); e.position.set(cx + lx, Y, cz + lz); zg.add(e); }
      for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, Y, 12), M.brassDark); post.position.set(cx + lx * w / 2, Y / 2, cz + lz * d / 2); post.castShadow = true; zg.add(post); }
    }
    this.scene.add(zg); this.levelVersion = sim.levelVersion; this.levelId = sim.lvl.id; this.outVersion = -1; this.shadowDirty = true; this.needsRender = true;
  }

  /* ----- beams ----- */
  beamsInit() {
    const S = () => Array.from({ length: MAXS * 3 }, () => new THREE.Vector4());
    this.uLive = S(); this.uAvg = S();
    const col = (calm) => (calm ? CHCC : CHC).map(srgb);
    this.colN = col(false); this.colC = col(true);
    const mk = (vs, fs, S, gain, extra = {}) => new THREE.ShaderMaterial({ uniforms: { uS: { value: S }, uCol: { value: this.colN.map(c => c.clone()) }, uGain: { value: gain }, ...extra }, vertexShader: vs, fragmentShader: fs, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide });
    this.core = new Layer('core'); this.halo = new Layer('halo'); this.spill = new Layer('spill');
    this.coreMat = mk(coreVS, coreFS, this.uLive, 1.4);
    this.haloMat = mk(haloVS, haloFS, this.uAvg, .55, { uK: { value: 9 }, uH: { value: 6.5 }, uHole: { value: .15 } });
    this.spillMat = mk(haloVS, haloFS, this.uAvg, .45, { uK: { value: 7 }, uH: { value: 15 }, uHole: { value: .3 } });
    this.haloBloomMat = mk(haloVS, haloFS, this.uAvg, .5, { uK: { value: 9 }, uH: { value: 6.5 }, uHole: { value: 1 } });
    this.coreMesh = new THREE.Mesh(this.core.geo, this.coreMat); this.coreMesh.renderOrder = 6; this.coreMesh.frustumCulled = false;
    this.haloMesh = new THREE.Mesh(this.halo.geo, this.haloMat); this.haloMesh.renderOrder = 5; this.haloMesh.frustumCulled = false;
    this.spillMesh = new THREE.Mesh(this.spill.geo, this.spillMat); this.spillMesh.renderOrder = 4; this.spillMesh.frustumCulled = false;
    this.haloBloom = new THREE.Mesh(this.halo.geo, this.haloBloomMat); this.haloBloom.frustumCulled = false;
    this.scene.add(this.spillMesh, this.haloMesh, this.coreMesh); this.bloomScene.add(this.haloBloom);
    // spots
    this.spotGeo = new THREE.BufferGeometry();
    const sp = (gain) => new THREE.ShaderMaterial({ uniforms: { uS: { value: this.uAvg }, uCol: { value: this.colN.map(c => c.clone()) }, uGain: { value: gain }, uScale: { value: 500 } }, vertexShader: spotVS, fragmentShader: spotFS, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true });
    this.spotMat = sp(.55); this.spotBloomMat = sp(.6);
    this.spots = new THREE.Points(this.spotGeo, this.spotMat); this.spots.frustumCulled = false; this.spots.renderOrder = 7;
    this.spotsBloom = new THREE.Points(this.spotGeo, this.spotBloomMat); this.spotsBloom.frustumCulled = false;
    this.scene.add(this.spots); this.bloomScene.add(this.spotsBloom);
    // glow sprites for bulbs and detector apertures (bloom scene only, plus a faint copy in the main scene)
    this.glowGeo = new THREE.BufferGeometry();
    const gm = (k) => new THREE.ShaderMaterial({ uniforms: { uScale: { value: 500 }, uK: { value: k } }, vertexShader: glowVS, fragmentShader: 'uniform float uK; varying vec3 vC; void main(){ vec2 d = gl_PointCoord - .5; float r2 = dot(d, d) * 4.; if (r2 > 1.) discard; gl_FragColor = vec4(vC * max(exp(-r2 * 5.) - .007, 0.) * uK, 1.); }', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.glowMat = gm(1); this.glowMainMat = gm(.35);
    this.glows = new THREE.Points(this.glowGeo, this.glowMat); this.glows.frustumCulled = false; this.bloomScene.add(this.glows);
    this.glowsMain = new THREE.Points(this.glowGeo, this.glowMainMat); this.glowsMain.frustumCulled = false; this.glowsMain.renderOrder = 8; this.scene.add(this.glowsMain);
    // individual rays
    this.rayGeo = new THREE.BufferGeometry(); this.rays = new THREE.LineSegments(this.rayGeo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.rays.frustumCulled = false; this.rays.renderOrder = 9; this.scene.add(this.rays);
  }
  // build ribbons from the solver's tubes. Brightness follows power / width; the halo and floor spill are blurred copies.
  buildBeams(out, opts) {
    const T = out ? out.tubes : [], core = this.core, halo = this.halo, spill = this.spill, Yc = BEAM_Y, hH = 6.5, hS = 15, Yf = .35;
    core.begin(); halo.begin(); spill.begin();
    for (let i = 0; i < T.length; i += TS) {
      const si = T[i], ch = T[i + 1]; if (si >= MAXS) continue;
      const x0 = T[i + 2], y0 = T[i + 3], x1 = T[i + 4], y1 = T[i + 5], X0 = T[i + 6], Y0 = T[i + 7], X1 = T[i + 8], Y1 = T[i + 9], base = T[i + 10], r0 = T[i + 13] * base, r1 = T[i + 14] * base, r2 = T[i + 15] * base, sc = si * 3 + ch;
      const ax = X0 - x0, ay = Y0 - y0, bx = X1 - x1, by = Y1 - y1, la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1;
      let mx = ax / la + bx / lb, my = ay / la + by / lb; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
      const w0 = (x1 - x0) * my - (y1 - y0) * mx, w1 = (X1 - X0) * my - (Y1 - Y0) * mx, aw0 = Math.abs(w0), aw1 = Math.abs(w1);
      const K = w0 * w1 < 0 ? 16 : Math.min(12, 1 + Math.floor(Math.abs(aw1 - aw0) / Math.max(.4, Math.min(aw0, aw1)))), KH = Math.min(K, 8);
      core.ensure(2 * (K + 1), 6 * K);
      let prev = -1;
      for (let k = 0; k <= K; k++) {
        const u = k / K, Ax = x0 + ax * u, Ay = y0 + ay * u, Bx = x1 + bx * u, By = y1 + by * u, w = Math.abs(w0 + (w1 - w0) * u), iw = 1 / Math.max(w, .35);
        const a = core.v(X(Ax), Yc, Z(Ay), r0, r1, r2, iw, sc, 1); core.v(X(Bx), Yc, Z(By), r0, r1, r2, iw, sc, -1);
        if (prev >= 0) core.q(prev, prev + 1, a, a + 1); prev = a;
      }
      for (const [L, h, y] of [[halo, hH, Yc], [spill, hS, Yf]]) {
        L.ensure(2 * (KH + 1), 6 * KH); let pv = -1;
        for (let k = 0; k <= KH; k++) {
          const u = k / KH, cx = (x0 + ax * u + x1 + bx * u) / 2, cy = (y0 + ay * u + y1 + by * u) / 2, ws = Math.abs(w0 + (w1 - w0) * u), half = ws / 2 + h, iw = 2 / (ws + 2 * h), nx = -my, ny = mx;
          const a = L.v(X(cx + nx * half), y, Z(cy + ny * half), r0, r1, r2, iw, sc, 1); L.v(X(cx - nx * half), y, Z(cy - ny * half), r0, r1, r2, iw, sc, -1);
          if (pv >= 0) L.q(pv, pv + 1, a, a + 1); pv = a;
        }
      }
    }
    for (const L of [core, halo, spill]) { if (L.dirtyGeo) { L.dirtyGeo = false; } L.end(); }
    this.coreMesh.geometry = core.geo; this.haloMesh.geometry = halo.geo; this.spillMesh.geometry = spill.geo; this.haloBloom.geometry = halo.geo;
    // spots: where beams land, plus each laser's own emitter glow
    const S = out ? out.spots : [], ns = S.length / 10, extra = [];
    if (out) out.srcs.forEach((p, si) => { if (si >= MAXS) return; for (const ch of chans(p.props)) extra.push([si, ch, p.x + Math.cos(p.rot) * 3, p.y + Math.sin(p.rot) * 3, .3, 0, 0, Math.max(8, p.props.w), 5]); });
    const n = ns + extra.length, pos = new Float32Array(n * 3), row = new Float32Array(n * 3), sc = new Float32Array(n), sz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const e = i < ns ? S.slice(i * 10, i * 10 + 9) : extra[i - ns], [si, ch, x, y, a, b, c, w, code] = e; if (si >= MAXS) continue;
      const kw = code === 5 ? 1 : 24 / (24 + w); pos[i * 3] = X(x); pos[i * 3 + 1] = BEAM_Y; pos[i * 3 + 2] = Z(y); row[i * 3] = a * kw; row[i * 3 + 1] = b * kw; row[i * 3 + 2] = c * kw; sc[i] = si * 3 + ch;
      sz[i] = Math.min(60, (code === 1 ? 16 : code === 5 ? 12 : 14) + w * (code === 1 ? .6 : .5));
    }
    const g = this.spotGeo; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('row', new THREE.BufferAttribute(row, 3)); g.setAttribute('sc', new THREE.BufferAttribute(sc, 1)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1)); g.setDrawRange(0, n);
    // individual rays
    if (opts && opts.rays && out) {
      const Ls = out.lines, m = Ls.length / 6, p = new Float32Array(m * 6), c = new Float32Array(m * 6);
      for (let i = 0; i < m; i++) { const ch = Ls[i * 6], k = Math.min(1, .25 + Ls[i * 6 + 5] * .75), col = this.colN[ch]; p.set([X(Ls[i * 6 + 1]), BEAM_Y + .6, Z(Ls[i * 6 + 2]), X(Ls[i * 6 + 3]), BEAM_Y + .6, Z(Ls[i * 6 + 4])], i * 6); for (let j = 0; j < 2; j++) c.set([col.r * k, col.g * k, col.b * k], i * 6 + j * 3); }
      this.rayGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.rayGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.rayGeo.setDrawRange(0, m * 2); this.rays.visible = true;
    } else this.rays.visible = false;
    this.beamCounts = { core: core.n, halo: halo.n, spill: spill.n, spots: n, tubes: T.length / TS };
  }
  // per frame: each source's light now (beam cores) and averaged (halo, spill, spots, bloom)
  updateLight(sim) {
    const out = sim.OUT; if (!out) return; const t = sim.simT, calm = sim.opts.calm, st = new Float64Array(12), av = new Float64Array(12);
    out.srcs.forEach((p, si) => {
      if (si >= MAXS) return; const q = p.props; srcState(q, t, st);
      if (q.mod) { const P = mPer(q.mod); if (P <= 2) av.set(out.avg[si]); else srcWindow(q, t, 1, av); } else av.set(st);
      for (let ch = 0; ch < 3; ch++) {
        const o = ch * 4, k = calm ? .2 : 1;
        this.uLive[si * 3 + ch].set(av[o] + (st[o] - av[o]) * k, av[o + 1] + (st[o + 1] - av[o + 1]) * k, av[o + 2] + (st[o + 2] - av[o + 2]) * k, 0);
        this.uAvg[si * 3 + ch].set(av[o], av[o + 1], av[o + 2], 0);
      }
    });
    const cols = calm ? this.colC : this.colN;
    for (const m of [this.coreMat, this.haloMat, this.spillMat, this.haloBloomMat, this.spotMat, this.spotBloomMat]) for (let i = 0; i < 3; i++) m.uniforms.uCol.value[i].copy(cols[i]);
    const sc = this.h * this.dpr / (2 * Math.tan(this.camera.fov * D2R / 2));
    this.spotMat.uniforms.uScale.value = sc; this.glowMat.uniforms.uScale.value = sc * .5; this.glowMainMat.uniforms.uScale.value = sc; this.spotBloomMat.uniforms.uScale.value = sc * .5;
  }

  /* ----- detectors: aperture glow, spec plate on top, bulb ----- */
  plateRect(p, m) {
    const q = p.props, ov = m.wall ? 26 : 16, hw = q.aw / 2 + 6, c = Math.cos(p.rot), s = Math.sin(p.rot);
    const loc = [[0, -hw], [0, hw], [-30 - ov, -hw], [-30 - ov, hw]].map(([lx, ly]) => [p.x + c * lx - s * ly, p.y + s * lx + c * ly]);
    const xs = loc.map(v => v[0]), ys = loc.map(v => v[1]);
    // the bulb sits at the back of the plate (away from the aperture)
    const back = [p.x - c * (30 + ov - 7), p.y - s * (30 + ov - 7)];
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), back, bdir: [-c, -s] };
  }
  updateDetectors(sim, now) {
    const glowPts = [];
    for (const p of sim.pieces) {
      if (p.type !== 'det') continue; const m = this.meshes.get(p.id); if (!m) continue;
      const cs = sim.checks(p), ok = cs.length > 0 && cs.every(c => c.ok), gl = sim.glow(p);
      // aperture glow from the last 0.75 s of light (never pulses with the pattern)
      const col = new THREE.Color(0, 0, 0); for (let ch = 0; ch < 3; ch++) col.add(this.colN[ch].clone().multiplyScalar(gl.P[ch]));
      const tot = gl.P[0] + gl.P[1] + gl.P[2], I = Math.min(1, tot * 2.5); if (tot > 1e-6) col.multiplyScalar(1 / Math.max(col.r, col.g, col.b, 1e-6));
      m.apM.emissive.copy(col).multiplyScalar(I * 1.6);
      const c = Math.cos(p.rot), s = Math.sin(p.rot), lift = 0;
      if (I > .01) glowPts.push([X(p.x + c * 3), BEAM_Y + lift, Z(p.y + s * 3), col.r * I * .9, col.g * I * .9, col.b * I * .9, 26 + p.props.aw * .5]);
      // plate
      let pl = this.plates.get(p.id); const r = this.plateRect(p, m), hD = m.hD;
      const rk = [r.x0, r.x1, r.y0, r.y1].map(v => v.toFixed(1)).join() + hD;
      if (!pl || pl.rk !== rk) {
        if (pl) { this.scene.remove(pl.mesh); pl.mesh.traverse(o => o.isMesh && o.geometry.dispose()); }
        const w = r.x1 - r.x0, d = r.y1 - r.y0, K = 7, cv = canvas(Math.round(w * K), Math.round(d * K)), tex = ctex(cv), grp = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .55, metalness: .2, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .2, envMapIntensity: .45 });
        const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); top.rotation.x = -Math.PI / 2; top.position.y = 1.31; grp.add(top);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, d), this.M.brassDark); slab.position.y = .65; slab.castShadow = true; grp.add(slab);
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.4, 3, 16), this.M.brass); grp.add(sock);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(5.2, 20, 14), this.M.bulbOff); grp.add(bulb);
        const fil = new THREE.Mesh(new THREE.TorusGeometry(2, .45, 6, 16), new THREE.MeshBasicMaterial({ color: 0x3a2a18 })); fil.rotation.x = Math.PI / 2; grp.add(fil);
        grp.position.set(X((r.x0 + r.x1) / 2), hD + (m.wall && m.wall !== 2 ? 2.1 : .05), Z((r.y0 + r.y1) / 2));
        const bx = X(r.back[0]) - grp.position.x, bz = Z(r.back[1]) - grp.position.z; sock.position.set(bx, 2.8, bz); bulb.position.set(bx, 8.5, bz); fil.position.set(bx, 8.5, bz);
        this.scene.add(grp); pl = { mesh: grp, cv, tex, rk, key: '', bulb, fil, w, d, K, r, t: 0 }; this.plates.set(p.id, pl); this.shadowDirty = true;
      }
      pl.bulb.material = ok ? this.M.bulbOn : this.M.bulbOff; pl.fil.material.color.set(ok ? 0xfff0b0 : 0x3a2a18);
      if (ok) glowPts.push([pl.mesh.position.x + pl.bulb.position.x, pl.mesh.position.y + 8.5, pl.mesh.position.z + pl.bulb.position.z, 1.0, .72, .32, 46]);
      // redraw the dials when their state changes (at most 8 times a second)
      const mm = sim.measure(p), tm = p.tm || {};
      const key = cs.map(c => c.key + (c.ok ? 1 : 0) + (c.st && !c.st.met && c.st.passT ? Math.round(c.st.passT / c.st.hold * 12) : '')).join() + '|' + (mm ? Math.round(mm.I * 60) : 0) + '|' + (tm.pulse && tm.pulse.r ? Math.round(tm.pulse.r.rate * 4) : '') + (this.fontsReady ? 'f' : '');
      if (key !== pl.key && now - pl.t > 120) { pl.key = key; pl.t = now; this.drawPlate(pl, p, cs, mm, tm); pl.tex.needsUpdate = true; }
    }
    // glow sprite buffer
    const n = glowPts.length, pos = new Float32Array(Math.max(1, n) * 3), col = new Float32Array(Math.max(1, n) * 3), sz = new Float32Array(Math.max(1, n));
    glowPts.forEach((g, i) => { pos.set(g.slice(0, 3), i * 3); col.set(g.slice(3, 6), i * 3); sz[i] = g[6]; });
    this.glowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.glowGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.glowGeo.setAttribute('sz', new THREE.BufferAttribute(sz, 1)); this.glowGeo.setDrawRange(0, n);
  }
  // the spec plate, drawn in world orientation (north up) so it reads from above
  drawPlate(pl, p, cs, mm, tm) {
    const { cv, K, r } = pl, g = cv.getContext('2d'), Wp = cv.width, Hp = cv.height, sp = p.props.spec || {};
    const gr = g.createLinearGradient(0, 0, Wp, Hp); gr.addColorStop(0, '#b98a45'); gr.addColorStop(.5, '#8a6330'); gr.addColorStop(1, '#a87c3e'); g.fillStyle = gr; g.fillRect(0, 0, Wp, Hp);
    g.strokeStyle = 'rgba(60,36,14,.8)'; g.lineWidth = K * .8; g.strokeRect(K * .6, K * .6, Wp - K * 1.2, Hp - K * 1.2);
    // area left for dials: drop a strip on the bulb side
    let ax0 = 1.5, ay0 = 1.5, ax1 = (Wp / K) - 1.5, ay1 = (Hp / K) - 1.5; const bd = r.bdir, strip = 13;
    if (Math.abs(bd[0]) > Math.abs(bd[1])) { if (bd[0] < 0) ax0 += strip; else ax1 -= strip; } else { if (bd[1] < 0) ay0 += strip; else ay1 -= strip; }
    // the label beside the bulb
    const bxp = (r.back[0] - r.x0), byp = (r.back[1] - r.y0), lx = Math.abs(bd[0]) > Math.abs(bd[1]) ? bxp : bxp - 11, ly = Math.abs(bd[0]) > Math.abs(bd[1]) ? byp + 11 : byp;
    g.fillStyle = '#1e140d'; g.font = `800 ${K * 8}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(p.props.label || '', Math.max(5, Math.min(Wp / K - 5, lx)) * K, Math.max(5, Math.min(Hp / K - 5, ly)) * K);
    const items = cs.length ? cs : [{ key: 'i', ok: false, free: true }];
    const aw = ax1 - ax0, ah = ay1 - ay0, n = items.length;
    let best = null; for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), cell = Math.min(23, aw / cols, ah / rows); if (!best || cell > best.cell) best = { cols, rows, cell }; }
    const { cols, rows, cell } = best, gx = ax0 + (aw - cols * cell) / 2, gy = ay0 + (ah - rows * cell) / 2;
    items.forEach((it, i) => {
      const cx = (gx + (i % cols + .5) * cell) * K, cy = (gy + (Math.floor(i / cols) + .5) * cell) * K, R = cell * .42 * K;
      g.fillStyle = '#16100b'; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
      g.strokeStyle = it.ok ? '#8fe6a8' : '#6e5434'; g.lineWidth = R * .16; g.beginPath(); g.arc(cx, cy, R * .92, 0, TAU); g.stroke();
      const st = it.st; if (st && !st.met && st.passT > 0) { g.strokeStyle = '#8fe6a8'; g.beginPath(); g.arc(cx, cy, R * .92, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, st.passT / st.hold)); g.stroke(); }
      const ink = it.ok ? '#c8ffd6' : '#efe0c2'; g.strokeStyle = ink; g.lineWidth = R * .12; g.lineCap = 'round';
      const rr = R * .62;
      if (it.key === 'c') { const c = sp.rgb.map(v => Math.round(40 + v * 215)); const jg = g.createRadialGradient(cx - rr * .3, cy - rr * .35, rr * .1, cx, cy, rr); jg.addColorStop(0, `rgb(${c.map(v => Math.min(255, v + 90))})`); jg.addColorStop(1, `rgb(${c.map(v => Math.round(v * .6))})`); g.fillStyle = jg; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(cx - rr * .32, cy - rr * .35, rr * .2, 0, TAU); g.fill(); }
      else if (it.key === 'p') { const a = sp.pol.ang * D2R; g.beginPath(); g.moveTo(cx + Math.sin(a) * rr, cy - Math.cos(a) * rr); g.lineTo(cx - Math.sin(a) * rr, cy + Math.cos(a) * rr); g.stroke(); }
      else if (it.key === 'i' || it.key === 't') {
        const A = it.key === 'i' ? v => Math.PI + Math.min(1, v) * Math.PI : v => Math.PI + Math.min(1, v / 6) * Math.PI, lo = it.key === 'i' ? (sp.min ?? 0) : sp.pulse[0], hi = it.key === 'i' ? (sp.max ?? 1) : sp.pulse[1];
        const y0 = cy + rr * .35; g.lineWidth = R * .1; g.strokeStyle = 'rgba(239,224,194,.5)'; g.beginPath(); g.arc(cx, y0, rr, Math.PI, TAU); g.stroke();
        g.strokeStyle = 'rgba(143,230,168,.85)'; g.lineWidth = R * .2; g.beginPath(); g.arc(cx, y0, rr, A(lo), A(hi)); g.stroke();
        const v = it.key === 'i' ? (mm ? mm.I : 0) : (tm.pulse && tm.pulse.r ? tm.pulse.r.rate : 0); g.strokeStyle = ink; g.lineWidth = R * .11; g.beginPath(); g.moveTo(cx, y0); g.lineTo(cx + Math.cos(A(v)) * rr * 1.05, y0 + Math.sin(A(v)) * rr * 1.05); g.stroke();
      }
      else if (it.key === 'w') { g.save(); g.translate(cx - rr, cy - rr * .55); g.lineWidth = R * .11; g.stroke(new Path2D(glyphD(sp.wave, rr * 2, rr * 1.1, Math.min(2, Math.max(1, Math.round(mF(sp.wave)))))));
        g.restore(); }
      else if (it.key === 's') { g.beginPath(); g.moveTo(cx - rr, cy); g.lineTo(cx + rr, cy); g.stroke(); }
      else if (it.key === 'd') { g.beginPath(); g.moveTo(cx - rr * .6, cy - rr); g.lineTo(cx - rr * .6, cy + rr); g.moveTo(cx + rr * .6, cy - rr); g.lineTo(cx + rr * .6, cy + rr); g.moveTo(cx - rr * .6, cy); g.lineTo(cx + rr * .6, cy); g.stroke(); }
    });
  }
  /* ----- sources: emitter colour and the badge on the rim ----- */
  updateSources(sim, now) {
    const out = sim.OUT, st = new Float64Array(12);
    for (const p of sim.pieces) {
      if (p.type !== 'src') continue; const m = this.meshes.get(p.id); if (!m) continue; const q = p.props;
      // emitter shows the cycle-averaged colour (no flashing)
      const si = out ? out.srcs.indexOf(p) : -1, a = si >= 0 ? out.avg[si] : srcState(q, 0, st), cols = sim.opts.calm ? this.colC : this.colN;
      const cc = new THREE.Color(0, 0, 0); for (const ch of chans(q)) cc.add(cols[ch].clone().multiplyScalar(a[ch * 4])); const mxv = Math.max(cc.r, cc.g, cc.b, 1e-6); cc.multiplyScalar(1.6 / mxv); m.emM.color.copy(cc);
      // badge
      const wall = this.wallOf(p), modl = !!q.mod, bw = modl ? 86 : 34, bh = 22;
      let b = this.badges.get(p.id); const bk = wall + '|' + bw + '|' + p.x.toFixed(0) + ',' + p.y.toFixed(0) + ',' + p.rot.toFixed(2);
      if (!b || b.bk !== bk) {
        if (b) { this.scene.remove(b.mesh); b.mesh.traverse(o => o.isMesh && o.geometry.dispose()); }
        const K = 6, cv = canvas(bw * K, bh * K), tex = ctex(cv), grp = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .5, metalness: .2, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .38 });
        const top = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat); top.rotation.x = -Math.PI / 2; top.position.y = 1.31; grp.add(top);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(bw, 1.3, bh), this.M.brassDark); slab.position.y = .65; grp.add(slab);
        let cx, cy, ry = 0, y;
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        if (wall) {
          // on the rim behind the slot; keep it inside the frame
          y = wall === 2 ? NEAR_H + 2 : WALL_H + 2;
          if (wall === 1) { cx = Math.max(bw / 2 - FR, Math.min(W + FR - bw / 2, p.x)); cy = -FR / 2; }
          else if (wall === 2) { cx = Math.max(bw / 2 - FR, Math.min(W + FR - bw / 2, p.x)); cy = H + FR / 2; }
          else { cy = Math.max(bw / 2 - FR, Math.min(H + FR - bw / 2, p.y)); cx = wall === 3 ? -FR / 2 : W + FR / 2; ry = wall === 3 ? Math.PI / 2 : -Math.PI / 2; }
        } else { cx = p.x - c * 12; cy = p.y - s * 12; y = 31; ry = 0; }
        grp.position.set(X(cx), y, Z(cy)); grp.rotation.y = ry; this.scene.add(grp);
        b = { mesh: grp, cv, tex, bk, K, bw, bh, t: -1 }; this.badges.set(p.id, b);
      }
      if (now - b.t > (modl ? 60 : 1e9) || b.key !== (this.fontsReady ? 'f' : '') + JSON.stringify(q)) { b.key = (this.fontsReady ? 'f' : '') + JSON.stringify(q); b.t = now; this.drawBadge(b, p, sim.simT); b.tex.needsUpdate = true; }
    }
  }
  drawBadge(b, p, t) {
    const { cv, K, bw, bh } = b, g = cv.getContext('2d'), q = p.props, m = q.mod;
    const gr = g.createLinearGradient(0, 0, 0, cv.height); gr.addColorStop(0, '#d7aa5e'); gr.addColorStop(1, '#a1763a'); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#17100a'; g.beginPath(); g.roundRect(K * 1.5, K * 1.5, cv.width - K * 3, cv.height - K * 3, K * 3); g.fill();
    // laser colour jewel
    const jx = K * 11, jy = cv.height / 2, jr = K * 6.2, cc = q.c === 'w' || (m && m.kind === 'color') ? [255, 250, 240] : q.c === 'r' ? [255, 90, 70] : q.c === 'g' ? [90, 255, 130] : [90, 140, 255];
    const jg = g.createRadialGradient(jx - jr * .3, jy - jr * .3, jr * .1, jx, jy, jr); jg.addColorStop(0, `rgb(${cc.map(v => Math.min(255, v + 60))})`); jg.addColorStop(1, `rgb(${cc.map(v => Math.round(v * .55))})`); g.fillStyle = jg; g.beginPath(); g.arc(jx, jy, jr, 0, TAU); g.fill();
    if (q.pol != null && !(m && m.kind === 'polar')) { const a = q.pol * D2R; g.strokeStyle = '#1e140d'; g.lineWidth = K * 1.4; g.beginPath(); g.moveTo(jx + Math.sin(a) * jr * .8, jy - Math.cos(a) * jr * .8); g.lineTo(jx - Math.sin(a) * jr * .8, jy + Math.cos(a) * jr * .8); g.stroke(); }
    if (!m) return;
    const F = mF(m), ph = m.phase || 0, gx = K * 20, gw = K * 40, now = ((t * F + ph) % 1 + 1) % 1;
    if (m.kind === 'color' && m.seq) {
      const L = m.seq.length, cw = gw / L; m.seq.forEach((c, i) => { const v = COLV[c] || COLV.k; g.fillStyle = `rgb(${v.map(k => Math.round(30 + k * 215))})`; g.fillRect(gx + i * cw + K * .4, jy - K * 6, cw - K * .8, K * 12); g.fillStyle = c === 'k' ? '#e9c77f' : '#1e140d'; g.font = `800 ${K * 8}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c === 'k' ? '–' : c.toUpperCase(), gx + (i + .5) * cw, jy + K * .5); });
      g.strokeStyle = '#fff3c4'; g.lineWidth = K * 1.2; const i = Math.floor(now * L); g.strokeRect(gx + i * cw + K * .4, jy - K * 6, cw - K * .8, K * 12);
    } else if (m.kind === 'color') {
      const lg = g.createLinearGradient(gx, 0, gx + gw, 0), s = new Float64Array(12); for (let k = 0; k <= 6; k++) { srcState(q, (k / 6 - ph) / F, s); lg.addColorStop(k / 6, `rgb(${[0, 4, 8].map(j => Math.round(30 + s[j] * 225))})`); } g.fillStyle = lg; g.fillRect(gx, jy - K * 4, gw, K * 8);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(gx + now * gw, jy, K * 2, 0, TAU); g.fill();
    } else {
      const cyc = F > 1.5 ? 2 : 1; g.save(); g.translate(gx, jy - K * 6); g.strokeStyle = m.kind === 'polar' ? '#cfd8ff' : '#ffd27a'; g.lineWidth = K * 1.3; g.lineJoin = 'round'; g.stroke(new Path2D(glyphD(m, gw, K * 12, cyc)));
      g.fillStyle = '#fff'; g.beginPath(); g.arc(now / cyc * gw, K * 12 - wv(m, t * F + ph) * K * 12, K * 2, 0, TAU); g.fill(); g.restore();
    }
    const lab = m.kind === 'color' && m.seq ? (+m.f.toFixed(1)) + '/s' : m.wave === 'bits' ? (+m.f.toFixed(1)) + ' b/s' : m.kind === 'polar' && m.wave === 'saw' && (m.span ?? 180) === 180 ? Math.round(180 * m.f) + '°/s' : (Math.abs(F - Math.round(F)) < .01 ? Math.round(F) : F.toFixed(1)) + ' Hz';
    g.fillStyle = '#e9c77f'; g.font = `700 ${K * 9}px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(lab, cv.width - K * 4, jy + K * .5);
  }
  /* ----- selection ring and rotation knob ----- */
  selInit() {
    const N = 256, c = canvas(N, N), g = c.getContext('2d'); g.strokeStyle = 'rgba(255,214,140,1)'; g.lineWidth = 9; g.setLineDash([22, 16]); g.beginPath(); g.arc(N / 2, N / 2, N / 2 - 8, 0, TAU); g.stroke();
    this.selRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ctex(c), transparent: true, depthWrite: false, color: 0xffe0a0 })); this.selRing.rotation.x = -Math.PI / 2; this.selRing.renderOrder = 3; this.selRing.visible = false; this.scene.add(this.selRing);
    const k = this.knob = new THREE.Group(); const ball = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), new THREE.MeshStandardMaterial({ color: 0xe0b468, metalness: 1, roughness: .25, emissive: 0x3a2508, emissiveIntensity: .6 })); ball.castShadow = true; k.add(ball);
    const grip = new THREE.Mesh(new THREE.TorusGeometry(9, 1.2, 8, 24), this.M.brassDark); grip.rotation.x = Math.PI / 2; k.add(grip);
    this.knobRod = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1, 8), this.M.brass); this.knobRod.rotation.z = Math.PI / 2; this.scene.add(this.knobRod);
    k.visible = false; this.knobRod.visible = false; this.scene.add(k);
  }
  updateSelection(ui, sim) {
    const p = ui && ui.sel; const show = !!p && p.type !== 'table' && sim.pieces.includes(p);
    this.selRing.visible = show; this.knob.visible = this.knobRod.visible = show && !p.fixed;
    if (!show) return; const r = RAD[p.type], lift = ui.drag && ui.drag.p === p && ui.drag.mode === 'move' ? 9 : 0;
    this.selRing.position.set(X(p.x), .8 + lift * .2, Z(p.y)); this.selRing.scale.set(2 * (r + 8), 2 * (r + 8), 1);
    if (!p.fixed) { const kr = r + 22, kx = p.x + Math.cos(p.rot) * kr, ky = p.y + Math.sin(p.rot) * kr; this.knob.position.set(X(kx), BEAM_Y, Z(ky));
      const ix = p.x + Math.cos(p.rot) * (r + 6), iy = p.y + Math.sin(p.rot) * (r + 6); this.knobRod.position.set(X((ix + kx) / 2), BEAM_Y, Z((iy + ky) / 2)); this.knobRod.scale.set(1, 16, 1); this.knobRod.rotation.set(0, -p.rot, Math.PI / 2); }
  }
  knobPos(p) { const kr = RAD[p.type] + 22; return { x: p.x + Math.cos(p.rot) * kr, y: p.y + Math.sin(p.rot) * kr }; }

  /* ----- frame ----- */
  render(sim, ui) {
    const t0 = performance.now();
    if (sim.levelVersion !== this.levelVersion) this.buildLevel(sim);
    this.resize(); this.stepCamera();
    this.syncPieces(sim, ui);
    if (sim.outVersion !== this.outVersion || this.raysOn !== sim.opts.rays) { this.outVersion = sim.outVersion; this.raysOn = sim.opts.rays; this.buildBeams(sim.OUT, sim.opts); this.shadowDirty = true; }
    this.updateLight(sim); this.updateDetectors(sim, t0); this.updateSources(sim, t0); this.updateSelection(ui, sim);
    if (this.shadowDirty) { this.renderer.shadowMap.needsUpdate = true; this.shadowDirty = false; }
    this.renderer.info.autoReset = false; this.renderer.info.reset();   // count every pass of the frame
    this.bloomComposer.render(); this.composer.render();
    this.needsRender = false; this.frames++; this.renderedLevel = this.levelId;
    const ms = performance.now() - t0; this.ms.push(ms); if (this.ms.length > 120) this.ms.shift(); this.renderMs = ms;
  }
  info() {
    const c = { pieces: this.meshes.size, det: 0, src: 0, glass: 0, zones: this.zoneGroup ? this.zoneGroup.children.length : 0, plates: this.plates.size, badges: this.badges.size, dials: this.dials.size };
    for (const m of this.meshes.values()) { if (/^det/.test(m.key)) c.det++; if (/^src/.test(m.key)) c.src++; if (/^(lens|concave|prism|rprism|slab)/.test(m.key)) c.glass++; }
    let objs = 0; this.scene.traverse(() => objs++);
    return { level: this.renderedLevel, frames: this.frames, objects: objs, ...c, beams: this.beamCounts, gpu: this.gpu, slow: this.slow, top: this.top, calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, ms: this.renderMs };
  }
}
