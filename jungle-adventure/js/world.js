/* The place a level is played in: earth, water, plants, the things to find, and the forest behind. */
self.JA = self.JA || {};
{
  const T = THREE, { art, TILE } = JA, { random, sheet, map, paint, Heap, heapPaint, place, tube, leaf } = art, { PI, sin, cos, min, max, floor, hypot, abs } = Math;
  const BACK = -2.6, FRONT = 1.35, Q = 4;

  /* How deep every point of the earth lies below its surface, four samples to a tile. The rows of dashes follow this depth, as they follow outlines in a painting.
     Red: the depth. Green: how far below the grass above it. Blue: whether the nearest surface is a wall at its side. */
  const depths = (level, square) => {
    const { W, H, grid } = level, w = W * Q, h = H * Q, deep = new Float32Array(w * h), under = new Float32Array(w * h), flank = new Uint8Array(w * h), hidden = (c, r) => level.inner.some(i => c >= i.x && c < i.x + i.w && r >= i.y && r < i.y + i.h);
    const full = new Uint8Array(W * H); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) full[r * W + c] = grid[r * W + c] === TILE.SOLID || hidden(c, r) ? 1 : 0;
    const solid = (c, r) => full[max(0, min(H - 1, r)) * W + max(0, min(W - 1, c))] === 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const c = i / Q | 0, r = j / Q | 0; if (!solid(c, r)) continue;
      const x = (i + .5) / Q, y = (j + .5) / Q; let best = 4, across = false;
      for (let b = r - 4; b <= r + 4; b++) for (let a = c - 4; a <= c + 4; a++) if (!solid(a, b)) { const dx = max(a - x, x - a - 1, 0), dy = max(b - y, y - b - 1, 0), d = square ? max(dx, dy) : hypot(dx, dy); if (d < best) { best = d; across = dy === 0; } }
      deep[j * w + i] = best; flank[j * w + i] = across ? 255 : 0;
      let up = 0; while (up < 4 && solid(c, r + up)) up++; under[j * w + i] = up ? r + up - y : 0;
    }
    const at = (x, y) => { const u = max(0, min(w - 1.001, x * Q - .5)), v = max(0, min(h - 1.001, y * Q - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * w + i; return (deep[k] * (1 - a) + deep[k + 1] * a) * (1 - b) + (deep[k + w] * (1 - a) + deep[k + w + 1] * a) * b; };
    const data = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { data[i * 4] = deep[i] * 63; data[i * 4 + 1] = min(4, under[i]) * 63; data[i * 4 + 2] = flank[i]; data[i * 4 + 3] = 255; }
    const t = new T.DataTexture(data, w, h, T.RGBAFormat); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
    return { solid, hidden, at, texture: t };
  };
  const earthPaint = (level, theme, texture, more) => {
    const m = new T.MeshLambertMaterial({ color: '#ffffff', ...more }), c = v => ({ value: new T.Color(v) }), uniforms = { uDeep: { value: texture }, uSize: { value: new T.Vector2(level.W, level.H) }, uBase: c(theme.base), uA: c(theme.marks[0]), uB: c(theme.marks[1]), uGrass: c(theme.grass[0]), uGrass2: c(theme.grass[1]) };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float side; varying float vSide; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = side; vAt = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uDeep; uniform vec2 uSize; uniform vec3 uBase, uA, uB, uGrass, uGrass2; varying float vSide; varying vec3 vAt;
float edge( float d, float w ) { return smoothstep( w, -w, d ); }`).replace('#include <color_fragment>', `
{
  vec4 known = texture2D( uDeep, vAt.xy / uSize ); vec2 far = known.rg * 255. / 63.;
  float d = vSide > .5 ? far.r : .9 + vAt.z * -.55, run = vSide > .5 ? vAt.x + vAt.y : vAt.y * 1.2;
  float band = d / .4, i = floor( band ), f = abs( fract( band ) - .5 ), kind = mod( i, 3. ), len = kind == 1. ? .36 : .62, s = run / len + i * .37;
  float g = abs( fract( s ) - .5 ), soft = fwidth( band ) * .7, softs = fwidth( run / len ) * .7;
  float mark = kind == 1. ? edge( length( vec2( g * .9, f ) ) - .24, soft ) : edge( f - .13, soft ) * edge( g - .33, softs );
  if ( vSide > .5 && i < .5 && ( far.g < .62 || known.b < .5 ) ) mark = 0.;
  vec3 paint = mix( uBase, kind == 1. ? uB : uA, mark * mix( .92, .22, smoothstep( .4, 3.2, d ) ) );
  float turf = .3 + .09 * sin( vAt.x * 5.1 ) + .06 * sin( vAt.x * 11.7 + 1. );
  if ( vSide > .5 ) paint = mix( paint, mix( uGrass, uGrass2, edge( .13 - far.g, .02 ) ), edge( far.g - turf, .03 ) );
  if ( vSide < .25 ) { float blade = edge( abs( fract( vAt.x * 2.3 + floor( vAt.z * 3. ) * .5 ) - .5 ) - .13, .06 ) * edge( abs( fract( vAt.z * 3. ) - .5 ) - .3, .08 ); paint = mix( uGrass, uGrass2, blade ); }
  diffuseColor.rgb = paint;
}`);
    };
    m.customProgramCacheKey = () => 'earth';
    return m;
  };
  const earth = (level, field, wanted) => {
    const position = [], normal = [], side = [], { W, H } = level, z = (x, y) => { const k = 1 - min(1, field.at(x, y) / .7); return FRONT - .5 * k * k; };
    const put = (vs, n, s) => { for (const i of [0, 1, 2, 0, 2, 3]) { position.push(...vs[i]); normal.push(...(n[0].length ? n[i] : n)); side.push(s); } };
    const lean = (x, y) => { const e = .1, n = new T.Vector3((z(x - e, y) - z(x + e, y)) / (2 * e), (z(x, y - e) - z(x, y + e)) / (2 * e), 1); return n.normalize().toArray(); };
    for (let r = -9; r < H + 16; r++) for (let c = -18; c < W + 18; c++) {   // on past the top of the level, where tall screens see the roof of a cave
      if (!wanted(c, r)) continue;
      const n = field.at(c + .5, r + .5) < 1.6 ? 4 : 1;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [c + a / n, r + b / n]); put(q.map(([x, y]) => [x, y, z(x, y)]), q.map(([x, y]) => lean(x, y)), 1); }
      const f = FRONT - .4, open = (a, b) => !wanted(a, b);
      if (open(c, r + 1)) put([[c, r + 1, f], [c + 1, r + 1, f], [c + 1, r + 1, BACK], [c, r + 1, BACK]], [0, 1, 0], 0);
      if (open(c, r - 1) && r > -9) put([[c, r, BACK], [c + 1, r, BACK], [c + 1, r, f], [c, r, f]], [0, -1, 0], .3);
      if (open(c + 1, r)) put([[c + 1, r, f], [c + 1, r, BACK], [c + 1, r + 1, BACK], [c + 1, r + 1, f]], [1, 0, 0], .3);
      if (open(c - 1, r)) put([[c, r, BACK], [c, r, f], [c, r + 1, f], [c, r + 1, BACK]], [-1, 0, 0], .3);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('side', new T.Float32BufferAttribute(side, 1)); return g;
  };

  /* A tree as the Gond painters draw it: a trunk that sways, branches that end in curls, and leaves in rows along both sides. */
  const tree = (seed, trunk, leaves, light) => {
    const r = random(seed), heap = new Heap(), tall = 7 + r() * 5, lean = (r() - .5) * 2.4, stem = t => [lean * t * t + sin(t * 5 + seed) * .35 * t, -1 + tall * t, 0, .62 * (1 - t) ** .8 + .13];
    heap.add(tube(Array.from({ length: 12 }, (_, i) => stem(i / 11)), 8), null, trunk, 2);
    for (let k = 0; k < 5; k++) { const a = k / 5 * 2 * PI + r(); heap.add(tube([[0, .4, 0, .3], [cos(a) * .7, -.4, sin(a) * .7, .24], [cos(a) * 1.4, -1.1, sin(a) * 1.4, .12]], 5), null, trunk, 2); }
    const sprig = (x, y, z, turn, size) => heap.add(leaf(light), place(x, y, z, (r() - .5) * .8, (r() - .5) * .9, turn, size), leaves[r() < .5 ? 0 : 1], 1);
    const n = 9 + floor(r() * 4);
    for (let b = 0; b < n; b++) {
      const t = .4 + .6 * b / (n - 1), [x0, y0] = stem(t), way = b % 2 ? 1 : -1, long = (3.6 - t * 1.7) * (.8 + r() * .4), out = (r() - .5) * 2.6, pts = []; let x = x0, y = y0, z = 0, a = .35 + t * .7;
      for (let i = 0; i <= 13; i++) { const u = i / 13; pts.push([x, y, z, .17 * (1 - u) + .045]); a += u > .55 ? .5 * (u - .4) * 2.4 : -.03; x += way * cos(a) * long / 11; y += sin(a) * long / 11; z += out / 13; }
      heap.add(tube(pts, 5), null, trunk, 2);
      for (let i = 2; i < 13; i += light ? 2 : 1) { const [px, py, pz] = pts[i], q = Math.atan2(pts[i + 1][1] - py, pts[i + 1][0] - px); for (const e of [1, -1]) sprig(px, py, pz, q - PI / 2 + e * .85, (light ? 1.05 : .75) + r() * .35); }
    }
    return heap.geometry();
  };
  const fern = (seed, leaves) => { const r = random(seed), heap = new Heap(); for (let k = 0; k < 9; k++) { const a = (k / 8 - .5) * 2.5, long = 1.2 + r() * .8; for (let i = 1; i < 8; i++) { const u = i / 8, q = a * (.5 + u * .7), x = sin(q) * long * u, y = cos(q) * long * u; for (const e of [1, -1]) heap.add(leaf(), place(x, y, (r() - .5) * .5, 0, 0, -q + e * 1.05, .5 * (1.15 - u) + .1), leaves[k % 2], 1); } } return heap.geometry(); };
  const spire = (seed, hues) => { const r = random(seed), heap = new Heap(), tall = 5 + r() * 6; heap.add(tube(Array.from({ length: 10 }, (_, i) => { const t = i / 9; return [sin(t * 6 + seed) * .3 * t, tall * t, 0, (1.3 * (1 - t) ** 1.3 + .05) * (1 + .12 * sin(i * 2.2))]; }), 9), null, hues[seed % hues.length], 3); return heap.geometry(); };
  const column = (seed, hues) => { const heap = new Heap(), r = random(seed), tall = 6 + r() * 5, hue = hues[seed % hues.length], box = (w, y, h, c = hue) => heap.add(new T.BoxGeometry(w, h, w), place(0, y + h / 2, 0), c, 1); box(2.6, -1, .8); box(2.1, -.2, .5, hues[(seed + 1) % 3]); heap.add(new T.CylinderGeometry(.72, .8, tall, 12), place(0, tall / 2 + .3, 0), hue, 3); box(1.9, tall + .2, .4, hues[(seed + 1) % 3]); box(2.5, tall + .6, .7); if (seed % 3) for (let i = 0; i < 4; i++) box(2.3 - i * .5, tall + 1.3 + i * .6, .6, hues[(seed + i) % 3]); return heap.geometry(); };

  const build = (level, renderer, phone) => {
    const theme = art.THEMES[level.theme], scene = new T.Scene(), r = random(level.W * 7), { W, H, grid } = level, field = depths(level, theme.square), g = (c, y) => c < 0 || c >= W || y < 0 || y >= H ? 0 : grid[y * W + c], moving = [], bin = [field.texture], own = t => { bin.push(t); return t; };   // own: textures that go when this place goes
    scene.background = new T.Color(theme.sky[1]); scene.fog = new T.Fog(theme.sky[2], 24, 84);
    const sun = new T.DirectionalLight(theme.light[0], 1.05); sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 60 }); sun.shadow.normalBias = .04; sun.shadow.bias = -.0006;
    scene.add(sun, sun.target, new T.HemisphereLight(theme.light[0], theme.light[1], .5));

    // The sky, with the sun (or moon) as a wheel of dashes.
    const sky = new T.Mesh(new T.PlaneGeometry(420, 120), new T.MeshBasicMaterial({ fog: false, depthWrite: false, map: own(map(sheet(8, 256, (c, w, h) => { const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(.18, theme.sky[0]); f.addColorStop(.42, theme.sky[1]); f.addColorStop(.62, theme.sky[2]); c.fillStyle = f; c.fillRect(0, 0, w, h); }))) }));
    sky.renderOrder = -3;
    const wheel = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ fog: false, depthWrite: false, transparent: true, map: own(map(sheet(1024, 1024, c => { c.translate(512, 512); c.fillStyle = theme.sun[0]; c.beginPath(); c.arc(0, 0, 250, 0, 7); c.fill(); c.lineCap = 'round'; for (let j = 0; j < 13; j++) { const rad = 40 + j * 36, n = floor(rad / (j % 3 === 1 ? 4.4 : 7)), inside = rad < 250; c.strokeStyle = c.fillStyle = inside ? j % 2 ? theme.sun[1] : theme.sun[2] : j % 2 ? theme.sun[0] : theme.sun[1]; c.globalAlpha = inside ? 1 : max(0, 1 - (j - 6) / 8); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; c.beginPath(); if (j % 3 === 1) { c.arc(cos(a) * rad, sin(a) * rad, 6, 0, 7); c.fill(); } else { c.lineWidth = 9; c.arc(0, 0, rad, a, a + 2 * PI / n * .52); c.stroke(); } } } }))) }));
    wheel.scale.setScalar(58); wheel.renderOrder = -2; scene.add(sky, wheel);

    // ---- The earth
    const ground = new T.Mesh(earth(level, field, (c, y) => field.solid(c, y) && !(y >= 0 && field.hidden(c, y) && g(c, y) !== TILE.SOLID)), earthPaint(level, theme, field.texture)); ground.castShadow = ground.receiveShadow = true; scene.add(ground);
    // Hidden rooms look like solid earth until the hero is inside.
    const lids = level.inner.map(i => { const m = new T.Mesh(earth(level, field, (c, y) => c >= i.x && c < i.x + i.w && y >= i.y && y < i.y + i.h && ![TILE.SOLID, TILE.ROCK].includes(g(c, y))), earthPaint(level, theme, field.texture, { transparent: true })); m.renderOrder = 3; scene.add(m); const back = new T.Mesh(new T.PlaneGeometry(i.w, i.h), new T.MeshLambertMaterial({ color: new T.Color(theme.base).multiplyScalar(.55) })); back.position.set(i.x + i.w / 2, i.y + i.h / 2, BACK + .02); scene.add(back); return { ...i, m, k: 1 }; });

    // ---- Growing things on the ground and in the air
    const near = new Heap(), blade = leaf(), tufts = [], run = (kind, act) => { for (let y = 0; y < H; y++) for (let c = 0; c < W; c++) if (g(c, y) === kind && g(c - 1, y) !== kind) { let n = 1; while (g(c + n, y) === kind) n++; act(c, y, n); } };
    for (let c = -18; c < W + 18; c++) for (let y = 0; y < H; y++) if (field.solid(c, y) && !field.solid(c, y + 1) && y < H - 1) {
      const bare = [TILE.THORN, TILE.WATER].includes(g(c, y + 1)); if (bare) continue;
      for (let i = 0; i < 4; i++) tufts.push([c + r(), y + .97, i < 2 ? .72 + r() * .2 : -.9 - r() * 1.6, .28 + r() * .3 + (i > 1 ? .15 : 0), (r() - .5) * .9]);
      if (r() < .1 && c > 0 && c < W) near.add(fern(floor(r() * 99), theme.leaf[floor(r() * 3)]), place(c + .5, y + .9, -2.1, 0, 0, 0, .8 + r() * .5), '#ffffff');
    }
    const grass = new T.InstancedMesh(blade, new T.MeshLambertMaterial({ side: T.DoubleSide }), tufts.length); tufts.forEach(([x, y, z, s, a], i) => { grass.setMatrixAt(i, place(x, y, z, 0, 0, a, s * .8, s, s)); grass.setColorAt(i, new T.Color(theme.grass[i % 3 ? 0 : 1])); }); grass.frustumCulled = false; scene.add(grass);
    const dye = (geometry, matrix, hue, tile) => near.add(geometry, matrix, hue, tile), leaves = theme.leaf[0];
    run(TILE.LEDGE, (c, y, n) => {
      if (theme.square) { dye(new T.BoxGeometry(n, .36, 2.5), place(c + n / 2, y + .82, -.35), theme.trunk[1], 2); dye(new T.BoxGeometry(n - .5, .3, 1.9), place(c + n / 2, y + .5, -.45), theme.trunk[0], 2); return; }
      dye(new T.CylinderGeometry(.3, .24, n + .5, 9), place(c + n / 2, y + .72, -.2, 0, 0, PI / 2, 1, 1, 3.6), theme.trunk[(c + y) % 3], 3);
      for (let i = 0; i < n * 3; i++) dye(leaf(), place(c + r() * n, y + .62, .8 + r() * .1, .3, 0, PI + (r() - .5) * 1.2, .45 + r() * .35), leaves[i % 2], 1);
      for (let i = 0; i < n * 4; i++) dye(leaf(), place(c + r() * n, y + .92, .1 - r() * 1.1, 0, 0, (r() - .5) * 2, .24 + r() * .14), theme.grass[i % 2], 1);
    });
    run(TILE.THORN, (c, y, n) => { for (let i = 0; i < n * 7; i++) { const x = c + .1 + r() * (n - .2), s = .5 + r() * .45; dye(new T.ConeGeometry(.13, s, 5), place(x, y + s / 2 - .05, .75 - r() * 2.4, (r() - .5) * .5, 0, (r() - .5) * .8), i % 3 ? '#d43a4a' : '#ffb0a0', 1); } });
    for (let c = 0; c < W; c++) for (let y = 0; y < H; y++) if (g(c, y) === TILE.VINE && g(c, y - 1) !== TILE.VINE) { let n = 1; while (g(c, y + n) === TILE.VINE) n++; for (const o of [-.13, .13]) dye(tube(Array.from({ length: n * 3 + 1 }, (_, i) => [c + .5 + sin(i * 1.05 + o * 12) * .12, y + i / 3, -.35, .07]), 5), null, theme.grass[1], 1); for (let i = 0; i < n * 3; i++) dye(leaf(), place(c + .5, y + i / 3, -.28, .3, 0, (i % 2 ? 1 : -1) * 1.75, .5), theme.grass[0], 1); }
    if (near.position.length) { const m = new T.Mesh(near.geometry(), heapPaint()); m.castShadow = m.receiveShadow = true; scene.add(m); }

    // ---- Behind: hills in rows, one beyond the other, with forest, spires or ruins on them, thinning out into the haze
    const rise = []; for (let c = -40; c < W + 40; c++) { let y = 0; while (y < H - 1 && field.solid(c, y)) y++; rise.push(y || null); }
    rise.forEach((y, i) => { if (y === null) rise[i] = rise[i - 1] ?? 4; });
    const lay = rise.map((_, i) => { let sum = 0, n = 0; for (let k = max(0, i - 9); k <= min(rise.length - 1, i + 9); k++) { sum += rise[k]; n++; } return min(sum / n, 10); }), sunk = theme.back === 'crowns' ? 5.5 : 1.7;
    const hill = (x, row) => { const i = max(0, min(lay.length - 1.01, x + 40)), k = i | 0; return lay[k] + (lay[k + 1] - lay[k]) * (i - k) - sunk - row * .25 + (.5 + row * .45) * (sin(x * .24 / (1 + row * .5) + row * 2) + .5 * sin(x * .53 / (1 + row * .5) + row)); };
    const ribbon = (z, hue, edge, way) => { const long = W + 120, n = floor(long / 1.2), heap = { position: [], normal: [], uv: [], color: [] }, c = new T.Color(hue); for (let i = 0; i < n; i++) { const x0 = -60 + i * 1.2, x1 = x0 + 1.2, y0 = edge(x0), y1 = edge(x1), far = 26 * way; for (const [x, y, d] of [[x0, y0 - far, 26], [x1, y1 - far, 26], [x1, y1, 0], [x0, y0 - far, 26], [x1, y1, 0], [x0, y0, 0]]) { heap.position.push(x, y, z); heap.normal.push(0, .35, .94); heap.uv.push(x / 7, -d / 7); heap.color.push(c.r, c.g, c.b); } } const m = new T.Mesh(Heap.prototype.geometry.call(heap), heapPaint()); scene.add(m); };
    const make = { trees: light => Array.from({ length: phone ? 3 : 6 }, (_, i) => tree(i * 13 + 5, theme.trunk[i % 3], theme.leaf[i % 3], light)), cave: () => Array.from({ length: 6 }, (_, i) => spire(i * 5 + 1, [...theme.trunk, ...theme.leaf.map(l => l[0])])), temple: light => [...Array.from({ length: 5 }, (_, i) => column(i + 1, theme.trunk)), tree(18, theme.trunk[0], theme.leaf[1], light), tree(31, theme.trunk[2], theme.leaf[0], light)] };
    make.crowns = make.trees; const close = make[theme.back](false), distant = theme.back === 'cave' ? close : make[theme.back](true), cave = theme.back === 'cave', roof = (x, row) => 20.5 - row * .4 + sin(x * .3 + row) * .8;
    [[-6, 12, .85], [-13, 11, 1.05], [-24, 8, 1.2], [-41, 7, 1.35]].forEach(([z, step, size], row) => {
      const hues = cave ? theme.trunk : theme.leaf.map(l => l[0]), hue = new T.Color(hues[(row + 2) % 3]).multiplyScalar(row ? .8 : .55), kinds = row < 2 ? close : distant;
      ribbon(z - 1.2, hue, x => hill(x, row), 1); if (cave) ribbon(z - 1.2, hue, x => roof(x, row), -1);
      for (let x = -34 + r() * step; x < W + 34; x += step * (.45 + r() * 1.1)) {
        const m = new T.Mesh(kinds[floor(r() * kinds.length)], heapPaint()), s = size * (.75 + r() * .45), hang = cave && r() < .5;
        m.position.set(x, hang ? roof(x, row) + .6 : hill(x, row) + (row > 1 ? .4 : .7) * s, z - r()); m.scale.set(s * (r() < .5 ? -1 : 1), hang ? -s : s, s); scene.add(m);
      }
    });

    // ---- Rain: slanting rows of dashes that fall behind the path and a few before it
    if (theme.rain) for (const [z, n, size, pace] of [[-3.2, 60, 1, 17], [-9, 70, 1.3, 15], [2.4, 9, .8, 21]]) {
      const heap = new Heap(), tall = 26, wide = 44; for (let i = 0; i < n * (phone ? .6 : 1); i++) { const x = r() * wide, y = r() * tall; for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) heap.add(new T.PlaneGeometry(.035 * size, .75 * size), place((a - .5) * wide + x - wide / 2, b * tall + y, 0, 0, 0, -.16), '#ffffff'); }
      const m = new T.Mesh(heap.geometry(), new T.MeshBasicMaterial({ color: '#dff6ee', transparent: true, opacity: z > 0 ? .3 : .5, depthWrite: false, fog: false })); m.frustumCulled = false; m.renderOrder = z > 0 ? 5 : 0; scene.add(m);
      moving.push((k, p, ease, camera) => { m.position.set(Math.round(camera.position.x / wide) * wide - k * pace * .16 % wide, camera.position.y - 13 - k * pace % tall, z); });
    }

    // ---- Water
    const ripple = (ground, light, pale) => own(map(sheet(256, 256, (c, w) => { c.fillStyle = ground; c.fillRect(0, 0, w, w); c.lineCap = 'round'; for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { c.strokeStyle = j % 2 ? light : pale; c.lineWidth = 6; c.beginPath(); const x = (i + (j % 2) * .5) * 64, y = j * 32 + 16; c.moveTo(x, y); c.quadraticCurveTo(x + 14, y - 11, x + 30, y); c.quadraticCurveTo(x + 38, y + 5, x + 44, y); c.stroke(); } })));
    const foam = paint('#eefcf5', ['#8fdcdc'], 'dot', 4, 6, .25);
    for (const w of level.pools) {
      const long = w.x1 - w.x0 + .1, mid = (w.x0 + w.x1) / 2, front = ripple('#1b86a0', '#d9f7ee', '#5fc6cf'), top = ripple('#4fc0c6', '#e9fbf2', '#93e2da'); front.repeat.set(long / 4, 3); top.repeat.set(long / 4, .85);
      const o = new T.Group(), side = new T.Mesh(new T.PlaneGeometry(long, 12), new T.MeshLambertMaterial({ map: front, transparent: true, opacity: .9 })), face = new T.Mesh(new T.PlaneGeometry(long, 3.4), new T.MeshLambertMaterial({ map: top })), lip = new T.Mesh(new T.PlaneGeometry(long, .13), foam);
      side.position.set(0, -6, .75); face.rotation.x = -PI / 2; face.position.z = -.95; lip.position.set(0, -.06, .77); face.receiveShadow = true; o.add(side, face, lip); o.position.set(mid, w.y, 0); scene.add(o);
      moving.push(k => { front.offset.x = k * .12; top.offset.x = k * .1; o.position.y = w.y + sin(k * 1.6) * .06; });
    }
    // A waterfall: a sheet of falling strokes with waves along its edges, foam where it lands, and the cliff it comes from.
    for (const f of level.falls) {
      const flow = own(map(sheet(256, 512, (c, w, h) => { const q = random(5), hues = ['#e9fbf4', '#7fd8dc', '#2f9fb6', '#bff0ea', '#58c3cf']; c.fillStyle = '#43b2c4'; c.fillRect(0, 0, w, h); c.lineCap = 'round'; for (let i = 0; i < 12; i++) { const x = (i + .5) * w / 12, long = 50 + q() * 70, step = h / Math.round(h / (long + 44)), from = q() * h; c.strokeStyle = hues[i % 5]; c.lineWidth = 9; for (let y = -h; y < 2 * h; y += step) { c.beginPath(); c.moveTo(x, from + y); c.lineTo(x, from + y + step - 40); c.stroke(); } } }), f.w / 6, f.h / 11)), wet = level.pools.find(q => f.x > q.x0 - f.w / 2 && f.x < q.x1 + f.w / 2)?.y ?? f.y - 4, low = wet - .3, tall = f.y + f.h - 4 - low, g0 = new T.PlaneGeometry(f.w, tall, 14, 30), at = g0.attributes.position;
      for (let i = 0; i < at.count; i++) { const x = at.getX(i), y = at.getY(i), e = x / f.w * 2, up = max(0, y - tall / 2 + 1.4); at.setX(i, x * (1 + .035 * sin(y * 1.9 + e * 2))); at.setZ(i, .45 * cos(e * 1.4) - up * up * .9); } g0.computeVertexNormals();
      const m = new T.Mesh(g0, new T.MeshLambertMaterial({ map: flow, transparent: true, opacity: .95, side: T.DoubleSide })); m.position.set(f.x, low + tall / 2, 1.2); m.renderOrder = 4; scene.add(m);
      const cliff = new Heap(); for (let i = 0; i < 9; i++) { const x = f.x + (i - 4) * (f.w + 2.4) / 9, top = low + tall - r() * 1.4, z = -3.6 - r() * .6; cliff.add(tube([[x, low - 4, z, 1], [x, low + tall * .4, z, .9], [x, top - .5, z, .8], [x, top, z, .35]], 8), null, theme.trunk[i % 3], 3); } scene.add(new T.Mesh(cliff.geometry(), heapPaint()));
      const spray = new T.InstancedMesh(new T.SphereGeometry(.3, 10, 8), new T.MeshLambertMaterial({ color: '#f2fdf8' }), 16), o = new T.Object3D(); spray.frustumCulled = false; scene.add(spray);
      moving.push((k, p, ease) => { flow.offset.y = k * .55; const inside = abs(p.x - f.x) < f.w / 2 + .6 && p.y < low + tall; m.material.opacity += ((inside ? .32 : .95) - m.material.opacity) * ease(5); for (let i = 0; i < 16; i++) { const u = (k * 1.3 + i * .37) % 1; o.position.set(f.x + (i / 15 - .5) * (f.w + .5), wet + .05 + sin(u * PI) * .35, 1.25 + (i % 3) * .18); o.scale.setScalar(.35 + sin(u * PI) * .65); o.updateMatrix(); spray.setMatrixAt(i, o.matrix); } spray.instanceMatrix.needsUpdate = true; });
    }

    // ---- Things to use and to find
    const mesh = (geometry, material, x, y, z = -.2) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; }, group = (...m) => { const o = new T.Group(); o.add(...m); scene.add(o); return o; };
    const cap = paint('#d8352f', ['#fff1d0'], 'dot', 6, 2, 1), foot = paint('#fbe6bd', ['#d89a50'], 'dash', 6), springs = level.springs.map(s => { const o = group(mesh(new T.CylinderGeometry(.2, .28, .5, 10), foot, 0, .25), mesh(new T.SphereGeometry(.85, 20, 10, 0, 7, 0, PI / 2), cap, 0, .38)); o.children[1].scale.y = .55; o.position.set(s.x, s.y, 0); return { ...s, o, k: 0 }; });
    const bark = paint('#7a3f24', ['#f2c879', '#d9863e'], 'dash', 6, 1, 2), slabPaint = paint('#5d6a7c', ['#cfd8dc', '#8fa2b0'], 'chevron', 6), rafts = level.rafts.map(q => { const o = new T.Group(); for (let i = 0; i < 4; i++) { const m = mesh(new T.CylinderGeometry(.22, .22, q.w + (i % 2) * .2, 9), bark, 0, .2, .75 - i * .55); m.rotation.z = PI / 2; o.add(m); } for (const e of [-1, 1]) o.add(mesh(new T.BoxGeometry(.14, .5, 2.3), paint('#f0b53a'), e * q.w * .34, .2, -.05)); scene.add(o); return o; });
    const stones = level.stones.map(q => { const m = mesh(new T.BoxGeometry(q.w, .42, 2), slabPaint, 0, .2, -.2); const o = group(m, mesh(new T.ConeGeometry(q.w * .42, .5, 5), slabPaint, 0, -.2, -.2)); o.children[1].rotation.x = PI; return o; });
    const boulder = paint('#a3522c', ['#ffd58a', '#f29a4e'], 'dash', 6), rocks = new Map(); for (let c = 0; c < W; c++) for (let y = 0; y < H; y++) if (g(c, y) === TILE.ROCK) { const o = group(...[0, 1, 2].map(i => { const m = mesh(new T.DodecahedronGeometry(.56 + r() * .1), boulder, (r() - .5) * .2, (r() - .5) * .15, .75 - i * 1.05); m.rotation.set(r() * 6, r() * 6, 0); return m; })); o.position.set(c + .5, y + .5, 0); rocks.set(c + ',' + y, o); }
    const brass = paint('#d99a26', ['#fff0b8'], 'dot', 8), clay = paint('#b5482c', ['#ffd58a'], 'chevron', 6), flameShape = () => new T.SphereGeometry(.16, 10, 8), lamps = level.lamps.map(l => { const flame = new T.Mesh(flameShape(), new T.MeshBasicMaterial({ color: '#ffe58a' })), halo = new T.Sprite(glow('#ffb84a')); flame.position.set(0, 1.62, 0); halo.position.copy(flame.position); halo.scale.setScalar(0); flame.scale.setScalar(.001); const o = group(mesh(new T.CylinderGeometry(.16, .3, 1.2, 10), clay, 0, .6, 0), mesh(new T.CylinderGeometry(.42, .2, .28, 14), brass, 0, 1.32, 0), flame, halo); o.position.set(l.x, l.y, -1.25); return { flame, halo, k: 0 }; });
    let bell = null; if (level.bell) { const { x, y } = level.bell, red = paint('#c2362f', ['#ffe0a0', '#f7a83a'], 'chevron', 6, 1, 3), curve = [[0, 1], [.2, .98], [.34, .8], [.42, .4], [.6, .08], [.66, 0], [.55, 0], [0, .1]].map(([a, b]) => new T.Vector2(a, b)), body = mesh(new T.LatheGeometry(curve, 24), brass, 0, -1.05, 0), clap = mesh(new T.SphereGeometry(.16, 10, 8), brass, 0, -1.12, 0), hang = new T.Group(); hang.add(body, clap); hang.position.y = 2.95; const arch = [mesh(new T.BoxGeometry(3.6, .4, .8), red, 0, 3.3, 0), mesh(new T.BoxGeometry(2.6, .35, .7), red, 0, 3.7, 0)]; for (const e of [-1, 1]) arch.push(mesh(new T.CylinderGeometry(.2, .26, 3.2, 10), red, e * 1.35, 1.6, 0)); for (let i = 0; i < 14; i++) arch.push(mesh(new T.SphereGeometry(.11, 8, 6), paint(i % 2 ? '#ff9d1f' : '#ffd23f'), -1.35 + i * .208, 3 - sin(i / 13 * PI) * .35, .5)); const o = group(...arch, hang); o.position.set(x, y, -1); o.scale.setScalar(1.4); bell = { hang, k: 9 }; }
    let door = null; if (level.door) { const { x, y } = level.door, swirl = new T.Mesh(new T.CircleGeometry(.85, 32), new T.MeshBasicMaterial({ map: wheel.material.map, transparent: true })), halo = new T.Sprite(glow('#ffe08a')); swirl.position.set(0, .95, -1.5); halo.position.set(0, 1, -1.3); halo.scale.setScalar(4); const o = group(mesh(new T.TorusGeometry(.95, .2, 8, 28), brass, 0, .95, -1.5), swirl, halo); o.position.set(x, y, 0); moving.push(k => { swirl.rotation.z = -k * 1.4; }); door = o; }
    const coinMesh = new T.InstancedMesh(new T.CylinderGeometry(.27, .27, .09, 18).rotateX(PI / 2), [paint('#e8a51c'), paint('#f9c22e', ['#fff6cf'], 'dot', 4), paint('#f9c22e', ['#fff6cf'], 'dot', 4)], max(1, level.coins.length)); coinMesh.castShadow = true; coinMesh.frustumCulled = false; scene.add(coinMesh);
    const gem = new T.MeshPhongMaterial({ color: '#e0183f', emissive: '#7a0420', shininess: 120, flatShading: true }), rubies = level.rubies.map(q => { const o = group(new T.Mesh(new T.OctahedronGeometry(.42), gem), new T.Sprite(glow('#ff6a80'))); o.children[1].scale.setScalar(1.8); o.children[0].scale.set(.85, 1.15, .85); o.position.set(q.x, q.y, -.1); return o; });
    const fruit = paint('#ef4a5c', ['#ffe3d8'], 'dot', 7), hearts = level.hearts.map(q => { const o = group(mesh(new T.SphereGeometry(.24, 12, 10), fruit, -.15, .1, 0), mesh(new T.SphereGeometry(.24, 12, 10), fruit, .15, .1, 0), mesh(new T.ConeGeometry(.35, .5, 14), fruit, 0, -.2, 0)); o.children[2].rotation.x = PI; o.position.set(q.x, q.y, -.1); return o; });
    let flies = null; if (theme.fireflies) { const n = phone ? 70 : 150, at = new Float32Array(n * 3), home = Array.from({ length: n }, () => [r() * W, 3 + r() * 17, 1.5 - r() * 9, r() * 9]); const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(at, 3)); flies = new T.Points(q, new T.PointsMaterial({ map: glow('#ffe98a').map, size: .5, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); flies.frustumCulled = false; scene.add(flies); moving.push(k => { home.forEach(([x, y, z, f], i) => at.set([x + sin(k * .5 + f) * 1.4, y + sin(k * .8 + f * 3) * .8, z], i * 3)); q.attributes.position.needsUpdate = true; }); }

    // ---- The gates of the arena: rows of stakes that rise out of the ground
    const gates = level.arena ? [level.arena.a, level.arena.b].map((c, i) => { const o = group(...[.8, .1, -.6, -1.3, -2].flatMap(z => [mesh(new T.CylinderGeometry(.27, .33, 5.4, 8), paint(theme.trunk[1], theme.marks, 'chevron', 5, 1, 3), 0, 2.2, z), mesh(new T.ConeGeometry(.3, .8, 8), paint(theme.marks[0]), 0, 5.3, z)])); o.position.set(c + .5, level.arena.y - 6.2, 0); return { o, side: i ? 'right' : 'left' }; }) : [];

    const dot = new T.Object3D(), half = 1e-4;
    return {
      scene, sun, theme, springs, rocks, lamps, bell, door,
      /* Brings everything but the hero and the animals up to date: `k` blends between the last two steps of the rules, `dt` is the time since the last picture. */
      show(sim, t, dt, k, camera) {
        const p = sim.p, ease = rate => 1 - Math.exp(-rate * dt); moving.forEach(f => f(t, p, ease, camera));
        scene.fog.near = camera.position.z - 1; scene.fog.far = camera.position.z + 58;
        sky.position.set(camera.position.x, camera.position.y - 6, camera.position.z - 130); wheel.position.set(camera.position.x + 13, camera.position.y + 7, camera.position.z - 122); wheel.rotation.z = t * .02;
        const mix = (a, b) => a + (b - a) * k;
        sim.coins.forEach((c, i) => { dot.position.set(c.x, c.y + sin(t * 2.6 + c.x) * .07, -.1); dot.rotation.y = t * 2.8 + c.x * .4; dot.scale.setScalar(c.got ? half : 1); dot.updateMatrix(); coinMesh.setMatrixAt(i, dot.matrix); }); coinMesh.instanceMatrix.needsUpdate = true;
        rubies.forEach((o, i) => { o.visible = !sim.rubies[i].got; o.children[0].rotation.y = t * 1.6; o.position.y = sim.rubies[i].y + sin(t * 2 + i) * .1; }); hearts.forEach((o, i) => { o.visible = !sim.hearts[i].got; o.rotation.y = sin(t * 2) * .6; });
        rafts.forEach((o, i) => { const q = sim.rafts[i]; o.position.set(mix(q.px, q.x), mix(q.py, q.y), 0); o.rotation.z = sin(t * 1.4 + i) * .02; });
        stones.forEach((o, i) => { const q = sim.stones[i], shake = q.state === 'loose' ? sin(t * 70) * .05 : 0; o.position.set(q.x + shake, mix(q.py, q.y), 0); o.visible = !(q.state === 'gone' && q.t > 1.2); });
        for (const s of springs) { s.k *= 1 - ease(6); s.o.scale.set(1 + s.k * .25 * sin(t * 30), 1 - s.k * .45, 1); }
        for (const l of lids) { const inside = p.x > l.x - .15 && p.x < l.x + l.w + .15 && p.y > l.y - .5 && p.y < l.y + l.h; l.k += ((inside ? 0 : 1) - l.k) * ease(8); l.m.material.opacity = l.k; l.m.visible = l.k > .02; }
        lamps.forEach((l, i) => { l.k += ((i <= sim.lit ? 1 : 0) - l.k) * ease(5); const f = l.k * (1 + sin(t * 13 + i) * .08); l.flame.scale.set(f, f * 1.6, f); l.halo.scale.setScalar(f * 2.6); });
        if (bell) { bell.k += dt; bell.hang.rotation.z = bell.k < 8 ? sin(bell.k * 7) * .6 * Math.exp(-bell.k * .55) : sin(t) * .03; }
        for (const q of gates) q.o.position.y += (level.arena.y - (sim.shut[q.side] ? 0 : 6.2) - q.o.position.y) * ease(9);
        sun.target.position.set(camera.position.x, p.y + 1, 0); sun.position.set(camera.position.x - 9, p.y + 20, 15);
      },
      free() { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); bin.forEach(t => t.dispose()); sun.shadow.dispose(); },
    };
  };
  const glows = {};
  const glow = hue => glows[hue] || (glows[hue] = new T.SpriteMaterial({ depthWrite: false, transparent: true, blending: T.AdditiveBlending, fog: false, map: map(sheet(64, 64, c => { const f = c.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, hue); f.addColorStop(.25, hue + '88'); f.addColorStop(1, hue + '00'); c.fillStyle = f; c.fillRect(0, 0, 64, 64); })) }));
  JA.world = { build, glow };
}
