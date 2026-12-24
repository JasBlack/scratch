// The five sculptures that come with the tool, as formulas: about the distance in mm to the surface, +y up, about 700 mm tall.
const { sqrt, abs, min, max, sin, cos, PI } = Math, TAU = 2 * PI, hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c);
const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * h * k / 6; };   // two forms run into each other
const carve = (a, b, k) => -melt(-a, b, k);                                                             // b is taken out of a
const egg = (x, y, z, a, b, c) => { const k = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2), l = sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2); return l < 1e-9 ? -min(a, b, c) : k * (k - 1) / l; };
const pebble = (x, y, z, a, b, c) => { const X = abs(x / a), Y = abs(y / b), Z = abs(z / c), X2 = X * sqrt(X), Y2 = Y * sqrt(Y), Z2 = Z * sqrt(Z), k = X * X2 + Y * Y2 + Z * Z2; if (k < 1e-6) return -min(a, b, c); // an egg with flatter faces
  const l = k ** .4; return (l - 1) * k / l / sqrt((X2 / a) ** 2 + (Y2 / b) ** 2 + (Z2 / c) ** 2) * min(1, l + .3); };
const limb = (x, y, z, A, B) => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], h = min(1, max(0, ((x - A[0]) * ux + (y - A[1]) * uy + (z - A[2]) * uz) / (ux * ux + uy * uy + uz * uz))), s = h * h * (3 - 2 * h);
  return hypot(x - A[0] - ux * h, y - A[1] - uy * h, z - A[2] - uz * h) - A[3] - (B[3] - A[3]) * s; };
const brick = (u, v, a, b, r) => { const p = abs(u) - a + r, q = abs(v) - b + r; return hypot(max(p, 0), max(q, 0)) + min(max(p, q), 0) - r; };

// a section swept along a closed line C(t): finds the nearest place on the line, gives section(across, along z, t)
function sweep(C, section) {
  const n = 288, S = 8, P = new Float64Array(3 * n), o = [0, 0, 0], q = [0, 0, 0], r = [0, 0, 0]; for (let i = 0; i < n; i++) { C(i / n * TAU, o); P.set(o, 3 * i); }
  return (x, y, z) => {
    let b = 1e18, m = 0; const D = i => { i = 3 * ((i + n) % n); return (x - P[i]) ** 2 + (y - P[i + 1]) ** 2 + (z - P[i + 2]) ** 2; };
    for (let i = 0; i < n; i += S) { const d = D(i); if (d < b) { b = d; m = i; } }
    for (let s = S >> 1; s; s >>= 1) for (const i of [m - s, m + s]) { const d = D(i); if (d < b) { b = d; m = i; } }
    const a = D(m - 1), c = D(m + 1); let t = (m + .5 * (a - c) / (a - 2 * b + c || 1)) / n * TAU;
    for (let k = 0; ; k++) { const e = 2e-3; C(t, o); C(t + e, q); C(t - e, r); const tx = (q[0] - r[0]) / (2 * e), ty = (q[1] - r[1]) / (2 * e), tz = (q[2] - r[2]) / (2 * e), X = x - o[0], Y = y - o[1], Z = z - o[2], l2 = tx * tx + ty * ty + tz * tz;
      if (k < 2) { const ax = (q[0] + r[0] - 2 * o[0]) / (e * e), ay = (q[1] + r[1] - 2 * o[1]) / (e * e), az = (q[2] + r[2] - 2 * o[2]) / (e * e); t += max(-.03, min(.03, (X * tx + Y * ty + Z * tz) / max(l2 * .3, l2 - X * ax - Y * ay - Z * az))); continue; }
      const h = hypot(tx, ty), ux = ty / h, uy = -tx / h, l = sqrt(l2), wx = -uy * tz / l, wy = ux * tz / l, wz = (tx * uy - ty * ux) / l; // u lies flat, w = across both
      return section(X * ux + Y * uy, X * wx + Y * wy + Z * wz, t); }
  };
}

export const FORMS = {
  hollow() { // an upright egg, scooped on both faces, the scoops meet in a hole
    const a = -.2, c = cos(a), s = sin(a);
    return (x, y, z) => { const X = c * x - s * y, Y = s * x + c * y, w = 1 - .2 * Y / 345; let d = egg(X / w, Y, z / w, 222, 350, 178) * .97;
      const hole = hypot(X - 28 - .25 * z, (Y - 62) * .8) - sqrt(62 * 62 + .3 * z * z);
      const front = egg(X - 40, Y - 40, z - 225, 175, 250, 150), back = egg(X + 5, Y - 85, z + 230, 140, 190, 140);
      return carve(d, melt(melt(front, hole, 90), melt(back, hole, 90), 40), 9); };
  },
  ribbon() { // an endless band with one half turn, heavy at the foot
    return sweep((t, o) => { o[0] = 226 * cos(t) + 22 * sin(2 * t); o[1] = 268 * sin(t); o[2] = 56 * sin(2 * t + .35); }, (u, v, t) => { const a = t / 2 + .5, c = cos(a), s = sin(a), m = .5 - .5 * sin(t); return brick(c * u + s * v, c * v - s * u, 90 + 2 * m, 32 + 44 * m * m, 9); });
  },
  knot() { // one tube tied through itself, swelling and thinning once on the way round
    return sweep((t, o) => { const r = 200 + 92 * cos(3 * t); o[0] = r * sin(2 * t); o[1] = r * cos(2 * t); o[2] = 112 * sin(3 * t); }, (u, v, t) => hypot(u, v) - 66 - 12 * sin(t - .6));
  },
  stones() { // four worn stones balanced on each other, grown together where they touch
    const S = [[6, -240, 0, 200, 118, 166, .06, -.25], [-40, -74, 16, 128, 82, 118, -.15, .6], [34, 92, -10, 184, 104, 140, .17, .2], [-34, 262, 8, 106, 88, 94, -.14, .9]].map(([x, y, z, a, b, c, t, q]) => [x, y, z, a, b, c, cos(t), sin(t), cos(q), sin(q)]);
    return (x, y, z) => { let d = 1e9;
      for (const [a, b, c, A, B, C, ct, st, cq, sq] of S) { const X = x - a, Y = y - b, Z = z - c, u = ct * X + st * Y, v = ct * Y - st * X, p = cq * u + sq * Z, w = cq * Z - sq * u; d = melt(d, pebble(p, v, w, A, B, C), 46); }
      return d; };
  },
  twist() { // a square column wound up, its middle parted like the eye of a needle
    return (x, y, z) => { const a = y * .0056, c = cos(a), s = sin(a), u = c * x - s * z, v = s * x + c * z, h = y / 350, m = max(0, 1 - h * h);
      const d = carve(brick(u, v, 66 + 84 * m * m, 66 + 26 * m, 8), abs(u) - 62 * m * m * m + 26, 10) * .84; return max(d, hypot(x, y + 550, z) - 900, hypot(x, y - 550, z) - 900); };
  }
};
