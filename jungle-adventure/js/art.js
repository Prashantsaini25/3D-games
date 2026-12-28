/* Paint. Everything wears the patterns of Gond painting from the forests of central India: a strong ground colour filled with rows of dashes and dots. */
self.JA = self.JA || {};
{
  const T = THREE, { PI, sin, cos, abs } = Math;
  T.ColorManagement.legacyMode = false;
  const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const sheet = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  const map = (canvas, rx = 1, ry = 1) => { const t = new T.CanvasTexture(canvas); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };

  /* Rows of marks on a ground: 'dash', 'dot', 'scale' (little arches) or 'chevron'. Tiles without a seam. */
  const pattern = (ground, marks, kind = 'dash', rows = 8) => sheet(256, 256, (g, w) => {
    const u = w / rows;
    g.fillStyle = ground; g.fillRect(0, 0, w, w); g.lineCap = 'round';
    for (let j = 0; j < rows; j++) {
      const hue = marks[j % marks.length], y = (j + .5) * u; g.strokeStyle = g.fillStyle = hue;
      for (let i = -1; i <= rows; i++) {
        const x = (i + (j % 2) * .5) * u; g.beginPath();
        if (kind === 'dot') { g.arc(x + u / 2, y, u * .2, 0, 7); g.fill(); continue; }
        g.lineWidth = u * .2;
        if (kind === 'dash') { g.moveTo(x + u * .2, y); g.lineTo(x + u * .72, y); } else if (kind === 'scale') g.arc(x + u / 2, y - u * .3, u * .42, .15 * PI, .85 * PI); else { g.moveTo(x + u * .1, y + u * .22); g.lineTo(x + u * .5, y - u * .22); g.lineTo(x + u * .9, y + u * .22); }
        g.stroke();
      }
    }
  });
  const cloth = {};
  const paint = (ground, marks, kind = 'dash', rows = 8, rx = 1, ry = 1) => { const key = [ground, marks, kind, rows, rx, ry].join(); return cloth[key] || (cloth[key] = marks ? new T.MeshLambertMaterial({ map: map(pattern(ground, marks, kind, rows), rx, ry) }) : new T.MeshLambertMaterial({ color: ground })); };

  /* Many shapes in one mesh, each with its own colour; one shared texture of pale dashes gives all of them their marks. */
  class Heap {
    constructor() { this.position = []; this.normal = []; this.uv = []; this.color = []; }
    add(geometry, matrix, hue, tile = 1) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry; if (matrix) g.applyMatrix4(matrix);
      const c = new T.Color(hue), { position: p, normal: n, uv: t, color: own } = g.attributes;
      for (let i = 0; i < p.count; i++) { this.position.push(p.getX(i), p.getY(i), p.getZ(i)); this.normal.push(n.getX(i), n.getY(i), n.getZ(i)); this.uv.push(t ? t.getX(i) * tile : 0, t ? t.getY(i) * tile : 0); own ? this.color.push(c.r * own.getX(i), c.g * own.getY(i), c.b * own.getZ(i)) : this.color.push(c.r, c.g, c.b); }
      return this;
    }
    geometry() { const g = new T.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new T.Float32BufferAttribute(this[k], n)); return g; }
  }
  let marked = null;
  const heapPaint = () => marked || (marked = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, map: map(pattern('#8d8d8d', ['#ffffff', '#ffffff', '#c9c9c9'], 'dash', 8)) }));
  const place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));

  /* A tube along points [x, y, z, radius]. */
  const tube = (points, sides = 6) => {
    const position = [], normal = [], uv = [], rings = [], up = new T.Vector3(0, 0, 1); let run = 0;
    points.forEach((q, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], along = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new T.Vector3().crossVectors(along, up).normalize(), f = new T.Vector3().crossVectors(s, along);
      if (i) run += Math.hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1], q[2] - points[i - 1][2]);
      rings.push(Array.from({ length: sides + 1 }, (_, k) => { const t = k / sides * 2 * PI, n = s.clone().multiplyScalar(cos(t)).addScaledVector(f, sin(t)); return { p: [q[0] + n.x * q[3], q[1] + n.y * q[3], q[2] + n.z * q[3]], n: n.toArray(), t: [run * .5, k / sides] }; }));
    });
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) for (const v of [rings[i - 1][k], rings[i - 1][k + 1], rings[i][k + 1], rings[i - 1][k], rings[i][k + 1], rings[i][k]]) { position.push(...v.p); normal.push(...v.n); uv.push(...v.t); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); return g;
  };
  /* A pointed leaf, folded a little along its rib, growing up from the origin. */
  const leaf = light => { const s = light ? [[0, 0], [.2, .42], [0, 1]] : [[0, 0], [.17, .25], [.2, .5], [.12, .8], [0, 1]], position = [], normal = [], uv = []; for (const e of [-1, 1]) for (let i = 1; i < s.length; i++) for (const [x, y] of [[0, s[i - 1][1]], s[i - 1], s[i], [0, s[i - 1][1]], s[i], [0, s[i][1]]]) { position.push(x * e, y, abs(x) * .35); normal.push(-.3 * e, .25, .92); uv.push(x * 1.5 * e + .06, y * .9); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); return g; };

  /* The arc of dashes that the staff leaves in the air; one texture for every place. */
  let arc = null;
  const sweep = () => arc || (arc = map(sheet(256, 256, c => { c.lineCap = 'round'; [[118, '#fff6d8', 11], [99, '#ffb347', 9], [81, '#fff6d8', 8], [65, '#f2784b', 7]].forEach(([r, hue, w], j) => { c.strokeStyle = hue; c.lineWidth = w; const n = Math.round(r / 5); for (let i = 0; i < n; i++) { const a = (i + j % 2 * .5) / n * 2 * PI; c.beginPath(); c.arc(128, 128, r, a, a + 2 * PI / n * .55); c.stroke(); } }); })));

  const THEMES = {
    morning: { sky: ['#f39a1f', '#f8b83a', '#fbd873'], sun: ['#d8432a', '#fff2c4', '#f7a81f'], base: '#17394a', marks: ['#f6dfa0', '#ec7a3c'], grass: ['#3f9f4d', '#2a7c48'], trunk: ['#9c3a2c', '#235a7c', '#5c2a4a'], leaf: [['#1d7a62', '#2f9c6c'], ['#c8452e', '#e2703a'], ['#22648a', '#2f86a0']], light: ['#fff0d0', '#7c8f8a'], back: 'trees' },
    monsoon: { sky: ['#0f5f6c', '#2f8f90', '#a5d8c0'], sun: ['#f3e6b8', '#2b7f86', '#f0b04a'], base: '#40203f', marks: ['#f3c757', '#79c9b6'], grass: ['#74b83c', '#4d9440'], trunk: ['#19394f', '#7b2f3e', '#2c5a4a'], leaf: [['#0f5a5e', '#1c7a70'], ['#e0983a', '#eeb754'], ['#17496a', '#2a6d8a']], light: ['#eafaf0', '#6d98a0'], back: 'trees', rain: true },
    cave: { sky: ['#150f38', '#2a1c5c', '#5b3f94'], sun: ['#e96f4f', '#2a1c5c', '#f3b65c'], base: '#0d3340', marks: ['#ff9d62', '#5cc9bb'], grass: ['#3fb8a0', '#2a8d86'], trunk: ['#3c2a78', '#54307c', '#2c3a86'], leaf: [['#6a3f9c', '#8a55b4'], ['#2f5fa8', '#3f7fc0'], ['#b04a80', '#cc6690']], light: ['#e8dcff', '#8a80c4'], back: 'cave' },
    dusk: { sky: ['#6d1436', '#c2323a', '#f79a4c'], sun: ['#ffd98a', '#c2323a', '#ffefc0'], base: '#2c1c3c', marks: ['#ffcb6e', '#ec5a57'], grass: ['#c9862e', '#a3622c'], trunk: ['#43183f', '#5e2038', '#2c2450'], leaf: [['#4c1d4c', '#6e2a58'], ['#8a2440', '#b03a44'], ['#2f2a5e', '#463a78']], light: ['#ffdcb0', '#a06a80'], back: 'temple', square: true },
    night: { sky: ['#0e0f36', '#1f1c5a', '#5a3c92'], sun: ['#f6f0d2', '#2c2a70', '#b9c6ee'], base: '#3a1240', marks: ['#f7d268', '#ea6fae'], grass: ['#39b59a', '#238a84'], trunk: ['#24397c', '#522a78', '#1c5478'], leaf: [['#1f5f96', '#2f82b4'], ['#a83a86', '#cc5a9c'], ['#256f74', '#36968c']], light: ['#dfe4ff', '#7a7cc4'], back: 'trees', fireflies: true },
    grotto: { sky: ['#072a40', '#0f5166', '#3f9fa0'], sun: ['#bff0dc', '#0f5166', '#f0c060'], base: '#2c1a4a', marks: ['#8fe0cc', '#f4b45a'], grass: ['#5fbf5a', '#3f9850'], trunk: ['#15506c', '#2a3a78', '#1a6a68'], leaf: [['#177a78', '#2a9c8c'], ['#2a5fa0', '#3f82bc'], ['#c07838', '#dc9a4c']], light: ['#e0fff4', '#6aa4b0'], back: 'cave', fireflies: true },
    canopy: { sky: ['#3f9fd4', '#8fcbe0', '#fdf0c4'], sun: ['#f0562f', '#fff6d8', '#f7b02c'], base: '#6b2530', marks: ['#ffd87a', '#f08a5c'], grass: ['#58a83c', '#3a8a40'], trunk: ['#7a3526', '#2c5f58', '#8a4a24'], leaf: [['#2f8f45', '#55ac4a'], ['#7ab03a', '#9ec64a'], ['#1f7a62', '#34987a']], light: ['#fffbe6', '#8ab0a8'], back: 'crowns' },
  };
  JA.art = { random, sheet, map, pattern, paint, Heap, heapPaint, place, tube, leaf, sweep, THEMES };
}
