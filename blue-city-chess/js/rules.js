/* The rules of chess: positions, legal moves, notation, and every way a game can end.
   Squares are numbered 0 to 63, a1 = 0, b1 = 1 ... h8 = 63. Pieces are FEN letters, capitals for White. */
self.BC = self.BC || {};
{
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const FILES = 'abcdefgh';
  const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const AROUND = [...STRAIGHT, ...DIAGONAL];
  const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const REACH = { n: [JUMPS, false], k: [AROUND, false], b: [DIAGONAL, true], r: [STRAIGHT, true], q: [AROUND, true] };
  // A move from or to one of these squares ends the matching right to castle.
  const RIGHTS = { 4: 'KQ', 0: 'Q', 7: 'K', 60: 'kq', 56: 'q', 63: 'k' };

  const nameOf = s => FILES[s & 7] + ((s >> 3) + 1);
  const squareOf = n => FILES.indexOf(n[0]) + (n.charCodeAt(1) - 49) * 8;
  const colorOf = p => p < 'a' ? 'w' : 'b';
  const other = c => c === 'w' ? 'b' : 'w';
  const pieceFor = (color, kind) => color === 'w' ? kind.toUpperCase() : kind;
  const step = (s, df, dr) => {
    const f = (s & 7) + df, r = (s >> 3) + dr;
    return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f;
  };

  const parse = fen => {
    const [rows, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
    const board = Array(64).fill('');
    rows.split('/').forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (ch >= '1' && ch <= '8') f += +ch;
        else board[(7 - i) * 8 + f++] = ch;
      }
    });
    return { board, turn: turn || 'w', castling: !castling || castling === '-' ? '' : castling,
      ep: !ep || ep === '-' ? -1 : squareOf(ep), half: +half || 0, full: +full || 1 };
  };

  const placement = board => {
    let out = '';
    for (let r = 7; r >= 0; r--) {
      let gap = 0;
      for (let f = 0; f < 8; f++) {
        const p = board[r * 8 + f];
        if (!p) { gap++; continue; }
        out += (gap || '') + p;
        gap = 0;
      }
      out += (gap || '') + (r ? '/' : '');
    }
    return out;
  };
  const fen = p => `${placement(p.board)} ${p.turn} ${p.castling || '-'} ${p.ep < 0 ? '-' : nameOf(p.ep)} ${p.half} ${p.full}`;

  const attacked = (board, s, by) => {
    const up = by === 'w' ? -1 : 1;
    for (const df of [-1, 1]) {
      const from = step(s, df, up);
      if (from >= 0 && board[from] === pieceFor(by, 'p')) return true;
    }
    for (const kind in REACH) {
      const [ways, slides] = REACH[kind], piece = pieceFor(by, kind);
      for (const [df, dr] of ways) {
        for (let to = step(s, df, dr); to >= 0; to = step(to, df, dr)) {
          if (board[to] === piece) return true;
          if (board[to] || !slides) break;
        }
      }
    }
    return false;
  };
  const inCheck = (p, color = p.turn) => attacked(p.board, p.board.indexOf(pieceFor(color, 'k')), other(color));

  const apply = (p, m) => {
    const board = p.board.slice(), white = p.turn === 'w', kind = m.piece.toLowerCase();
    board[m.from] = '';
    board[m.to] = m.promotion ? pieceFor(p.turn, m.promotion) : m.piece;
    if (m.ep) board[m.to + (white ? -8 : 8)] = '';
    if (m.castle) {
      const row = m.from - 4, [from, to] = m.castle === 'k' ? [row + 7, row + 5] : [row, row + 3];
      board[to] = board[from];
      board[from] = '';
    }
    let castling = p.castling;
    for (const s of [m.from, m.to]) for (const right of RIGHTS[s] || '') castling = castling.replace(right, '');
    let ep = -1;
    if (kind === 'p' && Math.abs(m.to - m.from) === 16) {
      const enemy = pieceFor(other(p.turn), 'p');
      if ([-1, 1].some(df => board[step(m.to, df, 0)] === enemy)) ep = (m.from + m.to) / 2;
    }
    return { board, turn: other(p.turn), castling, ep,
      half: kind === 'p' || m.captured ? 0 : p.half + 1, full: p.full + (white ? 0 : 1) };
  };

  const legalMoves = p => {
    const { board, turn } = p, white = turn === 'w', foe = other(turn), found = [];
    const add = (from, to, more) => found.push({ from, to, piece: board[from], captured: board[to], ...more });
    for (let s = 0; s < 64; s++) {
      if (!board[s] || colorOf(board[s]) !== turn) continue;
      const kind = board[s].toLowerCase();
      if (kind === 'p') {
        const up = white ? 1 : -1, last = white ? 7 : 0, one = step(s, 0, up);
        const pawn = (to, more) => {
          if (to >> 3 === last) for (const promotion of 'qrbn') add(s, to, { promotion });
          else add(s, to, more);
        };
        if (!board[one]) {
          pawn(one);
          const two = step(s, 0, 2 * up);
          if (s >> 3 === (white ? 1 : 6) && !board[two]) add(s, two);
        }
        for (const df of [-1, 1]) {
          const to = step(s, df, up);
          if (to < 0) continue;
          if (board[to] && colorOf(board[to]) === foe) pawn(to);
          else if (to === p.ep) add(s, to, { ep: true, captured: pieceFor(foe, 'p') });
        }
        continue;
      }
      const [ways, slides] = REACH[kind];
      for (const [df, dr] of ways) {
        for (let to = step(s, df, dr); to >= 0; to = step(to, df, dr)) {
          if (board[to] && colorOf(board[to]) === turn) break;
          add(s, to);
          if (board[to] || !slides) break;
        }
      }
    }
    const home = white ? 4 : 60, king = pieceFor(turn, 'k'), rook = pieceFor(turn, 'r');
    if (board[home] === king && !attacked(board, home, foe)) {
      const safe = s => !board[s] && !attacked(board, s, foe);
      if (p.castling.includes(king) && board[home + 3] === rook && safe(home + 1) && safe(home + 2)) add(home, home + 2, { castle: 'k' });
      if (p.castling.includes(pieceFor(turn, 'q')) && board[home - 4] === rook && !board[home - 3] && safe(home - 1) && safe(home - 2)) add(home, home - 2, { castle: 'q' });
    }
    return found.filter(m => !inCheck(apply(p, m), turn));
  };

  const uci = m => nameOf(m.from) + nameOf(m.to) + (m.promotion || '');

  const san = (p, m, legal = legalMoves(p)) => {
    const kind = m.piece.toLowerCase(), after = apply(p, m);
    let text;
    if (m.castle) text = m.castle === 'k' ? 'O-O' : 'O-O-O';
    else if (kind === 'p') text = (m.captured ? FILES[m.from & 7] + 'x' : '') + nameOf(m.to) + (m.promotion ? '=' + m.promotion.toUpperCase() : '');
    else {
      const rivals = legal.filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let which = '';
      if (rivals.length) {
        if (!rivals.some(o => (o.from & 7) === (m.from & 7))) which = FILES[m.from & 7];
        else if (!rivals.some(o => o.from >> 3 === m.from >> 3)) which = String((m.from >> 3) + 1);
        else which = nameOf(m.from);
      }
      text = kind.toUpperCase() + which + (m.captured ? 'x' : '') + nameOf(m.to);
    }
    return text + (inCheck(after) ? legalMoves(after).length ? '+' : '#' : '');
  };

  // Neither side could ever give mate: bare kings, one minor piece, or only bishops that all stand on one colour.
  const deadDrawn = board => {
    const men = [];
    board.forEach((p, s) => { if (p && p.toLowerCase() !== 'k') men.push([p.toLowerCase(), (s ^ s >> 3) & 1]); });
    if (men.length < 2) return men.every(([kind]) => kind === 'b' || kind === 'n');
    return men.every(([kind, shade]) => kind === 'b' && shade === men[0][1]);
  };

  // Two positions are the same for the repetition rule only if the same moves are possible, so a passing chance to capture counts.
  const identity = (p, legal) => `${placement(p.board)} ${p.turn} ${p.castling} ${legal.some(m => m.ep) ? p.ep : ''}`;

  class Game {
    constructor(from = START) {
      this.positions = [parse(from)];
      this.moves = [];
      this.sans = [];
      this.settled = null;
      this.look();
    }
    get pos() { return this.positions[this.positions.length - 1]; }
    get turn() { return this.pos.turn; }
    get last() { return this.moves[this.moves.length - 1] || null; }

    look() {
      this.legal = legalMoves(this.pos);
      this.check = inCheck(this.pos);
      this.seen = this.positions.map((p, i) => i === this.positions.length - 1 ? identity(p, this.legal) : this.seen[i]);
      this.result = this.settled || this.judge();
    }
    judge() {
      const p = this.pos, draw = how => ({ winner: null, how });
      if (!this.legal.length) return this.check ? { winner: other(p.turn), how: 'checkmate' } : draw('stalemate');
      if (deadDrawn(p.board)) return draw('material');
      if (this.seen.filter(k => k === this.seen[this.seen.length - 1]).length >= 3) return draw('repetition');
      if (p.half >= 100) return draw('fifty');
      return null;
    }
    play(move) {
      this.sans.push(san(this.pos, move, this.legal));
      this.moves.push(move);
      this.positions.push(apply(this.pos, move));
      this.look();
      return move;
    }
    playUci(text) {
      const move = this.legal.find(m => uci(m) === text);
      return move && this.play(move);
    }
    undo() {
      if (!this.moves.length) return null;
      this.settled = null;
      this.positions.pop();
      this.sans.pop();
      const move = this.moves.pop();
      this.seen.length = this.positions.length;
      this.look();
      return move;
    }
    settle(result) { this.settled = this.result = result; }
    line() { return this.moves.map(uci).join(' '); }
  }

  BC.rules = { START, parse, fen, legalMoves, apply, inCheck, san, uci, nameOf, squareOf, colorOf, other, pieceFor, Game };
}
