/* The page: choosing a level, playing, hints, pausing, keys, and what is kept between visits.
   It tells the scene what the board shows and where it goes. The rules are in sudoku.js and game.js. */
(() => {
  const { sudoku: S, Game, Sound, Scene } = SM, { ROW, COL, BOX, UNITS, PEERS, bit, digits } = S, $ = id => document.getElementById(id);
  const LEVELS = Object.keys(S.LEVELS), NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
  const page = $('game'), play = $('play'), board = $('board'), pad = $('pad'), card = $('card'), done = $('done'), sheet = $('sheet'), cardNext = $('cardNext'), cardBack = $('cardBack');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(ok => setTimeout(ok, ms)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const many = (n, word) => `${n || 'No'} ${word}${n === 1 ? '' : 's'}`, time = s => { const m = Math.floor(s / 60), two = v => String(v).padStart(2, '0'); return (m >= 60 ? Math.floor(m / 60) + ':' + two(m % 60) : m) + ':' + two(Math.floor(s) % 60); };

  // ---- What is kept between visits ----
  const KEY = 'sudoku-master', store = { sound: true, check: true, seen: {}, best: {}, solved: {}, games: {}, ready: {} };
  const recall = kept => {                                        // takes over what makes sense, and leaves the rest as it is
    store.sound = kept.sound !== false; store.check = kept.check !== false;
    for (const k of ['tap', 'notes']) if (Object(kept.seen)[k]) store.seen[k] = true;
    for (const level of LEVELS) {
      for (const k of ['best', 'solved']) { const v = Math.floor(Object(kept[k])[level]); if (v > 0 && v < 1e7) store[k][level] = v; }
      const g = Game.load(Object(kept.games)[level]), next = Game.unpack(level, Object(kept.ready)[level]); if (g && g.level === level) store.games[level] = g.save(); if (next) store.ready[level] = Game.pack(next);
    }
  };
  try { recall(Object(JSON.parse(localStorage.getItem(KEY)))); } catch (e) { /* nothing kept, or keeping is not allowed */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* play on without it */ } };

  // ---- Puzzles are made ahead, a little at a time, so that a game can start at once ----
  const making = {}; let preparing = 0;
  const work = (level, ms) => { const maker = making[level] || (making[level] = S.make(level)), end = performance.now() + ms; let r; do r = maker.next(); while (!r.done && performance.now() < end); if (r.done) delete making[level]; return r.done ? r.value : null; };
  const prepare = () => { clearTimeout(preparing); const level = LEVELS.find(l => !store.ready[l]); if (level) preparing = setTimeout(() => { const made = work(level, 5); if (made) { store.ready[level] = Game.pack(made); keep(); } prepare(); }, 20); };
  const fresh = async level => { let next = Game.unpack(level, store.ready[level]); delete store.ready[level]; while (!next) { next = work(level, 12); if (!next) await wait(4); } prepare(); return next; };

  // ---- The state of the game ----
  const sound = new Sound(store.sound);
  let scene = null, game = null, picked = -1, look = 0;           // picked: the chosen square; look: a number to light up when no square is chosen
  let writing = false, hint = null, running = false, paused = false, session = 0, padSize = [1, 1];
  const landing = new Map();                                      // what to do when the number for a square touches down
  const playing = () => page.dataset.screen === 'play' && !!game && running && !paused && !game.solved;

  // The board and the keys are buttons, also for the keyboard and for screen readers. In 3D they are clear, and the stones show through.
  const squares = Array.from({ length: 81 }, (_, i) => {
    if (i % 9 === 0) { const row = document.createElement('div'); row.setAttribute('role', 'row'); board.append(row); }
    const b = document.createElement('button'), at = k => (k + Math.floor(k / 3) * .1) * 100; b.type = 'button'; b.setAttribute('role', 'gridcell'); b.tabIndex = i ? -1 : 0; b.style.left = at(COL[i]) + 'px'; b.style.top = at(ROW[i]) + 'px'; b.dataset.i = i; board.lastChild.append(b); return b;
  });
  const keys = Array.from({ length: 10 }, (_, k) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.key = k < 9 ? k + 1 : 0; b.innerHTML = k < 9 ? `<b>${k + 1}</b><i></i>` : '<svg><use href="#i-erase"/></svg>'; if (k === 9) b.setAttribute('aria-label', 'Erase'); pad.append(b); return b; });
  const put = (el, name, value) => { if (el.dataset[name] !== value) el.dataset[name] = value; }, label = (el, text) => { if (el.getAttribute('aria-label') !== text) el.setAttribute('aria-label', text); }, write = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  // ---- What the board shows ----
  const blank = () => { const row = v => new Array(81).fill(v); return { digits: row(0), kinds: row(''), notes: row(0), cuts: row(0), tones: row('plain'), strong: 0, picked: -1, calm: !!hint || paused, blooms: new Array(9).fill(false) }; };
  const view = () => {
    const v = blank(); if (!game) return v;
    v.blooms = v.blooms.map((_, b) => game.done(18 + b, store.check)); if (paused) return v;
    const bad = game.faults(store.check), light = hint ? 0 : picked >= 0 ? game.cells[picked] : look;
    for (let i = 0; i < 81; i++) {
      const d = v.digits[i] = game.cells[i]; if (d) v.kinds[i] = game.given(i) ? 'given' : bad.has(i) ? 'wrong' : 'mine'; else if (!hint) v.notes[i] = game.notes[i];
      if (hint) continue;
      v.tones[i] = i === picked ? 'pick' : bad.has(i) ? 'bad' : light && d === light ? 'same' : picked >= 0 && S.sees(i, picked) ? 'near' : 'plain';
    }
    v.strong = light; v.picked = hint ? -1 : picked; if (hint) showStep(v); return v;
  };
  // Colours the squares that a hint talks about, and shows what could go in them.
  const showStep = v => {
    if (hint.wrong >= 0) { const i = hint.wrong; for (const j of PEERS[i]) if (game.cells[j] === game.cells[i]) v.tones[j] = 'same'; v.tones[i] = 'bad'; v.picked = i; return; }
    const s = hint.steps[hint.at], d = s.digit, units = s.units || (s.unit >= 0 ? [s.unit] : s.kind === 'number' ? [ROW[s.squares[0]], 9 + COL[s.squares[0]], 18 + BOX[s.squares[0]]] : []);
    for (const u of units) for (const i of UNITS[u]) v.tones[i] = 'area';
    if (s.kind === 'place') { const open = UNITS[s.unit].filter(i => !game.cells[i]); game.cells.forEach((c, i) => { if (c === d && open.some(j => S.sees(i, j))) v.tones[i] = 'same'; }); }
    if (!s.place) for (const [i, can] of s.can) v.notes[i] = d && s.kind !== 'wing' ? bit(d) : can;
    for (const { cuts } of hint.steps.slice(0, hint.at + 1)) for (const [i, mask] of cuts) v.cuts[i] |= mask;
    s.squares.forEach((i, k) => { v.tones[i] = s.kind === 'wing' && k ? 'same' : 'goal'; }); if (s.place) v.picked = s.squares[0];
  };

  const draw = (how = {}) => {
    const v = view(), flat = !scene || scene.off, up = page.dataset.screen === 'play' && page.dataset.deck === 'keys' && !paused, left = [0]; for (let d = 1; d <= 9; d++) left[d] = game ? game.missing(d) : 9;
    if (scene) { scene.show(v, how); scene.showKeys({ left, small: writing, up }); }
    squares.forEach((b, i) => {
      const d = v.digits[i], notes = digits(v.notes[i]); put(b, 'kind', v.kinds[i]); put(b, 'tone', v.tones[i]);
      label(b, `${Game.where(i)}, ${d ? d + (v.kinds[i] === 'given' ? '' : v.kinds[i] === 'wrong' ? ', wrong' : ', yours') : notes.length ? 'notes ' + notes.join(' ') : 'empty'}`); if (i === picked) b.setAttribute('aria-selected', 'true'); else b.removeAttribute('aria-selected');
      if (flat) { const all = digits(v.notes[i] | v.cuts[i]), html = d ? String(d) : all.map(n => `<small style="left:${(n - 1) % 3 * 32}px;top:${Math.floor((n - 1) / 3) * 32}px"${v.cuts[i] & bit(n) ? ' data-cut' : ''}>${n}</small>`).join(''); if (b.flat !== html) b.innerHTML = b.flat = html; } else if (b.flat) b.innerHTML = b.flat = '';
    });
    keys.forEach((b, k) => { if (k === 9) return; write(b.lastChild, left[k + 1] ? String(left[k + 1]) : ''); label(b, `${k + 1}, ${left[k + 1] ? left[k + 1] + ' left' : 'all in place'}`); b.classList.toggle('gone', !left[k + 1]); });
    pad.classList.toggle('small', writing); $('notes').setAttribute('aria-pressed', writing); $('undo').disabled = !game || !game.past.length; $('hint').disabled = !game;
    write($('faults'), game && store.check && game.mistakes ? many(game.mistakes, 'mistake') : ''); write($('clock'), time(game ? game.time : 0));
  };

  // ---- Words under the board. What explains the game comes only once, ever. ----
  let saying = 0; const hush = () => $('say').classList.remove('on'), say = (text, secs = 6) => { clearTimeout(saying); $('say').textContent = text; $('say').classList.add('on'); saying = setTimeout(hush, secs * 1000); }, tell = text => { $('told').textContent = text; };
  const teach = (key, text, secs) => { if (store.seen[key]) return; store.seen[key] = true; keep(); say(text, secs); };

  // ---- Playing ----
  const saveGame = () => { if (game && !game.solved) { store.games[game.level] = game.save(); keep(); } };
  const choose = i => { squares[Math.max(0, picked)].tabIndex = -1; picked = i; look = 0; squares[Math.max(0, i)].tabIndex = 0; }, focusOn = i => squares[i].focus({ preventScroll: true });
  const pick = (i, focus) => { if (!playing()) return; if (hint) closeHint(); if (i !== picked) { choose(i); sound.pick(); } draw(); if (focus) focusOn(i); };
  const land = (i, act) => { if (!scene || scene.off || reduced) act(); else landing.set(i, act); };
  const enter = (d, asNote = writing) => {
    if (!playing() || hint) return; scene?.pressKey(d - 1);
    if (picked < 0 || !game.open(picked, store.check)) { sound.press(); if (picked >= 0) scene?.refuse(picked); const again = look === d; if (picked >= 0 && game.cells[picked] !== d) choose(-1); if (picked < 0) look = again ? 0 : d; draw(); return; }
    if (asNote) { if (game.note(picked, d)) sound.note(); else { sound.press(); scene?.refuse(picked); } draw(); saveGame(); return; }
    if (game.cells[picked] === d) { erase(); return; }
    place(picked, d);
  };
  const place = (i, d) => {
    const before = game.mistakes; game.put(i, d); hush(); const wrong = store.check && game.mistakes > before, full = [18 + BOX[i], ROW[i], 9 + COL[i]].filter(u => game.done(u, store.check)), over = game.solved;
    if (!wrong) sound.press();
    land(i, () => { if (wrong) { sound.wrong(); if (store.sound) navigator.vibrate?.(35); } else { sound.set(d); if (over) return; if (full.length) { full[0] > 17 ? sound.box() : sound.line(); } } });
    draw({ from: i }); saveGame(); tell(wrong ? `${d} is wrong here` : over ? '' : full.length ? 'Finished: ' + full.map(u => u > 17 ? 'box' : u > 8 ? 'column' : 'row').join(', ') : '');
    if (over) { finish(i); return; }
    if (full.length) scene?.wave([...new Set(full.flatMap(u => UNITS[u]))], i);
    if (game.full) say(store.check ? 'Almost! Change the red numbers.' : 'Not quite. Some numbers are not right yet.', 8);
  };
  const erase = () => {
    if (!playing() || hint) return; scene?.pressKey(9);
    if (picked >= 0 && game.open(picked, store.check) && game.erase(picked)) { sound.erase(); draw(); saveGame(); } else { sound.press(); if (picked >= 0 && !game.open(picked, store.check)) scene?.refuse(picked); }
  };
  const undo = () => { if (!playing() || hint) return; const i = game.undo(); if (i < 0) return; sound.erase(); choose(i); draw(); saveGame(); };
  const toggleNotes = () => { if (!playing() || hint) return; writing = !writing; sound.press(); if (writing) teach('notes', 'Notes are on. Write small numbers for what could fit.', 6); draw(); };

  // ---- Hints: they show where to look and why, and put the number in only at the end ----
  const deck = name => { page.dataset.deck = name; card.hidden = name !== 'hint'; done.hidden = name !== 'done'; };
  const askHint = () => {
    if (!playing() || hint) return; sound.hint(); hush(); game.hints++;
    const wrong = game.cells.findIndex((_, i) => game.wrong(i) && (i === picked || !game.wrong(picked)));
    hint = wrong >= 0 ? { wrong } : { wrong: -1, steps: S.explain(game.cells, picked), at: 0 };
    if (!hint.steps && wrong < 0) { hint = null; return; }
    deck('hint'); readHint(); saveGame(); cardNext.focus({ preventScroll: true });
  };
  const readHint = () => {
    const at = hint.at, last = hint.wrong >= 0 || at === hint.steps.length - 1, d = hint.wrong >= 0 ? game.cells[hint.wrong] : hint.steps[hint.steps.length - 1].place[1];
    const [name, text] = hint.wrong >= 0 ? ['Look again', `This ${d} is not right. Take it out, and the rest gets easier.`] : S.describe(hint.steps[at], at > 0);
    write(card.querySelector('h2'), name); write(card.querySelector('p'), text); write(card.querySelector('header span'), hint.wrong < 0 && hint.steps.length > 1 ? `${at + 1} of ${hint.steps.length}` : '');
    write(cardNext, hint.wrong >= 0 ? 'Take it out' : last ? `Put in the ${d}` : 'Next'); cardBack.hidden = !at; draw();
  };
  const closeHint = () => { hint = null; deck('keys'); draw(); };
  const nextHint = () => {
    if (hint.wrong >= 0) { const i = hint.wrong; hint = null; deck('keys'); choose(i); game.erase(i); sound.erase(); draw(); saveGame(); focusOn(i); return; }
    if (hint.at < hint.steps.length - 1) { hint.at++; sound.press(); readHint(); return; }
    const [i, d] = hint.steps[hint.at].place; hint = null; deck('keys'); choose(i); place(i, d); if (playing()) focusOn(i);
  };

  // ---- Beginning and ending a game ----
  const begin = async (level, again = false) => {
    const turn = ++session, first = page.dataset.screen === 'menu', from = performance.now(); stopDemo(); prepare(); paused = false; running = false; hint = null; writing = false; choose(-1); landing.clear(); hush();
    const kept = again ? null : Game.load(store.games[level]); game = null; page.dataset.screen = 'play'; deck('keys'); write($('levelName'), NAMES[level]);
    if (scene) { scene.clearRain(); if (scene.flipped) scene.turnOver(40, false); scene.setMood(level, 1.2); scene.go('play', first ? 1.5 : .8); } draw();
    const slow = setTimeout(() => say('Making a new puzzle…', 30), 1100), next = kept || new Game(await fresh(level)); clearTimeout(slow); if (scene && !scene.off && !reduced) await wait(Math.max(0, (first ? 850 : 650) - (performance.now() - from))); if (turn !== session) return;
    hush(); game = next; let n = 0; for (let i = 0; i < 81; i++) if (game.cells[i]) land(i, () => { if (n++ % 2) sound.rain(); });
    draw({ order: i => (ROW[i] + COL[i]) * .03 }); saveGame(); running = true;
    teach('tap', page.dataset.keys === 'yes' ? 'Click an empty square, then a number. The keys 1 to 9 work too.' : 'Tap an empty square, then a number.', 9);
  };
  const finish = async from => {
    const { level, hints, mistakes } = game, secs = Math.floor(game.time), was = store.best[level], best = !hints && (!was || secs < was), turn = session, slow = scene && !scene.off && !reduced; running = false;
    store.solved[level] = (store.solved[level] || 0) + 1; if (best) store.best[level] = secs; delete store.games[level]; keep();
    write($('doneTime'), `${NAMES[level]} in ${time(secs)}`); write($('doneMore'), `${many(mistakes, 'mistake')}, ${many(hints, 'hint').replace('No', 'no')}\n${best ? 'Your best time so far' : store.best[level] ? 'Best time ' + time(store.best[level]) : 'Solve one without hints to set a best time'}`);
    choose(-1); if (slow) await wait(420); if (turn !== session) return; deck('none'); sound.solved(); draw(); scene?.turnOver(from, true); scene?.rain(); await wait(slow ? 1500 : 600); if (turn !== session) return;
    deck('done'); draw(); $('doneNext').focus({ preventScroll: true });
  };

  // ---- Pause, how to play, and the first screen ----
  const others = () => [$('menu'), play, board, pad], open = what => {
    sheet.dataset.for = what; page.dataset.sheet = ''; sheet.setAttribute('aria-labelledby', what === 'pause' ? 'pauseTitle' : 'helpTitle'); $('another').textContent = 'New puzzle'; $('check').checked = store.check; $('soundSwitch').checked = store.sound; sheet.hidden = false; sheet.scrollTop = 0;
    for (const el of others()) el.inert = true; (what === 'pause' ? $('resume') : $('sheetClose')).focus({ preventScroll: true });
  };
  const close = () => { sheet.hidden = true; delete page.dataset.sheet; for (const el of others()) el.inert = false; };
  const pause = () => { if (!playing()) return; if (hint) closeHint(); sound.press(); paused = true; hush(); saveGame(); scene?.go('rest', .7); draw(); open('pause'); };
  const resume = () => { if (!paused) return; close(); paused = false; sound.press(); scene?.go('play', .6); draw({ order: i => (ROW[i] + COL[i]) * .012 }); $('pauseButton').focus({ preventScroll: true }); };
  const another = () => { if (game.past.length && $('another').textContent === 'New puzzle') { $('another').textContent = 'Leave this one?'; return; } const { level } = game; close(); begin(level, true); };
  const menu = () => {
    session++; if (!sheet.hidden) close(); saveGame(); const level = game?.level; game = null; running = paused = false; hint = null; choose(-1); deck('keys'); page.dataset.screen = 'menu'; hush(); landing.clear();
    if (scene) { scene.clearRain(); if (scene.flipped) scene.turnOver(40, false); scene.go('menu', 1.3); } describe(); startDemo(); page.querySelector(`[data-level="${level || 'easy'}"]`).focus({ preventScroll: true });
  };
  const CLUES = { easy: 40, medium: 30, hard: 25 };
  const describe = () => { for (const level of LEVELS) { const b = page.querySelector(`[data-level="${level}"] span`), g = store.games[level], n = store.solved[level], best = store.best[level]; write(b, g ? `Continue at ${time(g.time)}` : n ? `${n} solved${best ? ', best time ' + time(best) : ''}` : `About ${CLUES[level]} numbers to start with`); } };

  // On the first screen the board plays by itself.
  const SAMPLES = ['530070000600195000098000060800060003400803001700020006060000280000419005000080079', '000801000640900801080040500400007900830209067007100003003060070902003016000705000'];
  let demoRun = 0; const stopDemo = () => { demoRun++; };
  const startDemo = async () => {
    const run = ++demoRun, still = () => run !== demoRun; if (!scene || scene.off) return;
    for (let round = 0; ; round++) {
      const puzzle = [...SAMPLES[round % SAMPLES.length]].map(Number), { answer } = S.search(puzzle), cells = puzzle.slice(); if (round === 0) for (let k = 0; k < (reduced ? 24 : 20); k++) { const s = S.explain(cells), [i, d] = s[s.length - 1].place; cells[i] = d; }
      const show = how => { const v = blank(); for (let i = 0; i < 81; i++) { v.digits[i] = cells[i]; v.kinds[i] = !cells[i] ? '' : puzzle[i] ? 'given' : 'mine'; } v.blooms = v.blooms.map((_, b) => UNITS[18 + b].every(i => cells[i] === answer[i])); scene.show(v, how); scene.showKeys({ left: new Array(10).fill(9), small: false, up: false }); };
      show({ instant: round === 0 && !scene.squares.some(s => s.d), order: i => (ROW[i] + COL[i]) * .03 }); if (reduced) return; await wait(1500); let last = 40;
      while (cells.includes(0)) { if (still()) return; if (document.hidden || !sheet.hidden) { await wait(500); continue; } const s = S.explain(cells); [last] = s[s.length - 1].place; cells[last] = answer[last]; show(); await wait(980); }
      if (still()) return; await wait(500); if (still()) return; scene.turnOver(last, true); await wait(6500); if (still()) return; scene.turnOver(last, false); await wait(900); if (still()) return;
    }
  };

  // ---- Where everything goes on the screen ----
  const arrange = () => {
    const w = page.clientWidth, h = page.clientHeight; if (!w || !h) return; const tall = Math.min(w, h - 270) > Math.min(h, w - 290); page.dataset.shape = tall ? 'tall' : 'wide';        // whichever leaves more room for the board
    const css = getComputedStyle(play), W = w - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight), H = h - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom), set = (k, v) => page.style.setProperty('--' + k, Math.round(v * 10) / 10 + 'px');
    const small = tall ? H < 620 : H < 500; page.dataset.size = small ? 'small' : 'large'; const bar = small ? 42 : 50, tool = small ? 42 : 52, gap = small ? 7 : 12, talk = tall ? small ? 38 : 48 : small ? 42 : 64, least = small ? 42 : 52; let side, key;
    if (tall) {
      side = Math.min(w - 6, W + 18, H - bar - tool - 2 * least - talk - 3 * gap); const rest = H - bar - side - tool - talk - 3 * gap; key = clamp(rest / 2, least, Math.min(W / 5, 96)); set('drop', Math.max(0, rest - 2 * key) * .3);
    } else {
      const between = clamp(w * .032, 14, 64); side = Math.min(H, W - between - (small ? 226 : 290)); const panel = clamp(W - side - between, 200, 450), air = Math.max(0, (H - 490) / 2); set('between', between); set('panel', panel); set('air', air);
      key = clamp((H - 2 * air - bar - tool - talk - 3 * gap) / 2, 38, Math.min(panel / 5, 90));
    }
    set('board', side); set('bar', bar); set('tool', tool); set('gap', gap); set('key', key);
    const box = id => { const r = $(id).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, room = box('boardRoom'), keyRoom = box('padRoom'); padSize = [keyRoom.w, keyRoom.h]; pad.style.width = keyRoom.w + 'px'; pad.style.height = keyRoom.h + 'px';
    if (!scene || scene.off) { const k = room.w / 972; board.style.transform = `translate(${room.x + 26 * k}px, ${room.y + 26 * k}px) scale(${k})`; pad.style.transform = `translate(${keyRoom.x}px, ${keyRoom.y}px)`; return; }
    scene.arrange(tall
      ? { w, h, board: room, pad: keyRoom, tilt: .16, rim: small || w < 600 ? .34 : .5, stage: { x: -w * .1, y: h * .15, w: w * 1.38, h: h * .47, tilt: .92, turn: -.5 }, props: { bowl: [-9, -7], lamps: [[-6.6, -6.2], [6.3, -6.5]], flowers: [-6.4, 4.8], loose: [[3, 7.2, -3, -.7, '#b1321d']], tidy: true } }
      : { w, h, board: room, pad: keyRoom, tilt: small ? .2 : .3, rim: small ? .38 : .6, stage: { x: w * .37, y: -h * .01, w: w * .7, h: h * .98, tilt: .86, turn: -.52 }, props: { bowl: [-3.4, -8.3], lamps: [small ? [-6, 6.4] : [-7.4, 3], [6.9, -6.4]], flowers: small ? [-9, 9] : [-6.2, 6.6], loose: small ? [[3, .8, 7.6, -.6, '#b1321d']] : [[7, -3.2, 7.4, .5, '#1d44a8'], [3, .4, 7.9, -.6, '#b1321d'], [5, 7.5, -3, .3, '#2f8a58']] } });
  };
  const pin = () => { if (page.dataset.screen === 'menu') return; board.style.transform = Scene.pin(920, 920, scene.boardQuad()); pad.style.transform = Scene.pin(padSize[0], padSize[1], scene.padQuad()); };

  // ---- Fingers, mouse and keys ----
  // The board and the keys answer at the first touch, not when the finger leaves. The click that ends such a touch does nothing more, wherever it lands:
  // a button may just have appeared under the finger. A click without a touch before it comes from the keyboard or a screen reader.
  let held = null; addEventListener('pointerdown', () => { held = null; }, true); addEventListener('click', e => { if (held) { held = null; e.stopPropagation(); e.preventDefault(); } }, true);
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { const was = held; setTimeout(() => { if (held === was) held = null; }, 350); });
  const onPress = (el, act) => { el.addEventListener('pointerdown', e => { const b = e.button ? null : e.target.closest('button'); if (b) { held = {}; act(b); } }); el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) act(b); }); };
  onPress(board, b => pick(+b.dataset.i)); onPress(pad, b => { +b.dataset.key ? enter(+b.dataset.key) : erase(); });
  const click = (id, act) => $(id).addEventListener('click', act);
  click('undo', undo); click('notes', toggleNotes); click('hint', askHint); click('cardNext', () => hint && nextHint()); click('cardBack', () => { hint.at--; sound.press(); readHint(); if (!hint.at) cardNext.focus({ preventScroll: true }); }); click('cardClose', closeHint);
  click('pauseButton', pause); click('resume', resume); click('another', another); click('levelsButton', menu); click('allNotes', () => { game.allNotes(); saveGame(); resume(); }); click('doneMenu', menu); click('doneNext', () => begin(game.level, true)); click('howButton', () => { sound.press(); open('how'); }); click('sheetClose', () => { close(); $('howButton').focus({ preventScroll: true }); });
  const setSound = on => { store.sound = sound.on = on; keep(); $('soundSwitch').checked = on; for (const b of page.querySelectorAll('.sound')) { b.setAttribute('aria-pressed', on); b.querySelector('use').setAttribute('href', on ? '#i-sound' : '#i-mute'); } if (on) sound.press(); };
  for (const b of page.querySelectorAll('.sound')) b.addEventListener('click', () => setSound(!store.sound)); $('soundSwitch').addEventListener('change', e => setSound(e.target.checked));
  $('check').addEventListener('change', e => { store.check = e.target.checked; keep(); draw(); });
  for (const b of $('levels').children) { const { level } = b.dataset, shine = () => { if (page.dataset.screen === 'menu') scene?.setMood(level, .9); }; b.addEventListener('click', () => { sound.press(); begin(level); }); b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') shine(); }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) shine(); }); }
  page.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && scene) { const on = page.dataset.screen === 'menu'; scene.look(on ? (e.clientX / innerWidth - .5) * -.09 : 0, on ? (e.clientY / innerHeight - .5) * -.05 : 0); } });
  for (const [el, name] of [[board, 'i'], [pad, 'key']]) for (const move of ['pointerover', 'pointerleave']) el.addEventListener(move, e => { const b = move === 'pointerover' && e.pointerType === 'mouse' ? e.target.closest('button') : null, k = b ? +b.dataset[name] : -1; scene?.hover(name === 'i' ? k : -1, name === 'i' || !b ? -1 : (k + 9) % 10); });
  addEventListener('contextmenu', e => { if (e.target.closest('#board, #pad')) e.preventDefault(); });

  addEventListener('keydown', e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) { if (k === 'z' && !e.altKey) { e.preventDefault(); undo(); } return; }
    if (!sheet.hidden) { if (k === 'Escape' || (k === 'p' && paused)) { e.preventDefault(); paused ? resume() : $('sheetClose').click(); } return; }
    if (k === 'm') { setSound(!store.sound); return; }
    if (!playing()) return;
    if (hint) { if (k === 'Escape') { e.preventDefault(); closeHint(); return; } if (!k.startsWith('Arrow') && k !== 'p') return; }
    const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k], d = /^[1-9]$/.test(k) ? +k : +(/^Digit([1-9])$/.exec(e.code) || [])[1];
    if (move || d) scene?.hover(-1, -1);                          // whoever plays with the keys needs no light under the mouse
    if (move) { e.preventDefault(); pick(picked < 0 ? 40 : (ROW[picked] + move[0] + 9) % 9 * 9 + (COL[picked] + move[1] + 9) % 9, true); }
    else if (d) { e.preventDefault(); if (!e.repeat) enter(d, writing !== (e.shiftKey && !/^[1-9]$/.test(k))); }
    else if (k === 'Backspace' || k === 'Delete' || k === '0') { e.preventDefault(); erase(); }
    else if (k === 'z' || k === 'u') undo(); else if (k === 'n') toggleNotes(); else if (k === 'h') askHint(); else if (k === 'p' || k === 'Escape') { e.preventDefault(); pause(); }
  });

  // ---- Clock ----
  let then = performance.now(), kept = 0;
  setInterval(() => { const now = performance.now(), dt = (now - then) / 1000; then = now; if (!playing() || document.hidden) return; game.time += Math.min(dt, 1); write($('clock'), time(game.time)); if (now - kept > 10000) { kept = now; saveGame(); } }, 250);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); }); addEventListener('pagehide', saveGame);

  // ---- Start ----
  page.dataset.keys = matchMedia('(hover: hover) and (pointer: fine)').matches ? 'yes' : 'no';
  try { scene = new Scene($('view'), { reduced }); } catch (e) { scene = null; }
  if (scene) {
    scene.onAim = pin; scene.onLand = i => { const act = landing.get(i); landing.delete(i); act?.(); };
    $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); stopDemo(); scene.off = true; page.dataset.flat = ''; for (const act of landing.values()) act(); landing.clear(); arrange(); draw(); });
    $('view').addEventListener('webglcontextrestored', () => { scene.off = false; delete page.dataset.flat; scene.bake(); arrange(); draw({ instant: true }); if (page.dataset.screen === 'menu') startDemo(); });
    const hour = new Date().getHours(); scene.setMood(hour > 4 && hour < 15 ? 'easy' : hour > 14 && hour < 19 ? 'medium' : 'hard', 0); scene.goal = 'menu';        // the light of the player's own time of day
  } else page.dataset.flat = '';
  for (const b of page.querySelectorAll('.sound')) { b.setAttribute('aria-pressed', store.sound); b.querySelector('use').setAttribute('href', store.sound ? '#i-sound' : '#i-mute'); }
  arrange(); addEventListener('resize', () => { arrange(); if (page.dataset.screen === 'play') draw(); }); describe(); draw({ instant: true }); startDemo(); setTimeout(prepare, 1200);
  // Not used by the game: a way in for tests and for the browser's console.
  SM.page = { store, scene, sound, get game() { return game; }, get hint() { return hint; }, get picked() { return picked; }, begin, menu };
})();
