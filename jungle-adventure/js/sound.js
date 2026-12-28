/* Every sound is made here at the moment it is needed: kalimba, tabla, flute, a droning string, a temple bell, water and animals. Nothing is loaded. */
self.JA = self.JA || {};
{
  const { min, max, floor, round } = Math, any = Math.random;
  const pitch = n => 293.66 * 2 ** (n / 12);            // n counts semitones from the D above middle C
  const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* Each place has its five notes (as a raga has), its pace, its drum pattern and its air. In the patterns D is both drums, G the low one, N the ringing rim, t a dry tap. */
  const MOODS = {
    morning: { notes: [0, 2, 4, 7, 9], pace: 98, drums: ['D.NtG.N.', 'D.NtGNNt'], air: 'birds' },
    monsoon: { notes: [0, 2, 5, 7, 10], pace: 86, drums: ['D.tN.t', 'G.tNtN'], air: 'rain' },
    cave: { notes: [0, 3, 5, 8, 10], pace: 74, drums: ['G...N...', 'G..tN...'], air: 'drips', echo: .34 },
    dusk: { notes: [0, 1, 4, 7, 8], pace: 104, drums: ['DtNtGtN.', 'DtNtGNNt'], air: 'crickets' },
    night: { notes: [0, 2, 3, 7, 9], pace: 78, drums: ['G.t.N.', 'G.tNN.'], air: 'crickets' },
    grotto: { notes: [0, 2, 4, 7, 11], pace: 82, drums: ['G..tN..t', 'G.t.N.N.'], air: 'drips', echo: .28 },
    canopy: { notes: [0, 2, 5, 7, 9], pace: 112, drums: ['DtN.GtNt', 'D.NtGNN.'], air: 'birds' },
  };

  class Sound {
    constructor(on) { this.on = on; this.run = 0; this.lastCoin = -9; this.heard = {}; this.scale = MOODS.morning.notes; }

    /* Browsers allow sound only after the first tap or key, so everything waits for that. */
    wake() {
      if (!this.ctx) { const Audio = self.AudioContext || self.webkitAudioContext; if (!this.on || !Audio) return; this.open(new Audio()); if (this.place) this.tune(this.place); setInterval(() => this.compose(), 90); }
      if (this.on && !this.away && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    }
    open(ctx) {
      const c = this.ctx = ctx, squeeze = c.createDynamicsCompressor(); squeeze.threshold.value = -12; squeeze.ratio.value = 6; squeeze.connect(c.destination);
      this.all = this.gain(this.on ? .85 : 0, squeeze); this.fx = this.gain(1, this.all); this.band = this.gain(.8, this.all);
      const delay = c.createDelay(1), dull = c.createBiquadFilter(); delay.delayTime.value = .27; dull.frequency.value = 1900; this.echo = this.gain(0, delay); delay.connect(dull); dull.connect(this.gain(.42, delay)); dull.connect(this.all); this.fx.connect(this.echo); this.band.connect(this.echo);
      const n = c.sampleRate * 2, d = (this.noise = c.createBuffer(1, n, c.sampleRate)).getChannelData(0); for (let i = 0; i < n; i++) d[i] = any() * 2 - 1;
      this.strings = [-5, -12, 0].map(k => this.string(pitch(k - 12), 3.2));
    }
    gain(level, to) { const g = this.ctx.createGain(); g.gain.value = level; g.connect(to); return g; }
    set(on) { this.on = on; if (on) this.wake(); if (this.ctx) this.all.gain.setTargetAtTime(on ? .85 : 0, this.ctx.currentTime, .03); }
    /* Silent while the page is out of sight. */
    leave(away) { this.away = away; if (!this.ctx) return; if (away) this.ctx.suspend().catch(() => {}); else this.wake(); }
    /* Quieter music behind a menu. */
    hush(on) { if (this.ctx) this.band.gain.setTargetAtTime(on ? .35 : .8, this.ctx.currentTime, .15); }

    // ---- Instruments
    tone(freq, t, length, level, { to = freq, type = 'sine', rise = .004, out = this.fx, wobble = 0, speed = 6 } = {}) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + length);
      if (wobble) { const v = c.createOscillator(), a = c.createGain(); v.frequency.value = speed; a.gain.value = wobble; v.connect(a); a.connect(o.frequency); v.start(t); v.stop(t + length + .05); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + max(length, rise + .01)); o.connect(g); g.connect(out); o.start(t); o.stop(t + length + .05);
    }
    hiss(t, length, level, { from = 1000, to = from, type = 'bandpass', q = 1, rise = .005, out = this.fx } = {}) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); if (to !== from) f.frequency.exponentialRampToValueAtTime(to, t + length);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + max(length, rise + .01)); s.connect(f); f.connect(g); g.connect(out); s.start(t, any() * 1.5); s.stop(t + length + .05);
    }
    kalimba(n, t, level = .2, out) { const f = pitch(n); this.tone(f, t, .9, level, { out }); this.tone(f * 2.01, t, .4, level * .22, { out }); this.tone(f * 5.4, t, .07, level * .2, { out }); }
    flute(n, t, length, level, out) { const f = pitch(n); this.tone(f, t, length, level, { rise: .09, out, wobble: f * .008, speed: 5.2 }); this.tone(f * 2, t, length * .9, level * .2, { rise: .11, out }); this.hiss(t, length, level * .22, { from: f * 2.5, q: 3, rise: .06, out }); }
    drum(kind, t, level, out) {
      if (kind === 'D' || kind === 'G') { this.tone(108, t, .34, level * 1.25, { to: 62, out }); this.hiss(t, .03, level * .3, { from: 500, out }); }
      if (kind === 'D' || kind === 'N') { this.tone(294, t, .1, level * .4, { out }); this.tone(588, t, .22, level * .42, { out }); this.tone(884, t, .1, level * .16, { out }); this.hiss(t, .014, level * .5, { from: 3200, out }); }
      if (kind === 't') { this.hiss(t, .035, level * .55, { from: 1300, q: 1.4, out }); this.tone(410, t, .04, level * .2, { to: 300, out }); }
    }
    /* A plucked string, worked out sample by sample. */
    string(freq, seconds) {
      const c = this.ctx, rate = c.sampleRate, n = round(rate / freq), long = rate * seconds | 0, b = c.createBuffer(1, long, rate), d = b.getChannelData(0), ring = Float32Array.from({ length: n }, () => any() * 2 - 1);
      for (let i = 1; i < n; i++) ring[i] = ring[i] * .35 + ring[i - 1] * .65;
      for (let i = 0, was = 0; i < long; i++) { const k = i % n, v = ring[k]; ring[k] = .9985 * (.7 * v + .3 * was); was = v; d[i] = v * min(1, i / (rate * .03)) * (1 - i / long); }
      return b;
    }
    pluck(buffer, t, level, out) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = buffer; g.gain.value = level; s.connect(g); g.connect(out); s.start(t); }
    gong(t, freq, level) { for (const [k, v, long] of [[.5, .5, 5], [1, 1, 4.2], [1.003, .6, 4], [1.19, .55, 3], [1.5, .35, 2.4], [2, .45, 2], [2.74, .3, 1.3], [3, .2, 1], [4.2, .16, .6]]) this.tone(freq * k, t, long, level * v * .5); this.hiss(t, .05, level * .5, { from: 2400 }); }
    trumpet(t, level, k = 1) { const at = [[0, .16, 430, 700], [.14, .5, 700, 610], [.6, .34, 610, 400]]; for (const [d, long, a, b] of at) for (const [m, v] of [[1, .5], [1.5, .3], [2.02, .3]]) this.tone(a * k * m, t + d, long, level * v, { to: b * k * m, type: 'sawtooth', rise: .03, wobble: 26 * k, speed: 31 }); this.hiss(t, .8, level * .5, { from: 1500, to: 900, q: 2, rise: .05 }); }

    // ---- What happens in the game
    play(type, e = {}) {
      const c = this.ctx; if (!c || !this.on) return; const t = c.currentTime + .005, s = this, make = FX[type];
      if (!make || t - (this.heard[type] ?? -9) < .035) return;
      this.heard[type] = t; make(s, t, e);
    }

    // ---- Music: a tune with drums, over a string that hums, with long stretches where the tune rests
    tune(place) {
      this.place = place; const m = MOODS[place]; this.scale = m.notes; if (!this.ctx) return; const c = this.ctx, now = c.currentTime;
      if (this.now) { const old = this.now; if (old.place === place) return; old.out.gain.setTargetAtTime(0, now, .2); setTimeout(() => { old.air.forEach(s => s.stop()); old.out.disconnect(); }, 1500); }
      const out = this.gain(0, this.band), r = dice(place.length * 97 + m.pace), beats = m.drums[0].length; out.gain.setTargetAtTime(1, now + .2, .5); this.echo.gain.setTargetAtTime(m.echo || 0, now, .2);
      const line = () => { const l = Array(beats * 4).fill(null), beat = [0, 1].map(() => Array.from({ length: beats }, (_, i) => !i || r() < (i % 2 ? .25 : .62))); let d = 4 + floor(r() * 3); for (let b = 0; b < 4; b++) for (let i = 0; i < beats; i++) { const end = b === 3 && i >= beats / 2; if (end ? i === beats / 2 : beat[b % 2][i]) { d = end ? 5 : max(1, min(10, d + [-2, -1, -1, 1, 1, 2][floor(r() * 6)])); l[b * beats + i] = d; } } return l; };
      this.now = { ...m, place, out, beats, step: 0, next: now + .3, lines: [line(), line()], air: [] };
      if (m.air === 'rain') for (const [from, level] of [[2600, .03], [700, .035]]) { const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = from; f.Q.value = .5; s.connect(f); f.connect(this.gain(level, out)); s.start(); this.now.air.push(s); }
    }
    compose() { const c = this.ctx, m = this.now; if (!m || c.state !== 'running') return; if (m.next < c.currentTime - .2) m.next = c.currentTime + .05; while (m.next < c.currentTime + .35) { this.beat(m, m.next, m.step++); m.next += 30 / (m.pace * (this.tense ? 1.25 : 1)); } }
    beat(m, t, i) {
      const { beats, out, notes } = m, bar = floor(i / beats), at = i % beats, part = floor(bar / 4) % 4, note = d => notes[d % 5] + 12 * floor(d / 5), d = this.tense ? 'DtNtGtNN'[i % 8] : m.drums[bar % 2][at];
      if (d !== '.' && (bar > 0 || this.tense)) this.drum(d, t, (this.tense ? .15 : .09) * (at ? .8 : 1), out);
      if (i % 4 === 0) this.pluck(this.strings[[0, 2, 2, 1][i / 4 % 4]], t, .2, out);
      if (bar >= 2 && part !== 2) { const d1 = m.lines[part === 1 ? 1 : 0][(bar % 4) * beats + at]; if (d1 !== null) { if (part === 1) { if (at % 2 === 0) this.flute(note(d1), t, 60 / m.pace * 1.5, .1, out); } else this.kalimba(note(d1), t, .13, out); } }
      if (m.air === 'birds' && any() < .045) { const f = 2300 + any() * 1700, n = 2 + floor(any() * 4); for (let k = 0; k < n; k++) this.tone(f, t + k * .11, .07, .011, { to: f * (1.1 + any() * .35), rise: .015, out }); }
      if (m.air === 'drips' && any() < .06) this.tone(700 + any() * 900, t, .09, .04, { to: 1900 + any() * 900, out });
      if (m.air === 'crickets' && i % 4 === 2) for (let k = 0; k < 3; k++) this.tone(4300, t + k * .055, .04, .006, { rise: .012, out });
    }
  }

  const FX = {
    jump: (s, t) => s.tone(250, t, .16, .4, { to: 540, type: 'triangle' }),
    land: (s, t, e) => { s.tone(120, t, .11, min(.45, (e.hard || 9) * .024), { to: 60 }); s.hiss(t, .07, .14, { from: 700, to: 300 }); },
    grab: (s, t) => s.hiss(t, .09, .4, { from: 1800, to: 900 }),
    coin: (s, t) => { s.run = t - s.lastCoin < .9 ? min(14, s.run + 1) : 0; s.lastCoin = t; s.kalimba(s.scale[s.run % 5] + 12 * floor(s.run / 5) + 12, t, .24); },
    ruby: (s, t) => { for (let i = 0; i < 6; i++) s.kalimba(s.scale[i % 5] + 12 * floor(i / 5) + 12, t + i * .075, .14); s.hiss(t + .3, .7, .03, { from: 7000, q: 3, rise: .2 }); },
    heart: (s, t) => { s.kalimba(7, t, .15); s.kalimba(12, t + .1, .16); s.kalimba(16, t + .2, .14); },
    lamp: (s, t) => { s.hiss(t, .5, .16, { from: 300, to: 1700, rise: .12 }); s.kalimba(12, t + .08, .13); s.kalimba(19, t + .2, .13); },
    swing: (s, t) => s.hiss(t, .16, .6, { from: 700, to: 2600, q: 1.6, rise: .05 }),
    whack: (s, t) => { s.drum('N', t, .8); s.hiss(t, .06, .6, { from: 900 }); s.tone(190, t, .12, .6, { to: 90 }); },
    beaten: (s, t) => s.tone(620, t + .04, .4, .13, { to: 150, type: 'triangle', wobble: 30, speed: 17 }),
    stomp: (s, t) => { s.drum('G', t, .4); s.tone(330, t, .14, .15, { to: 700, type: 'triangle' }); },
    parry: (s, t) => { s.drum('N', t, .5); s.kalimba(24, t, .14); },
    clank: (s, t) => { s.tone(1240, t, .16, .3, { type: 'triangle' }); s.tone(1870, t, .1, .2, { type: 'triangle' }); s.hiss(t, .03, .4, { from: 3000 }); },
    boing: (s, t) => { s.tone(170, t, .34, .3, { to: 620, wobble: 26, speed: 24 }); s.tone(340, t, .2, .07, { to: 1200, type: 'triangle' }); },
    creak: (s, t) => { for (let i = 0; i < 5; i++) s.hiss(t + i * .05, .04, 1.1, { from: 420 + i * 60, q: 5 }); },
    crack: (s, t) => { for (let i = 0; i < 5; i++) s.hiss(t + i * .035 * (1 + any()), .11, .3 - i * .04, { from: 900 - i * 110, to: 250, q: .8 }); s.tone(130, t, .25, .4, { to: 48 }); },
    hurt: (s, t) => { s.tone(520, t, .26, .4, { to: 190, type: 'triangle' }); s.hiss(t, .08, .4, { from: 800 }); },
    fell: (s, t) => s.tone(700, t, .5, .13, { to: 130, type: 'triangle' }),
    splash: (s, t) => { s.hiss(t, .55, .6, { from: 1500, to: 380, q: .7 }); for (let i = 0; i < 6; i++) s.tone(300 + any() * 300, t + .1 + i * .06, .07, .09, { to: 800 + any() * 500 }); },
    faint: (s, t) => [12, 9, 7, 4, 0].forEach((n, i) => s.kalimba(n, t + i * .13, .14)),
    snort: (s, t) => { for (const d of [0, .17]) s.hiss(t + d, .14, 1.3, { from: 420, to: 240, q: 2.5, rise: .03 }); },
    throw: (s, t) => s.hiss(t, .14, .45, { from: 900, to: 2000, rise: .04 }),
    flap: (s, t) => { for (let i = 0; i < 4; i++) s.hiss(t + i * .08, .055, .6, { from: 520, q: 1.5 }); },
    splat: (s, t, e) => e.k === 'stone' ? (s.hiss(t, .16, .45, { from: 500, to: 180 }), s.tone(110, t, .14, .45, { to: 50 })) : (s.hiss(t, .08, .4, { from: 700, to: 300 }), s.tone(260, t, .08, .22, { to: 120 })),
    roar: (s, t) => s.trumpet(t, .3),
    slam: (s, t) => { s.tone(95, t, .55, .7, { to: 34 }); s.hiss(t, .5, .36, { from: 420, to: 110, type: 'lowpass' }); },
    tame: (s, t) => { s.trumpet(t + .25, .15, .72); [0, 4, 7, 12, 16].forEach((n, i) => s.kalimba(n, t + .9 + i * .11, .14)); },
    door: (s, t) => { for (let i = 0; i < 9; i++) s.kalimba(s.scale[i % 5] + 12 * floor(i / 5), t + i * .07, .1); s.hiss(t, .9, .07, { from: 500, to: 5200, q: 2, rise: .4 }); },
    bell: (s, t) => { s.gong(t, 196, .36); s.gong(t + .62, 196, .22); [0, 4, 7, 12, 16, 19].forEach((n, i) => s.kalimba(n, t + .95 + i * .1, .13)); },
    pick: (s, t) => s.kalimba(12, t, .12),
    press: (s, t) => { s.drum('N', t, .3); s.kalimba(7, t, .12); s.kalimba(12, t + .08, .12); },
  };
  JA.Sound = Sound; JA.MOODS = MOODS; JA.FX = FX;
}
