/* One game: the numbers and notes on the board, what may be changed, undo, and what is kept between visits. Nothing here touches the page. */
(() => {
  const SM = globalThis.SM, { UNITS, PEERS, ROW, COL, LEVELS, ALL, bit, clashes, search } = SM.sudoku;
  const text = cells => cells.join(''), cellsOf = s => typeof s === 'string' && /^\d{81}$/.test(s) ? [...s].map(Number) : null;

  class Game {
    constructor({ level, puzzle, answer }) {
      this.level = level; this.puzzle = [...puzzle]; this.answer = [...answer]; this.cells = [...puzzle]; this.notes = new Array(81).fill(0);
      this.past = []; this.time = 0; this.mistakes = 0; this.hints = 0;
    }
    get solved() { return this.cells.every((d, i) => d === this.answer[i]); }
    get full() { return !this.cells.includes(0); }
    given(i) { return this.puzzle[i] > 0; }
    wrong(i) { return this.cells[i] > 0 && this.cells[i] !== this.answer[i]; }
    // May this square still be changed? When mistakes are shown, a right number is safe from a slip of the finger.
    open(i, check) { return !this.given(i) && !(check && this.cells[i] === this.answer[i]); }
    missing(d) { return Math.max(0, 9 - this.cells.filter(c => c === d).length); }
    // The squares to mark as wrong: all wrong ones, or only those that clash with an equal number in sight.
    faults(check) { const clash = check ? null : clashes(this.cells), out = new Set(); for (let i = 0; i < 81; i++) if (!this.given(i) && (check ? this.wrong(i) : clash.has(i))) out.add(i); return out; }
    // A row, column or box is done when it holds nine different numbers (and, when mistakes are shown, the right ones).
    done(u, check) { return new Set(UNITS[u].map(i => this.cells[i] || -i)).size === 9 && UNITS[u].every(i => this.cells[i] && !(check && this.wrong(i))); }

    // Every change goes through here, so that it can be undone: [square, number, notes] for each square that changes.
    change(list) {
      const now = list.filter(([i, d, n]) => this.cells[i] !== d || this.notes[i] !== n); if (!now.length) return false;
      this.past.push(now.map(([i]) => [i, this.cells[i], this.notes[i]])); if (this.past.length > 300) this.past.shift();
      for (const [i, d, n] of now) { this.cells[i] = d; this.notes[i] = n; } return true;
    }
    put(i, d) {                                                   // the notes of this number in the same row, column and box have done their work
      const wrong = d !== this.answer[i], tidy = wrong ? [] : PEERS[i].filter(j => this.notes[j] & bit(d)).map(j => [j, this.cells[j], this.notes[j] & ~bit(d)]);
      if (!this.change([[i, d, 0], ...tidy])) return false; if (wrong) this.mistakes++; return true;
    }
    note(i, d) { return !this.cells[i] && this.change([[i, 0, this.notes[i] ^ bit(d)]]); }
    erase(i) { return this.change([[i, 0, 0]]); }
    allNotes() {                                                  // in every empty square: each number that is not yet in its row, column or box
      return this.change(this.cells.map((d, i) => d ? null : [i, 0, PEERS[i].reduce((m, j) => this.cells[j] ? m & ~bit(this.cells[j]) : m, ALL)]).filter(Boolean));
    }
    undo() { const last = this.past.pop(); if (!last) return -1; for (const [i, d, n] of last) { this.cells[i] = d; this.notes[i] = n; } return last[0][0]; }

    save() { return { level: this.level, puzzle: text(this.puzzle), answer: text(this.answer), cells: text(this.cells), notes: this.notes, past: this.past.slice(-60), time: Math.round(this.time), mistakes: this.mistakes, hints: this.hints }; }
    // Takes a saved game back, or gives null if anything about it is wrong.
    static load(kept) {
      const k = Object(kept), puzzle = cellsOf(k.puzzle), answer = cellsOf(k.answer), cells = cellsOf(k.cells), count = v => Number.isFinite(v) && v > 0 ? v : 0;
      if (!Object.keys(LEVELS).includes(k.level) || !puzzle || !answer || !cells || !Game.fits(puzzle, answer)) return null;
      if (puzzle.some((d, i) => d && cells[i] !== d)) return null;
      const g = new Game({ level: k.level, puzzle, answer }), mask = v => Number.isInteger(v) && v > 0 && v <= ALL ? v : 0, own = i => Number.isInteger(i) && i >= 0 && i < 81 && !puzzle[i];
      g.cells = cells; g.notes = cells.map((d, i) => d ? 0 : mask(Object(k.notes)[i])); g.time = count(k.time); g.mistakes = Math.floor(count(k.mistakes)); g.hints = Math.floor(count(k.hints));
      if (Array.isArray(k.past)) g.past = k.past.filter(list => Array.isArray(list) && list.length && list.every(c => Array.isArray(c) && own(c[0]) && Number.isInteger(c[1]) && c[1] >= 0 && c[1] <= 9 && (c[2] === 0 || mask(c[2]))));
      return g.solved ? null : g;
    }
    // Is this a puzzle with exactly this one answer?
    static fits(puzzle, answer) { const { count, answer: found } = search(puzzle); return count === 1 && text(found) === text(answer); }
    static pack({ puzzle, answer }) { return { puzzle: text(puzzle), answer: text(answer) }; }
    static unpack(level, kept) { const puzzle = cellsOf(Object(kept).puzzle), answer = cellsOf(Object(kept).answer); return puzzle && answer && Game.fits(puzzle, answer) ? { level, puzzle, answer } : null; }
    static where(i) { return `Row ${ROW[i] + 1}, column ${COL[i] + 1}`; }
  }
  SM.Game = Game;
})();
