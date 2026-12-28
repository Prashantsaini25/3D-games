/* One drive: the player's car, what it touches, the points and the streak. Nothing here touches the page. */
(() => {
  const TR = globalThis.TR, { PAVED, WALL, KERB, LEG, LEGS, END, legAt } = TR.road, { clamp, mix, random } = TR.math;

  const CAR = { l: 4.05, w: 1.68 };
  const TOP = 42, STEP = 3, MOST = 8;                              // top speed in m/s, what each step of the streak adds to it, the highest step
  const CLOSE = 1, HOLD = 5;                                      // how near counts as close (metres), and how long a streak lives without news (seconds)
  const HORNS = 3, REFILL = 9;

  class Run {
    constructor({ city = 0, seed = Math.random() * 1e9 | 0, at = city * LEG + 30 } = {}) {
      const s = at; this.city = city; this.random = random(seed); this.traffic = new TR.Traffic(this.random, s);
      this.me = { ...CAR, s, x: 0, v: 16, vx: 0, a: 0, yaw: 0, spin: 0, brake: false, gravel: false }; this.from = s; this.time = 0; this.state = 'drive'; this.after = 0; this.events = [];
      this.points = 0; this.times = 1; this.left = 0; this.passed = 0; this.closest = 0; this.top = 0; this.best = 1; this.horns = HORNS; this.refill = 0; this.leg = city; this.idle = 0; this.lastClose = { t: -9, side: 0 };
    }
    get hard() { return clamp((this.me.s / LEG) / LEGS * .85 + .08); }
    say(kind, more = {}) { this.events.push({ kind, ...more }); }
    // the speed the car can reach now
    get limit() { return TOP + STEP * (this.times - 1); }

    // input: { gas, brake, lift: the finger is off the screen, steer: -1 to 1 for keys, aim: where the finger wants the car to be, or null }
    step(dt, input) { const n = Math.max(1, Math.ceil(dt / .011)); for (let k = 0; k < n; k++) this.part(dt / n, input); }
    part(dt, input) {
      this.time += dt; const { me, traffic } = this;
      if (this.state === 'drive') this.drive(dt, input); else this.slide(dt);
      traffic.step(dt, me, this.hard); if (this.state !== 'drive') return;
      this.meet(dt);
      if (this.horns < HORNS && (this.refill += dt) > REFILL) { this.refill = 0; this.horns++; }
      if (this.times > 1 && (this.left -= dt) <= 0) { this.times--; this.left = this.times > 1 ? 1.6 : 0; this.say('fade'); }
      if (legAt(me.s) > this.leg) { this.leg = legAt(me.s); this.points += 500 * this.leg; this.say('city', { city: this.leg, points: 500 * this.leg }); }
      if (me.s >= END) { this.points += 5000; this.state = 'done'; this.say('arrive', { points: 5000 }); }
    }

    drive(dt, { gas = 0, brake = 0, lift = 0, steer = 0, aim = null }) {
      const { me } = this, reach = me.w / 2, limit = this.limit;
      // Speed: the last bit towards the top comes slowly. Without gas the car rolls on at town speed and keeps a distance by itself.
      this.idle = gas ? 0 : this.idle + dt; let a;
      if (brake) a = -14; else if (gas) a = me.v < limit ? 1.2 + 8.2 * (1 - (me.v / limit) ** 2) : -2.2; else a = me.v > 12 ? (lift && this.idle > .14 ? -10.5 : -3.5) : (12 - me.v) * 2;
      if (!gas) { const ahead = this.next(60); if (ahead && ahead.gap < 5 + Math.max(0, (me.v - ahead.v) * 1.15)) a = Math.min(a, clamp((ahead.v - me.v) * 3 - 1, -15, 0)); }
      me.gravel = me.x - reach < PAVED; if (me.gravel && me.v > 24) a = Math.min(a, -9);
      me.brake = a < -5; me.a = a; me.v = Math.max(brake ? 0 : 3, me.v + a * dt); this.top = Math.max(this.top, me.v);

      // Steering: a finger says where to go, keys say which way.
      const fastest = 3.2 + Math.min(me.v, 45) * .17; let want;
      if (aim !== null) want = clamp((clamp(aim, WALL + reach, KERB - reach) - me.x) * 9.5, -fastest, fastest); else want = steer * fastest * .86;
      me.vx += (want - me.vx) * (1 - Math.exp(-dt * (aim !== null ? 17 : 11))); me.x += me.vx * dt; me.yaw = Math.atan2(me.vx, Math.max(9, me.v));
      if (me.x > KERB - reach) this.rub(KERB - reach, 1); else if (me.x < WALL + reach) this.rub(WALL + reach, -1);
      me.s += me.v * dt; this.points += me.v * dt * .1 * this.times;
    }
    // along the kerb or the barrier
    rub(x, side) { const { me } = this; me.x = x; if (me.vx * side > 1.5) this.scrape(side, null); else if (me.v > 20) me.v -= .15; me.vx = Math.min(0, me.vx * side) * side; }
    next(far) { const { me } = this; let best = null; for (const o of this.traffic.list) { const gap = o.s - o.l / 2 - me.s - me.l / 2; if (o.s > me.s && gap < far && Math.abs(o.x - me.x) < (o.w + me.w) / 2 && (!best || gap < best.gap)) best = { gap, v: o.v, o }; } return best; }

    // ---- What the car comes near to ----
    meet() {
      const { me } = this;
      for (const o of this.traffic.list) {
        const dx = o.x - me.x, wide = (o.w + me.w) / 2 - .08, long = (o.l + me.l) / 2 - .12, ds = o.s - me.s, side = Math.sign(dx) || 1, room = Math.abs(dx) - wide;
        if (Math.abs(ds) < long + .4) o.gap = Math.min(o.gap, room);
        if (Math.abs(ds) < long && room < 0) { this.touch(o, side, room, ds, long); if (this.state !== 'drive') return; continue; }
        if (!o.met && ds < 0 && me.v > o.v) { o.met = true; this.overtake(o, side); }
      }
    }
    overtake(o, side) {
      const { me } = this, fast = me.v - o.v; if (Math.abs(o.x - me.x) > 7.5) return; this.passed++;
      const near = o.gap < CLOSE && fast > 5 && !o.asked && Math.abs(o.x - me.x) < 4;
      if (!near) { this.points += 10 * this.times; if (this.times > 1) this.left = Math.min(HOLD, this.left + .8); this.say('pass', { o, side, points: 10 * this.times, fast }); return; }
      this.closest++; const both = this.time - this.lastClose.t < .4 && this.lastClose.side === -side; this.lastClose = { t: this.time, side };
      if (this.times < MOST) { this.times++; this.best = Math.max(this.best, this.times); } this.left = HOLD; const points = (both ? 100 : 40) * this.times; this.points += points; this.say(both ? 'between' : 'close', { o, side, points, fast });
    }
    touch(o, side, room, ds, long) {
      const { me } = this, fast = me.v - o.v, deep = long - Math.abs(ds);
      if (ds > 0 && fast > 0 && -room > .42 && deep < 1.6) {       // right into the back of somebody
        if (fast > 6.5) { this.crash(o, side, fast); return; }
        me.s = o.s - long - .02; me.v = Math.max(0, o.v - 1.5); o.v += 1; this.lose(); this.say('bump', { o, fast }); return;
      }
      if (ds < 0 && -room > .42 && deep < 1.6) { o.v = Math.max(0, me.v - 2); o.s = me.s - long - .05; me.v += .5; this.say('bump', { o, fast: -fast }); return; }        // somebody into ours
      me.x -= side * (-room + .02); if (me.vx * side > 0) this.scrape(side, o); me.vx = -side * 2.2; if (!o.move && o.lane !== undefined) o.x += side * .04;
    }
    scrape(side, o) { const { me } = this; if (this.time - (this.scraped || -9) > .35) { me.v = Math.max(8, me.v * .84); this.lose(); this.say('scrape', { side, o }); } this.scraped = this.time; }
    lose() { if (this.times > 1) this.say('lost'); this.times = 1; this.left = 0; }
    crash(o, side, fast) {
      const { me } = this; this.state = 'crash'; this.after = 0; o.hit = true; o.v = Math.min(o.v + fast * .3, me.v); me.v = o.v * .75; me.vx = -side * (1.5 + fast * .07); me.spin = side * clamp(1.4 + fast * .06, 1.6, 4.2); me.brake = true; me.s = o.s - (o.l + me.l) / 2 + .1; this.lose(); this.say('crash', { o, side, fast });
    }
    // after the crash the car spins to a stop
    slide(dt) {
      const { me } = this; this.after += dt; if (this.state === 'done') { me.v = Math.max(20, me.v - 5 * dt); me.x += (0 - me.x) * dt; me.vx = 0; me.yaw *= 1 - dt * 3; me.s += me.v * dt; return; }
      const slow = Math.exp(-dt * 1.7); me.v *= slow; me.vx *= slow; me.yaw += me.spin * dt; me.spin *= Math.exp(-dt * 1.5); const half = Math.abs(Math.cos(me.yaw)) * me.w / 2 + Math.abs(Math.sin(me.yaw)) * me.l / 2; me.x = clamp(me.x + me.vx * dt, WALL + half, KERB - half); me.s += me.v * dt;
    }

    honk() {
      if (this.state !== 'drive') return; const moved = this.horns ? this.traffic.honk(this.me) : [];
      if (moved.length) this.horns--; this.say('horn', { moved });
    }
    get score() { return Math.floor(this.points / 10) * 10; }
  }
  TR.Run = Run; TR.rules = { CAR, TOP, STEP, MOST, CLOSE, HOLD, HORNS, REFILL };
})();
