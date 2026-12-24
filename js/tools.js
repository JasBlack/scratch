// What each tool does to the wall. Lengths in mm; depths in coats of paint (T = one coat).
// Every tool gets the smoothed hand path as short segments a -> b and answers with simulation passes, debris and sound.
import { MODE } from './sim.js';
import { rnd, clamp } from './space.js';

const G = MODE.GROOVE, C = MODE.CHIP;

// a pass measures its cut from the wall as it was when the pass began; turning back starts a new one
function passes(c, maxLen = 420) {
  const s = c.st; if (!s.dir) { s.dir = [...c.dir]; s.run = 0; s.seed = rnd(900); return; }
  s.run += c.len; const turn = s.dir[0] * c.dir[0] + s.dir[1] * c.dir[1];
  if (c.len > .3 && (turn < -.25 || s.run > maxLen)) { c.sim.newPass(); s.run = 0; s.dir = [...c.dir]; s.seed = rnd(900); }
  else if (c.len > .3) { const k = .15; s.dir = [s.dir[0] * (1 - k) + c.dir[0] * k, s.dir[1] * (1 - k) + c.dir[1] * k]; }
}
const every = (c, key, gap, fn) => { const s = c.st; s[key] = (s[key] ?? gap * .5) + c.len; while (s[key] >= gap) { s[key] -= gap; const t = c.len ? clamp(1 - s[key] / c.len, 0, 1) : 1; fn([c.a[0] + (c.b[0] - c.a[0]) * t, c.a[1] + (c.b[1] - c.a[1]) * t]); } };
const timer = (c, key, gap, fn) => { const s = c.st; s[key] = (s[key] ?? gap) + c.dt; let n = 0; while (s[key] >= gap && n++ < 6) { s[key] -= gap; fn(); } };

function cracks(c, p, R, n) {
  for (let i = 0; i < n; i++) { let a = i / n * 6.283 + rnd(-.4, .4), q = [...p], L = R * rnd(.7, 1.7), k = 0; const seg = R * .13;
    while (L > 0 && k++ < 14) { a += rnd(-.55, .55); const r = [q[0] + Math.cos(a) * seg, q[1] + Math.sin(a) * seg]; c.sim.op({ mode: G, a: q, b: r, rad: 1 + .9 * L / R, depth: c.T * (1.2 + 3 * L / R), seed: i, reach: 6 }); q = r; L -= seg; if (rnd() < .18) c.sim.op({ mode: C, a: q, b: q, rad: rnd(9, 20), pow: 2, flake: 13, seed: rnd(900), reach: 30 }); } }
}
function blow(c, p, R, pow, flake) {
  const { sim } = c; sim.newPass(); sim.op({ mode: C, a: p, b: p, rad: R, pow, flake, seed: rnd(900), reach: R * 1.5 }); sim.newPass();
  sim.op({ mode: C, a: p, b: p, rad: R * .5, pow: pow * 1.3, flake: flake * .8, seed: rnd(900), reach: R });
}

export const TOOLS = [
  { id: 'peel', name: 'peel', hint: 'get a nail under the paint, then pull', size: 38, sizes: [10, 90], what: 'strip', pow: 3, pows: [1, 14], powName: 'coats', pose: 'pinch',
    down(c) { c.peelStart(); }, move(c) { c.peelPull(); }, up(c) { c.peelEnd(); } },
  { id: 'scraper', name: 'scraper', hint: 'push the blade along, go back over a spot to dig deeper', size: 50, sizes: [15, 112], what: 'blade', pow: 2.6, pows: [1, 9], pose: 'power', model: 'scraper', shake: .3,
    move(c) { passes(c); every(c, 'n', 9, p => { const q = [p[0] - c.dir[0] * 9, p[1] - c.dir[1] * 9]; c.sim.op({ mode: C, shape: 1, a: q, b: p, dir: c.dir, rad: c.size, len: 11, pow: c.pow * c.press, flake: 20 + c.size * .28, seed: c.st.seed, reach: c.size * 1.6 + 20 }); });
      every(c, 'd', 7, p => c.flakes(p, 1.4, c.size, [c.dir[0] * .5, c.dir[1] * .5 + .15], .5, .012, .034)); every(c, 'cu', 60, p => c.curl(p));
      c.loop('scrape_metal', c.spd * .9, .85 + c.spd * .35); } },
  { id: 'key', name: 'key', hint: 'scratch your name into it', size: 1.4, sizes: [0.8, 2.6], what: 'point', pow: 3.4, pows: [1, 12], pose: 'key', model: 'key', shake: .5,
    move(c) { passes(c, 300); c.sim.op({ mode: G, a: c.a, b: c.b, dir: c.dir, rad: c.size, depth: c.T * c.pow * c.press, seed: c.st.seed, reach: c.size * 2.2 + 3 });
      every(c, 'n', 13, p => { if (rnd() < .62) c.sim.op({ mode: C, a: p, b: p, rad: rnd(5, 13), pow: rnd(1.2, 2.8) * c.press, flake: 9, seed: rnd(900), reach: 22 }); });
      every(c, 'd', 10, p => c.flakes(p, 1, 3, [0, 0], .3, .003, .011)); every(c, 'du', 16, p => c.dust(p, 1, .018, .16)); c.loop('scratch_key', c.spd * 1.1, .9 + c.spd * .5); } },
  { id: 'coin', name: 'coin', hint: 'wide, shallow, like a scratch card', size: 6, sizes: [3, 9], what: 'edge', pow: 2.6, pows: [1, 8], pose: 'key', model: 'coin', shake: .3,
    move(c) { passes(c, 260); c.sim.op({ mode: G, a: c.a, b: c.b, dir: c.dir, rad: c.size, soft: 1, depth: c.T * c.pow * c.press, seed: c.st.seed, reach: c.size * 2 + 3 });
      every(c, 'n', 26, p => c.sim.op({ mode: C, a: p, b: p, rad: rnd(8, 15), pow: 1.5, flake: 9, seed: rnd(900), reach: 26 }));
      every(c, 'd', 14, p => c.flakes(p, 1, 6, [0, 0], .3, .003, .009)); every(c, 'du', 12, p => c.dust(p, 1, .02, .14)); c.loop('scratch_key', c.spd * .8, .62 + c.spd * .3); } },
  { id: 'knife', name: 'knife', hint: 'thin deep cuts, cross them and the pieces drop', size: 0.8, sizes: [0.5, 1.6], what: 'cut', pow: 7, pows: [2, 24], pose: 'power', model: 'knife',
    move(c) { passes(c, 900); c.sim.op({ mode: G, a: c.a, b: c.b, dir: c.dir, rad: c.size, depth: c.T * c.pow * c.press, seed: c.st.seed, reach: c.size * 2 + 3 }); c.cut(); every(c, 'd', 34, p => c.flakes(p, 1, 2, [0, 0], .2, .003, .007)); c.loop('scratch_key', c.spd * .5, 1.35 + c.spd * .4); } },
  { id: 'claws', name: 'claws', hint: 'all four nails at once, size opens the fingers', size: 34, sizes: [28, 52], what: 'spread', pow: 3, pows: [1, 9], pose: 'claw', shake: .4,
    move(c) { passes(c, 340); for (let i = 0; i < 4; i++) { const k = c.nails[i], a = [c.a[0] + k[0], c.a[1] + k[1]], b = [c.b[0] + k[0], c.b[1] + k[1]];
        c.sim.op({ mode: G, a, b, dir: c.dir, rad: 3.4 - Math.abs(i - 1.3) * .5, soft: 1, depth: c.T * c.pow * c.press * (1 - Math.abs(i - 1.3) * .16), seed: c.st.seed + i, reach: 12 });
        every(c, 'n' + i, 24, p => { const q = [p[0] + k[0], p[1] + k[1]]; c.sim.op({ mode: C, a: q, b: q, rad: rnd(6, 14), pow: rnd(1.4, 3), flake: 11, seed: rnd(900), reach: 24 }); c.flakes(q, 1, 4, [c.dir[0] * .3, c.dir[1] * .3], .3, .005, .015); }); }
      c.loop('scratch_key', c.spd * 1.1, .74 + c.spd * .25); } },
  { id: 'chisel', name: 'chisel', hint: 'hold and drag, it taps its way along', size: 14, sizes: [7, 20], what: 'blade', pow: 6, pows: [2, 22], pose: 'power', model: 'chisel', shake: 1.2, tap: 1,
    move(c) { c.st.t = (c.st.t ?? .15) + c.len / (c.size * 2.2) * .15; timer(c, 't', .15, () => { const p = c.b, d = c.st.d2 = c.len > .2 ? c.dir : c.st.d2 || c.dir; c.sim.newPass(); c.sim.op({ mode: C, shape: 0, a: p, b: [p[0] + d[0] * c.size * .9, p[1] + d[1] * c.size * .9], rad: c.size * rnd(1.3, 2), pow: c.pow * c.press * rnd(.7, 1.2), flake: 15 + c.size * .3, seed: rnd(900), reach: c.size * 3.2 });
        const n = [-d[1], d[0]], w = c.size; c.sim.op({ mode: G, a: [p[0] - n[0] * w, p[1] - n[1] * w], b: [p[0] + n[0] * w, p[1] + n[1] * w], rad: 1.5, depth: c.T * 2, seed: 2, reach: 5 });
        c.kick(.5); c.flakes(p, 5, c.size * .5, [d[0] * .9, d[1] * .9 + .3], .9, .006, .024); c.dust(p, 1, .04, .2); c.hit('chisel_tap', .7); if (rnd() < .3) c.hit('chip_fall', .25, 1.3); }); } },
  { id: 'hammer', name: 'hammer', hint: 'click to swing, hold to keep swinging, harder blows knock off more', size: 44, sizes: [24, 72], what: 'knocks off', pow: 11, pows: [3, 40], pose: 'power', model: 'hammer', swing: 1,
    move(c) { timer(c, 't', .46, () => c.swing(() => { const p = c.b; blow(c, p, c.size, c.pow, 26 + c.size * .24); c.sim.op({ mode: MODE.BALL, a: p, b: p, rad: 16, len: 36, depth: c.surface(p)[0] - c.T * (c.pow * .55 + 2), seed: 1 }); c.sim.newPass(); cracks(c, p, c.size * 1.25, 6);
        c.kick(1); c.shake(5); c.flakes(p, 34, c.size * .6, [0, .3], 1.9, .008, .04); c.dust(p, 7, .09, .34); c.hit('hammer_wall', 1); c.hit('crack', .5, 1.1); setTimeout(() => c.hit('chip_fall', .4), 320); })); } },
  { id: 'brush', name: 'wire brush', hint: 'a hundred little wires, good for fading a picture out', size: 32, sizes: [16, 48], what: 'brush', pow: 1, pows: [.4, 4], pose: 'power', model: 'brush', shake: .6,
    move(c) { passes(c, 260); c.sim.op({ mode: G, tine: 26, a: c.a, b: c.b, dir: c.dir, rad: c.size, depth: c.T * c.pow * 1.5 * c.press, seed: c.st.seed, reach: c.size * 1.3 }); every(c, 'n', 34, p => c.sim.op({ mode: C, a: p, b: p, rad: rnd(6, 16), pow: 1.6, flake: 8, seed: rnd(900), reach: 26 }));
      every(c, 'd', 9, p => c.flakes(p, 1, c.size * .7, [c.dir[0] * .6, c.dir[1] * .6], .5, .002, .007)); every(c, 'du', 10, p => c.dust(p, 1, .04, .16)); c.loop('wire_brush', c.spd * 1.1, .85 + c.spd * .35); } },
  { id: 'sander', name: 'sander', hint: 'hold it flat and keep moving, the contours open up', size: 63, sizes: [38, 90], what: 'pad', pow: 1.6, pows: [.3, 6], pose: 'palm', model: 'sander', motor: 'sander', live: 1, buzz: .5,
    move(c) { c.sim.op({ mode: MODE.SAND, a: c.a, b: c.b, rad: c.size, soft: .72, depth: c.T * c.pow * c.press * c.dt * 9, seed: rnd(900), reach: c.size * 1.06 });
      timer(c, 'du', .05, () => c.dust(c.edge(c.size), 1, .05, .2)); if (rnd() < c.dt * 12) c.flakes(c.edge(c.size), 1, 2, [0, 0], .5, .002, .005); } },
  { id: 'grinder', name: 'grinder', hint: 'the disc bites deep, watch the sparks at the brick', size: 1.5, sizes: [1.2, 3.2], what: 'disc', pow: 10, pows: [3, 40], pose: 'power', model: 'grinder', motor: 'grinder', buzz: .8, shake: .4,
    move(c) { passes(c, 700); c.sim.op({ mode: G, soft: 1, a: c.a, b: c.b, dir: c.dir, rad: c.size, depth: c.T * c.pow * c.press, seed: c.st.seed, reach: c.size * 2 + 4 }); c.sim.op({ mode: MODE.HEAT, a: c.a, b: c.b, rad: 11, depth: .02, reach: 13 });
      every(c, 'n', 22, p => c.sim.op({ mode: C, a: p, b: p, rad: rnd(6, 15), pow: rnd(1.5, 4), flake: 11, seed: rnd(900), reach: 26 }));
      const deep = c.surface(c.b)[1] < 6; for (let i = 0; i < (deep ? 7 : 2); i++) c.spark(c.b, deep ? 1 : .6); timer(c, 'du', .04, () => c.dust(c.b, 1, .05, .26)); every(c, 'd', 12, p => c.flakes(p, 1, 4, [-c.dir[0], .4], 1.4, .003, .009)); } },
  { id: 'router', name: 'router', hint: 'a round bit: slow makes a channel, fast skips along, hold to sink it', size: 16, sizes: [7, 32], what: 'bit', pow: 7, pows: [2, 40], pose: 'power', model: 'router', motor: 'sander', motorRate: 1.7, buzz: .3,
    down(c) { c.st.plunge = 0; c.st.k = 0; },
    move(c) { const peck = (p, d) => { const [h] = c.surface(p); c.sim.op({ mode: MODE.BALL, a: p, b: p, rad: c.size, len: c.size, depth: h - Math.min(c.size * .8, c.T * c.pow * d), seed: 1 }); if (rnd() < .5) c.flakes(p, 2, c.size * .5, [0, .2], .8, .003, .010); if (rnd() < .4) c.dust(p, 1, .03, .16); };
      if (c.len < .25) { c.st.plunge += c.dt * .9; timer(c, 't', .09, () => peck(c.b, Math.min(1.8, .35 + c.st.plunge * .7))); } else c.st.plunge = 0;
      const half = Math.min(c.size, Math.sqrt(2 * c.size * c.T * c.pow)); every(c, 'n', half * (.22 + 1.5 * c.spd * c.spd), p => peck(p, (.8 + .2 * Math.sin(c.st.k++ * 1.9)) * (1 - .45 * c.spd) * c.press)); } },
  { id: 'heat', name: 'heat gun', hint: 'let it blister, then scrape or peel it off in sheets', size: 45, sizes: [25, 80], what: 'hot spot', pow: 1, pows: [.3, 3], pose: 'pistol', model: 'heatgun', motor: 'heat_gun', off: s => 22 + s * .8, live: 1,
    move(c) { c.sim.op({ mode: MODE.HEAT, a: c.a, b: c.b, rad: c.size, depth: c.pow * c.dt * .42, reach: c.size * 1.05 }); const st = c.st; st.hot = (st.hot || 0) + c.dt - c.len * .004; if (st.hot < 0) st.hot = 0;
      timer(c, 'sm', .09, () => c.smoke(c.b, st.hot)); if (st.hot > 1.8) timer(c, 'pop', .3, () => { const p = c.edge(c.size * .6, 1); c.sim.newPass(); c.sim.op({ mode: C, a: p, b: p, rad: rnd(14, 34), pow: 2, flake: 20, seed: rnd(900), reach: 60 }); c.flakes(p, 3, 12, [0, .1], .3, .010, .03); c.hit('peel', .12, 1.5); }); } },
  { id: 'laser', name: 'laser', hint: 'burns off exactly one clean coat at a time', size: 35, sizes: [8, 70], what: 'beam', pow: 1, pows: [1, 12], step: 1, powName: 'coats', pose: 'pistol', model: 'laser', motor: 'torch', motorRate: 1.8, off: 90, beam: 1,
    move(c) { passes(c, 1e9); const beam = (a, b, dir) => c.sim.op({ mode: MODE.LASER, a, b, dir, rad: c.size, len: 1.5, pow: Math.round(c.pow), reach: c.size + 6 });
      if (c.len > .05) { const was = c.st.ld, now = Math.atan2(c.dir[1], c.dir[0]); if (was !== undefined) { let d = now - was; d -= Math.round(d / Math.PI) * Math.PI; const k = Math.min(40, Math.ceil(Math.abs(d) * c.size / 1.4)); for (let i = 1; i < k; i++) { const t = was + d * i / k; beam(c.a, c.a, [Math.cos(t), Math.sin(t)]); } } c.st.ld = now; } beam(c.a, c.b, c.dir); const n = [-c.dir[1], c.dir[0]]; for (let i = 0; i < 5; i++) { const o = rnd(-1, 1) * c.size, p = [c.b[0] + n[0] * o, c.b[1] + n[1] * o]; if (rnd() < .5) c.spark(p, .35); if (rnd() < .4) c.dust(p, 1, .03, .3, [.55, .55, .58]); } } },
  { id: 'jet', name: 'pressure washer', hint: 'blasts loose paint off and leaves it wet', size: 36, sizes: [14, 75], what: 'fan', pow: 2.6, pows: [1, 14], pose: 'pistol', model: 'lance', motor: 'water', off: s => 50 + s * 1.5, beam: 2,
    move(c) { timer(c, 't', .11, () => { c.sim.newPass(); c.st.seed = rnd(900); }); c.sim.op({ mode: MODE.JET, shape: 0, a: c.a, b: c.b, rad: c.size, pow: c.pow * c.press * rnd(.8, 1.15), flake: 10, seed: c.st.seed || 1, reach: c.size * 1.4 });
      for (let i = 0; i < 4; i++) c.spray(c.b); timer(c, 'd', .07, () => c.flakes(c.b, 2, c.size * .4, [0, .2], 1.9, .003, .012)); timer(c, 'r', .22, () => c.drip(c.edge(c.size * .7, 1), 0)); } },
  { id: 'acid', name: 'paint stripper', hint: 'spray it on and let it run', size: 7, sizes: [4, 14], what: 'drops', pow: 1, pows: [.3, 4], pose: 'pistol', model: 'bottle', off: 100,
    down(c) { c.st.ph = 0; }, move(c) { const st = c.st, was = st.ph, P = .42; st.ph += c.dt; const k = st.ph % P; c.pump(k < .17 ? 1 : 0); c.loop('spray', k < .17 ? .5 : 0, 1.3);
      if (was === 0 || Math.floor(was / P) !== Math.floor(st.ph / P)) { const R = 16 + c.size * 2.4; c.sim.op({ mode: MODE.JET, shape: 0, a: c.b, b: c.b, rad: R, pow: 0, reach: R * 1.4 }); for (let i = 0; i < 5; i++) c.drip(c.edge(R * .8, 1), 1); for (let i = 0; i < 6; i++) c.spray(c.edge(R, 1), [.85, .87, .8]); } } },
  { id: 'spray', name: 'spray can', hint: 'put some paint back on', size: 32, sizes: [12, 80], what: 'spray', pow: 1, pows: [.2, 2], pose: 'spray', model: 'can', motor: 'spray', off: s => 35 + s * 2, colours: 1,
    move(c) { c.sim.op({ mode: MODE.SPRAY, a: c.a, b: c.b, rad: c.size * 1.5, pow: c.pow * Math.min(1, c.dt * 14 + c.len / c.size * .7), col: [...c.colour, 1], seed: rnd(900), reach: c.size * 2.6 }); if (rnd() < .4) c.dust(c.b, 1, .05, .14, c.colour); } },
  { id: 'banger', name: 'firecracker', hint: 'click to stick one on, then stand back. bigger cracker, bigger hole', size: 95, sizes: [55, 190], what: 'bang', pow: 24, pows: [6, 80], pose: 'pinch', model: 'banger',
    down(c) { const p = [...c.b], R = c.size, pow = c.pow; c.fuse(p, () => { blow(c, p, R, pow, 40 + R * .22); c.sim.newPass(); cracks(c, p, R, 11); c.sim.op({ mode: MODE.HEAT, a: p, b: p, rad: R * .75, depth: .5, reach: R }); c.shake(16); c.flakes(p, 120, R * .5, [0, .6], 3.4, .008, .05); c.dust(p, 26, .2, .5, [.45, .44, .43]); for (let i = 0; i < 70; i++) c.spark(p, 1.6); c.flash(p); c.hit('hammer_wall', 1.4, .55); c.hit('crack', 1, .8); setTimeout(() => c.hit('chip_fall', .9, .9), 420); }); } },
];
export const byId = Object.fromEntries(TOOLS.map(t => [t.id, t]));
