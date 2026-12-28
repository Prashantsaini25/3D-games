/* The Sudoku itself: solving, judging how hard a puzzle is, making new puzzles, and explaining the next step.
   Nothing here touches the page. */
(() => {
  const SM = globalThis.SM = globalThis.SM || {};

  // Squares are numbered 0 to 80, row by row. A group of digits is a 9-bit mask: digit d is bit d - 1.
  const ALL = 511, bit = d => 1 << (d - 1);
  const COUNT = new Uint8Array(512), ONE = new Uint8Array(512);   // how many digits a mask holds; the digit of a mask that holds just one
  for (let m = 1; m < 512; m++) COUNT[m] = COUNT[m >> 1] + (m & 1);
  for (let d = 1; d <= 9; d++) ONE[bit(d)] = d;
  const digits = mask => { const out = []; for (let d = 1; d <= 9; d++) if (mask & bit(d)) out.push(d); return out; };

  const ROW = [], COL = [], BOX = [];
  const UNITS = Array.from({ length: 27 }, () => []);             // 0-8 are the rows, 9-17 the columns, 18-26 the boxes
  for (let i = 0; i < 81; i++) {
    ROW[i] = Math.floor(i / 9); COL[i] = i % 9; BOX[i] = 3 * Math.floor(ROW[i] / 3) + Math.floor(COL[i] / 3);
    UNITS[ROW[i]].push(i); UNITS[9 + COL[i]].push(i); UNITS[18 + BOX[i]].push(i);
  }
  const unitsOf = i => [18 + BOX[i], ROW[i], 9 + COL[i]];
  const sees = (a, b) => a !== b && (ROW[a] === ROW[b] || COL[a] === COL[b] || BOX[a] === BOX[b]);
  const PEERS = ROW.map((_, i) => ROW.map((_, j) => j).filter(j => sees(i, j)));

  const NINE = [1, 2, 3, 4, 5, 6, 7, 8, 9], BOXES = NINE.map(k => 17 + k), LINES = Array.from({ length: 18 }, (_, u) => u), BOXES_FIRST = [...BOXES, ...LINES];
  const PLACE = ROW.map((r, i) => [bit(COL[i] + 1), bit(r + 1), bit(r % 3 * 3 + COL[i] % 3 + 1)]);          // where a square stands in its row, column and box, as a mask

  const shuffle = (list, rng) => { for (let k = list.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [list[k], list[j]] = [list[j], list[k]]; } return list; };

  // ---- Solving by trying: finds up to `limit` answers. With an rng it tries the digits in random order. ----
  function search(puzzle, limit = 2, rng = null) {
    const cells = Uint8Array.from(puzzle), used = new Uint16Array(27), open = [];
    for (let i = 0; i < 81; i++) {
      if (!cells[i]) { open.push(i); continue; }
      for (const u of unitsOf(i)) { if (used[u] & bit(cells[i])) return { count: 0, answer: null }; used[u] |= bit(cells[i]); }
    }
    let count = 0, answer = null;
    const go = left => {
      if (!left) { count++; answer = answer || Array.from(cells); return count >= limit; }
      let at = 0, free = 0, few = 10;                             // the square with the fewest choices goes first
      for (let k = 0; k < left && few > 1; k++) {
        const i = open[k], m = ALL & ~(used[ROW[i]] | used[9 + COL[i]] | used[18 + BOX[i]]);
        if (COUNT[m] < few) { few = COUNT[m]; at = k; free = m; }
      }
      const i = open[at], r = ROW[i], c = 9 + COL[i], b = 18 + BOX[i], tries = digits(free);
      open[at] = open[left - 1]; open[left - 1] = i;
      for (const d of rng ? shuffle(tries, rng) : tries) {
        const m = bit(d); cells[i] = d; used[r] |= m; used[c] |= m; used[b] |= m;
        if (go(left - 1)) return true;
        used[r] &= ~m; used[c] &= ~m; used[b] &= ~m;
      }
      cells[i] = 0; return false;
    };
    go(open.length); return { count, answer };
  }

  // ---- Solving as a person does ----
  // A step either puts a number down (place: [square, digit]) or crosses out numbers that can't be right (cuts: [[square, mask], ...]).
  class Logic {
    constructor(cells) {
      this.cells = new Uint8Array(81);
      this.can = new Uint16Array(81).fill(ALL);                   // the digits that can still go in a square
      this.spots = new Uint16Array(270).fill(ALL);                // unit * 10 + digit: the places in the unit where the digit can still go
      this.open = new Uint8Array(27).fill(9);                     // empty squares left in a unit
      this.left = 81;
      for (let i = 0; i < 81; i++) if (cells[i]) this.put(i, cells[i]);
    }
    cross(i, mask) {
      const [r, c, b] = PLACE[i], gone = this.can[i] & mask; this.can[i] &= ~mask;
      for (let d = 1; d <= 9; d++) if (gone & bit(d)) { this.spots[ROW[i] * 10 + d] &= ~r; this.spots[COL[i] * 10 + 90 + d] &= ~c; this.spots[BOX[i] * 10 + 180 + d] &= ~b; }
    }
    put(i, d) { this.cells[i] = d; this.left--; for (const u of unitsOf(i)) this.open[u]--; this.cross(i, ALL); for (const j of PEERS[i]) if (this.can[j] & bit(d)) this.cross(j, bit(d)); }
    apply({ place, cuts }) { if (place) this.put(place[0], place[1]); for (const [i, mask] of cuts) this.cross(i, mask); }
    squares(u, d) { return pick(u, this.spots[u * 10 + d]); }
    cuts(squares, mask) { const out = []; for (const i of squares) if (this.can[i] & mask) out.push([i, this.can[i] & mask]); return out; }
  }
  const pick = (u, places) => UNITS[u].filter((_, k) => places >> k & 1);                    // the squares of a unit at these places
  const others = (u, squares) => UNITS[u].filter(i => !squares.includes(i));

  const lastSquare = (l, units) => { for (const u of units) if (l.open[u] === 1) { const i = UNITS[u].find(i => !l.cells[i]); if (l.can[i]) return { kind: 'last', unit: u, squares: [i], place: [i, ONE[l.can[i]]], cuts: [] }; } };
  const onlyPlace = (l, units, only = -1) => {
    for (const u of units) for (let d = 1; d <= 9; d++) {
      const at = l.spots[u * 10 + d]; if (COUNT[at] !== 1) continue;
      const i = UNITS[u][ONE[at] - 1]; if (only < 0 || i === only) return { kind: 'place', unit: u, digit: d, squares: [i], place: [i, d], cuts: [] };
    }
  };
  const onlyNumber = (l, squares) => { for (const i of squares) if (COUNT[l.can[i]] === 1) return { kind: 'number', squares: [i], place: [i, ONE[l.can[i]]], cuts: [] }; };

  const THREES = [7, 56, 448, 73, 146, 292];                      // three places side by side, and three below each other, in a box
  const locked = l => {                                           // all the places for a digit in one unit lie in another one too
    for (const u of BOXES_FIRST) for (let d = 1; d <= 9; d++) {
      const at = l.spots[u * 10 + d]; if (COUNT[at] < 2 || COUNT[at] > 3) continue;
      const k = THREES.findIndex(three => !(at & ~three)); if (k < 0 || (u < 18 && k > 2)) continue;
      const [first] = pick(u, at), v = u < 18 ? 18 + BOX[first] : k < 3 ? ROW[first] : 9 + COL[first];
      if (COUNT[l.spots[v * 10 + d]] > COUNT[at]) { const squares = pick(u, at); return { kind: 'locked', unit: u, other: v, digit: d, squares, cuts: l.cuts(others(v, squares), bit(d)) }; }
    }
  };

  // Finds n things that hold just n places (or digits) between them. Pairs, triples, X-Wings and Swordfish are all this one idea.
  const match = (n, things, holding, use) => {
    const few = things.filter(t => holding(t) && COUNT[holding(t)] <= n);
    const go = (from, taken, mask) => {
      if (taken.length === n) return COUNT[mask] === n ? use(taken, mask) : null;
      for (let k = from; k < few.length; k++) { const m = mask | holding(few[k]); if (COUNT[m] > n) continue; const hit = go(k + 1, [...taken, few[k]], m); if (hit) return hit; }
      return null;
    };
    return few.length < n ? null : go(0, [], 0);
  };
  const nakedSet = n => l => {                                    // n squares that hold just n digits between them
    for (const u of BOXES_FIRST) {
      const step = l.open[u] > n && match(n, UNITS[u], i => l.can[i], (squares, mask) => { const cuts = l.cuts(others(u, squares), mask); return cuts.length ? { kind: 'naked' + n, unit: u, mask, squares, cuts } : null; });
      if (step) return step;
    }
  };
  const hiddenSet = n => l => {                                   // n digits that fit in just n squares
    for (const u of BOXES_FIRST) {
      const step = l.open[u] > n && match(n, NINE, d => l.spots[u * 10 + d], (ds, at) => { const squares = pick(u, at), mask = ds.reduce((m, d) => m | bit(d), 0), cuts = l.cuts(squares, ALL & ~mask); return cuts.length ? { kind: 'hidden' + n, unit: u, mask, squares, cuts } : null; });
      if (step) return step;
    }
  };
  const fish = n => l => {                                        // X-Wing (2) and Swordfish (3): a digit that has the same n columns in n rows, or the other way round
    for (const d of NINE) for (const [from, across] of [[0, 9], [9, 0]]) {
      const step = match(n, NINE.map(k => from + k - 1), u => l.spots[u * 10 + d], (units, at) => {
        const squares = units.flatMap(u => l.squares(u, d)), cross = digits(at).map(k => across + k - 1), cuts = l.cuts(cross.flatMap(v => others(v, squares)), bit(d));
        return cuts.length ? { kind: 'fish' + n, units, others: cross, digit: d, squares, cuts } : null;
      });
      if (step) return step;
    }
  };
  const wing = l => {                                             // XY-Wing: a square with a or b sees one with a or c, and one with b or c
    for (let i = 0; i < 81; i++) {
      if (COUNT[l.can[i]] !== 2) continue;
      const ends = PEERS[i].filter(j => COUNT[l.can[j]] === 2 && COUNT[l.can[j] & l.can[i]] === 1);
      for (const p of ends) for (const q of ends) {
        const c = l.can[p] & l.can[q]; if (q <= p || COUNT[c] !== 1 || c & l.can[i]) continue;
        const cuts = l.cuts(PEERS[p].filter(j => sees(j, q)), c);
        if (cuts.length) return { kind: 'wing', digit: ONE[c], mask: l.can[i], squares: [i, p, q], cuts };
      }
    }
  };

  // The ways to go on, from the easiest to the hardest. A puzzle is as hard as the hardest step it needs.
  const WAYS = [
    [1, l => lastSquare(l, BOXES_FIRST)], [1, l => onlyPlace(l, BOXES)], [1, l => onlyPlace(l, LINES)],
    [2, l => onlyNumber(l, l.cells.keys())],
    [3, locked], [3, nakedSet(2)], [3, hiddenSet(2)],
    [4, nakedSet(3)], [4, hiddenSet(3)], [4, fish(2)], [4, wing], [4, fish(3)],
  ];
  const LEVELS = {
    easy: { clues: [37, 42], top: 1 },                            // there is always a number with only one place left for it
    medium: { clues: [28, 33], top: 3 },                          // needs pairs, or numbers locked in a line
    hard: { clues: [22, 27], top: 4 },                            // needs triples, X-Wings and the like, but never a guess
  };
  const nextStep = (l, top = 4) => { for (const [tier, find] of WAYS) { if (tier > top) break; const step = find(l); if (step) { step.tier = tier; return step; } } return null; };

  // Solves with steps up to `top`. Returns the hardest step it needed, or 0 if it got stuck.
  function grade(cells, top = 4) {
    const l = new Logic(cells); let hardest = 0;
    while (l.left) { const step = nextStep(l, top); if (!step) return 0; if (step.tier > hardest) hardest = step.tier; l.apply(step); }
    return hardest;
  }

  // ---- Making a puzzle ----
  // This is a generator: it stops for breath many times (yield), so that the page can spread the work and stay smooth.
  function* make(level, rng = Math.random) {
    const { clues: [low, high], top } = LEVELS[level];
    for (;;) {
      const cells = new Array(81).fill(0);
      for (const start of [0, 30, 60]) shuffle([...NINE], rng).forEach((d, k) => { cells[start + 9 * Math.floor(k / 3) + k % 3] = d; });
      const { answer } = search(cells, 1, rng), puzzle = answer.slice(), goal = low + Math.floor(rng() * (high - low + 1));
      let left = 81;
      for (const i of shuffle(Array.from({ length: 41 }, (_, i) => i), rng)) {                // numbers leave in pairs, so the pattern stays the same when the board is turned round
        const j = 80 - i, n = i === j ? 1 : 2; if (left - n < goal) continue;
        puzzle[i] = puzzle[j] = 0;
        if (top < 3 ? grade(puzzle, top) : search(puzzle).count === 1) left -= n; else { puzzle[i] = answer[i]; puzzle[j] = answer[j]; }
        yield null;
      }
      if (left <= high && grade(puzzle, top) === top) return { level, puzzle, answer };
    }
  }

  // ---- Explaining ----
  // Is what a step says true here? A step that is true stays true when more numbers have been crossed out.
  const holds = (l, s) => {
    const within = (u, d) => l.squares(u, d).every(i => s.squares.includes(i)), only = (i, mask) => !(l.can[i] & ~mask);
    switch (s.kind) {
      case 'last': return true;
      case 'place': return l.squares(s.unit, s.digit).length === 1;
      case 'number': return COUNT[l.can[s.squares[0]]] === 1;
      case 'locked': return within(s.unit, s.digit);
      case 'naked2': case 'naked3': return s.squares.every(i => only(i, s.mask));
      case 'hidden2': case 'hidden3': return digits(s.mask).every(d => within(s.unit, d));
      case 'fish2': case 'fish3': return s.units.every(u => within(u, s.digit));
      case 'wing': { const [i, p, q] = s.squares, c = bit(s.digit); return only(i, s.mask) && [p, q].every(j => only(j, s.shares[j] | c)); }
    }
  };
  const replay = (cells, steps) => { const l = new Logic(cells); for (const s of steps) { if (!holds(l, s)) return false; l.apply(s); } return true; };

  // The easiest way to the next number, from a board without mistakes: a list of steps, of which only the last puts a number down.
  // `near` is the square the player is looking at: if it can be filled in at once, that one is explained.
  function explain(cells, near = -1) {
    const l = new Logic(cells); if (!l.left) return null;
    if (near >= 0 && !cells[near]) {
      const units = unitsOf(near), here = lastSquare(l, units) || onlyPlace(l, units, near) || onlyNumber(l, [near]);
      if (here) return [here];
    }
    let steps = [];
    for (;;) {
      const s = nextStep(l); if (!s) return null;
      if (s.kind === 'wing') s.shares = Object.fromEntries(s.squares.slice(1).map(j => [j, l.can[j] & l.can[s.squares[0]]]));
      s.can = s.squares.map(i => [i, l.can[i]]);                  // what could still go in these squares, to show it
      steps.push(s); if (s.place) break; l.apply(s);
    }
    for (let k = steps.length - 2; k >= 0; k--) { const fewer = steps.filter((_, j) => j !== k); if (replay(cells, fewer)) steps = fewer; }      // drop what the last step doesn't need
    return steps;
  }

  const list = ds => ds.length < 2 ? String(ds[0]) : ds.slice(0, -1).join(', ') + ' and ' + ds[ds.length - 1];
  const kindOf = u => u < 9 ? 'row' : u < 18 ? 'column' : 'box';
  // A step in words: its name, and what to see. `after` says that steps came before it.
  function describe(s, after = false) {
    const here = kindOf(s.unit ?? s.units?.[0] ?? 0), ds = s.mask ? digits(s.mask) : [], d = s.place ? s.place[1] : s.digit;
    switch (s.kind) {
      case 'last': return ['Last square', `This ${here} has only one empty square. The missing number is ${d}.`];
      case 'place': return ['Only place', after ? `Now ${d} fits in only one square of this ${here}.` : `In this ${here}, ${d} fits in only one square. The other ${d}s block the rest.`];
      case 'number': return ['Only number', after ? `Now only ${d} is left for this square.` : `Only ${d} fits here. All the other numbers are already in its row, column or box.`];
      case 'locked': return ['Locked number', `In this ${here}, ${d} must be in one of these squares. So ${d} can't be anywhere else in the ${kindOf(s.other)}.`];
      case 'naked2': return ['Pair', `These two squares can only be ${list(ds)}. So ${list(ds)} can't be anywhere else in this ${here}.`];
      case 'naked3': return ['Triple', `These three squares can only be ${list(ds)}. So ${list(ds)} can't be anywhere else in this ${here}.`];
      case 'hidden2': return ['Hidden pair', `In this ${here}, ${list(ds)} fit only in these two squares. So no other number can go there.`];
      case 'hidden3': return ['Hidden triple', `In this ${here}, ${list(ds)} fit only in these three squares. So no other number can go there.`];
      case 'fish2': case 'fish3': {
        const n = s.kind === 'fish2' ? 'two' : 'three', other = kindOf(s.others[0]);
        return [n === 'two' ? 'X-Wing' : 'Swordfish', `In these ${n} ${here}s, ${d} fits only in the same ${n} ${other}s. So ${d} can't be anywhere else in those ${other}s.`];
      }
      case 'wing': return ['XY-Wing', `This square is ${ds.join(' or ')}. Both ways, one of the two others must be ${d}. So ${d} can't be in a square that both of them can see.`];
    }
  }

  // The squares whose digit stands twice in a row, column or box.
  const clashes = cells => { const out = new Set(); for (let i = 0; i < 81; i++) if (cells[i] && PEERS[i].some(j => cells[j] === cells[i])) out.add(i); return out; };

  SM.sudoku = { ALL, ROW, COL, BOX, UNITS, PEERS, LEVELS, COUNT, bit, digits, sees, search, grade, make, explain, describe, clashes, Logic, holds };
})();
