/* How everything is lit and drawn: one sky, one sun, one haze for all materials, and the bending of the road.
   The world is built straight along minus z. Only when a corner is put on the screen is it moved to where the road has bent or climbed. */
(() => {
  const TR = globalThis.TR, T = THREE;
  const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), V4 = (x = 0, y = 0, z = 0, w = 0) => new T.Vector4(x, y, z, w), RGB = () => new T.Color(1, 1, 1);

  // Values that all materials share. The scene changes them; nothing is copied.
  const U = {
    uWave: { value: [V3(), V3(), V3(), V3()] }, uS: { value: 0 }, uTime: { value: 0 },
    uSun: { value: V3(0, 1, 0) }, uSunColor: { value: RGB() }, uTop: { value: RGB() }, uLow: { value: RGB() }, uGlow: { value: RGB() }, uAmbTop: { value: RGB() }, uAmbLow: { value: RGB() },
    uAir: { value: V4(.002, .01, 0, 0) },                          // haze: how thick, how fast it thins out with height; night; wetness
    uLamps: { value: V4(0, 36, 0, 0) },                            // street lamps: how bright, how far apart, and between which places they stand
    uMe: { value: V4() },                                          // the player: x, z, head lights, speed
    uExpose: { value: 1 }, uTrees: { value: 0 }, tNoise: { value: null },
  };

  const COMMON = `
    uniform vec3 uWave[4]; uniform float uS, uTime;
    uniform vec3 uSun, uSunColor, uTop, uLow, uGlow, uAmbTop, uAmbLow; uniform vec4 uAir, uLamps, uMe; uniform float uExpose, uTrees; uniform sampler2D tNoise;
    float wave(vec3 w, float d) { return w.x * (sin(w.z + w.y * d) - sin(w.z) - w.y * d * cos(w.z)); }
    vec3 bend(vec3 p) { float d = -p.z; p.x += wave(uWave[0], d) + wave(uWave[1], d); p.y += wave(uWave[2], d) + wave(uWave[3], d); return p; }
    vec3 skyColor(vec3 d) {
      float h = max(d.y, 0.), g = max(dot(d, uSun), 0.);
      return mix(uLow, uTop, 1. - exp(-h * 4.2)) + uGlow * (.42 * pow(g, 5.) + .8 * pow(g, 36.)) * exp(-h * 1.6);
    }
    float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  `;
  const LIT = `
    varying vec3 vPlace, vEye;
    vec3 grade(vec3 c) { c *= uExpose; vec3 over = max(c - .58, 0.); c = min(c, .58) + .42 * (1. - exp(-over / .42)); return pow(c, vec3(.4545)); }
    vec3 haze(vec3 c) { float far = length(vEye); vec3 d = vEye / far; float f = 1. - exp(-pow(far * uAir.x, 1.35)); f *= exp(-max(vPlace.y, 0.) * uAir.y); return mix(c, skyColor(normalize(vec3(d.x, max(d.y, 0.) * .4 + .012, d.z))), f); }
    // Street lamps stand in a row; each place gets the light of the two nearest
    vec3 lamps(vec3 n, float gloss) {
      if (uLamps.x < .01) return vec3(0.); float s = uS - vPlace.z, k = floor(s / uLamps.y), sum = 0.; float side = vPlace.x < 7.9 ? 5.2 : 10.6;
      for (int i = 0; i < 2; i++) { float at = (k + float(i)) * uLamps.y; if (at < uLamps.z || at > uLamps.w) continue; vec3 l = vec3(side, 8.6, -(at - uS)) - vPlace; float d2 = dot(l, l); l *= inversesqrt(d2); float down = max(l.y, 0.);
        sum += max(dot(n, l), 0.) * down * down * down * 430. / (d2 + 8.); if (gloss > 0.) { vec3 h = normalize(l - normalize(vEye)); sum += gloss * pow(max(dot(n, h), 0.), 90.) * 5. * down; } }
      return vec3(1., .56, .2) * sum * uLamps.x;
    }
    // The player's head lights: brightest low and straight ahead
    vec3 beams(vec3 n) {
      if (uMe.z < .01) return vec3(0.); float d = -(vPlace.z - uMe.y) - 1.9; if (d < 0.) return vec3(0.); float w = 1.3 + d * .13, a = (vPlace.x - uMe.x) / w;
      return vec3(1., .93, .78) * uMe.z * 5. * exp(-a * a) * smoothstep(0., 5., d) / (1. + d * d * .0011) * exp(-max(vPlace.y - .75, 0.) * 1.1) * (.3 + .7 * max(n.z, 0.));
    }
  `;
  const SHADE = `
    #include <packing>
    #include <shadowmap_pars_fragment>
    float shade() {
      #ifdef USE_SHADOWMAP
        vec4 c = vDirectionalShadowCoord[0]; c.z += directionalLightShadows[0].shadowBias; vec2 edge = min(c.xy, 1. - c.xy); if (min(edge.x, edge.y) < 0. || c.z > 1.) return 1.;
        vec2 size = directionalLightShadows[0].shadowMapSize, t = 1. / size, q = c.xy * size, f = fract(q), b = (floor(q) + .5) * t; float r = 0.;        // nine looks around the point, the outer ones weighted so that the edge is soft
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 w = vec2(i == 0 ? 1. : i < 0 ? 1. - f.x : f.x, j == 0 ? 1. : j < 0 ? 1. - f.y : f.y); r += w.x * w.y * texture2DCompare(directionalShadowMap[0], b + vec2(float(i), float(j)) * t, c.z); }
        return mix(1., r * .25, smoothstep(0., .06, min(edge.x, edge.y)));
      #else
        return 1.;
      #endif
    }
  `;
  const RECEIVE = `
    #ifdef USE_SHADOWMAP
      vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * vec4(vPlace + wn * directionalLightShadows[0].shadowNormalBias, 1.);
    #endif
`;

  const make = ({ vertex, fragment, uniforms = {}, defines = {}, lights = true, ...rest }) => new T.ShaderMaterial({
    uniforms: { ...(lights ? T.UniformsUtils.clone(T.UniformsLib.lights) : {}), ...U, ...uniforms }, defines, lights, vertexShader: `#include <common>\n${lights ? '#include <shadowmap_pars_vertex>' : ''}\n${COMMON}\nvarying vec3 vPlace, vEye;\n${vertex}`, fragmentShader: `#include <common>\n${COMMON}\n${LIT}\n${lights ? SHADE : ''}\n${fragment}`, ...rest,
  });

  // ---- Vehicles, buildings and everything else that is built from the kit ----
  // For each one of many: iTint paints whatever is white or grey, iArt moves the pictures to another design, iState is brake, left and right indicator, lights.
  // `fill` is a little light from where the player looks, so that the painted backs shine; `signs` lights the pictures at night.
  const solid = ({ pictures, fill = 0, signs = 0, side = T.FrontSide }) => make({
    uniforms: { tArt: { value: pictures }, uFill: { value: fill }, uSigns: { value: signs } }, side,
    vertex: `
      attribute vec4 aColor; attribute float aKind; attribute vec3 iTint; attribute vec4 iArt, iState;
      varying vec3 vN, vTint, vOwn; varying vec4 vColor, vState; varying vec2 vUv; varying float vKind;
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        vec3 wn = normalize(mat3(m) * normal); vPlace = (m * vec4(position, 1.)).xyz; ${RECEIVE}
        vN = wn; vOwn = position; vColor = vec4(aColor.rgb * aColor.rgb, aColor.a); vKind = aKind; vTint = iTint; vState = iState; vUv = uv; if (aKind > 3.5 && aKind < 4.5) vUv += aColor.r > .75 ? iArt.xy : aColor.r < .25 ? iArt.zw : vec2(0.);
        vec3 b = bend(vPlace); vEye = b - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.);
      }`,
    fragment: `
      uniform sampler2D tArt; uniform float uFill, uSigns; varying vec3 vN, vTint, vOwn; varying vec4 vColor, vState; varying vec2 vUv; varying float vKind;
      vec3 mirror(vec3 r, float rough) {
        vec3 c = mix(uAmbLow * .3 + uLow * .05, skyColor(vec3(r.x, abs(r.y), r.z)), smoothstep(-.05 - rough, .09 + rough, r.y));
        float tree = texture2D(tNoise, vec2((uS - vPlace.z - r.z * 14.) * .011 + r.x * .1, r.x * .13 + .3)).r; return c * mix(1., .28 + .9 * smoothstep(.44, .58, tree), uTrees * smoothstep(.62, .1, r.y) * smoothstep(-.1, .1, r.y));
      }
      void main() {
        int kind = int(vKind + .5); vec3 n = normalize(vN), eye = normalize(vEye); if (!gl_FrontFacing) n = -n; float shadow = shade(), ao = vColor.a; vec3 base = vColor.rgb, shine = vec3(0.); float gloss = .0, f0 = .04, rough = .12, spark = 0.;
        bool plain = vColor.r > .05 && abs(vColor.r - vColor.g) + abs(vColor.g - vColor.b) < .002; if (kind == 1) { if (plain) base *= vTint; gloss = 1.; spark = 1.; }
        else if (kind == 2) { base = vec3(.012, .016, .02); gloss = 1.; f0 = .09; rough = .02; spark = .7; }
        else if (kind == 3) { base *= .35; gloss = 1.; f0 = .55; spark = .8; }
        else if (kind == 4) { vec4 t = texture2D(tArt, vUv); base = t.rgb * t.rgb; gloss = .5; spark = .35; shine = base * uAir.z * uSigns; }
        else if (kind == 5) { float on = max(vState.x, vState.w * .34); base = mix(vec3(.24, .008, .008), vec3(.5, .02, .01), on); shine = vec3(2., .03, .012) * on * 1.5; gloss = .8 - .5 * on; }
        else if (kind == 6 || kind == 7) { float on = kind == 6 ? vState.y : vState.z; base = vec3(.42, .15, .02); shine = vec3(1.9, .74, .06) * on * 1.5; gloss = .8; }
        else if (kind == 8) { base = vec3(.55, .56, .54); shine = vec3(1.6, 1.45, 1.1) * vState.w * 1.6; gloss = 1.; }
        else if (kind == 11) { vec2 cell = floor(vUv), q = fract(vUv); float w = fwidth(vUv.x) + fwidth(vUv.y), pane = smoothstep(.12, .12 + w, q.x) * smoothstep(.12, .12 + w, 1. - q.x) * smoothstep(.16, .16 + w, q.y) * smoothstep(.12, .12 + w, 1. - q.y); pane = mix(pane, .5, smoothstep(.35, 1.1, w)); float on = step(.52, hash(cell + floor(vTint.xy * 91.))) * uAir.z; base = mix(base * vTint, vec3(.03, .04, .05), pane); gloss = pane; f0 = .12; shine = mix(vec3(1., .66, .3), vec3(.75, .85, 1.), step(.8, hash(cell.yx + 3.))) * on * pane * .75; }
        else if (kind == 12) { shine = base * vTint * mix(.0, 2.2, uAir.z); }
        else { if (plain) base *= vTint; if (kind == 9) base *= .74 + .52 * texture2D(tNoise, vOwn.xy * .9 + vOwn.zz * .6).r; }
        float dust = smoothstep(.95, .15, vOwn.y) * .4 * step(.5, vKind) * step(vKind, 4.5) * (.4 + texture2D(tNoise, vOwn.zy * .4).r); base = mix(base, vec3(.27, .21, .15) * .8, dust * (1. - uAir.w));
        float sun = max(dot(n, uSun), 0.) * shadow; vec3 light = mix(uAmbLow, uAmbTop, n.y * .5 + .5) * ao + uSunColor * sun + (uAmbTop + uSunColor * .2) * uFill * max(n.z, 0.); vec3 c = base * (light + lamps(n, 0.) + beams(n)) + shine;
        if (gloss > 0.) {
          float look = max(-dot(n, eye), 0.), f = f0 + (1. - f0) * pow(1. - look, 5.) * .75; vec3 r = reflect(eye, n), h = normalize(uSun - eye); c = mix(c, mirror(r, rough) * mix(vec3(1.), base * 2.6, kind == 3 ? .6 : 0.), f * gloss * mix(.35, 1., ao)); c += uSunColor * shadow * spark * (pow(max(dot(n, h), 0.), 420.) * 5. + pow(max(dot(n, h), 0.), 40.) * .09);
          if (uLamps.x > .01) c += lamps(n, gloss * .5) * .16;
        }
        gl_FragColor = vec4(grade(haze(c)), 1.);
      }`,
  });

  // ---- Leaves: small pictures of twigs on many little cards ----
  const leaves = ({ map, sway = 1 }) => make({
    uniforms: { map: { value: map }, uSway: { value: sway } }, side: T.DoubleSide, alphaToCoverage: true,
    vertex: `
      attribute vec4 aColor; attribute vec3 iTint; attribute vec4 iArt; uniform float uSway; varying vec3 vN, vTint; varying vec2 vUv; varying float vShade;
      void main() {
        mat4 m = modelMatrix * instanceMatrix; vec3 wn = normalize(mat3(m) * normal); vPlace = (m * vec4(position, 1.)).xyz; float w = uTime * 1.7 + (uS - vPlace.z) * .23 + vPlace.x * .4; vPlace += uSway * aColor.r * vec3(sin(w), .3 * sin(w * 1.7), cos(w * .8)) * .06; ${RECEIVE}
        vN = wn; vTint = iTint; vUv = uv * iArt.zw + iArt.xy; vShade = aColor.a; vec3 b = bend(vPlace); vEye = b - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.);
      }`,
    fragment: `
      uniform sampler2D map; varying vec3 vN, vTint; varying vec2 vUv; varying float vShade;
      void main() {
        vec4 t = texture2D(map, vUv); float a = (t.a - .42) / max(fwidth(t.a), .02) + .5; if (a < .02) discard; vec3 base = t.rgb * t.rgb * vTint, n = normalize(vN), eye = normalize(vEye);
        float shadow = shade(), d = dot(n, uSun), sun = max(d * .7 + .3, 0.) * mix(.35, 1., shadow), through = pow(max(dot(eye, uSun), 0.), 3.) * .7 * shadow;
        vec3 c = base * (mix(uAmbLow, uAmbTop, n.y * .5 + .5) * vShade + uSunColor * (sun * mix(.5, 1., vShade) + through) + lamps(vec3(0., 1., 0.), 0.) * .7 + beams(vec3(0., 0., 1.)));
        gl_FragColor = vec4(grade(haze(c)), min(a, 1.));
      }`,
  });

  // ---- The road, drawn by rule: tar, wheel tracks, patches, lines, kerbs, rain ----
  const road = () => make({
    uniforms: { uSoil: { value: RGB() }, uGrass: { value: RGB() } },
    vertex: `varying vec3 vN; void main() { vec3 wn = normal; vPlace = position; ${RECEIVE} vN = normal; vec3 b = bend(position); vEye = b - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.); }`,
    fragment: `
      uniform vec3 uSoil, uGrass; varying vec3 vN;
      float band(float v, float at, float half_, float w) { return clamp((half_ - abs(v - at)) / w + .5, 0., 1.) * min(1., 2. * half_ / w); }
      float each(float v, float period, float on, float w) { float p = mod(v, period); return mix(clamp((on * .5 - abs(p - on * .5)) / w + .5, 0., 1.), on / period, smoothstep(period * .35, period * .9, w)); }
      void main() {
        float s = uS - vPlace.z, x = vPlace.x, wx = max(fwidth(x), .004), ws = max(fwidth(s), .01) + uMe.w * .007, near = 1. - smoothstep(18., 70., length(vEye)); vec3 n = normalize(vN), eye = normalize(vEye); vec2 q = vec2(x, s);
        vec4 a = texture2D(tNoise, q * vec2(.11, .028)), b = texture2D(tNoise, q * .43), c4 = texture2D(tNoise, q * vec2(.021, .0061));
        bool other = x > 7.9; float mid = other ? 16.1 : 0., lx = x - mid, lane = abs(mod(lx + 1.75, 3.5) - 1.75);
        // tar: old and grey, darker where the wheels run, mended here and there
        float tone = .118 + .05 * (c4.r - .5) + .045 * (a.g - .5) + .05 * (b.b - .5) * near; tone *= 1. - .16 * exp(-pow((lane - .82) / .33, 2.)); tone *= 1. - .1 * exp(-lane * lane * 12.);
        vec2 cell = vec2(floor((lx + 5.25) / 3.5), floor(s / 7.)); float patch_ = step(.93, hash(cell + 7.)); vec2 in_ = vec2(fract((lx + 5.25) / 3.5), fract(s / 7.)); patch_ *= step(.12, in_.x) * step(in_.x, .9) * step(.1, in_.y) * step(in_.y, .62 + .3 * hash(cell)); tone *= 1. - .3 * patch_;
        tone *= 1. - .5 * near * smoothstep(.9, 1., c4.a) * smoothstep(.75, .98, b.a);
        vec3 c = vec3(tone, tone * 1.0, tone * 1.045); float gloss = .06, line = 0.; vec3 paint = vec3(.72, .71, .66);
        float wear = mix(.82, 1., smoothstep(.36, .5, b.g)) * mix(.7, 1., smoothstep(.34, .5, a.r));
        line = max(band(lx, -1.75, .085, wx), band(lx, 1.75, .085, wx)) * each(s, 9., 3., ws); line = max(line, band(lx, other ? 5.3 : -5.3, .085, wx)); float yellow = band(lx, other ? -5.3 : 5.3, .085, wx); c = mix(c, paint, line * wear * .92); c = mix(c, vec3(.75, .45, .06), yellow * wear * .95);
        float eyes = max(max(band(lx, -1.75, .06, max(wx, .05)), band(lx, 1.75, .06, max(wx, .05))), band(lx, 5.05, .06, max(wx, .05))) * band(mod(s + .0, 9.), 6., .06, max(ws, .06)); vec3 shine = vec3(1., .8, .45) * eyes * 26. * beams(vec3(0., 0., 1.));
        // beside the tar: gravel and dust, then grass
        float out_ = other ? x - 23.2 : -7.2 - x, edge = smoothstep(-.12, .12 + wx, out_ + (a.r - .5) * .7); vec3 dirt = uSoil * (.75 + .5 * b.b) * (.8 + .4 * a.g); dirt = mix(dirt, uGrass * (.6 + .7 * b.r), smoothstep(.45, .62, a.b + .1 * out_)); c = mix(c, dirt, edge); float tar = 1. - edge; c = mix(c, uSoil * .8, tar * .3 * smoothstep(-1.4, 0., out_) * smoothstep(.4, .6, a.b));
        // the strip in the middle
        if (x > 5.74 && x < 10.06) { float kerb = max(1. - smoothstep(6.02, 6.05, x), smoothstep(9.75, 9.78, x)); vec3 k = mix(vec3(.025), vec3(.74, .47, .03), each(s, 1.5, .75, ws)) * (.75 + .4 * b.g); c = mix(uGrass * (.5 + .9 * b.r) * .8 + uSoil * .15, k, kerb); tar = 0.; }
        float shadow = shade(), wet = uAir.w * tar, pool = wet * smoothstep(.5, .62, c4.g * .55 + a.r * .45); c *= 1. - .5 * uAir.w; if (wet > .01) { n = normalize(n + vec3(b.r - .5, 0., b.g - .5) * .09 * (1. - pool * .8) * near); float t = uTime * 3.; vec4 r = texture2D(tNoise, q * .9 + vec2(floor(t) * .37, floor(t) * .61)); n = normalize(n + vec3(r.b - .5, 0., r.g - .5) * .12 * near * uAir.w); }
        vec3 light = mix(uAmbLow, uAmbTop, .5 + .5 * n.y) + uSunColor * max(dot(n, uSun), 0.) * shadow + lamps(n, wet * .4) + beams(n); vec3 col = c * light + shine; float look = max(-dot(n, eye), 0.), f = pow(1. - look, 5.);
        vec3 r = reflect(eye, n); r.y = abs(r.y); vec3 sky = skyColor(r); col = mix(col, sky, clamp(f * (.16 * tar + wet * .75) + pool * .1, 0., .85)); vec3 h = normalize(uSun - eye); col += uSunColor * shadow * tar * (pow(max(dot(n, h), 0.), 24.) * .05 + wet * pow(max(dot(n, h), 0.), 160.) * 1.2 * smoothstep(.25, 1.1, uSunColor.r));
        gl_FragColor = vec4(grade(haze(col)), 1.);
      }`,
  });

  // ---- The land on both sides, with fields, scrub, towns or water ----
  const RISE = `
    uniform vec4 uRise, uRiseNext; uniform vec2 uRiseAt, uCoast;   // small hills, big hills, water level: here, and further on; between which places it changes; where the sea begins
    vec4 riseAt(float s) { vec4 r = mix(uRise, uRiseNext, smoothstep(uRiseAt.x, uRiseAt.y, s)); r.z = mix(r.z, -7., smoothstep(uCoast.x, uCoast.y, s)); return r; }
    float beside(float x) { return max(abs(x - 7.7) - 17.2, 0.); }
    float rise(float x, float s) {
      vec4 r = riseAt(s); float d = beside(x), h = -.55 * smoothstep(0., 3., d) + r.x * smoothstep(5., 48., d) * (sin(s * .0113 + x * .021) * .6 + sin(s * .027 - x * .043 + 1.3) * .4 + .3);
      h += r.y * smoothstep(38., 230., d) * (.62 + .38 * sin(s * .0067 + x * .011 + 2.)) * (.75 + .25 * sin(s * .019 - x * .024)); return mix(h, -11., smoothstep(uCoast.x, uCoast.y, s) * smoothstep(-.1, .5, d));
    }`;
  const land = () => make({
    uniforms: { uRise: { value: V4() }, uRiseNext: { value: V4() }, uRiseAt: { value: new T.Vector2(1e6, 1e6 + 1) }, uCoast: { value: new T.Vector2(1e6, 1e6 + 1) }, uCrop: { value: [RGB(), RGB(), RGB(), RGB()] }, uFarm: { value: 1 }, uSoil: { value: RGB() }, uGrass: { value: RGB() } },
    vertex: `${RISE} varying vec3 vN; varying float vWater; void main() { vec3 p = position; p.z += mod(uS, 12.); float s = uS - p.z, h = rise(p.x, s), e = 3.; vec3 wn = normalize(vec3(rise(p.x - e, s) - rise(p.x + e, s), 2. * e, rise(p.x, s + e) - rise(p.x, s - e))); float level = riseAt(s).z; vWater = level - h; p.y = max(h, level); if (vWater > 0.) wn = vec3(0., 1., 0.); vPlace = p; ${RECEIVE} vN = wn; vec3 b = bend(p); vEye = b - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.); }`,
    fragment: `
      uniform vec3 uCrop[4], uSoil, uGrass; uniform float uFarm; varying vec3 vN; varying float vWater;
      void main() {
        float s = uS - vPlace.z, x = vPlace.x, d = max(abs(x - 7.7) - 17.2, 0.), far = length(vEye); vec2 q = vec2(x, s); vec3 n = normalize(vN), eye = normalize(vEye); vec4 a = texture2D(tNoise, q * .031), b = texture2D(tNoise, q * .23), c4 = texture2D(tNoise, q * .0053);
        // fields: each with its own crop, in rows
        vec2 g = vec2((x + 6. * sin(s * .01)) / 46., s / 58. + step(0., x) * .4); g.x += .35 * hash(vec2(floor(g.y), 3.)); vec2 id = floor(g), in_ = fract(g); float h = hash(id + 11.), rim = min(min(in_.x, 1. - in_.x) * 46., min(in_.y, 1. - in_.y) * 58.); vec3 crop = h < .34 ? uCrop[0] : h < .62 ? uCrop[1] : h < .84 ? uCrop[2] : uCrop[3];
        float dir = step(.5, hash(id + 5.)), row = mix(x, s, dir) * 3.6, w = fwidth(row); crop *= mix(.62 + .38 * smoothstep(-.6, .5, sin(row)), .82, smoothstep(.8, 2.6, w)); crop *= .72 + .56 * a.r; crop = mix(crop, uSoil * .75 + uGrass * .25, 1. - smoothstep(.5, 1.6, rim + (b.r - .5)));
        vec3 wild = mix(uSoil, uGrass, smoothstep(.4, .62, a.r * .6 + b.g * .3 + c4.r * .2)) * (.66 + .62 * b.b); vec3 c = mix(wild, crop, uFarm * smoothstep(3., 7., d + (a.g - .5) * 6.) * (1. - smoothstep(14., 40., vPlace.y))); c = mix(c, uGrass * (.5 + .8 * b.r), (1. - smoothstep(0., 4., d)) * .6);
        c = mix(c, uSoil * (.5 + .5 * b.g), smoothstep(.05, .24, 1. - n.y + (a.g - .5) * .16) * .75);        // steep places are bare rock
        float shadow = shade(); vec3 col = c * (mix(uAmbLow, uAmbTop, .5 + .5 * n.y) + uSunColor * max(dot(n, uSun), 0.) * shadow + lamps(n, 0.) + beams(n));
        if (vWater > 0.) { float t = uTime * .35; vec2 m = (texture2D(tNoise, q * .05 + vec2(t * .05, t * .03)).rg + texture2D(tNoise, q * vec2(.17, .23) - vec2(t * .07, -t * .04)).gr - 1.) + .7 * (texture2D(tNoise, q * vec2(.61, .83) + vec2(-t * .11, t * .09)).rg - .5); vec3 wn = normalize(vec3(m.x, 6.5 + far * .02, m.y)); vec3 r = reflect(eye, wn); r.y = abs(r.y) + .02; float f = .04 + .96 * pow(1. - max(-dot(wn, eye), 0.), 5.); vec3 hv = normalize(uSun - eye); vec3 water = mix(uAmbTop * vec3(.035, .075, .085), skyColor(r), f) + uSunColor * pow(max(dot(wn, hv), 0.), 130.) * 1.6; col = mix(col, water, smoothstep(0., .07, vWater)); }
        gl_FragColor = vec4(grade(haze(col)), 1.);
      }`,
  });

  // ---- The sky, with far hills and the outline of cities ----
  const sky = () => make({
    lights: false, depthWrite: false, depthTest: true, side: T.BackSide, uniforms: { uCloud: { value: V4(.4, 0, 0, 0) }, uCloudLit: { value: RGB() }, uCloudDark: { value: RGB() }, uFar: { value: V4() }, uFarColor: { value: RGB() }, uTurn: { value: 0 }, uStars: { value: 0 }, uFlash: { value: 0 } },        // clouds: how many; far hills: height, roughness; city: height, how many windows are lit
    vertex: `varying vec3 vDir; void main() { vDir = position; vPlace = vEye = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
    fragment: `
      uniform vec4 uCloud, uFar; uniform vec3 uCloudLit, uCloudDark, uFarColor; uniform float uTurn, uStars, uFlash; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir), c = skyColor(d); float g = max(dot(d, uSun), 0.), az = atan(d.x, -d.z) + uTurn;
        c += uSunColor * (smoothstep(.99955, .99975, g) * 6. + pow(g, 700.) * .9) * step(-.02, d.y);
        if (uStars > .01 && d.y > .02) { vec2 q = vec2(az * 60., d.y * 70.), i = floor(q); vec2 o = fract(q) - .5 - .35 * (vec2(hash(i), hash(i + 9.)) - .5); c += uStars * smoothstep(.09, .0, length(o)) * step(.86, hash(i + 2.)) * (.3 + .7 * hash(i + 4.)) * smoothstep(.02, .25, d.y); }
        if (d.y > .008) { vec2 q = vec2(sin(az), -cos(az)) * (.42 / (d.y + .1)) + vec2(0., uTime * .0012); vec4 a = texture2D(tNoise, q * .16), b = texture2D(tNoise, q * .47 + a.rg * .1); float m = a.r * .68 + b.r * .32, cover = smoothstep(.62 - uCloud.x * .34, .8 - uCloud.x * .3, m) * smoothstep(.008, .12, d.y); float lit = clamp((a.g - .5) * 1.6 + .55 + pow(g, 4.) * .5, 0., 1.); c = mix(c, mix(uCloudDark, uCloudLit, lit) + uGlow * pow(g, 8.) * .8 + uFlash * vec3(.7, .8, 1.) * smoothstep(.45, .7, a.g), cover * uCloud.y); }
        vec3 low = skyColor(normalize(vec3(d.x, .012, d.z)));
        for (int k = 0; k < 3; k++) { float f = float(k), n1 = texture2D(tNoise, vec2(az * (.16 + f * .07) + f * .37, .13 + f * .21)).r, n2 = texture2D(tNoise, vec2(az * (.9 + f * .3), .71 - f * .17)).g, top = uFar.x * (.66 - f * .17) * (.04 + max(n1 - .38, 0.) * .5) + uFar.x * uFar.y * (n2 - .5) * .026; if (uFar.x > .001) c = mix(c, mix(mix(skyColor(d), low, .55), uFarColor, .24 + f * .2), smoothstep(top + .0015, top - .0015, d.y) * step(.002, uFar.x)); }
        if (uFar.z > .001) for (int k = 0; k < 2; k++) { float f = float(k), wide = 34. + f * 21., i = floor(az * wide + f * 7.), top = uFar.z * (.35 + 1.1 * pow(hash(vec2(i, 5. + f)), 2.)) * (.55 + .8 * texture2D(tNoise, vec2(az * .21 + f * .4, .4)).r) * (1. - f * .3); float in_ = smoothstep(top + .001, top - .001, d.y); vec3 wall = mix(low, uFarColor * .7, .3 + f * .25); vec2 w = vec2(az * wide * 9., d.y * 260.), wi = floor(w), wf = fract(w); float lit = step(1. - uFar.w, hash(wi + f * 31.)) * step(.25, wf.x) * step(.35, wf.y) * uAir.z; c = mix(c, wall + lit * vec3(1., .72, .38) * .7, in_); }
        c += uFlash * vec3(.35, .42, .6) * .35; gl_FragColor = vec4(grade(c) + (hash(gl_FragCoord.xy) - .5) / 200., 1.);
      }`,
  });

  // ---- Lights that glow, dust, smoke and sparks: soft dots that always face the camera ----
  // iAt: place and size; iInk: colour and how much it covers (0 only adds light); iForm: how long it is drawn out, and in which way
  const dots = () => make({
    lights: false, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation,
    vertex: `
      attribute vec4 iAt, iInk, iForm; varying vec2 vUv; varying vec4 vInk; varying float vLit, vUp;
      void main() {
        vPlace = iAt.xyz; vec3 b = bend(iAt.xyz); vEye = b - cameraPosition; vec4 v = viewMatrix * vec4(b, 1.); vec2 q = position.xy; vUv = q; vInk = iInk; vLit = iForm.w; vUp = 1.;
        if (iForm.w > 1.5) { vec3 p = iAt.xyz + vec3(q.x * iAt.w, 0., q.y * iAt.w * iForm.x); vPlace = p; b = bend(p); v = viewMatrix * vec4(b, 1.); }        // lies on the road
        else { vec2 dir = normalize(iForm.yz + vec2(0., 1e-4)); q = vec2(q.x * dir.y + q.y * dir.x * iForm.x, -q.x * dir.x + q.y * dir.y * iForm.x); v.xy += q * iAt.w; v.z += min(.6, iAt.w); vUp = iAt.y + dot(vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]), vec3(q * iAt.w, min(.6, iAt.w))); }        // how high this corner is above the road
        gl_Position = projectionMatrix * v;
      }`,
    fragment: `
      varying vec2 vUv; varying vec4 vInk; varying float vLit, vUp;
      void main() { float r = length(vUv); if (r > 1.) discard; float a = 1. - r; a = vInk.a > 0. || vLit > 1.5 ? a * a * (3. - 2. * a) : a * a * a + .5 * smoothstep(.2, 0., r); float far = length(vEye), f = exp(-pow(far * uAir.x * .8, 1.35)); vec3 c = vInk.rgb;
        if (vInk.a > 0.) { a *= smoothstep(0., .5, vUp); c *= uAmbTop + uSunColor * .4 * (1. - uAir.z); gl_FragColor = vec4(grade(c) * a * vInk.a * f, a * vInk.a * f); } else gl_FragColor = vec4(c * a * f, 0.); }`,
  });
  // The soft dark spot under every vehicle
  const spots = () => make({
    lights: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertex: `varying vec2 vUv; void main() { vUv = position.xz * 2.; vPlace = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; vec3 b = bend(vPlace); vEye = b - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.); }`,
    fragment: `varying vec2 vUv; void main() { vec2 q = smoothstep(vec2(1.), vec2(.58, .78), abs(vUv)); gl_FragColor = vec4(0., 0., 0., q.x * q.y * .62 * exp(-pow(length(vEye) * uAir.x, 1.35))); }`,
  });
  const rain = () => make({
    lights: false, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uRain: { value: 0 }, uWind: { value: V3() } },
    vertex: `
      attribute vec4 aSeed; uniform float uRain; uniform vec3 uWind; varying float vA;
      void main() { vec3 box = vec3(26., 14., 34.), p = aSeed.xyz * box + uWind; p = mod(p, box) - vec3(13., 2., 30.); p += vec3(cameraPosition.x, 0., cameraPosition.z); vec3 v = vec3(.6, -10., uMe.w * .85); p += v * position.y * .026; vec4 q = viewMatrix * vec4(p, 1.); q.x += position.x * (.009 - q.z * .0007) * (1. + aSeed.w); vA = uRain * step(aSeed.w, uRain) * (.26 + .3 * aSeed.w) * smoothstep(0., 3., -q.z); vPlace = p; vEye = p - cameraPosition; gl_Position = projectionMatrix * q; }`,
    fragment: `varying float vA; void main() { gl_FragColor = vec4(grade(uLow * .9 + .15), vA); }`,
  });

  // Soft noise that repeats without a seam, made once on the graphics card
  const NOISE = `
    varying vec2 vUv;
    vec2 dir(vec2 c, float n, float s) { c = mod(c, n); float a = fract(sin(dot(c, vec2(127.1, 311.7)) + s * 17.3) * 43758.5453) * 6.2831853; return vec2(cos(a), sin(a)); }
    float noise(vec2 p, float n, float s) { vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.), e = vec2(1., 0.); return mix(mix(dot(dir(i, n, s), f), dot(dir(i + e.xy, n, s), f - e.xy), u.x), mix(dot(dir(i + e.yx, n, s), f - e.yx), dot(dir(i + e.xx, n, s), f - e.xx), u.x), u.y); }
    float cloud(vec2 p, float n, float s) { float v = 0., a = .5; for (int k = 0; k < 6; k++) { v += a * noise(p * n, n, s + float(k)); n *= 2.; a *= .5; } return v; }
    void main() { gl_FragColor = vec4(.5 + cloud(vUv, 4., 1.), .5 + cloud(vUv, 6., 9.), .5 + noise(vUv * 128., 128., 50.) * .5 + noise(vUv * 64., 64., 51.) * .4, clamp(1. - abs(cloud(vUv, 5., 5.)) * 5.5, 0., 1.)); }`;
  const bakeNoise = renderer => {
    const target = new T.WebGLRenderTarget(512, 512, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: NOISE, depthTest: false })), s = new T.Scene(); quad.frustumCulled = false; s.add(quad);
    renderer.setRenderTarget(target); renderer.render(s, new T.Camera()); renderer.setRenderTarget(null); target.texture.anisotropy = 4; U.tNoise.value = target.texture; quad.geometry.dispose(); quad.material.dispose();
  };

  // The same hills as in the shader, to stand trees and houses on them: r is [small hills, big hills, water level] at the place s
  const rise = (x, s, r, coast) => { const { smooth, mix } = TR.math, d = Math.max(Math.abs(x - 7.7) - 17.2, 0), h = -.55 * smooth(0, 3, d) + r[0] * smooth(5, 48, d) * (Math.sin(s * .0113 + x * .021) * .6 + Math.sin(s * .027 - x * .043 + 1.3) * .4 + .3) + r[1] * smooth(38, 230, d) * (.62 + .38 * Math.sin(s * .0067 + x * .011 + 2)) * (.75 + .25 * Math.sin(s * .019 - x * .024)); return mix(h, -11, smooth(...coast, s) * smooth(-.1, .5, d)); };

  TR.light = { U, solid, leaves, road, land, sky, dots, spots, rain, bakeNoise, rise };
})();
