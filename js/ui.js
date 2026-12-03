// Lightbox UI: level picker, tray, piece panel, incoming light, detectors with live scopes, toolbar,
// and pointer / touch interaction on the 3D board (raycast to the beam plane, then the prototype's logic).
import { W, H, TAU, D2R, RAD, NAMES, FNAME, FCOL, FILT, COLV, WNAME, LEVELS, SR, NB, CHC, MAX_SPIN, NBIN, isGlass, mdesc, mF, wv, glyphD, cname, pct, rbOK, prc } from './solver.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SCOPE_S = 4;                       // seconds shown on the live scope

function icon(t, props) {
  const c = t === 'filter' ? FCOL[props?.c || 'r'] : '#bfe6ff';
  const g = {
    mirror: '<rect x="17" y="2" width="6" height="26" rx="1" fill="#dfe6ea" stroke="#8a6a3a"/>', split: '<rect x="17" y="2" width="6" height="26" fill="#9fc7e0" opacity=".7" stroke="#dfe6ea" stroke-dasharray="3 2"/>',
    lens: '<path d="M20 2 Q30 15 20 28 Q10 15 20 2Z" fill="#bfe6ff" opacity=".45" stroke="#e8f6ff"/>', concave: '<path d="M14 2 H26 Q20 15 26 28 H14 Q20 15 14 2Z" fill="#bfe6ff" opacity=".45" stroke="#e8f6ff"/>',
    prism: '<path d="M20 2 L34 27 H6Z" fill="#fff3c4" opacity=".45" stroke="#fff6dc"/>', rprism: '<path d="M8 4 L32 28 H8Z" fill="#bfe6ff" opacity=".45" stroke="#e8f6ff"/>',
    slab: '<rect x="6" y="10" width="28" height="10" fill="#bfe6ff" opacity=".45" stroke="#e8f6ff"/>', block: '<rect x="15" y="4" width="10" height="22" rx="1" fill="#3a2414" stroke="#8a5a32"/>',
    filter: `<rect x="17" y="3" width="6" height="24" fill="${c}" opacity=".8"/>`, polar: '<rect x="17" y="3" width="6" height="24" fill="#555"/><circle cx="31" cy="15" r="6" fill="none" stroke="#ddd"/><path d="M31 9 V21" stroke="#ddd"/>',
    wave: '<rect x="17" y="3" width="6" height="24" fill="#8a7ab8"/><text x="31" y="19" font-size="10" fill="#ddd" text-anchor="middle">λ/2</text>', det: '<rect x="12" y="6" width="18" height="18" rx="2" fill="#b88a3e"/><rect x="28" y="9" width="3" height="12" fill="#222"/>'
  }[t] || '';
  return `<svg viewBox="0 0 40 30" aria-hidden="true">${g}</svg>`;
}
function glyphSVG(m) {
  const W2 = 52, H2 = 20;
  if (m.kind === 'color' && m.seq) { const n = m.seq.length, bw = (W2 - 6) / n; return `<svg viewBox="0 0 ${W2} ${H2}" aria-hidden="true">${m.seq.map((c, i) => `<rect x="${(3 + i * bw).toFixed(1)}" y="3" width="${(bw - 1.2).toFixed(1)}" height="14" rx="1.5" fill="rgb(${(COLV[c] || COLV.k).map(v => Math.round(30 + v * 225))})"/><text x="${(3 + (i + .5) * bw - .6).toFixed(1)}" y="13.5" font-size="10" font-weight="800" text-anchor="middle" fill="${c === 'k' ? '#e9c77f' : '#1e140d'}" font-family="Archivo, sans-serif">${c === 'k' ? '–' : c.toUpperCase()}</text>`).join('')}</svg>`; }
  if (m.kind === 'color') return `<svg viewBox="0 0 ${W2} ${H2}" aria-hidden="true"><defs><linearGradient id="hue${m.f}"><stop offset="0" stop-color="#f44"/><stop offset=".33" stop-color="#4f4"/><stop offset=".66" stop-color="#46f"/><stop offset="1" stop-color="#f44"/></linearGradient></defs><rect x="4" y="6" width="44" height="8" rx="2" fill="url(#hue${m.f})"/></svg>`;
  return `<svg viewBox="0 0 ${W2} ${H2}" aria-hidden="true"><path d="${glyphD(m, 44, 12, 2)}" transform="translate(4 4)" fill="none" stroke="${m.kind === 'polar' ? '#cfd8ff' : '#ffd27a'}" stroke-width="1.6"/></svg>`;
}
const ring = f => `<svg class="ring" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="#4a3424" stroke-width="2.4"/><circle cx="7" cy="7" r="5" fill="none" stroke="#8fe6a8" stroke-width="2.4" stroke-dasharray="${(f * 31.4).toFixed(1)} 40" transform="rotate(-90 7 7)"/></svg>`;
function tgot(st) { if (!st) return '–'; if (st.wait != null) return 'measuring ' + Math.round(st.wait * 100) + '%'; const r = st.r; if (r.dark) return 'no light'; return (st.met ? '' : ring(Math.min(1, st.passT / st.hold))) + esc(r.why); }
const MFMT = { f: v => v.toFixed(1) + ' per s', duty: v => Math.round(v * 100) + '% on', phase: v => v.toFixed(2) + ' cycle', depth: v => Math.round(v * 100) + '%', a0: v => v + '°', span: v => v + '°' };
const srcName = q => q.mod && q.mod.kind === 'color' ? 'Colour laser' : (q.c === 'w' ? 'White' : FNAME[q.c][0].toUpperCase() + FNAME[q.c].slice(1)) + ' laser';
function wallName(p) { return p.x < 1 ? 'the left wall' : p.x > W - 1 ? 'the right wall' : p.y < 1 ? 'the top wall' : p.y > H - 1 ? 'the bottom wall' : 'the board'; }
const trayLabel = t => t.type === 'filter' ? FNAME[t.props?.c || 'r'] + ' filter' : NAMES[t.type];
const TIER = { basic: 'Basics', medium: 'Medium', hard: 'Hard' };

export class UI {
  constructor(sim) {
    this.sim = sim; this.scene = null; this.sel = null; this.drag = null; this.ptrs = new Map(); this.detKey = ''; this.selT = 0;
    this.buildLevels(); this.bindTools();
    $('tray').addEventListener('pointerdown', e => this.trayDown(e));
    $('tray').addEventListener('click', e => this.trayClick(e));
  }
  touch() { this.sim.dirty = true; if (this.scene) this.scene.needsRender = true; }
  /* ----- levels ----- */
  // the level bar: Sandbox, then one labelled group per tier (in LEVELS order), numbered continuously
  buildLevels() {
    const chip = (l, i) => `<button class="chip t-${l.tier}" data-id="${l.id}" aria-pressed="false" title="${esc((TIER[l.tier] ? TIER[l.tier] + ': ' : '') + l.name)}" aria-label="${esc(l.name)}">${l.tier === 'sandbox' ? '<span class="n">Sandbox</span>' : `<span class="n">${i}</span><span class="t">${esc(l.short)}</span>`}</button>`;
    let h = '', cur = null;
    LEVELS.forEach((l, i) => {
      if (l.tier !== cur) { if (cur && cur !== 'sandbox') h += '</div>'; cur = l.tier; if (cur !== 'sandbox') h += `<div class="tgroup" role="group" aria-label="${esc(TIER[cur] || cur)} levels"><span class="tlab" aria-hidden="true">${esc(TIER[cur] || cur)}</span>`; }
      h += chip(l, i);
    });
    if (cur && cur !== 'sandbox') h += '</div>';
    const box = $('levels'); box.innerHTML = h;
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.loadLevel(b.dataset.id); });
    // keep the active level in view once fonts and layout settle, and when the bar changes width
    let rt = 0; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => this.showActiveLevel(), 120); });
    document.fonts?.ready?.then(() => this.showActiveLevel());
    // fade whichever edge of the bar has more levels beyond it, so it reads as scrollable
    box.addEventListener('scroll', () => this.levelEdges(), { passive: true }); this.levelEdges();
  }
  levelEdges() { const box = $('levels'), over = box.scrollWidth - box.clientWidth; box.classList.toggle('fl', over > 2 && box.scrollLeft > 2); box.classList.toggle('fr', over > 2 && box.scrollLeft < over - 2); }
  // scroll the level bar (not the page) so the active level's button, and its group label if it starts a group, are visible
  showActiveLevel() {
    const box = $('levels'), b = box.querySelector('button[aria-pressed="true"]'); if (!b || box.scrollWidth <= box.clientWidth) { this.levelEdges(); return; }
    const xr = box.getBoundingClientRect(), br = b.getBoundingClientRect(), g = b.closest('.tgroup'), lab = g && g.querySelector('.chip') === b ? g.querySelector('.tlab') : null;
    const l = (lab ? lab.getBoundingClientRect().left : br.left) - xr.left + box.scrollLeft, r = br.right - xr.left + box.scrollLeft, pad = 10;
    if (l - pad < box.scrollLeft) box.scrollLeft = Math.max(0, l - pad);
    else if (r + pad > box.scrollLeft + box.clientWidth) box.scrollLeft = Math.min(Math.max(0, l - pad), r + pad - box.clientWidth);
    this.levelEdges();
  }
  loadLevel(id) {
    const sim = this.sim, prev = sim.lvl && sim.lvl.id; sim.load(id); this.sel = null; this.drag = null; this.ptrs.clear(); sim.held = null; this.detKey = '';
    const lvl = sim.lvl;
    document.querySelectorAll('#levels button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === lvl.id));
    this.showActiveLevel(); requestAnimationFrame(() => this.showActiveLevel());
    $('lvtitle').textContent = lvl.sandbox ? 'Sandbox' : 'Level ' + lvl.name; $('lvnote').innerHTML = lvl.note; $('lvname').textContent = lvl.sandbox ? 'Sandbox' : lvl.name;
    $('solve').hidden = !lvl.sol;
    if (lvl.id !== prev) this.hintN = 0;   // revealed hints survive Reset, not a change of level
    this.renderHints();
    this.renderTray(); this.renderSel(); this.renderSrcs(); this.renderDets(); this.updateStatus();
    if (this.scene) this.scene.needsRender = true;
  }
  /* ----- hints: each tap reveals the next one under the level note ----- */
  renderHints() {
    const hs = this.sim.lvl.hints || [], n = Math.min(this.hintN || 0, hs.length), box = $('hintbox'), b = $('hint');
    box.hidden = !hs.length; if (!hs.length) return;
    const h = hs.slice(0, n).map((t, i) => `<li><b>Hint ${i + 1}.</b> ${t}</li>`).join(''); const ol = $('hints'); if (ol._h !== h) { ol.innerHTML = h; ol._h = h; } ol.hidden = !n;
    b.disabled = n >= hs.length; b.textContent = n >= hs.length ? (hs.length > 1 ? 'All ' + hs.length + ' hints shown' : 'Hint shown') : 'Hint ' + (n + 1) + ' of ' + hs.length;
    b.setAttribute('aria-label', n >= hs.length ? b.textContent : 'Show hint ' + (n + 1) + ' of ' + hs.length);
  }
  /* ----- toolbar ----- */
  bindTools() {
    const sim = this.sim, tog = (id, get, set) => { const b = $(id); b.setAttribute('aria-pressed', !!get()); b.addEventListener('click', () => { set(!get()); b.setAttribute('aria-pressed', !!get()); }); };
    $('reset').addEventListener('click', () => this.loadLevel(sim.lvl.id));
    $('solve').addEventListener('click', () => this.showSolution());
    $('hint').addEventListener('click', () => { const n = (sim.lvl.hints || []).length; if ((this.hintN || 0) < n) { this.hintN = (this.hintN || 0) + 1; this.renderHints(); } });
    tog('snap', () => sim.opts.snap, v => { sim.opts.snap = v; this.renderSel(); });
    tog('top', () => this.scene && this.scene.top, v => { if (this.scene) this.scene.setTop(v); });
    tog('rays', () => sim.opts.rays, v => { sim.opts.rays = v; this.touch(); });
    tog('calm', () => sim.opts.calm, v => { sim.opts.calm = v; if (this.scene) this.scene.needsRender = true; });
  }
  showSolution() { this.sim.showSolution(); this.sel = null; this.renderTray(); this.renderSel(); this.touch(); }
  /* ----- tray ----- */
  renderTray() {
    const sim = this.sim, el = $('tray');
    el.innerHTML = sim.lvl.tray.map(t => { const left = sim.trayLeft(t); return `<button class="ti" data-i="${t.idx}" ${left <= 0 ? 'disabled' : ''} aria-label="${esc(trayLabel(t))}${left === Infinity ? '' : ', ' + left + ' left'}">${icon(t.type, t.props)}<span>${esc(trayLabel(t))}</span>${left === Infinity ? '' : `<b>${left}</b>`}</button>`; }).join('') || '<p class="small">Empty.</p>';
  }
  newFromTray(t, x, y) { const sim = this.sim, p = sim.mkPiece({ type: t.type, x, y, rot: 0, props: t.props }, { tray: t.idx }); p.fixed = false; sim.pieces.push(p); this.sel = p; return p; }
  dropSpot() { const sim = this.sim; let x = W / 2 + ((sim.nid * 37) % 120) - 60, y = H / 2 + ((sim.nid * 53) % 120) - 60, k = 0; while (sim.inZone(x, y) && k++ < 20) x -= 60; return { x: Math.max(8, Math.min(W - 8, x)), y: Math.max(8, Math.min(H - 8, y)) }; }
  trayDown(e) {
    const b = e.target.closest('.ti'), sim = this.sim; if (!b || b.disabled || !this.scene) return; e.preventDefault();
    const t = sim.lvl.tray[+b.dataset.i]; if (sim.trayLeft(t) <= 0) return;
    const w = this.scene.toBoard(e.clientX, e.clientY), p = this.newFromTray(t, w.x, w.y); p._lift = 1; p._hide = !w.inside;
    const st = { x: e.clientX, y: e.clientY, moved: false };
    this.drag = { mode: 'tray', p };
    const mv = ev => { const w2 = this.scene.toBoard(ev.clientX, ev.clientY); p.x = w2.x; p.y = w2.y; p._hide = !w2.inside; if (sim.opts.snap) { p.x = Math.round(p.x / 5) * 5; p.y = Math.round(p.y / 5) * 5; } if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) > 6) st.moved = true; this.touch(); };
    const up = ev => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      const w2 = this.scene.toBoard(ev.clientX, ev.clientY); p._lift = 0; p._hide = false; this.drag = null;
      if (!st.moved) { const d = this.dropSpot(); p.x = d.x; p.y = d.y; sim.attach(p); }
      else if (!w2.inside) { sim.pieces = sim.pieces.filter(q => q !== p); this.sel = null; }
      else if (sim.inZone(p.x, p.y) && !sim.lvl.sandbox) { sim.pieces = sim.pieces.filter(q => q !== p); this.sel = null; this.flash('That area is under a sealed glass cover.'); }
      else { this.clampIn(p); sim.attach(p); }
      this.renderTray(); this.renderSel(); this.touch();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    this.renderTray(); this.renderSel(); this.touch();
  }
  trayClick(e) { if (e.detail !== 0) return; const b = e.target.closest('.ti'), sim = this.sim; if (!b || b.disabled) return; const t = sim.lvl.tray[+b.dataset.i]; const d = this.dropSpot(); const p = this.newFromTray(t, d.x, d.y); sim.attach(p); this.renderTray(); this.renderSel(); this.touch(); }
  clampIn(p) { p.x = Math.max(8, Math.min(W - 8, p.x)); p.y = Math.max(8, Math.min(H - 8, p.y)); }
  /* ----- board interaction ----- */
  attachScene(scene) {
    this.scene = scene; const cv = scene.renderer.domElement, sim = this.sim;
    const pickR = p => Math.max(RAD[p.type] + 6, 24 / Math.max(.05, scene.pxPerMm()));
    const pickAt = w => { let best = null, bd = 1e9; for (const p of sim.pieces) { if (p.type === 'table') continue; const d = Math.hypot(w.x - p.x, w.y - p.y); if (d < pickR(p) && d < bd) { bd = d; best = p; } } return best; };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); const w = scene.toBoard(e.clientX, e.clientY); this.ptrs.set(e.pointerId, w); const sel = this.sel;
      if (this.ptrs.size === 2 && sel && !sel.fixed && sel.type !== 'table') { const [a, b] = [...this.ptrs.values()]; this.drag = { mode: 'twist', p: sel, a0: Math.atan2(b.y - a.y, b.x - a.x), r0: sel.rot }; return; }
      if (this.ptrs.size > 1) return;
      if (sel && !sel.fixed && sel.type !== 'table' && sim.pieces.includes(sel)) { const k = scene.knobPos(sel), kr = Math.max(26, 24 / Math.max(.05, scene.pxPerMm())); if (Math.hypot(w.x - k.x, w.y - k.y) < kr) { this.drag = { mode: 'rot', p: sel }; return; } }
      const id = scene.pickMesh(e.clientX, e.clientY); let p = id != null ? sim.pieces.find(q => q.id === id) : null; if (!p) p = pickAt(w);
      if (p) { this.sel = p; this.renderSel(); if (!p.fixed || (sim.lvl.sandbox && p.type !== 'table')) this.drag = { mode: 'move', p, ox: p.x - w.x, oy: p.y - w.y, sx: p.x, sy: p.y, moved: false }; scene.needsRender = true; return; }
      const t = sim.pieces.find(q => q.type === 'table' && Math.hypot(w.x - q.x, w.y - q.y) < q.props.r + 8);
      if (t) { this.sel = t; this.renderSel(); this.drag = { mode: 'spin', p: t, a: Math.atan2(w.y - t.y, w.x - t.x), t: e.timeStamp, v: 0, moved: 0 }; sim.held = t; t.vel = 0; this.touch(); return; }
      this.sel = null; this.renderSel(); scene.needsRender = true;
    });
    cv.addEventListener('pointermove', e => {
      if (!this.ptrs.has(e.pointerId)) return; const w = scene.toBoard(e.clientX, e.clientY); this.ptrs.set(e.pointerId, w); const d = this.drag; if (!d) return; const p = d.p;
      if (d.mode === 'twist' && this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; let r = d.r0 + Math.atan2(b.y - a.y, b.x - a.x) - d.a0; if (sim.opts.snap) r = Math.round(r / (15 * D2R)) * 15 * D2R; sim.setRot(p, r); }
      else if (d.mode === 'rot') { let r = Math.atan2(w.y - p.y, w.x - p.x); r = sim.opts.snap ? Math.round(r / (15 * D2R)) * 15 * D2R : Math.round(r / (.5 * D2R)) * .5 * D2R; sim.setRot(p, r); }
      else if (d.mode === 'move') { p.x = w.x + d.ox; p.y = w.y + d.oy; if (sim.opts.snap) { p.x = Math.round(p.x / 5) * 5; p.y = Math.round(p.y / 5) * 5; } if (Math.hypot(p.x - d.sx, p.y - d.sy) > 3) d.moved = true; if (p.on) p.on = null; }
      else if (d.mode === 'spin') { const a = Math.atan2(w.y - p.y, w.x - p.x), now = e.timeStamp; let da = a - d.a; da = Math.atan2(Math.sin(da), Math.cos(da)); p.rot += da; d.moved += Math.abs(da); const dt = Math.max(1, now - d.t) / 1000; d.v = d.v * .6 + (da / dt) * .4; d.iv = d.iv ? d.iv * .6 + dt * 400 : dt * 1000; d.a = a; d.t = now; sim.follow(); }
      else return;
      this.touch(); this.renderSelLight();
    });
    const end = e => {
      const w = scene.toBoard(e.clientX, e.clientY); this.ptrs.delete(e.pointerId); const d = this.drag; if (!d) return; const p = d.p;
      if (d.mode === 'move') {
        const out = !w.inside;   // beyond the frame, onto the table or off the view
        if (out && !p.fixed) { sim.pieces = sim.pieces.filter(q => q !== p); this.sel = null; this.renderTray(); this.renderSel(); }
        else if (sim.inZone(p.x, p.y) && !sim.lvl.sandbox) { p.x = d.sx; p.y = d.sy; this.flash('That area is under a sealed glass cover.'); }
        else { if (d.moved) this.clampIn(p); sim.attach(p); }
      }
      if (d.mode === 'spin') {   // flick speed fades if the finger rested before letting go; event times, so a slow frame doesn't eat the flick
        sim.held = null; const rest = (e.timeStamp || d.t) - d.t - Math.max(40, 1.5 * (d.iv || 0)); let v = d.moved < .03 ? 0 : d.v * Math.exp(-Math.max(0, rest) / 150); if (Math.abs(v) < .4) v = 0;
        p.vel = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, v)); this.renderSel(); }
      if (this.ptrs.size === 0 || d.mode !== 'twist') this.drag = null; this.touch();
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('contextmenu', e => e.preventDefault());
  }
  renderSelLight() { const now = performance.now(); if (now - this.selT > 120) { this.selT = now; this.renderSel(); } }
  flash(t) { const el = $('flash'); el.textContent = t; el.classList.add('on'); clearTimeout(this.flashT); this.flashT = setTimeout(() => el.classList.remove('on'), 2400); }
  updateStatus() { const s = this.sim.isSolved(); const el = $('solved'); if (el.hidden === s) el.hidden = !s; }
  /* ----- selected piece ----- */
  modUI(q) {
    const m = q.mod, k = m ? m.kind : 'none';
    const dv = key => m[key] ?? (key === 'duty' ? (m.wave === 'pulse' ? .2 : .5) : key === 'depth' ? 1 : key === 'span' ? 180 : 0);
    const sl = (id, key, lab, mn, mx, st) => `<div class="row"><label for="${id}">${lab}</label><input type="range" id="${id}" min="${mn}" max="${mx}" step="${st}" value="${dv(key)}"><output>${MFMT[key](dv(key))}</output></div>`;
    let h = `<div class="row"><label for="mK">Rhythm</label><select id="mK">${[['none', 'steady'], ['intensity', 'brightness'], ['color', 'colour'], ['polar', 'polarization angle']].map(([v, n]) => `<option value="${v}" ${v === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    if (!m) return h;
    if (m.kind === 'color') { const sv = m.seq ? m.seq.join('') : 'hue'; h += `<div class="row"><label for="mQ">Colours</label><select id="mQ">${[['rgbk', 'red, green, blue, off'], ['rgb', 'red, green, blue'], ['rg', 'red, green'], ['rygcbm', 'six colours'], ['wk', 'white, off'], ['hue', 'smooth hue sweep']].map(([v, n]) => `<option value="${v}" ${v === sv ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`; }
    if (!(m.kind === 'color' && m.seq)) h += `<div class="row"><label for="mW">Wave</label><select id="mW">${Object.keys(WNAME).map(v => `<option value="${v}" ${v === (m.wave || 'sine') ? 'selected' : ''}>${WNAME[v]}</option>`).join('')}</select></div>`;
    const seqm = m.kind === 'color' && m.seq, fmax = seqm ? 3 : m.wave === 'bits' ? 5 : 2.5; if (m.f > fmax) m.f = fmax;
    h += sl('mF', 'f', seqm ? 'Steps' : m.wave === 'bits' ? 'Bits' : 'Cycles', .2, fmax, .1);
    if (m.wave === 'bits' && !(m.kind === 'color' && m.seq)) h += `<div class="row"><label for="mB">Pattern</label><input type="text" id="mB" value="${esc(m.bits || '10')}" maxlength="16" inputmode="numeric" autocomplete="off" spellcheck="false"></div>`;
    if ((m.wave === 'square' || m.wave === 'pulse') && !(m.kind === 'color' && m.seq)) h += sl('mD', 'duty', 'Duty', .05, .95, .05);
    h += sl('mPh', 'phase', 'Phase', 0, 1, .05);
    if (m.kind === 'intensity') h += sl('mDp', 'depth', 'Depth', 0, 1, .05);
    if (m.kind === 'polar') h += sl('mA0', 'a0', 'Start', -90, 180, 5) + sl('mSp', 'span', 'Swing', 0, 180, 5);
    return h + '<p class="small">Capped for flashing safety: 2.5 cycles, 3 colour steps or 5 bits per second.</p>';
  }
  axisDial(p) {
    const a = p.props.ax * D2R, dis = p.fixed && !this.sim.lvl.sandbox;
    let ticks = ''; for (let i = 0; i < 12; i++) { const t = i * Math.PI / 12 * 2, big = i % 3 === 0; ticks += `<line x1="${(Math.sin(t) * 30).toFixed(1)}" y1="${(-Math.cos(t) * 30).toFixed(1)}" x2="${(Math.sin(t) * (big ? 24 : 27)).toFixed(1)}" y2="${(-Math.cos(t) * (big ? 24 : 27)).toFixed(1)}"/>`; }
    return `<div class="axrow"><svg class="axdial${dis ? ' off' : ''}" id="axDial" viewBox="-36 -36 72 72" role="img" aria-label="Axis dial, ${p.props.ax} degrees"><circle r="33" class="axbg"/><g class="axt">${ticks}</g><line id="axN" x1="${(Math.sin(a) * 24).toFixed(1)}" y1="${(-Math.cos(a) * 24).toFixed(1)}" x2="${(-Math.sin(a) * 24).toFixed(1)}" y2="${(Math.cos(a) * 24).toFixed(1)}" class="axn"/><circle r="3.5" class="axhub"/></svg>
      <div class="axctl"><label for="pAx">Axis</label><input type="range" id="pAx" min="0" max="180" step="${this.sim.opts.snap ? 15 : 1}" value="${p.props.ax}" ${dis ? 'disabled' : ''}><output id="pAxO">${p.props.ax}°</output></div></div>
      <p class="small">0° passes upright (s) light, 90° passes sideways (p) light. Drag the dial or the slider.</p>`;
  }
  renderSel() {
    const el = $('sel'), p = this.sel, sim = this.sim, lvl = sim.lvl;
    if (!p || !sim.pieces.includes(p)) { el.innerHTML = '<h3>Selected piece</h3><p class="small">Tap a piece on the board to adjust it.</p>'; return; }
    const nm = p.type === 'filter' ? FNAME[p.props.c] + ' filter' : NAMES[p.type]; let h = `<h3>${esc(nm[0].toUpperCase() + nm.slice(1))}</h3>`;
    const deg = ((p.rot / D2R) % 360 + 360) % 360;
    if (!p.fixed) h += `<div class="row"><label>Position</label><output>x ${Math.round(p.x)} mm, y ${Math.round(p.y)} mm</output></div>`;
    if ((!p.fixed || lvl.sandbox) && p.type !== 'table') h += `<div class="row"><label>Rotation</label><output>${deg.toFixed(1)}°</output></div><div class="row nudge"><button data-nudge="-1">−1°</button><button data-nudge="-0.1">−0.1°</button><button data-nudge="0.1">+0.1°</button><button data-nudge="1">+1°</button></div>`;
    if (isGlass(p.type)) {
      const inc = sim.OUT && sim.OUT.inc[p.id], n = p.props.A + p.props.B / (.53 * .53);
      h += `<p class="small">Index n = ${n.toFixed(3)} (green)${p.props.B > .01 ? ', strong dispersion' : ''}. Brewster angle ${(Math.atan(n) / D2R).toFixed(1)}°, critical angle ${(Math.asin(1 / n) / D2R).toFixed(1)}°.</p>`;
      h += `<p class="small">Beam hits it at <b class="ink">${inc ? inc.deg.toFixed(1) + '°' : '–'}</b> from the normal.</p>`;
      if (lvl.sandbox) h += `<div class="row"><label for="pA">Index</label><input type="range" id="pA" min="1.3" max="2" step="0.01" value="${p.props.A}"><output>${p.props.A.toFixed(2)}</output></div><div class="row"><label for="pB">Dispersion</label><input type="range" id="pB" min="0" max="0.04" step="0.001" value="${p.props.B}"><output>${p.props.B.toFixed(3)}</output></div>`;
    }
    if (p.type === 'polar' || p.type === 'wave') h += this.axisDial(p);
    if (p.type === 'block' && lvl.sandbox) h += `<div class="row"><label for="pH">Height</label><input type="range" id="pH" min="6" max="80" step="1" value="${p.props.h}"><output>${p.props.h} mm</output></div>`;
    if (p.type === 'filter' && lvl.sandbox) h += `<div class="row"><label for="pC">Colour</label><select id="pC">${Object.keys(FILT).map(k => `<option value="${k}" ${k === p.props.c ? 'selected' : ''}>${FNAME[k]}</option>`).join('')}</select></div>`;
    if (p.type === 'src') { const q = p.props; h += `<p class="small">${srcName(q)}, ${q.mod && q.mod.kind === 'polar' ? 'polarized' : q.pol == null ? 'unpolarized' : 'polarized at ' + q.pol + '°'}. Rhythm: <b class="ink">${esc(mdesc(q.mod))}</b>.</p>`; }
    if (p.type === 'src' && lvl.sandbox) h += `<div class="row"><label for="pS">Light</label><select id="pS">${[['w', 'white'], ['r', 'red'], ['g', 'green'], ['b', 'blue']].map(([k, n]) => `<option value="${k}" ${k === p.props.c ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="row"><label for="pW">Width</label><input type="range" id="pW" min="4" max="70" step="1" value="${p.props.w}"><output>${p.props.w} mm</output></div><div class="row"><label for="pP">Polarized</label><select id="pP">${[['u', 'unpolarized'], ['0', 'upright 0°'], ['45', '45°'], ['90', 'sideways 90°']].map(([k, n]) => `<option value="${k}" ${(p.props.pol == null ? 'u' : String(p.props.pol)) === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>` + this.modUI(p.props);
    if (p.type === 'table') h += `<p class="small">Spinning at ${(p.vel / TAU).toFixed(2)} turns per second. Flick the rim to change it (up to 1.5); tap to stop.</p>`;
    if (p.type === 'det') h += '<p class="small">Its live scope is in the Detectors panel.</p>';
    if (!p.fixed) h += '<div class="row"><button id="pRm">Put back in the box</button></div>';
    el.innerHTML = h;
    const touch = () => this.touch();
    const bind = (id, f, suf = '') => { const e = $(id); if (e) e.addEventListener('input', () => { f(e.value); touch(); const o = e.nextElementSibling; if (o && o.tagName === 'OUTPUT') o.textContent = e.value + suf; }); };
    bind('pA', v => p.props.A = +v); bind('pB', v => p.props.B = +v); bind('pH', v => p.props.h = +v, ' mm'); bind('pW', v => p.props.w = +v, ' mm');
    const setAx = v => { p.props.ax = v; const a = v * D2R, n = $('axN'); if (n) { n.setAttribute('x1', (Math.sin(a) * 24).toFixed(1)); n.setAttribute('y1', (-Math.cos(a) * 24).toFixed(1)); n.setAttribute('x2', (-Math.sin(a) * 24).toFixed(1)); n.setAttribute('y2', (Math.cos(a) * 24).toFixed(1)); } const o = $('pAxO'); if (o) o.textContent = v + '°'; const r = $('pAx'); if (r && +r.value !== v) r.value = v; touch(); };
    const ax = $('pAx'); if (ax) ax.addEventListener('input', () => setAx(+ax.value));
    const dial = $('axDial');
    if (dial && !(p.fixed && !lvl.sandbox)) {
      const go = e => { const r = dial.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); let a = Math.atan2(dx, -dy) / D2R; a = ((a % 180) + 180) % 180; a = sim.opts.snap ? Math.round(a / 15) * 15 % 180 : Math.round(a) % 180; setAx(a); };
      dial.addEventListener('pointerdown', e => { dial.setPointerCapture(e.pointerId); go(e); dial._on = true; e.preventDefault(); });
      dial.addEventListener('pointermove', e => { if (dial._on) go(e); }); dial.addEventListener('pointerup', () => dial._on = false); dial.addEventListener('pointercancel', () => dial._on = false);
    }
    const chg = (id, f) => { const e = $(id); if (e) e.addEventListener('change', () => { f(e.value); touch(); }); };
    chg('pC', v => p.props.c = v); chg('pS', v => { p.props.c = v; this.renderSrcs(); }); chg('pP', v => p.props.pol = v === 'u' ? null : +v);
    if (p.type === 'src' && lvl.sandbox) {
      const q = p.props, re = () => { this.renderSel(); this.renderSrcs(); };
      chg('mK', v => { q.mod = v === 'none' ? null : v === 'color' ? { kind: v, seq: ['r', 'g', 'b'], wave: 'sine', f: 1 } : v === 'polar' ? { kind: v, wave: 'saw', f: 1, a0: 0, span: 180 } : { kind: v, wave: 'sine', f: 1, duty: .5, depth: 1 }; if (v === 'polar' && q.pol == null) q.pol = 0; re(); });
      chg('mQ', v => { if (v === 'hue') delete q.mod.seq; else q.mod.seq = v.split(''); re(); }); chg('mW', v => { q.mod.wave = v; if (v === 'bits' && !q.mod.bits) q.mod.bits = '1011000'; re(); });
      for (const [id, key] of [['mF', 'f'], ['mD', 'duty'], ['mPh', 'phase'], ['mDp', 'depth'], ['mA0', 'a0'], ['mSp', 'span']]) { const e = $(id); if (e) e.addEventListener('input', () => { q.mod[key] = +e.value; touch(); e.nextElementSibling.textContent = MFMT[key](+e.value); this.renderSrcs(); }); }
      const eb = $('mB'); if (eb) eb.addEventListener('input', () => { const v = eb.value.replace(/[^01]/g, '').slice(0, 16); if (v !== eb.value) eb.value = v; q.mod.bits = v.length > 1 ? v : '10'; touch(); this.renderSrcs(); });
    }
    el.querySelectorAll('[data-nudge]').forEach(b => b.addEventListener('click', () => { const d = (+b.dataset.nudge) * D2R; p.rot += d; if (p.on) p.lrot += d; touch(); this.renderSel(); }));
    const rm = $('pRm'); if (rm) rm.addEventListener('click', () => { sim.pieces = sim.pieces.filter(q => q !== p); this.sel = null; this.renderTray(); this.renderSel(); touch(); });
  }
  renderSrcs() {
    const ss = this.sim.pieces.filter(p => p.type === 'src' && p.props.mod), el = $('srcs'); $('srcp').hidden = !ss.length;
    const h = ss.map(p => `<div class="srow">${glyphSVG(p.props.mod)}<span><b>${srcName(p.props)}</b> from ${wallName(p)}: ${esc(mdesc(p.props.mod))}</span></div>`).join(''); if (el._h !== h) { el.innerHTML = h; el._h = h; }
  }
  /* ----- detectors with live scopes ----- */
  renderDets() {
    const sim = this.sim, el = $('dets'), ds = sim.pieces.filter(p => p.type === 'det');
    const key = sim.lvl.id + '|' + sim.levelVersion + '|' + ds.map(p => p.id).join(',');
    if (key !== this.detKey) {
      this.detKey = key;
      el.innerHTML = ds.length ? ds.map(p => `<div class="det" data-id="${p.id}"><h4><span class="lamp" aria-hidden="true"></span>Detector ${esc(p.props.label)}<span class="dstat"></span></h4><div class="crit"></div><canvas class="scope" aria-label="Live scope for detector ${esc(p.props.label)}"></canvas></div>`).join('')
        + '<p class="legend">Each scope shows the last 4 seconds of light reaching that detector, newest at the right, one trace per colour band (lettered R, G, B; white is the total). The dim line is what the detector wants. A ring fills while a goal holds.'
        + (ds.some(p => p.props.spec?.wave?.match === 'sync') ? ' For a rhythm in step with the clock, the dim line keeps the box’s time and the amber ticks mark each second: a trace to the left of the line is early, to the right is late.' : '') + '</p>'
        : '<p class="small">No detectors yet. Drop one from the box to measure a beam.</p>';
    }
    for (const p of ds) {
      const box = el.querySelector(`.det[data-id="${p.id}"]`); if (!box) continue; const m = sim.measure(p), cs = sim.checks(p, m), ok = cs.length > 0 && cs.every(c => c.ok);
      let h = cs.map(c => `<span class="k">${c.k}</span><span>${esc(c.want)}</span><span class="v ${c.ok ? 'y' : 'n'}">${c.st !== undefined || c.key === 't' || c.key === 'w' || c.key === 's' ? tgot(c.st) : esc(c.got)}</span>`).join('');
      if (!cs.length && m) h += [['Intensity', pct(m.I)], ['Colour', cname(m.P)], ['Polarization', m.I > .001 ? Math.round(m.ang) + '°, ' + Math.round(m.dop * 100) + '% pure' : '–'], ['Width', m.width.toFixed(1) + ' mm']].map(([k, v]) => `<span class="k">${k}</span><span></span><span class="v">${v}</span>`).join('');
      const cr = box.querySelector('.crit'); if (cr._h !== h) { cr.innerHTML = h; cr._h = h; }
      box.querySelector('.lamp').classList.toggle('on', ok); const ds2 = box.querySelector('.dstat'), txt = ok ? 'lit' : ''; if (ds2.textContent !== txt) ds2.textContent = txt;
      this.drawScope(p, box.querySelector('canvas'));
    }
  }
  // live oscilloscope: what the detector receives, scrolling in real time
  drawScope(p, c) {
    const sim = this.sim, r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), Wc = Math.round(r.width * d), Hc = Math.round(r.height * d); if (!Wc || !Hc) return;
    if (c.width !== Wc || c.height !== Hc) { c.width = Wc; c.height = Hc; }
    const g = c.getContext('2d'), pad = 7 * d, x0 = 4 * d, x1 = Wc - 16 * d, PW = x1 - x0, NS = SCOPE_S * SR, tNow = sim.tk / SR;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.setLineDash([]);
    const bg = g.createRadialGradient(Wc / 2, Hc / 2, Hc * .2, Wc / 2, Hc / 2, Wc * .6); bg.addColorStop(0, '#0b2414'); bg.addColorStop(1, '#040c07'); g.fillStyle = bg; g.fillRect(0, 0, Wc, Hc);
    const X = k => x1 - (sim.tk - 1 - k) / NS * PW;   // absolute tick -> x (newest at the right edge)
    // grid: a line every second of box time, scrolling left
    g.strokeStyle = 'rgba(120,255,160,.13)'; g.lineWidth = 1; g.beginPath();
    for (let s = Math.ceil(tNow - SCOPE_S); s <= tNow; s++) { const x = Math.round(X(s * SR)) + .5; if (x >= x0) { g.moveTo(x, 0); g.lineTo(x, Hc); } }
    for (let j = 1; j < 4; j++) { const y = Math.round(Hc * j / 4) + .5; g.moveTo(x0, y); g.lineTo(x1, y); } g.stroke();
    const have = rbOK(p) ? Math.min(NB, sim.tk - p.rb.k0, NS) : 0, sp = p.props.spec || {}, tm = p.tm || {};
    const N = Math.max(0, have), S = N > 1 ? [0, 1, 2].map(ch => sim.series(p, N, ch)) : [new Float64Array(0), new Float64Array(0), new Float64Array(0)], tot = new Float64Array(N);
    for (let i = 0; i < N; i++) tot[i] = S[0][i] + S[1][i] + S[2][i];
    let peak = 0; for (const v of tot) if (v > peak) peak = v;
    const tgt = Math.max(.02, peak * 1.18, sp.min != null ? sp.min * 1.3 : 0, sp.max != null ? sp.max * 1.1 : 0, sp.pulse ? .09 : 0);
    const sdt = Math.max(0, tNow - (p.scT ?? tNow)); p.scT = tNow;   // smoothing runs on box time, so a test step() lands on the settled scale
    p.scY = p.scY ? p.scY + (tgt - p.scY) * (1 - Math.exp(-sdt / (tgt > p.scY ? .08 : 1.2))) : tgt; const ys = p.scY, Y = v => Hc - pad - Math.min(1.08, v / ys) * (Hc - 2 * pad);
    // target: the dim reference
    g.lineWidth = 2 * d; g.strokeStyle = 'rgba(175,255,195,.36)'; g.fillStyle = 'rgba(150,255,180,.07)';
    const kStart = sim.tk - NS;
    if (sp.wave) {
      // a free rhythm's target slides to line up with what arrives; a clock-synced one is pinned to the box's clock,
      // so the trace visibly arrives early (left of the target) or late (right of it)
      const w = sp.wave, sync = w.match === 'sync', st = tm.wave, rr = st && st.r && !st.r.dark ? st.r : null, bf = sync || !rr ? mF(w) : rr.f, off = sync ? (w.phase || 0) : rr ? rr.sh / NBIN : 0;
      const src = w.ch != null ? S[w.ch] : tot, M = Math.min(src.length, 3 * SR); let lo = 0, hi = 0;
      if (M > 8) { const part = src.subarray(src.length - M); lo = prc(part, .05); hi = prc(part, .95); }
      if (hi - lo < .004 * Math.max(1, hi)) { lo = 0; hi = Math.max(hi, ys * .7); }
      if (sync) {   // the clock's beat: a tick at the top and bottom edge for every whole second
        g.save(); g.strokeStyle = 'rgba(255,214,140,.55)'; g.lineWidth = 1.5 * d; g.beginPath();
        for (let s = Math.ceil(tNow - SCOPE_S); s <= tNow; s++) { const x = Math.round(X(s * SR)) + .5; if (x >= x0) { g.moveTo(x, 0); g.lineTo(x, 6 * d); g.moveTo(x, Hc); g.lineTo(x, Hc - 6 * d); } }
        g.stroke(); g.restore();
      }
      g.beginPath(); for (let i = 0; i <= 240; i++) { const k = kStart + i / 240 * NS, v = lo + (hi - lo) * wv(w, k / SR * bf + off), x = X(k); i ? g.lineTo(x, Y(v)) : g.moveTo(x, Y(v)); } g.stroke();
    }
    if (sp.steady) { let m = 0; const M = Math.min(N, 2 * SR); for (let i = N - M; i < N; i++) m += tot[i]; m = M ? m / M : 0; if (m > .002) { g.fillRect(x0, Y(m * 1.1), PW, Y(m * .9) - Y(m * 1.1)); g.beginPath(); g.moveTo(x0, Y(m)); g.lineTo(x1, Y(m)); g.stroke(); } }
    if (sp.min != null || sp.max != null) { const lo = sp.min ?? 0, hi = sp.max ?? Math.max(ys, 1); g.fillRect(x0, Y(Math.min(hi, ys * 1.08)), PW, Y(lo) - Y(Math.min(hi, ys * 1.08))); g.setLineDash([5 * d, 4 * d]); g.beginPath(); g.moveTo(x0, Y(lo)); g.lineTo(x1, Y(lo)); if (sp.max != null) { g.moveTo(x0, Y(hi)); g.lineTo(x1, Y(hi)); } g.stroke(); g.setLineDash([]); }
    if (sp.pulse) { g.setLineDash([5 * d, 4 * d]); g.beginPath(); g.moveTo(x0, Y(.05)); g.lineTo(x1, Y(.05)); g.stroke(); g.setLineDash([]); }
    // live traces
    g.lineJoin = 'round'; g.lineCap = 'round';
    const bands = [0, 1, 2].filter(ch => { let mx = 0; for (const v of S[ch]) if (v > mx) mx = v; return mx > ys * .03; });
    const labs = [];
    const trace = (arr, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); const k0 = sim.tk - N; if (N < 2) { g.moveTo(x0, Y(0)); g.lineTo(x1, Y(0)); } else for (let i = 0; i < N; i++) { const x = X(k0 + i), y = Y(arr[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); return N ? arr[N - 1] : 0; };
    g.globalCompositeOperation = 'lighter';
    if (bands.length <= 1) { const ch = bands[0]; const last = trace(tot, ch == null ? 'rgba(235,245,235,.95)' : `rgba(${CHC[ch]},1)`, 2 * d); labs.push([ch == null ? 'T' : 'RGB'[ch], ch == null ? '#e8f0e8' : `rgb(${CHC[ch]})`, Y(last)]); }
    else { for (const ch of bands) { const last = trace(S[ch], `rgba(${CHC[ch]},.95)`, 1.6 * d); labs.push(['RGB'[ch], `rgb(${CHC[ch]})`, Y(last)]); } const last = trace(tot, 'rgba(240,245,240,.85)', 1.3 * d); labs.push(['T', '#e8f0e8', Y(last)]); }
    g.globalCompositeOperation = 'source-over';
    labs.sort((a, b) => a[2] - b[2]); for (let i = 1; i < labs.length; i++) if (labs[i][2] - labs[i - 1][2] < 10 * d) labs[i][2] = labs[i - 1][2] + 10 * d;
    g.font = `700 ${10 * d}px Archivo, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; for (const [t, col, y] of labs) { g.fillStyle = col; g.fillText(t, x1 + 4 * d, Math.max(6 * d, Math.min(Hc - 6 * d, y))); }
    // reading now
    const now = N ? tot[N - 1] : 0; g.fillStyle = 'rgba(200,255,215,.75)'; g.font = `600 ${10 * d}px Archivo, sans-serif`; g.fillText('now ' + pct(now), x0 + 3 * d, 9 * d);
  }
  tick() { this.renderDets(); this.updateStatus(); if (this.sel && this.sel.type === 'table' && this.sel.vel) this.renderSelLight(); }
}
