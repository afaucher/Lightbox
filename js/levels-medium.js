// Medium levels: each needs several pieces and at least two kinds of effect.
// Level objects use the same format as the basic levels in solver.js (fixed, tray, sol, zones, note, ...).
// fixed[].rot is in radians, sol[].rot in degrees. hints: progressive, the last nearly gives the trick away.
// This file must not import solver.js (solver.js imports it).
const TAU = Math.PI * 2, PI = Math.PI;
// 1 Hz square wave, on for a third of each second, starting `ph` of a cycle in
const shift = ph => ({ kind: 'intensity', wave: 'square', f: 1, duty: 1 / 3, phase: ph });

export const MEDIUM = [
  // Split, filter, route. The wall hangs from the top and splits the upper half into two rooms: R in the left one,
  // C in the right one. The trunk runs along the bottom, so the splitter's reflection can reach R but not C, and the
  // half that runs on has to be turned up into C's room by the mirror.
  { id: 'twofor', name: '12 Two for one', short: 'Two for one',
    note: '<b>Two for one.</b> One white beam has to light two detectors at once. R wants red light and C wants cyan light. A filter passes only its own colour, and C sits behind the wall.',
    fixed: [{ type: 'src', x: 0, y: 440, rot: 0, props: { c: 'w', w: 10, pol: null } },
      { type: 'wall', x: 610, y: 165, rot: 0, props: { w: 20, h: 330 } },
      { type: 'det', x: 300, y: 34, rot: PI / 2, props: { aw: 60, label: 'R', spec: { rgb: [1, 0, 0], min: .1 } } },
      { type: 'det', x: 968, y: 220, rot: PI, props: { aw: 60, label: 'C', spec: { rgb: [0, 1, 1], min: .2 } } }],
    tray: [{ type: 'split', n: 1, props: { R: .5 } }, { type: 'filter', n: 1, props: { c: 'r' } }, { type: 'filter', n: 1, props: { c: 'c' } }, { type: 'mirror', n: 1 }],
    sol: [{ type: 'split', x: 300, y: 440, rot: -135 }, { type: 'filter', x: 300, y: 250, rot: 90, props: { c: 'r' } }, { type: 'filter', x: 550, y: 440, rot: 0, props: { c: 'c' } }, { type: 'mirror', x: 748, y: 440, rot: -112.5 }],
    hints: ['A filter on the main beam colours everything after it, so each detector needs a beam of its own.',
      'The beam splitter reflects half the light and lets the other half through. Each half can then get its own filter.',
      'Split the beam right under R and send the reflected half straight up through the red filter. Let the other half run on under the wall, through the cyan filter, and turn it up into C with the mirror.'] },

  // A Galilean telescope used backwards: convex then concave squeezes the 56 mm beam to a parallel ~12 mm beam.
  // N and F want <= 16 mm with at least 32% each. A single convex lens keeps the beam under 16 mm for only ~140 mm
  // of path, and F is 250 mm further than N, so both lenses are needed. The minimum is set so that an unfocused
  // slice of the beam narrow enough to pass (<= 16 of 56 mm, 29%) carries too little light. Width is judged as an
  // upper bound only, because stray reflections can only make a measured width larger.
  { id: 'reducer', name: '13 Narrow and true', short: 'Narrow and true',
    note: '<b>Narrow and true.</b> The green beam is 56 mm wide. Detectors N and F each want at least 32% of the light in a beam no wider than 16 mm, and F is much farther from the splitter’s spot than N. The paths to both run under sealed glass, so build on the left.',
    fixed: [{ type: 'src', x: 0, y: 200, rot: 0, props: { c: 'g', w: 56, pol: null } },
      { type: 'det', x: 550, y: 34, rot: PI / 2, props: { aw: 80, label: 'N', spec: { width: [0, 16], min: .32 } } },
      { type: 'det', x: 968, y: 200, rot: PI, props: { aw: 110, label: 'F', spec: { width: [0, 16], min: .32 } } }],
    zones: [[572, 130, 935, 270], [496, 0, 604, 178]],
    tray: [{ type: 'lens', n: 1, props: { A: 1.5, B: .004, R: 250 } }, { type: 'concave', n: 1, props: { A: 1.5, B: .004, R: 55 } }, { type: 'split', n: 1, props: { R: .5 } }],
    sol: [{ type: 'lens', x: 300, y: 200, rot: 0 }, { type: 'concave', x: 498, y: 200, rot: 0 }, { type: 'split', x: 550, y: 200, rot: -135 }],
    hints: ['One convex lens narrows the beam only close to its focus. F is too far past N for one focus to serve both.',
      'A convex lens followed by a concave lens, placed before the focus, can turn the shrinking beam into a narrow parallel one.',
      'Put the convex lens first and the concave lens about 200 mm after it, then the splitter under N. Slide the concave lens until both widths are under 16 mm.'] },

  // Split, filter, sweep. The wall shuts the turntable's room off from the trunk; the only way up is a narrow
  // chimney near the left, too narrow for a slanted beam to reach the table through it. So the light needs a
  // splitter, a mirror over the chimney to turn it toward the table, and a mirror on the table. The wall also shields S
  // from the sweeping beam, so S stays steady and keeps its colour. P sits up on the left so the table mirror throws the
  // light back nearly the way it came, which keeps the hit point near the mirror's middle (easier aim).
  { id: 'lamp', name: '14 Lighthouse and lamp', short: 'Lighthouse and lamp',
    note: '<b>Lighthouse and lamp.</b> S wants steady yellow light. P wants flashes, one to four a second. The turntable is behind a wall, and the only way past is the narrow chimney. Flick the turntable’s rim to spin it.',
    fixed: [{ type: 'src', x: 0, y: 390, rot: 0, props: { c: 'w', w: 10, pol: null } },
      { type: 'wall', x: 56, y: 285, rot: 0, props: { w: 112, h: 110 } }, { type: 'wall', x: 178, y: 285, rot: 0, props: { w: 60, h: 110 } },
      { type: 'wall', x: 604, y: 330, rot: 0, props: { w: 792, h: 20 } },
      { type: 'table', x: 310, y: 150, rot: 0, props: { r: 80 } },
      { type: 'det', x: 34, y: 70, rot: 0, props: { aw: 60, label: 'P', spec: { pulse: [1, 4] } } },
      { type: 'det', x: 968, y: 390, rot: PI, props: { aw: 40, label: 'S', spec: { rgb: [1, 1, 0], min: .2, steady: {} } } }],
    tray: [{ type: 'split', n: 1, props: { R: .5 } }, { type: 'mirror', n: 2 }, { type: 'filter', n: 1, props: { c: 'y' } }],
    sol: [{ type: 'split', x: 130, y: 390, rot: -135 }, { type: 'mirror', x: 130, y: 150, rot: 45 }, { type: 'mirror', x: 310, y: 150, rot: -172 }, { type: 'filter', x: 700, y: 390, rot: 0, props: { c: 'y' } }],
    solSpin: .75 * TAU,
    hints: ['One beam has to do two jobs: a steady lamp for S and a sweeping lighthouse for P.',
      'Split the beam. One half goes through the yellow filter to S. The other half goes straight up the chimney.',
      'Put the splitter right under the chimney. A mirror above the chimney turns the light toward the turntable, and the second mirror sits on the turntable. Flick it to about one turn a second.'] },

  // Combine and balance. Three 1 Hz lasers, each on for a third of the time in turn. A reaches Q at half power through
  // a sideways polarizer. B and C must be brought in by mirror and halved by polarizers set to 90°, so the three
  // steps match and the sum doesn't flicker. Q also wants sideways polarization: unpolarized light (a mirror clipping
  // half a beam would balance the power) fails it, and a single polarizer can't catch both B and C because A's
  // channel keeps them apart; the glass cover, which runs right up to Q's face, stops one being placed where they meet.
  { id: 'shifts', name: '15 Three shifts', short: 'Three shifts',
    note: '<b>Three shifts.</b> Three red lasers take turns, each on for a third of every second, one after another. Detector Q wants light that doesn’t flicker, polarized sideways. Laser A already reaches Q along its channel, through a sideways polarizer.',
    fixed: [{ type: 'src', x: 0, y: 320, rot: 0, props: { c: 'r', w: 10, pol: null, mod: shift(0) } },
      { type: 'polar', x: 44, y: 320, rot: 0, props: { ax: 90 } },
      { type: 'src', x: 600, y: 0, rot: PI / 2, props: { c: 'r', w: 10, pol: null, mod: shift(1 / 3) } },
      { type: 'src', x: 700, y: 640, rot: -PI / 2, props: { c: 'r', w: 10, pol: null, mod: shift(2 / 3) } },
      { type: 'wall', x: 465, y: 294, rot: 0, props: { w: 790, h: 12 } }, { type: 'wall', x: 465, y: 346, rot: 0, props: { w: 790, h: 12 } },
      { type: 'det', x: 968, y: 320, rot: PI, props: { aw: 80, label: 'Q', spec: { steady: {}, min: .11, pol: { ang: 90, tol: 8, dop: .9 } } } }],
    zones: [[858, 230, 1000, 410]],
    tray: [{ type: 'mirror', n: 2 }, { type: 'polar', n: 2, props: { ax: 0 } }],
    sol: [{ type: 'mirror', x: 600, y: 90, rot: -28.9 }, { type: 'polar', x: 600, y: 36, rot: 90, props: { ax: 90 } }, { type: 'mirror', x: 700, y: 490, rot: 28.8 }, { type: 'polar', x: 700, y: 570, rot: 90, props: { ax: 90 } }],
    hints: ['With all three beams on Q the light never stops, but if they arrive at different brightness the steps between them still flicker.',
      'A’s polarizer takes away half of its light. A polarizer in B’s beam and one in C’s would do the same to them, and make their light sideways too.',
      'Bring B to Q with a mirror above A’s channel and C with a mirror below it. Put a polarizer in each of their beams and turn both dials to 90°, like A’s.'] },

  // Focus through a gap, refocus, colour. Lens 1 focuses the 36 mm beam into the 14 mm gap; lens 2, about 200 mm
  // past the gap, re-images that focus onto D, 763 mm past it. One lens focusing on the gap leaves D's spot wide;
  // one lens focusing on D loses most of the beam on the wall. The zones keep lenses off the gap and out of D's face.
  // The lenses are dispersion-free glass (B 0, same index for green as the usual lens): with ordinary glass a tilted
  // lens throws the blue out of D's aperture and the white light reads as yellow, so the filter wasn't needed.
  { id: 'needle', name: '16 Needle’s eye', short: 'Needle’s eye',
    note: '<b>Needle’s eye.</b> The wall has a gap only 14 mm wide, and the white beam is 36 mm across. Detector D wants yellow light, at least 35% of it, in a spot no wider than 14 mm. Nothing can be built right at the gap or just in front of D.',
    fixed: [{ type: 'src', x: 0, y: 320, rot: 0, props: { c: 'w', w: 36, pol: null } },
      { type: 'wall', x: 205, y: 156.5, rot: 0, props: { w: 16, h: 313 } }, { type: 'wall', x: 205, y: 483.5, rot: 0, props: { w: 16, h: 313 } },
      { type: 'det', x: 968, y: 320, rot: PI, props: { aw: 60, label: 'D', spec: { rgb: [1, 1, 0], width: [0, 14], min: .35 } } }],
    zones: [[150, 230, 260, 410], [800, 220, 940, 420]],
    tray: [{ type: 'lens', n: 2, props: { A: 1.514, B: 0, R: 150 } }, { type: 'filter', n: 1, props: { c: 'y' } }],
    sol: [{ type: 'lens', x: 58, y: 320, rot: 0 }, { type: 'lens', x: 405, y: 320, rot: 0 }, { type: 'filter', x: 600, y: 320, rot: 0, props: { c: 'y' } }],
    hints: ['Getting the whole beam through the gap is the first job. A convex lens can bring it to a point.',
      'After the gap the light spreads out again. A second lens can gather it and make a new point.',
      'Put the first lens about 150 mm before the wall so its focus sits in the gap. Put the second about 200 mm after the wall and slide it until D’s spot is smallest. The filter can go anywhere.'] }
];
