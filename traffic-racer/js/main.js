/* The page: reads fingers, mouse and keys, shows signs and numbers, and leads from the first screen to the road and back. */
(() => {
  const TR = globalThis.TR, { clamp, mix, smooth } = TR.math, { CITIES, LEG, LEGS, LANES, WALL, KERB, toNext } = TR.road, { HOLD, HORNS } = TR.rules;
  const $ = id => document.getElementById(id), game = $('game'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(hover: none)').matches || navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
  const number = new Intl.NumberFormat('en-IN'), GOAL = CITIES[LEGS];

  // ---- What is remembered ----
  const KEY = 'traffic-racer', saved = { best: Array(LEGS).fill(0), city: 0, reached: 0, sound: true, seen: {} };
  try {
    const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') {
      if (Array.isArray(s.best)) saved.best = saved.best.map((_, k) => s.best[k] > 0 && s.best[k] < 1e9 ? Math.floor(s.best[k]) : 0); if (Number.isInteger(s.reached)) saved.reached = clamp(s.reached, 0, LEGS - 1); if (Number.isInteger(s.city)) saved.city = clamp(s.city, 0, saved.reached);
      saved.sound = s.sound !== false; if (s.seen && typeof s.seen === 'object') for (const k of ['drive', 'horn', 'close']) if (s.seen[k] === true) saved.seen[k] = true;
    }
  } catch { /* private mode, or something odd was stored: start fresh */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* then it is only remembered until the page closes */ } };

  let screen = 'load', view = null, run = null, demo = null, from = 0, last = 0, loop = 0, clock = 0, crashed = 0, guard = 0, open = null, lost = false; const sound = new TR.Sound(); sound.on = saved.sound;
  const show = name => { screen = name; game.dataset.screen = name; for (const id of ['pause', 'how', 'over']) $(id).hidden = id !== name; $('menu').inert = name !== 'menu'; $('hud').inert = name !== 'drive'; };
  const text = (el, t) => { if (el.shown !== t) { el.shown = t; el.textContent = t; } };
  const buzz = n => { if (saved.sound && navigator.vibrate) try { navigator.vibrate(n); } catch { /* not allowed here */ } };

  // ---- Fingers, mouse, keys ----
  const hold = { id: null, x0: 0, aim: 0 }, keys = new Set(), KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }; let byKey = false, steered = 0;
  const reach = [WALL + .84, KERB - .84], perPixel = () => LANES[2] / clamp(innerWidth * .155, 48, 92), stage = $('stage');
  const grip = (id, x) => { hold.id = id; hold.x0 = x; hold.from = run.me.x; hold.aim = run.me.x; }, letGo = () => { hold.id = null; };
  stage.addEventListener('pointerdown', e => {
    if (screen !== 'drive' || e.button > 0) return; e.preventDefault(); byKey = false; if (hold.id === null || e.isPrimary) { grip(e.pointerId, e.clientX); try { stage.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } } else if (e.pointerId !== hold.id) honk();        // a second finger is the horn
  });
  stage.addEventListener('pointermove', e => { if (e.pointerId !== hold.id) return; const aim = hold.from + (e.clientX - hold.x0) * perPixel(); steered += Math.abs(aim - hold.aim); hold.aim = clamp(aim, ...reach); if (hold.aim !== aim) { hold.from = hold.aim; hold.x0 = e.clientX; } });
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(kind, e => { if (e.pointerId === hold.id) letGo(); });
  stage.addEventListener('contextmenu', e => e.preventDefault()); for (const kind of ['gesturestart', 'dblclick']) document.addEventListener(kind, e => e.preventDefault());
  for (const kind of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(kind, () => { if (!document.hidden) sound.open(); }, { passive: true, capture: true });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const { code } = e;
    if (screen === 'drive') { if (KEYS[code]) { e.preventDefault(); keys.add(code); byKey = true; return; } if (e.repeat) return; if (code === 'KeyH') { honk(); return; } }
    if (e.repeat) return; if (code === 'KeyM') { mute(); return; } if (code === 'KeyP' || code === 'Escape') { if (screen === 'drive') pause(); else if (screen === 'pause') goOn(); else if (screen === 'how') show('menu'); else if (screen === 'over' && code === 'Escape' && clock > guard) toMenu(); return; }
    if (code === 'Enter' && document.activeElement === document.body) { if (screen === 'menu') begin(true); else if (screen === 'over' && clock > guard) begin(false); }
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (soon && !keys.size) { const b = soon; soon = null; b.focus({ preventScroll: true }); } }); addEventListener('blur', () => { keys.clear(); letGo(); });
  // A button gets the focus only when no key is held any more: letting go of the brake must not press it.
  let soon = null; const focus = id => { if (keys.size) soon = $(id); else $(id).focus({ preventScroll: true }); };
  const has = what => { for (const k of keys) if (KEYS[k] === what) return true; return false; };
  const input = dt => { const brake = has('brake'); let gas = hold.id !== null || has('gas'); if (run.auto > 0) { run.auto -= dt; gas = true; } return { gas: gas && !brake ? 1 : 0, brake: brake ? 1 : 0, lift: byKey ? 0 : 1, steer: (has('right') ? 1 : 0) - (has('left') ? 1 : 0), aim: hold.id === null ? null : hold.aim }; };
  const honk = () => { if (screen !== 'drive' || run.state !== 'drive') return; run.honk(); const b = $('horn'); b.classList.add('down'); clearTimeout(b.up); b.up = setTimeout(() => b.classList.remove('down'), 140); };
  $('horn').addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); e.stopPropagation(); honk(); }); $('horn').addEventListener('click', e => { if (e.detail === 0) honk(); $('horn').blur(); }); $('horn').addEventListener('contextmenu', e => e.preventDefault());

  // ---- Messages that are shown one single time, ever ----
  let tip = null, arrivalUntil = 0; const TIPS = { drive: () => touch && !byKey ? 'Hold to drive, slide to steer. Let go to brake.' : 'Drive with the arrow keys. Or hold the mouse button and move.', horn: () => touch && !byKey ? 'No way through? The horn makes them move aside.' : 'No way through? Press H: the horn makes them move aside.', close: () => 'Pass close by like that: more points, and you go faster!' };
  const tell = name => { if (saved.seen[name] || tip || arrivalUntil) return; saved.seen[name] = true; save(); $('tip').textContent = TIPS[name](); $('tip').classList.add('on'); tip = { name, until: clock + (name === 'close' ? 4 : 6), at: clock }; if (name === 'horn') $('horn').classList.add('look'); steered = 0; };
  const hush = () => { if (!tip) return; tip = null; $('tip').classList.remove('on'); $('horn').classList.remove('look'); };

  // ---- Numbers and signs while driving ----
  const pops = Array.from({ length: 7 }, () => $('pops').appendChild(document.createElement('span'))); let nextPop = 0;
  const end = el => { for (const a of el.getAnimations()) a.cancel(); }, latest = {};        // the latest one on each side
  const pop = (points, kind, side) => {        // beside our car, so that the road ahead stays free
    const now = performance.now(), before = latest[side]; if (kind === 'plain') { if (before && now - before.at < (before.plain ? 420 : 900)) { if (!before.plain) return; points += before.points; end(before.el); } } else { for (const q of pops) if (q.className === 'near') end(q); if (before) end(before.el); }
    const el = pops[nextPop++ % pops.length], words = `${kind === 'plain' ? '' : kind === 'between' ? 'Between!\n' : 'Close!\n'}+${number.format(points)}`; latest[side] = { el, points, plain: kind === 'plain', at: now }; const p = view.onPage(run.me.x + side * 1.05, .9, run.me.s); el.className = kind; el.textContent = words; const w = el.offsetWidth, h = el.offsetHeight, x = clamp(p.x + (side > 0 ? 5 : -5 - w), 8, innerWidth - w - 8), y = clamp(p.y - 4, 150, innerHeight - h - 12), up = still ? 0 : 40; end(el);
    el.animate([{ transform: `translate(${x}px, ${y}px) scale(.6)`, opacity: 0 }, { transform: `translate(${x}px, ${y - up * .25}px) scale(1.08)`, opacity: 1, offset: .16 }, { transform: `translate(${x}px, ${y - up * .5}px) scale(1)`, opacity: 1, offset: .62 }, { transform: `translate(${x}px, ${y - up}px) scale(1)`, opacity: 0 }], { duration: kind === 'plain' ? 650 : 900, easing: 'ease-out' });
  };
  const announce = (city, points) => { const el = $('arrival'); el.textContent = `${city.name} ${city.hindi}`; const s = document.createElement('small'); s.textContent = `+${number.format(points)}`; el.append(s); el.classList.add('on'); arrivalUntil = clock + 2.8; hush(); };
  const hud = () => {
    const { me } = run, next = CITIES[Math.max(run.leg, TR.road.legAt(me.s)) + 1]; text($('score'), number.format(run.score)); const best = saved.best[from]; text($('best'), !best ? '' : run.score > best ? 'New best!' : `Best ${number.format(best)}`); text($('aheadCity'), next.name); text($('aheadKm'), String(Math.max(0, Math.ceil(run.state === 'done' ? 0 : toNext(Math.max(me.s, run.leg * LEG)))))); text($('speed').firstElementChild, String(Math.round(me.v * 3.6)));
    const s = $('streak'), on = run.times > 1 && run.state === 'drive'; s.classList.toggle('on', on); if (on) { text(s.firstElementChild, `×${run.times}`); s.querySelector('em').style.transform = `scaleX(${clamp(run.left / HOLD).toFixed(3)})`; }
    if (hud.horns !== run.horns) { hud.horns = run.horns; [...$('horn').querySelectorAll('i')].forEach((d, k) => d.classList.toggle('full', k < run.horns)); $('horn').classList.toggle('empty', !run.horns); $('horn').setAttribute('aria-label', `Horn, ${run.horns} of ${HORNS} ready`); }
    if (arrivalUntil && clock > arrivalUntil) { arrivalUntil = 0; $('arrival').classList.remove('on'); }
    if (tip && (clock > tip.until || (tip.name === 'drive' && clock > tip.at + 2.2 && steered > 3))) hush();
    // stuck behind somebody for the first time: say what the horn is for
    const ahead = run.state === 'drive' && !saved.seen.horn && run.next(26); if (!ahead || me.v > ahead.v + 4 || run.time < 4) run.behind = 0; else if (!run.behind) run.behind = clock; else if (clock - run.behind > .8) tell('horn');
  };

  // ---- What happens on the road ----
  const happen = e => {
    view.event(e, run); const side = e.side || 0, big = e.o && ['truck', 'tanker', 'bus', 'tractor'].includes(e.o.type);
    if (e.kind === 'pass') { sound.pass({ side, fast: e.fast, big }); if (run.times > 1) pop(e.points, 'plain', side); }
    else if (e.kind === 'close' || e.kind === 'between') { const both = e.kind === 'between'; sound.pass({ side, fast: e.fast, near: true, big }); sound.step(run.times, both); pop(e.points, both ? 'between' : 'near', side); const s = $('streak'); s.classList.remove('jump'); void s.offsetWidth; s.classList.add('jump'); if (big && run.closest % 3 === 1) sound.truckHorn(side * .7, e.o.id, .25); tell('close'); }
    else if (e.kind === 'scrape') { sound.scrape(side); buzz(22); } else if (e.kind === 'bump') { sound.bump(); buzz(30); } else if (e.kind === 'lost') sound.lost(); else if (e.kind === 'fade') sound.fade(); else if (e.kind === 'horn') { sound.horn(e.moved.length > 0); if (tip && tip.name === 'horn') hush(); }
    else if (e.kind === 'crash') { crashed = clock; sound.crash(clamp(e.fast / 32, .45, 1)); buzz(90); hush(); letGo(); }
    else if (e.kind === 'city') { announce(CITIES[e.city], e.points); sound.city(); if (e.city > saved.reached && e.city < LEGS) { saved.reached = e.city; run.opened = e.city; save(); } }
    else if (e.kind === 'arrive') { crashed = clock; announce(GOAL, e.points); sound.arrive(); hush(); letGo(); }
  };

  const drive = (dt, real) => {
    const slow = run.state === 'crash' && !still ? mix(.2, 1, smooth(.22, 1.5, clock - crashed)) : 1, t = dt * slow; if (has('left') || has('right')) steered += dt * 5; run.step(t, input(dt)); for (const e of run.events.splice(0)) happen(e); const { me } = run, broken = run.state === 'crash';
    view.draw(run, run.state, t, real, null); if (view.thunder) { view.thunder = false; sound.thunder(); } if (view.boom) { view.boom = false; sound.boom(); } sound.run({ v: me.v, gas: me.a > .3 ? 1 : 0, gravel: me.gravel, rain: view.mood.rain, broken, rub: broken && me.v > 3 ? .16 : run.state === 'drive' && me.v > 25 && me.a < -8 ? .035 : 0, level: broken ? 0 : run.state === 'done' ? 1 : (run.times - 1) / 7 });
    if (screen === 'drive') { hud(); if (run.state !== 'drive' && clock - crashed > (broken ? 1.7 : 4.4)) results(); }
  };
  const tick = now => {
    loop = requestAnimationFrame(tick); const real = clamp((now - last) / 1000, 0, .1), dt = Math.min(real, .05); last = now; clock += real; if (lost) return;
    if (screen === 'menu' || screen === 'how') { demo.traffic.makeWay(demo.me.s); demo.step(dt, {}); demo.events.length = 0; if ((demo.me.s > demo.from + 640 || demo.state !== 'drive') && !blinking) blink(() => stageMenu(saved.city)); view.draw(demo, 'menu', dt, real, open); } else if (screen === 'drive' || (screen === 'over' && clock - crashed < 45)) drive(dt, real); else if (sound.playing) sound.rest(true);        // nobody has touched anything for a while
  };
  const wake = () => { if (loop) return; last = performance.now(); loop = requestAnimationFrame(tick); }, rest = () => { cancelAnimationFrame(loop); loop = 0; };

  // ---- From screen to screen ----
  let blinking = false; const blink = change => { if (blinking) return; if (still) { change(); return; } blinking = true; $('blink').classList.add('on'); setTimeout(() => { change(); blinking = false; requestAnimationFrame(() => requestAnimationFrame(() => $('blink').classList.remove('on'))); }, 180); };
  // The painted truck drives ahead of an invisible car: that is the first screen.
  const paintedTruck = (r, gap) => { const t = r.traffic, o = t.make('truck', 0, r.me.s + gap, 12); o.star = true; o.rest = 1e9; t.list = t.list.filter(q => Math.abs(q.x - o.x) > 2.6 || Math.abs(q.s - o.s) > 22); t.list.push(o); };
  const stageMenu = city => { demo = new TR.Run({ city, at: city ? city * LEG - 190 : 30 }); demo.shown = false; demo.me.x = LANES[0]; demo.me.v = 12; paintedTruck(demo, 13); view.cut(); };
  const measure = () => { const s = $('start').getBoundingClientRect(), up = $('corner').getBoundingClientRect().top + (innerWidth > innerHeight ? -10 : 16), west = $('tally').getBoundingClientRect().left - 14; open = innerWidth > innerHeight ? { x: west, y: up, w: Math.max(120, s.left - west - 8), h: innerHeight - up } : { x: 0, y: up, w: innerWidth, h: Math.max(120, s.top - up - 10) }; };
  const fillMenu = () => {
    const city = saved.city, next = CITIES[city + 1], best = saved.best[city]; $('from').hidden = !saved.reached; $('from').querySelector('p').textContent = `From ${CITIES[city].name}`; $('fromBack').disabled = city === 0; $('fromOn').disabled = city >= saved.reached;
    const row = (a, b) => { const p = document.createElement('p'); for (const t of [a, b]) { const s = document.createElement('span'); s.textContent = t; p.append(s); } return p; }, small = document.createElement('small'); small.textContent = best ? `Your best: ${number.format(best)}` : saved.reached ? 'How far will you get?' : `From ${CITIES[city].name}. How far will you get?`; $('ways').replaceChildren(row(next.name, `${number.format(next.km - CITIES[city].km)} km`), ...(next === GOAL ? [] : [row(GOAL.name, `${number.format(GOAL.km - CITIES[city].km)} km`)]), small);
  };
  // Start from a city that was reached before
  const other = by => { const city = clamp(saved.city + by, 0, saved.reached); if (city === saved.city || blinking) return; saved.city = city; save(); fillMenu(); measure(); blink(() => stageMenu(city)); };
  const toMenu = () => blink(() => { hush(); sound.rest(true); fillMenu(); show('menu'); measure(); stageMenu(saved.city); wake(); });
  const begin = smoothly => {
    if (blinking || !view) return; const go = () => {
      from = saved.city; soon = null; hush(); $('arrival').classList.remove('on'); pops.forEach(end); const city = from; keys.clear(); letGo(); steered = 0;
      if (smoothly && demo && !still) { const at = demo.me.s; run = new TR.Run({ city, at: at - 8 }); run.traffic = demo.traffic; run.traffic.calmUntil = at + 420; run.me.v = 27; run.traffic.list = run.traffic.list.filter(o => o.star || Math.abs(o.x) > 2.6 || o.s - run.me.s > 34 || o.s - run.me.s < -18); show('drive'); view.shift(run.me.s - at); view.flyTo(1.7, .5); }
      else { run = new TR.Run({ city, at: city ? city * LEG - 70 : 30 }); run.me.v = 22; paintedTruck(run, 46); view.cut(); show('drive'); }
      run.auto = 1.4; hud.horns = -1; demo = null; sound.rest(false); sound.level = 0; if (document.activeElement) document.activeElement.blur(); wake(); hud(); setTimeout(() => { if (screen === 'drive' && run.state === 'drive') tell('drive'); }, still ? 200 : 900);
    }; if (smoothly) go(); else blink(go);
  };
  const pause = () => { if (screen !== 'drive' || run.state !== 'drive') return; letGo(); show('pause'); rest(); sound.rest(true); focus('goOn'); };
  const goOn = () => { if (screen !== 'pause') return; soon = null; keys.clear(); show('drive'); sound.rest(false); if (document.activeElement) document.activeElement.blur(); wake(); };
  const results = () => {
    show('over'); guard = clock + .45; const { me } = run, done = run.state === 'done', old = saved.best[from], score = run.score, next = CITIES[run.leg + 1], left = Math.max(1, Math.ceil(toNext(Math.max(me.s, run.leg * LEG)))); if (score > old) { saved.best[from] = score; save(); }
    const line = (a, b) => { const s = document.createElement('span'), t = document.createElement('b'); s.append(document.createTextNode(a)); t.textContent = b; s.append(t); return s; }; $('overTitle').replaceChildren(...(done ? [line(`${GOAL.name} ${GOAL.hindi}`, 'You made it!')] : [line(next.name, `${number.format(left)} km`), ...(next === GOAL ? [] : [line(GOAL.name, `${number.format(GOAL.km - next.km + left)} km`)])]));
    $('total').firstElementChild.textContent = number.format(score); const note = $('total').lastElementChild; note.className = score > old ? 'new' : ''; note.textContent = score > old ? 'New best!' : `Best ${number.format(old)}`; const fact = (n, t) => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = number.format(n); li.append(b, t); return li; }; $('facts').replaceChildren(fact(run.passed, 'overtaken'), fact(run.closest, 'close'), fact(Math.round(run.top * 3.6), 'km/h top'));
    $('open').textContent = run.opened ? `You can start from ${CITIES[run.opened].name} now.` : ''; const here = Math.min(run.leg, LEGS - 1); $('fromHere').hidden = here <= from; $('fromHere').textContent = `From ${CITIES[here].name}`; $('fromHere').onclick = () => { if (clock < guard) return; saved.city = here; save(); sound.tap(); begin(false); }; focus('again');
  };
  const mute = () => { saved.sound = !saved.sound; save(); sound.set(saved.sound); tellSound(); if (saved.sound) sound.tap(); }, tellSound = () => { game.classList.toggle('mute', !saved.sound); for (const b of document.querySelectorAll('.sound')) b.setAttribute('aria-pressed', String(saved.sound)); };

  const press = (id, act) => $(id).addEventListener('click', () => { sound.tap(); act(); });
  press('drive', () => begin(true)); press('fromBack', () => other(-1)); press('fromOn', () => other(1)); press('howButton', () => { show('how'); $('howClose').focus({ preventScroll: true }); }); press('howClose', () => { show('menu'); $('howButton').focus({ preventScroll: true }); }); press('goOn', goOn); press('restart', () => begin(false)); press('leave', toMenu); press('again', () => { if (clock > guard) begin(false); }); press('toMenu', () => { if (clock > guard) toMenu(); }); 
  // While one thumb holds the screen, a second finger makes no click on many phones: this button and the horn listen to the touch itself.
  $('pauseButton').addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); e.stopPropagation(); sound.tap(); pause(); }); $('pauseButton').addEventListener('click', e => { if (e.detail === 0) pause(); }); for (const b of document.querySelectorAll('.sound')) b.addEventListener('click', mute);
  for (const list of document.querySelectorAll('.keys')) for (const [a, b] of touch ? [['Hold', 'drive'], ['Slide', 'steer'], ['Let go', 'brake'], ['Horn', 'slow ones move aside. A second finger does it too.']] : [['↑ or W', 'drive'], ['← → or A D', 'steer'], ['↓ or Space', 'brake'], ['H', 'horn: slow ones move aside'], ['P', 'pause'], ['Mouse', 'hold the button to drive, move to steer']]) { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; list.append(t, d); }

  // ---- The window ----
  const resize = () => { if (!view) return; view.size(innerWidth, innerHeight, devicePixelRatio || 1); measure(); if (run && (screen === 'pause' || screen === 'over')) view.draw(run, run.state, 0, 0, null); }; addEventListener('resize', resize); if (globalThis.visualViewport) visualViewport.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (screen === 'drive' && run.state === 'drive') pause(); else rest(); sound.sleep(true); } else { sound.sleep(false); if (screen !== 'pause' && screen !== 'load' && !lost) wake(); } });
  const sorry = (words, button) => { $('sorry').hidden = false; $('sorry').firstElementChild.textContent = words; $('retry').hidden = !button; }; $('retry').addEventListener('click', () => location.reload());
  // Phones take the graphics away from a page that was left alone for long, and give them back later
  const gone = e => { e.preventDefault(); lost = true; if (screen === 'drive' && run.state === 'drive') pause(); sorry('The picture is gone for a moment …', false); setTimeout(() => { if (lost) sorry('The picture is gone. Please load the game again.', true); }, 5000); };
  const back = () => { lost = false; if (screen === 'sorry') return; view.restore(); $('sorry').hidden = true; if (screen === 'load') return; resize(); if (screen !== 'pause') wake(); };

  // ---- Start ----
  (async () => {
    tellSound(); try { view = new TR.Scene($('view'), { calm: still }); } catch { show('sorry'); sorry('This game needs 3D graphics (WebGL), and this browser does not offer them. Try another browser, or switch on hardware graphics in the settings.', true); return; }
    $('view').addEventListener('webglcontextlost', gone); $('view').addEventListener('webglcontextrestored', back);        // after the library's own listeners, which have to come first
    try { view.size(innerWidth, innerHeight, devicePixelRatio || 1); const bar = $('load').querySelector('b'); await view.prepare(t => { bar.style.transform = `scaleX(${Math.max(.04, t)})`; }); fillMenu(); measure(); stageMenu(saved.city); view.renderer.compile(view.scene, view.camera); view.draw(demo, 'menu', 0, 0, open); show('menu'); wake(); }
    catch (e) { console.error(e); show('sorry'); sorry('Something went wrong while the game was loading.', true); }
  })();
})();
