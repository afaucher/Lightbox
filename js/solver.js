// Lightbox solver: geometry, beam tracing, modulation, levels and the detector judge.
// Pure module: no DOM access. Physics units are millimetres; the board is W x H with y pointing down.
// Light is instantaneous: a modulated laser changes along its whole beam at the same moment.
import { MEDIUM } from './levels-medium.js';
import { HARD } from './levels-hard.js';

export const W = 1000, H = 640, FR = 28, TAU = Math.PI * 2, D2R = Math.PI / 180;
export const LAM = [0.65, 0.53, 0.45];
export const CHC = ['255,72,52', '70,255,120', '70,125,255'];        // band colours (red share 0.67)
export const CHCC = ['255,128,108', '70,255,120', '70,125,255'];     // red desaturated further for Reduce flashing
const RM = 0.95;                                                      // mirror reflectivity
export const SR = 120, NB = 720, SUB = 4, TS = 17;                    // detector samples per s, ring buffer (6 s), re-solves per sample while spinning, floats per tube
export const MAX_SPIN = 1.5 * TAU;                                    // turntable cap: 1.5 turns/s, at most 3 pulses/s from a two-sided mirror
export const COLV = { r: [1, 0, 0], g: [0, 1, 0], b: [0, 0, 1], y: [1, 1, 0], c: [0, 1, 1], m: [1, 0, 1], w: [1, 1, 1], k: [0, 0, 0] };
export const WNAME = { sine: 'sine', square: 'square', triangle: 'triangle', saw: 'saw', pulse: 'pulse', bits: 'bit pattern' };
export const FILT = { r: [.92, .03, .02], g: [.03, .9, .04], b: [.02, .04, .9], y: [.92, .9, .03], c: [.03, .9, .9], m: [.92, .03, .9] };
export const FNAME = { r: 'red', g: 'green', b: 'blue', y: 'yellow', c: 'cyan', m: 'magenta' };
export const FCOL = { r: '#ff4a3a', g: '#4dff7a', b: '#4f7dff', y: '#ffe14a', c: '#4af0ff', m: '#ff4af0' };
export const NAMES = { mirror: 'Mirror', split: 'Beam splitter', lens: 'Convex lens', concave: 'Concave lens', prism: 'Prism', rprism: 'Right prism', slab: 'Glass slab', block: 'Block', filter: 'Filter', polar: 'Polarizer', wave: 'Half-wave plate', det: 'Detector', src: 'Laser', wall: 'Wall', table: 'Turntable' };
export const DEF = { mirror: {}, split: { R: .5 }, lens: { A: 1.5, B: .004, R: 150 }, concave: { A: 1.5, B: .004, R: 110 }, prism: { A: 1.6, B: .03 }, rprism: { A: 1.5, B: .004 }, slab: { A: 1.5, B: .004 }, block: { h: 40 }, filter: { c: 'r' }, polar: { ax: 0 }, wave: { ax: 0 }, det: { aw: 40, spec: {}, label: 'D' }, src: { c: 'w', w: 10, pol: null }, wall: { w: 20, h: 100 }, table: { r: 80 } };
export const RAD = { mirror: 32, split: 28, lens: 44, concave: 44, prism: 46, rprism: 42, slab: 40, block: 22, filter: 26, polar: 26, wave: 26, det: 34, src: 30, wall: 30, table: 80 };
export const isGlass = t => t === 'lens' || t === 'concave' || t === 'prism' || t === 'rprism' || t === 'slab';

/* ======================= levels ======================= */
const BASIC = [
  { id: 'sandbox', name: 'Sandbox', short: 'Sandbox', note: '<b>Sandbox: block before vs after the lens.</b> Both lanes use the same lens and the same 12 mm block. In the top lane it sits before the lens and takes 30% of the beam; in the bottom lane it sits where the beam is narrower and takes more. Drag the bottom block into the focus to kill the beam entirely. The thin laser along the bottom steps through red, green, blue and dark, two steps a second, and its whole beam changes at once. Tap it to change its rhythm. Every piece is unlimited here, and lasers can be moved too.',
    fixed: [
      { type: 'src', x: 0, y: 170, rot: 0, props: { c: 'g', w: 40, pol: null }, free: 1 },
      { type: 'lens', x: 420, y: 170, rot: 0, props: { A: 1.5, B: .004, R: 150 }, free: 1 },
      { type: 'block', x: 300, y: 170, rot: 0, props: { h: 12 }, free: 1 },
      { type: 'src', x: 0, y: 470, rot: 0, props: { c: 'g', w: 40, pol: null }, free: 1 },
      { type: 'lens', x: 420, y: 470, rot: 0, props: { A: 1.5, B: .004, R: 150 }, free: 1 },
      { type: 'block', x: 505, y: 470, rot: 0, props: { h: 12 }, free: 1 },
      { type: 'src', x: 1000, y: 610, rot: Math.PI, props: { c: 'w', w: 8, pol: null, mod: { kind: 'color', seq: ['r', 'g', 'b', 'k'], f: 2 } }, free: 1 }],
    tray: [{ type: 'mirror' }, { type: 'split' }, { type: 'lens' }, { type: 'concave' }, { type: 'prism' }, { type: 'rprism' }, { type: 'slab' }, { type: 'block' }, { type: 'filter', props: { c: 'r' } }, { type: 'filter', props: { c: 'g' } }, { type: 'filter', props: { c: 'b' } }, { type: 'polar' }, { type: 'wave' }, { type: 'det', props: { aw: 40, spec: {}, label: 'S' } }].map(t => ({ ...t, n: Infinity })),
    sandbox: true },
  { id: 'first', name: '1 First light', short: 'First light', note: '<b>First light.</b> Get the red beam over the wall and into detector A. Two mirrors, a periscope. Rotate with the brass knob, or twist with two fingers.',
    fixed: [{ type: 'src', x: 0, y: 520, rot: 0, props: { c: 'r', w: 10, pol: null } }, { type: 'wall', x: 490, y: 452, rot: 0, props: { w: 20, h: 376 } },
      { type: 'det', x: 968, y: 160, rot: Math.PI, props: { aw: 40, label: 'A', spec: { rgb: [1, 0, 0], min: .6 } } }],
    tray: [{ type: 'mirror', n: 2 }],
    sol: [{ type: 'mirror', x: 300, y: 520, rot: 45 }, { type: 'mirror', x: 300, y: 160, rot: 45 }] },
  { id: 'spectrum', name: '2 Spectrum', short: 'Spectrum', note: '<b>Spectrum.</b> One white beam, three detectors that each want a single colour. Flint glass bends blue more than red. Turn the prism until the fan lands on all three.',
    fixed: [{ type: 'src', x: 0, y: 110, rot: 0, props: { c: 'w', w: 8, pol: null } },
      { type: 'det', x: 0, y: 0, rot: -Math.PI / 2, props: { aw: 30, label: 'R', spec: { rgb: [1, 0, 0] } } },
      { type: 'det', x: 0, y: 0, rot: -Math.PI / 2, props: { aw: 30, label: 'G', spec: { rgb: [0, 1, 0] } } },
      { type: 'det', x: 0, y: 0, rot: -Math.PI / 2, props: { aw: 30, label: 'B', spec: { rgb: [0, 0, 1] } } }],
    tray: [{ type: 'prism', n: 1, props: { A: 1.6, B: .03 } }],
    sol: [{ type: 'prism', x: 260, y: 122, rot: 26 }], place: 'spectrum' },
  { id: 'brewster', name: '3 Brewster’s gate', short: 'Brewster’s gate', note: '<b>Brewster’s gate.</b> The laser is unpolarized, and the detector wants pure upright (s) polarization. You have no polarizer, only a glass slab. At one special angle, the light reflected off glass is fully polarized. Watch the incidence readout.',
    fixed: [{ type: 'src', x: 0, y: 470, rot: 0, props: { c: 'g', w: 10, pol: null } },
      { type: 'det', x: 481, y: 34, rot: Math.PI / 2, props: { aw: 50, label: 'P', spec: { pol: { ang: 0, tol: 8, dop: .93 }, min: .03, max: .3 } } }],
    tray: [{ type: 'slab', n: 1, props: { A: 1.5, B: .004 } }],
    sol: [{ type: 'slab', x: 300, y: 470, rot: -33.69 }] },
  { id: 'third', name: '4 Third polarizer', short: 'Third polarizer', note: '<b>Third polarizer.</b> The laser is polarized upright and a fixed polarizer passes only sideways light, so nothing gets through. Adding one more polarizer, at the right angle, lets light through. Set its axis with the dial in the piece panel.',
    fixed: [{ type: 'src', x: 0, y: 320, rot: 0, props: { c: 'g', w: 10, pol: 0 } }, { type: 'polar', x: 720, y: 320, rot: 0, props: { ax: 90 } },
      { type: 'det', x: 968, y: 320, rot: Math.PI, props: { aw: 40, label: 'A', spec: { min: .2 } } }],
    tray: [{ type: 'polar', n: 1, props: { ax: 0 } }],
    sol: [{ type: 'polar', x: 450, y: 320, rot: 0, props: { ax: 45 } }] },
  { id: 'cross', name: '5 Crossing point', short: 'Crossing point', note: '<b>Crossing point.</b> Upper detector wants red, lower wants green. The glass cover stops you working near the detectors, so filter the wide white beam before the lens. Careful: the beam crosses over at the focus.',
    fixed: [{ type: 'src', x: 0, y: 320, rot: 0, props: { c: 'w', w: 60, pol: null } }, { type: 'lens', x: 260, y: 320, rot: 0, props: { A: 1.5, B: .004, R: 150 } },
      { type: 'det', x: 968, y: 262, rot: Math.PI, props: { aw: 40, label: 'U', spec: { rgb: [1, 0, 0], min: .03 } } },
      { type: 'det', x: 968, y: 378, rot: Math.PI, props: { aw: 40, label: 'L', spec: { rgb: [0, 1, 0], min: .03 } } }],
    zones: [[360, 130, 930, 510]],
    tray: [{ type: 'filter', n: 1, props: { c: 'r' } }, { type: 'filter', n: 1, props: { c: 'g' } }],
    sol: [{ type: 'filter', x: 150, y: 344, rot: 0, props: { c: 'r' } }, { type: 'filter', x: 190, y: 296, rot: 0, props: { c: 'g' } }] },
  { id: 'light', name: '6 Lighthouse', short: 'Lighthouse', note: '<b>Lighthouse.</b> The detector wants a pulse 1 to 4 times per second. Put the mirror on the turntable, then flick the turntable’s rim to spin it. It keeps spinning at the speed you gave it, up to one and a half turns a second. Tap it to stop.',
    fixed: [{ type: 'table', x: 500, y: 330, rot: 0, props: { r: 80 } }, { type: 'src', x: 0, y: 330, rot: 0, props: { c: 'r', w: 10, pol: null } },
      { type: 'det', x: 500, y: 34, rot: Math.PI / 2, props: { aw: 60, label: 'T', spec: { pulse: [1, 4] } } }],
    tray: [{ type: 'mirror', n: 1 }],
    sol: [{ type: 'mirror', x: 500, y: 330, rot: 45 }], solSpin: 0.75 * TAU },
  { id: 'metro', name: '7 Metronome', short: 'Metronome', note: '<b>Metronome.</b> Two red lasers flash at different speeds: once a second and twice a second. Detector M wants the fast rhythm, and it adds up all the light that lands on it. Right now the slow one is shining straight in. The badges by the slots tell you which is which, and M’s scope shows what it receives.',
    fixed: [{ type: 'src', x: 0, y: 320, rot: 0, props: { c: 'r', w: 10, pol: null, mod: { kind: 'intensity', wave: 'square', f: 1, duty: .5 } } },
      { type: 'src', x: 500, y: 0, rot: Math.PI / 2, props: { c: 'r', w: 10, pol: null, mod: { kind: 'intensity', wave: 'square', f: 2, duty: .5 } } },
      { type: 'det', x: 968, y: 320, rot: Math.PI, props: { aw: 40, label: 'M', spec: { wave: { wave: 'square', f: 2, duty: .5 } } } }],
    tray: [{ type: 'mirror', n: 2 }],
    sol: [{ type: 'mirror', x: 500, y: 320, rot: -45 }] },
  { id: 'traffic', name: '8 Traffic light', short: 'Traffic light', note: '<b>Traffic light.</b> This laser steps through red, green, blue and a dark gap, three steps a second. Each detector wants its own colour, arriving as a pulse a quarter of the time. A prism bends each colour a different amount, so it turns a sequence in time into a sequence of places.',
    fixed: [{ type: 'src', x: 0, y: 110, rot: 0, props: { c: 'w', w: 8, pol: null, mod: { kind: 'color', seq: ['r', 'g', 'b', 'k'], f: 3 } } },
      { type: 'det', x: 0, y: 0, rot: -Math.PI / 2, props: { aw: 30, label: 'R', spec: { rgb: [1, 0, 0], wave: { wave: 'pulse', f: .75, duty: .25 } } } },
      { type: 'det', x: 0, y: 0, rot: -Math.PI / 2, props: { aw: 30, label: 'G', spec: { rgb: [0, 1, 0], wave: { wave: 'pulse', f: .75, duty: .25 } } } },
      { type: 'det', x: 0, y: 0, rot: -Math.PI / 2, props: { aw: 30, label: 'B', spec: { rgb: [0, 0, 1], wave: { wave: 'pulse', f: .75, duty: .25 } } } }],
    tray: [{ type: 'prism', n: 1, props: { A: 1.6, B: .03 } }],
    sol: [{ type: 'prism', x: 260, y: 122, rot: 26 }], place: 'spectrum' },
  { id: 'spin', name: '9 Spinning polarization', short: 'Spinning polarization', note: '<b>Spinning polarization.</b> The green laser’s polarization turns half a circle every second. Neither your eye nor the detector can see polarization, so the beam looks perfectly steady. Detector S wants a smooth swell once a second. Make the turning show up as brightness.',
    fixed: [{ type: 'src', x: 0, y: 320, rot: 0, props: { c: 'g', w: 10, pol: 0, mod: { kind: 'polar', wave: 'saw', f: 1, a0: 0, span: 180 } } },
      { type: 'det', x: 968, y: 320, rot: Math.PI, props: { aw: 40, label: 'S', spec: { wave: { wave: 'sine', f: 1 }, min: .3 } } }],
    tray: [{ type: 'polar', n: 1, props: { ax: 0 } }, { type: 'wave', n: 1, props: { ax: 0 } }],
    sol: [{ type: 'polar', x: 500, y: 320, rot: 0, props: { ax: 0 } }] },
  { id: 'steady', name: '10 Steady hands', short: 'Steady hands', note: '<b>Steady hands.</b> Two red lasers swell and fade once a second, each brightest when the other is darkest. Detector Q wants light that doesn’t flicker. Join the two beams into one, so each fills the other’s gaps.',
    fixed: [{ type: 'src', x: 0, y: 480, rot: 0, props: { c: 'r', w: 10, pol: null, mod: { kind: 'intensity', wave: 'sine', f: 1 } } },
      { type: 'src', x: 480, y: 0, rot: Math.PI / 2, props: { c: 'r', w: 10, pol: null, mod: { kind: 'intensity', wave: 'sine', f: 1, phase: .5 } } },
      { type: 'det', x: 968, y: 480, rot: Math.PI, props: { aw: 50, label: 'Q', spec: { steady: {}, min: .2 } } }],
    tray: [{ type: 'split', n: 1, props: { R: .5 } }, { type: 'mirror', n: 1 }],
    sol: [{ type: 'split', x: 480, y: 480, rot: -45 }] },
  // Two angles: polarization swings +-45 deg around upright at 1 Hz. Through a polarizer at 45 deg the brightness
  // swells once a second (full depth); at 90 deg it is dark when upright and bright at both extremes (2 Hz, full depth);
  // at 0 deg it only dips to half (2 Hz, depth 0.33), which fails the depth >= 0.5 rule.
  { id: 'angles', name: '11 Two angles', short: 'Two angles', note: '<b>Two angles.</b> The green laser’s polarization swings 45° either side of upright, once a second. Detector A wants a swell once a second; detector B wants one twice a second. Split the beam and give each branch a polarizer. The angle on each polarizer’s dial decides which rhythm comes through.',
    fixed: [{ type: 'src', x: 0, y: 400, rot: 0, props: { c: 'g', w: 10, pol: 0, mod: { kind: 'polar', wave: 'sine', f: 1, a0: -45, span: 90 } } },
      { type: 'det', x: 968, y: 400, rot: Math.PI, props: { aw: 40, label: 'A', spec: { wave: { wave: 'sine', f: 1, loose: 1 } } } },
      { type: 'det', x: 300, y: 34, rot: Math.PI / 2, props: { aw: 40, label: 'B', spec: { wave: { wave: 'sine', f: 2, loose: 1 } } } }],
    tray: [{ type: 'split', n: 1, props: { R: .5 } }, { type: 'polar', n: 2, props: { ax: 0 } }],
    sol: [{ type: 'split', x: 300, y: 400, rot: 45 }, { type: 'polar', x: 640, y: 400, rot: 0, props: { ax: 45 } }, { type: 'polar', x: 300, y: 220, rot: 90, props: { ax: 90 } }] }
];
// Tiers: the basics teach one effect each; medium and hard levels live in their own files and combine effects.
export const LEVELS = [...BASIC.map(l => ({ tier: l.sandbox ? 'sandbox' : 'basic', ...l })), ...MEDIUM.map(l => ({ tier: 'medium', ...l })), ...HARD.map(l => ({ tier: 'hard', ...l }))];

/* ======================= geometry ======================= */
// Each piece is a list of exact segments and arcs in its own frame. The 3D renderer extrudes these outlines.
export function geom(p) {
  const q = p.props, S = [];
  const seg = (ax, ay, bx, by, m) => S.push({ k: 's', ax, ay, bx, by, m });
  const arc = (cx, cy, r, a0, a1, sg, m) => S.push({ k: 'a', cx, cy, r, a0, a1, sg, m });
  const poly = (P, m) => P.forEach((a, i) => { const b = P[(i + 1) % P.length]; seg(a[0], a[1], b[0], b[1], m); });
  const G = () => ({ t: 'glass', A: q.A, B: q.B, pid: p.id });
  const ab = { t: 'abs' };
  switch (p.type) {
    case 'mirror': seg(0, -30, 0, 30, { t: 'mirror' }); break;
    case 'split': seg(0, -26, 0, 26, { t: 'split', R: q.R }); break;
    case 'filter': seg(0, -24, 0, 24, { t: 'filter', tr: FILT[q.c] }); break;
    case 'polar': seg(0, -24, 0, 24, { t: 'polar', ax: q.ax }); break;
    case 'wave': seg(0, -24, 0, 24, { t: 'wave', ax: q.ax }); break;
    case 'block': { const h = q.h / 2; poly([[-8, -h], [8, -h], [8, h], [-8, h]], ab); break; }
    case 'wall': { const w = q.w / 2, h = q.h / 2; poly([[-w, -h], [w, -h], [w, h], [-w, h]], ab); break; }
    case 'slab': poly([[-35, -12], [35, -12], [35, 12], [-35, 12]], G()); break;
    case 'prism': { const r = 46.19; poly([0, 1, 2].map(i => { const a = -Math.PI / 2 + i * TAU / 3; return [r * Math.cos(a), r * Math.sin(a)]; }), G()); break; }
    case 'rprism': { const l = 70; poly([[-l / 3, -l / 3], [2 * l / 3, -l / 3], [-l / 3, 2 * l / 3]], G()); break; }
    case 'lens': { const R = q.R, a = 40, t = 16, f = Math.asin(a / R), cL = -t / 2 + R, cR = t / 2 - R, xe = R * Math.cos(f), m = G();
      arc(cL, 0, R, Math.PI - f, Math.PI + f, 1, m); arc(cR, 0, R, -f, f, 1, m); seg(cL - xe, -a, cR + xe, -a, m); seg(cL - xe, a, cR + xe, a, m); break; }
    case 'concave': { const R = q.R, a = 40, t = 6, f = Math.asin(a / R), cL = -t / 2 - R, cR = t / 2 + R, xe = R * Math.cos(f), m = G();
      arc(cL, 0, R, -f, f, -1, m); arc(cR, 0, R, Math.PI - f, Math.PI + f, -1, m); seg(cL + xe, -a, cR - xe, -a, m); seg(cL + xe, a, cR - xe, a, m); break; }
    case 'det': { const h = q.aw / 2; seg(0, -h, 0, h, { t: 'det', id: p.id }); seg(0, -h - 6, 0, -h, ab); seg(0, h, 0, h + 6, ab); seg(0, -h - 6, -30, -h - 6, ab); seg(-30, -h - 6, -30, h + 6, ab); seg(-30, h + 6, 0, h + 6, ab); break; }
    case 'src': { const h = q.w / 2 + 6; poly([[-26, -h], [2, -h], [2, h], [-26, h]], ab); break; }
  }
  for (const s of S) if (s.k === 's') { let nx = -(s.by - s.ay), ny = s.bx - s.ax; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; if (nx * (s.ax + s.bx) + ny * (s.ay + s.by) < 0) { nx = -nx; ny = -ny; } s.nx = nx; s.ny = ny; }
  return S;
}
// The closed outline of a glass piece as a point list (arcs sampled), in the piece's frame. Used for extrusion.
export function outline(p, nArc = 28) {
  const q = p.props, P = [];
  const arcPts = (cx, cy, r, a0, a1) => { for (let i = 0; i <= nArc; i++) { const a = a0 + (a1 - a0) * i / nArc; P.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  if (p.type === 'lens') { const R = q.R, a = 40, t = 16, f = Math.asin(a / R); arcPts(-t / 2 + R, 0, R, Math.PI - f, Math.PI + f); arcPts(t / 2 - R, 0, R, -f, f); }
  else if (p.type === 'concave') { const R = q.R, a = 40, t = 6, f = Math.asin(a / R); arcPts(-t / 2 - R, 0, R, -f, f); arcPts(t / 2 + R, 0, R, Math.PI - f, Math.PI + f); }
  else for (const g of geom(p)) P.push([g.ax, g.ay]);
  return P;
}
const BOX = [[-5, 0, W + 5, 0], [W, -5, W, H + 5], [W + 5, H, -5, H], [0, H + 5, 0, -5]].map(a => ({ k: 's', ax: a[0], ay: a[1], bx: a[2], by: a[3], nx: 0, ny: 0, m: { t: 'abs', wall: 1 } }));
export function world(pieces) {
  const out = BOX.slice();
  for (const p of pieces) {
    if (p.type === 'table') continue; const c = Math.cos(p.rot), s = Math.sin(p.rot);
    for (const g of geom(p)) {
      const o = { k: g.k, m: g.m };
      if (g.k === 's') { o.ax = p.x + c * g.ax - s * g.ay; o.ay = p.y + s * g.ax + c * g.ay; o.bx = p.x + c * g.bx - s * g.by; o.by = p.y + s * g.bx + c * g.by; o.nx = c * g.nx - s * g.ny; o.ny = s * g.nx + c * g.ny; }
      else { o.cx = p.x + c * g.cx - s * g.cy; o.cy = p.y + s * g.cx + c * g.cy; o.r = g.r; o.a0 = g.a0 + p.rot; o.a1 = g.a1 + p.rot; o.sg = g.sg; }
      out.push(o);
    }
  }
  return out;
}
function hitSeg(s, r) { const rx = s.bx - s.ax, ry = s.by - s.ay, den = r.dx * ry - r.dy * rx; if (Math.abs(den) < 1e-12) return -1; const wx = s.ax - r.x, wy = s.ay - r.y, t = (wx * ry - wy * rx) / den, u = (wx * r.dy - wy * r.dx) / den; return (t > 1e-6 && u >= 0 && u <= 1) ? t : -1; }
function hitArc(s, r) {
  const fx = r.x - s.cx, fy = r.y - s.cy, b = fx * r.dx + fy * r.dy, c = fx * fx + fy * fy - s.r * s.r, d = b * b - c; if (d < 0) return -1; const q = Math.sqrt(d);
  for (const t of [-b - q, -b + q]) if (t > 1e-6) { let a = Math.atan2(r.y + t * r.dy - s.cy, r.x + t * r.dx - s.cx) - s.a0; a = ((a % TAU) + TAU) % TAU; if (a <= s.a1 - s.a0 + 1e-9) return t; } return -1;
}

/* ======================= modulation ======================= */
// w(x) in [0,1], x in cycles. The same function drives sources and detector targets.
export function wv(m, x) {
  const fr = x - Math.floor(x);
  switch (m.wave) {
    case 'square': return fr < (m.duty ?? .5) ? 1 : 0; case 'pulse': return fr < (m.duty ?? .2) ? 1 : 0; case 'triangle': return 1 - Math.abs(2 * fr - 1); case 'saw': return fr;
    case 'bits': { const b = m.bits || '10'; return b[Math.min(b.length - 1, Math.floor(fr * b.length))] === '1' ? 1 : 0; }
    default: return .5 - .5 * Math.cos(TAU * fr);
  }
}
const mlen = m => m.kind === 'color' && m.seq ? m.seq.length : m.wave === 'bits' ? (m.bits || '10').length : 1;
export const mF = m => m.f / mlen(m);   // cycles per second; a cycle is a whole bit pattern or colour sequence
export const mPer = m => 1 / mF(m);
// light leaving source q at time t: per colour band, amplitude x Stokes vector, written to o[ch*4..ch*4+3]
export function srcState(q, t, o) {
  let a0 = 1, a1 = 1, a2 = 1, S1 = 0, S2 = 0; const m = q.mod;
  if (q.pol != null) { S1 = Math.cos(2 * q.pol * D2R); S2 = Math.sin(2 * q.pol * D2R); }
  if (m) {
    const x = t * mF(m) + (m.phase || 0);
    if (m.kind === 'color') { if (m.seq) { const L = m.seq.length, c = COLV[m.seq[((Math.floor(x * L) % L) + L) % L]] || COLV.k; a0 = c[0]; a1 = c[1]; a2 = c[2]; } else { a0 = wv(m, x); a1 = wv(m, x - 1 / 3); a2 = wv(m, x - 2 / 3); } }
    else if (m.kind === 'polar') { const g = 2 * ((m.a0 || 0) + (m.span ?? 180) * wv(m, x)) * D2R; S1 = Math.cos(g); S2 = Math.sin(g); }
    else a0 = a1 = a2 = 1 - (m.depth ?? 1) * (1 - wv(m, x));
  }
  o[0] = a0; o[1] = a0 * S1; o[2] = a0 * S2; o[3] = 0; o[4] = a1; o[5] = a1 * S1; o[6] = a1 * S2; o[7] = 0; o[8] = a2; o[9] = a2 * S1; o[10] = a2 * S2; o[11] = 0; return o;
}
// time average over one cycle
export function srcAvg(q) { const o = new Float64Array(12); if (!q.mod) return srcState(q, 0, o); const t = new Float64Array(12), P = mPer(q.mod), N = 600; for (let i = 0; i < N; i++) { srcState(q, (i + .5) / N * P, t); for (let j = 0; j < 12; j++) o[j] += t[j] / N; } return o; }
// average over the window [t-win, t], sampled
export function srcWindow(q, t, win, o, N = 48) { const s = new Float64Array(12); o.fill(0); for (let i = 0; i < N; i++) { srcState(q, t - win * (i + .5) / N, s); for (let j = 0; j < 12; j++) o[j] += s[j] / N; } return o; }
export const fmtHz = f => (Math.abs(f - Math.round(f)) < .01 ? Math.round(f) : f < 1 ? f.toFixed(2).replace(/0$/, '') : f.toFixed(1)) + ' Hz';
export function mdesc(m) {
  if (!m) return 'steady'; const F = fmtHz(m.f);
  if (m.kind === 'color') return m.seq ? m.seq.map(c => FNAME[c] || (c === 'w' ? 'white' : 'off')).join(', ') + ' steps, ' + (+m.f.toFixed(2)) + ' per s' : 'hue sweep, ' + fmtHz(mF(m));
  const w = m.wave === 'bits' ? 'bits ' + (m.bits || '10') + ' at ' + (+m.f.toFixed(2)) + ' per s' : WNAME[m.wave || 'sine'] + ' ' + F + (m.wave === 'square' || m.wave === 'pulse' ? ', ' + Math.round((m.duty ?? (m.wave === 'pulse' ? .2 : .5)) * 100) + '% on' : '');
  if (m.kind === 'polar') {
    const span = m.span ?? 180;
    if (span === 180 && m.wave === 'saw') return 'polarization turning ' + Math.round(180 * m.f) + '° per s';
    const mid = (m.a0 || 0) + span / 2;
    return 'polarization swinging ±' + (+(span / 2).toFixed(1)) + '° around ' + (Math.abs(mid) < .01 ? 'upright' : (+mid.toFixed(1)) + '°') + ', ' + w;
  }
  return w + ((m.depth ?? 1) < 1 ? ', depth ' + Math.round(m.depth * 100) + '%' : '');
}
export function wdesc(w) { return (w.loose ? 'swell' : w.wave === 'bits' ? 'bits ' + w.bits : WNAME[w.wave || 'sine']) + ' ' + fmtHz(mF(w)) + (w.wave === 'square' || w.wave === 'pulse' ? ', ' + Math.round((w.duty ?? (w.wave === 'pulse' ? .2 : .5)) * 100) + '% on' : '') + (w.ch != null ? ', ' + ['red', 'green', 'blue'][w.ch] + ' only' : '') + (w.match === 'sync' ? ', in step with the clock' : ''); }
// a waveform as an SVG path string (also usable through Path2D on a canvas)
export function glyphD(m, w, h, cyc) { let d = ''; const N = Math.max(40, Math.round(w * 3)); for (let i = 0; i <= N; i++) { const x = i / N * cyc, v = wv(m, x); d += (i ? 'L' : 'M') + (i / N * w).toFixed(1) + ' ' + (h - v * h).toFixed(1); } return d; }

/* ======================= optics ======================= */
// Each ray carries a 4x4 Mueller matrix M (row-major, starts as identity) and the index n of the medium it is in.
// The source's Stokes vector is applied only at evaluation time, so modulated polarization passes polarizers and wave plates correctly.
export const chans = q => q.mod && q.mod.kind === 'color' ? [0, 1, 2] : q.c === 'w' ? [0, 1, 2] : q.c === 'r' ? [0] : q.c === 'g' ? [1] : [2];
const I16 = () => { const M = new Float64Array(16); M[0] = M[5] = M[10] = M[15] = 1; return M; };
function emit(p, ch, si) {
  const q = p.props, N = Math.max(17, Math.min(81, Math.round(q.w * 1.1) + 9)), c = Math.cos(p.rot), s = Math.sin(p.rot), rays = [];
  const fs = q.mod && q.mod.kind === 'polar' ? null : q.pol == null ? [1, 0, 0, 0] : [1, Math.cos(2 * q.pol * D2R), Math.sin(2 * q.pol * D2R), 0];
  for (let i = 0; i < N; i++) { const ly = -q.w / 2 + q.w * i / (N - 1), lx = 4; rays.push({ x: p.x + c * lx - s * ly, y: p.y + s * lx + c * ly, dx: c, dy: s, M: I16(), n: 1 }); }
  return { ch, si, rays, base: 1 / (N - 1), fs };
}
// largest power this ray can carry: exact for a fixed source polarization, else the bound over all polarizations
const rp = (M, fs) => fs ? M[0] * fs[0] + M[1] * fs[1] + M[2] * fs[2] + M[3] * fs[3] : M[0] + Math.sqrt(M[1] * M[1] + M[2] * M[2] + M[3] * M[3]);
const mk = (X, Y, dx, dy, M, n) => { const l = Math.hypot(dx, dy); dx /= l; dy /= l; return { x: X + dx * 1e-3, y: Y + dy * 1e-3, dx, dy, M, n }; };
function mx(K, M) { const o = new Float64Array(16); for (let i = 0; i < 4; i++) { const a = K[i * 4], b = K[i * 4 + 1], c = K[i * 4 + 2], d = K[i * 4 + 3]; for (let j = 0; j < 4; j++) o[i * 4 + j] = a * M[j] + b * M[4 + j] + c * M[8 + j] + d * M[12 + j]; } return o; }
const msc = (M, k) => { const o = new Float64Array(16); for (let j = 0; j < 16; j++) o[j] = M[j] * k; return o; };
const KMIR = [RM, 0, 0, 0, 0, RM, 0, 0, 0, 0, -RM, 0, 0, 0, 0, -RM];
const splK = R => [R, 0, 0, 0, 0, R, 0, 0, 0, 0, -R, 0, 0, 0, 0, -R];
function polK(ax) { const c = Math.cos(2 * ax * D2R), s = Math.sin(2 * ax * D2R); return [.5, .5 * c, .5 * s, 0, .5 * c, .5 * c * c, .5 * c * s, 0, .5 * s, .5 * c * s, .5 * s * s, 0, 0, 0, 0, 0]; }
function hwpK(ax) { const c = Math.cos(4 * ax * D2R), s = Math.sin(4 * ax * D2R); return [1, 0, 0, 0, 0, c, s, 0, 0, s, -c, 0, 0, 0, 0, -1]; }
const fresK = (A, B, X) => [.5 * (A + B), .5 * (A - B), 0, 0, .5 * (A - B), .5 * (A + B), 0, 0, 0, 0, X, 0, 0, 0, 0, X];
// share of the arriving light that a surface absorbs or scatters, for glow spots
function spotK(m, ch) { switch (m.t) { case 'abs': return 1; case 'det': return .5; case 'mirror': case 'split': return .1; case 'filter': return .7 * (1 - m.tr[ch]); case 'polar': return .25; case 'wave': return .04; case 'glass': return .035; } return 0; }

// Trace every source. rec: also record tubes, spots and rays for drawing.
// out.tubes: TS floats per tube: si, ch, x0,y0, x1,y1 (start edge), X0,Y0, X1,Y1 (end edge), base, 0, 0, r0..r3 (mean Mueller row 0)
// out.spots: 10 floats per spot: si, ch, x, y, r0, r1, r2 (power row, base included, times spot share), width, surface code, 0
export function solve(pieces, opts = {}) {
  const rec = opts.rec !== false;
  const surfs = world(pieces), out = { tubes: [], lines: [], spots: [], det: {}, inc: {}, rec, rays: !!opts.rays, srcs: [], avg: [], REF: 1 };
  for (const p of pieces) if (p.type === 'det') out.det[p.id] = { h: new Map(), lo: 1e9, hi: -1e9 };
  let REF = 0; for (const p of pieces) if (p.type === 'src') REF += chans(p.props).length; out.REF = REF || 1;
  for (const p of pieces) if (p.type === 'src') { const si = out.srcs.length; out.srcs.push(p); out.avg.push(srcAvg(p.props)); for (const ch of chans(p.props)) trace(emit(p, ch, si), surfs, out, 0); }
  for (const id in out.det) { const d = out.det[id]; d.hits = [...d.h.values()]; delete d.h; }
  return out;
}
function tube(out, g, ra, rb, X0, Y0, X1, Y1) {
  const P = g.base * (rp(ra.M, g.fs) + rp(rb.M, g.fs)) / 2; if (P <= 1e-6) return;
  out.tubes.push(g.si, g.ch, ra.x, ra.y, rb.x, rb.y, X0, Y0, X1, Y1, g.base, 0, 0, (ra.M[0] + rb.M[0]) / 2, (ra.M[1] + rb.M[1]) / 2, (ra.M[2] + rb.M[2]) / 2, (ra.M[3] + rb.M[3]) / 2);
}
function trace(g, surfs, out, depth) {
  const R = g.rays, n = R.length; if (n < 1 || depth > 30 || out.tubes.length > TS * 40000) return;
  let pw = 0; for (const r of R) pw += rp(r.M, g.fs); if (pw * g.base < 0.002) return;
  const hs = new Int32Array(n), ht = new Float64Array(n);
  for (let i = 0; i < n; i++) { const r = R[i]; let bt = 1e12, bs = -1; for (let j = 0; j < surfs.length; j++) { const s = surfs[j], t = s.k === 's' ? hitSeg(s, r) : hitArc(s, r); if (t > 0 && t < bt) { bt = t; bs = j; } } hs[i] = bs; ht[i] = bt; }
  if (out.rec) for (let i = 0; i < n - 1; i++) if (hs[i] !== hs[i + 1] && hs[i] >= 0 && hs[i + 1] >= 0) { const r0 = R[i], r1 = R[i + 1], tm = Math.min(ht[i], ht[i + 1]); tube(out, g, r0, r1, r0.x + r0.dx * tm, r0.y + r0.dy * tm, r1.x + r1.dx * tm, r1.y + r1.dy * tm); }
  let a = 0; for (let i = 1; i <= n; i++) if (i === n || hs[i] !== hs[a]) { if (hs[a] >= 0) run(g, a, i, surfs[hs[a]], ht, surfs, out, depth); a = i; }
}
function run(g, a, b, s, ht, surfs, out, depth) {
  const m = s.m, R = g.rays, ch = g.ch, lam = LAM[ch], hx = [], hy = [];
  for (let i = a; i < b; i++) { const r = R[i]; hx.push(r.x + r.dx * ht[i]); hy.push(r.y + r.dy * ht[i]); }
  if (out.rec) {
    for (let i = a; i < b - 1; i++) { const k = i - a; tube(out, g, R[i], R[i + 1], hx[k], hy[k], hx[k + 1], hy[k + 1]); }
    if (out.rays) for (let i = a; i < b; i++) out.lines.push(ch, R[i].x, R[i].y, hx[i - a], hy[i - a], rp(R[i].M, g.fs));
    // glow spot where this run of rays lands
    const sk = spotK(m, ch);
    if (sk > 0 && b - a >= 2) {
      let r0 = 0, r1 = 0, r2 = 0, cx = 0, cy = 0, pw = 0;
      for (let i = a; i < b - 1; i++) { const k = i - a, A = R[i].M, B = R[i + 1].M, P = g.base * (rp(A, g.fs) + rp(B, g.fs)) / 2; r0 += g.base * (A[0] + B[0]) / 2; r1 += g.base * (A[1] + B[1]) / 2; r2 += g.base * (A[2] + B[2]) / 2; cx += P * (hx[k] + hx[k + 1]) / 2; cy += P * (hy[k] + hy[k + 1]) / 2; pw += P; }
      if (pw > 2e-3) out.spots.push(g.si, ch, cx / pw, cy / pw, r0 * sk, r1 * sk, r2 * sk, Math.hypot(hx[b - a - 1] - hx[0], hy[b - a - 1] - hy[0]), m.t === 'abs' ? (m.wall ? 1 : 2) : m.t === 'det' ? 3 : 4, 0);
    }
  }
  if (m.t === 'abs') return;
  if (m.t === 'det') {
    const d = out.det[m.id], ex = s.bx - s.ax, ey = s.by - s.ay, Ln = Math.hypot(ex, ey);
    for (let i = a; i < b - 1; i++) {
      const k = i - a, ra = R[i], rb = R[i + 1], P = g.base * (rp(ra.M, g.fs) + rp(rb.M, g.fs)) / 2;
      // light is instantaneous, so all hits from one source and band merge into one matrix
      const key = g.si * 3 + ch; let h = d.h.get(key); if (!h) { h = { si: g.si, ch, M: new Float64Array(16) }; d.h.set(key, h); }
      for (let j = 0; j < 16; j++) h.M[j] += g.base * (ra.M[j] + rb.M[j]) / 2;
      if (P > 2e-4) for (const kk of [k, k + 1]) { const u = ((hx[kk] - s.ax) * ex + (hy[kk] - s.ay) * ey) / Ln; if (u < d.lo) d.lo = u; if (u > d.hi) d.hi = u; }
    }
    return;
  }
  const refl = [], tran = []; if (m.t === 'polar') m.K = polK(m.ax); if (m.t === 'wave') m.K = hwpK(m.ax);
  for (let i = a; i < b; i++) {
    const r = R[i], k = i - a, X = hx[k], Y = hy[k], M = r.M;
    let nx, ny; if (s.k === 's') { nx = s.nx; ny = s.ny; } else { nx = s.sg * (X - s.cx) / s.r; ny = s.sg * (Y - s.cy) / s.r; }
    const ent = r.dx * nx + r.dy * ny < 0; if (!ent) { nx = -nx; ny = -ny; }
    const ci = Math.min(1, -(r.dx * nx + r.dy * ny)), rdx = r.dx + 2 * ci * nx, rdy = r.dy + 2 * ci * ny;
    switch (m.t) {
      case 'mirror': refl.push(mk(X, Y, rdx, rdy, mx(KMIR, M), r.n)); break;
      case 'split': refl.push(mk(X, Y, rdx, rdy, mx(splK(m.R), M), r.n)); tran.push(mk(X, Y, r.dx, r.dy, msc(M, 1 - m.R), r.n)); break;
      case 'filter': tran.push(mk(X, Y, r.dx, r.dy, msc(M, m.tr[ch]), r.n)); break;
      case 'polar': case 'wave': tran.push(mk(X, Y, r.dx, r.dy, mx(m.K, M), r.n)); break;
      case 'glass': {
        const ng = m.A + m.B / (lam * lam), n1 = ent ? 1 : ng, n2 = ent ? ng : 1, eta = n1 / n2, kk = 1 - eta * eta * (1 - ci * ci);
        if (ent) { const P = rp(M, g.fs) * g.base, o = out.inc[m.pid]; if (!o || P > o.p) out.inc[m.pid] = { p: P, deg: Math.acos(ci) / D2R, n: ng }; }
        if (kk < 0) {
          const sn2 = 1 - ci * ci, rel = n2 / n1, root = Math.sqrt(Math.max(0, sn2 - rel * rel)), ds = 2 * Math.atan2(root, ci), dp = 2 * Math.atan2(root, rel * rel * ci), dl = dp - ds, c = Math.cos(dl), sd = Math.sin(dl);
          refl.push(mk(X, Y, rdx, rdy, mx([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, c, sd, 0, 0, -sd, c], M), n1)); tran.push(null);
        } else {
          const ct = Math.sqrt(kk), tdx = eta * r.dx + (eta * ci - ct) * nx, tdy = eta * r.dy + (eta * ci - ct) * ny,
            rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct), rpp = (n2 * ci - n1 * ct) / (n2 * ci + n1 * ct), Rs = rs * rs, Rp = rpp * rpp, Ts = 1 - Rs, Tp = 1 - Rp, st = Math.sqrt(Ts * Tp);
          refl.push(mk(X, Y, rdx, rdy, mx(fresK(Rs, Rp, rs * rpp), M), n1));
          tran.push(mk(X, Y, tdx, tdy, mx(fresK(Ts, Tp, st), M), n2));
        }
        break;
      }
    }
  }
  if (refl.length) trace({ ch, si: g.si, base: g.base, fs: g.fs, rays: refl }, surfs, out, depth + 1);
  let cur = []; for (const r of tran.concat([null])) { if (r) cur.push(r); else { if (cur.length) trace({ ch, si: g.si, base: g.base, fs: g.fs, rays: cur }, surfs, out, depth + 1); cur = []; } }
}

/* ======================= detectors ======================= */
// time-averaged reading (each source's own cycle average), used by colour, intensity, polarization and width dials
export function measure(p, o) {
  const d = o && o.det[p.id]; if (!d) return null; const P = [0, 0, 0], S = [0, 0, 0, 0];
  for (const h of d.hits) { const A = o.avg[h.si], c = h.ch * 4, M = h.M; for (let i = 0; i < 4; i++) { const v = M[i * 4] * A[c] + M[i * 4 + 1] * A[c + 1] + M[i * 4 + 2] * A[c + 2] + M[i * 4 + 3] * A[c + 3]; S[i] += v; if (!i) P[h.ch] += v; } }
  const tot = P[0] + P[1] + P[2], dop = S[0] > 1e-9 ? Math.min(1, Math.hypot(S[1], S[2], S[3]) / S[0]) : 0;
  let ang = .5 * Math.atan2(S[2], S[1]) / D2R; if (ang < 0) ang += 180;
  return { I: tot / o.REF, P: P.map(v => v / o.REF), dop, ang, width: d.hi > d.lo ? d.hi - d.lo : 0, circ: S[0] > 1e-9 ? S[3] / S[0] : 0 };
}
// instantaneous reading at time t (light is instantaneous: no path delays)
const STT = new Float64Array(12);
export function detAt(d, o, t, P, S) {
  P[0] = P[1] = P[2] = 0; S[0] = S[1] = S[2] = S[3] = 0;
  for (const h of d.hits) {
    srcState(o.srcs[h.si].props, t, STT); const c = h.ch * 4, M = h.M, x0 = STT[c], x1 = STT[c + 1], x2 = STT[c + 2], x3 = STT[c + 3];
    for (let i = 0; i < 4; i++) { const v = M[i * 4] * x0 + M[i * 4 + 1] * x1 + M[i * 4 + 2] * x2 + M[i * 4 + 3] * x3; S[i] += v; if (!i) P[h.ch] += v; }
  }
}
const CNAMES = [['red', [1, 0, 0]], ['green', [0, 1, 0]], ['blue', [0, 0, 1]], ['yellow', [1, 1, 0]], ['cyan', [0, 1, 1]], ['magenta', [1, 0, 1]], ['white', [1, 1, 1]]];
export const cosv = (a, b) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], n = Math.hypot(...a) * Math.hypot(...b); return n ? d / n : 0; };
export const cname = v => { if (v[0] + v[1] + v[2] < 1e-6) return 'none'; let best = '', bv = -1; for (const [n, c] of CNAMES) { const k = cosv(v, c); if (k > bv) { bv = k; best = n; } } return best; };
export const pct = x => (x * 100 < 10 ? (x * 100).toFixed(1) : Math.round(x * 100)) + '%';
export const NBIN = 48;
function tpl(w) { const T = new Float64Array(1024); for (let i = 0; i < 1024; i++) T[i] = wv(w, (i + .5) / 1024); return T; }
export const tplB = w => { const T = tpl(w), o = new Float64Array(NBIN); for (let i = 0; i < 1024; i++) o[(i * NBIN / 1024) | 0] += T[i] * NBIN / 1024; return o; };
// 3-sample median removes one- or two-frame glitches from sweeping beams
export function med3(x) { const o = new Float64Array(x.length); for (let i = 0; i < x.length; i++) { const a = x[Math.max(0, i - 1)], b = x[i], c = x[Math.min(x.length - 1, i + 1)]; o[i] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c)); } return o; }
export function prc(x, q) { const y = Float64Array.from(x).sort(); return y[Math.min(y.length - 1, Math.max(0, Math.round(q * (y.length - 1))))]; }
// fold samples x (taken at ticks t0, t0+1, ...) into phase bins at F cycles per second
export function fold(x, t0, F, ph) {
  const s = new Float64Array(NBIN), c = new Float64Array(NBIN); for (let i = 0; i < x.length; i++) { let u = ((t0 + i) / SR * F + ph) % 1; if (u < 0) u += 1; const b = Math.min(NBIN - 1, (u * NBIN) | 0); s[b] += x[i]; c[b]++; }
  for (let b = 0; b < NBIN; b++) s[b] = c[b] ? s[b] / c[b] : NaN;
  for (let b = 0; b < NBIN; b++) if (isNaN(s[b])) { let k = 1; while (k < NBIN && isNaN(s[(b + k) % NBIN]) && isNaN(s[(b - k + NBIN) % NBIN])) k++; const l = s[(b - k + NBIN) % NBIN], r = s[(b + k) % NBIN]; s[b] = isNaN(l) ? r : isNaN(r) ? l : (l + r) / 2; }
  return s;
}
const vari = a => { let m = 0; for (const v of a) m += v; m /= a.length; let q = 0; for (const v of a) q += (v - m) ** 2; return q / a.length; };
// best circular alignment of profile P with template bins T: correlation r and shift (bins)
export function align(P, T) {
  const n = NBIN; let mp = 0, mt = 0; for (let i = 0; i < n; i++) { mp += P[i]; mt += T[i]; } mp /= n; mt /= n; let np = 0, nt = 0; for (let i = 0; i < n; i++) { np += (P[i] - mp) ** 2; nt += (T[i] - mt) ** 2; }
  const d = Math.sqrt(np * nt); let best = -2, sh = 0; if (d < 1e-12) return { r: 0, sh: 0 }; for (let k = 0; k < n; k++) { let c = 0; for (let i = 0; i < n; i++) c += (P[i] - mp) * (T[(i + k) % n] - mt); if (c > best) { best = c; sh = k; } } return { r: best / d, sh };
}
const midShare = P => { let lo = 1e9, hi = -1e9; for (const v of P) { if (v < lo) lo = v; if (v > hi) hi = v; } const a = lo + .25 * (hi - lo), b = lo + .75 * (hi - lo); let k = 0; for (const v of P) if (v > a && v < b) k++; return k / P.length; };
const hiShare = (P, th) => { let k = 0; for (const v of P) if (v > th) k++; return k / P.length; };
const clampW = P => Math.min(6, Math.max(2, 3 * P));
// the judge: fold-and-correlate. Each goal returns pass / fail; met-ness has hysteresis in judgeAll
export function judgeWave(w, x, t0) {
  const r = {}, F = mF(w), ph = w.phase || 0, T = tplB(w); r.mean = x.reduce((a, b) => a + b, 0) / x.length; if (r.mean < .004) return { ...r, dark: 1, pass: 0, fail: 1, why: 'no light' };
  const lo = prc(x, .05), hi = prc(x, .95); r.m = (hi - lo) / (hi + lo || 1); r.lo = lo; r.hi = hi;
  let bv = -1, bf = F; if (w.match === 'sync') bf = F; else for (let k = -40; k <= 40; k++) { const f = F * (1 + .005 * k), v = vari(fold(x, t0, f, 0)); if (v > bv) { bv = v; bf = f; } }
  r.f = bf; r.ferr = bf / F - 1; const P = fold(x, t0, bf, w.match === 'sync' ? ph : 0); r.fid = vari(P) / (vari(x) || 1); const al = align(P, T); r.r = al.r; r.sh = al.sh;
  r.sharp = midShare(P); r.sharpT = midShare(T); r.duty = hiShare(P, (hi + lo) / 2); r.dutyT = hiShare(T, .5); r.perr = w.match === 'sync' ? ((al.sh / NBIN + .5) % 1) - .5 : 0;
  // loose goals ask only for a rhythm at a rate (any smooth swell): edge sharpness and duty are not judged
  const dS = w.loose ? 0 : Math.abs(r.sharp - r.sharpT), dD = w.loose ? 0 : Math.abs(r.duty - r.dutyT), pe = Math.abs(r.perr), fe = Math.abs(r.ferr);
  r.pass = r.m >= .5 && r.fid >= .8 && fe <= .05 && r.r >= .92 && dS <= .12 && dD <= .08 && pe <= .1;
  r.fail = r.m < .4 || r.fid < .7 || fe > .08 || r.r < .85 || dS > .18 || dD > .12 || pe > .15;
  r.fl = bf; let oth = null; if (r.m >= .05 && r.fid < .3) { oth = otherRate(x, t0); if (oth.f) r.fl = oth.f; }
  r.why = r.m < .5 ? (r.m < .05 ? 'steady' : 'too faint a flicker') : r.fid < .8 ? (oth ? oth.txt : 'mixed rhythms') : fe > .05 ? fmtHz(bf) : r.r < .92 ? 'shape ' + Math.round(r.r * 100) + '%' : dS > .12 ? (r.sharp > r.sharpT ? 'too smooth' : 'too sharp') : dD > .08 ? Math.round(r.duty * 100) + '% on' : pe > .1 ? Math.abs(r.perr).toFixed(2) + ' cycle ' + (r.perr > 0 ? 'early' : 'late') : Math.round(r.r * 100) + '% match';
  return r;
}
// when the light repeats at some other rate, name it (highest rate that explains most of the flicker)
function otherRate(x, t0) { const v = vari(x) || 1; for (let f = 4; f >= .25; f /= 1.02) { if (vari(fold(x, t0, f, 0)) / v >= .85) { let bf = f, bv = 0; for (let k = -20; k <= 20; k++) { const g = f * (1 + .005 * k), q = vari(fold(x, t0, g, 0)); if (q > bv) { bv = q; bf = g; } } return { f: bf, txt: 'repeats at ' + fmtHz(bf) }; } } return { f: 0, txt: 'no clear rhythm' }; }
export function judgeSteady(x) { const r = {}; r.mean = x.reduce((a, b) => a + b, 0) / x.length; const lo = prc(x, .05), hi = prc(x, .95); r.m = (hi - lo) / (hi + lo || 1); r.pass = r.mean >= .01 && r.m <= .1; r.fail = r.mean < .005 || r.m > .15; r.why = r.mean < .005 ? 'no light' : 'depth ' + pct(r.m); return r; }
export function judgePulse(x, lim) {
  let e = 0, on = x[0] > .05, first = -1, lastE = -1; for (let i = 1; i < x.length; i++) { if (!on && x[i] > .05) { on = true; e++; if (first < 0) first = i; lastE = i; } else if (on && x[i] < .03) on = false; }
  const rate = e > 1 ? (e - 1) / ((lastE - first) / SR) : e / (x.length / SR), [lo, hi] = lim; return { rate, pass: rate >= lo && rate <= hi, fail: rate < lo - .15 || rate > hi + .15, why: rate.toFixed(1) + ' per s' };
}
export const rbOK = p => p.rb && p.rb.a instanceof Float32Array;

/* ======================= simulation state ======================= */
const PS = new Float64Array(3), SS = new Float64Array(4);
export class Sim {
  constructor() {
    this.opts = { snap: false, rays: false, calm: false };
    this.lvl = null; this.pieces = []; this.nid = 1; this.OUT = null; this.dirty = true;
    this.simT = 0; this.tk = 0; this.editTk = 0; this.lastSig = ''; this.lvlPer = 1; this.manual = false;
    this.held = null;        // the piece the player is holding (a held turntable doesn't spin by itself)
    this.outVersion = 0;     // increases with every recorded solve
    this.levelVersion = 0;   // increases with every level load
  }
  mkPiece(t, extra) { return { id: this.nid++, type: t.type, x: t.x ?? 500, y: t.y ?? 320, rot: (t.rot || 0), props: JSON.parse(JSON.stringify({ ...DEF[t.type], ...(t.props || {}) })), fixed: !t.free && t.fixed !== false, tray: extra?.tray ?? null }; }
  load(id) {
    const lvl = this.lvl = LEVELS.find(l => l.id === id) || LEVELS[0];
    this.nid = 1; this.simT = 0; this.tk = 0; this.editTk = 0; this.lastSig = ''; this.held = null;
    this.pieces = lvl.fixed.map(f => this.mkPiece(f)); this.lvlPer = this.levelPer();
    if (lvl.place === 'spectrum') this.placeSpectrum();
    lvl.tray.forEach((t, i) => t.idx = i);
    for (const p of this.pieces) if (p.type === 'table') p.vel = 0;
    this.dirty = true; this.levelVersion++;
    this.sync();
  }
  // put the three detectors where the solution's colours land on the near wall (computed by the solver itself)
  placeSpectrum() {
    const lvl = this.lvl, dets = this.pieces.filter(p => p.type === 'det'); dets.forEach(d => { d.x = -500; d.y = -500; });
    const pr = this.mkPiece({ type: 'prism', ...lvl.sol[0], rot: lvl.sol[0].rot * D2R, props: { A: 1.6, B: .03 } }); this.pieces.push(pr);
    const surfs = world(this.pieces), src = this.pieces.find(p => p.type === 'src');
    dets.forEach((d, ch) => {
      const out = { tubes: [], lines: [], spots: [], det: {}, inc: {}, rec: true, srcs: [src] }; trace(emit(src, ch, 0), surfs, out, 0);
      let sx = 0, sw = 0; const T = out.tubes;
      for (let i = 0; i < T.length; i += TS) { if (T[i + 7] > H - 1 && T[i + 9] > H - 1) { const Y = H - 34, xa = T[i + 6] - (T[i + 7] - Y) * (T[i + 6] - T[i + 2]) / (T[i + 7] - T[i + 3]), xb = T[i + 8] - (T[i + 9] - Y) * (T[i + 8] - T[i + 4]) / (T[i + 9] - T[i + 5]); const wt = (T[i + 10] * T[i + 13]) ** 4; sx += (xa + xb) / 2 * wt; sw += wt; } }
      d.x = sw ? sx / sw : 600 + ch * 40; d.y = H - 34;
    });
    this.pieces.splice(this.pieces.indexOf(pr), 1);
  }
  showSolution() {
    const lvl = this.lvl; if (!lvl.sol) return; this.pieces = this.pieces.filter(p => p.fixed);
    for (const s of lvl.sol) {
      const ti = lvl.tray.find(t => t.type === s.type && (!t.props || !s.props || JSON.stringify(t.props.c) === JSON.stringify(s.props.c)));
      const p = this.mkPiece({ ...s, rot: s.rot * D2R, props: { ...(ti?.props || {}), ...(s.props || {}) } }, { tray: ti ? ti.idx : null }); p.fixed = false; this.pieces.push(p); this.attach(p);
    }
    if (lvl.solSpin) { const t = this.pieces.find(p => p.type === 'table'); if (t) t.vel = lvl.solSpin; }
    this.dirty = true;
  }
  attach(p) { p.on = null; for (const t of this.pieces) if (t.type === 'table' && Math.hypot(p.x - t.x, p.y - t.y) < t.props.r - 10) { p.on = t.id; const c = Math.cos(-t.rot), s = Math.sin(-t.rot), dx = p.x - t.x, dy = p.y - t.y; p.lx = c * dx - s * dy; p.ly = s * dx + c * dy; p.lrot = p.rot - t.rot; } }
  follow() { for (const p of this.pieces) if (p.on) { const t = this.pieces.find(q => q.id === p.on); if (!t) continue; const c = Math.cos(t.rot), s = Math.sin(t.rot); p.x = t.x + c * p.lx - s * p.ly; p.y = t.y + s * p.lx + c * p.ly; p.rot = t.rot + p.lrot; } }
  setRot(p, r) { p.rot = r; if (p.on) { const t = this.pieces.find(q => q.id === p.on); if (t) p.lrot = r - t.rot; } }
  trayLeft(t) { return t.n === Infinity ? Infinity : t.n - this.pieces.filter(p => p.tray === t.idx).length; }
  inZone(x, y) { return (this.lvl.zones || []).some(z => x > z[0] && x < z[2] && y > z[1] && y < z[3]); }
  levelPer() { let P = 0; for (const p of this.pieces) if (p.type === 'src' && p.props.mod) P = Math.max(P, mPer(p.props.mod)); return P; }
  spinning() { return this.pieces.some(p => p.type === 'table' && p.vel && this.held !== p); }
  onSpin(p) { if (!p.on) return false; const t = this.pieces.find(q => q.id === p.on); return !!(t && t.vel); }
  animated() { return this.spinning() || this.pieces.some(p => p.type === 'src' && p.props.mod); }
  geoSig() { return JSON.stringify(this.pieces.map(p => p.type === 'table' || this.onSpin(p) ? p.id : [p.id, p.type, +p.x.toFixed(2), +p.y.toFixed(2), +p.rot.toFixed(4), p.props])); }
  solve(rec) { const o = solve(this.pieces, { rec, rays: this.opts.rays }); if (rec) this.outVersion++; return o; }
  // re-solve when something changed; a real edit resets the judges
  sync() {
    if (!this.dirty) return false; this.follow(); const sig = this.geoSig();
    if (sig !== this.lastSig) { this.lastSig = sig; this.editTk = this.tk; this.lvlPer = this.levelPer(); for (const p of this.pieces) if (p.type === 'det') p.tm = {}; }
    this.OUT = this.solve(true); this.dirty = false; return true;
  }
  // advance simulated time in fixed detector ticks (SR per second); returns true if spinning moved the geometry
  advance(dt) {
    this.sync(); const spin = this.spinning(), t1 = this.simT + dt; let o = this.OUT, moved = false;
    while (this.tk / SR <= t1) {
      const t = this.tk / SR, ds = this.pieces.filter(p => p.type === 'det');
      for (const p of ds) if (!rbOK(p)) p.rb = { a: new Float32Array(NB * 6), k0: this.tk };
      const acc = ds.map(() => new Float64Array(6)), ns = spin ? SUB : 1;
      for (let k = 0; k < ns; k++) {
        if (spin) { for (const p of this.pieces) if (p.type === 'table' && p.vel && this.held !== p) p.rot += p.vel / (SR * SUB); this.follow(); o = this.solve(false); moved = true; }
        ds.forEach((p, i) => { const d = o && o.det[p.id]; if (!d) return; detAt(d, o, t - (ns - 1 - k) / (SR * ns), PS, SS); const a = acc[i]; a[0] += PS[0]; a[1] += PS[1]; a[2] += PS[2]; a[3] += SS[1]; a[4] += SS[2]; a[5] += SS[3]; });
      }
      const REF = (o && o.REF) || 1;
      ds.forEach((p, i) => { const b = (this.tk % NB) * 6, a = acc[i]; for (let j = 0; j < 6; j++) p.rb.a[b + j] = a[j] / (ns * REF); });
      this.tk++; if (this.tk % 12 === 0) for (const p of ds) this.judgeAll(p, 12 / SR);
    }
    this.simT = t1; if (moved) { this.follow(); this.OUT = this.solve(true); } return moved;
  }
  // last N samples of one band (ch) or the total (ch null)
  series(p, N, ch) { const x = new Float64Array(N), a = p.rb.a; for (let i = 0; i < N; i++) { const k = (((this.tk - N + i) % NB) + NB) % NB * 6; x[i] = ch == null ? a[k] + a[k + 1] + a[k + 2] : a[k + ch]; } return x; }
  have(p) { return rbOK(p) ? Math.min(NB, this.tk - p.rb.k0) : 0; }
  judgeAll(p, dt) {
    const sp = p.props.spec || {}; if (!rbOK(p)) return; const tm = p.tm || (p.tm = {});
    const start = Math.max(this.editTk, p.rb.k0), av = Math.max(0, Math.min(NB, this.tk - start)), lp = this.lvlPer || .7;
    const goals = []; if (sp.wave) goals.push(['wave', clampW(mPer(sp.wave)), mPer(sp.wave)]); if (sp.steady) goals.push(['steady', clampW(lp), lp]); if (sp.pulse) goals.push(['pulse', 3, 0]);
    for (const [g, Wd, per] of goals) {
      const need = g === 'pulse' ? SR : Math.round(Wd * SR), st = tm[g] || (tm[g] = { met: false, passT: 0, failT: 0 });
      if (av < need) { st.wait = av / need; st.passT = 0; st.failT = 0; st.hold = Math.max(1.5, 2 * per); continue; }
      const N = g === 'pulse' ? Math.min(av, 3 * SR) : need, x = med3(this.series(p, N, g === 'wave' ? sp.wave.ch : null)), r = g === 'wave' ? judgeWave(sp.wave, x, this.tk - N) : g === 'steady' ? judgeSteady(x) : judgePulse(x, sp.pulse);
      st.wait = null; st.r = r; st.hold = Math.max(1.5, 2 * (g === 'pulse' ? (r.rate > 0 ? 1 / r.rate : 1) : per));
      st.passT = r.pass ? st.passT + dt : 0; st.failT = r.fail ? st.failT + dt : 0;
      if (!st.met && st.passT >= st.hold) st.met = true; if (st.met && st.failT >= .5) { st.met = false; st.passT = 0; }
    }
  }
  measure(p) { return measure(p, this.OUT); }
  checks(p, m) {
    const sp = p.props.spec || {}, out = []; if (m === undefined) m = this.measure(p); if (!m) return out; const tm = p.tm || {};
    if (sp.rgb) { const c = cosv(m.P, sp.rgb); out.push({ k: 'Colour', key: 'c', want: cname(sp.rgb), got: cname(m.P), ok: c > .93 && m.I > .005 }); }
    if (sp.min != null || sp.max != null) { const lo = sp.min ?? 0, hi = sp.max ?? 1, mod = this.pieces.some(q => q.type === 'src' && q.props.mod); out.push({ k: mod ? 'Mean intensity' : 'Intensity', key: 'i', want: (sp.max != null ? pct(lo) + '–' + pct(hi) : '≥ ' + pct(lo)), got: pct(m.I), ok: m.I >= lo && m.I <= hi }); }
    if (sp.pol) { let df = Math.abs(m.ang - sp.pol.ang) % 180; df = Math.min(df, 180 - df); out.push({ k: 'Polarization', key: 'p', want: (sp.pol.ang === 0 ? 'upright' : sp.pol.ang + '°') + ', ≥' + Math.round(sp.pol.dop * 100) + '% pure', got: (m.I > .001 ? Math.round(m.ang) + '°, ' + Math.round(m.dop * 100) + '%' : 'no light'), ok: m.I > .001 && df <= sp.pol.tol && m.dop >= sp.pol.dop }); }
    if (sp.width) out.push({ k: 'Width', key: 'd', want: sp.width[0] + '–' + sp.width[1] + ' mm', got: m.width.toFixed(0) + ' mm', ok: m.width >= sp.width[0] && m.width <= sp.width[1] });
    if (sp.pulse) out.push({ k: 'Pulse rate', key: 't', want: sp.pulse[0] + '–' + sp.pulse[1] + ' per s', st: tm.pulse, ok: !!tm.pulse?.met });
    if (sp.wave) out.push({ k: 'Rhythm', key: 'w', want: wdesc(sp.wave), st: tm.wave, ok: !!tm.wave?.met });
    if (sp.steady) out.push({ k: 'Steady', key: 's', want: 'flicker depth ≤ 10%', st: tm.steady, ok: !!tm.steady?.met });
    return out;
  }
  isMet(p) { const cs = this.checks(p); return cs.length > 0 && cs.every(c => c.ok); }
  // timing goals carry their own hold (see judgeAll), so the level is solved as soon as every detector is met
  isSolved() { if (!this.lvl || this.lvl.sandbox) return false; const ds = this.pieces.filter(p => p.type === 'det'); return ds.length > 0 && ds.every(p => this.isMet(p)); }
  // detector glow follows intensity averaged over the last 0.75 s, so it never pulses at the modulation rate
  glow(p) { const m = this.measure(p); if (!rbOK(p) || this.tk - p.rb.k0 < 2) return { I: m ? m.I : 0, P: m ? m.P : [0, 0, 0] }; const N = Math.min(90, this.tk - p.rb.k0), a = p.rb.a, P = [0, 0, 0]; for (let i = 1; i <= N; i++) { const k = (((this.tk - i) % NB) + NB) % NB * 6; P[0] += a[k] / N; P[1] += a[k + 1] / N; P[2] += a[k + 2] / N; } return { I: P[0] + P[1] + P[2], P }; }
}
