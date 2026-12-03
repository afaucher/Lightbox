// Lightbox entry point: starts the solver and panels at once, then loads the Three.js view.
import { Sim, LEVELS, SR } from './solver.js';
import { UI } from './ui.js';

// Link to the design notes page. Leave empty to hide the "Design notes" link in the top bar.
const DESIGN_URL = 'https://claude.ai/artifact/SW6Dhugd18s3964h1c8hZV';

window.__lbBooted = true;
const $ = id => document.getElementById(id);
if (DESIGN_URL) { const a = $('design'); a.href = DESIGN_URL; a.hidden = false; }

const sim = new Sim();
sim.opts.calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ui = new UI(sim);
ui.loadLevel('sandbox');

let scene = null, last = performance.now(), hotUntil = 0, hotN = 0, visSig = '';
const frameMs = [];
// what the 3D picture depends on besides geometry: selection, detector bulbs
const sig = () => (ui.sel ? ui.sel.id : '-') + '|' + sim.pieces.filter(p => p.type === 'det').map(p => sim.isMet(p) ? 1 : 0).join('') + '|' + sim.opts.calm + '|' + sim.opts.rays;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const t0 = performance.now();
  if (!sim.manual) {
    sim.sync(); sim.advance(dt); ui.tick();
    if (scene) {
      const s = sig(); if (s !== visSig) { visSig = s; scene.needsRender = true; }
      const changed = scene.needsRender || sim.outVersion !== scene.outVersion || sim.levelVersion !== scene.levelVersion || !!ui.drag || !!scene.camAnim;
      if (changed || sim.animated() || now < hotUntil || hotN > 0) { scene.render(sim, ui); hotN--; }
      if (changed) { hotUntil = performance.now() + 1200; hotN = 4; }   // keep drawing briefly (time and frames) so averaged glows settle
    }
  } else if (scene && (scene.needsRender || scene.camAnim)) { ui.tick(); scene.render(sim, ui); }
  frameMs.push(performance.now() - t0); if (frameMs.length > 240) frameMs.shift();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// deterministic test step: advance simulated time without rAF (detector sampling included), then draw once
function step(dt = 1 / 60, n = 1) { sim.manual = true; for (let i = 0; i < n; i++) sim.advance(dt); sim.sync(); ui.tick(); if (scene) scene.render(sim, ui); return { t: sim.simT, solved: sim.isSolved() }; }
const detBy = k => sim.pieces.find(p => p.type === 'det' && (p.id === k || p.props.label === k));
window.__lb = {
  load: id => ui.loadLevel(id), showSolution: () => ui.showSolution(), step, isSolved: () => sim.isSolved(),
  measure: p => sim.measure(p), checks: p => sim.checks(p), get pieces() { return sim.pieces; }, get out() { return sim.OUT; },
  get t() { return sim.simT; }, get level() { return sim.lvl.id; }, levels: LEVELS.map(l => l.id), opts: sim.opts, sim, ui,
  get scene() { return scene; }, sceneInfo: () => scene ? scene.info() : null,
  realtime() { sim.manual = false; last = performance.now(); }, setDirty() { ui.touch(); }, render() { if (scene) scene.render(sim, ui); },
  // the live scope's data: the last `secs` seconds received by a detector (by label or id)
  scope(k, secs = 1) { const p = detBy(k); if (!p || !p.rb) return null; const N = Math.min(sim.have(p), Math.round(secs * SR)); return { total: Array.from(sim.series(p, N, null)), r: Array.from(sim.series(p, N, 0)), g: Array.from(sim.series(p, N, 1)), b: Array.from(sim.series(p, N, 2)) }; },
  toScreen: (x, y, h) => scene && scene.toScreen(x, y, h),
  knobScreen() { const p = ui.sel; if (!p || !scene) return null; const k = scene.knobPos(p); return scene.toScreen(k.x, k.y); },
  pieceScreen(id) { const p = sim.pieces.find(q => q.id === id); return p && scene ? scene.toScreen(p.x, p.y) : null; },
  get sel() { return ui.sel; },
  get perf() { return { render: scene ? scene.ms.slice() : [], frame: frameMs.slice(), gpu: scene ? scene.gpu : null }; }
};

// 3D view
const msg = $('msg');
function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
if (!webglOK()) {
  msg.innerHTML = '<b>The 3D view needs WebGL.</b> It is turned off or not available in this browser. The panels still work; try another browser or turn on hardware acceleration.'; msg.classList.add('err');
} else {
  try {
    const { Scene3D } = await import('./scene.js');
    scene = new Scene3D($('view')); ui.attachScene(scene); scene.render(sim, ui);
    msg.hidden = true; document.body.classList.add('ready');
    new ResizeObserver(() => { scene.needsRender = true; }).observe($('view'));
  } catch (e) {
    msg.innerHTML = '<b>The 3D view could not start.</b> ' + (/fetch|import|module/i.test(String(e && e.message)) ? 'Three.js did not load from the CDN. Check the connection and reload.' : String(e && e.message || e)); msg.classList.add('err');
    console.warn(e);
  }
}
