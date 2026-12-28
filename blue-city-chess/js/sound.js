/* Every sound is made here: wood set down on stone, a small brass bell for check, and a plucked string at the end of a game. */
self.BC = self.BC || {};
{
  class Sound {
    constructor(on) { this.on = on; }
    // Browsers only allow sound after the first tap or key.
    wake() {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        const c = this.ctx = new Audio(), squeeze = c.createDynamicsCompressor();
        this.out = c.createGain(); this.out.gain.value = .8;
        this.out.connect(squeeze); squeeze.connect(c.destination);
        const n = c.sampleRate / 5 | 0, d = (this.hiss = c.createBuffer(1, n, c.sampleRate)).getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }
    tone(freq, at, length, level, type = 'sine', to = freq) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(to, at + length);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .002); g.gain.exponentialRampToValueAtTime(.0001, at + length);
      o.connect(g); g.connect(this.out); o.start(at); o.stop(at + length + .02);
    }
    knock(at, weight = 1) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), v = .92 + Math.random() * .16;
      s.buffer = this.hiss; f.type = 'bandpass'; f.frequency.value = 2100 * v / weight; f.Q.value = .9;
      g.gain.setValueAtTime(.5 * weight, at); g.gain.exponentialRampToValueAtTime(.0001, at + .035);
      s.connect(f); f.connect(g); g.connect(this.out); s.start(at, Math.random() * .1, .05);
      this.tone(235 * v / weight, at, .1, .5 * weight, 'sine', 170 * v / weight);
      this.tone(640 * v / weight, at, .05, .2 * weight, 'triangle');
      this.tone(1480 * v, at, .025, .07);
    }
    bell(at, level = .12) { for (const [k, v, t] of [[1, 1, 1.1], [2.01, .5, .8], [2.78, .35, .5], [4.1, .16, .3]]) this.tone(740 * k, at, t, level * v); }
    string(semitones, at, level = .3) {
      const c = this.ctx, rate = c.sampleRate, freq = 293.66 * 2 ** (semitones / 12), n = Math.round(rate / freq), long = rate * 1.4 | 0, b = c.createBuffer(1, long, rate), d = b.getChannelData(0), ring = Float32Array.from({ length: n }, () => Math.random() * 2 - 1);
      for (let i = 0, was = 0; i < long; i++) { const k = i % n, v = ring[k]; ring[k] = .996 * (.55 * v + .45 * was); was = v; d[i] = v * (1 - i / long); }
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = b; g.gain.value = level; s.connect(g); g.connect(this.out); s.start(at);
    }
    play(what) {
      if (!this.on) return;
      this.wake();
      if (!this.ctx) return;
      const t = this.ctx.currentTime + .005, phrase = (notes, gap) => notes.forEach((n, i) => this.string(n, t + .25 + i * gap));
      ({
        move: () => this.knock(t),
        take: () => { this.knock(t, 1.25); this.knock(t + .075, .8); },
        castle: () => { this.knock(t); this.knock(t + .13, 1.1); },
        check: () => { this.knock(t, 1.1); this.bell(t + .04); },
        lift: () => this.tone(520, t, .03, .05, 'triangle'),
        pick: () => this.tone(660, t, .05, .09, 'triangle', 880),
        won: () => phrase([0, 4, 7, 9, 12, 16], .13),
        lost: () => phrase([7, 5, 4, 0], .24),
        drawn: () => phrase([0, 7, 0], .2),
      })[what]();
    }
  }
  BC.Sound = Sound;
}
