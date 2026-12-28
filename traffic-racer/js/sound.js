/* All sounds are made here, none is a recording: the engine, the wind, horns, metal, rain, and a dhol that wakes up when the streak grows. */
(() => {
  const TR = globalThis.TR, { clamp, mix } = TR.math, { tanh, min, max } = Math, note = n => 440 * 2 ** ((n - 69) / 12);

  class Sound {
    constructor() { this.on = true; this.ctx = null; this.level = 0; this.beat = 0; this.nextBeat = 0; this.playing = false; }

    // Browsers allow sound only after the first touch: this is called from there.
    open(ctx = null) {
      if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.resume) { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } return; }
      const Make = globalThis.AudioContext || globalThis.webkitAudioContext; if (!ctx) { if (!Make) return; try { ctx = new Make({ latencyHint: 'interactive' }); } catch { return; } } this.ctx = ctx;
      const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, press = ctx.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.attack.value = .004; press.release.value = .18;
      // the last step rounds off whatever would be too loud
      const end = ctx.createWaveShaper(); end.curve = new Float32Array(1025).map((_, i) => { const x = (i / 512 - 1) * 2, a = Math.abs(x); return a < .7 ? x : Math.sign(x) * (.7 + .26 * tanh((a - .7) / .26)); }); press.connect(gain(.5, end)); end.connect(ctx.destination);
      this.all = gain(this.on ? .9 : 0, press); this.fx = gain(1, this.all); this.music = gain(0, this.all); this.drive = gain(0, this.all);
      const n = ctx.sampleRate * 2, noise = this.noise = ctx.createBuffer(1, n, ctx.sampleRate), d = noise.getChannelData(0); let seed = 7; for (let i = 0; i < n; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823.5 - 1; }
      // engine: two rough tones and a deep one, pressed together and dulled when there is no gas
      const curve = new Float32Array(257).map((_, i) => tanh((i / 128 - 1) * 2.6)), rough = ctx.createWaveShaper(); rough.curve = curve; this.dull = ctx.createBiquadFilter(); this.dull.type = 'lowpass'; this.dull.frequency.value = 500; this.dull.Q.value = .8; this.motor = gain(.0, this.drive); rough.connect(this.dull); this.dull.connect(this.motor);
      this.tones = [['sawtooth', 1, .3], ['sawtooth', 1.507, .15], ['triangle', .5, .5]].map(([type, times, v]) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = 50 * times; o.connect(gain(v, rough)); o.start(); return [o, times]; });
      const loop = (type, f, q) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = gain(0, this.drive); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(g); s.start(); return { b, g }; };
      this.wind = loop('bandpass', 700, .5); this.verge = loop('lowpass', 380, .6); this.shower = loop('highpass', 2600, .3); this.scrub = loop('bandpass', 2300, 2.5); this.rest(!this.playing); this.open();
    }
    set(on) { this.on = on; if (this.ctx) this.all.gain.setTargetAtTime(on ? .9 : 0, this.ctx.currentTime, .03); }
    // when the page is hidden or the game rests, everything is quiet
    rest(quiet) { this.playing = !quiet; if (!this.ctx) return; this.drive.gain.setTargetAtTime(quiet ? 0 : 1, this.ctx.currentTime, .06); if (quiet) this.music.gain.setTargetAtTime(0, this.ctx.currentTime, .1); }
    sleep(yes) { if (!this.ctx || !this.ctx.suspend) return; const p = yes ? this.ctx.suspend() : this.ctx.resume(); if (p && p.catch) p.catch(() => {}); }

    // Called for every picture: how fast, how much gas, what is under the wheels
    run({ v = 0, gas = 0, gravel = false, rain = 0, broken = false, rub = 0, level = 0 }) {
      const { ctx } = this; if (!ctx) return; const t = ctx.currentTime, soft = (p, x, q = .05) => p.setTargetAtTime(x, t, q), GEARS = [0, 9, 17, 27, 39, 54, 80]; let g = 1; while (g < 6 && v > GEARS[g] * (gas ? 1.06 : .95)) g++;
      const share = clamp((v - GEARS[g - 1]) / (GEARS[g] - GEARS[g - 1])), turn = g === 1 ? mix(900, 5600, share) : mix(3300, 6000, share); if (g !== this.gear) { this.gear = g; this.dip = t + .09; } const f = broken ? 28 + 8 * Math.sin(t * 31) : turn / 60 * 1.62, load = broken ? .15 : t < (this.dip || 0) ? .15 : gas ? 1 : .32; for (const [o, times] of this.tones) soft(o.frequency, f * times, .035);
      soft(this.dull.frequency, 260 + 1500 * load + f * 3.2 * (.4 + load), .06); soft(this.motor.gain, broken ? .075 * clamp(v / 7) : .05 + .062 * load, .05); const w = clamp(v / 63); soft(this.wind.g.gain, .11 * w * w, .1); soft(this.wind.b.frequency, 420 + 1100 * w, .1); soft(this.verge.g.gain, gravel ? .3 * clamp(v / 24) : 0, .04); soft(this.shower.g.gain, .05 * rain, .3); soft(this.scrub.g.gain, rub, .03);
      this.level += (level - this.level) * .02; this.play();
    }

    // ---- Single sounds ----
    at(side = 0, to = this.fx) { const { ctx } = this; if (!side || !ctx.createStereoPanner) return to; const p = ctx.createStereoPanner(); p.pan.value = clamp(side, -1, 1); p.connect(to); return p; }
    tone({ f, to = f, type = 'sine', t = 0, long = .3, v = .2, attack = .005, cut = 0, side = 0, out = null, hold = 0 }) { const { ctx } = this, t0 = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (to !== f) o.frequency.exponentialRampToValueAtTime(max(8, to), t0 + long); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + attack); if (hold) g.gain.setValueAtTime(v, t0 + attack + hold); g.gain.exponentialRampToValueAtTime(.0004, t0 + long + hold); g.connect(out || this.at(side)); if (cut) { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = cut; o.connect(b); b.connect(g); } else o.connect(g); o.start(t0); o.stop(t0 + long + hold + .03); }
    hiss({ f, to = f, q = 1, type = 'bandpass', t = 0, long = .3, v = .2, attack = .005, side = 0, from = side, out = null }) { const { ctx } = this, t0 = ctx.currentTime + t, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t0); if (to !== f) b.frequency.exponentialRampToValueAtTime(to, t0 + long); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + attack); g.gain.exponentialRampToValueAtTime(.0004, t0 + long); s.connect(b); b.connect(g); let end = out || this.fx; if ((side || from) && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.setValueAtTime(clamp(from, -1, 1), t0); p.pan.linearRampToValueAtTime(clamp(side, -1, 1), t0 + long); p.connect(end); end = p; } g.connect(end); s.start(t0, (this.shift = ((this.shift || 0) + .37) % 1.2)); s.stop(t0 + long + .03); }
    pluck(n, { t = 0, v = .2, long = .5, out = null, side = 0 } = {}) { const f = note(n); this.tone({ f: f * 1.012, to: f, type: 'sawtooth', t, long, v: v * .5, attack: .002, cut: f * 5, out, side }); this.tone({ f: f * 2, type: 'triangle', t, long: long * .6, v: v * .35, attack: .002, out, side }); }

    get ready() { return !!this.ctx; }
    // somebody is overtaken: a gust, and the deep note of the engine falling as it goes by
    pass({ side = 1, fast = 20, near = false, big = false }) { if (!this.ready) return; const v = clamp(fast / 45) * (near ? 1 : .5); this.hiss({ f: near ? 1900 : 1200, to: 320, q: .8, long: near ? .42 : .34, attack: .05, v: 1.5 * v, side: side * .9, from: side * .25 }); this.tone({ f: big ? 118 : 172, to: big ? 78 : 112, type: 'sawtooth', long: .4, attack: .06, v: .34 * v, cut: 620, side: side * .8 }); }
    // each step of the streak is one note higher
    step(times, both) { if (!this.ready) return; const scale = [62, 65, 67, 69, 72, 74, 77, 79], n = scale[min(7, times - 1)]; this.pluck(n, { v: .3, t: .03 }); this.pluck(n + 12, { v: .16, t: .09 }); if (both) { this.pluck(n + 5, { v: .24, t: .13 }); this.pluck(n + 12, { v: .28, t: .22, long: .8 }); } }
    lost() { if (!this.ready) return; this.pluck(62, { v: .18 }); this.pluck(57, { v: .2, t: .1, long: .6 }); }
    fade() { if (!this.ready) return; this.tone({ f: 520, to: 430, type: 'triangle', long: .14, v: .05 }); }
    // horns: ours is short and cheeky, those of the trucks play a tune
    horn(answered) { if (!this.ready) return; for (const [t, hold] of [[0, .05], [.13, .2]]) for (const f of [494, 622]) this.tone({ f, type: 'square', t, hold, long: .05, attack: .008, v: .1, cut: 2600 }); if (!answered) return; }
    truckHorn(side = 0, tune = 0, t = 0) { if (!this.ready) return; const tunes = [[0, 4, 7, 4, 0], [7, 7, 4, 7], [0, 0, 5, 4], [12, 7, 9, 5]], notes = tunes[tune % 4]; notes.forEach((n, k) => { for (const e of [0, 4]) this.tone({ f: note(64 + n + e) * (1 - k * .007), type: 'sawtooth', t: t + k * .115, hold: .05, long: .06, attack: .012, v: .125, cut: 1900, side }); }); }
    scrape(side) { if (!this.ready) return; this.hiss({ f: 2900, to: 1500, q: 2.2, long: .42, v: .42, side: side * .6 }); for (const f of [410, 743, 1290, 2110]) this.tone({ f, type: 'triangle', long: .3, v: .07, side: side * .6 }); this.tone({ f: 120, to: 60, long: .16, v: .4 }); }
    bump() { if (!this.ready) return; this.tone({ f: 130, to: 48, long: .2, v: .6 }); this.hiss({ f: 900, q: .7, long: .13, v: .4 }); }
    crash(hard = 1) { if (!this.ready) return; this.tone({ f: 118, to: 30, long: .6, v: .8 * hard }); this.hiss({ f: 2400, to: 260, q: .5, type: 'lowpass', long: .85, v: .62 * hard }); this.hiss({ f: 3600, q: 1.2, long: .28, v: .4 * hard }); for (let k = 0; k < 13; k++) { const t = .08 + (k * .618 % 1) * .8; this.tone({ f: 1700 + (k * 977) % 3900, type: 'triangle', t, long: .1 + (k % 4) * .05, v: .055, side: (k % 5 - 2) * .35 }); } for (const f of [233, 391, 617]) this.tone({ f, type: 'sawtooth', long: .5, v: .06, cut: 1400 }); this.hiss({ f: 1500, to: 700, q: 3, t: .2, long: 1.1, attack: .1, v: .16 }); }
    city() { if (!this.ready) return; [62, 66, 69, 74, 78, 74, 81].forEach((n, k) => this.pluck(n, { t: k * .095, v: .3, long: .7 })); }
    arrive() { if (!this.ready) return; [62, 66, 69, 74, 69, 74, 78, 81, 78, 81, 86].forEach((n, k) => { this.pluck(n, { t: k * .13, v: .32, long: 1 }); if (k % 2 === 0) this.pluck(n - 12, { t: k * .13, v: .22, long: 1 }); }); for (let k = 0; k < 12; k++) this.dha(k * .13, .5 + k * .04, this.fx); }
    boom() { if (!this.ready) return; this.tone({ f: 90, to: 34, long: .5, v: .22 }); this.hiss({ f: 5200, to: 1800, q: .6, t: .05, long: .9, attack: .1, v: .05 }); }
    thunder() { if (!this.ready) return; this.hiss({ f: 170, to: 60, type: 'lowpass', q: .7, t: .5, long: 3.4, attack: .22, v: 1.3 }); this.hiss({ f: 420, to: 90, type: 'lowpass', q: .5, t: .55, long: 1.2, attack: .05, v: .5 }); }
    tap() { if (!this.ready) return; this.tone({ f: 196, to: 150, type: 'triangle', long: .07, v: .22 }); this.hiss({ f: 2400, q: 1, long: .025, v: .1 }); }

    // ---- The band ----
    dha(t, v = 1, out = this.music) { this.tone({ f: 122, to: 52, long: .24, attack: .003, v: .6 * v, t, out }); this.hiss({ f: 420, q: 1.2, long: .05, v: .3 * v, t, out }); }
    na(t, v = 1, out = this.music) { this.tone({ f: 415, to: 372, type: 'triangle', long: .09, attack: .002, v: .46 * v, t, out }); this.hiss({ f: 2700, q: 1.4, long: .05, v: .6 * v, t, out }); }
    play() {
      const { ctx } = this; if (!this.playing) return; const l = this.level, now = ctx.currentTime; this.music.gain.setTargetAtTime(.2 + .32 * clamp(l * 1.5), now, .4); if (this.nextBeat < now) this.nextBeat = now + .06;
      const eighth = 60 / 104 / 2; while (this.nextBeat < now + .2) {
        const k = this.beat % 16, bar = Math.floor(this.beat / 16) % 4, t = this.nextBeat - now + (k % 2 ? eighth * .13 : 0), eight = k % 8;
        if ([0, 5, 6].includes(eight)) this.dha(t, eight === 0 ? 1 : .8); else this.na(t, eight === 3 ? .9 : .5); if (l > .1 && k % 4 === 2) this.hiss({ f: 7600, q: 1.6, long: .09, v: .3 + .2 * l, t, out: this.music }); if (l > .55) this.na(t + eighth / 2, .45);
        // a one-string tumbi joins in from the third step on
        if (l > .2) { const riff = [[62, 62, 65, 62, 60, 62, 0, 57], [62, 62, 65, 67, 65, 62, 60, 0], [62, 62, 65, 62, 60, 62, 0, 57], [69, 67, 65, 67, 65, 62, 60, 62]][bar], n = riff[eight]; if (n && (k < 8 || l > .45)) this.pluck(n + (l > .8 && k > 7 ? 12 : 0), { t, v: .62 + .22 * l, long: .28, out: this.music }); } if (l > .7 && k % 8 === 0) this.pluck([38, 38, 36, 43][bar], { t, v: .8, long: .9, out: this.music });
        this.beat++; this.nextBeat += eighth;
      }
    }
  }
  TR.Sound = Sound;
})();
