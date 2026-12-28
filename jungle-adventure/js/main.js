/* The game itself: what is remembered, which place is on show, the camera, keys and fingers, and what follows from what happens. */
(() => {
  const T = THREE, { ui, art, Sim, DT, TILE } = JA, { $ } = ui, { PI, min, max, abs, floor, hypot, sin, cos, tan, exp, random } = Math;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touchy = matchMedia('(pointer: coarse)').matches, phone = touchy && min(screen.width, screen.height) < 820;
  const { LEVELS, HIDDEN } = JA, PLACES = [...LEVELS, ...HIDDEN], themeOf = l => art.THEMES[l.theme], page = $('game');

  // ---- What is remembered between visits ----
  const KEY = 'jungle-adventure', store = { sound: true, last: LEVELS[0].id, taught: {}, found: {}, levels: {} };
  for (const l of PLACES) store.levels[l.id] = { done: false, coins: 0, rubies: l.rubies.map(() => false) };
  const isOpen = l => l.hidden ? store.found[l.id] === true : l === LEVELS[0] || store.levels[LEVELS[LEVELS.indexOf(l) - 1].id].done;
  const recall = kept => {                          // takes over what makes sense, and leaves the rest as it is
    store.sound = kept.sound !== false;
    for (const k in ui.HINTS) if (Object(kept.taught)[k] === true) store.taught[k] = true;
    for (const l of HIDDEN) if (Object(kept.found)[l.id] === true) store.found[l.id] = true;
    for (const l of PLACES) { const s = Object(Object(kept.levels)[l.id]), o = store.levels[l.id]; o.done = s.done === true; o.coins = max(0, min(l.coins.length, floor(+s.coins) || 0)); o.rubies = o.rubies.map((_, i) => Object(s.rubies)[i] === true); }
    if (PLACES.some(l => l.id === kept.last && isOpen(l))) store.last = kept.last;
  };
  try { recall(Object(JSON.parse(localStorage.getItem(KEY)))); } catch (e) { /* nothing saved, or saving is not allowed */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* play on without saving */ } };

  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('sorry').textContent = 'Jungle Adventure needs 3D graphics (WebGL), which this browser does not offer or has switched off.'; $('sorry').hidden = false; return; }
  renderer.outputEncoding = T.sRGBEncoding; renderer.shadowMap.enabled = true; renderer.shadowMap.type = phone ? T.PCFShadowMap : T.PCFSoftShadowMap;
  const sound = new JA.Sound(store.sound), camera = new T.PerspectiveCamera(32, 1, 1, 400), HALF = tan(16 * PI / 180);

  let level = null, world = null, cast = null, sim = null;
  let stash = null;                                 // the level left through a hidden door, to come back to
  let mode = 'map', paused = false;                 // mode: 'map' or 'play'
  let busy = false, held = false, stop = 0;         // busy: the iris is moving; held: the picture stands still; stop: a blink of stillness at a hard blow
  let eager = false;                                // Play was pressed before the chosen place was on show
  let clock = 0, rest = 0, last = 0, chosen = store.last, finger = touchy, asked = 0;

  // ---- Sparks: little dashes that fly off when something happens ----
  const sparks = (() => {
    const n = 240, mesh = new T.InstancedMesh(new T.CircleGeometry(.5, 8).scale(.3, .11, 1), new T.MeshBasicMaterial({ fog: false }), n), all = Array.from({ length: n }, () => ({ life: 0 })), dot = new T.Object3D(), hue = new T.Color(); let next = 0;
    mesh.frustumCulled = false; mesh.renderOrder = 6; for (let i = 0; i < n; i++) mesh.setColorAt(i, hue);
    return {
      mesh, clear() { all.forEach(s => { s.life = 0; }); },
      burst(x, y, count, { hues, speed = 5, up = 2, life = .55, size = 1, fall = 13, wide = 0, z = .7 }) { for (let k = 0; k < (calm ? count / 3 : count); k++) { const i = next++ % n, a = random() * 2 * PI, v = speed * (.45 + random() * .7); Object.assign(all[i], { x: x + (random() - .5) * wide, y, z: z - random() * .7, vx: cos(a) * v, vy: sin(a) * v + up, life: life * (.7 + random() * .6), size, fall, full: life }); mesh.setColorAt(i, hue.set(hues[k % hues.length])); } mesh.instanceColor.needsUpdate = true; },
      move(dt) { all.forEach((s, i) => { if (s.life > 0) { s.life -= dt; s.vy -= s.fall * dt; s.x += s.vx * dt; s.y += s.vy * dt; dot.position.set(s.x, s.y, s.z); dot.rotation.z = Math.atan2(s.vy, s.vx); dot.scale.setScalar(s.size * min(1, max(0, s.life) / s.full * 2.2)); } else dot.scale.setScalar(0); dot.updateMatrix(); mesh.setMatrixAt(i, dot.matrix); }); mesh.instanceMatrix.needsUpdate = true; },
    };
  })();
  const GOLD = ['#ffd23f', '#fff6cf', '#f29a1e'], RED = ['#ff4d6d', '#ffc2cc', '#e0183f'], FIRE = ['#ffe58a', '#ffb347', '#ff7a3c'], PALE = ['#fff6d8', '#ffb347', '#fff6d8'], STONE = ['#c8703c', '#ffd58a', '#8a4524'], WET = ['#e9fbf4', '#7fd8dc', '#bff0ea'], PETALS = ['#ff9d1f', '#ffd23f', '#e8502a', '#fff3dc'];

  // ---- The camera: keeps the ground line at the same height on the screen, looks ahead, and does not follow every hop ----
  const view = { x: 0, y: 0, line: 4, look: 0, tall: 12, low: .36, shake: 0, w: 1, h: 1, sharp: min(2, devicePixelRatio || 1) };
  const framing = () => {
    const wide = view.w / view.h, side = wide < 1;
    if (mode === 'map') return { tall: max(12.5, 9.5 / wide), low: min(.76, (view.h - $('earth').offsetTop + min(74, view.h * .1)) / view.h) };
    return { tall: max(11.5, 10.5 / wide), low: side ? .4 : view.h < 520 ? .36 : .31 };
  };
  const follow = (dt, k, snap) => {
    const p = sim.p, x = p.px + (p.x - p.px) * k, y = p.py + (p.y - p.py) * k, f = framing(), ease = rate => snap ? 1 : 1 - exp(-rate * dt);
    view.tall += (f.tall - view.tall) * ease(3.4); view.low += (f.low - view.low) * ease(3.4);
    const wide = view.tall * view.w / view.h, line = p.ground || p.climb || snap ? y : y < view.line ? y : max(view.line, y - view.tall * .3);
    view.line = max(2, line); view.look += ((mode === 'map' ? 0 : p.dir * 1.5 + p.vx * .13) - view.look) * ease(2.6);
    const to = mode === 'map' ? x - (view.w > view.h ? wide * (view.h < 520 ? .16 : .1) : 0) : wide < level.W ? max(wide / 2, min(level.W - wide / 2, x + view.look)) : level.W / 2;
    view.x += (to - view.x) * ease(mode === 'map' ? 3.4 : 8); view.y += (view.line + view.tall * (.5 - view.low) - view.y) * ease(5.5); view.shake *= exp(-7 * dt);
    const far = view.tall / (2 * HALF), jolt = calm ? 0 : view.shake, sx = sin(clock * 71) * jolt, sy = sin(clock * 97) * jolt;
    camera.position.set(view.x + sx, view.y + far * .07 + sy, far); camera.lookAt(view.x + sx, view.y + sy, 0); camera.updateMatrixWorld();
  };
  const onScreen = (x, y) => { const v = new T.Vector3(x, y, 0).project(camera); return [(v.x + 1) / 2 * view.w, (1 - v.y) / 2 * view.h]; };
  const resize = () => { view.w = max(1, page.clientWidth); view.h = max(1, page.clientHeight); renderer.setPixelRatio(view.sharp); renderer.setSize(view.w, view.h, false); camera.aspect = view.w / view.h; camera.updateProjectionMatrix(); if (sim) { follow(0, 1, true); draw(0); } };
  const draw = dt => { cast.show(sim, clock, dt, min(1, rest / DT)); world.show(sim, clock, dt, min(1, rest / DT), camera); renderer.render(world.scene, camera); };

  // ---- Going from place to place ----
  let lid = null;                                   // the iris while it moves: { k, to, x, y, done }
  const iris = (to, [x, y]) => new Promise(done => { lid = { k: 1 - to, to, x, y, done, theme: themeOf(level) }; });
  const through = async (from, act, after) => { busy = true; ui.quiet(); $('iris').style.zIndex = mode === 'map' && !after ? 0 : ''; await iris(1, from); act(); held = false; follow(0, 1, true); ui.hud(counts()); draw(0); await iris(0, onScreen(sim.p.x, sim.p.y + .7)); busy = false; if (after) after(); };
  const hero = () => onScreen(sim.p.x, sim.p.y + .7);
  const counts = () => ({ life: sim.p.life, coins: sim.purse, found: sim.rubies.map(r => r.got) });
  const load = (l, kept) => {
    if (world) world.free();
    level = l; rest = stop = 0; ui.dress(themeOf(l)); world = JA.world.build(l, renderer, phone); cast = new JA.Cast(world.scene); sparks.clear(); world.scene.add(sparks.mesh);
    sim = kept || new Sim(l); if (!kept) store.levels[l.id].rubies.forEach((got, i) => { sim.rubies[i].got = got; });
    for (const [key, o] of world.rocks) o.visible = sim.tile(...key.split(',').map(Number)) === TILE.ROCK;
    sound.tense = false; sound.tune(l.theme);
  };
  const screenIs = name => { mode = name; page.dataset.screen = name; $('hud').hidden = $('pause').hidden = name === 'map'; $('help').hidden = name !== 'map'; $('pad').hidden = name === 'map' || !finger; letGo(); };
  const greet = text => { ui.show($('banner'), text, 2); asked = clock + 2.4; };      // hints wait until the name has gone

  const play = () => {
    const l = JA.levelOf(chosen); if (mode !== 'map' || !isOpen(l)) return; if (busy || l !== level) { eager = true; return; }
    sound.play('press'); if (document.activeElement) document.activeElement.blur();
    stash = null; store.last = l.id; keep(); if (sim.p.x !== l.start.x || sim.p.life < 3) load(l);
    screenIs('play'); ui.hud(counts()); greet(l.name);
  };
  const toMap = id => { chosen = id; stash = null; through(hero(), () => { screenIs('map'); load(JA.levelOf(id)); chart(); }, () => {}); };
  const again = () => through(hero(), () => load(level), () => greet(level.name));
  const goOn = l => { chosen = store.last = l.id; keep(); stash = null; through(hero(), () => load(l), () => greet(l.name)); };

  // ---- The map ----
  const chart = () => {
    ui.trail(PLACES.map(l => ({ id: l.id, name: l.name, open: isOpen(l), hidden: !!l.hidden, done: store.levels[l.id].done })), chosen, pick);
    const l = JA.levelOf(chosen), s = store.levels[l.id], open = isOpen(l), before = LEVELS[LEVELS.indexOf(l) - 1], unseen = l.secret && s.done && !store.found[l.secret];
    ui.place({ name: open || !l.hidden ? l.name : 'Somewhere hidden', line: open ? unseen ? ui.RUMOURS[l.secret] : ui.SAYS[l.id] : l.hidden ? ui.RUMOURS[l.id] : `Ring the bell of ${before.name} to open the way.`, coins: s.coins, of: l.coins.length, found: s.rubies, open, done: s.done });
  };
  const pick = id => {
    if (mode !== 'map') return; if (id === chosen) { play(); return; }
    chosen = id; eager = false; sound.play('pick'); chart(); const b = $('trail').querySelector('.chosen'); if (b) b.focus({ preventScroll: true }); showChosen();
  };
  const showChosen = async () => { while (!busy && mode === 'map') { const l = JA.levelOf(chosen); if (l === level || !isOpen(l)) return; await through(hero(), () => load(l)); } };
  const stroll = way => { const list = PLACES.filter(isOpen).sort((a, b) => order(a) - order(b)), i = list.findIndex(l => l.id === chosen), to = list[max(0, min(list.length - 1, i + way))]; if (to && to.id !== chosen) pick(to.id); };
  const order = l => l.hidden ? LEVELS.findIndex(q => q.id === l.parent) + .5 : LEVELS.indexOf(l);

  // ---- Dialogs ----
  const KEYS = [['← → or A D', 'Run'], ['Space', 'Jump. Hold it to jump higher'], ['X', 'Swing the staff'], ['↑ ↓', 'Climb a vine, or drop through a log'], ['Esc', 'Pause'], ['M', 'Sound on or off']], TAPS = [['Left side', 'Slide to run, up or down to climb'], [`<span class="icon">${ui.icon('jump')}</span>`, 'Jump. Hold it to jump higher'], [`<span class="icon">${ui.icon('staff')}</span>`, 'Swing the staff']];
  const controls = () => `<dl>${(finger ? TAPS : KEYS).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const help = () => { eager = false; sound.play('pick'); ui.sheet({ title: 'How to play', body: '<p>Run to the brass bell at the end of each level and ring it. Jump on animals or use your staff. Every 50 coins give back a heart. Each level holds three rubies, and three levels hide the way to another one.</p>' + controls(), buttons: [['Got it', () => {}]], back: () => {} }); };
  const pause = () => {
    if (mode !== 'play' || paused || busy || sim.won || $('sheet').open) return;
    paused = true; letGo(); sound.hush(true); sound.play('pick'); const on = f => () => { paused = false; sound.hush(false); f(); };
    ui.sheet({ title: 'Paused', body: controls(), buttons: [['Keep going', on(() => {})], ['Start again', on(again)], ['Map', on(() => toMap(level.id))]], back: on(() => {}) });
  };
  const result = () => {
    if (mode !== 'play' || !sim.won) return; const s = store.levels[level.id], next = LEVELS[LEVELS.indexOf(level) + 1], all = level === LEVELS[LEVELS.length - 1], rubies = PLACES.reduce((n, l) => n + store.levels[l.id].rubies.filter(Boolean).length, 0), left = HIDDEN.filter(l => !store.found[l.id]).length;
    const news = level.secret ? store.found[level.secret] ? `You found ${JA.levelOf(level.secret).name}, hidden in this level.` : 'Something is still hidden in this level.' : all ? left ? `${left === 1 ? 'One hidden level is' : left === 2 ? 'Two hidden levels are' : 'Three hidden levels are'} still out there. You have ${rubies} of 21 rubies.` : rubies < 21 ? `You found every hidden level, and ${rubies} of 21 rubies.` : 'You found every hidden level and every ruby. Nothing in this forest is hidden from you.' : '';
    const back = stash, home = ['Map', () => toMap(level.id)], redo = ['Play again', again];
    ui.sheet({
      title: all ? 'The old elephant bows' : level.hidden ? 'A hidden bell!' : 'The bell rings!',
      body: (all ? '<p>He lets you pass, and the temple bell is heard in every village of the forest.</p>' : '') + `<p class="tally"><span>${ui.icon('coin')}<b>${sim.purse}</b> of ${level.coins.length} coins</span><span role="img" aria-label="${s.rubies.filter(Boolean).length} of 3 rubies">${ui.gems(s.rubies)}</span></p>` + (news ? `<p class="news">${news}</p>` : ''),
      buttons: back ? [[`Back to ${back.level.name}`, () => { stash = null; back.sim.p.life = 3; through(hero(), () => load(back.level, back.sim), () => {}); }], redo, home] : next && !level.hidden ? [['Next level', () => goOn(next)], redo, home] : [home, redo], back: home[1],
    });
  };

  // ---- What follows from what happens ----
  const blink = async (x, y) => { busy = held = true; await through(onScreen(x, y + .7), () => {}, () => {}); };
  const teach = name => { if (store.taught[name] || $('hint').classList.contains('on')) return; store.taught[name] = true; keep(); ui.show($('hint'), ui.HINTS[name][finger ? 1 : 0], 5.5); };
  const react = e => {
    const { x = sim.p.x, y = sim.p.y } = e, theme = themeOf(level), burst = (n, more) => sparks.burst(x, y, n, more);
    sound.play(e.type, e);
    if (e.type === 'coin') burst(5, { hues: GOLD, speed: 3.6, life: .35, size: .75, fall: 4 });
    else if (e.type === 'ruby') { store.levels[level.id].rubies[e.i] = true; keep(); burst(18, { hues: RED, speed: 6.5, life: .7 }); }
    else if (e.type === 'heart') burst(9, { hues: RED, speed: 4, life: .5 });
    else if (e.type === 'land') { if (e.hard > 11) burst(min(8, e.hard / 2.4), { hues: theme.grass, speed: 2.4, up: 1.4, life: .35, size: .8, wide: .7 }); }
    else if (e.type === 'boing') { const s = world.springs.find(q => q.x === e.x && q.y === e.y); if (s) s.k = 1; burst(8, { hues: PALE, up: 4, life: .4 }); }
    else if (e.type === 'lamp') { sparks.burst(x, y + 1.7, 12, { hues: FIRE, speed: 3, up: 3, fall: 3, z: -1 }); teach('lamp'); }
    else if (e.type === 'whack') { stop = .05; view.shake = .1; burst(9, { hues: PALE, speed: 7, life: .35 }); }
    else if (e.type === 'stomp') { stop = .04; burst(7, { hues: PALE, speed: 5, life: .35 }); }
    else if (e.type === 'clank' || e.type === 'parry') burst(6, { hues: GOLD, speed: 6, life: .3 });
    else if (e.type === 'crack') { const o = world.rocks.get(e.c + ',' + e.r); if (o) o.visible = false; view.shake = .14; burst(8, { hues: STONE, speed: 6, up: 3, size: 1.3 }); }
    else if (e.type === 'hurt') { view.shake = .24; burst(9, { hues: RED, speed: 6, life: .4 }); lost = [x, y]; }
    else if (e.type === 'splat') burst(6, { hues: e.k === 'stone' ? STONE : FIRE, speed: 4, life: .35 });
    else if (e.type === 'slam') { view.shake = .55; burst(20, { hues: [...theme.grass, theme.marks[0]], speed: 8, up: 4, wide: 1.5 }); }
    else if (e.type === 'roar') { sound.tense = true; view.shake = .3; teach('boss'); }
    else if (e.type === 'tame') { sound.tense = false; sparks.burst(x, y + 3, 46, { hues: PETALS, speed: 7, up: 5, life: 1.5, fall: 7, wide: 3 }); }
    else if (e.type === 'fell') lost = [x, 0]; else if (e.type === 'splash') { lost = [x, y]; cast.hero.root.visible = false; sparks.burst(x, y + .5, 20, { hues: WET, speed: 4.5, up: 7, wide: .8 }); }
    else if (e.type === 'return' || e.type === 'faint') { sound.tense = false; blink(...lost); }
    else if (e.type === 'door') discover(JA.levelOf(level.secret));
    else if (e.type === 'bell') ring();
  };
  let lost = [0, 0];
  const discover = l => { const fresh = !store.found[l.id]; store.found[l.id] = true; keep(); stash = { level, sim }; chosen = l.id; through(hero(), () => load(l), () => greet(fresh ? `You found ${l.name}!` : l.name)); };
  const ring = () => {
    const s = store.levels[level.id], next = LEVELS[LEVELS.indexOf(level) + 1]; s.done = true; s.coins = max(s.coins, sim.purse); store.last = !level.hidden && next ? next.id : level.id; keep(); ui.quiet();
    world.bell.k = 0; const { x, y } = level.bell; sparks.burst(x, y + 3.6, 60, { hues: PETALS, speed: 7, up: 5, life: 1.7, fall: 7, wide: 3 }); const done = sim; setTimeout(() => { if (sim === done) result(); }, 1700);
  };
  // Hints come once ever, the moment they are of use.
  const mentor = () => {
    const p = sim.p, near = (x, y, by) => abs(x - p.x) < by && abs(y - p.y) < 4; if (clock < asked || sim.won) return; asked = clock + .3;
    if (!store.taught.run) { if (level === LEVELS[0]) teach('run'); return; }
    const beast = sim.foes.find(f => !f.dead && f.k !== 'tusker' && near(f.x, f.y, 7.5)); if (beast) teach(beast.k === 'porcupine' ? 'quills' : 'foe');
    if (store.taught.vine && store.taught.rocks) return;
    for (let c = floor(p.x) - 3; c <= p.x + 4; c++) for (let r = floor(p.y); r < p.y + 3; r++) { const t = sim.tile(c, r); if (t === TILE.VINE) teach('vine'); else if (t === TILE.ROCK && level.id === 'caves') teach('rocks'); }
  };

  // ---- Keys and fingers. A tap shorter than a step of the rules still counts. ----
  const CODES = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'jump', KeyZ: 'jump', KeyK: 'jump', KeyX: 'hit', KeyJ: 'hit', KeyC: 'hit' };
  const down = {}, tapped = {}, stick = { x: 0, y: 0, id: null };
  const letGo = () => { for (const k in down) down[k] = false; for (const k in tapped) tapped[k] = false; stick.x = stick.y = 0; stick.id = null; for (const o of $('pad').querySelectorAll('.down')) o.classList.remove('down'); $('stick').firstElementChild.style.transform = ''; };
  const press = name => { down[name] = tapped[name] = true; };
  const want = () => {
    const p = sim.p, w = { x: stick.x || (down.right || tapped.right ? 1 : 0) - (down.left || tapped.left ? 1 : 0), y: stick.y, jump: !!(down.jump || tapped.jump), hit: !!(down.hit || tapped.hit) };
    // The up key climbs where there is a vine, and jumps everywhere else.
    if (down.up || tapped.up) { if (p.climb || sim.vineAt(p.x, p.y + .5) !== null) w.y = 1; else w.jump = true; } if (down.down) w.y = -1;
    for (const k in tapped) tapped[k] = false; return w;
  };
  const useFinger = on => { if (finger === on) return; finger = on; $('pad').hidden = mode === 'map' || !on; if (!on) letGo(); };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; sound.wake(); if ($('sheet').open) return;
    if (e.code === 'KeyM') { if (!e.repeat) toggleSound(); return; }
    if (mode === 'map') { const on = document.activeElement, free = !on || on === document.body || on.classList.contains('chosen'); if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) stroll(e.code === 'ArrowRight' ? 1 : -1); } else if ((e.code === 'Enter' || e.code === 'Space') && free) { e.preventDefault(); if (!e.repeat) play(); } return; }
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); pause(); return; }
    const name = CODES[e.code]; if (!name) return; e.preventDefault(); useFinger(false); if (!e.repeat) press(name);
  });
  addEventListener('keyup', e => { const name = CODES[e.code]; if (name) down[name] = false; });
  addEventListener('blur', letGo);
  const pad = $('pad'), knob = $('stick').firstElementChild, REACH = 46;
  const steer = e => { const dx = e.clientX - stick.cx, dy = stick.cy - e.clientY, d = hypot(dx, dy), k = d > REACH ? REACH / d : 1; stick.x = abs(dx) < 9 ? 0 : max(-1, min(1, dx / 26)); stick.y = abs(dy) > 22 && abs(dy) > abs(dx) * .8 ? Math.sign(dy) : 0; knob.style.transform = `translate(${dx * k}px, ${-dy * k}px)`; if (d > REACH * 1.6) { stick.cx += dx * (1 - REACH * 1.6 / d); stick.cy -= dy * (1 - REACH * 1.6 / d); } };
  pad.addEventListener('pointerdown', e => {
    e.preventDefault(); const b = e.target.closest('button'), name = b ? b.id : e.clientX > view.w / 2 ? 'jump' : null;
    if (name) { press(name); $(name).classList.add('down'); $(name).pointer = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* already lifted */ } return; }
    if (stick.id !== null) return; stick.id = e.pointerId; const r = $('stick').getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; const close = hypot(e.clientX - cx, e.clientY - cy) < 85; stick.cx = close ? cx : e.clientX; stick.cy = close ? cy : e.clientY; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* already lifted */ } steer(e);
  });
  pad.addEventListener('pointermove', e => { if (e.pointerId === stick.id) steer(e); });
  const lift = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; } for (const name of ['jump', 'hit']) if ($(name).pointer === e.pointerId) { down[name] = false; $(name).classList.remove('down'); $(name).pointer = null; } };
  pad.addEventListener('pointerup', lift); pad.addEventListener('pointercancel', lift);
  addEventListener('pointerdown', e => { sound.wake(); if (e.pointerType === 'touch') useFinger(true); }, true); addEventListener('pointerup', () => sound.wake(), true);
  page.addEventListener('contextmenu', e => e.preventDefault());

  const toggleSound = () => { store.sound = !store.sound; keep(); sound.set(store.sound); showSound(); sound.play('pick'); };
  const showSound = () => $('sound').setAttribute('aria-pressed', store.sound);
  $('sound').onclick = toggleSound; $('help').onclick = help; $('pause').onclick = pause; $('play').onclick = play;
  document.addEventListener('visibilitychange', () => { sound.leave(document.hidden); if (document.hidden) { letGo(); pause(); } });
  addEventListener('resize', resize);
  $('view').addEventListener('webglcontextlost', () => { pause(); }); $('view').addEventListener('webglcontextrestored', () => { draw(0); });

  // ---- One picture after another ----
  let usual = 16, slow = 0;
  const pace = gap => {                             // if the machine cannot keep up, draw fewer pixels, and in the end no shadows
    if (gap > 400) return; usual += (gap - usual) * .06; if (usual < 25) { slow = 0; return; } if ((slow += gap) < 1500) return;
    slow = 0; usual = 16; if (view.sharp > .8) { view.sharp = max(.8, view.sharp * .8); renderer.setPixelRatio(view.sharp); renderer.setSize(view.w, view.h, false); } else world.sun.castShadow = false;
  };
  const tick = now => {
    requestAnimationFrame(tick); const gap = now - last, dt = min(.05, gap / 1000); last = now; if (document.hidden) return;
    if (lid) { lid.k += (lid.to ? 1 : -1) * dt / (calm ? .16 : .42); const end = lid.to ? lid.k >= 1 : lid.k <= 0, k = max(0, min(1, lid.k)); ui.iris(end ? lid.to : lid.to ? k * k * (3 - 2 * k) : 1 - (1 - k) ** 2 * (1 + 2 * k), lid.x, lid.y, lid.theme, calm); if (end) { const { done } = lid; lid = null; done(); } }
    if (paused) return; if (eager && !busy) { eager = false; play(); }
    clock += dt;
    if (stop > 0) stop -= dt; else if (!busy) { rest += dt; while (rest >= DT && !busy) { rest -= DT; sim.step(mode === 'play' ? want() : { x: 0, y: 0, jump: false, hit: false }); const happened = sim.events.splice(0); if (mode === 'play') happened.forEach(react); } if (mode === 'play') { ui.hud(counts()); if (!busy) mentor(); } }
    sparks.move(dt);
    if (held) renderer.render(world.scene, camera); else { follow(dt, min(1, rest / DT), false); draw(dt); }
    pace(gap);
  };

  load(JA.levelOf(chosen)); showSound(); screenIs('map'); chart(); resize();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
  requestAnimationFrame(now => { last = now; tick(now); });
})();
