/* The carved pieces, made in code: turned on a lathe, then cut, and the knight sculpted from the same outline as the flat one.
   One square of the board is 1 unit. Every piece stands on y = 0 and faces -z. */
self.BC = self.BC || {};
if (self.THREE) {
  const T = THREE, { sin, cos, PI, min, max, abs, hypot, sqrt } = Math;

  /* Reads a path of absolute M, L, C and Z commands into points. */
  const trace = (d, steps) => {
    const out = [];
    for (const [, cmd, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      const n = (rest.match(/-?\d*\.?\d+/g) || []).map(Number);
      if (cmd === 'M' || cmd === 'L') for (let i = 0; i < n.length; i += 2) out.push([n[i], n[i + 1]]);
      for (let i = 0; cmd === 'C' && i < n.length; i += 6) {
        const [x0, y0] = out[out.length - 1], [x1, y1, x2, y2, x3, y3] = n.slice(i, i + 6);
        for (let k = 1; k <= steps; k++) {
          const t = k / steps, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
          out.push([a * x0 + b * x1 + c * x2 + e * x3, a * y0 + b * y1 + c * y2 + e * y3]);
        }
      }
    }
    return out;
  };

  /* A turned edge is never perfectly sharp. Splitting each corner into a tiny bevel also keeps the shading crisp on both sides. */
  const ease = (points, by = .005) => {
    const out = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
      const [p, q, r] = [points[i - 1], points[i], points[i + 1]], a = [q[0] - p[0], q[1] - p[1]], b = [r[0] - q[0], r[1] - q[1]];
      const la = hypot(...a), lb = hypot(...b);
      if (la < 1e-6) continue;
      if ((a[0] * b[0] + a[1] * b[1]) / (la * lb) > .92) { out.push(q); continue; }
      const ea = min(by, la / 3) / la, eb = min(by, lb / 3) / lb;
      out.push([q[0] - a[0] * ea, q[1] - a[1] * ea], [q[0] + b[0] * eb, q[1] + b[1] * eb]);
    }
    out.push(points[points.length - 1]);
    return out;
  };
  const turn = (d, fine, around = fine ? 60 : 40) =>
    new T.LatheGeometry(ease(trace(d, fine ? 7 : 4)).map(([x, y]) => new T.Vector2(max(0, x), y)), around);

  // Foot, collar and body follow one pattern at every size, as in a real set.
  const foot = (R, k = 1) => {
    const h = v => (v * k).toFixed(4), r = v => (R * v).toFixed(4);
    return `M0 0L${r(.94)} 0C${r(.985)} 0 ${r(1)} ${h(.012)} ${r(1)} ${h(.03)}L${r(1)} ${h(.062)}C${r(1)} ${h(.086)} ${r(.955)} ${h(.096)} ${r(.9)} ${h(.1)}`
      + `L${r(.855)} ${h(.104)}C${r(.9)} ${h(.118)} ${r(.9)} ${h(.142)} ${r(.855)} ${h(.158)}C${r(.81)} ${h(.17)} ${r(.755)} ${h(.174)} ${r(.71)} ${h(.178)}`;
  };
  const collar = (y, neck, wide) => {
    const p = v => (y + v).toFixed(4), w = v => (neck + (wide - neck) * v).toFixed(4);
    return `L${w(.1)} ${p(.007)}C${w(.62)} ${p(.011)} ${w(1)} ${p(.021)} ${w(1.02)} ${p(.036)}C${w(1)} ${p(.051)} ${w(.62)} ${p(.061)} ${w(.16)} ${p(.065)}`;
  };
  const PROFILE = {
    p: foot(.275, .92) + 'C.128 .21 .094 .3 .086 .44' + collar(.44, .086, .168) + 'L.082 .515C.122 .54 .146 .588 .146 .642C.146 .726 .082 .79 0 .79',
    r: foot(.325) + 'C.19 .225 .168 .33 .164 .53' + collar(.53, .164, .235) + 'L.178 .605C.194 .64 .242 .652 .25 .682L.25 .8L.17 .8L.17 .762L0 .755',
    b: foot(.305) + 'C.148 .228 .104 .34 .092 .565' + collar(.565, .092, .186) + 'L.098 .634C.126 .638 .142 .648 .142 .66C.142 .674 .126 .682 .1 .686L.09 .694C.138 .724 .16 .77 .16 .816C.16 .886 .102 .966 .044 1.024L.03 1.034C.046 1.042 .052 1.058 .052 1.074C.052 1.102 .032 1.124 0 1.124',
    q: foot(.345, 1.08) + 'C.168 .26 .116 .41 .102 .75' + collar(.75, .102, .21) + 'L.11 .82C.142 .824 .16 .834 .16 .848C.16 .863 .142 .871 .112 .875L.102 .885C.106 .99 .15 1.095 .208 1.21L.188 1.216C.172 1.17 .13 1.152 .1 1.168C.08 1.2 .056 1.222 .038 1.228L.032 1.236C.05 1.244 .058 1.262 .058 1.28C.058 1.312 .034 1.336 0 1.336',
    k: foot(.36, 1.12) + 'C.178 .27 .124 .43 .11 .83' + collar(.83, .11, .222) + 'L.12 .9C.152 .904 .17 .915 .17 .93C.17 .946 .152 .954 .12 .958L.11 .968C.114 1.08 .158 1.17 .2 1.262C.206 1.28 .2 1.292 .184 1.298C.14 1.32 .092 1.332 .052 1.34L.04 1.352L0 1.356',
    n: foot(.325) + 'L.2 .19L0 .192',
  };

  const merge = parts => {
    const list = parts.map(g => g.index ? g.toNonIndexed() : g), out = new T.BufferGeometry();
    for (const key of ['position', 'normal']) {
      const all = new Float32Array(list.reduce((n, g) => n + g.attributes[key].array.length, 0));
      list.reduce((at, g) => (all.set(g.attributes[key].array, at), at + g.attributes[key].array.length), 0);
      out.setAttribute(key, new T.BufferAttribute(all, 3));
    }
    return out;
  };
  const surface = (position, normal) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    return g;
  };

  /* ---- Bishop: a slanting saw cut in the mitre ---- */
  // Takes the part inside a convex region (all planes [nx, ny, nz, c] with n.p < c) out of a mesh.
  const saw = (geometry, planes) => {
    const g = geometry.toNonIndexed(), P = g.attributes.position.array, N = g.attributes.normal.array, position = [], normal = [];
    let rest = [];
    for (let i = 0; i < P.length; i += 9) rest.push([0, 3, 6].map(j => [P[i + j], P[i + j + 1], P[i + j + 2], N[i + j], N[i + j + 1], N[i + j + 2]]));
    const keep = poly => { for (let i = 1; i < poly.length - 1; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) { position.push(v[0], v[1], v[2]); normal.push(v[3], v[4], v[5]); } };
    for (const [x, y, z, c] of planes) {
      const inside = [];
      for (const poly of rest) {
        const d = poly.map(v => v[0] * x + v[1] * y + v[2] * z - c), a = [], b = [];
        poly.forEach((v, i) => {
          const j = (i + 1) % poly.length;
          (d[i] < 0 ? a : b).push(v);
          if (d[i] < 0 !== d[j] < 0) { const t = d[i] / (d[i] - d[j]), m = v.map((q, k) => q + (poly[j][k] - q) * t); a.push(m); b.push(m); }
        });
        if (a.length > 2) inside.push(a);
        if (b.length > 2) keep(b);
      }
      rest = inside;
    }
    return surface(position, normal);
  };
  const bishop = fine => {
    const body = turn(PROFILE.b, fine), outline = trace(PROFILE.b.slice(PROFILE.b.indexOf('L.09 .694')).replace('L', 'M'), 24);
    const radiusAt = y => { for (let i = 1; i < outline.length; i++) if (outline[i][1] >= y) { const [a, b] = [outline[i - 1], outline[i]]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] || 1); } return 0; };
    // The cut runs down and inwards along `way`; `across` is its thickness; it stops at `deep`.
    const angle = .93, way = [-cos(angle), -sin(angle)], across = [-way[1], way[0]], half = .0135, middle = across[0] * .118 + across[1] * .925, deep = way[0] * -.012 + way[1] * .8;
    const cut = saw(body, [[...across, 0, middle + half], [-across[0], -across[1], 0, half - middle], [...way, 0, deep]]);
    const at = (s, w, z) => [across[0] * s + way[0] * w, across[1] * s + way[1] * w, z], out = ([x, y, z]) => hypot(x, z) > radiusAt(y);
    const position = [], normal = [], quad = (a, b, c, d, n) => { for (const v of [a, b, c, a, c, d]) { position.push(...v); normal.push(...n); } };
    const reach = (s, z) => { let a = deep, b = deep - .3; if (out(at(s, a, z))) return deep; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (out(at(s, m, z))) b = m; else a = m; } return a; };
    for (let i = 0; i < 28; i++) {
      const z0 = .17 * (i / 14 - 1), z1 = .17 * ((i + 1) / 14 - 1);
      for (const e of [1, -1]) {
        const s = middle + half * e, a = [at(s, deep, z0), at(s, reach(s, z0), z0), at(s, reach(s, z1), z1), at(s, deep, z1)], n = [-across[0] * e, -across[1] * e, 0];
        quad(...(e > 0 ? a : a.reverse()), n);
      }
      if (!out(at(middle, deep, (z0 + z1) / 2))) quad(at(middle - half, deep, z0), at(middle + half, deep, z0), at(middle + half, deep, z1), at(middle - half, deep, z1), [-way[0], -way[1], 0]);
    }
    return merge([cut, surface(position, normal)]);
  };

  /* ---- Rook: six merlons round the tower ---- */
  const merlon = (from, to, r0, r1, y0, y1, steps) => {
    const position = [], normal = [], b = .006;
    const at = (a, r, y) => [r * cos(a), y, r * sin(a)];
    const quad = (p, n) => { for (const i of [0, 1, 2, 0, 2, 3]) { position.push(...p[i]); normal.push(...(n.length === 4 ? n[i] : n)); } };
    const face = (ra, ya, rb, yb, nr, ny) => { for (let i = 0; i < steps; i++) { const [a, c] = [i, i + 1].map(k => from + (to - from) * k / steps), n = q => [nr * cos(q), ny, nr * sin(q)]; quad([at(a, ra, ya), at(a, rb, yb), at(c, rb, yb), at(c, ra, ya)], [n(a), n(a), n(c), n(c)]); } };
    const s = Math.SQRT1_2;
    face(r1, y0, r1, y1 - b, 1, 0); face(r1, y1 - b, r1 - b, y1, s, s); face(r1 - b, y1, r0 + b, y1, 0, 1); face(r0 + b, y1, r0, y1 - b, -s, s); face(r0, y1 - b, r0, y0, -1, 0);
    for (const [a, e] of [[from, -1], [to, 1]]) { const p = [at(a, r0, y0), at(a, r0, y1 - b), at(a, r0 + b, y1), at(a, r1 - b, y1), at(a, r1, y1 - b), at(a, r1, y0)], n = [-sin(a) * e, 0, cos(a) * e]; for (let i = 1; i < 5; i++) for (const v of e < 0 ? [p[0], p[i], p[i + 1]] : [p[0], p[i + 1], p[i]]) { position.push(...v); normal.push(...n); } }
    return surface(position, normal);
  };
  const rook = fine => merge([turn(PROFILE.r, fine), ...Array.from({ length: 6 }, (_, i) => merlon(i * PI / 3 + .19, (i + 1) * PI / 3 - .19, .17, .25, .8, .905, fine ? 8 : 5))]);

  /* ---- Queen: the rim of the crown cut into scallops ---- */
  const queen = fine => {
    const points = 9, g = turn(PROFILE.q, fine, points * (fine ? 10 : 6)), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = hypot(x, z);
      if (y < 1.05 || r < .135) continue;
      const dip = abs(sin(Math.atan2(z, x) * points / 2)) ** .8 * .062 * min(1, max(0, (y - 1.05) / .16));
      p.setXYZ(i, x * (1 - dip * .45 / r), y - dip, z * (1 - dip * .45 / r));
    }
    // The seam where the lathe closes has two sets of vertices, whose normals have to agree again.
    g.computeVertexNormals();
    const n = g.attributes.normal, rows = g.parameters.points.length, last = g.parameters.segments * rows;
    for (let j = 0; j < rows; j++) { const v = new T.Vector3(n.getX(j) + n.getX(last + j), n.getY(j) + n.getY(last + j), n.getZ(j) + n.getZ(last + j)).normalize(); n.setXYZ(j, v.x, v.y, v.z); n.setXYZ(last + j, v.x, v.y, v.z); }
    return merge([g]);
  };

  /* ---- King: a small cross with flared arms ---- */
  const king = fine => {
    const s = new T.Shape(), c = 1.462, a = .078, w = .036, n = .017;
    const ring = [[-n, -n], [-w, -a - .034], [w, -a - .034], [n, -n], [a, -w], [a, w], [n, n], [w, a], [-w, a], [-n, n], [-a, w], [-a, -w]];
    ring.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y + c));
    const cross = new T.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelThickness: .009, bevelSize: .009, bevelSegments: fine ? 3 : 1 });
    cross.translate(0, 0, -.015);
    return merge([turn(PROFILE.k, fine), cross]);
  };

  /* ---- Knight ----
     A real knight is carved from a slab: its side view is the outline, its depth varies, and the features are cut in.
     So it is described the same way: a map of distances to the outline and a map of depths, then a skin round the solid they make. */
  const knight = fine => {
    const SX = .0103, SY = .01285, X0 = 47, FLOOR = 80, LIFT = .176;           // from the drawing's units to board units
    const outline = trace(BC.glyphs.HORSE, 7).map(([x, y]) => [(x - X0) * SX, (FLOOR - y) * SY]);
    const step = fine ? .0112 : .0145, fineStep = step / 2, left = -.36, floor = -.02, W = Math.ceil(.72 / fineStep) + 1, H = Math.ceil(.99 / fineStep) + 1;
    const smooth = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const toLine = (pts, x, y) => { let best = 1e9; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], bx = pts[i][0] - ax, by = pts[i][1] - ay, t = min(1, max(0, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by))); best = min(best, hypot(x - ax - bx * t, y - ay - by * t)); } return best; };
    const inside = (x, y) => { let on = false; for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const [xi, yi] = outline[i], [xj, yj] = outline[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) on = !on; } return on; };
    const closed = [...outline, outline[0]];
    const mouth = trace('M14 54.5C19 55.5 24 54 28.5 50', 6), jaw = trace('M47.5 47C51.5 42 52.5 35 49 28', 8), nose = trace('M22 41C26 35 30 31.5 33 26.5', 6);
    const edge = new Float32Array(W * H), depth = new Float32Array(W * H), shift = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = left + i * fineStep, y = floor + j * fineStep, gx = x / SX + X0, gy = FLOOR - y / SY, k = j * W + i;
      const d = toLine(closed, x, y) * (inside(x, y) ? -1 : 1), near = (cx, cy, r) => Math.exp(-(((gx - cx) ** 2 + (gy - cy) ** 2) / (r * r)));
      const groove = (line, w) => Math.exp(-((toLine(line, gx, gy) / w) ** 2));
      // From the shoulders to a narrow muzzle, with full cheeks.
      let t = .092 + .083 * smooth(38, 80, gy) - .03 * smooth(34, 18, gx) - .02 * smooth(26, 12, gy);
      t += .03 * near(42, 37, 10) + .012 * near(20, 51, 6) - .017 * near(29, 41, 6.5);
      const behind = smooth(-1.5, 1.5, (gx - 50) * .92 + (gy - 38) * .1);
      t -= .02 * groove(jaw, 3.2) * (.35 + .65 * behind);
      t -= .018 * groove(mouth, 1.05) + .017 * near(20.5, 48, 1.9) + .006 * groove(nose, 1.6);
      t += .016 * near(35.8, 30, 2) - .02 * (near(35.8, 30, 4.6) - near(35.8, 30, 2.7));
      // The mane: a raised band along the crest, cut into locks that also notch the silhouette.
      const mane = smooth(16, 20, gy) * (gx > 50 - (gy - 17) * .05 ? 1 : 0) * smooth(-.6, .6, (gx - 50) - 17.5 * smooth(16, 44, gy) + 4.5 * smooth(52, 80, gy));
      const lock = abs(sin((gy * .82 - gx * .62) * .3)) ** .55;
      t += mane * (.016 - .024 * (1 - lock));
      const notch = mane * smooth(-.05, 0, d) * (1 - lock) * .014;
      // Two ears, one to each side.
      const ears = smooth(18, 13.5, gy);
      t = t * (1 - ears) + .04 * ears;
      shift[k] = ears * (gx < 45.5 ? -.042 : .042);
      edge[k] = d + notch;
      depth[k] = max(.02, t);
    }
    const map = (m, x, y) => { const u = min(W - 1.001, max(0, (x - left) / fineStep)), v = min(H - 1.001, max(0, (y - floor) / fineStep)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i; return (m[k] * (1 - a) + m[k + 1] * a) * (1 - b) + (m[k + W] * (1 - a) + m[k + W + 1] * a) * b; };
    const solid = (d, t, z) => { const r = min(t * .96, .105), a = d + r, b = abs(z) - t + r; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - r; };
    const field = (x, y, z) => solid(map(edge, x, y), map(depth, x, y), z - map(shift, x, y));

    const nx = Math.ceil(.71 / step), ny = Math.ceil(.97 / step), nz = Math.ceil(.44 / step), back = -.22, value = new Float32Array(nx * ny * nz), cell = new Int32Array(nx * ny * nz).fill(-1);
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = left + i * step, y = floor + j * step, d = map(edge, x, y), t = map(depth, x, y), s = map(shift, x, y);
      for (let l = 0; l < nz; l++, k++) value[k] = solid(d, t, back + l * step - s);
    }
    const at = (i, j, l) => (j * nx + i) * nz + l, points = [], position = [], normal = [];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) for (let l = 0; l < nz - 1; l++) {
      let sx = 0, sy = 0, sz = 0, n = 0;
      const v = (a, b, c) => value[at(i + a, j + b, l + c)];
      for (const [a, b, c, e, f, g] of EDGES) {
        const p = v(a, b, c), q = v(e, f, g);
        if (p < 0 === q < 0) continue;
        const t = p / (p - q);
        sx += a + (e - a) * t; sy += b + (f - b) * t; sz += c + (g - c) * t; n++;
      }
      if (!n) continue;
      cell[at(i, j, l)] = points.length;
      points.push([left + (i + sx / n) * step, floor + (j + sy / n) * step, back + (l + sz / n) * step]);
    }
    const normals = points.map(([x, y, z]) => { const h = step * .55, a = field(x + h, y, z) - field(x - h, y, z), b = field(x, y + h, z) - field(x, y - h, z), c = field(x, y, z + h) - field(x, y, z - h), n = hypot(a, b, c) || 1; return [a / n, b / n, c / n]; });
    const put = i => { const [x, y, z] = points[i], [a, b, c] = normals[i]; position.push(z, y + LIFT, x); normal.push(c, b, a); };
    const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) < 0) return; for (const i of flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) put(i); };
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let l = 1; l < nz - 1; l++) {
      const here = value[at(i, j, l)] < 0, c = (a, b, e) => cell[at(i - a, j - b, l - e)];
      if (here !== value[at(i + 1, j, l)] < 0) quad(c(0, 0, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1), here);
      if (here !== value[at(i, j + 1, l)] < 0) quad(c(0, 0, 0), c(0, 0, 1), c(1, 0, 1), c(1, 0, 0), here);
      if (here !== value[at(i, j, l + 1)] < 0) quad(c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0), here);
    }
    return merge([turn(PROFILE.n, fine), surface(position, normal)]);
  };
  const EDGES = [];
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) EDGES.push([0, a, b, 1, a, b], [a, 0, b, a, 1, b], [a, b, 0, a, b, 1]);

  const HEIGHT = { p: .79, r: .905, n: 1.11, b: 1.124, q: 1.336, k: 1.55 }, WIDTH = { p: .275, r: .325, n: .325, b: .305, q: .345, k: .36 };
  const carve = fine => ({ p: merge([turn(PROFILE.p, fine)]), r: rook(fine), n: knight(fine), b: bishop(fine), q: queen(fine), k: king(fine) });

  BC.pieces = { carve, HEIGHT, WIDTH };
}
