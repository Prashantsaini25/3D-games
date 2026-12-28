/* The 2D board: ordinary page elements, so it is sharp at every size and needs no 3D graphics. It answers to the same calls as the 3D one. */
self.BC = self.BC || {};
{
  const make = (cls, more = {}) => Object.assign(document.createElement('div'), { className: cls, ...more });

  class Flat {
    constructor(root, { reduced } = {}) {
      this.root = root; this.reduced = reduced; this.facing = 'w'; this.men = [];
      this.squares = Array.from({ length: 64 }, (_, s) => make(`sq ${(s & 7) + (s >> 3) & 1 ? 'pale' : 'blue'}`));
      root.append(...this.squares);
      this.turn();
    }
    // Column and row on the screen, from the top left.
    at(s) { const f = s & 7, r = s >> 3; return this.facing === 'w' ? [f, 7 - r] : [7 - f, r]; }
    turn() {
      this.squares.forEach((el, s) => {
        const [x, y] = this.at(s);
        el.style.gridArea = `${y + 1} / ${x + 1}`;
        el.dataset.rank = x === 0 ? (s >> 3) + 1 : '';
        el.dataset.file = y === 7 ? 'abcdefgh'[s & 7] : '';
      });
      for (const man of this.men) this.place(man);
    }
    face(color) { if (color !== this.facing) { this.facing = color; this.quiet(() => this.turn()); } }
    quiet(change) { this.root.classList.add('quiet'); change(); this.root.offsetWidth; this.root.classList.remove('quiet'); }
    place(man) { const [x, y] = this.at(man.spot); man.el.style.transform = `translate(${x * 100}%, ${y * 100}%)`; }

    arrange(position, taken, { move, instant, onLand } = {}) {
      const plan = BC.boards.reconcile(this.men, BC.boards.spots(position.board, { w: [], b: [] }), move), ms = instant || this.reduced ? 0 : 230;
      const change = () => {
        for (const man of plan.drop) {
          this.men.splice(this.men.indexOf(man), 1);
          if (!ms) { man.el.remove(); continue; }
          man.el.classList.add('gone');
          setTimeout(() => man.el.remove(), ms + 60);
        }
        for (const { item: man, spot } of plan.go) {
          man.spot = spot;
          if (man.dropped) this.quiet(() => this.place(man)); else { man.el.classList.add('over'); setTimeout(() => man.el.classList.remove('over'), ms); this.place(man); }
          man.dropped = false;
        }
        for (const { piece, spot } of plan.add) {
          const el = make('man' + (ms ? ' new' : ''), { innerHTML: BC.glyphs.svg(piece) }), man = { piece, spot, el };
          this.men.push(man); this.place(man); this.root.append(el);
        }
        for (const { item: man } of plan.stay) if (!man.held) this.place(man);
      };
      if (ms) change(); else this.quiet(change);
      return new Promise(done => setTimeout(() => { onLand && onLand(); done(); }, ms * .8));
    }

    marks({ last, selected = -1, targets = [], check = -1, cursor = -1 } = {}) {
      const to = new Map(targets.map(t => [t.to, t.takes ? ' ring' : ' dot']));
      this.squares.forEach((el, s) => { el.className = `sq ${(s & 7) + (s >> 3) & 1 ? 'pale' : 'blue'}${last && (last.from === s || last.to === s) ? ' last' : ''}${s === selected ? ' chosen' : ''}${to.get(s) || ''}${s === check ? ' check' : ''}${s === cursor ? ' cursor' : ''}`; });
    }

    // x and y are measured from the top left of the window.
    pick(x, y) {
      const b = this.root.getBoundingClientRect(), f = Math.floor((x - b.left) / b.width * 8), r = Math.floor((y - b.top) / b.height * 8);
      const square = f < 0 || f > 7 || r < 0 || r > 7 ? -1 : this.facing === 'w' ? f + (7 - r) * 8 : 7 - f + r * 8;
      return square < 0 ? [] : [square];
    }
    hold(spot, x, y) {
      const man = this.men.find(m => m.spot === spot);
      if (!man) return -1;
      const b = this.root.getBoundingClientRect(), u = b.width / 8;
      man.held = true; man.el.classList.add('held');
      man.el.style.transform = `translate(${x - b.left - u / 2}px, ${y - b.top - u / 2}px) scale(1.16)`;
      const [square = -1] = this.pick(x, y);
      return square;
    }
    release(spot, back) {
      const man = this.men.find(m => m.spot === spot);
      if (!man || !man.held) return;
      man.held = false; man.dropped = !back; man.el.classList.remove('held');
      if (back) this.place(man);
    }
    screenOf(spot) { const b = this.root.getBoundingClientRect(), [x, y] = this.at(spot); return [b.left + (x + .5) * b.width / 8, b.top + (y + .5) * b.height / 8]; }
  }

  BC.Flat = Flat;
}
