/* The traffic: what drives on the road, how fast, and how it behaves. Everybody keeps a distance, brakes for slower ones,
   and shows the indicator before changing lanes. Nothing here touches the page. */
(() => {
  const TR = globalThis.TR, { LANES, ONCOMING, LEG, legAt, END, BRIDGE } = TR.road, { clamp, mix } = TR.math;
  const KMH = 1 / 3.6;

  // Length and width in metres, the usual speed in km/h, how lively it is, how long a lane change takes
  const TYPES = {
    tractor: { l: 7.2, w: 2.0, v: [26, 32], pull: .8, turn: 2.6, arts: 3 },
    auto: { l: 2.75, w: 1.36, v: [40, 50], pull: 1.6, turn: 1.25, arts: 3 },
    tempo: { l: 3.9, w: 1.56, v: [48, 60], pull: 1.4, turn: 1.6, arts: 4 },
    truck: { l: 8.6, w: 2.44, v: [50, 62], pull: 1, turn: 2.3, arts: 6 },
    tanker: { l: 9.2, w: 2.44, v: [50, 60], pull: .9, turn: 2.4, arts: 2 },
    bus: { l: 10.4, w: 2.5, v: [66, 80], pull: 1.3, turn: 2.2, arts: 3 },
    taxi: { l: 4.0, w: 1.6, v: [66, 84], pull: 2, turn: 1.5, arts: 1 },
    hatch: { l: 3.55, w: 1.56, v: [74, 94], pull: 2.2, turn: 1.4, arts: 7 },
    sedan: { l: 4.4, w: 1.7, v: [80, 100], pull: 2.4, turn: 1.4, arts: 7 },
    suv: { l: 4.4, w: 1.8, v: [84, 104], pull: 2.4, turn: 1.4, arts: 5 },
  };
  // Who drives where: for each leg, how often each kind is met in the left, middle and right lane
  const WHO = [
    [{ auto: 5, tempo: 3, tractor: 2, truck: 2, hatch: 1 }, { hatch: 4, truck: 3, taxi: 3, tempo: 2, bus: 1, sedan: 1 }, { sedan: 3, suv: 4, hatch: 4, bus: 1 }],
    [{ tractor: 2, truck: 5, tempo: 3, auto: 1 }, { truck: 5, bus: 2, hatch: 3, suv: 1, tempo: 1 }, { suv: 4, sedan: 2, bus: 2, truck: 1, hatch: 2 }],
    [{ tractor: 3, truck: 4, tempo: 3, auto: 2 }, { truck: 4, bus: 3, hatch: 3, tanker: 2 }, { suv: 3, sedan: 3, bus: 2, hatch: 2, truck: 1 }],
    [{ truck: 6, tanker: 4, tempo: 2 }, { truck: 5, tanker: 3, bus: 3, hatch: 2, sedan: 1 }, { sedan: 4, suv: 4, bus: 2, truck: 1 }],
    [{ truck: 4, tempo: 3, auto: 3, taxi: 1, tanker: 1 }, { truck: 3, taxi: 4, bus: 3, hatch: 2 }, { taxi: 2, suv: 4, sedan: 3, bus: 2 }],
  ];
  const AHEAD = 470, BEHIND = 90, FLOW = 16;                       // where vehicles come and go, and the usual speed of the traffic in m/s

  class Traffic {
    constructor(random, s) { this.random = random; this.list = []; this.oncoming = []; this.ids = 0; this.due = 0; this.dueBack = 3; this.dueOther = 0; this.time = 0; this.last = ''; this.calmUntil = s + 420; this.fill(s); }
    // The road is not empty when the drive begins: easy groups from 85 metres on, and the other side is busy too.
    fill(s) { const leg = legAt(s), r = this.random; for (let d = 85; d < AHEAD - 30;) d += this.group(s + d, 0, leg) + mix(56, 46, d / AHEAD) * (.85 + .4 * r()); for (let d = 40; d < AHEAD; d += 22 + 40 * r()) this.other(s + d, leg); }
    other(s, leg) { const k = Math.floor(this.random() * 3), type = this.pick(WHO[leg][2 - k]); if (type === 'tractor') return; const o = this.make(type, 0, s); o.x = ONCOMING[2 - k] + (this.random() - .5) * .4; o.v = -this.between(TYPES[type].v) * KMH; if (this.oncoming.every(q => Math.abs(q.x - o.x) > 2 || Math.abs(q.s - o.s) > (q.l + o.l) / 2 + 9)) this.oncoming.push(o); }
    pick(from) { const all = Object.entries(from); let r = this.random() * all.reduce((n, [, w]) => n + w, 0); for (const [k, w] of all) if ((r -= w) <= 0) return k; return all[0][0]; }
    between([a, b]) { return a + (b - a) * this.random(); }

    make(type, lane, s, v) {
      const t = TYPES[type], v0 = v || this.between(t.v) * KMH;
      return { id: ++this.ids, type, l: t.l, w: t.w, pull: t.pull, turn: t.turn, lane, x: LANES[lane] + (this.random() - .5) * .3, s, v: v0, v0, a: 0, move: null, blink: 0, brake: false, rest: 1 + this.random() * 4, gap: 9, met: false, asked: false, art: Math.floor(this.random() * t.arts), sway: this.random() * 9 };
    }
    // Is there room at this place in this lane? Whoever comes near fast needs more of it.
    room(lane, s, l, front = 9, back = 9, not = null, v = 0) {
      const x = LANES[lane]; return this.list.every(o => o === not || !(Math.abs(o.x - x) < 2.9 || (o.move && Math.abs(o.move.to - x) < 1)) || o.s - o.l / 2 - (s + l / 2) > front + (not ? Math.max(0, v - o.v) * 1.5 : 0) || s - l / 2 - (o.s + o.l / 2) > back + (not ? Math.max(0, o.v - v) * 1.8 : 0));
    }
    put(type, lane, s, v) { const l = TYPES[type].l; for (let k = 0; k < 4; k++, s += 14) if (this.room(lane, s, l)) { const o = this.make(type, lane, s, v); this.list.push(o); return o; } return null; }

    // ---- New traffic comes in small groups, each of them a little task: around, between, or right through ----
    group(s, hard, leg) {
      const who = lane => this.pick(WHO[leg][lane]), r = this.random, speed = type => this.between(TYPES[type].v) * KMH, flip = r() < .5, other = lane => flip ? 2 - lane : lane;
      const kinds = { one: 3 - 2 * hard, two: 3, stairs: 1 + 2 * hard, weave: 3 * hard, line: 1.4, race: .6 + 1.6 * hard, swarm: leg === 0 || leg === 4 ? 1.3 : 0, rest: .8 - .5 * hard }; delete kinds[this.last]; const kind = this.last = this.pick(kinds);
      const slow = (...types) => Math.min(...types.map(speed));
      if (kind === 'one') { const lane = Math.floor(r() * 3); this.put(who(lane), lane, s); return 0; }
      if (kind === 'two') { const free = Math.floor(r() * 3), lanes = [0, 1, 2].filter(l => l !== free), types = lanes.map(who), v = slow(...types); lanes.forEach((l, k) => this.put(types[k], l, s + k * r() * 8, v)); return 6; }
      if (kind === 'stairs') { const types = [0, 1, 2].map(l => who(other(l))), v = slow(...types), step = 27 + 9 * r(); types.forEach((t, k) => this.put(t, other(k), s + k * step, v)); return 2 * step; }
      if (kind === 'weave') { const step = 52 + 14 * r(), types = [who(other(0)), who(1), who(1), who(other(2))], v = slow(...types); this.put(types[0], other(0), s, v); this.put(types[1], 1, s + 3 * r(), v); this.put(types[2], 1, s + step, v); this.put(types[3], other(2), s + step + 3 * r(), v); return step; }
      if (kind === 'line') { const lane = r() < .5 ? 0 : 1, n = 3 + Math.floor(r() * 2), v = this.between([50, 58]) * KMH; for (let k = 0; k < n; k++) this.put(k && r() < .3 ? 'tanker' : 'truck', lane, s + k * (15 + 4 * r()), v); this.put(who(2), 2, s + 20 * r()); return n * 15; }
      if (kind === 'race') { const v = this.between([50, 56]) * KMH, l = r() < .5 ? 0 : 1; this.put('truck', l, s, v); this.put(r() < .5 ? 'truck' : 'bus', l + 1, s - 6 - 8 * r(), v + 1.2); return 8; }        // one truck overtakes another, very slowly
      if (kind === 'swarm') { const v = this.between([42, 50]) * KMH; for (let k = 0; k < 4; k++) this.put(leg === 4 && r() < .4 ? 'taxi' : 'auto', k % 2, s + k * (8 + 3 * r()), v); return 26; }
      return 25;
    }

    step(dt, me, hardness) {
      this.time += dt; const { list, random: r } = this, leg = legAt(me.s);
      const front = list.reduce((n, o) => n + (o.s > me.s), 0); this.due -= Math.max(0, me.v - FLOW) * dt;
      if (this.due <= 0 && front < mix(22, 40, hardness) && me.s + AHEAD < END + 200) { const hard = me.s < this.calmUntil ? 0 : hardness, long = this.group(me.s + AHEAD, hard, leg); this.due = long + mix(48, 20, hard) * (.8 + .45 * r()); }
      if ((this.dueBack -= dt) <= 0) { this.dueBack = 2.2 + 2.5 * r(); const lane = Math.floor(r() * 3), type = this.pick(WHO[leg][lane]), v = this.between(TYPES[type].v) * KMH; if (front < 14 && v > me.v + 3 && this.room(lane, me.s - BEHIND + 12, TYPES[type].l, 14, 14)) this.put(type, lane, me.s - BEHIND + 12, v); }
      if ((this.dueOther -= dt) <= 0) { this.dueOther = (.35 + .9 * r()) * 34 / (me.v + 24); this.other(me.s + AHEAD + 40 * r(), leg); }
      for (const o of this.oncoming) o.s += o.v * dt;
      this.oncoming = this.oncoming.filter(o => o.s > me.s - 30);

      list.sort((a, b) => a.s - b.s);
      for (let i = 0; i < list.length; i++) this.drive(list[i], i, me, dt, hardness);
      for (const o of list) { o.v = Math.max(0, o.v + o.a * dt); o.s += o.v * dt; o.brake = o.a < -1.1 || o.v < .5; }
      for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length && list[k].s - list[i].s < 12; k++) this.apart(list[i], list[k]);
      if ((this.look = (this.look || 0) - dt) <= 0) { this.look = .3; this.loosen(me); }
      this.list = list.filter(o => o.s > me.s - BEHIND - 25 && o.s < me.s + AHEAD + 260);
    }

    // Nobody drives through anybody: the one behind falls back, or two side by side make a little room.
    apart(a, b) {
      const wide = (a.w + b.w) / 2 + .1 - Math.abs(a.x - b.x), long = (a.l + b.l) / 2 + .3 - Math.abs(a.s - b.s); if (wide <= 0 || long <= 0 || a.hit || b.hit) return;
      const [back, front] = a.s < b.s ? [a, b] : [b, a]; if (long < 2.2) { back.s -= long * .3; back.v = Math.min(back.v, front.v); return; }
      const side = Math.sign(a.x - b.x) || 1; for (const [o, k] of [[a, side], [b, -side]]) { if (o.move) { o.move.from = o.x; o.move.to = LANES[o.lane = LANES.reduce((n, x, i) => Math.abs(x - o.x) < Math.abs(LANES[n] - o.x) ? i : n, 0)]; o.move.t = 0; o.move.wait = 0; } o.x += k * Math.min(.03, wide / 2); }
    }
    // Three side by side are a wall. Before the player reaches it, the quickest of them hurries and the slowest hangs back.
    loosen(me) {
      const near = this.list.filter(o => !o.hit && o.s - me.s > 3 && o.s - me.s < 230), waiting = me.v < 26, lane = o => o.x < -1.75 ? 0 : o.x > 1.75 ? 2 : 1; for (const o of this.list) if (o.haste && this.time > o.hasteUntil) o.haste = 0;
      for (const m of near) {
        if (lane(m) !== 1) continue; const touching = (a, b) => Math.abs(a.s - b.s) < (a.l + b.l) / 2 + 9, l = near.find(o => lane(o) === 0 && touching(o, m)), r = near.find(o => lane(o) === 2 && (touching(o, m) || (l && touching(o, l)))); if (!l || !r) continue;
        const [slow, , fast] = [l, m, r].sort((a, b) => a.v0 - b.v0); if (fast.haste || slow.haste) continue; const close = waiting && m.s - me.s < 60; fast.haste = close ? 1.6 : 1.25; slow.haste = .8; fast.hasteUntil = slow.hasteUntil = this.time + 5;
      }
    }

    drive(o, i, me, dt, hardness) {
      const { list } = this;
      if (o.hit) { o.a = -4.5; o.brake = true; return; }           // after an accident: hazard lights on, and stop
      // Whoever is next in front, half in the lane or not
      let lead = null, gap = 1e9, vLead = 0; const see = (x, w, s, l, v, who) => { const g = s - l / 2 - (o.s + o.l / 2); if (s > o.s && g < gap && Math.abs(x - o.x) < (w + o.w) / 2 + .15) { gap = g; lead = who; vLead = v; } };
      for (let k = i + 1; k < list.length && list[k].s - o.s < 90; k++) { const q = list[k]; see(q.x, q.w, q.s, q.l, q.v, q); if ((o.move && Math.abs(q.x - o.move.to) < 2.4) || (q.move && q.move.wait < .5 && Math.abs(q.move.to - o.x) < 1.6)) see(o.x, q.w, q.s, q.l, q.v, q); }
      see(me.x, me.w, me.s, me.l, me.v, me);
      const dv = o.v - vLead, want = 3 + o.v * 1.05 + Math.max(0, o.v * dv / (2 * Math.sqrt(o.pull * 3.2))), push = lead ? (want / Math.max(.8, gap)) ** 2 : 0;
      o.a = clamp(o.pull * (1 - (o.v / (o.v0 * (o.haste || 1))) ** 4 - push), -8, o.pull * (o.haste > 1 ? 1.8 : 1));

      o.rest -= dt;
      if (o.move) {                                                // first the indicator, then over
        const m = o.move; if (m.t === 0 && (m.wait -= dt) <= 0 && !this.room(o.lane, o.s, o.l, 2, 2, o, o.v)) { o.move = null; o.blink = 0; o.rest = 2; o.lane = LANES.indexOf(LANES.reduce((n, x) => Math.abs(x - o.x) < Math.abs(n - o.x) ? x : n)); return; }        // the gap is gone: stay
        if (m.wait > 0) return; m.t += dt / m.time; const t = clamp(m.t); o.x = mix(m.from, m.to, t * t * (3 - 2 * t));
        if (t >= 1) { o.move = null; o.blink = 0; o.rest = 3.5 + 4 * this.random(); } return;
      }
      if (o.rest > 0) return; o.rest = .5 + .5 * this.random();
      // Slow ones go back to the left when there is room
      if (o.lane > 0 && o.v0 < (o.lane === 2 ? 21 : 13.5) && this.maySwitch(o, o.lane - 1, me, hardness)) { this.go(o, o.lane - 1, .9, o.turn); return; }
      const stuck = lead && lead !== me && gap < 14 + o.v * 1.5 && vLead < o.v0 - 1.6; if (!stuck) return;
      for (const lane of [o.lane + 1, o.lane - 1]) if (lane >= 0 && lane <= 2 && this.maySwitch(o, lane, me, hardness)) { this.go(o, lane, 1.15, o.turn); return; }
    }
    // A lane change must leave everybody time to react, the player most of all.
    maySwitch(o, lane, me, hardness) {
      const x = LANES[lane], third = LANES[3 - lane - (o.x < -1.75 ? 0 : o.x > 1.75 ? 2 : 1)]; if (!this.room(lane, o.s, o.l, 7 + o.v * .5, 9 + o.v * .3, o, o.v)) return false;
      if (this.list.some(q => q !== o && Math.abs(q.x - third) < 1.8 && Math.abs(q.s - o.s) < (q.l + o.l) / 2 + 12) && this.list.some(q => q !== o && Math.abs(q.x - o.x) < 1.8 && q.s > o.s && q.s - o.s < (q.l + o.l) / 2 + 14)) return false;        // that would close the road
      const behind = o.s - o.l / 2 - (me.s + me.l / 2); if (behind < 0) return me.s - me.l / 2 - (o.s + o.l / 2) > 6 + o.v * .4 || Math.abs(me.x - x) > 3.4 + (me.w + o.w) / 2;
      return behind > 5 && behind / Math.max(.1, me.v - o.v) > mix(3.1, 2.2, hardness);
    }
    go(o, lane, wait, time) { o.move = { from: o.x, to: LANES[lane] + (this.random() - .5) * .3, t: 0, wait, time }; o.blink = LANES[lane] > o.x ? 1 : -1; o.lane = lane; }

    // Before a drive begins the middle lane empties by itself: whoever is on it hurries on, so that nobody starts right into a slow truck.
    makeWay(s) { for (const o of this.list) if (!o.star && Math.abs(o.x) < 2.6 && o.s > s - 25 && o.s < s + 170) { o.haste = 1.75; o.hasteUntil = this.time + 3; } }
    // The horn: whoever is in the way makes room, if there is any. Says who that is.
    honk(me) {
      const inWay = this.list.filter(o => !o.hit && o.s > me.s && o.s - o.l / 2 - me.s < 80 && Math.abs(o.x - me.x) < (o.w + me.w) / 2 + .5).sort((a, b) => a.s - b.s).slice(0, 2), moved = [];
      for (const o of inWay) {
        if (o.move && Math.abs(o.move.to - me.x) > (o.w + me.w) / 2 + .5) { o.move.wait = Math.min(o.move.wait, .15); o.move.time = Math.min(o.move.time, o.turn * .62); moved.push(o); continue; }
        const lane = LANES.reduce((best, x, k) => Math.abs(x - o.x) < Math.abs(LANES[best] - o.x) ? k : best, 0);
        const to = [lane - 1, lane + 1].find(l => l >= 0 && l <= 2 && this.room(l, o.s, o.l, 2.5, 2.5, o, o.v) && Math.abs(LANES[l] - me.x) > (o.w + me.w) / 2 + .3);
        if (to !== undefined) { this.go(o, to, .22 + .2 * this.random(), o.turn * .62); o.asked = true; moved.push(o); } else if (o === inWay[0]) { o.haste = 1.55; o.hasteUntil = this.time + 4; o.asked = true; moved.push(o); }        // no room at the side: then faster
      }
      return moved;
    }
  }
  TR.TYPES = TYPES; TR.Traffic = Traffic; TR.traffic = { AHEAD, BEHIND };
})();
