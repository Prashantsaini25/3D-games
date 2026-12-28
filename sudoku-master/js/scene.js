/* The board in 3D: a marble table top with stones laid into it, the light on it, and everything that moves.
   The page says what the board shows (`show`) and where it goes on the screen (`arrange`); the scene does the rest and draws only when something changes. */
(() => {
  const SM = globalThis.SM, T = THREE, { ROW, COL, BOX } = SM.sudoku, { PI, sin, cos, min, max, abs, floor, hypot, exp } = Math;
  const lin = hex => new T.Color(hex).convertSRGBToLinear(), mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v));
  const EASE = { out: t => 1 - (1 - t) ** 3, both: t => t * t * (3 - 2 * t), glide: t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, fall: t => t * t, back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, even: t => t };
  const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ---- Sizes. One square of the board is one unit wide; the boxes stand a little apart. ----
  const GAP = .1, HALF = 4.5 + GAP, EDGE = .07, TILE = .95, THICK = .2, FLOOR = .24, TOP = FLOOR + THICK, FIGURE = .64;
  const seat = k => k - 4 + (floor(k / 3) - 1) * GAP;                                         // where a column or row lies, from the middle of the board
  const KEYS = 10, ERASE = 9;                                                                 // the keys under the board: 1 to 9, and one to erase

  // ---- Light and colour of the three times of day ----
  const MOODS = {
    easy: { sun: [-.5, .74, -.46], light: '#ffeed2', power: .98, sky: '#ecefff', ground: '#a8755c', fill: .27, shine: '#f4f6ff', lattice: .78, soft: .035, table: '#ffe3d6', lamps: 0 },         // morning
    medium: { sun: [-.76, .5, -.3], light: '#ffbe74', power: 1.38, sky: '#ffdcc8', ground: '#8c4a35', fill: .26, shine: '#ffcf96', lattice: .84, soft: .028, table: '#efd9d2', lamps: 0 },       // late afternoon
    hard: { sun: [-.42, .8, -.52], light: '#a9bfff', power: .46, sky: '#8a9ae6', ground: '#3a2c50', fill: .24, shine: '#9fb2ff', lattice: .85, soft: .05, table: '#b4a6cc', lamps: 1 },           // night, with oil lamps
  };
  const TONES = { plain: '#ffffff', near: '#dbe4f6', same: '#a9c4f8', pick: '#ffc24a', over: '#ffe6b0', bad: '#ff9d8a', area: '#cfe3c8', goal: '#7fc58c', key: '#ffffff', off: '#97826f' };      // the marble is multiplied with these
  const INKS = { given: '#17141b', mine: '#1c48b4', wrong: '#c02a14', note: '#5a5a6c', strong: '#1c48b4', cut: '#c02a14', over: '#6d594b' };
  for (const set of [TONES, INKS]) for (const k in set) set[k] = lin(set[k]);

  // ---- Shaders: marble, sandstone, the inlay, and the light that falls through a carved window ----
  const WHITE = new T.Color(1, 1, 1);
  const NOISE = `
    varying vec2 vUv;
    vec2 dir(vec2 c, float n, float s) { c = mod(c, n); float a = fract(sin(dot(c, vec2(127.1, 311.7)) + s * 17.3) * 43758.5453) * 6.2831853; return vec2(cos(a), sin(a)); }
    float noise(vec2 p, float n, float s) {
      vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.), e = vec2(1., 0.);
      return mix(mix(dot(dir(i, n, s), f), dot(dir(i + e.xy, n, s), f - e.xy), u.x), mix(dot(dir(i + e.yx, n, s), f - e.yx), dot(dir(i + e.xx, n, s), f - e.xx), u.x), u.y);
    }
    float cloud(vec2 p, float n, float s) { float v = 0., a = .5; for (int k = 0; k < 6; k++) { v += a * noise(p * n, n, s + float(k)); n *= 2.; a *= .5; } return v; }
    void main() {
      vec2 bent = vUv + .1 * vec2(cloud(vUv, 3., 21.), cloud(vUv, 3., 33.));
      gl_FragColor = vec4(.5 + cloud(vUv, 4., 1.), .5 + cloud(vUv, 6., 9.), .5 + noise(vUv * 128., 128., 50.) * .5 + noise(vUv * 64., 64., 51.) * .4, clamp(1. - abs(cloud(bent, 3., 5.)) * 5.5, 0., 1.));
    }`;
  const COMMON = `
    uniform sampler2D tNoise, tFlowers, tBorder; uniform vec3 uSun, uTable, uShine; uniform vec4 uLattice; uniform vec2 uRim;
    varying vec3 vPlace;
    vec3 marble(vec2 p) {
      vec4 a = texture2D(tNoise, p * .06), b = texture2D(tNoise, p.yx * .17 + a.rg * .12);
      float vein = pow(a.a, 6.) * .5 + pow(b.a, 9.) * .35;
      return mix(mix(vec3(.93, .915, .885), vec3(.80, .785, .76), b.r * b.r * 1.3), vec3(.40, .41, .46), clamp(vein, 0., 1.) * .55);
    }
    vec3 sandstone(vec2 p) {
      vec4 a = texture2D(tNoise, p * .04), b = texture2D(tNoise, p * vec2(.13, .07)), c = texture2D(tNoise, p * .55);
      return mix(vec3(.155, .044, .026), vec3(.31, .098, .054), clamp(a.r + (b.g - .5) * .9, 0., 1.)) * (.8 + .4 * c.b);
    }
    // Stars and diamonds of light, as they fall through a carved stone window
    float lattice(vec3 w) {
      vec2 p = w.xz - uSun.xz / uSun.y * w.y; p = mat2(.927, -.375, .375, .927) * p / uLattice.z + .21;
      vec2 q = abs(fract(p) - .5), e = .5 - q;
      float hole = min(min(max(q.x, q.y), (q.x + q.y) * .7071) - .3, (e.x + e.y) * .7071 - .115);
      return mix(1., smoothstep(uLattice.y, -uLattice.y, hole) * 1.12, uLattice.x);
    }`;
  const LIGHT = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, geometry, directLight );', '$& directLight.color *= lattice( vPlace );');
  const MIRROR = T.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometry.normal );', 'iblIrradiance += getIBLIrradiance( geometry.normal ) * .1;').replace(/radiance \+= getIBLRadiance\( geometry.viewDir, geometry.normal, material.roughness \);/, 'radiance += getIBLRadiance( geometry.viewDir, geometry.normal, material.roughness ) * uShine;');
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
    'vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; vec3 over = max( color - .62, 0. ); return min( color, .62 ) + .38 * ( 1. - exp( - over / .38 ) ); }');

  // What each kind of stone adds to the standard material: [in the vertex shader, in the fragment shader]
  const KINDS = {
    PLAIN: ['', ''],
    DIGIT: ['', 'vec4 speck = texture2D(tNoise, vPlace.xz * .43); diffuseColor.rgb *= .8 + .4 * speck.r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .38, .12), smoothstep(.72, .86, speck.b) * .35 * step(diffuseColor.r * 3., diffuseColor.b));'],
    TILE: [`vBack = step(normal.y, -.5); vSpot = position.xz; vSeat = aSeat; vBloom = aLife.x;`,
      `diffuseColor.rgb *= marble(vSpot + vSeat.w * vec2(31., 47.)) * (.95 + .08 * fract(vSeat.w * 7.));
      vec2 spot = clamp((vSeat.xy + vec2(vSpot.x, vBack > .5 ? -vSpot.y : vSpot.y) + 1.5) / 3., .004, .996);
      vec4 ink = texture2D(tFlowers, (spot + vec2(mod(vSeat.z, 2.), floor(vSeat.z / 2.))) * .5);
      float reach = length(spot - .5) * 1.42, grown = smoothstep(reach - .1, reach, vBloom * 1.12 - .1);
      diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb / max(ink.a, .01) * (.9 + .2 * texture2D(tNoise, vSpot * .3 + vSeat.w).r), ink.a * (vBack > .5 ? 1. : grown * .34));`],
    FRAME: ['', `vec2 side = abs(vPlace.xz); float far = max(side.x, side.y), along = side.x > side.y ? vPlace.z : vPlace.x;
      diffuseColor.rgb *= marble(vPlace.xz * 1.1 + (side.x > side.y ? 40. : 0.));
      if (vNormalUp > .9) { vec4 ink = texture2D(tBorder, vec2(along / (2. * uRim.x) + .5, (uRim.x - far) / uRim.y)); diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb / max(ink.a, .01), ink.a * .92); }`],
    TABLE: ['', `vec2 out2 = max(abs(vPlace.xz) - uRim.x + .15, 0.); float away = length(out2);
      diffuseColor.rgb = sandstone(vPlace.xz) * uTable * mix(.3, 1., smoothstep(0., .9, away)) * mix(.5, 1., smoothstep(17., 3., away));`],
  };
  const stone = (kind, uniforms, params) => {
    const m = new T.MeshStandardMaterial(params), [vertex, fragment] = KINDS[kind], seats = kind === 'TILE';
    m.customProgramCacheKey = () => kind;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      const own = seats ? 'varying vec4 vSeat; varying vec2 vSpot; varying float vBack, vBloom;' : 'varying float vNormalUp;';
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vPlace; ${own} ${seats ? 'attribute vec4 aSeat; attribute vec2 aLife;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvec4 place = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nplace = instanceMatrix * place;\n#endif\nvPlace = (modelMatrix * place).xyz; ${seats ? '' : 'vNormalUp = normal.y;'} ${vertex}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON} ${own}`).replace('#include <color_fragment>', `#include <color_fragment>\n${fragment}`).replace('#include <lights_fragment_begin>', LIGHT).replace('#include <lights_fragment_maps>', MIRROR);
    };
    return m;
  };

  // ---- Shapes ----
  const tileShape = (w, r) => { const s = new T.Shape(), a = w / 2; s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.quadraticCurveTo(a, -a, a, -a + r); s.lineTo(a, a - r); s.quadraticCurveTo(a, a, a - r, a); s.lineTo(-a + r, a); s.quadraticCurveTo(-a, a, -a, a - r); s.lineTo(-a, -a + r); s.quadraticCurveTo(-a, -a, -a + r, -a); return s; };
  const slab = (shape, high, bevel, curves = 3) => new T.ExtrudeGeometry(shape, { depth: high - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: curves }).rotateX(-PI / 2).translate(0, bevel, 0);
  const figure = d => {                                           // the outline of a digit as a shape
    let shape = null, path = null;
    for (const [, c, n] of SM.outlines[d].matchAll(/([MLQ])([-\d ]+)/g)) {
      const v = n.split(' ').map(x => x / 1000 * FIGURE);
      if (c === 'M') { path = shape ? new T.Path() : shape = new T.Shape(); if (path !== shape) shape.holes.push(path); path.moveTo(v[0], v[1]); } else if (c === 'L') path.lineTo(v[0], v[1]); else path.quadraticCurveTo(...v);
    }
    return shape;
  };
  const petalShape = () => { const g = new T.PlaneGeometry(.3, .42, 4, 5), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), t = y / .42 + .5; p.setXYZ(k, x * (.35 + 1.3 * t * (1.25 - t)), .5 * x * x + .22 * t * t * .42, -(t * .42)); } g.computeVertexNormals(); return g; };

  const M = new T.Matrix4(), N = new T.Matrix4(), POS = new T.Vector3(), ROT = new T.Quaternion(), SIZE = new T.Vector3(), TURN = new T.Euler(), V = new T.Vector3();
  const place = (m, x, y, z, { flip = 0, turn = 0, roll = 0, sx = 1, sy = 1, sz = 1 } = {}) => m.compose(POS.set(x, y, z), ROT.setFromEuler(TURN.set(flip, turn, roll, 'YXZ')), SIZE.set(sx, sy, sz));

  class Scene {
    constructor(canvas, { reduced = false } = {}) {
      this.reduced = reduced; this.canvas = canvas;
      const r = this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.CustomToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false;
      this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(26, 1, 1, 120); this.scene.background = lin('#2a0f0b');
      this.sun = new T.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0008; this.sun.shadow.normalBias = .015; this.sun.shadow.radius = 2.2;
      this.fill = new T.HemisphereLight(0xffffff, 0xffffff, .5); this.lamps = [0, 1].map(() => new T.PointLight(0xffffff, 0, 15, 1.7));
      this.scene.add(this.sun, this.sun.target, this.fill, ...this.lamps);
      this.u = { tNoise: { value: null }, tFlowers: { value: null }, tBorder: { value: null }, uSun: { value: new T.Vector3(0, 1, 0) }, uTable: { value: new T.Color() }, uShine: { value: new T.Color() }, uLattice: { value: new T.Vector4(.6, .05, 3.1, 0) }, uRim: { value: new T.Vector2(HALF + EDGE + .6, .6) } };
      this.tweens = new Map(); this.running = false; this.sway = { x: 0, y: 0, wantX: 0, wantY: 0 }; this.pose = null; this.poses = {}; this.scenic = 1; this.onAim = () => {}; this.onLand = () => {};
      this.over = this.overKey = this.picked = -1; this.build(); this.bake(); this.setRim(.34); this.mood = this.readMood('easy'); this.lightUp(); this.renderer.compile(this.scene, this.camera);
      this.tick = this.tick.bind(this);
    }

    // ---- Everything on the table ----
    build() {
      const { u, scene } = this, add = (geometry, material, count = 0, { cast = true, receive = true } = {}) => { const m = count ? new T.InstancedMesh(geometry, material, count) : new T.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false; scene.add(m); return m; };
      const plain = params => stone('PLAIN', u, params);
      this.table = add(new T.PlaneGeometry(90, 90).rotateX(-PI / 2), stone('TABLE', u, { roughness: .9 }), 0, { cast: false });
      this.floor = add(new T.PlaneGeometry(2 * HALF + .16, 2 * HALF + .16).rotateX(-PI / 2).translate(0, FLOOR, 0), plain({ color: lin('#4b423d'), roughness: 1 }), 0, { cast: false });
      const bars = add(new T.BoxGeometry(1, 1, 1), plain({ color: lin('#17141a'), roughness: .35 }), 4, { cast: false }), at = 1.5 + GAP / 2;
      [[-at, 0, .075, 2 * HALF], [at, 0, .075, 2 * HALF], [0, -at, 2 * HALF, .075], [0, at, 2 * HALF, .075]].forEach(([x, z, w, d], k) => bars.setMatrixAt(k, place(M, x, TOP - .06, z, { sx: w, sy: .08, sz: d })));

      const tile = slab(tileShape(TILE, .06), THICK, .032).translate(0, -THICK / 2, 0), rand = random(7);
      this.tiles = add(tile, stone('TILE', u, { roughness: .3 }), 81 + KEYS);
      const seats = new Float32Array((81 + KEYS) * 4); this.life = new T.InstancedBufferAttribute(new Float32Array((81 + KEYS) * 2), 2);
      for (let i = 0; i < 81 + KEYS; i++) seats.set(i < 81 ? [COL[i] % 3 - 1, ROW[i] % 3 - 1, [0, 1, 0, 1, 2, 1, 0, 1, 0][BOX[i]], rand()] : [0, 0, 3, rand()], i * 4);
      tile.setAttribute('aSeat', new T.InstancedBufferAttribute(seats, 4)); tile.setAttribute('aLife', this.life);

      const cut = stone('DIGIT', u, { roughness: .24 }), flat = stone('DIGIT', u, { roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      this.digits = [null]; this.notes = [null];
      for (let d = 1; d <= 9; d++) {
        const shape = figure(d);
        this.digits[d] = add(new T.ExtrudeGeometry(shape, { depth: .035, bevelThickness: .03, bevelSize: .024, bevelOffset: -.016, bevelSegments: 2, curveSegments: 5 }).rotateX(-PI / 2), cut, 110);
        this.notes[d] = add(new T.ShapeGeometry(shape, 3).rotateX(-PI / 2), flat, 81, { cast: false });
      }
      this.strikes = add(new T.PlaneGeometry(.3, .035).rotateX(-PI / 2), flat, 243, { cast: false });

      this.squares = Array.from({ length: 81 }, (_, i) => ({ i, x: seat(COL[i]), z: seat(ROW[i]), d: 0, kind: '', fx: 0, fy: 0, fz: 0, size: 0, turn: 0, slip: 0, y: 0, wantY: 0, dip: 0, flip: 0, look: 'plain', tone: TONES.plain.clone(), want: TONES.plain, ink: INKS.given.clone(), wantInk: INKS.given, notes: 0, cuts: 0, strong: 0, noteSize: 0 }));
      this.keys = Array.from({ length: KEYS }, (_, k) => ({ x: 0, z: 0, sx: 1, sz: 1, dip: 0, rise: 0, wantRise: 0, up: 1, wantUp: 1, small: 1, wantSmall: 1, tone: TONES.key.clone(), want: TONES.key, ink: INKS.mine.clone(), wantInk: INKS.mine }));
      this.ghosts = new Set(); this.blooms = new Array(9).fill(0); this.bloomed = new Array(9).fill(false); this.keysUp = 0;
      this.addProps(add, plain);
    }

    // A brass bowl of cut stones, oil lamps, marigolds, and a few digits that lie about
    addProps(add, plain) {
      const lathe = (points, n = 40) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), n), rand = random(21), brass = plain({ color: lin('#c8923a'), metalness: 1, roughness: .32, envMapIntensity: 1.5 });
      this.bowl = new T.Group(); this.scene.add(this.bowl);
      const bowl = add(lathe([[0, 0], [.5, 0], [.56, .07], [.98, .3], [1.24, .62], [1.36, .9], [1.3, .93], [1.18, .66], [.92, .38], [.4, .2], [0, .18]]), brass), chips = add(new T.DodecahedronGeometry(.17), stone('DIGIT', this.u, { roughness: .22 }), 46);
      for (let k = 0; k < 46; k++) { const a = rand() * 7, r = Math.sqrt(rand()) * .98; chips.setMatrixAt(k, place(M, cos(a) * r, .56 + (1 - r * r) * .32 + rand() * .07, sin(a) * r, { flip: rand() * 3, turn: rand() * 6, sx: 1 + rand() * .35, sy: .75, sz: .9 })); chips.setColorAt(k, lin(['#1d44a8', '#b1321d', '#2f7d50', '#e09a2c', '#5b95c4', '#1d44a8'][k % 6])); }
      this.bowl.add(bowl, chips);
      this.diyas = [0, 1].map(() => {
        const g = new T.Group(), clay = add(lathe([[0, 0], [.3, 0], [.36, .05], [.6, .2], [.68, .34], [.61, .34], [.46, .2], [0, .13]]), plain({ color: lin('#a4502c'), roughness: .85 })), oil = add(new T.CircleGeometry(.52, 24).rotateX(-PI / 2).translate(0, .24, 0), plain({ color: lin('#5a3410'), roughness: .12 }), 0, { cast: false });
        const flame = new T.Mesh(lathe([[0, 0], [.06, .05], [.085, .13], [.06, .25], [.02, .38], [0, .44]], 12), new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.35, .42) })), glow = new T.Sprite(new T.SpriteMaterial({ map: this.glowMap || (this.glowMap = softDot()), color: lin('#ff9b3d'), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
        flame.position.set(.42, .28, 0); glow.position.set(.42, .5, 0); glow.scale.setScalar(3.4); glow.material.depthTest = false; g.add(clay, oil, flame, glow); this.scene.add(g); return { g, flame, glow };
      });
      const petal = petalShape(), petals = plain({ color: 0xffffff, roughness: .75, side: T.DoubleSide }), heads = [[0, 0, 1], [1.2, .5, .84], [.3, 1.22, .74]];
      this.marigolds = new T.Group(); this.scene.add(this.marigolds);
      const flowers = add(petal, petals, 330), tint = new T.Color(), some = 95; let n = 0;
      for (const [hx, hz, size] of heads) for (let k = 0; k < some; k++) {
        const t = Math.sqrt((k + .5) / some), a = k * 2.39996, r = t * .56 * size, s = size * (.62 + .5 * t), lean = mix(1.25, .1, t * t) + (rand() - .5) * .3;
        flowers.setMatrixAt(n, place(M, hx - sin(a) * r * .75, size * (.1 + .3 * (1 - t * t)), hz - cos(a) * r * .75, { turn: a, flip: lean, sx: s, sy: s, sz: s })); flowers.setColorAt(n++, tint.copy(lin('#d9540a')).lerp(lin('#ffa51c'), t * .75 + rand() * .3));
      }
      for (; n < 300; n++) { const s = .7 + rand() * .4; flowers.setMatrixAt(n, place(M, (rand() - .4) * 5, .03, (rand() - .35) * 4.4, { turn: rand() * 7, flip: rand() * .2, sx: s, sy: s, sz: s })); flowers.setColorAt(n, tint.copy(lin('#e8740c')).lerp(lin('#ffa51c'), rand())); }
      this.marigolds.add(this.flowers = flowers);
      this.loose = [];                                            // digits lying on the table: { d, x, z, turn, ink }
      this.fall = add(petal, petals, 120, { receive: false }); this.fall.count = 0; this.drops = [];
    }

    // The textures are made on the graphics card, so they have to be made again when the card has lost them.
    bake() {
      const r = this.renderer, was = r.toneMapping; r.toneMapping = T.NoToneMapping;
      const target = new T.WebGLRenderTarget(512, 512, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false });
      const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: NOISE, depthTest: false, blending: T.NoBlending })), s = new T.Scene(); quad.frustumCulled = false; s.add(quad);
      r.setRenderTarget(target); r.render(s, this.camera); r.setRenderTarget(null); target.texture.anisotropy = 4; this.u.tNoise.value = target.texture;
      // What polished stone mirrors: a dim hall with two bright windows
      const hall = new T.Scene(), glow = (w, h, x, y, z, v) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(v, v, v), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); hall.add(m); };
      hall.add(new T.Mesh(new T.SphereGeometry(30, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying float y; void main() { y = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float y; void main() { gl_FragColor = vec4(vec3(mix(.16, .62, smoothstep(-.3, 1., y))), 1.); }' })));
      glow(9, 13, -15, 12, -9, 7); glow(6, 12, 3, 13, -18, 4); glow(5, 9, 17, 9, 2, 2.5);
      const maker = new T.PMREMGenerator(r); this.scene.environment = maker.fromScene(hall, .02).texture; maker.dispose(); r.toneMapping = was;
      const sheet = (c, wrap) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.flipY = false; t.premultiplyAlpha = true; t.anisotropy = 8; if (wrap) t.wrapS = T.ClampToEdgeWrapping; return t; };
      if (!this.u.tFlowers.value) this.u.tFlowers.value = sheet(SM.art.flowers(512)); this.sheet = sheet;
    }
    setRim(wide) {                                                // the border of the board is narrower on a phone
      if (this.rim === wide) return; this.rim = wide; const half = HALF + EDGE + wide, shape = tileShape(2 * half, .22), hole = tileShape(2 * (HALF + EDGE), .04); shape.holes.push(new T.Path(hole.getPoints(3).reverse()));
      if (this.frame) { this.scene.remove(this.frame); this.frame.geometry.dispose(); this.u.tBorder.value.dispose(); }
      this.u.uRim.value.set(half, wide); this.u.tBorder.value = this.sheet(SM.art.border(wide, 2 * half));
      const m = this.frame = new T.Mesh(slab(shape, TOP - .02, .035, 5), this.frameStone || (this.frameStone = stone('FRAME', this.u, { roughness: .3 }))); m.castShadow = m.receiveShadow = true; this.scene.add(m);
    }

    // ---- Light ----
    readMood(name) { const m = MOODS[name], out = {}; for (const k in m) out[k] = typeof m[k] === 'string' ? lin(m[k]) : k === 'sun' ? new T.Vector3(...m[k]).normalize() : m[k]; return out; }
    setMood(name, secs = 1.4) {
      if (this.moodName === name) return; this.moodName = name; const from = this.mood, to = this.readMood(name), now = this.mood = this.readMood(name);
      this.play('mood', secs, t => { for (const k in to) { if (typeof to[k] === 'number') now[k] = mix(from[k], to[k], t); else now[k].copy(from[k]).lerp(to[k], t); } now.sun.normalize(); this.lightUp(); }, { ease: 'both' });
    }
    lightUp(flicker = 0) {
      const m = this.mood, { sun, fill, u, scenic } = this, calm = (1 - scenic) * .6;         // while playing, the light is whiter and even, so that all the numbers read well
      sun.color.copy(m.light).lerp(WHITE, calm); fill.color.copy(m.sky).lerp(WHITE, calm); sun.intensity = m.power * mix(m.lamps ? 1.25 : 1, 1, scenic); sun.position.copy(m.sun).multiplyScalar(30).add(sun.target.position); fill.groundColor.copy(m.ground); fill.intensity = m.fill;
      u.uSun.value.copy(m.sun); u.uTable.value.copy(m.table); u.uShine.value.copy(m.shine); u.uLattice.value.set(m.lattice * mix(.2, 1, scenic), m.soft, 3.1, 0);
      this.lamps.forEach((l, k) => { l.color.setRGB(1, .47, .16); l.intensity = m.lamps * (2.5 + sin(flicker * 7 + k * 2) * .1 + sin(flicker * 17.3 + k) * .07); });
      for (const [k, { flame, glow }] of this.diyas.entries()) { const on = m.lamps, s = 1 + sin(flicker * 9 + k * 3) * .08 + sin(flicker * 21 + k) * .05; flame.visible = glow.visible = on > .02; flame.scale.set(on, on * s, on); glow.material.opacity = on * .5 * s; }
    }

    // ---- Where things go on the screen ----
    aim(p) {
      const { camera: c, sway } = this, a = p.tilt + sway.y, b = p.turn + sway.x, e = c.projectionMatrix.elements;
      c.position.set(sin(a) * sin(b) * p.dist, cos(a) * p.dist, sin(a) * cos(b) * p.dist); c.up.set(-sin(b), 0, -cos(b)); c.lookAt(0, 0, 0); c.updateMatrixWorld(); c.updateProjectionMatrix();
      e[8] = -p.sx; e[9] = -p.sy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    }
    spot(x, y, z) { V.set(x, y, z).project(this.camera); return [(V.x + 1) / 2 * this.w, (1 - V.y) / 2 * this.h]; }
    ground(px, py, y) { V.set(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.camera).sub(this.camera.position); const t = (y - this.camera.position.y) / V.y; return [this.camera.position.x + V.x * t, this.camera.position.z + V.z * t]; }
    corners(x, z, w, d, y) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.spot(x + a * w / 2, y, z + b * d / 2)); }
    // Moves the camera so far away that the board just fits into a rectangle of the screen
    fit(rect, tilt, turn) {
      const p = { tilt, turn, dist: 30, sx: 0, sy: 0 }, half = this.u.uRim.value.x, keep = this.sway; this.sway = { x: 0, y: 0 }; let box;
      for (let k = 0; k < 8; k++) {
        p.sx = p.sy = 0; this.aim(p); const pts = [...this.corners(0, 0, 2 * half, 2 * half, TOP), ...this.corners(0, 0, 2 * half, 2 * half, 0)], xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
        box = [min(...xs), min(...ys), max(...xs), max(...ys)]; p.dist *= max((box[2] - box[0]) / rect.w, (box[3] - box[1]) / rect.h);
      }
      p.sx = ((rect.x + rect.w / 2) - (box[0] + box[2]) / 2) / this.w * 2; p.sy = -((rect.y + rect.h / 2) - (box[1] + box[3]) / 2) / this.h * 2; this.sway = keep; return p;
    }
    // sizes in CSS pixels. board and pad: the rectangles the page keeps free for them; stage: where the board stands on the first screen
    arrange({ w, h, board, pad, stage, tilt, rim, props }) {
      this.w = w; this.h = h; const { renderer: r, camera: c } = this; r.setPixelRatio(min(globalThis.devicePixelRatio || 1, 2) * (this.quality || 1)); r.setSize(w, h, false); c.aspect = w / h; c.fov = 26; this.setRim(rim);
      const { poses } = this; poses.play = this.fit(board, tilt, 0); poses.rest = this.fit({ x: board.x + board.w * .04, y: board.y + board.h * .04, w: board.w * .92, h: board.h * .92 }, tilt + .3, -.12); poses.menu = this.fit(stage, stage.tilt, stage.turn);
      this.aim(poses.play);
      if (pad.w) {                                                // the keys lie on the table, five across and two deep, exactly in their rectangle
        const cx = pad.x + pad.w / 2, cy = pad.y + pad.h / 2, y = THICK, [x0] = this.ground(pad.x, cy, y), [x1] = this.ground(pad.x + pad.w, cy, y), [, z0] = this.ground(cx, pad.y, y), [, z1] = this.ground(cx, pad.y + pad.h, y);
        const px = (x1 - x0) / 5, pz = (z1 - z0) / 2, mid = (z0 + z1) / 2; this.pad = { x: (x0 + x1) / 2, z: mid, w: 5 * px, d: 2 * pz };
        this.keys.forEach((k, i) => { k.x = this.pad.x + (i % 5 - 2) * px; k.z = mid + (floor(i / 5) - .5) * pz; k.sx = (px - .09) / TILE; k.sz = (pz - .09) / TILE; k.size = min(px, pz); });
      }
      const reach = max(this.u.uRim.value.x, abs(this.pad?.x || 0) + (this.pad?.w || 0) / 2, abs(this.pad?.z || 0) + (this.pad?.d || 0) / 2), s = this.sun.shadow.camera, half = (this.u.uRim.value.x + reach) / 2 + 1.6, off = (reach - this.u.uRim.value.x) / 2;
      this.sun.target.position.set(abs(this.pad?.x || 0) > abs(this.pad?.z || 0) ? off : 0, 0, abs(this.pad?.z || 0) >= abs(this.pad?.x || 0) ? off : 0); this.sun.target.updateMatrixWorld();
      s.left = s.bottom = -half * 1.1; s.right = s.top = half * 1.1; s.near = 5; s.far = 60; s.updateProjectionMatrix();
      this.setProps(props); this.lightUp(); this.aim(this.pose || (this.pose = { ...poses.menu })); this.goal && this.go(this.goal, 0); this.wake();
    }
    setProps({ bowl, lamps, flowers, loose, tidy = false }) {
      this.tidy = tidy;
      this.bowl.position.set(bowl[0], 0, bowl[1]); this.marigolds.position.set(flowers[0], 0, flowers[1]); this.loose = loose.map(([d, x, z, turn, ink]) => ({ d, x, z, turn, ink: lin(ink) }));
      lamps.forEach(([x, z], k) => { this.diyas[k].g.position.set(x, 0, z); this.diyas[k].g.rotation.y = k ? 2.4 : .6; this.lamps[k].position.set(x * .96, 2.3, z * .96); });
    }
    go(name, secs = 1.5) {
      this.goal = name; const from = { ...this.pose }, to = this.poses[name], was = this.scenic, want = name === 'menu' ? 1 : 0;
      this.play('camera', this.reduced ? 0 : secs, t => { this.pose = { tilt: mix(from.tilt, to.tilt, t), turn: mix(from.turn, to.turn, t), dist: exp(mix(Math.log(from.dist), Math.log(to.dist), t)), sx: mix(from.sx, to.sx, t), sy: mix(from.sy, to.sy, t) }; this.scenic = mix(was, want, t); this.lightUp(); }, { ease: 'glide' });
    }
    // The CSS that lays a flat element of the size w × h onto four corners of the screen
    static pin(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
      const ax = x1 - x2, bx = x3 - x2, cx = x0 - x1 + x2 - x3, ay = y1 - y2, by = y3 - y2, cy = y0 - y1 + y2 - y3, den = ax * by - bx * ay, g = (cx * by - bx * cy) / den, k = (ax * cy - cx * ay) / den;
      return `matrix3d(${[(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].map(v => +v.toFixed(7)).join(',')})`;
    }
    boardQuad() { return this.corners(0, 0, 2 * HALF, 2 * HALF, TOP); }
    padQuad() { const p = this.pad; return this.corners(p.x, p.z, p.w, p.d, THICK); }

    // ---- What the board shows ----
    // view: { digits, kinds, notes, cuts, tones } with 81 entries each, { blooms } with 9, the numbers { strong, picked }, and { calm }: the mouse lights nothing up.
    show(view, { instant = false, from = -1, order = null } = {}) {
      this.picked = view.picked; this.calm = view.calm;
      for (const s of this.squares) {
        const i = s.i, d = view.digits[i], kind = view.kinds[i];
        if (d !== s.d) { if (s.d) this.lift(s, instant); s.d = d; if (d) this.drop(s, { instant, key: from === i ? d - 1 : -1, delay: order ? order(i) : 0 }); }
        if (d && kind !== s.kind) { s.wantInk = INKS[kind]; const slip = kind === 'wrong' ? .3 : 0; if (instant || s.kind === '') { s.slip = slip; s.ink.copy(s.wantInk); } else { const was = s.slip; this.play('slip' + i, .25, t => { s.slip = mix(was, slip, t); }, { ease: 'back' }); } }
        s.kind = d ? kind : '';
        if (s.notes !== view.notes[i] || s.cuts !== view.cuts[i]) { const more = view.notes[i] & ~s.notes; s.notes = view.notes[i]; s.cuts = view.cuts[i]; if (more && !instant) { s.fresh = more; this.play('note' + i, .16, t => { s.grow = t; }, { ease: 'back', end: () => { s.fresh = 0; } }); } }
        s.strong = view.strong; s.look = view.tones[i]; this.settle(s); if (instant) { s.tone.copy(s.want); s.y = s.wantY; }
      }
      view.blooms.forEach((on, b) => { if (on === this.bloomed[b]) return; this.bloomed[b] = on; const was = this.blooms[b]; this.play('bloom' + b, instant ? 0 : on ? 1.5 : .3, t => { this.blooms[b] = mix(was, on ? 1 : 0, t); }, { ease: 'out', delay: on && !instant ? .15 : 0 }); });
      this.wake();
    }
    drop(s, { instant, key, delay }) {
      const { i } = s; s.size = 1; s.fx = s.fy = s.fz = s.turn = 0; s.kind = ''; this.stop('drop' + i);
      if (instant || this.reduced) { this.onLand(i, true); return; }
      const land = () => { this.press(s, .05); this.onLand(i, false); };
      if (key >= 0 && this.pad) {                                 // from its key, in a bow, to the square
        const k = this.keys[key], x = k.x - s.x, z = k.z - s.z, far = hypot(x, z), side = x > 0 ? 1 : -1; k.small = .2;
        const fly = t => { const e = EASE.both(t); s.fx = x * (1 - e); s.fz = z * (1 - e); s.fy = (THICK - TOP) * (1 - e) + sin(PI * t) * (.9 + far * .09); s.size = mix(k.size, 1, e); s.turn = sin(PI * t) * side * .7; }; fly(0);
        this.play('drop' + i, .2 + min(.16, far * .013), fly, { ease: 'even', end: land });
      } else { const high = 2.4 + (i * 7 % 5) * .2, fall = t => { s.fy = high * (1 - t); s.size = min(1, t * 3); s.turn = (1 - t) * (i % 2 ? .8 : -.8); }; fall(0); this.play('drop' + i, .3, fall, { ease: 'fall', delay, end: land }); }
    }
    lift(s, instant) {                                            // a digit leaves: it rises and gets smaller
      this.stop('drop' + s.i); const { d, x, z, turn, slip, ink } = s, g = { d, x: x + s.fx, y: TOP + s.y + s.fy, z: z + s.fz, size: s.size, turn: turn + slip, ink: ink.clone() }; s.size = 0; s.slip = 0;
      if (instant || this.reduced) return; const { y, size } = g; this.ghosts.add(g); this.play(g, .2, t => { g.y = y + t * .7; g.size = size * (1 - t); g.turn += .03; }, { ease: 'even', end: () => this.ghosts.delete(g) });
    }
    press(s, deep) { this.play(s, .26, t => { s.dip = -deep * sin(PI * t) * (1 - t) * 2; }, { ease: 'even', end: () => { s.dip = 0; } }); }
    pressKey(k) { const key = this.keys[k]; this.play(key, .2, t => { key.dip = -.1 * sin(PI * t); }, { ease: 'even', end: () => { key.dip = 0; } }); }
    refuse(i) { const s = this.squares[i]; if (this.reduced) return; this.play('no' + i, .3, t => { s.fx = sin(t * PI * 5) * .05 * (1 - t); }, { ease: 'even', end: () => { s.fx = 0; } }); }
    // A row, column or box is full: its tiles dip one after the other, away from the last square
    wave(squares, from) { if (this.reduced) return; const a = this.squares[from]; for (const i of squares) { const s = this.squares[i], far = hypot(s.x - a.x, s.z - a.z); this.play('wave' + i, .42, t => { s.dip = sin(PI * 2 * t) * .11 * (1 - t); }, { ease: 'even', delay: .22 + far * .05, end: () => { s.dip = 0; } }); } }
    // The keys: `left` says how many of each digit are still missing; `small` is true while notes are written
    showKeys({ left, small, up }) {
      this.keysUp = up; this.keys.forEach((k, n) => { const done = n < 9 && !left[n + 1]; k.wantUp = up ? 1 : 0; k.want = done ? TONES.off : TONES.key; k.wantSmall = n === ERASE ? 0 : small ? .48 : 1; k.wantInk = done ? INKS.over : small ? INKS.note : INKS.mine; }); this.wake();
    }
    // The puzzle is solved: every tile turns over, from the last square outwards, and shows the flowers on its back
    turnOver(from, on, end) {
      const a = this.squares[max(0, from)]; let last = 0; this.flipped = on;
      for (const s of this.squares) { const wait = this.reduced ? 0 : hypot(s.x - a.x, s.z - a.z) * .085, was = s.flip, to = on ? PI : 0; last = max(last, wait); this.play('flip' + s.i, this.reduced ? 0 : .62, t => { s.flip = mix(was, to, t); s.up = sin(PI * t) * .85; }, { ease: 'both', delay: wait, end: () => { s.flip = to; s.up = 0; } }); }
      this.play('flips', 0, () => {}, { delay: this.reduced ? 0 : last + .7, end });
    }
    rain() {                                                      // marigold petals come down on the finished board
      if (this.reduced) return; const n = 80, c = new T.Color(), wide = 2 * this.u.uRim.value.x; this.drops = Array.from({ length: n }, (_, k) => ({ x: (Math.random() - .5) * wide, z: (Math.random() - .5) * wide, y: 7 + Math.random() * 13, v: 1.7 + Math.random() * 1.1, a: Math.random() * 7, spin: (Math.random() - .5) * 3, sway: Math.random() * 7, size: .7 + Math.random() * .5, k }));
      for (let k = 0; k < n; k++) this.fall.setColorAt(k, c.copy(lin(k % 5 ? '#e8740c' : '#b3281c')).lerp(lin('#ffa51c'), Math.random() * .8)); this.fall.instanceColor.needsUpdate = true; this.fall.count = n; this.wake();
    }
    clearRain() { this.drops = []; this.fall.count = 0; }

    // ---- Moving and drawing ----
    play(key, secs, step, { ease = 'out', delay = 0, end } = {}) {
      if (secs <= 0 && delay <= 0) { this.tweens.delete(key); step(1); end?.(); this.wake(); return; }
      this.tweens.set(key, { t: -delay, secs, step, ease: EASE[ease], end }); this.wake();
    }
    stop(key) { this.tweens.delete(key); }
    wake() { if (!this.waiting && !this.off) this.waiting = requestAnimationFrame(this.tick); }
    tick(now) {
      this.waiting = 0; const gap = (now - (this.last || 0)) / 1000, dt = this.running ? min(gap, .2) : 1 / 60; this.last = now;        // after a rest, the time since the last picture says nothing
      const moving = this.advance(dt), burning = this.mood.lamps > .02 && !this.reduced;
      if (moving || !burning) { if (this.running) this.measure(gap); this.draw(); } else if (now - (this.lit || 0) > 90) { this.lit = now; this.lightUp(now / 1000); this.renderer.render(this.scene, this.camera); }        // only the lamps flicker
      this.running = moving; if (moving || burning) this.wake();
    }
    // One step of time. Says whether anything is still moving.
    advance(dt) {
      for (const [key, w] of [...this.tweens]) { w.t += dt; if (w.t < 0) continue; const t = w.secs > 0 ? min(1, w.t / w.secs) : 1; w.step(w.ease(t)); if (t >= 1 && this.tweens.get(key) === w) { this.tweens.delete(key); w.end?.(); } }
      const near = 1 - exp(-dt * 16), slow = 1 - exp(-dt * 5); let left = 0;
      const go = (o, k, to, rate = near) => { const d = to - o[k]; if (abs(d) < .0015) { o[k] = to; return; } o[k] += d * (this.reduced ? 1 : rate); left = 1; };
      const tint = (c, to) => { if (abs(c.r - to.r) + abs(c.g - to.g) + abs(c.b - to.b) < .004) { c.copy(to); return; } c.lerp(to, this.reduced ? 1 : near); left = 1; };
      for (const s of this.squares) { tint(s.tone, s.want); tint(s.ink, s.wantInk); go(s, 'y', s.wantY); }
      for (const k of this.keys) { tint(k.tone, k.want); tint(k.ink, k.wantInk); go(k, 'up', k.wantUp); go(k, 'rise', k.wantRise); go(k, 'small', k.wantSmall); }
      const { sway } = this, sx = sway.x, sy = sway.y; go(sway, 'x', sway.wantX, slow); go(sway, 'y', sway.wantY, slow); this.swayed = sx !== sway.x || sy !== sway.y;
      let falling = 0;
      for (const p of this.drops) { const ground = abs(p.x) < this.u.uRim.value.x && abs(p.z) < this.u.uRim.value.x ? TOP + .04 : .04; if (p.y > ground) { p.y = max(ground, p.y - p.v * dt); p.sway += dt * 2.4; p.a += p.spin * dt; p.x += cos(p.sway) * dt * .7; falling = 1; } place(M, p.x, p.y, p.z, { turn: p.a, flip: p.y > ground ? sin(p.sway) * .9 : .08, roll: p.y > ground ? cos(p.sway * 1.3) * .7 : 0, sx: p.size, sy: p.size, sz: p.size }); this.fall.setMatrixAt(p.k, M); }
      if (falling) this.fall.instanceMatrix.needsUpdate = true;
      return !!(left || falling || this.tweens.size);
    }
    lay() {                                                       // puts every stone where it belongs at this moment
      const { tiles, digits, notes, strikes, life } = this, count = new Array(10).fill(0), small = new Array(10).fill(0); let lines = 0;
      const put = (d, matrix, ink) => { const k = count[d]++; digits[d].setMatrixAt(k, matrix); digits[d].setColorAt(k, ink); };
      for (const s of this.squares) {
        const { i } = s, y = TOP - THICK / 2 + s.y + s.dip + (s.up || 0); place(M, s.x, y, s.z, { flip: s.flip }); tiles.setMatrixAt(i, M); tiles.setColorAt(i, s.tone); life.setX(i, this.blooms[BOX[i]]);
        if (s.flip > 2) continue;
        if (s.d && s.size > .01) { const e = s.size; put(s.d, N.multiplyMatrices(M, place(N, s.fx, THICK / 2 + s.fy - .012, s.fz, { turn: s.turn + s.slip, sx: e, sy: e, sz: e })), s.ink); }
        if (!s.d && (s.notes | s.cuts)) for (let d = 1; d <= 9; d++) {
          const b = 1 << (d - 1); if (!((s.notes | s.cuts) & b)) continue; const e = .42 * (s.fresh & b ? s.grow : 1), x = ((d - 1) % 3 - 1) * .29, z = (floor((d - 1) / 3) - 1) * .295, k = small[d]++;
          notes[d].setMatrixAt(k, N.multiplyMatrices(M, place(N, x, THICK / 2 + .003, z, { sx: e, sy: 1, sz: e }))); notes[d].setColorAt(k, s.cuts & b ? INKS.cut : s.strong === d ? INKS.strong : INKS.note);
          if (s.cuts & b) { strikes.setMatrixAt(lines, N.multiplyMatrices(M, place(N, x, THICK / 2 + .006, z, { turn: .6 }))); strikes.setColorAt(lines++, INKS.cut); }
        }
      }
      this.keys.forEach((k, n) => {
        const y = THICK / 2 + k.dip + k.rise - (1 - k.up) * (THICK + .1); place(M, k.x, y, k.z, { sx: k.sx, sz: k.sz }); tiles.setMatrixAt(81 + n, M); tiles.setColorAt(81 + n, k.tone);
        if (n !== ERASE && k.small > .02 && k.up > .05) { const e = k.size * k.small; put(n + 1, place(N, k.x - .05 * k.sx, y + THICK / 2 - .012, k.z, { sx: e, sy: e, sz: e }), k.ink); }        // a little to the left: the page writes beside it how many are missing
      });
      for (const g of this.ghosts) if (g.size > .01) put(g.d, place(N, g.x, g.y - .012, g.z, { turn: g.turn, sx: g.size, sy: g.size, sz: g.size }), g.ink);
      this.flowers.count = this.tidy && this.scenic < .4 ? 285 : 300;                         // on a phone no loose petals lie under the buttons
      if (this.scenic > .05) for (const s of this.loose) { const e = 1.35 * this.scenic; put(s.d, place(N, s.x, 0, s.z, { turn: s.turn, sx: e, sy: 2 * this.scenic, sz: e }), s.ink); }
      tiles.instanceMatrix.needsUpdate = tiles.instanceColor.needsUpdate = life.needsUpdate = true;
      for (let d = 1; d <= 9; d++) for (const [m, n] of [[digits[d], count[d]], [notes[d], small[d]]]) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
      strikes.count = lines; strikes.visible = lines > 0; if (lines) strikes.instanceMatrix.needsUpdate = strikes.instanceColor.needsUpdate = true;
    }
    draw() { if (this.off || !this.w) return; this.lay(); this.aim(this.pose); this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.scene, this.camera); this.onAim(); }
    // On a slow device the picture gets a little coarser instead of jerky
    measure(gap) { this.slow = (this.slow || 0) * .94 + (gap > .034 ? .06 : 0); if (this.slow > .7 && (this.quality || 1) > .55) { this.quality = (this.quality || 1) * .78; this.slow = 0; this.renderer.setPixelRatio(min(globalThis.devicePixelRatio || 1, 2) * this.quality); } }
    look(x, y) { if (this.reduced || (this.sway.wantX === x && this.sway.wantY === y)) return; this.sway.wantX = x; this.sway.wantY = y; this.wake(); }
    // The mouse is over a square or a key (or over nothing: -1): that stone rises a little
    hover(square, key) { if (this.over === square && this.overKey === key) return; this.over = square; this.overKey = key; for (const s of this.squares) this.settle(s); this.keys.forEach((k, n) => { k.wantRise = n === key ? .05 : 0; }); this.wake(); }
    settle(s) { const over = s.i === this.over && !this.calm; s.wantY = s.i === this.picked ? .055 : over ? .04 : 0; s.want = TONES[over && (s.look === 'plain' || s.look === 'near') ? 'over' : s.look]; }
  }
  const softDot = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); };

  SM.Scene = Scene;
})();
