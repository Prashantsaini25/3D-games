/* The game itself: who plays, whose turn it is, what a click on the board means, and moving between the menu, the 2D and the 3D board. */
{
  const { rules: R, ui, opponent } = BC, { $ } = ui, { other } = R;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, page = $('game'), stage = $('stage'), pause = ms => new Promise(done => setTimeout(done, ms));

  // ---- What is remembered between visits ----
  const KEY = 'blue-city-chess', store = { players: 'one', rating: 800, side: 'w', view: '3d', turning: 'still', sound: true, record: {}, saved: null, taught: false };
  const CHOICES = { players: ['one', 'two'], side: ['w', 'b', 'any'], view: ['3d', '2d'], turning: ['still', 'turn'] };
  const recall = kept => {                          // takes over what makes sense, and leaves the rest as it is
    for (const k in CHOICES) if (CHOICES[k].includes(kept[k])) store[k] = kept[k];
    store.rating = opponent.levelFor(+kept.rating).rating; store.sound = kept.sound !== false; store.taught = kept.taught === true;
    for (const { rating } of opponent.LEVELS) { const t = Object(Object(kept.record)[rating]), count = k => Math.max(0, Math.floor(+t[k]) || 0); if (count('won') + count('lost') + count('drawn')) store.record[rating] = { won: count('won'), lost: count('lost'), drawn: count('drawn') }; }
    const g = Object(kept.saved), trial = new R.Game(), one = g.players === 'one';
    if (typeof g.line === 'string' && g.line.split(' ').every(u => trial.playUci(u)) && !trial.result && (!one || opponent.levelFor(g.rating).rating === g.rating)) store.saved = { players: one ? 'one' : 'two', rating: one ? g.rating : null, me: g.me === 'b' ? 'b' : 'w', line: g.line, helped: !!g.helped };
  };
  try { recall(Object(JSON.parse(localStorage.getItem(KEY)))); } catch (e) { /* nothing saved, or saving is not allowed */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* play on without saving */ } };

  const sound = new BC.Sound(store.sound), engine = new opponent.Engine(), flat = new BC.Flat($('flat'), { reduced });
  let scene = null, view = '2d';                    // view is the board on show; store.view the one that was asked for
  let game = new R.Game(), rival = null, me = 'w';  // rival: the computer's rating, or null when two people play
  let look = null;                                  // looking back: how many half-moves are shown, or null for the game as it stands
  let card = '';                                    // the card with the result: '' before the end, then 'open', and 'closed' once it is put away
  let chosen = -1, cursor = 4, keys = false, thinking = false, asking = false, helped = false, teach = false, turnId = 0, over = -1;

  const board = () => view === '3d' ? scene : flat, at = () => look === null ? game.moves.length : look, shown = () => game.positions[at()], facing = () => flat.facing;
  const playing = () => page.dataset.screen === 'play';

  // ---- Showing the state of the game ----
  const marks = (landed = true) => {
    const p = shown(), n = at(), goals = new Map();
    if (chosen >= 0) for (const m of game.legal) if (m.from === chosen) goals.set(m.to, { to: m.to, takes: !!m.captured });
    board().marks({ last: game.moves[n - 1], selected: chosen, targets: [...goals.values()], check: landed && R.inCheck(p) ? p.board.indexOf(R.pieceFor(p.turn, 'k')) : -1, cursor: over >= 0 ? over : keys ? cursor : -1 });
  };
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, HOW = { checkmate: 'Checkmate', stalemate: 'Stalemate: no legal move left', repetition: 'The same position came up three times', fifty: 'Fifty moves without a capture or a pawn move', material: 'Neither side has enough pieces left to give mate', agreed: 'Agreed by both players' };
  const panel = () => {
    const p = shown(), taken = BC.boards.captured(game.moves, at()), live = look === null, r = game.result, open = live && card === 'open';
    page.dataset.card = open ? 'open' : ''; $('result').hidden = !open;
    $('back').hidden = live && card !== 'closed';
    const edge = p.board.reduce((n, q) => q ? n + VALUE[q.toLowerCase()] * (R.colorOf(q) === 'w' ? 1 : -1) : n, 0);
    for (const [id, c] of [['near', facing()], ['far', other(facing())]]) {
      const computer = rival && c !== me, turn = live && !r && game.turn === c;
      const status = r ? r.winner === c ? 'Won' : r.winner ? '' : 'Draw' : !turn || computer && !thinking ? '' : computer ? 'Thinking' : game.check ? 'Check' : rival ? 'Your move' : 'To move';
      ui.plate(id, { name: computer ? `Computer, ${rival}` : rival ? 'You' : c === 'w' ? 'White' : 'Black', face: R.pieceFor(c, computer ? ui.RIVALS[rival][0] : 'k'), taken: taken[other(c)], ahead: c === 'w' ? edge : -edge, turn, status });
    }
    ui.moves(game.sans, at(), `${rival && me === 'b' ? 'The computer starts.' : rival ? 'You start.' : 'White starts.'}${teach ? ` Drag a piece, or pick it and then a marked square.${view === '3d' ? ' Drag beside the board to look around it.' : ''}` : ''}`);
    $('undoBtn').disabled = !canUndo();
    $('resignBtn').disabled = $('drawBtn').disabled = !!r || !game.moves.length;
    $('back').firstChild.textContent = live ? r ? !r.winner ? 'Draw' : rival ? r.winner === me ? 'You won' : 'The computer won' : `${r.winner === 'w' ? 'White' : 'Black'} won` : '' : at() ? `After move ${Math.ceil(at() / 2)}` : 'The start';
    $('back').lastChild.textContent = live ? 'Play again' : 'Back to the game';
  };
  /* Brings the board on show up to date. With `move`, that move is played out on it. */
  const show = async ({ move, instant } = {}) => {
    const taken = BC.boards.captured(game.moves, at()), b = board(), landed = () => { if (move) sound.play(game.check ? 'check' : move.castle ? 'castle' : move.captured ? 'take' : 'move'); marks(); };
    marks(!move); panel();
    if (move && move.promotion && !instant) {
      // First the pawn arrives, then it is exchanged.
      const p = { ...shown(), board: shown().board.slice() };
      p.board[move.to] = move.piece;
      await new Promise(done => b.arrange(p, taken, { move, onLand: () => { landed(); done(); } }));
      if (b !== board() || shown() !== game.pos || game.last !== move) return;
      return b.arrange(shown(), taken, {});
    }
    return b.arrange(shown(), taken, { move, instant, onLand: move && landed });
  };

  // ---- Playing ----
  const save = () => { store.saved = game.result || !game.moves.length ? null : { players: rival ? 'one' : 'two', rating: rival, me, line: game.line(), helped }; keep(); };
  const mine = s => s >= 0 && playing() && look === null && !game.result && !asking && !!game.pos.board[s] && R.colorOf(game.pos.board[s]) === game.turn && (!rival || game.turn === me);
  const goal = s => chosen >= 0 && game.legal.some(m => m.from === chosen && m.to === s);
  const choose = s => { if (s !== chosen && s >= 0) sound.play('lift'); chosen = s; marks(); };

  const play = move => {
    chosen = over = -1; look = null;
    game.play(move);
    save();
    show({ move });
    const who = move.piece < 'a' ? 'White' : 'Black';
    ui.say(`${who}: ${spoken(move)}${game.result ? '' : game.check ? ', check' : ''}.`);
    next();
  };
  const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const spoken = m => m.castle ? `castles ${m.castle === 'k' ? 'king' : 'queen'} side` : `${NAMES[m.piece.toLowerCase()]} from ${R.nameOf(m.from)} ${m.captured ? `takes ${NAMES[m.captured.toLowerCase()]} on` : 'to'} ${R.nameOf(m.to)}${m.promotion ? ` and becomes a ${NAMES[m.promotion]}` : ''}`;

  const go = async (from, to) => {
    const ways = game.legal.filter(m => m.from === from && m.to === to), g = game;
    if (!ways.length) return false;
    let move = ways[0];
    if (ways.length > 1) {
      asking = true;
      const kind = await ui.promote(game.turn, board().screenOf(to));
      asking = false;
      if (g !== game) return true;
      if (!kind) { board().release(from, true); choose(-1); return true; }
      move = ways.find(m => m.promotion === kind);
    }
    board().release(from);
    play(move);
    return true;
  };

  /* What happens after a move: the end, the computer's answer, or the next player's turn. */
  const next = () => {
    const id = ++turnId;
    if (game.result) { const first = record(); setTimeout(() => { if (id === turnId && playing()) finish(first); }, 750); return; }
    if (rival) { if (game.turn !== me) reply(); return; }
    if (store.turning === 'turn') setTimeout(() => { if (id === turnId && playing() && look === null) face(game.turn); }, 520);
  };
  const reply = async () => {
    const id = turnId, begun = performance.now();
    thinking = true; panel();
    let text;
    try { text = await engine.think(game, opponent.levelFor(rival)); } catch (e) {
      if (id !== turnId) return;
      thinking = false;
      console.warn('The engine did not start:', e.message);
      $('notice').firstChild.textContent = 'The computer opponent could not start. Two-player games still work.';
      $('notice').hidden = false; panel();
      return;
    }
    await pause(Math.max(0, 480 + Math.random() * 520 - (performance.now() - begun)));
    if (id !== turnId) return;
    thinking = false;
    const move = game.legal.find(m => R.uci(m) === text);
    if (look !== null) { look = null; await show({ instant: true }); }
    if (move) play(move);
  };
  const halt = () => { turnId++; engine.cancel(); thinking = false; $('notice').hidden = true; };

  /* The end of a game goes into the record at once, even if nobody waits to see the result. Says whether it is a first win. */
  const record = () => {
    const { winner } = game.result, end = winner === me ? 'won' : winner ? 'lost' : 'drawn';
    let first = false;
    if (rival && !helped) {
      const tally = store.record[rival] || (store.record[rival] = { won: 0, lost: 0, drawn: 0 });
      first = end === 'won' && !tally.won;
      tally[end]++;
    }
    store.saved = null; keep();
    return first;
  };
  const finish = first => {
    const { winner, how } = game.result, count = Math.ceil(game.moves.length / 2), moves = `${count} ${count === 1 ? 'move' : 'moves'}`;
    let title, text, step = 0;
    if (rival) {
      const end = winner === me ? 'won' : winner ? 'lost' : 'drawn';
      title = { won: 'You won', lost: how === 'resigned' ? 'You resigned' : 'Checkmate', drawn: 'A draw' }[end];
      text = { won: `Checkmate in ${moves}. ${first ? `That is your first win against the ${rival}.` : `You beat the ${rival}.`}`, lost: how === 'resigned' ? `The ${rival} takes this one after ${moves}.` : `The ${rival} got your king in ${moves}.`, drawn: `${HOW[how]}.` }[end];
      if (helped) text += ' You took moves back, so it is not added to your record.';
      step = end === 'won' ? 200 : end === 'lost' ? -200 : 0;
      sound.play(end);
      if (end === 'won' && !reduced) ui.petals();
    } else {
      title = winner ? `${winner === 'w' ? 'White' : 'Black'} wins` : 'A draw';
      text = winner ? how === 'resigned' ? `${winner === 'w' ? 'Black' : 'White'} resigned after ${moves}.` : `Checkmate in ${moves}.` : `${HOW[how]}.`;
      sound.play(winner ? 'won' : 'drawn');
      if (winner && !reduced) ui.petals();
    }
    const to = rival && step && ui.RIVALS[rival + step] ? rival + step : 0;
    $('nextBtn').dataset.rating = to;
    ui.result(title, text, to ? `Try the ${to}` : '');
    card = 'open'; panel();
    if (look === null) $('againBtn').focus({ preventScroll: true });
    ui.say(`${title}. ${text}`);
  };

  const canUndo = () => !game.result && look === null && game.moves.length > (rival && me === 'b' ? 1 : 0) && !asking;
  const undo = () => {
    if (!canUndo()) return;
    halt();
    game.undo();
    if (rival) { helped = true; if (game.turn !== me) game.undo(); }
    chosen = -1;
    save(); show(); sound.play('move');
    ui.say('Move taken back.');
    if (!rival && store.turning === 'turn') face(game.turn);
    if (rival && game.turn !== me) next();
  };
  const settle = result => { halt(); chosen = -1; look = null; game.settle(result); show(); finish(record()); };

  const face = color => { flat.face(color); if (scene) { if (view === '3d') { scene.settleView(); if (color === scene.facing) scene.fly('play', 500); else scene.face(color); } else scene.facing = color; } marks(); panel(); };
  const lookAt = ply => {
    if (asking || ply < 0 || ply > game.moves.length) return;
    chosen = over = -1; look = ply === game.moves.length ? null : ply;
    show(); if (ply) ui.say(game.sans[ply - 1]);
  };

  // ---- Screens ----
  const start = saved => {
    halt();
    const one = (saved || store).players === 'one';
    rival = one ? (saved || store).rating : null;
    me = saved ? saved.me : store.side === 'any' ? Math.random() < .5 ? 'w' : 'b' : store.side;
    helped = !!(saved && saved.helped);
    teach = !store.taught; store.taught = true;       // how to move is explained once, in the very first game; after that the ? in the menu has it
    game = new R.Game(); look = null; chosen = over = -1; keys = false; cursor = 12;
    if (saved) saved.line.split(' ').every(u => game.playUci(u));
    page.dataset.screen = 'play'; page.dataset.players = one ? 'one' : 'two';
    page.dataset.window = 'open';
    card = ''; ui.shower = null;
    const color = rival ? me : store.turning === 'turn' ? game.turn : 'w';
    flat.face(color);
    layout();
    if (scene) { scene.facing = color; scene.settleView(); if (view === '3d') scene.fly('play', 1300); }
    show({ instant: view === '2d' });
    if (rival) engine.fresh().catch(() => {});
    stage.focus({ preventScroll: true });
    save(); next();
  };
  const menu = () => {
    halt(); save();
    card = ''; ui.shower = null;
    game = new R.Game(); look = null; chosen = over = -1; keys = false;
    page.dataset.screen = 'menu';
    fill(); flat.face('w');
    if (scene) scene.facing = 'w';
    page.dataset.window = view === '3d' ? 'shut' : 'open';
    layout();
    if (view === '3d') scene.fly('menu', 1300);
    show({ instant: view === '2d' });
    $('playBtn').focus({ preventScroll: true });
  };
  const fill = () => {
    page.dataset.players = store.players;
    for (const name of ['players', 'side', 'view', 'turning']) ui.choose(name, store[name]);
    ui.rating(store.rating, store.record);
    const s = store.saved, b = $('resumeBtn');
    b.hidden = !s;
    if (s) b.textContent = `Continue ${s.players === 'one' ? `against the ${s.rating}` : 'for two players'}, move ${Math.floor(s.line.split(' ').length / 2) + 1}`;
  };

  /* From one board to the other: the set folds down into the flat pieces as the camera rises, and the reverse. */
  let switching = null;
  const setView = to => {
    if (!scene) to = '2d';
    store.view = to; keep(); ui.choose('view', to);
    return switching || (switching = change().finally(() => { switching = null; if (store.view !== view) setView(store.view); }));
  };
  const change = async () => {
    const to = store.view, home = playing() ? 'play' : 'menu';
    if (to === view) return;
    chosen = over = -1; marks();
    if (to === '2d') {
      page.dataset.window = 'open';
      await Promise.all([scene.fly('above', 950), scene.folding(1, 950)]);
      view = '2d'; show({ instant: true });
      page.dataset.view = '2d';
      await pause(300);
      scene.run(false);
    } else {
      view = '3d'; scene.facing = facing(); scene.settleView();
      scene.arrange(shown(), BC.boards.captured(game.moves, at()), { instant: true }); marks(); panel();
      scene.mode = 'above'; scene.aim(scene.goal('above')); scene.fold(1); scene.run(true);
      page.dataset.view = '3d';
      await pause(reduced ? 0 : 240);
      if (!playing()) page.dataset.window = 'shut';
      await Promise.all([scene.fly(playing() ? 'play' : home, 1050), scene.folding(0, 950)]);
    }
  };

  const layout = () => {
    const { clientWidth: w, clientHeight: h } = stage;
    if (!w || !h) return;
    const size = Math.floor(Math.min(w - 16, h - 16) / 1.05 / 8) * 8;
    stage.style.setProperty('--flat', size + 'px');
    ui.window(w, h); ui.climb(store.rating); ui.follow();
    if (scene) { scene.flatSize = size; const gap = playing() ? 8 : 0; scene.resize(w, h, { left: gap, right: gap, top: gap, bottom: gap }); }
  };

  // ---- Pointer: click a piece and then a square, or drag it; beside the board, turn the view ----
  const touching = new Map();
  let grab = null, spread = 0;
  const under = (x, y) => { for (const s of board().pick(x, y)) if (goal(s) || mine(s)) return s; return -1; };
  stage.addEventListener('pointerdown', e => {
    if (!playing() || switching || e.button > 0 || e.target.closest('#promote')) return;
    touching.set(e.pointerId, [e.clientX, e.clientY]);
    keys = false;
    if (touching.size === 2) { if (grab && grab.held) board().release(grab.from, true); grab = { kind: 'pinch' }; spread = 0; return; }
    stage.setPointerCapture(e.pointerId);
    const s = under(e.clientX, e.clientY);
    grab = { x: e.clientX, y: e.clientY, lift: e.pointerType === 'touch' ? 30 : 0, slack: e.pointerType === 'touch' ? 9 : 5 };
    if (s >= 0 && goal(s)) Object.assign(grab, { kind: 'goal', to: s });
    else if (s >= 0) { Object.assign(grab, { kind: 'piece', from: s, again: chosen === s }); choose(s); } else grab.kind = 'view';
  });
  let hover = 0;
  stage.addEventListener('pointermove', e => {
    if (!playing()) return;
    if (!grab) { if (e.pointerType === 'mouse' && !hover) hover = requestAnimationFrame(() => { hover = 0; stage.style.cursor = !playing() || switching ? '' : under(e.clientX, e.clientY) >= 0 ? 'pointer' : view === '3d' ? 'grab' : ''; }); return; }
    const was = touching.get(e.pointerId), now = [e.clientX, e.clientY];
    if (!was) return;
    touching.set(e.pointerId, now);
    if (grab.kind === 'pinch') { if (touching.size < 2 || view !== '3d') return; const [a, b] = [...touching.values()], far = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) scene.dolly(spread / far); spread = far; return; }
    if (!grab.moved && Math.hypot(now[0] - grab.x, now[1] - grab.y) < grab.slack) return;
    grab.moved = true;
    if (grab.kind === 'piece' && mine(grab.from)) {
      grab.held = true; stage.style.cursor = 'grabbing';
      const s = board().hold(grab.from, now[0], now[1] - grab.lift), on = goal(s) ? s : -1;
      if (on !== over) { over = on; marks(); }
    } else if (view === '3d') { stage.style.cursor = 'grabbing'; scene.drag(now[0] - was[0], now[1] - was[1]); }
  });
  const lift = e => {
    if (!touching.delete(e.pointerId) || !grab) return;
    const g = grab;
    if (g.kind === 'pinch') { if (!touching.size) grab = null; return; }
    grab = null; stage.style.cursor = '';
    if (g.held) {
      const to = over; over = -1;
      if (e.type === 'pointerup' && to >= 0 && mine(g.from)) go(g.from, to); else { board().release(g.from, true); marks(); }
    } else if (e.type !== 'pointerup' || g.moved) return;
    else if (g.kind === 'goal') { if (goal(g.to)) go(chosen, g.to); } else if (g.kind === 'view' || g.again) choose(-1);
  };
  stage.addEventListener('pointerup', lift);
  stage.addEventListener('pointercancel', lift);
  stage.addEventListener('wheel', e => { if (playing() && view === '3d') { e.preventDefault(); scene.dolly(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022)); } }, { passive: false });

  // ---- Keyboard ----
  stage.addEventListener('keydown', e => {
    if (!playing() || e.target !== stage) return;
    const way = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], side = facing() === 'w' ? 1 : -1;
    if (way) {
      const f = (cursor & 7) + way[0] * side, r = (cursor >> 3) + way[1] * side;
      if (keys && f >= 0 && f < 8 && r >= 0 && r < 8) cursor = r * 8 + f;
      const p = shown().board[cursor];
      ui.say(`${R.nameOf(cursor)}, ${p ? `${R.colorOf(p) === 'w' ? 'white' : 'black'} ${NAMES[p.toLowerCase()]}` : 'empty'}${goal(cursor) ? ', can move here' : ''}`);
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (goal(cursor)) go(chosen, cursor); else choose(mine(cursor) && cursor !== chosen ? cursor : -1);
    } else if (e.key === 'Escape') choose(-1); else return;
    e.preventDefault(); keys = true; marks();
  });
  stage.addEventListener('focus', () => { if (playing() && stage.matches(':focus-visible')) { keys = true; marks(); } });
  stage.addEventListener('blur', () => { if (keys) { keys = false; marks(); } });

  // ---- Buttons ----
  ui.stairs();
  ui.choices((name, value) => {
    sound.play('pick');
    if (name === 'view') return setView(value);
    if (name === 'rating') value = +value;
    store[name] = value; keep(); fill();
    if (store.players === 'one') warm();
  });
  const twice = (button, ask, act) => {
    const label = button.querySelector('span'), rest = label.textContent;
    let timer = 0;
    const calm = () => { clearTimeout(timer); timer = 0; button.classList.remove('sure'); label.textContent = rest; };
    button.addEventListener('click', () => { if (timer) { calm(); act(); } else { button.classList.add('sure'); label.textContent = ask; timer = setTimeout(calm, 3200); } });
    button.addEventListener('blur', () => timer && calm());
  };
  $('playBtn').addEventListener('click', () => { sound.play('move'); start(); });
  $('resumeBtn').addEventListener('click', () => { sound.play('move'); start(store.saved); });
  $('undoBtn').addEventListener('click', undo);
  $('turnBtn').addEventListener('click', () => { if (!switching) face(other(facing())); });
  $('menuBtn').addEventListener('click', () => { if (!switching) menu(); });
  twice($('resignBtn'), 'Sure?', () => settle({ winner: other(rival ? me : game.turn), how: 'resigned' }));
  twice($('drawBtn'), 'Agree?', () => settle({ winner: null, how: 'agreed' }));
  const again = () => { store.players = rival ? 'one' : 'two'; if (rival) store.rating = rival; start(); };
  $('againBtn').addEventListener('click', again);
  $('nextBtn').addEventListener('click', e => { store.rating = +e.target.dataset.rating; store.players = 'one'; start(); });
  $('lookBtn').addEventListener('click', () => { card = 'closed'; panel(); stage.focus({ preventScroll: true }); });
  $('back').lastChild.addEventListener('click', () => { if (look === null) again(); else { lookAt(game.moves.length); stage.focus({ preventScroll: true }); } });
  $('notice').lastChild.addEventListener('click', () => { $('notice').hidden = true; next(); });
  $('moves').addEventListener('click', e => { const b = e.target.closest('button'); if (b) lookAt(+b.dataset.ply); });
  $('moves').addEventListener('keydown', e => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[e.key];
    if (!by) return;
    e.preventDefault(); lookAt(Math.min(game.moves.length, Math.max(1, at() + by)));
    const b = $('moves').querySelector('[aria-current]'); if (b) b.focus({ preventScroll: true });
  });
  $('helpBtn').addEventListener('click', () => $('help').showModal());
  $('help').addEventListener('click', e => { if (e.target === $('help')) $('help').close(); });
  // Opening the sound takes the browser a tenth of a second: done as a button goes down, so that what the click starts runs smoothly.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { if (sound.on) sound.wake(); }, { once: true, capture: true });
  const hush = () => { $('soundBtn').setAttribute('aria-pressed', sound.on); };
  $('soundBtn').addEventListener('click', () => { sound.on = store.sound = !sound.on; keep(); hush(); sound.play('pick'); });

  // ---- Starting up ----
  let warmed = 0;
  const warm = () => { if (!warmed) warmed = setTimeout(() => engine.load().catch(() => { warmed = 0; }), 900); };       // fetch the engine while the menu is being read
  hush(); fill(); ui.wash();
  flat.arrange(game.pos, null, { instant: true });
  page.dataset.view = store.view; page.dataset.window = store.view === '3d' ? 'shut' : 'open';
  layout();
  new ResizeObserver(layout).observe(stage);
  if (document.fonts) document.fonts.ready.then(() => ui.climb(store.rating));
  requestAnimationFrame(() => setTimeout(async () => {
    try {
      if (document.fonts) await document.fonts.load('700 46px Anek').catch(() => {});
      scene = new BC.Scene($('view'), { reduced });
    } catch (e) { scene = null; }
    if (!scene) { for (const b of document.querySelectorAll('[data-set=view][data-value="3d"]')) { b.disabled = true; b.title = '3D graphics are switched off in this browser'; } setView('2d'); page.dataset.view = '2d'; page.dataset.window = 'open'; } else {
      layout();
      const three = store.view === '3d';
      scene.arrange(shown(), BC.boards.captured(game.moves, at()), { instant: true });
      if (three) { view = '3d'; if (playing()) { scene.facing = facing(); scene.settleView(); scene.mode = 'play'; } layout(); marks(); panel(); scene.run(true); }
    }
    if (store.players === 'one') warm();
  }, 0));
}
