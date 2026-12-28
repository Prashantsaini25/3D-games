/* The levels, laid out from left to right piece by piece. Within a piece, positions count from its left edge and from its ground. */
self.JA = self.JA || {};
{
  const { SOLID, LEDGE, THORN, WATER, VINE, ROCK, EMPTY } = JA.TILE, H = 26;

  class Builder {
    constructor() { this.cols = []; this.x = 0; this.s = 0; this.h = 0; this.later = []; Object.assign(this, { coins: [], rubies: [], hearts: [], lamps: [], foes: [], rafts: [], stones: [], springs: [], inner: [], pools: [], falls: [] }); }
    ground(w, h) { this.s = this.x; this.h = h; for (let i = 0; i < w; i++) { const c = Array(H).fill(EMPTY); for (let r = 0; r < h; r++) c[r] = SOLID; this.cols[this.x++] = c; } return this; }
    gap(w) { const h = this.h; this.ground(w, 0); this.h = h; return this; }
    river(w, top = 3) { const h = this.h; this.ground(w, 0); for (let c = this.s; c < this.x; c++) for (let r = 0; r < top; r++) this.cols[c][r] = WATER; this.pools.push({ x0: this.s, x1: this.x, y: top - .3 }); this.h = h; return this; }
    thorns(w, h) { this.ground(w, h); return this.fill(0, 0, w, 1, THORN); }
    // The changes below wait until every column exists, so that a piece may reach over its neighbours.
    fill(dx, dy, w, h, what = SOLID) { const x = this.s + dx, y = this.h + dy; this.later.push(() => { for (let c = x; c < x + w; c++) for (let r = y; r < y + h; r++) if (this.cols[c] && r >= 0 && r < H) this.cols[c][r] = what; }); return this; }
    ledge(dx, dy, w) { return this.fill(dx, dy - 1, w, 1, LEDGE); }
    vine(dx, dy, h) { return this.fill(dx, dy, 1, h, VINE); }
    rock(dx, dy, w, h) { return this.fill(dx, dy, w, h, ROCK); }
    roof(dx, dy, w) { return this.fill(dx, dy, w, H); }
    carve(dx, dy, w, h) { this.inner.push({ x: this.s + dx, y: this.h + dy, w, h }); return this.fill(dx, dy, w, h, EMPTY); }
    at(dx, dy) { return { x: this.s + dx + .5, y: this.h + dy }; }
    c(dx, dy, n = 1, gx = 1, gy = 0) { for (let i = 0; i < n; i++) { const a = this.at(dx + i * gx, dy + i * gy); this.coins.push({ x: a.x, y: a.y + .7 }); } return this; }
    arc(dx, dy, n, high = 1.6) { for (let i = 0; i < n; i++) { const a = this.at(dx + i, dy + high * Math.sin(Math.PI * i / (n - 1))); this.coins.push({ x: a.x, y: a.y + .7 }); } return this; }
    ruby(dx, dy) { const a = this.at(dx, dy); this.rubies.push({ x: a.x, y: a.y + .8 }); return this; }
    heart(dx, dy) { const a = this.at(dx, dy); this.hearts.push({ x: a.x, y: a.y + .7 }); return this; }
    lamp(dx, dy = 0) { this.lamps.push(this.at(dx, dy)); return this; }
    foe(k, dx, dy = 0) { this.foes.push({ k, ...this.at(dx, dy) }); return this; }
    spring(dx, dy = 0) { this.springs.push(this.at(dx, dy)); return this; }
    raft(dx, dy, w, mx, my, period, phase = 0) { const a = this.at(dx, dy); this.rafts.push({ x0: a.x, y0: a.y - .4, w, mx, my, period, phase }); return this; }
    stone(dx, dy, w = 1.6) { const a = this.at(dx, dy); this.stones.push({ x: a.x, y0: a.y - .4, w }); return this; }
    waterfall(dx, dy, w, h) { const a = this.at(dx, dy); this.falls.push({ x: a.x, y: a.y, w, h }); return this; }
    begin(dx) { this.start = this.at(dx, 0); return this; }
    door(dx, dy = 0) { this.exit = this.at(dx, dy); return this; }
    bell(dx, dy = 0) { this.end = this.at(dx, dy); return this; }
    arena(dx, w, h) { this.ring = { a: this.s + dx, b: this.s + dx + w, y: this.h, h }; return this; }
    done(more) {
      this.later.forEach(f => f());
      const W = this.x, grid = new Uint8Array(W * H);
      for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) grid[r * W + c] = this.cols[c][r];
      const { coins, rubies, hearts, lamps, foes, rafts, stones, springs, inner, pools, falls, start } = this;
      return { ...more, W, H, grid, coins, rubies, hearts, lamps, foes, rafts, stones, springs, inner, pools, falls, start, door: this.exit || null, bell: this.end, arena: this.ring || null };
    }
  }
  const make = (more, lay) => { const b = new Builder(); lay(b); return b.done(more); };

  const LEVELS = [
    make({ id: 'banyan', name: 'Banyan Walk', theme: 'morning', secret: 'hollow' }, b => {
      b.ground(13, 4).begin(3).c(7, 0, 4);
      b.ground(9, 5).foe('beetle', 6).c(2, 0, 3);
      b.gap(3).arc(-1, 0, 5);
      b.ground(14, 5).ledge(3, 3, 4).c(3, 3, 4).foe('beetle', 9).foe('beetle', 12).c(9, 0, 3);
      b.ground(5, 7).c(1, 0, 3);
      b.ground(13, 5).foe('porcupine', 7).ledge(2, 3, 3).ledge(6, 5, 3).ledge(10, 7, 3).ruby(11, 7).c(6, 5, 3).c(2, 3, 3);
      b.gap(4).arc(-1, 0, 6);
      b.ground(9, 4).lamp(1).spring(7).c(3, 0, 3).c(7, 4, 3, 0, 1);
      b.ground(18, 9).foe('monkey', 11).c(2, 0, 4).foe('beetle', 5).ledge(8, 3, 4).c(8, 3, 4).c(14, 0, 3);
      // Under the plateau, behind loose rocks: the way to the hollow.
      b.carve(9, -5, 9, 3).rock(17, -5, 1, 3).door(11, -5).c(13, -5, 4);
      b.ground(12, 4).foe('beetle', 8).heart(6, 0).c(3, 0, 1).c(8, 0, 3);
      b.thorns(3, 3).arc(-1, 2, 5);
      b.ground(10, 5).lamp(1).foe('porcupine', 6).vine(8, 0, 7).c(8, 2, 5, 0, 1);
      b.ground(12, 11).foe('monkey', 8).c(2, 0, 3).ledge(9, 3, 3).ledge(4, 5, 3).ruby(5, 5).c(9, 3, 3);
      b.gap(3).arc(-1, 0, 5);
      b.ground(8, 9).foe('beetle', 4).c(2, 0, 4);
      b.ground(20, 5).foe('boar', 10).c(4, 0, 6).ledge(3, 3, 3).ruby(4, 3).bell(16);
    }),

    make({ id: 'river', name: 'Monsoon River', theme: 'monsoon', secret: 'falls' }, b => {
      b.ground(12, 5).begin(3).c(6, 0, 4);
      b.river(12).raft(1.5, -1, 3, 0, 0, 4).raft(5, -1, 3, 4, 0, 4.4).arc(3, 1, 6);
      b.ground(8, 5).foe('monkey', 5).c(2, 0, 3);
      b.river(16).raft(1, 0, 3, 0, 3, 4).raft(5, 1, 3, 5, 0, 5).raft(14, 0, 3, 0, 2, 4, .3).c(6, 3, 5).ledge(6, 5, 4).ruby(7, 5);
      b.ground(12, 5).lamp(1).foe('beetle', 5).foe('porcupine', 9).ledge(3, 3, 3).c(3, 3, 3).c(5, 0, 5);
      // The great fall: whoever drops behind the water lands on a low shelf, and there a cave leads back under the high ground.
      b.ground(7, 8).c(2, 0, 3).foe('beetle', 5);
      b.river(13).ledge(0, -3, 4).c(0, -3, 3).ledge(4, 0, 3).c(4, 0, 3).ledge(9, 1, 3).c(9, 1, 3).waterfall(1.5, 0, 6, 13).carve(-6, -3, 6, 2).door(-6, -3).c(-4, -3, 4);
      b.ground(8, 8).heart(4, 0).foe('monkey', 6).c(1, 0, 3);
      b.river(12).raft(1, 0, 3, 8.5, 0, 6).c(3, 1, 6).c(4, 3, 4);
      b.ground(9, 6).lamp(1).spring(7).foe('beetle', 4).c(7, 4, 3, 0, 1);
      b.ground(9, 12).foe('porcupine', 5).c(2, 0, 5).ledge(4, 3, 3).ruby(5, 3);
      b.river(18).stone(2, 0).stone(5, 0).stone(8, 1).stone(11, 2).stone(14, 1).c(2, 0).c(5, 0).c(8, 1).c(11, 2).c(14, 1).ledge(7, -5, 3).ruby(8, -5).ledge(3, -7, 3).ledge(11, -3, 3);
      b.ground(8, 11).lamp(1).foe('boar', 5).c(2, 0, 4);
      b.ground(16, 7).foe('beetle', 5).foe('monkey', 8).c(3, 0, 5).bell(12);
    }),

    make({ id: 'caves', name: 'Caves of Echoes', theme: 'cave', secret: 'canopy' }, b => {
      b.ground(12, 6).begin(3).c(6, 0, 4);
      b.ground(12, 5).roof(0, 8, 12).foe('beetle', 7).foe('bat', 5, 7.3).c(3, 0, 6);
      b.gap(4).roof(0, 8, 4).arc(-1, 0, 6);
      b.ground(9, 5).roof(0, 8, 9).foe('bat', 5, 7.3).lamp(1).c(3, 0, 4);
      b.ground(8, 8).roof(0, 8, 8).foe('porcupine', 4).c(2, 0, 4);
      b.thorns(12, 3).roof(0, 14, 12).stone(1, 5).stone(4, 5).stone(7, 5).stone(10, 5).c(1, 5).c(4, 5).c(7, 5).c(10, 5).foe('bat', 6, 13.3).ruby(6, 1).ledge(2, 2, 2).ledge(9, 2, 2);
      b.ground(10, 8).roof(0, 8, 10).lamp(1).foe('beetle', 5).foe('beetle', 8).c(3, 0, 5);
      b.ground(9, 5).roof(0, 13, 9).vine(4, 0, 9).c(4, 2, 6, 0, 1).ledge(5, 9, 4).foe('monkey', 8, 9).ruby(7, 9).foe('porcupine', 2);
      b.ground(10, 11).roof(0, 7, 10).foe('bat', 5, 6.3).c(2, 0, 6);
      // A chimney in the roof, overgrown: the vine leads up into the canopy.
      b.carve(5, 7, 4, 7).vine(7, 3, 10).ledge(5, 12, 2).door(5, 12).c(7, 5, 5, 0, 1);
      b.gap(14).roof(0, 7, 14).raft(1, 0, 3, 0, -4, 4).raft(6, -4, 3, 0, 4, 4).raft(11, 0, 3, 0, -4, 4, .2).c(5, 0, 4).c(2, 1, 2).c(10, 1, 3);
      b.ground(9, 9).roof(0, 8, 9).lamp(1).foe('boar', 5).c(3, 0, 5).heart(7, 0);
      b.ground(9, 6).roof(0, 11, 9).foe('bat', 3, 10.3).foe('bat', 7, 10.3).c(2, 0, 5);
      b.ground(8, 8).roof(0, 9, 8).rock(3, 0, 1, 3).foe('porcupine', 6).c(5, 0, 2);
      b.gap(5).roof(0, 9, 5).stone(2, 0).c(2, 1);
      b.ground(10, 8).roof(0, 9, 10).foe('beetle', 4).foe('bat', 6, 8.3).ledge(5, 3, 3).ruby(6, 3).c(2, 0, 5);
      b.ground(14, 6).c(2, 0, 5).bell(10);
    }),

    make({ id: 'temple', name: 'The Tusker’s Temple', theme: 'dusk' }, b => {
      b.ground(12, 4).begin(3).c(6, 0, 4);
      b.ground(5, 6).c(1, 0, 3).ground(5, 8).foe('monkey', 3).c(1, 0, 2).ground(6, 6).foe('porcupine', 3);
      b.thorns(5, 3).ledge(1, 3, 3).c(1, 3, 3);
      b.ground(9, 5).lamp(1).foe('boar', 6).c(3, 0, 5);
      b.ground(8, 5).fill(2, 3, 4, 1).c(2, 4, 4).foe('beetle', 4).foe('beetle', 5, 4).ledge(6, 6, 2).ledge(2, 8, 3).ruby(3, 8);
      b.gap(12).raft(1, 1, 3, 3, 0, 3.4).raft(10, 1, 3, -3, 3, 3.8).c(3, 3, 6);
      b.ground(9, 8).lamp(1).foe('monkey', 7).foe('porcupine', 4).c(3, 0, 4);
      b.thorns(10, 4).stone(1, 5).stone(4, 6).stone(7, 5).c(1, 5).c(4, 6).c(7, 5).ledge(4, 2, 2).ruby(4, 2);
      b.ground(9, 9).foe('boar', 6).c(2, 0, 5).heart(7, 0).spring(1).ledge(3, 6, 3).ruby(4, 6).c(3, 6, 3);
      b.ground(6, 7).c(1, 0, 4).lamp(4);
      b.ground(24, 5).arena(1, 21, 8).foe('tusker', 17);
      b.ground(14, 5).c(2, 0, 6).bell(9);
    }),
  ];

  const HIDDEN = [
    make({ id: 'hollow', name: 'Firefly Hollow', theme: 'night', hidden: true, parent: 'banyan' }, b => {
      b.ground(10, 4).begin(2).c(4, 0, 5).spring(8).c(8, 3, 4, 0, 1);
      b.ground(6, 9).c(1, 0, 4);
      b.gap(14).ledge(1, -5, 3).spring(2, -5).c(2, -2, 6, 0, 1).ledge(6, -3, 3).spring(7, -3).c(7, 0, 5, 0, 1).ledge(11, -1, 3).c(11, -1, 3);
      b.ground(8, 9).lamp(1).foe('beetle', 5).c(2, 0, 5).ruby(6, 4).ledge(5, 4, 3).ledge(2, 2, 2);
      b.gap(16).stone(2, 0).stone(5, 1).stone(8, 2).stone(11, 1).stone(14, 0).arc(1, 2, 14, 3);
      b.ground(6, 9).spring(4).c(4, 3, 5, 0, 1).foe('bat', 1, 8);
      b.ground(10, 15).ruby(4, 0).c(1, 0, 3).c(6, 0, 3);
      b.ground(14, 8).c(2, 0, 8).ruby(5, 3).ledge(4, 3, 3).bell(11);
    }),
    make({ id: 'falls', name: 'Behind the Falls', theme: 'grotto', hidden: true, parent: 'river' }, b => {
      b.ground(10, 5).roof(0, 14, 10).begin(2).c(4, 0, 5);
      b.river(14).roof(0, 14, 14).raft(1, 0, 3, 0, 5, 4.4).raft(6, 4, 3, 0, -4, 4.4).raft(11, 0, 3, 0, 5, 4.4, .25).c(1, 5, 3).c(5, 5, 3).c(10, 5, 3).waterfall(6, -2, 5, 20);
      b.ground(8, 9).roof(0, 10, 8).foe('porcupine', 5).c(2, 0, 5).lamp(1);
      b.ground(8, 9).roof(0, 10, 8).vine(2, 1, 8).ledge(3, 6, 5).c(3, 6, 4).ruby(7, 6).rock(5, 0, 1, 6).c(6, 0, 2);
      b.river(18).roof(0, 10, 18).raft(1, -1, 3, 14, 0, 9).c(3, 1, 12).ruby(9, 3).foe('bat', 8, 9.3);
      b.ground(8, 9).roof(0, 10, 8).lamp(1).foe('boar', 5).c(2, 0, 4);
      b.ground(9, 5).roof(0, 14, 9).spring(6).c(6, 4, 4, 0, 1).ledge(2, 6, 3).ruby(3, 6);
      b.ground(14, 11).c(2, 0, 7).bell(10);
    }),
    make({ id: 'canopy', name: 'Above the Canopy', theme: 'canopy', hidden: true, parent: 'caves' }, b => {
      b.ground(8, 9).begin(2).c(4, 0, 3);
      b.gap(18).ledge(1, 0, 3).ledge(6, 2, 3).ledge(11, 0, 3).ledge(15, 2, 3).c(1, 0, 3).c(6, 2, 3).c(11, 0, 3).c(15, 2, 3).foe('monkey', 7, 2);
      b.ground(5, 11).lamp(1).c(2, 0, 2);
      b.gap(12).vine(3, -3, 8).vine(8, -2, 9).c(3, 0, 4, 0, 1).c(8, 1, 4, 0, 1).ruby(8, -2);
      b.ground(8, 12).foe('porcupine', 4).c(2, 0, 4).spring(6).ledge(3, 7, 3).ruby(4, 7);
      b.gap(18).raft(1, 0, 3, 6, 2, 5).raft(16, 2, 3, -5, 0, 5).c(4, 4, 8).foe('bat', 9, 8);
      b.ground(8, 13).lamp(1).foe('boar', 5).c(2, 0, 5);
      b.gap(13).stone(1, 0).stone(4, 1).stone(7, 0).stone(10, 1).c(1, 0).c(4, 1).c(7, 0).c(10, 1).ledge(6, 5, 2).ruby(6, 5);
      b.ground(12, 12).c(2, 0, 5).bell(9);
    }),
  ];
  JA.LEVELS = LEVELS; JA.HIDDEN = HIDDEN; JA.levelOf = id => [...LEVELS, ...HIDDEN].find(l => l.id === id);
}
