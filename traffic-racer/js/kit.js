/* A small modelling kit: everything in the game is built from curved surfaces, rounded boxes and turned shapes.
   Models look towards minus z, stand on y = 0, and carry for each corner a colour, a shade and the kind of material. */
(() => {
  const TR = globalThis.TR, T = THREE, { clamp, mix } = TR.math, { PI, sin, cos, hypot, abs, min, max, sqrt } = Math;
  const lin = hex => { const c = new T.Color(hex).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
  const KIND = { plain: 0, paint: 1, glass: 2, metal: 3, picture: 4, tail: 5, left: 6, right: 7, head: 8, cloth: 9, leaf: 10, window: 11, glow: 12 };
  const norm = v => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  class Kit {
    constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.k = []; this.i = []; this.at = null; }
    // Everything added inside `how` is moved, turned and scaled: { x, y, z, rx, ry, rz, s }
    with(how, make) { const old = this.at, m = new T.Matrix4().compose(new T.Vector3(how.x || 0, how.y || 0, how.z || 0), new T.Quaternion().setFromEuler(new T.Euler(how.rx || 0, how.ry || 0, how.rz || 0, 'YXZ')), new T.Vector3(...(Array.isArray(how.s) ? how.s : [how.s || 1, how.s || 1, how.s || 1]))); this.at = old ? old.clone().multiply(m) : m; make(this); this.at = old; return this; }
    corner(p, n, look, uv, shade = 1) {
      if (this.at) { const v = new T.Vector3(...p).applyMatrix4(this.at), e = this.at.elements, w = new T.Vector3(...n); const m = new T.Matrix3().getNormalMatrix(this.at); w.applyMatrix3(m).normalize(); p = [v.x, v.y, v.z]; n = [w.x, w.y, w.z]; void e; }
      const c = look.rgb || (look.rgb = lin(look.color || '#ffffff')), box = look.uv; this.p.push(...p); this.n.push(...n); this.c.push(c[0], c[1], c[2], (look.shade ?? 1) * shade); this.k.push(KIND[look.kind || 'plain']);
      if (uv && box) this.u.push(mix(box[0], box[2], uv[0]), mix(box[1], box[3], uv[1])); else this.u.push(...(uv || [0, 0])); return this.p.length / 3 - 1;
    }
    face(a, b, c, d) { this.i.push(a, b, c); if (d !== undefined) this.i.push(a, c, d); }
    // A curved surface: fn(u, v) gives a point for u and v from 0 to 1. `out` says where the outside is: a point inside the thing, or a function.
    surface(fn, nu, nv, look, { out = null, shade = null, uv = (u, v) => [u, v] } = {}) {
      const e = 1e-3, normal = (u, v, again = true) => { const a = sub(fn(min(1, u + e), v), fn(max(0, u - e), v)), b = sub(fn(u, min(1, v + e)), fn(u, max(0, v - e))), c = cross(a, b); return hypot(...c) < 1e-9 && again ? normal(mix(u, .5, .02), mix(v, .5, .02), false) : norm(c); };        // at the tip of a dome the surface has no width: look a little beside it
      let flip = false; if (out) { let sum = 0; for (const [u, v] of [[.5, .5], [.3, .4], [.7, .6]]) { const q = fn(u, v), m = normal(u, v), d = typeof out === 'function' ? out(q) : sub(q, out); sum += m[0] * d[0] + m[1] * d[1] + m[2] * d[2]; } flip = sum < 0; }
      const at = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, q = fn(u, v); let m = normal(u, v); if (flip) m = m.map(x => -x); at.push(this.corner(q, m, look, uv(u, v), shade ? shade(q, u, v) : 1)); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at[j * (nu + 1) + i], b = at[j * (nu + 1) + i + 1], c = at[(j + 1) * (nu + 1) + i + 1], d = at[(j + 1) * (nu + 1) + i]; if (flip) this.face(a, d, c, b); else this.face(a, b, c, d); }
      return this;
    }
    // A flat four-cornered piece; the corners go round against the clock as seen from outside: lower left, lower right, upper right, upper left
    quad(a, b, c, d, look, shade = null) { const n = norm(cross(sub(b, a), sub(d, a))), s = shade || [1, 1, 1, 1], uv = [[0, 1], [1, 1], [1, 0], [0, 0]], at = [a, b, c, d].map((q, k) => this.corner(q, n, look, uv[k], s[k])); this.face(...at); return this; }
    // A box around the middle (x, y, z) with rounded edges
    box(x, y, z, w, h, d, look, r = 0) {
      const half = [w / 2, h / 2, d / 2];
      for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
        const a = (axis + 1) % 3, b = (axis + 2) % 3, line = k => r ? [-half[k], -half[k] + r, half[k] - r, half[k]] : [-half[k], half[k]], A = line(a), B = line(b), at = [];
        for (const bv of B) for (const av of A) {
          const q = [0, 0, 0]; q[axis] = side * half[axis]; q[a] = av; q[b] = bv; let n = [0, 0, 0]; n[axis] = side;
          if (r) { const inner = q.map((v, k) => clamp(v, -half[k] + r, half[k] - r)); n = norm(sub(q, inner)); for (let k = 0; k < 3; k++) q[k] = inner[k] + n[k] * r; }
          at.push(this.corner([q[0] + x, q[1] + y, q[2] + z], n, look, [(axis === 0 ? (bv * -side) / half[b] : axis === 1 ? bv / half[b] : (av * side) / half[a]) * .5 + .5, axis === 1 ? av / half[a] * .5 + .5 : .5 - (axis === 0 ? av / half[a] : bv / half[b]) * .5]));
        }
        const m = A.length; for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < m - 1; i++) { const q = [j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i].map(k => at[k]); if (side > 0) this.face(...q); else this.face(q[0], q[3], q[2], q[1]); }
      }
      return this;
    }
    // A turned shape around an axis through (x, y, z): points are [radius, along the axis]
    turned(x, y, z, points, look, { n = 16, axis = 'y', from = 0, to = 2 * PI, sharp = true } = {}) {
      const put = (r, h, a) => axis === 'y' ? [x + r * cos(a), y + h, z + r * sin(a)] : axis === 'x' ? [x + h, y + r * cos(a), z + r * sin(a)] : [x + r * cos(a), y + r * sin(a), z + h];
      const rows = sharp ? points.slice(1).map((q, k) => [points[k], q]) : [points];
      for (const row of rows) {
        const at = row.map((q, j) => { const p0 = row[max(0, j - 1)], p1 = row[min(row.length - 1, j + 1)], dr = p1[0] - p0[0], dh = p1[1] - p0[1], l = hypot(dr, dh) || 1; return Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n, o = put(0, 0, 0), d = sub(put(dh / l, -dr / l, a), o); return this.corner(put(q[0], q[1], a), d, look, [i / n, j / (row.length - 1)]); }); });
        const turn = axis === 'y'; for (let j = 0; j < at.length - 1; j++) for (let i = 0; i < n; i++) { const q = [at[j][i], at[j + 1][i], at[j + 1][i + 1], at[j][i + 1]]; if (turn) this.face(...q); else this.face(q[0], q[3], q[2], q[1]); }
      }
      return this;
    }
    // A round bar from a to b
    bar(a, b, r, look, n = 6, r2 = r) {
      const d = norm(sub(b, a)), s = norm(cross(d, abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), t = cross(d, s), ring = (q, rr) => Array.from({ length: n + 1 }, (_, i) => { const w = i / n * 2 * PI, m = [0, 1, 2].map(k => s[k] * cos(w) + t[k] * sin(w)); return this.corner([0, 1, 2].map(k => q[k] + m[k] * rr), m, look, [i / n, 0]); });
      const A = ring(a, r), B = ring(b, r2); for (let i = 0; i < n; i++) this.face(A[i], A[i + 1], B[i + 1], B[i]); return this;
    }
    // Shares corners' shade: darker near the ground and wherever `fn` says
    shadeBy(fn) { for (let q = 0; q < this.k.length; q++) this.c[q * 4 + 3] *= fn(this.p[q * 3], this.p[q * 3 + 1], this.p[q * 3 + 2], this.n[q * 3 + 1]); return this; }
    add(other, how = {}) { const m = new T.Matrix4().compose(new T.Vector3(how.x || 0, how.y || 0, how.z || 0), new T.Quaternion().setFromEuler(new T.Euler(how.rx || 0, how.ry || 0, how.rz || 0, 'YXZ')), new T.Vector3(...(Array.isArray(how.s) ? how.s : [how.s || 1, how.s || 1, how.s || 1]))), nm = new T.Matrix3().getNormalMatrix(m), v = new T.Vector3(), base = this.k.length; for (let q = 0; q < other.k.length; q++) { v.set(other.p[q * 3], other.p[q * 3 + 1], other.p[q * 3 + 2]).applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.set(other.n[q * 3], other.n[q * 3 + 1], other.n[q * 3 + 2]).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); } this.c.push(...other.c); this.u.push(...other.u); this.k.push(...other.k); for (const i of other.i) this.i.push(base + i); return this; }
    get triangles() { return this.i.length / 3; }
    geometry() {
      const g = new T.BufferGeometry(), n8 = v => Math.round(clamp(v, -1, 1) * 127), c8 = v => Math.round(clamp(v) ** (1 / 2.2) * 255);
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); const n = new Int8Array(this.k.length * 4); for (let q = 0; q < this.k.length; q++) { n[q * 4] = n8(this.n[q * 3]); n[q * 4 + 1] = n8(this.n[q * 3 + 1]); n[q * 4 + 2] = n8(this.n[q * 3 + 2]); }
      g.setAttribute('normal', new T.BufferAttribute(n, 4, true)); const c = new Uint8Array(this.k.length * 4); for (let q = 0; q < this.k.length; q++) { for (let k = 0; k < 3; k++) c[q * 4 + k] = c8(this.c[q * 4 + k]); c[q * 4 + 3] = Math.round(clamp(this.c[q * 4 + 3]) * 255); }
      g.setAttribute('aColor', new T.BufferAttribute(c, 4, true)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('aKind', new T.BufferAttribute(new Float32Array(this.k), 1)); g.setIndex(this.i); return g;
    }
  }

  // ---- A body with rounded edges, given by cuts across it ----
  // cuts: [z, half width, bottom, top, how far the side leans in at the top]; front and back are rounded with the radius `ends`.
  class Hull {
    constructor(cuts, { round = .08, low = .06, crown = .02, ends = [.08, .08] } = {}) { this.cuts = cuts.slice().sort((a, b) => a[0] - b[0]); Object.assign(this, { round, low, crown, ends }); this.z0 = this.cuts[0][0]; this.z1 = this.cuts[this.cuts.length - 1][0]; }
    cut(z) {
      const c = this.cuts; let k = 0; while (k < c.length - 2 && z > c[k + 1][0]) k++; const a = c[k], b = c[k + 1], t = clamp((z - a[0]) / (b[0] - a[0])), p = c[max(0, k - 1)], q = c[min(c.length - 1, k + 2)];
      const out = [1, 2, 3, 4].map(m => { const slope = (l, r, h) => (r[0] - l[0]) ? (r[m] - l[m]) / (r[0] - l[0]) * h : 0, h = b[0] - a[0]; let s0 = k ? slope(p, b, h) : slope(a, b, h), s1 = k < c.length - 2 ? slope(a, q, h) : slope(a, b, h); const d = b[m] - a[m]; if (d === 0) s0 = s1 = 0; else { s0 = clamp(s0 / d, 0, 3) * d; s1 = clamp(s1 / d, 0, 3) * d; } const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[m] + (t3 - 2 * t2 + t) * s0 + (3 * t2 - 2 * t3) * b[m] + (t3 - t2) * s1; });
      const [f, r] = this.ends, d0 = z - this.z0, d1 = this.z1 - z, off = (d, e) => d < e ? e - sqrt(max(0, e * e - (e - d) ** 2)) : 0, less = max(off(d0, f), off(d1, r)); out[0] -= less; out[1] += less * .8; out[2] -= less; return out;
    }
    // v from 0 to 1 goes round one half: under the floor, up the side (.2 to .65), over the edge and along the top (.78 to 1)
    point(z, v, side = 1, lift = 0) {
      const [w, y0, y1, lean] = this.cut(z), r = min(this.round, (y1 - y0) * .45), l = min(this.low, (y1 - y0) * .45), wt = w - lean; let x, y, nx = 0, ny = 0;
      if (v < .1) { x = (w - l) * v / .1; y = y0; ny = -1; } else if (v < .2) { const a = (v - .1) / .1 * PI / 2; x = w - l + l * sin(a); y = y0 + l - l * cos(a); nx = sin(a); ny = -cos(a); }
      else if (v < .65) { const t = (v - .2) / .45; x = mix(w, wt, t); y = mix(y0 + l, y1 - r, t); nx = 1; ny = lean / (y1 - y0 + .01); } else if (v < .78) { const a = (v - .65) / .13 * PI / 2; x = wt - r + r * cos(a); y = y1 - r + r * sin(a); nx = cos(a); ny = sin(a); }
      else { x = (wt - r) * (1 - (v - .78) / .22); y = y1 + this.crown * (1 - (x / max(.01, wt - r)) ** 2); ny = 1; nx = .02; }
      const m = hypot(nx, ny) || 1; return [side * (x + nx / m * lift), y + ny / m * lift, z];
    }
    // the whole body, with flat ends
    build(kit, look, { nz = 16, shade = null } = {}) {
      const zs = [], [f, r] = this.ends, { z0, z1 } = this; for (let k = 0; k < 4; k++) zs.push(z0 + f * (1 - cos(k / 4 * PI / 2))); for (let k = 0; k <= nz; k++) zs.push(mix(z0 + f, z1 - r, k / nz)); for (let k = 3; k >= 0; k--) zs.push(z1 - r * (1 - cos(k / 4 * PI / 2)));
      const vs = [0, .1, .15, .2, .35, .5, .65, .6933, .7367, .78, .89, 1], zAt = u => { const q = u * (zs.length - 1), k = min(zs.length - 2, Math.floor(q)); return mix(zs[k], zs[k + 1], q - k); }, vAt = v => { const q = v * (vs.length - 1), k = min(vs.length - 2, Math.floor(q)); return mix(vs[k], vs[k + 1], q - k); };
      for (const side of [1, -1]) { kit.surface((u, v) => this.point(zAt(u), vAt(v), side), zs.length - 1, vs.length - 1, look, { out: q => [q[0], q[1] - (this.cut(q[2])[1] + this.cut(q[2])[2]) / 2, 0], shade }); }
      for (const [z, d] of [[z0, -1], [z1, 1]]) { const ring = [...vs.map(v => this.point(z, v, 1)), ...vs.slice(0, -1).reverse().map(v => this.point(z, v, -1))], c = this.cut(z), mid = kit.corner([0, (c[1] + c[2]) / 2, z], [0, 0, d], look, [.5, .5], shade ? shade([0, (c[1] + c[2]) / 2, z]) : 1), at = ring.map(q => kit.corner(q, [0, 0, d], look, [0, 0], shade ? shade(q) : 1)); for (let k = 0; k < at.length - 1; k++) if (d > 0) kit.face(mid, at[k], at[k + 1]); else kit.face(mid, at[k + 1], at[k]); }
      return this;
    }
    // How far out the side is at a height, and a wheel arch that lies on it
    reach(z, y) { const [w, y0, y1, lean] = this.cut(z), r = min(this.round, (y1 - y0) * .45), l = min(this.low, (y1 - y0) * .45); return mix(w, w - lean, clamp((y - y0 - l) / max(.01, y1 - r - y0 - l))); }
    arch(kit, z, y, r, look, { lift = .006, down = PI * .56 } = {}) { for (const s of [1, -1]) kit.surface((u, v) => { const a = mix(-down, down, u), q = r * v, yy = y + q * cos(a), zz = z + q * sin(a); return [s * (this.reach(zz, yy) + lift), yy, zz]; }, 14, 3, look, { out: [0, y, z] }); }
    // A picture over the whole flat end; `box` says which part of the end the picture fills: [x0, y0, x1, y1]
    end(kit, look, [x0, y0, x1, y1], { back = true, lift = .006, n = 12 } = {}) { const z = back ? this.z1 : this.z0, s = back ? 1 : -1, half = Array.from({ length: n + 1 }, (_, k) => this.point(z, k / n < .5 ? k / n * .4 / .5 * .5 : mix(.2, 1, (k / n - .5) * 2), 1)), ring = [...half, ...half.slice(0, -1).reverse().map(([x, y, zz]) => [-x, y, zz])], put = q => kit.corner([q[0], q[1], z + s * lift], [0, 0, s], look, [clamp((q[0] * s - x0) / (x1 - x0)), clamp(1 - (q[1] - y0) / (y1 - y0))]), c = this.cut(z), mid = put([0, (c[1] + c[2]) / 2]), at = ring.map(put); for (let k = 0; k < at.length - 1; k++) if (back) kit.face(mid, at[k], at[k + 1]); else kit.face(mid, at[k + 1], at[k]); }
    // A piece that lies on the side of the body: a window, a stripe, a door line
    side(kit, zA, zB, vA, vB, look, { lift = .008, nu = 6, nv = 3, both = true, slantA = 0, slantB = 0 } = {}) { for (const s of both ? [1, -1] : [1]) kit.surface((u, v) => { const q = mix(vA, vB, v); return this.point(mix(zA + slantA * v, zB + slantB * v, u), q, s, lift); }, nu, nv, look, { out: q => [q[0], 0, 0], uv: (u, v) => [s > 0 ? 1 - u : u, 1 - v] }); }
    // A piece that lies on the top, from x = -wide to wide
    top(kit, zA, zB, wide, look, { lift = .008, nu = 6, nv = 6, wideB = wide } = {}) { kit.surface((u, t) => { const z = mix(zA, zB, u), w = mix(wide, wideB, u), x = mix(-w, w, t), [hw, , y1, lean] = this.cut(z), r = min(this.round, .4), inner = max(.01, hw - lean - r); return [x, y1 + this.crown * (1 - min(1, abs(x) / inner) ** 2) + lift, z]; }, nu, nv, look, { out: () => [0, 1, 0], uv: (u, t) => [t, u] }); }
  }

  TR.kit = { Kit, Hull, KIND, lin };
})();
