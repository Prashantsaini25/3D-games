/* The hero and the animals: simple solid shapes in patterned coats, moved by hand. All of them are built facing right. */
self.JA = self.JA || {};
{
  const T = THREE, { paint, tube, leaf, sweep } = JA.art, { PI, sin, cos, min, max, abs } = Math;
  const add = (to, geometry, material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; to.add(m); return m; };
  const ball = new T.SphereGeometry(1, 20, 14), cone = new T.ConeGeometry(1, 1, 8), rod = (a, b, h) => new T.CylinderGeometry(a, b, h, 9).translate(0, -h / 2, 0);
  const joint = (to, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); to.add(g); return g; };
  const WHITE = paint('#fff8e8'), BLACK = paint('#1a1426');
  // The large almond eye that every creature has in these paintings.
  const eye = (to, x, y, z, s) => { for (const e of [1, -1]) { add(to, ball, WHITE, x, y, z * e, s * 1.25, s, s * .45); add(to, ball, BLACK, x + s * .3, y, (z + s * .3) * e, s * .5, s * .55, s * .3); } };

  const hero = () => {
    const root = new T.Group(), body = joint(root, 0, .62, 0), skin = paint('#9a5530'), kurta = paint('#f28c1c', ['#fff3cf', '#c2362f'], 'dash', 7), trousers = paint('#fff3dc', ['#2a5f9a'], 'dot', 6), scarf = paint('#c21f45', ['#ffd76a'], 'dash', 5, 2, 1);
    add(body, new T.CylinderGeometry(.15, .25, .5, 12), kurta, 0, .2, 0); add(body, ball, kurta, 0, .42, 0, .16, .12, .2);
    const head = joint(body, .02, .68, 0); add(head, ball, skin, 0, .08, 0, .25, .26, .24); add(head, ball, BLACK, -.05, .15, 0, .265, .25, .265); add(head, ball, BLACK, -.24, .3, 0, .13); add(head, ball, skin, .245, .04, 0, .05, .045, .05);
    add(head, new T.TorusGeometry(.245, .045, 6, 20).rotateX(PI / 2), scarf, -.02, .2, 0, 1.06, 1, 1.05); eye(head, .17, .08, .15, .06);
    const wrap = joint(body, -.08, .48, 0); add(wrap, new T.TorusGeometry(.17, .07, 7, 16).rotateX(PI / 2), scarf, .08, 0, 0);
    const tails = [joint(wrap, -.1, 0, .05)]; for (let i = 0; i < 4; i++) { add(tails[i], new T.BoxGeometry(.2, .15 - i * .015, .035), scarf, -.1, 0, 0); tails.push(joint(tails[i], -.19, 0, 0)); }
    const arms = [1, -1].map(e => { const a = joint(body, 0, .4, .21 * e); add(a, rod(.075, .065, .22), kurta); const b = joint(a, 0, -.21, 0); add(b, rod(.055, .05, .2), skin); add(b, ball, skin, 0, -.23, 0, .07); return [a, b]; });
    const legs = [1, -1].map(e => { const a = joint(body, 0, -.02, .1 * e); add(a, rod(.12, .1, .3), trousers); const b = joint(a, 0, -.29, 0); add(b, rod(.085, .06, .26), trousers); add(b, ball, skin, .05, -.29, 0, .13, .055, .075); return [a, b]; });
    const staff = joint(arms[0][1], 0, -.23, 0); const cane = add(staff, new T.CylinderGeometry(.035, .035, 1.7, 7), paint('#e9c46a', ['#7a4a1c'], 'dash', 5, 1, 3)); cane.position.y = .35;
    const arc = add(root, new T.CircleGeometry(1.85, 24, -.75, 1.9), new T.MeshBasicMaterial({ map: sweep(), transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, fog: false })); arc.position.set(.1, .75, .3); arc.castShadow = false;
    let turn = 0, stride = 0, lean = 0, quick = 1, hand = 0;
    // In the lists of arm angles below, the first is the arm with the staff, whichever of the two that is.
    const set = (g, z, y = 0, x = 0) => { g.rotation.z += (z - g.rotation.z) * quick; g.rotation.y = y; g.rotation.x = x; };
    return { root, pose(p, t, dt) {
      const speed = abs(p.vx), run = min(1, speed / 6), ease = rate => 1 - Math.exp(-rate * dt); quick = ease(30); turn += ((p.climb ? PI / 2 : p.dir > 0 ? -.3 : PI + .3) - turn) * ease(20); root.rotation.y = turn;
      stride += speed * 2.16 * dt; const s = sin(stride * PI), c = cos(stride * PI), far = cos(turn) > 0 ? 1 : 0, w = far ? -1 : 1; if (far !== hand) { hand = far; arms[far][1].add(staff); }
      let A = [.75 + sin(t * 2) * .05, -.15], B = [.75, .3], L = [0, 0], K = [0, 0], bob = sin(t * 2.4) * .012, tilt = 0;
      if (p.climb) { const k = sin(p.y * 4); A = [2.6 + k * .35, 2.6 - k * .35]; B = [.5, .5]; L = [.7 - k * .5, .7 + k * .5]; K = [-1.1, -1.1]; }
      else if (!p.ground) { const up = p.vy > 0; A = up ? [2.3, -.9] : [1.5, -1.6]; B = [.4, .5]; L = up ? [1.15, -.45] : [.6, -.3]; K = up ? [-1.3, -.5] : [-.6, -.9]; tilt = up ? -.12 : .06; }
      else if (run > .08) { A = [-s * w * 1.05 * run, s * w * 1.05 * run]; B = [1.1 * run + .2, 1.1 * run + .2]; L = [s * 1.05 * run, -s * 1.05 * run]; K = [min(0, -c * 1.3) * run - .1, min(0, c * 1.3) * run - .1]; bob = abs(c) * .07 * run; tilt = -.16 * run; }
      if (p.stun) { A = [2.4, 2.1]; tilt = .4; }
      const h = p.hit / .3; if (h < 1) { A[0] = h < .22 ? 2.9 : 2.9 - min(1, (h - .22) / .4) * 3.2; B[0] = .1; tilt -= .12; }
      arc.material.opacity = h > .16 && h < 1.15 ? min(1, 1.5 * (1.15 - h)) : 0; arc.rotation.z = .75 - h * 1.5;
      lean += (tilt - lean) * ease(21); body.rotation.z = lean; body.position.y = .62 + bob;
      arms.forEach(([a, b], i) => { const j = i === far ? 0 : 1; if (h < 1 && !j) a.rotation.z = A[j]; else set(a, A[j]); set(b, B[j]); }); legs.forEach(([a, b], i) => { set(a, L[i]); set(b, K[i]); });
      staff.rotation.z = h < 1 ? -1.45 : p.ground && run < .08 ? -arms[far][0].rotation.z - arms[far][1].rotation.z : .9;
      tails.forEach((q, i) => { q.rotation.z = (i ? 0 : p.climb ? .9 : max(-1.1, min(1.2, -p.vy * .07 + .9 - run))) + sin(t * 9 - i * 1.1) * (.1 + run * .16); });
      head.rotation.z = -lean * .6; root.visible = !(p.safe > .1 && p.safe < 1.5 && sin(t * 38) > .2);
    } };
  };

  const legsOn = (to, material, spots, r, h) => spots.map(([x, z]) => { const j = joint(to, x, h, z); add(j, rod(r, r * .75, h), material); return j; });
  const BUILD = {
    beetle() {
      const g = new T.Group(), shell = paint('#1f6fb0', ['#ffe07a', '#ff8f5a'], 'scale', 7), body = joint(g, 0, .2, 0); add(body, new T.SphereGeometry(1, 22, 12, 0, 7, 0, PI / 2), shell, -.05, .02, 0, .56, .58, .46); add(body, ball, paint('#c2362f', ['#ffe0a0'], 'dot', 6), .45, .16, 0, .23, .22, .25); eye(body, .55, .24, .15, .075); add(body, tube([[.6, .3, 0, .06], [.78, .42, 0, .045], [.86, .62, 0, .02]], 6), paint('#ffc53d'));
      const legs = []; for (const x of [-.3, 0, .3]) for (const z of [.36, -.36]) { const j = joint(body, x, .06, z); add(j, rod(.05, .035, .26), BLACK); legs.push(j); }
      return { g, pose(f, t) { legs.forEach((l, i) => { l.rotation.z = sin(t * 14 + i * 2.1) * .5; }); body.position.y = .2 + abs(sin(t * 9)) * .03; } };
    },
    porcupine() {
      const g = new T.Group(), coat = paint('#5b2a6e', ['#f6c5da', '#ffb347'], 'dash', 8), body = joint(g, 0, .42, 0), quill = paint('#fff2cf'), tip = paint('#e8443a'); add(body, ball, coat, 0, 0, 0, .52, .36, .36); add(body, ball, coat, .48, -.04, 0, .25, .2, .2); add(body, ball, BLACK, .73, -.05, 0, .055); eye(body, .56, .06, .13, .06);
      for (let i = 0; i < 26; i++) { const a = -.15 + (i % 7) / 6 * 1.9, e = (Math.floor(i / 7) - 1.5) * .42, j = joint(body, 0, 0, 0); j.rotation.set(e, 0, a - .35); add(j, cone, i % 2 ? quill : tip, 0, .62, 0, .045, .62, .045); }
      const legs = legsOn(g, coat, [[-.25, .2], [.25, .2], [-.25, -.2], [.25, -.2]], .08, .2); return { g, pose(f, t) { legs.forEach((l, i) => { l.rotation.z = sin(t * 9 + (i % 3 ? PI : 0)) * .5; }); body.rotation.z = sin(t * 9) * .03; } };
    },
    monkey() {
      const g = new T.Group(), fur = paint('#c9702a', ['#fff0c0', '#7a2a1c'], 'dash', 8), face = paint('#f6cfa0'), body = joint(g, 0, .38, 0); add(body, ball, fur, 0, .1, 0, .3, .38, .28); add(body, ball, face, .13, .06, 0, .22, .28, .2); const head = joint(body, .06, .62, 0); add(head, ball, fur, 0, 0, 0, .27, .25, .25); add(head, ball, face, .14, -.04, 0, .18, .17, .19); eye(head, .23, .05, .1, .06); for (const e of [1, -1]) add(head, ball, face, -.02, .05, .27 * e, .1, .1, .04);
      const tail = joint(body, -.22, -.1, 0); add(tail, tube(Array.from({ length: 14 }, (_, i) => { const u = i / 13; return [-.5 * u - .25 * sin(u * 7) * u, 1.1 * u ** 1.4 + .2 * cos(u * 7) * u, 0, .06 * (1 - u * .5)]; }), 6), fur);
      const arms = [1, -1].map(e => { const a = joint(body, .02, .32, .26 * e); add(a, rod(.075, .06, .5), fur); add(a, ball, face, 0, -.52, 0, .08); return a; }); legsOn(g, fur, [[.12, .2], [.12, -.2]], .09, .26); const mango = add(arms[0], ball, paint('#ffb21a'), .05, -.62, 0, .16, .13, .13);
      return { g, pose(f, t) { const k = f.t, wind = k > 1.7 ? min(1, (k - 1.7) / .5) : 0, thrown = k < .3 ? 1 - k / .3 : 0; arms[0].rotation.z = wind * -2.6 + thrown * 2; mango.visible = k > 1.2; arms[1].rotation.z = sin(t * 3) * .3; tail.rotation.z = sin(t * 2.2) * .2; body.position.y = .38 + abs(sin(t * 4)) * .05; } };
    },
    boar() {
      const g = new T.Group(), hide = paint('#2f3f74', ['#f7d9a0', '#e8683f'], 'dash', 8), body = joint(g, 0, .6, 0), nose = paint('#e08a7a', ['#8a3c3c'], 'dot', 3), tusk = paint('#fff6dc'), comb = paint('#e8683f'); add(body, ball, hide, -.1, .08, 0, .72, .42, .38);
      const head = joint(body, .5, .05, 0); add(head, ball, hide, .08, 0, 0, .36, .33, .31); add(head, new T.CylinderGeometry(.15, .21, .3, 14).rotateZ(-PI / 2), nose, .4, -.08, 0); eye(head, .22, .13, .2, .08);
      for (const e of [1, -1]) { add(head, tube([[.3, -.2, .2 * e, .065], [.46, -.17, .27 * e, .06], [.56, -.02, .3 * e, .045], [.56, .16, .3 * e, .012]], 7), tusk); const ear = add(head, cone, hide, -.08, .32, .17 * e, .1, .26, .05); ear.rotation.z = .4; }
      for (let i = 0; i < 9; i++) { const q = add(body, cone, comb, -.62 + i * .13, .42 + .1 * sin(i / 8 * PI), 0, .05, .26, .09); q.rotation.z = .5; }
      const legs = legsOn(g, hide, [[-.5, .2], [.3, .2], [-.5, -.2], [.3, -.2]], .11, .42), tail = joint(body, -.8, .15, 0); add(tail, tube([[0, 0, 0, .03], [-.14, .08, 0, .03], [-.16, .22, 0, .025], [-.06, .22, 0, .02]], 6), comb);
      return { g, pose(f, t) { const fast = f.state === 'charge' ? 26 : f.state === 'calm' ? 9 : 0; legs.forEach((l, i) => { l.rotation.z = fast ? sin(t * fast + (i % 3 ? PI : 0)) * .75 : 0; }); if (f.state === 'snort') legs[1].rotation.z = sin(t * 20) * .6; body.position.y = .6 + (fast ? abs(sin(t * fast)) * .06 : 0); head.rotation.z = f.state === 'calm' ? sin(t * 1.6) * .08 : -.3; } };
    },
    /* The keeper of the temple, dressed for a festival: cloth on his back, gold on his brow. */
    tusker() {
      const g = new T.Group(), hide = paint('#7d1f3a', ['#ffcf6a', '#f2784b'], 'scale', 10), ears = paint('#1f7f86', ['#ffe0a0', '#ff9a62'], 'dash', 7), cloth = paint('#1c5f9c', ['#ffd45e', '#f6f0d8', '#ff8f5a'], 'chevron', 9), gold = paint('#eaa51f', ['#fff3c0', '#c2362f'], 'dot', 7), ivory = paint('#fff6dc'), body = joint(g, 0, 1.38, 0);
      add(body, ball, hide, -.22, 0, 0, 1.12, .8, .66); add(body, new T.SphereGeometry(1, 24, 14, 0, 2 * PI, 0, PI * .56), cloth, -.32, .04, 0, .74, .82, .7); add(body, new T.TorusGeometry(.72, .045, 6, 32).rotateX(PI / 2), gold, -.32, -.1, 0, 1.03, 1, .97);
      for (let i = 0; i < 14; i++) { const q = i / 14 * 2 * PI; add(body, ball, gold, -.32 + cos(q) * .74, -.2, sin(q) * .7, .055, .09, .055); }
      const head = joint(body, .92, .3, 0); add(head, ball, hide, .02, 0, 0, .5, .54, .46); add(head, ball, hide, .1, .3, 0, .33, .3, .32); eye(head, .3, .06, .36, .1);
      const brow = add(head, ball, gold, .33, .24, 0, .2, .36, .27); brow.rotation.z = .28; for (let i = 0; i < 5; i++) { const q = add(head, leaf(), paint(i % 2 ? '#ffb21a' : '#3f9f4d'), .08, .5, (i - 2) * .12, .42); q.rotation.set((i - 2) * -.3, PI / 2, 0); }
      const flaps = [1, -1].map(e => { const j = joint(head, -.14, .12, .4 * e); add(j, ball, ears, -.24, -.12, .06 * e, .42, .56, .06); return j; });
      for (const e of [1, -1]) add(head, tube([[.3, -.26, .24 * e, .085], [.56, -.4, .31 * e, .08], [.82, -.34, .34 * e, .06], [.98, -.1, .33 * e, .015]], 8), ivory);
      const nose = [joint(head, .42, -.12, 0)]; for (let i = 0; i < 7; i++) { const w = .17 - i * .014; add(nose[i], new T.CylinderGeometry(w - .012, w, .27, 10).translate(0, -.11, 0), hide); if (i < 6) nose.push(joint(nose[i], 0, -.22, 0)); }
      const legs = [[-.85, .33], [.4, .33], [-.85, -.33], [.4, -.33]].map(([x, z]) => { const j = joint(g, x, .95, z); add(j, rod(.27, .23, .93), hide); add(j, new T.TorusGeometry(.235, .04, 6, 16).rotateX(PI / 2), gold, 0, -.72, 0); return j; });
      const tail = joint(body, -1.28, .2, 0); add(tail, rod(.04, .03, .8), hide); add(tail, ball, BLACK, 0, -.84, 0, .07, .13, .07);
      const stars = joint(head, .05, .95, 0); for (let i = 0; i < 5; i++) { const q = i / 5 * 2 * PI; add(stars, new T.OctahedronGeometry(.11), paint('#fff0a0'), cos(q) * .62, 0, sin(q) * .62); }
      let kneel = 0, low = 0, curl = 0;
      return { g, pose(f, t, dt) {
        const s = f.state, ease = 1 - Math.exp(-7 * dt), fast = s === 'charge' ? 17 : 0, awake = s === 'wake' || s === 'rage';
        kneel += ((s === 'sleep' || s === 'tame' ? 1 : 0) - kneel) * ease; low += ((s === 'charge' || s === 'paw' ? -.34 : s === 'sleep' ? -.42 : s === 'dizzy' ? sin(t * 5) * .22 : s === 'tame' ? -.3 + sin(t * 1.5) * .06 : awake ? .3 : 0) - low) * ease; curl += ((awake ? .52 : s === 'charge' ? .4 : s === 'tame' ? .3 : s === 'sleep' ? -.02 : .1) - curl) * ease;
        legs.forEach((l, i) => { l.rotation.z = fast ? sin(t * fast + (i % 3 ? PI : 0)) * .6 : s === 'paw' && i === 1 ? .35 + sin(t * 17) * .45 : i % 2 ? kneel * 1.1 : kneel * -.5; l.position.y = .95 - kneel * (i % 2 ? .32 : .22); });
        body.position.y = 1.38 - kneel * .36 + (fast ? abs(sin(t * fast)) * .08 : sin(t * 1.7) * .02); body.rotation.z = -kneel * .09 + (s === 'dizzy' ? sin(t * 4) * .05 : 0); head.rotation.z = low;
        nose.forEach((q, i) => { q.rotation.z = (i ? curl : .15 + curl * .6) + sin(t * (s === 'dizzy' ? 6 : 2.2) - i * .6) * .06; }); flaps.forEach((q, i) => { q.rotation.y = (i ? -1 : 1) * (-.35 + sin(t * (awake || fast ? 11 : 2.4)) * (awake || fast ? .4 : .16)); });
        tail.rotation.z = -.25 + sin(t * 2.6) * .2; stars.visible = s === 'dizzy'; stars.rotation.y = t * 5;
      } };
    },
    bat() {
      const g = new T.Group(), fur = paint('#7a2f8f', ['#ffd36a'], 'dot', 7), body = joint(g, 0, .3, 0); add(body, ball, fur, 0, 0, 0, .24, .26, .22); eye(body, .17, .07, .1, .065); for (const e of [1, -1]) add(body, cone, fur, .02, .3, .12 * e, .08, .24, .05);
      const skin = paint('#e0486a', ['#ffe0a0'], 'chevron', 4), wings = [1, -1].map(e => { const j = joint(body, 0, .05, .14 * e), s = new T.Shape(); s.moveTo(0, .12); s.quadraticCurveTo(.4, .42, .95, .3); s.quadraticCurveTo(.8, .06, .72, -.14); s.quadraticCurveTo(.56, .02, .44, -.2); s.quadraticCurveTo(.28, 0, 0, -.16); const m = new T.Mesh(new T.ShapeGeometry(s, 8), skin.clone()); m.material.side = T.DoubleSide; m.castShadow = true; m.rotation.y = -e * PI / 2; j.add(m); return j; });
      return { g, pose(f, t) { const hang = f.state === 'calm' && !f.dead; body.rotation.z = hang ? PI : 0; wings.forEach((w, i) => { const e = i ? -1 : 1; w.rotation.x = hang ? e * -1.3 : e * sin(t * 19) * .85; }); } };
    },
  };
  const shot = k => { const g = new T.Group(); if (k === 'mango') { add(g, ball, paint('#ffb21a', ['#e8502a'], 'dot', 6), 0, 0, 0, .24, .2, .2); const l = add(g, leaf(), paint('#3f9f4d'), 0, .15, 0, .25); l.rotation.z = -.8; } else add(g, new T.DodecahedronGeometry(.4), paint('#a3522c', ['#ffd58a'], 'dash', 6)); return g; };

  /* Keeps a model for every living thing in the game, and poses it. */
  class Cast {
    constructor(scene) { this.scene = scene; this.hero = hero(); scene.add(this.hero.root); this.models = new Map(); }
    show(sim, t, dt, k) {
      const mix = (a, b) => a + (b - a) * k, p = sim.p, seen = new Set();
      this.hero.root.position.set(mix(p.px, p.x), mix(p.py, p.y), 0); this.hero.pose(p, t, dt);
      for (const f of [...sim.foes, ...sim.shots]) {
        seen.add(f); let m = this.models.get(f);
        if (!m) { m = f.k in BUILD ? BUILD[f.k]() : { g: shot(f.k), pose() {} }; m.turn = f.dir < 0 ? PI + .35 : -.35; this.scene.add(m.g); this.models.set(f, m); }
        m.g.position.set(mix(f.px, f.x), mix(f.py, f.y), 0);
        if (f.k in BUILD) { m.pose(f, t + f.x0 * .7, dt); m.turn += ((f.dir > 0 ? -.35 : PI + .35) - m.turn) * (1 - Math.exp(-10 * dt)); m.g.rotation.y = m.turn; const hot = f.sore ? 1 + sin(f.sore * 40) * .12 : 1; m.g.scale.set(hot, 1 / hot, 1); if (f.dead) { m.g.rotation.x = min(f.dead * 5, PI); m.g.position.z = f.dead * 3; } else if (f.state === 'snort' || f.state === 'paw') m.g.position.x += sin(t * 60) * .03; }
        else m.g.rotation.z = t * 7;
      }
      for (const [f, m] of this.models) if (!seen.has(f)) { this.scene.remove(m.g); this.models.delete(f); }
    }
  }
  JA.Cast = Cast;
}
