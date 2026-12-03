# Lightbox

A tablet puzzle game about bending light. Lasers shine through slots in the walls of a wooden box. You place mirrors, lenses, prisms, filters, polarizers and other pieces from a limited tray so each detector gets the light it asks for. A detector can ask for a colour, a polarization, an intensity, a beam width, or a rhythm in time.

The 3D view uses Three.js. Underneath, an exact 2D optics solver does the work:
- ray tubes for three colour bands;
- Fresnel reflection, total internal reflection and dispersion;
- polarization tracked with Stokes vectors and Mueller matrices;
- a time judge for modulated beams.

Light is treated as instantaneous: when a laser changes, its whole beam changes at once.

## Run it

Serve the folder with any static file server and open `index.html`:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/
```

Three.js r160 loads from cdn.jsdelivr.net through the import map in `index.html`, so the page needs network access. Without WebGL, the panels still work but the 3D view does not.

## Layout

| Path | What it is |
|---|---|
| `index.html` | the game page: layout, styles, import map |
| `js/solver.js` | pure optics solver, source modulation, detector judge, `Sim` class, basic levels |
| `js/levels-medium.js`, `js/levels-hard.js` | multi-step levels |
| `js/scene.js` | Three.js renderer: box, pieces, beams, bloom |
| `js/ui.js` | level bar, tray, piece panel, detector panels with live scopes |
| `js/main.js` | boot, frame loop, `window.__lb` test hook |
| `design/` | design notes: mechanics, puzzle ideas, solver notes, concept art |
| `prototype-2d/` | the earlier single-file 2D canvas prototype |
