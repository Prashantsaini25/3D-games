/* Sounds, made on the spot: stone set on stone, and the strings of a santoor, in a marble hall. */
(() => {
  const SM = globalThis.SM = globalThis.SM || {};
  const SA = 293.66, SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19], tone = k => SA * 2 ** (SCALE[k] / 12);        // raga Bhupali: every digit has its own note

  class Sound {
    constructor(on) { this.on = on; }
    // Browsers allow sound only after a touch or a key, so everything is set up at the first one.
    wake() {
      if (!this.on) return null;
      try {
        if (!this.c) this.build(); if (this.c.state !== 'running') this.c.resume().catch(() => {}); return this.c;
      } catch (e) { return null; }
    }
    build() {
      const c = this.c = new (globalThis.AudioContext || globalThis.webkitAudioContext)(), soft = c.createDynamicsCompressor(), rate = c.sampleRate; soft.threshold.value = -16; soft.connect(c.destination);
      this.out = c.createGain(); this.out.gain.value = 1; this.out.connect(soft);
      const hall = c.createConvolver(), echo = c.createBuffer(2, rate * 1.9, rate); let low = 0;
      for (let ch = 0; ch < 2; ch++) { const d = echo.getChannelData(ch); for (let k = 0; k < d.length; k++) { low += (Math.random() * 2 - 1 - low) * .32; d[k] = low * Math.exp(-k / rate * 3.4) * Math.min(1, k / 500); } }
      hall.buffer = echo; this.hall = c.createGain(); this.hall.gain.value = .5; this.hall.connect(hall); hall.connect(soft);
      this.hiss = c.createBuffer(1, rate * .4, rate); const h = this.hiss.getChannelData(0); for (let k = 0; k < h.length; k++) h[k] = Math.random() * 2 - 1;
    }
    ring(freq, at, loud, long, hall = .5) {                      // one sine that dies away
      const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.value = freq; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + .002); g.gain.exponentialRampToValueAtTime(.0001, at + long);
      o.connect(g); g.connect(this.out); if (hall) { const w = c.createGain(); w.gain.value = hall; g.connect(w); w.connect(this.hall); } o.start(at); o.stop(at + long + .02);
    }
    brush(at, loud, long, from, to, q = 1.2) {                    // a short breath of noise
      const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + long);
      g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(.0001, at + long); s.connect(f); f.connect(g); g.connect(this.out); g.connect(this.hall); s.start(at, Math.random() * .2, long + .02);
    }
    stone(at, loud = 1, size = 1) { const p = size * (.96 + Math.random() * .08); this.ring(690 * p, at, .16 * loud, .07); this.ring(1710 * p, at, .09 * loud, .045); this.ring(3140 * p, at, .045 * loud, .028); this.brush(at, .22 * loud, .014, 2600, 1500); }
    string(k, at, loud = 1, long = 1.5) { const f = tone(k); for (const [n, a] of [[1, .085], [2, .05], [3, .026], [4.02, .014], [5.05, .008]]) { this.ring(f * n * .9985, at, a * loud, long / n ** .6, .9); this.ring(f * n * 1.0015, at + .004, a * loud * .8, long / n ** .6, .9); } }

    pick() { const c = this.wake(); if (c) this.stone(c.currentTime, .26, 1.9); }
    press() { const c = this.wake(); if (c) this.stone(c.currentTime, .4, 1.4); }
    set(d) { const c = this.wake(); if (!c) return; this.stone(c.currentTime, 1); this.string(d - 1, c.currentTime + .008, .55, 1.1); }
    rain() { const c = this.wake(); if (c) this.stone(c.currentTime, .2, 1 + Math.random() * .7); }
    note() { const c = this.wake(); if (c) this.brush(c.currentTime, .15, .035, 4200, 2800, 2); }
    erase() { const c = this.wake(); if (c) this.brush(c.currentTime, .19, .13, 1500, 3400, .9); }
    wrong() { const c = this.wake(); if (!c) return; const t = c.currentTime; this.stone(t, .8, .62); this.stone(t + .085, .5, .56); this.ring(146, t, .16, .3, .2); this.ring(155, t, .13, .3, .2); }
    line() { const c = this.wake(); if (c) [2, 3, 5].forEach((k, n) => this.string(k, c.currentTime + .1 + n * .085, .7)); }
    box() { const c = this.wake(); if (c) [0, 2, 3, 4, 5, 7].forEach((k, n) => this.string(k, c.currentTime + .1 + n * .095, .8, 1.9)); }
    hint() { const c = this.wake(); if (c) { this.string(3, c.currentTime, .5); this.string(5, c.currentTime + .12, .5); } }
    solved() {
      const c = this.wake(); if (!c) return; const t = c.currentTime + .1;
      for (let k = 0; k < 44; k++) this.stone(t + .1 + k / 44 * 1.15 + Math.random() * .05, .22, 1.1 + Math.random() * .5);        // the tiles turn over
      [0, 2, 3, 4, 5, 4, 5, 7, 8].forEach((k, n) => this.string(k, t + .35 + [0, .16, .32, .48, .72, 1.04, 1.2, 1.44, 1.84][n], n > 6 ? 1.1 : .85, 2.6));
      for (const f of [SA / 2, SA / 2 * 1.5, SA]) this.ring(f, t + 1.8, .07, 4.2, 1);
    }
  }
  SM.Sound = Sound;
})();
