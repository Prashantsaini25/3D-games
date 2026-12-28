/* Where the 3D game is played: a rooftop in Jodhpur, the blue city, on a clear evening with the fort on its cliff to the north.
   One unit is one square of the board, about five and a half centimetres, so a house is more than a hundred units wide. */
self.BC = self.BC || {};
{
  const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const sheet = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };

  /* Lime paint goes on with a broad brush in thin coats: soft overlapping strokes with the marks of the bristles, a little chalk. Tiles without a seam.
     The strokes are added up as numbers and coloured once, since hundreds of faint layers on a canvas leave a grid of rounding errors. */
  const limewash = (size, base, light, dark, seed = 5) => sheet(size, size, g => {
    const { sin, cos, abs, ceil, min } = Math, r = random(seed), k = size / 512, coat = new Float32Array(size * size), wrap = v => (v % size + size) % size;
    for (let n = 0; n < 430; n++) {
      const x = r() * size, y = r() * size, w = (28 + r() * 62) * k, h = (7 + r() * 14) * k, turn = (r() - .5) * 1.1, by = (.035 + r() * .055) * (r() < .55 ? 1 : -1), hair = 3 + r() * 5, start = r() * 6;
      const c = cos(turn), s = sin(turn), rx = abs(c) * w + abs(s) * h, ry = abs(s) * w + abs(c) * h;
      for (let j = ceil(y - ry); j <= y + ry; j++) for (let i = ceil(x - rx); i <= x + rx; i++) {
        const u = ((i - x) * c + (j - y) * s) / w, v = ((j - y) * c - (i - x) * s) / h, q = u * u * u * u + v * v;
        if (q < 1) coat[wrap(j) * size + wrap(i)] += by * (1 - q) * (1 + .35 * sin(v * hair + start));
      }
    }
    for (let n = 0; n < 700 * k; n++) { const x = r() * size | 0, y = r() * size | 0, by = r() < .5 ? .2 : -.2, a = 1 + r() * 1.7 * k | 0; for (let j = 0; j < a; j++) for (let i = 0; i < a; i++) coat[wrap(y + j) * size + wrap(x + i)] += by; }
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), [b0, l0, d0] = [base, light, dark].map(rgb), image = g.createImageData(size, size), out = image.data;
    for (let i = 0; i < coat.length; i++) { const t = coat[i], to = t > 0 ? l0 : d0, a = min(1, abs(t)), grain = (r() - .5) * 1.6; for (let c = 0; c < 3; c++) out[i * 4 + c] = b0[c] + (to[c] - b0[c]) * a + grain + .5; out[i * 4 + 3] = 255; }
    g.putImageData(image, 0, 0);
  });

  const HOUSES = ['#5b8fd2', '#6fa2de', '#83b4e8', '#4c7fc4', '#93bfea', '#5f97d8', '#7eaee4', '#ece7db', '#cfd9e6', '#e6dcc9', '#d3ab8c', '#dcc3a0'];
  const HAZE = '#f3d3b0';

  const build = (scene, renderer, fine) => {
    const T = THREE, r = random(11), color = c => new T.Color(c);
    const HALF = 46, WALL = 5.2, texture = (canvas, repeat = 1) => { const t = new T.CanvasTexture(canvas); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
    scene.fog = new T.Fog(HAZE, 160, 4300);

    // ---- Sky: a painted dome, warm at the horizon, with a glow where the sun stands.
    const sky = new T.Mesh(new T.SphereGeometry(9000, 32, 20), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, toneMapped: false, map: texture(sheet(1024, 512, (g, w, h) => {
      const f = g.createLinearGradient(0, 0, 0, h);
      [[0, '#3f74c4'], [.25, '#6d9fdc'], [.4, '#a9c8e8'], [.465, '#e2d6cb'], [.5, HAZE], [1, HAZE]].forEach(([at, c]) => f.addColorStop(at, c));
      g.fillStyle = f; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { const y = h * (.27 + r() * .17), x = r() * w, a = 60 + r() * 150; const c = g.createRadialGradient(0, 0, 0, 0, 0, a); c.addColorStop(0, `rgba(255,240,222,${.05 + r() * .12})`); c.addColorStop(1, 'rgba(255,240,222,0)'); for (const dx of [0, -w, w]) { g.save(); g.translate(x + dx, y); g.scale(1, .06 + r() * .05); g.fillStyle = c; g.fillRect(-a, -a, 2 * a, 2 * a); g.restore(); } }
    })) }));
    sky.renderOrder = -10;
    scene.add(sky);

    // ---- A mesh of coloured boxes and quads, darker towards the ground, drawn in one go.
    const solid = () => {
      const position = [], normal = [], tint = [], c1 = new T.Color(), c2 = new T.Color();
      const quad = (p, n, hue, low = 1, high = 1) => {
        c1.set(hue).multiplyScalar(low); c2.set(hue).multiplyScalar(high);
        const bottom = Math.min(...p.map(v => v[1])), top = Math.max(...p.map(v => v[1])) - .001;
        for (const i of [0, 1, 2, 0, 2, 3]) { position.push(...p[i]); normal.push(...n); const c = p[i][1] >= top || top <= bottom ? c2 : c1; tint.push(c.r, c.g, c.b); }
      };
      return {
        quad,
        box(x0, x1, y0, y1, z0, z1, hue, low = 1, roof = hue) {
          quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], hue, low);
          quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], hue, low);
          quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], hue, low);
          quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], hue, low);
          quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], roof);
        },
        mesh(material) {
          const g = new T.BufferGeometry();
          [['position', position], ['normal', normal], ['color', tint]].forEach(([k, v]) => g.setAttribute(k, new T.Float32BufferAttribute(v, 3)));
          return new T.Mesh(g, material);
        },
      };
    };
    const plaster = new T.MeshLambertMaterial({ vertexColors: true });

    // ---- The city: flat roofs with low walls, small dark windows, climbing towards the fort.
    const town = solid(), ground = (x, z) => -215 + 150 * Math.min(1, Math.max(0, (Math.hypot(x, z) - 300) / 1900)) * (z < 0 ? 1 : .3) - 40 * Math.min(1, Math.max(0, (z - 200) / 1200));
    for (let cz = -2350; cz < 1900; cz += 148) for (let cx = -2500; cx < 2500; cx += 156) {
      const x = cx + (r() - .5) * 60, z = cz + (r() - .5) * 50, w = 52 + r() * 24, d = 50 + r() * 24, far = Math.hypot(x, z);
      if (Math.abs(x) < 140 && Math.abs(z) < 140 || r() < .06) { r(); continue; }
      const floors = 1 + Math.floor(r() * (far < 520 ? 1.6 : 3.4)), y0 = ground(x, z) - 40, y1 = ground(x, z) + floors * 50 + r() * 16, hue = HOUSES[Math.floor(r() ** (far < 640 ? 2.6 : 1.3) * HOUSES.length)];
      const roof = color(hue).lerp(color('#efe6d6'), .45).getStyle(), rim = 3.2, lip = 9;
      town.box(x - w, x + w, y0, y1, z - d, z + d, hue, .5, roof);
      for (const [a, b, c, e] of [[-w, w, d - rim, d], [-w, w, -d, -d + rim], [-w, -w + rim, -d, d], [w - rim, w, -d, d]]) town.box(x + a, x + b, y1 - .5, y1 + lip, z + c, z + e, hue, .92);
      if (r() < .55) { const a = (r() - .5) * w * .8, b = (r() - .5) * d * .8, s = 20 + r() * 14, t = 34 + r() * 14, other = r() < .5 ? hue : HOUSES[Math.floor(r() * 8)]; town.box(x + a - s, x + a + s, y1, y1 + t, z + b - s, z + b + s, other, .85); town.quad([[x + a - 6, y1, z + b + s + .4], [x + a + 6, y1, z + b + s + .4], [x + a + 6, y1 + 23, z + b + s + .4], [x + a - 6, y1 + 23, z + b + s + .4]], [0, 0, 1], '#26365c'); }
      if (far > 2300) continue;
      for (let f = 0; f < floors; f++) for (const side of [0, 1, 2, 3]) {
        const across = side < 2 ? w : d, n = 2 + Math.floor(r() * 2), y = y1 - 40 - f * 52, frame = r() < .5 ? '#f3efe4' : '#2c4a86';
        for (let i = 0; i < n; i++) {
          if (r() < .2) continue;
          const at = -across + (i + .5 + (r() - .5) * .3) * 2 * across / n, a = 6.5, b = 20;
          const put = (o, s, t, hue2) => { const p = [[at - s, y - t], [at + s, y - t], [at + s, y + b + t], [at - s, y + b + t]].map(([u, v]) => side === 0 ? [x + u, v, z + d + o] : side === 1 ? [x - u, v, z - d - o] : side === 2 ? [x + w + o, v, z - u] : [x - w - o, v, z + u]); town.quad(p, side === 0 ? [0, 0, 1] : side === 1 ? [0, 0, -1] : side === 2 ? [1, 0, 0] : [-1, 0, 0], hue2); };
          put(.4, a + 2.4, 2.4, frame); put(.9, a, 0, '#1c2b50');
        }
      }
    }
    scene.add(town.mesh(plaster));
    const plain = new T.Mesh(new T.CircleGeometry(8800, 40), new T.MeshLambertMaterial({ color: '#b59a82' }));
    plain.rotation.x = -Math.PI / 2; plain.position.y = -262;
    scene.add(plain);

    // ---- The fort: a cliff, sheer walls with round bastions, battlements and pavilions along the top.
    const fort = solid(), rock = [], COLS = 96, ROWS = 14;
    const crest = u => 112 + 34 * Math.sin(u * 5.1 + 1) + 18 * Math.sin(u * 13 + 2) - 330 * Math.max(0, Math.abs(u - .5) * 2 - .62) ** 1.1;
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
      const u = i / COLS, v = j / ROWS, top = crest(u), low = -170, jag = Math.sin(u * 61 + v * 7) * 16 + Math.sin(u * 137 + v * 19) * 9 + (r() - .5) * 20;
      rock.push([-1700 + u * 3400, low + (top - low) * v ** .72, -2560 - 190 * v ** 1.6 + jag * (1 - v * .4)]);
    }
    const at = (i, j) => rock[j * (COLS + 1) + i], stone = ['#9b7458', '#8d684d', '#a67f62', '#85624a'];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], n = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new T.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize().toArray(), hue = stone[(i * 7 + j * 3) % 4];
      fort.quad([a, b, c, d], n, hue);
    }
    const bastion = (x, z, rad, y0, y1, hue) => { const n = 10; for (let i = 0; i < n; i++) { const p = q => [x + rad * Math.cos(q), z + rad * Math.sin(q)], q0 = Math.PI * i / n, q1 = Math.PI * (i + 1) / n, [a, b] = p(q1), [c, d] = p(q0), m = (q0 + q1) / 2; fort.quad([[a, y0, b], [c, y0, d], [c, y1, d], [a, y1, b]], [Math.cos(m), 0, Math.sin(m)], hue, .74); } };
    const pavilion = (x, y, z, s) => {
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fort.box(x + a * s - 2, x + a * s + 2, y, y + s * 1.7, z + b * s - 2, z + b * s + 2, '#d9a273');
      fort.box(x - s * 1.35, x + s * 1.35, y + s * 1.7, y + s * 1.9, z - s * 1.35, z + s * 1.35, '#e2b083');
      for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) { const p = (a, b) => { const q = a / 10 * Math.PI * 2, e = b / 4 * Math.PI / 2; return [x + s * Math.cos(e) * Math.cos(q), y + s * 1.9 + s * Math.sin(e), z + s * Math.cos(e) * Math.sin(q)]; }, m = p(i + .5, j + .5); fort.quad([p(i + 1, j), p(i, j), p(i, j + 1), p(i + 1, j + 1)], new T.Vector3(m[0] - x, m[1] - y - s * 1.9, m[2] - z).normalize().toArray(), '#d79c6c'); }
    };
    for (let x = -1010; x < 1030;) {
      const w = 90 + r() * 130, u = (x + w / 2 + 1700) / 3400, y0 = crest(u) - 70, middle = 1 - Math.abs(x + w / 2 - 40) / 1150, y1 = crest(u) + 44 + 128 * middle + r() * 48, z = -2700 + r() * 60, hue = ['#b98a68', '#ae7f5e', '#c29574', '#a87856'][Math.floor(r() * 4)];
      fort.box(x, x + w, y0, y1, z - 190, z, hue, .72);
      for (let b = x + 22; b < x + w - 10; b += 44 + r() * 20) bastion(b, z, 13 + r() * 7, y0, y1 - 10 - r() * 30, hue);
      for (let b = x + 3; b < x + w - 8; b += 15) fort.box(b, b + 9, y1, y1 + 13, z - 7, z, hue);
      if (y1 - y0 > 150) for (let row = 0; row < 1 + (y1 - y0 > 215); row++) for (let b = x + 16; b < x + w - 12; b += 23) { const y = y1 - 40 - row * 40; fort.quad([[b, y, z + 21], [b + 9, y, z + 21], [b + 9, y + 17, z + 21], [b, y + 17, z + 21]], [0, 0, 1], row % 2 ? '#5d3a2a' : '#6d4531'); }
      if (r() < .5) pavilion(x + w * (.25 + r() * .5), y1 + 2, z - 40, 13 + r() * 9);
      x += w - 2;
    }
    const castle = fort.mesh(plaster);
    castle.rotation.y = -.44;
    scene.add(castle);

    // ---- The rooftop: blue walls low enough to see over, a white floor, and the block of masonry the board stands on.
    const wash = texture(limewash(fine ? 1024 : 512, '#5e8ac4', '#93b6e2', '#3c69a8')), TOP = -.34, FLOOR = TOP - 10.5;
    const wall = new T.MeshStandardMaterial({ map: wash, roughness: .94, metalness: 0 });
    const boxUv = (w, h, d, scale) => { const g = new T.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; if (Math.abs(n.getY(i)) > .5) uv.setXY(i, x / scale, z / scale); else if (Math.abs(n.getX(i)) > .5) uv.setXY(i, z / scale, y / scale); else uv.setXY(i, x / scale, y / scale); } return g; };
    for (const [w, d, x, z] of [[HALF * 2 + 6, 6, 0, -HALF], [HALF * 2 + 6, 6, 0, HALF], [6, HALF * 2, -HALF, 0], [6, HALF * 2, HALF, 0]]) {
      const m = new T.Mesh(boxUv(w, WALL, d, 26), wall); m.position.set(x, FLOOR + WALL / 2, z); scene.add(m);
      const cap = new T.Mesh(boxUv(w + 1.4, .9, d + 1.4, 26), new T.MeshStandardMaterial({ color: '#efe5d3', roughness: .9 })); cap.position.set(x, FLOOR + WALL + .45, z); scene.add(cap);
    }
    const floorMap = texture(sheet(1024, 1024, (g, w) => {
      g.drawImage(limewash(512, '#bd9678', '#d8b699', '#97745c', 9), 0, 0, w, w);
      for (let y = 0, row = 0; y < w; y += w / 9, row++) for (let x = -(row % 2) * w / 14; x < w; x += w / 7) { g.fillStyle = r() < .5 ? `rgba(110,72,50,${r() * .16})` : `rgba(240,210,180,${r() * .16})`; g.fillRect(x, y, w / 7, w / 9); g.strokeStyle = 'rgba(92,62,48,.55)'; g.lineWidth = 2.5; g.strokeRect(x, y, w / 7, w / 9); }
      const u = w / (HALF * 2), c = w / 2, s = 8.2 * u;                       // the block's own shadow, which the shadow map does not reach
      g.filter = 'blur(9px)'; g.fillStyle = 'rgba(38,56,104,.42)';
      g.beginPath(); g.moveTo(c - s, c + s); g.lineTo(c - s, c - s); g.lineTo(c + 2.1 * s, c - 2.05 * s); g.lineTo(c + 2.9 * s, c - 1.1 * s); g.lineTo(c + 2.9 * s, c + .1 * s); g.lineTo(c + s, c + s); g.fill();
      g.filter = 'none';
    }));
    const deck = new T.Mesh(new T.PlaneGeometry(HALF * 2, HALF * 2), new T.MeshStandardMaterial({ map: floorMap, roughness: .95 }));
    deck.rotation.x = -Math.PI / 2; deck.position.y = FLOOR; scene.add(deck);

    const SIDE = 8.1, block = new T.Shape(), c = .5, e = SIDE - c;
    block.moveTo(-SIDE, -e); block.lineTo(-SIDE, e); block.quadraticCurveTo(-SIDE, SIDE, -e, SIDE); block.lineTo(e, SIDE); block.quadraticCurveTo(SIDE, SIDE, SIDE, e); block.lineTo(SIDE, -e); block.quadraticCurveTo(SIDE, -SIDE, e, -SIDE); block.lineTo(-e, -SIDE); block.quadraticCurveTo(-SIDE, -SIDE, -SIDE, -e);
    const slab = new T.ExtrudeGeometry(block, { depth: 10.5 - .3, bevelEnabled: true, bevelThickness: .15, bevelSize: .15, bevelSegments: 4, curveSegments: 8 });
    { const uv = slab.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 17, uv.getY(i) / 17); }
    slab.rotateX(-Math.PI / 2); slab.translate(0, FLOOR + .15, 0);
    const plinth = new T.Mesh(slab, wall);
    plinth.receiveShadow = true;
    scene.add(plinth);

    // ---- Marigolds along the wall, and a glass of chai that somebody left by the board.
    const petals = new T.IcosahedronGeometry(.62, 2), pp = petals.attributes.position, pv = new T.Vector3();
    for (let i = 0; i < pp.count; i++) { pv.fromBufferAttribute(pp, i); pv.multiplyScalar(1 + .16 * Math.sin(pv.x * 17 + pv.y * 5) * Math.cos(pv.z * 17 - pv.y * 4)); pp.setXYZ(i, pv.x, pv.y * .8, pv.z); }
    petals.computeVertexNormals();
    const swags = 8, each = 21, garland = new T.InstancedMesh(petals, new T.MeshStandardMaterial({ roughness: .85, envMapIntensity: .4 }), swags * each), place = new T.Object3D(), span = HALF * 2 / swags;
    for (let i = 0; i < swags * each; i++) {
      const s = Math.floor(i / each), t = (i % each) / (each - 1);
      place.position.set(-HALF + (s + t) * span, FLOOR + WALL + .7 - 3.4 * 4 * t * (1 - t) * .8, -HALF + 3.55 + r() * .2);
      place.rotation.set(r() * 6, r() * 6, r() * 6); place.scale.setScalar(.82 + r() * .3); place.updateMatrix();
      garland.setMatrixAt(i, place.matrix);
      garland.setColorAt(i, color(t === 0 || t === 1 ? '#fff4dc' : (i + s) % 7 < 4 ? '#f58a07' : '#ffc02e'));
    }
    scene.add(garland);
    const chai = new T.Group(), glass = [[0, 0], [.25, 0], [.27, .02], [.3, .3], [.36, .78], [.34, .78], [.285, .3], [.25, .07], [0, .07]].map(([x, y]) => new T.Vector2(x, y));
    const cup = new T.LatheGeometry(glass, 40), cp = cup.attributes.position;
    for (let i = 0; i < cp.count; i++) { const a = Math.atan2(cp.getZ(i), cp.getX(i)), y = cp.getY(i), k = y > .03 && y < .6 ? 1 + .03 * Math.cos(a * 10) : 1; cp.setX(i, cp.getX(i) * k); cp.setZ(i, cp.getZ(i) * k); }
    cup.computeVertexNormals();
    const tea = new T.Mesh(new T.CylinderGeometry(.325, .255, .52, 32), new T.MeshStandardMaterial({ color: '#b06a35', roughness: .35 }));
    tea.position.y = .335; tea.castShadow = true;
    chai.add(tea, new T.Mesh(cup, new T.MeshStandardMaterial({ color: '#dcebf5', transparent: true, opacity: .34, roughness: .06, envMapIntensity: 2.2, depthWrite: false })));
    chai.position.set(6.3, TOP, -5.7); chai.scale.setScalar(1.25);
    scene.add(chai);

    // ---- Kites over the roofs.
    const kites = [];
    [['#f59a0b', 60, 118, -900, 13], ['#e23b57', 640, 190, -1150, 16], ['#fffdf5', 520, 92, -780, 10], ['#1f9d8f', 300, 215, -1500, 19], ['#f7c531', 130, 62, -640, 8]].forEach(([hue, x, y, z, s], i) => {
      const g = new T.BufferGeometry(), dark = color(hue).multiplyScalar(.72), lit = color(hue);
      g.setAttribute('position', new T.Float32BufferAttribute([0, 1.1, 0, -.95, 0, 0, 0, -1.1, 0, 0, 1.1, 0, 0, -1.1, 0, .95, 0, 0, 0, -1.05, 0, -.3, -1.6, 0, .3, -1.6, 0], 3));
      g.setAttribute('color', new T.Float32BufferAttribute([...Array(3).fill(lit.toArray()), ...Array(3).fill(dark.toArray()), ...Array(3).fill(lit.toArray())].flat(), 3));
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }));
      m.scale.setScalar(s); m.userData = { x, y, z, i };
      kites.push(m); scene.add(m);
    });
    const drift = t => { for (const m of kites) { const { x, y, z, i } = m.userData, a = t * (.32 + i * .05) + i * 2.1; m.position.set(x + Math.sin(a) * 34, y + Math.sin(a * 1.7 + i) * 13, z); m.rotation.set(-.25, Math.sin(a) * .5, Math.sin(a * 1.7) * .32 + Math.cos(a) * .2); } };
    drift(0);

    // ---- Light for reflections: the same sky, sun and blue walls, seen from the board.
    const small = new T.Scene();
    small.add(new T.Mesh(new T.SphereGeometry(50, 24, 16), new T.MeshBasicMaterial({ side: T.BackSide, map: sky.material.map })));
    const glow = (hue, power, x, y, z, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: color(hue).multiplyScalar(power), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); small.add(m); };
    glow('#ffd9a6', 15, -30, 27, 20, 12, 12); glow('#bfd8ff', 2.4, 20, 34, 6, 34, 24);
    const under = new T.Mesh(new T.CircleGeometry(49, 24), new T.MeshBasicMaterial({ color: '#5a83bd' })); under.rotation.x = -Math.PI / 2; under.position.y = -6; small.add(under);
    // Made by the graphics card, so it has to be made again when a phone takes the card away for a while.
    const shine = () => { const pmrem = new T.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(small, .03).texture; pmrem.dispose(); };
    shine();
    return { drift, shine, TOP };
  };

  BC.world = { build, limewash, random, sheet };
}
