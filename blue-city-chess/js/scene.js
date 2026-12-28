/* The 3D board: the scene, the camera, and turning clicks into squares. */
self.BC = self.BC || {};
if (self.THREE) {
  const T = THREE, { PI, sin, cos, tan, min, max, abs, hypot, round, floor } = Math;
  const clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2, settle = t => 1 - (1 - t) ** 3;
  const X = s => (s & 7) - 3.5, Z = s => 3.5 - (s >> 3);
  const COLOR = { light: '#ece9dd', dark: '#6b93cd', mark: '#ffb01f', check: '#e0213c' };

  T.ColorManagement.legacyMode = false;
  // Tone mapping that only touches the highlights, so the painted colours stay the colours that were chosen (after Khronos PBR Neutral).
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  float low = min( color.r, min( color.g, color.b ) ), toe = low < .08 ? low - 6.25 * low * low : .04;
  color -= toe;
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak < .76 ) return color;
  float top = 1. - .0576 / ( peak - .52 );
  color *= top / peak;
  return mix( color, vec3( top ), 1. - 1. / ( .15 * ( peak - top ) + 1. ) );
}`);

  /* Solid wood: the colour comes from where a point lies inside the log, so the rings run through the carving as they do in a turned piece. */
  const wood = (light, dark, deep, { seed = 0, along = 'y', fine = true, ...more } = {}) => {
    const m = new (fine ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ roughness: .42, metalness: 0, envMapIntensity: .5, ...(fine && { clearcoat: .55, clearcoatRoughness: .22 }), ...more });
    const r = BC.world.random(seed * 97 + 13), at = new T.Vector3(r() * 40, r() * 40, r() * 40), heart = new T.Vector2(.5 + r() * .5, (r() - .5) * .9);
    const uniforms = { wAt: { value: at }, wHeart: { value: heart }, wLight: { value: new T.Color(light) }, wDark: { value: new T.Color(dark) }, wDeep: { value: new T.Color(deep) }, wFade: m.userData.fade = { value: 0 }, wFlat: { value: new T.Color('#ffffff') } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWood;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvWood = position${along === 'x' ? '.yxz' : along === 'z' ? '.xzy' : ''};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWood;
uniform vec3 wAt, wLight, wDark, wDeep;
uniform vec2 wHeart;
float wHash( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float wNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f );
  return mix( mix( mix( wHash( i ), wHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( wHash( i + vec3( 0, 1, 0 ) ), wHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( wHash( i + vec3( 0, 0, 1 ) ), wHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( wHash( i + vec3( 0, 1, 1 ) ), wHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float wGrain;`).replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 p = vWood + wAt;
  float wander = wNoise( p * vec3( 2.2, .7, 2.2 ) ) * .16 + wNoise( p * vec3( 7., 1.6, 7. ) ) * .025;
  float ring = ( length( vWood.xz - wHeart ) + wander ) * 11.;
  float t = fract( ring ), late = smoothstep( .15, .82, t ) * ( 1. - smoothstep( .86, 1., t ) );
  float fibre = wNoise( p * vec3( 70., 3.5, 70. ) ), broad = wNoise( p * vec3( 1.1, .35, 1.1 ) );
  wGrain = late * .62 + fibre * .3;
  vec3 tone = mix( wLight, wDark, clamp( wGrain + ( broad - .5 ) * .5, 0., 1. ) );
  diffuseColor.rgb = mix( tone, wDeep, smoothstep( .72, .95, fibre ) * .3 );
}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor + ( wGrain - .4 ) * .16, .05, 1. );');
    };
    m.customProgramCacheKey = () => 'wood' + along;
    return m;
  };
  const BOX = ['#f0d5a6', '#dcb57c', '#b78450'], SHEESHAM = ['#6a3520', '#371710', '#1c0b08'], FRAME = ['#7d4427', '#4a2214', '#2a110a'];

  const texture = (canvas, renderer) => { const t = new T.CanvasTexture(canvas); t.encoding = T.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };

  /* The playing surface: slabs of pale and blue stone, each with its own veins, set in thin lines of brass. */
  const slabs = size => BC.world.sheet(size, size, g => {
    const r = BC.world.random(3), u = size / 8;
    for (let s = 0; s < 64; s++) {
      const x = (s & 7) * u, y = (7 - (s >> 3)) * u, pale = (s & 7) + (s >> 3) & 1;
      g.save();
      g.beginPath(); g.rect(x, y, u, u); g.clip();
      g.fillStyle = pale ? COLOR.light : COLOR.dark; g.fillRect(x, y, u, u);
      for (let i = 0; i < 9; i++) { const cx = x + r() * u, cy = y + r() * u, a = u * (.3 + r() * .6), f = g.createRadialGradient(cx, cy, 0, cx, cy, a), c = pale ? r() < .5 ? '255,255,250' : '196,190,178' : r() < .5 ? '128,166,220' : '66,104,168'; f.addColorStop(0, `rgba(${c},${.1 + r() * .16})`); f.addColorStop(1, `rgba(${c},0)`); g.fillStyle = f; g.fillRect(x, y, u, u); }
      const lean = r() * PI;
      for (let i = 0, n = 2 + floor(r() * 3); i < n; i++) {
        let px = x + r() * u, py = y + r() * u, a = lean + (r() - .5) * .8;
        px -= cos(a) * u; py -= sin(a) * u;
        g.beginPath(); g.moveTo(px, py);
        for (let k = 0; k < 16; k++) { a += (r() - .5) * .55; px += cos(a) * u * .16; py += sin(a) * u * .16; g.lineTo(px, py); }
        g.strokeStyle = pale ? `rgba(126,128,140,${.1 + r() * .2})` : `rgba(226,238,255,${.08 + r() * .2})`; g.lineWidth = u * (.004 + r() * .012); g.lineJoin = 'round'; g.stroke();
      }
      g.restore();
    }
    g.strokeStyle = '#c79b4b'; g.lineWidth = size * .0016;
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * u, 0); g.lineTo(i * u, size); g.moveTo(0, i * u); g.lineTo(size, i * u); g.stroke(); }
  });

  class Scene {
    constructor(canvas, { reduced } = {}) {
      const coarse = matchMedia('(pointer: coarse)').matches, fine = this.fine = !coarse;
      this.canvas = canvas; this.reduced = reduced;
      const renderer = this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.CustomToneMapping; renderer.toneMappingExposure = .84;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
      this.sharp = min(devicePixelRatio || 1, 2);
      this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(32, 1, 1, 9500);
      this.world = BC.world.build(this.scene, renderer, fine);

      const sun = this.sun = new T.DirectionalLight('#ffdcb2', 1.62);
      sun.castShadow = true;
      sun.shadow.mapSize.setScalar(fine ? 3072 : 1536); sun.shadow.normalBias = .018; sun.shadow.bias = -.0004; sun.shadow.radius = fine ? 3.2 : 2;
      Object.assign(sun.shadow.camera, { left: -8.4, right: 8.4, top: 7.4, bottom: -7.4, near: 1, far: 28 });
      this.scene.add(sun, new T.HemisphereLight('#c4d8ff', '#8d94a8', .4));

      this.shapes = BC.pieces.carve(fine);
      this.men = []; this.tweens = new Set(); this.facing = 'w'; this.flat = 0; this.serial = 0;
      this.inset = { left: 0, right: 0, top: 0, bottom: 0 };
      this.orbit = { yaw: 0, pitch: .9, zoom: 1 };
      this.board();
      this.pose = null; this.mode = 'menu';
      // Nothing is drawn unless something changed. `dirty`: the picture; `moved`: the pieces or the light too, so the shadows as well.
      this.clock = 0; this.dirty = this.moved = true; this.active = false; this.load = 16; this.slow = 0;
      const redraw = () => { this.dirty = this.moved = true; };
      canvas.addEventListener('webglcontextrestored', () => { this.world.shine(); redraw(); }); document.addEventListener('visibilitychange', redraw);
      const tick = now => { this.frame = requestAnimationFrame(tick); this.step(now); };
      this.run = on => { if (on === this.active) return; this.active = on; if (on) { this.last = performance.now(); this.dirty = true; this.frame = requestAnimationFrame(tick); } else cancelAnimationFrame(this.frame); };
    }

    board() {
      const { scene, renderer, fine } = this, group = this.table = new T.Group();
      const top = this.top = new T.Mesh(new T.PlaneGeometry(8, 8), new T.MeshStandardMaterial({ map: texture(slabs(fine ? 2048 : 1024), renderer), roughness: .3, envMapIntensity: .5 }));
      top.rotation.x = -PI / 2; top.receiveShadow = true;
      group.add(top);
      // The frame: four mitred mouldings, the same profile swept along each side.
      const IN = 4, OUT = 4.62, LOW = this.world.TOP, lip = [[IN, 0], [IN, .02], [IN + .035, .035], [OUT - .1, .035], [OUT - .03, .012], [OUT, -.05], [OUT, LOW + .05], [OUT + .05, LOW + .012], [OUT + .05, LOW]];
      for (let side = 0; side < 4; side++) {
        const position = [], normal = [];
        for (let i = 1; i < lip.length; i++) {
          const [[a, ya], [b, yb]] = [lip[i - 1], lip[i]], n = hypot(b - a, yb - ya), nz = (ya - yb) / n, ny = (b - a) / n;
          for (const p of [[-a, ya, a], [-b, yb, b], [b, yb, b], [-a, ya, a], [b, yb, b], [a, ya, a]]) { position.push(...p); normal.push(0, ny, nz); }
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
        const m = new T.Mesh(g, wood(...FRAME, { seed: 40 + side, along: 'x', fine, roughness: .38 }));
        m.rotation.y = side * PI / 2; m.castShadow = m.receiveShadow = true;
        group.add(m);
      }
      // Letters and numbers let into the frame on all four sides, each facing its own player.
      const cells = 16, letters = texture(BC.world.sheet(1024, 64, g => { g.font = '700 46px Anek, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3dcae'; [...'abcdefgh12345678'].forEach((c, i) => g.fillText(c, i * 64 + 32, 34)); }), renderer);
      const position = [], uv = [], put = (x, z, i, turn) => { const h = .155, c = cos(turn), s = sin(turn); for (const [a, b] of [[-h, h], [h, h], [h, -h], [-h, h], [h, -h], [-h, -h]]) { position.push(x + a * c + b * s, .0365, z - a * s + b * c); uv.push((i + (a > 0 ? 1 : 0)) / cells, b > 0 ? 0 : 1); } };
      for (let i = 0; i < 8; i++) { put(i - 3.5, 4.325, i, 0); put(i - 3.5, -4.325, i, PI); put(-4.325, 3.5 - i, 8 + i, 0); put(4.325, 3.5 - i, 8 + i, PI); }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      group.add(new T.Mesh(g, new T.MeshBasicMaterial({ map: letters, transparent: true, depthWrite: false })));

      // Marks on the squares are drawn on one sheet of glass over the board.
      this.glass = BC.world.sheet(1024, 1024, () => {});
      const film = this.film = new T.Mesh(new T.PlaneGeometry(8, 8), new T.MeshBasicMaterial({ map: texture(this.glass, renderer), transparent: true, depthWrite: false, toneMapped: false }));
      film.rotation.x = -PI / 2; film.position.y = .004; film.renderOrder = 1;
      group.add(film);

      // A soft darkening where a piece meets the board.
      this.contact = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: texture(BC.world.sheet(128, 128, c => { const f = c.createRadialGradient(64, 64, 20, 64, 64, 64); f.addColorStop(0, 'rgba(16,24,58,.62)'); f.addColorStop(.55, 'rgba(16,24,58,.3)'); f.addColorStop(1, 'rgba(16,24,58,0)'); c.fillStyle = f; c.fillRect(0, 0, 128, 128); }), renderer) });
      this.pad = new T.PlaneGeometry(1, 1).rotateX(-PI / 2);
      scene.add(group);

      // The flat pieces, for the moment the set folds down into the 2D board.
      this.sheet = BC.world.sheet(1536, 512, () => {});
      this.sheetMap = texture(this.sheet, renderer);
      [...'KQRBNPkqrbnp'].forEach((p, i) => { const image = new Image(); image.onload = () => { this.sheet.getContext('2d').drawImage(image, i % 6 * 256, floor(i / 6) * 256, 256, 256); this.sheetMap.needsUpdate = true; }; image.src = 'data:image/svg+xml,' + encodeURIComponent(BC.glyphs.svg(p).replace('<svg ', '<svg width="256" height="256" ')); });
    }

    // ---- Pieces ----
    create(piece, spot) {
      const kind = piece.toLowerCase(), white = piece !== kind, man = { piece, spot, kind }, body = new T.Mesh(this.shapes[kind], wood(...(white ? BOX : SHEESHAM), { seed: ++this.serial, fine: this.fine, roughness: white ? .4 : .34 }));
      body.castShadow = body.receiveShadow = true;
      const shade = new T.Mesh(this.pad, this.contact); shade.scale.setScalar(BC.pieces.WIDTH[kind] * 3.1); shade.position.y = .003; shade.renderOrder = 2;
      const i = 'KQRBNPkqrbnp'.indexOf(piece), g = new T.PlaneGeometry(1, 1), uv = g.attributes.uv;
      for (let k = 0; k < 4; k++) uv.setXY(k, (i % 6 + uv.getX(k)) / 6, 1 - (floor(i / 6) + 1 - uv.getY(k)) / 2);
      const card = new T.Mesh(g.rotateX(-PI / 2), new T.MeshBasicMaterial({ map: this.sheetMap, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
      card.position.y = .02; card.renderOrder = 3; card.visible = false;
      man.root = new T.Group(); man.root.add(body, shade, card);
      Object.assign(man, { body, shade, card, lift: 0, size: 1, turn: this.turnOf(piece) });
      body.rotation.y = man.turn;
      this.scene.add(man.root);
      this.place(man, spot);
      return man;
    }
    // Knights show their profile to both players and bishops the cut in the mitre.
    turnOf(piece) { const kind = piece.toLowerCase(), away = piece === kind ? PI : 0; return away + (kind === 'n' ? PI / 2 - .5 : kind === 'b' ? .62 : 0); }
    spotAt(spot) {
      if (typeof spot === 'number') return [X(spot), 0, Z(spot), 1];
      // Off the board: your captures at the far right, your losses at the far left, filling up towards you.
      const i = +spot.slice(1), way = this.facing === 'w' ? 1 : -1, side = spot[0] === this.facing ? -1 : 1;
      return [way * side * (5.36 + (i & 1) * .76), this.world.TOP, way * ((i >> 1) * .84 - 3.9), .8];
    }
    place(man, spot) { this.moved = true; const [x, y, z, size] = this.spotAt(spot); man.spot = spot; man.size = size; man.root.position.set(x, y, z); man.root.scale.setScalar(size); }

    tween(ms, draw, curve = ease) {
      if (this.reduced || !this.active || ms <= 0) { draw(1); this.dirty = this.moved = true; return Promise.resolve(); }
      return new Promise(done => { const t = { from: null, ms, draw, curve, done }; this.tweens.add(t); });
    }
    /* Brings the pieces to a position. With `move`, it is played as a move; otherwise pieces simply travel to where they belong. */
    arrange(position, taken, { move, instant, onLand } = {}) {
      const plan = BC.boards.reconcile(this.men, BC.boards.spots(position.board, taken), move), jobs = [];
      for (const man of plan.drop) { this.men.splice(this.men.indexOf(man), 1); if (instant) this.discard(man); else jobs.push(this.tween(200, t => man.root.scale.setScalar(max(.001, man.size * (1 - t))), t => t).then(() => this.discard(man))); }
      const grow = move && move.promotion ? 260 : 0;
      for (const { piece, spot } of plan.add) { const man = this.create(piece, spot); this.men.push(man); if (!instant) { man.root.scale.setScalar(.001); jobs.push(this.tween(grow + 260, t => man.root.scale.setScalar(max(.001, man.size * settle(clamp((t * (grow + 260) - grow) / 260, 0, 1)))), t => t)); } }
      let landed = false;
      for (const { item: man, spot } of plan.go) {
        const [x1, y1, z1, s1] = this.spotAt(spot), { x: x0, y: y0, z: z0 } = man.root.position, s0 = man.root.scale.x, far = hypot(x1 - x0, z1 - z0), off = typeof spot === 'string';
        const main = move && man.piece === move.piece && spot === move.to;
        const trip = man.trip = {};
        man.spot = spot; man.size = s1;
        if (instant) { man.trip = null; this.place(man, spot); continue; }
        // The captured piece leaves as the other arrives; a knight jumps higher than the pieces that slide.
        const wait = off && move ? 190 : 0, ms = off ? 460 : 230 + min(far, 7) * 38, high = man.dropped ? 0 : off ? 1.5 : man.kind === 'n' || !move ? .95 : move && move.castle && man.kind === 'r' ? 1.5 : .16;
        man.dropped = false;
        jobs.push(this.tween(wait + ms, t => {
          if (man.trip !== trip) return;
          const u = clamp((t * (wait + ms) - wait) / ms, 0, 1), e = ease(u);
          if (t === 1) man.trip = null;
          man.root.position.set(mix(x0, x1, e), mix(y0, y1, e) + high * 4 * u * (1 - u), mix(z0, z1, e));
          man.root.scale.setScalar(mix(s0, s1, e));
          if (main && u > .93 && !landed) { landed = true; onLand && onLand(); }
        }, t => t));
      }
      for (const { item: man, spot } of plan.stay) if (!man.held && !man.trip) { const [x, y, z, s] = this.spotAt(spot); man.root.position.set(x, y, z); man.root.scale.setScalar(s); man.size = s; }
      if (!landed && (instant || !plan.go.length)) { landed = true; onLand && onLand(); }
      this.dirty = this.moved = true;
      return Promise.all(jobs);
    }
    discard(man) { this.scene.remove(man.root); man.body.material.dispose(); man.card.geometry.dispose(); man.card.material.dispose(); this.dirty = this.moved = true; }

    /* Where there is no room beside the board, captured pieces leave the scene once they have been carried off. */
    clear() { for (const man of this.men) man.root.visible = typeof man.spot === 'number' || this.trays !== false || !!man.trip; }

    marks({ last, selected = -1, targets = [], check = -1, cursor = -1 } = {}) {
      const g = this.glass.getContext('2d'), u = 128;
      g.clearRect(0, 0, 1024, 1024);
      const at = s => [(s & 7) * u, (7 - (s >> 3)) * u], fill = (s, c) => { g.fillStyle = c; g.fillRect(at(s)[0] + 1, at(s)[1] + 1, u - 2, u - 2); };
      if (last) for (const s of [last.from, last.to]) fill(s, (s & 7) + (s >> 3) & 1 ? 'rgba(255,221,146,.93)' : 'rgba(233,184,88,.95)');
      if (check >= 0) { const [x, y] = at(check), f = g.createRadialGradient(x + 64, y + 64, 22, x + 64, y + 64, 76); f.addColorStop(0, 'rgba(224,33,60,.95)'); f.addColorStop(.55, 'rgba(224,33,60,.75)'); f.addColorStop(1, 'rgba(224,33,60,0)'); g.fillStyle = f; g.fillRect(x, y, u, u); }
      if (selected >= 0) fill(selected, 'rgba(255,170,20,.96)');
      for (const { to, takes } of targets) {
        const [x, y] = at(to);
        g.beginPath(); g.arc(x + 64, y + 64, takes ? 54 : 19, 0, 7);
        if (takes) { g.strokeStyle = COLOR.mark; g.lineWidth = 11; g.stroke(); } else { g.fillStyle = COLOR.mark; g.fill(); g.strokeStyle = 'rgba(27,37,82,.55)'; g.lineWidth = 3; g.stroke(); }
      }
      if (cursor >= 0) { const [x, y] = at(cursor); g.strokeStyle = '#1b2552'; g.lineWidth = 12; g.strokeRect(x + 6, y + 6, u - 12, u - 12); g.strokeStyle = '#fffdf5'; g.lineWidth = 6; g.strokeRect(x + 6, y + 6, u - 12, u - 12); }
      this.film.material.map.needsUpdate = true;
      this.dirty = true;
    }

    // ---- Camera ----
    /* inset: how much of the canvas is covered by other things, so the board can be centred in what is left. */
    resize(width, height, inset = this.inset) {
      this.size = { width, height }; this.inset = inset;
      this.renderer.setPixelRatio(this.sharp); this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.aim(); this.dirty = true;
    }
    /* Where the camera has to be for a mode, as { yaw, pitch, dist, fov, tx, ty, tz, sx, sy }; sx and sy slide the picture, in pixels. */
    goal(mode = this.mode) {
      const { width, height } = this.size, { left, right, top, bottom } = this.inset, side = this.facing === 'w' ? 0 : PI, slide = { sx: (left - right) / 2, sy: (top - bottom) / 2 };
      const w = max(80, width - left - right), h = max(80, height - top - bottom);
      if (mode === 'menu') { const tall = clamp((h / w - .7) / .9, 0, 1); return { yaw: -.42, sun: 0, pitch: .15, dist: mix(16, 21, tall), fov: 49, tx: .35, ty: 3.1, tz: .1, ...slide }; }
      if (mode === 'above') { const px = this.flatSize || min(w, h) * .92, fov = 9, dist = height / px * 4 / tan(fov * PI / 360); return { yaw: side, sun: side, pitch: PI / 2, dist, fov, tx: 0, ty: 0, tz: 0, ...slide }; }
      const { yaw, pitch, zoom } = this.orbit, fov = 32, half = tan(fov * PI / 360), room = [w / width, h / height], aspect = width / height;
      // Back away until the frame of the board, and a king standing on any corner of it, fit in the space there is.
      const fits = (dist, wide = 4.7) => {
        let x = 0, lo = 9, hi = -9;
        for (const [cx, cz] of [[4.7, 4.7], [4.7, -4.7], [wide, -4.4], [wide, -1]]) for (const cy of [0, 1.1]) {
          const a = cx * cos(yaw) - cz * sin(yaw), b = cx * sin(yaw) + cz * cos(yaw), depth = dist - b * cos(pitch) - cy * sin(pitch), v = (cy * cos(pitch) - b * sin(pitch)) / depth / half;
          x = max(x, abs(a) / depth / half / aspect); lo = min(lo, v); hi = max(hi, v);
        }
        return { ok: x < room[0] * .97 && (hi - lo) / 2 < room[1] * .96, middle: (hi + lo) / 2 };
      };
      const closest = wide => { let near = 6, far = 90; for (let i = 0; i < 26; i++) { const m = (near + far) / 2; if (fits(m, wide).ok) far = m; else near = m; } return far; };
      const bare = closest(4.7), full = closest(6.55), far = full < bare * 1.09 ? full : bare;
      this.trays = far === full;
      return { yaw: yaw + side, sun: side, pitch, dist: far * zoom, fov, tx: 0, ty: 0, tz: 0, sx: slide.sx, sy: slide.sy + fits(far).middle * height / 2 };
    }
    aim(pose = this.goal()) {
      if (!this.size) return;
      this.pose = pose;
      const { camera } = this, { yaw, pitch, dist, fov, tx, ty, tz, sx, sy, sun } = pose, { width, height } = this.size;
      camera.fov = fov;
      camera.position.set(tx + dist * cos(pitch) * sin(yaw), ty + dist * sin(pitch), tz + dist * cos(pitch) * cos(yaw));
      // The light always falls from the left of whoever is playing, as if the board were turned and not the room.
      this.sun.position.set(-9 * cos(sun) + 6.4 * sin(sun), 8.6, 9 * sin(sun) + 6.4 * cos(sun));
      camera.up.set(-sin(yaw) * sin(pitch), cos(pitch), -cos(yaw) * sin(pitch));
      camera.lookAt(tx, ty, tz);
      camera.near = max(.5, dist * .06); camera.far = 9500 + dist;
      camera.setViewOffset(width, height, -sx, -sy, width, height);
      this.dirty = true;
    }
    fly(mode, ms = 1100) {
      const from = this.pose || this.goal(), to = this.goal(mode), half = a => (a % (2 * PI) + 3 * PI) % (2 * PI) - PI, turn = half(to.yaw - from.yaw), swing = half(to.sun - from.sun), id = this.flight = {};
      this.mode = mode;
      // Distances are blended as zoom, so a move to a long lens stays even.
      const scale = p => p.dist * tan(p.fov * PI / 360), s0 = scale(from), s1 = scale(to);
      return this.tween(ms, t => {
        if (this.flight !== id) return;
        const goal = t === 1 ? this.goal() : to, p = {};
        for (const k in goal) p[k] = mix(from[k], goal[k], t);
        p.yaw = t === 1 ? goal.yaw : from.yaw + turn * t;
        p.sun = t === 1 ? goal.sun : from.sun + swing * t;
        if (t < 1) p.dist = s0 * (s1 / s0) ** t / tan(p.fov * PI / 360);
        this.aim(p);
        if (t === 1) this.flight = null;
      });
    }
    face(color, ms = 900) {
      if (color === this.facing) return Promise.resolve();
      this.facing = color; this.orbit.yaw = 0;
      for (const man of this.men) if (typeof man.spot === 'string') this.place(man, man.spot);
      return this.mode === 'menu' ? Promise.resolve() : this.fly(this.mode, ms); }
    drag(dx, dy) { if (this.mode !== 'play' || this.flight) return; const o = this.orbit; o.yaw -= dx * .006; o.pitch = clamp(o.pitch + dy * .005, .22, 1.5); this.aim(); }
    dolly(k) { if (this.mode !== 'play' || this.flight) return; this.orbit.zoom = clamp(this.orbit.zoom * k, .55, 1.6); this.aim(); }
    settleView() { Object.assign(this.orbit, { yaw: 0, pitch: this.rest(), zoom: 1 }); }
    rest() { const { width, height } = this.size || { width: 1, height: 1 }, { left, right, top, bottom } = this.inset, tall = (height - top - bottom) / (width - left - right); return clamp(.86 + (tall - .8) * .16, .8, .98); }

    /* t = 0 is the set standing on the table, t = 1 the same position as flat pictures seen from above. */
    fold(t) {
      this.flat = t;
      const down = 1 - ease(clamp((t - .15) / .5, 0, 1)), show = ease(clamp((t - .5) / .35, 0, 1)), turn = this.facing === 'w' ? 0 : PI;
      for (const man of this.men) {
        const on = typeof man.spot === 'number';
        man.body.scale.set(1, max(.001, down), 1); man.body.visible = down > .002;
        man.shade.visible = down > .3;
        man.card.visible = on && show > 0; man.card.material.opacity = show; man.card.rotation.y = turn;
      }
      this.dirty = this.moved = true;
    }
    folding(to, ms = 1000) { const from = this.flat; return this.tween(ms, t => this.fold(mix(from, to, t)), t => t); }

    // ---- From the screen to the board ----
    ray(px, py) {
      const b = this.canvas.getBoundingClientRect(), c = this.caster || (this.caster = new T.Raycaster());
      c.setFromCamera({ x: (px - b.left) / b.width * 2 - 1, y: 1 - (py - b.top) / b.height * 2 }, this.camera);
      return c.ray;
    }
    /* The squares a click may mean, best guess first. A piece that is really under the pointer settles it, since it hides whatever stands behind.
       Otherwise it is the square on the board, or failing that a piece the pointer only just missed. */
    pick(px, py) {
      const { origin: o, direction: d } = this.ray(px, py), men = this.men.filter(m => typeof m.spot === 'number' && !m.held);
      const hit = this.caster.intersectObjects(men.map(m => m.body), false)[0];
      if (hit) return [men.find(m => m.body === hit.object).spot];
      const t = -o.y / d.y, x = o.x + d.x * t, z = o.z + d.z * t, found = t > 0 && abs(x) < 4 && abs(z) < 4 ? [floor(x + 4) + 8 * floor(4 - z)] : [];
      let best = Infinity, near = -1;
      for (const man of men) {
        const { x: cx, z: cz } = man.root.position, r = BC.pieces.WIDTH[man.kind] * 1.15, h = BC.pieces.HEIGHT[man.kind] * 1.05;
        const ex = o.x - cx, ez = o.z - cz, a = d.x * d.x + d.z * d.z, b = ex * d.x + ez * d.z, q = b * b - a * (ex * ex + ez * ez - r * r);
        if (q < 0) continue;
        const from = (-b - Math.sqrt(q)) / a, y0 = o.y + d.y * from, y1 = o.y + d.y * (-b + Math.sqrt(q)) / a;
        if (y1 < h && y0 > 0 && from < best) { best = from; near = man.spot; }
      }
      return near >= 0 && near !== found[0] ? [...found, near] : found;
    }
    /* Carrying a piece: it hangs under the pointer, a little above the board. Returns the square below it. */
    hold(spot, px, py) {
      const man = this.men.find(m => m.spot === spot);
      if (!man) return -1;
      const { origin: o, direction: d } = this.ray(px, py), t = (.42 - o.y) / d.y, x = clamp(o.x + d.x * t, -6, 6), z = clamp(o.z + d.z * t, -6, 6);
      man.held = true; man.root.position.set(x, .3, z); this.dirty = this.moved = true;
      return abs(x) < 4 && abs(z) < 4 ? floor(x + 4) + 8 * floor(4 - z) : -1;
    }
    release(spot, back) {
      const man = this.men.find(m => m.spot === spot);
      if (!man || !man.held) return;
      man.held = false; man.dropped = !back;
      if (back) { const { x, y, z } = man.root.position, [x1, y1, z1] = this.spotAt(spot); this.tween(220, t => man.root.position.set(mix(x, x1, t), mix(y, y1, t), mix(z, z1, t))); }
    }
    screenOf(spot) { const b = this.canvas.getBoundingClientRect(), v = new T.Vector3(X(spot), 0, Z(spot)).project(this.camera); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }

    step(now) {
      const gap = now - this.last; this.last = now;
      for (const t of [...this.tweens]) {
        if (t.from === null) t.from = now - min(gap, 17);
        const k = min(1, (now - t.from) / t.ms);
        t.draw(k === 1 ? 1 : t.curve(k)); this.dirty = this.moved = true;
        if (k === 1) { this.tweens.delete(t); t.done(); }
      }
      if (this.mode === 'menu' && !this.reduced && !this.flight) {
        this.clock += min(gap, 50) / 1000;
        this.world.drift(this.clock);
        this.aim({ ...this.goal('menu'), yaw: -.42 + sin(this.clock * .16) * .09 });
      }
      if (!this.dirty) return;
      this.clear();
      this.renderer.shadowMap.needsUpdate = this.moved;
      this.dirty = this.moved = false;
      this.renderer.render(this.scene, this.camera);
      this.pace(gap);
    }
    // If the machine cannot keep up, draw fewer pixels.
    pace(gap) {
      gap = min(gap, 250);
      this.load = mix(this.load, gap, .06);
      if (this.load > 27 && this.sharp > .8 && (this.slow += gap) > 1300) { this.sharp = max(.8, this.sharp * .8); this.slow = 0; this.load = 16; this.resize(this.size.width, this.size.height); } else if (this.load <= 27) this.slow = 0;
    }
  }

  BC.Scene = Scene;
}
