/* The highway from Delhi to Mumbai: its lanes, its cities, and how it bends and climbs. Nothing here touches the page.
   s is the way along the road in metres, x the way across it: 0 is the middle lane, minus is left. Traffic keeps left. */
(() => {
  const TR = globalThis.TR = globalThis.TR || {};
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  const LANES = [-3.5, 0, 3.5], LANE = 3.5;
  const PAVED = -7.2, WALL = -9.4, KERB = 5.75;                    // the end of the tar, the crash barrier on the left, the kerb of the green strip on the right
  const ONCOMING = [12.6, 16.1, 19.6];                             // the lanes of the other side

  // One leg is the road from one city to the next: about a minute of driving. The kilometres are those of the real road.
  const LEG = 2800;
  const CITIES = [
    { name: 'Delhi', hindi: 'दिल्ली', km: 0 }, { name: 'Jaipur', hindi: 'जयपुर', km: 270 }, { name: 'Udaipur', hindi: 'उदयपुर', km: 660 },
    { name: 'Ahmedabad', hindi: 'अहमदाबाद', km: 920 }, { name: 'Surat', hindi: 'सूरत', km: 1180 }, { name: 'Mumbai', hindi: 'मुंबई', km: 1430 },
  ];
  const LEGS = CITIES.length - 1, END = LEGS * LEG;
  const legAt = s => clamp(Math.floor(s / LEG), 0, LEGS - 1);
  const kmAt = s => { const l = legAt(s), t = clamp(s / LEG - l); return mix(CITIES[l].km, CITIES[l + 1].km, t); };
  const toNext = s => CITIES[legAt(s) + 1].km - kmAt(s);

  // Bends and hills are sums of long waves. How high the waves are changes from leg to leg.
  const BENDS = [2 * Math.PI / 1530, 2 * Math.PI / 640], HILLS = [2 * Math.PI / 870, 2 * Math.PI / 370];
  const SHAPE = [[34, 9, 1.6, .5], [58, 13, 6.5, 1.5], [50, 11, 5, 1.2], [42, 6, 2.4, .4], [64, 15, 8, 1.6], [14, 0, 0, 0]];        // for each leg: two bends, two hills; the last is the bridge to Mumbai
  const BRIDGE = END - 900;                                        // here the road runs out over the sea
  const shapeAt = s => {
    const l = legAt(s), out = SHAPE[l].map((v, k) => l ? mix(SHAPE[l - 1][k], v, smooth(l * LEG - 250, l * LEG + 350, s)) : v);
    return out.map((v, k) => mix(v, SHAPE[5][k], smooth(BRIDGE - 500, BRIDGE + 100, s)));
  };
  // The waves at the place s, as the shaders need them: [height, wave number, phase] for two bends and two hills.
  const waves = s => { const h = shapeAt(s); return [...BENDS, ...HILLS].map((k, n) => [h[n], k, (k * s + n * 1.7) % (2 * Math.PI)]); };
  // How far the road has turned away, a distance d ahead of the place the waves were taken at
  const away = (w, d) => w[0] * (Math.sin(w[2] + w[1] * d) - Math.sin(w[2]) - w[1] * d * Math.cos(w[2]));
  const heading = w => w[0][0] * w[0][1] * Math.cos(w[0][2]) + w[1][0] * w[1][1] * Math.cos(w[1][2]);

  TR.math = { clamp, mix, smooth, random };
  TR.road = { LANES, LANE, PAVED, WALL, KERB, ONCOMING, LEG, LEGS, END, BRIDGE, CITIES, legAt, kmAt, toNext, waves, away, heading };
})();
