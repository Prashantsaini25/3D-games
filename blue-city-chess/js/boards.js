/* What the 2D and the 3D board have in common: where every piece should stand, and which ones have to move to get there. */
self.BC = self.BC || {};
{
  const { colorOf } = BC.rules;

  /* Everything that has been captured up to a point in the game, in order, as { w: [...], b: [...] } by the colour of the piece. */
  const captured = (moves, upTo = moves.length) => {
    const out = { w: [], b: [] };
    for (const m of moves.slice(0, upTo)) if (m.captured) out[colorOf(m.captured)].push(m.captured);
    return out;
  };

  /* The spots for a position: squares 0 to 63, then 'w0', 'w1' ... and 'b0', 'b1' ... for pieces off the board. */
  const spots = (board, taken) => {
    const out = [];
    board.forEach((piece, s) => { if (piece) out.push({ piece, spot: s }); });
    for (const c of ['w', 'b']) taken[c].forEach((piece, i) => out.push({ piece, spot: c + i }));
    return out;
  };

  /* Matches the pieces that exist (each with .piece and .spot) to the spots wanted. A piece that need not move stays; one that must
     takes the nearest free spot for its kind. `move` says which piece really moved, so that two like pieces are never mixed up. */
  const reconcile = (have, want, move) => {
    const free = new Set(have), open = [], plan = { stay: [], go: [], add: [], drop: [] };
    const take = (item, target) => { free.delete(item); (item.spot === target.spot ? plan.stay : plan.go).push({ item, spot: target.spot }); };
    const mover = move && have.find(h => h.spot === move.from && h.piece === move.piece);
    const goal = mover && want.find(w => w.spot === move.to && w.piece === move.piece);
    if (goal) take(mover, goal);
    for (const w of want) {
      if (w === goal) continue;
      const same = [...free].find(h => h.spot === w.spot && h.piece === w.piece);
      if (same) take(same, w); else open.push(w);
    }
    const apart = (a, b) => typeof a === 'number' && typeof b === 'number' ? Math.hypot((a & 7) - (b & 7), (a >> 3) - (b >> 3)) : typeof a === typeof b ? 20 : 10;
    for (const w of open) {
      const like = [...free].filter(h => h.piece === w.piece).sort((a, b) => apart(a.spot, w.spot) - apart(b.spot, w.spot))[0];
      if (like) take(like, w); else plan.add.push(w);
    }
    plan.drop = [...free];
    return plan;
  };

  BC.boards = { captured, spots, reconcile };
}
