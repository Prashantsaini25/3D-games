/* The rules of the game, without any pictures: the ground, the hero, the animals. It moves in steps of 1/60 second.
   One tile is 1 unit. x runs to the right, y up; everything stands with its feet at (x, y). What happens is reported in `events`. */
self.JA = self.JA || {};
{
  const DT = 1 / 60, { min, max, abs, sign, floor, sin, cos, PI } = Math;
  const EMPTY = 0, SOLID = 1, LEDGE = 2, THORN = 3, WATER = 4, VINE = 5, ROCK = 6;
  const HERO = { w: .56, h: 1.3, run: 7.2, jump: 16.9, up: 39, down: 54, fall: 21 };
  const KINDS = {
    beetle: { w: 1, h: .75, hp: 1, speed: 1.7 },
    porcupine: { w: 1.1, h: .85, hp: 1, speed: 1.1, sharp: true },
    monkey: { w: .8, h: 1.2, hp: 1, speed: 0 },
    boar: { w: 1.5, h: 1.05, hp: 2, speed: 1.3 },
    bat: { w: .8, h: .6, hp: 1, speed: 0 },
    tusker: { w: 3, h: 2.4, hp: 4, speed: 0 },
  };
  const near = (v, to, by) => v < to ? min(to, v + by) : max(to, v - by);
  const touch = (a, b) => abs(a.x - b.x) < (a.w + b.w) / 2 && a.y < b.y + b.h && b.y < a.y + a.h;

  class Sim {
    constructor(level, { peaceful = false } = {}) {
      this.level = level; this.W = level.W; this.H = level.H; this.grid = level.grid.slice(); this.peaceful = peaceful;
      this.t = 0; this.events = []; this.spot = { ...level.start }; this.lit = -1;
      this.coins = level.coins.map(c => ({ ...c, got: false })); this.rubies = level.rubies.map(c => ({ ...c, got: false })); this.hearts = level.hearts.map(c => ({ ...c, got: false }));
      this.purse = 0; this.faints = 0; this.won = false;
      this.p = { x: level.start.x, y: level.start.y, px: level.start.x, py: level.start.y, w: HERO.w, h: HERO.h, vx: 0, vy: 0, dir: 1, ground: true, on: null, life: 3, safe: 0, late: 0, want: 0, hit: 9, climb: false, drop: 0, stun: 0, was: {} };
      this.populate();
    }
    /* Animals, floating logs and stones as they are at the start. */
    populate() {
      const { level } = this;
      this.foes = this.peaceful ? [] : level.foes.map((f, i) => ({ k: f.k, x: f.x, y: f.y, x0: f.x, y0: f.y, px: f.x, py: f.y, vx: 0, vy: 0, dir: -1, ...KINDS[f.k], state: f.k !== 'tusker' ? 'calm' : this.tamed ? 'tame' : 'sleep', t: i * .37 % 1, sore: 0, dead: 0 }));
      this.shots = [];
      this.rafts = level.rafts.map(r => ({ ...r, x: r.x0, y: r.y0, px: r.x0, py: r.y0, dx: 0, dy: 0, h: .4 }));
      this.stones = level.stones.map(s => ({ ...s, state: 'firm', t: 0, y: s.y0, py: s.y0, dy: 0, dx: 0, h: .4 }));
      if (level.arena) this.gates(EMPTY, EMPTY);
      this.boss = this.foes.find(f => f.k === 'tusker') || null;
    }
    gates(left, right) { const { a, b, y, h } = this.level.arena; for (let r = y; r < y + h; r++) { this.grid[r * this.W + a] = left; this.grid[r * this.W + b] = right; } this.shut = { left: !!left, right: !!right }; }
    say(type, more) { this.events.push({ type, ...more }); }
    tile(c, r) { return c < 0 || c >= this.W ? SOLID : r < 0 || r >= this.H ? EMPTY : this.grid[r * this.W + c]; }
    hard(c, r) { const t = this.tile(c, r); return t === SOLID || t === ROCK; }
    blocked(x, y, w, h) { for (let r = floor(y + .02); r <= floor(y + h - .02); r++) for (let c = floor(x - w / 2 + .001); c <= floor(x + w / 2 - .001); c++) if (this.hard(c, r)) return true; return false; }
    under(x, w, y, find) { for (let r = floor(y); r <= floor(y + HERO.h); r++) for (let c = floor(x - w / 2 + .1); c <= floor(x + w / 2 - .1); c++) if (this.tile(c, r) === find) return true; return false; }

    step(want) {
      this.t += DT;
      const p = this.p, pressed = want.jump && !p.was.jump, struck = want.hit && !p.was.hit;
      p.px = p.x; p.py = p.y; p.was = { jump: want.jump, hit: want.hit };
      this.carry();
      if (this.won) { p.vx = near(p.vx, 0, 40 * DT); this.move(p.vx * DT, 0); this.fallOn(); return; }
      p.safe = max(0, p.safe - DT); p.stun = max(0, p.stun - DT); p.drop = max(0, p.drop - DT); p.hit += DT;
      p.late = p.ground || p.climb ? .1 : p.late - DT; p.want = pressed ? .13 : p.want - DT;
      const x = p.stun ? 0 : want.x, vine = this.vineAt(p.x, p.y + .5);

      if (p.climb && (vine === null || p.stun)) p.climb = false;
      if (!p.climb && vine !== null && !p.stun && (want.y > .4 && p.vy < 9 || want.y < -.4 && !p.ground)) { p.climb = true; p.ground = false; p.on = null; this.say('grab'); }
      if (struck && p.hit > .34 && !p.stun) { p.hit = 0; p.blow = new Set(); if (abs(x) > .2) p.dir = sign(x); this.say('swing'); }
      if (p.hit < .2) this.strike();

      if (p.climb) {
        p.vx = 0; p.vy = want.y * 4.6;
        p.x = near(p.x, vine, 6 * DT);
        if (abs(x) > .2) p.dir = sign(x);
        if (p.want > 0) { p.want = 0; p.climb = false; p.vx = x * HERO.run; p.vy = want.y < -.4 ? 0 : HERO.jump * .86; p.late = 0; p.rising = true; this.say('jump'); }
        else { if (this.vineAt(p.x, p.y + .5 + p.vy * DT) === null && p.vy > 0) p.vy = 0; this.move(0, p.vy * DT); if (p.ground && want.y < 0) p.climb = false; else p.ground = false; }
      } else {
        const pace = p.ground ? 62 : 40;
        p.vx = near(p.vx, x * HERO.run, (abs(x) > .1 ? pace : p.ground ? 70 : 24) * DT);
        if (abs(x) > .2 && p.hit > .2) p.dir = sign(x);
        if (want.y < -.6 && p.ground && !p.on && this.onLedge()) { p.drop = .22; p.ground = false; }
        if (p.want > 0 && p.late > 0 && !p.stun) { p.vy = HERO.jump; p.want = p.late = 0; p.ground = false; p.on = null; p.rising = true; this.say('jump', { x: p.x, y: p.y }); }
        if (p.rising && !want.jump && p.vy > 0) { p.vy *= .5; p.rising = false; }
        if (p.vy <= 0) p.rising = false;
        if (!p.ground) p.vy = max(-HERO.fall, p.vy - (p.vy > 0 ? HERO.up : HERO.down) * DT);
        const fast = p.vy, air = !p.ground;
        this.move(p.vx * DT, p.vy * DT); this.fallOn();
        if (air && p.ground && fast < -7) this.say('land', { x: p.x, y: p.y, hard: -fast });
      }
      this.springs(); this.gather(); this.dangers();
      if (!this.peaceful) { this.animals(); this.missiles(); }
      // The hidden door leads on again as soon as the hero has stepped away from it.
      const d = this.level.door, there = !!d && touch(p, { ...d, w: .7, h: 1.6 }); if (there && !this.there) this.say('door', d); this.there = there;
      const b = this.level.bell;
      if (b && touch(p, { x: b.x, y: b.y, w: 1.5, h: 2.6 })) { this.won = true; p.climb = false; this.say('bell', b); }
    }
    vineAt(x, y) { for (const c of [floor(x), floor(x - .28), floor(x + .28)]) if (this.tile(c, floor(y)) === VINE) return c + .5; return null; }
    onLedge() { const p = this.p, r = floor(p.y - .05); let any = false; for (let c = floor(p.x - p.w / 2); c <= floor(p.x + p.w / 2); c++) { if (this.hard(c, r)) return false; if (this.tile(c, r) === LEDGE) any = true; } return any; }

    // Logs swim to and fro and take along whoever stands on them; loose stones drop a moment after they are stepped on.
    carry() {
      const p = this.p;
      for (const r of this.rafts) { r.px = r.x; r.py = r.y; const a = (this.t / r.period + (r.phase || 0)) * 2 * PI, k = (1 - cos(a)) / 2; r.x = r.x0 + r.mx * k; r.y = r.y0 + r.my * k; r.dx = r.x - r.px; r.dy = r.y - r.py; }
      for (const s of this.stones) {
        s.py = s.y; s.t += DT;
        if (s.state === 'firm' && p.on === s) { s.state = 'loose'; s.t = 0; this.say('creak', { x: s.x, y: s.y }); }
        else if (s.state === 'loose' && s.t > .55) { s.state = 'gone'; s.t = 0; if (p.on === s) { p.on = null; p.ground = false; } }
        else if (s.state === 'gone') { s.y = s.y0 - 26 * s.t * s.t; if (s.t > 2.6) { s.state = 'firm'; s.y = s.py = s.y0; } }
      }
      if (p.on) { if (!this.blocked(p.x + p.on.dx, p.y + .05, p.w, p.h - .05)) p.x += p.on.dx; p.y = p.on.y + p.on.h; }
    }
    move(dx, dy) {
      const p = this.p;
      if (dx) {
        const short = floor(p.y) + 1 - p.y;
        if (!this.blocked(p.x + dx, p.y, p.w, p.h)) p.x += dx;
        // Feet that come a little short of an edge still find it, in the air and from a log that lies lower than the bank.
        else if ((!p.ground || p.on) && !p.climb && p.vy < 3 && short < .34 && !this.blocked(p.x + dx, p.y + short, p.w, p.h)) { p.x += dx; p.y += short; }
        else { const e = dx > 0 ? floor(p.x + p.w / 2 + dx) - p.w / 2 - .001 : floor(p.x - p.w / 2 + dx) + 1 + p.w / 2 + .001; if (!this.blocked(e, p.y, p.w, p.h)) p.x = e; p.vx = 0; }
      }
      p.ground = false; const y0 = p.y;
      if (dy > 0) {
        if (!this.blocked(p.x, p.y + dy, p.w, p.h)) p.y += dy;
        // A head that only just catches a corner slips round it.
        else { const slip = [.14, -.14, .28, -.28].find(s => !this.blocked(p.x + s, p.y + dy, p.w, p.h) && !this.blocked(p.x + s, p.y, p.w, p.h)); if (slip) { p.x += slip; p.y += dy; } else { p.y = floor(p.y + p.h + dy) - p.h - .001; p.vy = 0; p.rising = false; } }
        return;
      }
      let y = p.y + dy; p.landed = null;
      for (let r = floor(y0 + .001); r >= floor(y - .001); r--) for (let c = floor(p.x - p.w / 2 + .001); c <= floor(p.x + p.w / 2 - .001); c++) {
        const t = this.tile(c, r), top = r + 1;
        if ((t === SOLID || t === ROCK || t === LEDGE && !p.drop && !p.climb) && top <= y0 + .02 && top >= y - .001) { y = max(y, top); p.ground = true; }
      }
      for (const s of [...this.rafts, ...this.stones]) { if (s.state === 'gone') continue; const top = s.y + s.h; if (!p.drop && !p.climb && abs(p.x - s.x) < (s.w + p.w) / 2 && y0 + .02 >= min(top, s.py + s.h) && y <= top + .001) { if (top >= y - .001) { y = top; p.ground = true; p.landed = s; } } }
      p.y = y; if (p.ground) p.vy = 0;
    }
    fallOn() { const p = this.p; if (!p.ground && p.vy <= 0 && !p.drop && !p.climb) { const v = p.vy; this.move(0, -.03); if (!p.ground) { p.y += .03; p.vy = v; } } p.on = p.ground ? p.landed : null; }

    springs() { const p = this.p; for (const m of this.level.springs) if (p.vy <= 0 && abs(p.x - m.x) < .75 && p.y < m.y + .75 && p.y > m.y - .1) { p.vy = 23.5; p.y = m.y + .76; p.ground = p.rising = false; p.on = null; p.late = 0; this.say('boing', m); } }
    gather() {
      const p = this.p, cx = p.x, cy = p.y + .65;
      for (const c of this.coins) if (!c.got && abs(c.x - cx) < .62 && abs(c.y - cy) < .95) { c.got = true; this.purse++; this.say('coin', c); if (this.purse % 50 === 0 && p.life < 3) { p.life++; this.say('heart', c); } }
      this.rubies.forEach((c, i) => { if (!c.got && abs(c.x - cx) < .7 && abs(c.y - cy) < 1) { c.got = true; this.say('ruby', { ...c, i }); } });
      for (const c of this.hearts) if (!c.got && p.life < 3 && abs(c.x - cx) < .7 && abs(c.y - cy) < 1) { c.got = true; p.life++; this.say('heart', c); }
      this.level.lamps.forEach((l, i) => { if (i > this.lit && abs(l.x - p.x) < .8 && abs(l.y - p.y) < 2.5) { this.lit = i; this.spot = { x: l.x, y: l.y }; this.say('lamp', { ...l, i }); } });
    }
    dangers() {
      const p = this.p;
      if (p.y < -2.5 || this.tile(floor(p.x), floor(p.y + .45)) === WATER) { this.say(p.y < -2.5 ? 'fell' : 'splash', { x: p.x, y: p.y }); this.lose(true); }
      else if (!p.safe && this.under(p.x, p.w, p.y + .05, THORN)) this.hurt(p.x + p.dir, 13);
    }
    hurt(from, up = 9) {
      const p = this.p;
      if (p.safe || this.won) return;
      p.vx = p.x < from ? -6 : 6; p.vy = up; p.ground = p.climb = p.rising = false; p.on = null; p.stun = .28; this.say('hurt', { x: p.x, y: p.y });
      this.lose(false);
    }
    lose(back) {
      const p = this.p;
      p.life--; p.safe = 1.6;
      if (p.life > 0 && !back) return;
      if (p.life <= 0) { this.faints++; p.life = 3; this.say('faint', { x: p.x, y: p.y }); this.populate(); } else this.say('return');
      if (this.boss && !this.tamed && this.boss.state !== 'sleep') this.populate();
      Object.assign(p, { x: this.spot.x, y: this.spot.y, px: this.spot.x, py: this.spot.y, vx: 0, vy: 0, on: null, ground: true, climb: false, stun: 0, hit: 9 });
    }

    /* The staff reaches a tile and a half in front, and a little above and below. */
    strike() {
      const p = this.p, box = { x: p.x + p.dir * .95, y: p.y - .2, w: 1.7, h: 1.75 };
      for (const f of this.foes) if (!f.dead && !p.blow.has(f) && touch(box, f)) { p.blow.add(f); this.wound(f, p.dir); }
      for (const s of this.shots) if (!s.done && !s.back && touch(box, { x: s.x, y: s.y - .3, w: .6, h: .6 })) { s.back = true; s.vx = p.dir * 13; s.vy = 4; this.say('parry', s); }
      for (let r = floor(box.y); r <= floor(box.y + box.h); r++) for (let c = floor(box.x - box.w / 2); c <= floor(box.x + box.w / 2); c++) if (this.tile(c, r) === ROCK) this.crack(c, r);
    }
    // One blow brings down the whole heap.
    crack(c, r) { const heap = [[c, r]]; while (heap.length) { const [a, b] = heap.pop(); if (this.tile(a, b) !== ROCK) continue; this.grid[b * this.W + a] = EMPTY; this.say('crack', { x: a + .5, y: b, c: a, r: b }); heap.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); } }
    // `dir` points away from the hero: that way a beaten animal flies, and a boar trots off before it tries again.
    wound(f, dir) {
      if (f.k === 'tusker' && f.state === 'tame') return false;
      if (f.k === 'tusker' && f.state !== 'dizzy') { this.say('clank', { x: f.x, y: f.y + 1 }); return false; }
      f.hp--; f.sore = .25; this.say('whack', { x: f.x, y: f.y + f.h / 2, k: f.k });
      if (f.k === 'tusker') { f.state = 'rage'; f.t = 0; }
      if (f.hp > 0) { if (f.k === 'boar') { f.state = 'calm'; f.t = -.5; f.dir = dir; } return true; }
      if (f.k === 'tusker') { this.tamed = true; f.state = 'tame'; f.t = 0; this.gates(EMPTY, EMPTY); this.shots = []; this.say('tame', { x: f.x, y: f.y }); return true; }
      f.dead = .001; f.vx = dir * 4; f.vy = 9; this.say('beaten', { x: f.x, y: f.y, k: f.k });
      return true;
    }
    animals() {
      const p = this.p, ahead = f => { const x = f.x + f.dir * (f.w / 2 + .1), r = floor(f.y + .1); return { wall: this.hard(floor(x), r) || this.tile(floor(x), r) === THORN, edge: !this.hard(floor(x), r - 1) && this.tile(floor(x), r - 1) !== LEDGE }; };
      for (const f of this.foes) {
        f.px = f.x; f.py = f.y; f.t += DT; f.sore = max(0, f.sore - DT);
        if (f.dead) { f.dead += DT; f.vy -= 40 * DT; f.x += f.vx * DT; f.y += f.vy * DT; continue; }
        const dx = p.x - f.x, dy = p.y - f.y;
        if (abs(dx) > 24) continue;
        if (f.k === 'beetle' || f.k === 'porcupine' || f.k === 'boar' && f.state === 'calm') {
          const a = ahead(f); if (a.wall || a.edge) f.dir *= -1; else f.x += f.dir * f.speed * DT;
          if (f.k === 'boar' && f.t > .4 && abs(dx) < 8 && abs(dy) < 1.6 && !this.won) { f.state = 'snort'; f.t = 0; f.dir = sign(dx) || 1; this.say('snort', f); }
        } else if (f.k === 'boar') {
          if (f.state === 'snort') { if (f.t > .55) { f.state = 'charge'; f.t = 0; } }
          else { const a = ahead(f); if (a.wall || a.edge || f.t > 1.6) { f.state = 'calm'; f.t = -.7; if (a.wall || a.edge) f.dir *= -1; } else f.x += f.dir * 9 * DT; }
        } else if (f.k === 'monkey') {
          f.dir = sign(dx) || 1;
          if (abs(dx) < 10 && abs(dy) < 7 && f.t > 2.3) { f.t = 0; const T = .85, x = f.x + f.dir * .4, y = f.y + 1.2; this.shots.push({ k: 'mango', x, y, px: x, py: y, vx: max(-9, min(9, (p.x - x) / T)), vy: max(2, min(17, (p.y + .6 - y) / T + 9 * T)), g: 18, t: 0 }); this.say('throw', f); }
        } else if (f.k === 'bat') {
          if (f.state === 'calm') { if (abs(dx) < 6.5 && dy < 1 && dy > -9) { f.state = 'fly'; f.t = 0; f.dir = sign(dx) || 1; f.low = max(p.y + .3, f.y0 - 7); this.say('flap', f); } }
          else { f.x += f.dir * 4.6 * DT; const k = min(1, f.t / 1.1); f.y = f.y0 + (f.low - f.y0) * sin(k * PI / 2) + sin(f.t * 5) * .35 * k; if (abs(f.x - f.x0) > 9 && sign(f.x - f.x0) === f.dir) f.dir *= -1; if (f.t > 1.1) f.low = near(f.low, max(f.y0 - 7, p.y + .5), .7 * DT); }
        } else this.fight(f, dx);
        if (f.state === 'tame' || !touch(p, { ...f, w: f.w * .86, h: f.h * .92 }) || p.safe && p.vy >= 0) continue;
        // Coming down on its back beats it, unless its back is all quills.
        if (p.vy < -1 && p.py > f.y + f.h * .45 && !f.sharp) { const hit = this.wound(f, -sign(dx) || 1); p.vy = p.was.jump ? 17 : 12.5; p.rising = false; if (f.k !== 'tusker' || hit) p.safe = max(p.safe, .12); else p.vx = sign(dx) * 7; if (f.k === 'tusker') p.safe = max(p.safe, .5); this.say('stomp', { x: f.x, y: f.y + f.h }); }
        else if (!(f.k === 'tusker' && (f.state === 'dizzy' || f.state === 'sleep'))) this.hurt(f.x);
      }
      this.foes = this.foes.filter(f => f.dead < 1.3);
    }
    /* The old tusker: paws the ground, charges, and is dizzy for a while once he has run into the wall. Four taps in all and he is tame. */
    fight(f, dx) {
      const { a, b, y } = this.level.arena, p = this.p, left = a + 1 + f.w / 2, right = b - f.w / 2;
      if (f.state === 'tame') return;
      if (f.state === 'sleep') { if (p.x > a + 2.5 && p.ground) { f.state = 'wake'; f.t = 0; this.gates(SOLID, SOLID); this.say('roar', f); } return; }
      if (f.state === 'wake' || f.state === 'rage') { f.dir = sign(dx) || 1; if (f.t > (f.state === 'wake' ? 1.4 : .7)) { f.state = 'paw'; f.t = 0; this.say('snort', f); } }
      else if (f.state === 'paw') { if (f.t < .3) f.dir = sign(dx) || 1; if (f.t > .5 + f.hp * .1) { f.state = 'charge'; f.t = 0; f.vx = 0; } }
      else if (f.state === 'charge') {
        f.vx = near(f.vx, f.dir * (13.5 - f.hp), 30 * DT); f.x += f.vx * DT;
        if (f.x < left || f.x > right) { f.x = max(left, min(right, f.x)); f.state = 'dizzy'; f.t = 0; this.say('slam', { x: f.x + f.dir * 1.5, y: f.y }); if (f.hp < 4) for (let i = 0; i < 5 - f.hp; i++) { const x = max(a + 2, min(b - 1, i ? a + 2 + (this.t * 7.3 + i * 5.7) % (b - a - 3) : p.x)); this.shots.push({ k: 'stone', x, y: y + 11 + i * 1.5, px: x, py: y + 11, vx: 0, vy: 0, g: 16, t: 0, floor: y }); } }
      } else if (f.state === 'dizzy' && f.t > 2.1) { f.state = 'rage'; f.t = .2; }
    }
    missiles() {
      const p = this.p;
      for (const s of this.shots) {
        s.px = s.x; s.py = s.y; s.t += DT; s.vy -= s.g * DT; s.x += s.vx * DT; s.y += s.vy * DT;
        if (s.back) for (const f of this.foes) if (!f.dead && touch({ x: s.x, y: s.y - .3, w: .6, h: .6 }, f)) { s.done = true; this.wound(f, sign(s.vx)); }
        if (!s.done && !s.back && !p.safe && touch(p, { x: s.x, y: s.y - .25, w: .5, h: .5 })) { s.done = true; this.hurt(s.x); }
        if (s.t > 5 || (s.k === 'stone' ? s.y < s.floor + .3 : this.hard(floor(s.x), floor(s.y)))) s.done = true;
        if (s.done) this.say('splat', { x: s.x, y: s.y, k: s.k });
      }
      this.shots = this.shots.filter(s => !s.done);
    }
  }
  JA.Sim = Sim; JA.TILE = { EMPTY, SOLID, LEDGE, THORN, WATER, VINE, ROCK }; JA.HERO = HERO; JA.DT = DT;
}
