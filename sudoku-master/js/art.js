/* The inlay: flowers of coloured stone, in the manner of the marble work of Agra. They are drawn once, on canvases that the scene then lays into the marble. */
(() => {
  const SM = globalThis.SM = globalThis.SM || {};
  const STONE = { carnelian: '#ae3420', coral: '#da6b3a', amber: '#e3a02f', honey: '#f0c667', lapis: '#24489f', sky: '#5b95c4', jade: '#3f7650', leaf: '#76a35f', onyx: '#201d23', rose: '#c8687c', plum: '#6b3a70' };
  const { PI } = Math, TURN = PI * 2;

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // A petal or a leaf: it grows from x, y along the angle. `bend` curves it to one side, `full` moves its widest part towards the tip.
  // It is cut out a little wider first, so that a fine line of marble shows between two stones.
  const petal = (c, x, y, angle, long, wide, colour, { bend = 0, full = .5 } = {}) => {
    c.save(); c.translate(x, y); c.rotate(angle); c.beginPath(); c.moveTo(0, 0);
    c.bezierCurveTo(long * full * .5, -wide * .78 + bend * .2, long * (.4 + full * .6), -wide * .62 + bend * .6, long, bend);
    c.bezierCurveTo(long * (.4 + full * .6), wide * .62 + bend * .6, long * full * .5, wide * .78 + bend * .2, 0, 0);
    c.globalCompositeOperation = 'destination-out'; c.lineWidth = long * .055; c.stroke(); c.globalCompositeOperation = 'source-over';
    c.fillStyle = colour; c.fill(); c.restore();
  };
  const ring = (c, x, y, n, from, long, wide, colour, { turn = 0, ...shape } = {}) => { for (let k = 0; k < n; k++) { const a = turn + k * TURN / n; petal(c, x + Math.cos(a) * from, y + Math.sin(a) * from, a, long, wide, colour, shape); } };
  const dot = (c, x, y, r, colour) => { c.beginPath(); c.arc(x, y, r, 0, TURN); c.fillStyle = colour; c.fill(); };
  const line = (c, width, colour, draw) => { c.beginPath(); draw(c); c.lineWidth = width; c.lineCap = 'round'; c.strokeStyle = colour; c.stroke(); };
  // A tendril that rolls up at its end.
  const curl = (c, x, y, angle, r, side, width, colour) => line(c, width, colour, () => {
    for (let k = 0; k <= 26; k++) { const t = k / 26, a = angle + side * t * 5.2, s = r * (1 - t * .78), ox = x + Math.cos(angle + side * PI / 2) * r, oy = y + Math.sin(angle + side * PI / 2) * r; const px = ox + Math.cos(a - side * PI / 2) * s, py = oy + Math.sin(a - side * PI / 2) * s; k ? c.lineTo(px, py) : c.moveTo(px, py); }
  });
  const tulip = (c, x, y, angle, s, outer, inner) => {
    petal(c, x, y, angle, s, s * .42, inner, { full: .7 });
    for (const side of [-1, 1]) petal(c, x, y, angle + side * .5, s * .98, s * .36, outer, { bend: -side * s * .3, full: .6 });
    dot(c, x, y, s * .11, STONE.jade);
  };
  const blossom = (c, x, y, r, outer, inner, heart, n = 8, turn = 0) => {
    ring(c, x, y, n, r * .16, r * .84, r * 2.3 / n, outer, { turn, full: .8 });
    ring(c, x, y, n, r * .12, r * .46, r * 1.35 / n, inner, { turn, full: .7 });
    dot(c, x, y, r * .15, heart);
  };

  // ---- The flowers that fill a box when it is done: four patterns on one sheet, two by two ----
  const flowers = size => {
    const sheet = canvas(size * 2, size * 2), c = sheet.getContext('2d'), S = STONE;
    const inBox = (k, draw) => { c.save(); c.translate((k % 2 + .5) * size, (Math.floor(k / 2) + .5) * size); c.scale(size / 2, size / 2); c.beginPath(); c.rect(-.985, -.985, 1.97, 1.97); c.clip(); draw(); c.restore(); };
    const four = (turn, draw) => { for (let k = 0; k < 4; k++) { c.save(); c.rotate(turn + k * PI / 2); draw(); c.restore(); } };
    const spray = (reach, flower, stem = S.jade) => {              // a stem to the right, the same on both sides
      line(c, .022, stem, () => { c.moveTo(.3, 0); c.lineTo(reach, 0); });
      for (const s of [-1, 1]) {
        line(c, .02, stem, () => { c.moveTo(.5, 0); c.quadraticCurveTo(.68, s * .03, .74, s * .2); });
        curl(c, .74, s * .2, s * 1.35, .085, s, .018, stem);
        petal(c, .5, 0, s * .8, .26, .1, S.leaf, { bend: s * -.05 }); petal(c, .62, s * .015, s * .3, .2, .075, S.jade, { bend: s * .05 });
      }
      flower();
    };
    const corner = (outer, inner) => spray(.98, () => { tulip(c, .96, 0, 0, .28, outer, inner); }), side = (outer, inner, heart) => { line(c, .02, S.jade, () => { c.moveTo(.3, 0); c.lineTo(.66, 0); }); for (const s of [-1, 1]) petal(c, .5, 0, s * .62, .24, .085, S.jade, { bend: s * -.04 }); blossom(c, .78, 0, .15, outer, inner, heart, 6); };

    inBox(0, () => {                                               // the corners of the board: carnelian
      four(PI / 4, () => corner(S.lapis, S.sky)); four(0, () => side(S.amber, S.honey, S.carnelian));
      ring(c, 0, 0, 8, .16, .24, .1, S.jade, { turn: PI / 8, full: .5 });
      ring(c, 0, 0, 8, .07, .245, .155, S.carnelian, { full: .85 }); ring(c, 0, 0, 8, .06, .145, .08, S.coral, { full: .75 }); dot(c, 0, 0, .06, S.amber); dot(c, 0, 0, .028, S.carnelian);
    });
    inBox(1, () => {                                               // the middle of each side: lapis
      four(PI / 4, () => corner(S.coral, S.amber)); four(0, () => side(S.rose, S.honey, S.plum));
      ring(c, 0, 0, 12, .18, .2, .07, S.leaf, { turn: PI / 12, full: .5 });
      ring(c, 0, 0, 12, .08, .235, .104, S.lapis, { full: .85 }); ring(c, 0, 0, 12, .07, .135, .054, S.sky, { full: .7 }); dot(c, 0, 0, .062, S.honey); dot(c, 0, 0, .03, S.lapis);
    });
    inBox(2, () => {                                               // the middle box: the lotus
      four(PI / 4, () => corner(S.carnelian, S.coral)); four(0, () => side(S.lapis, S.sky, S.amber));
      ring(c, 0, 0, 16, .2, .18, .06, S.jade, { turn: PI / 16, full: .5 });
      ring(c, 0, 0, 8, .08, .24, .165, S.amber, { full: .85 }); ring(c, 0, 0, 8, .07, .195, .12, S.coral, { turn: PI / 8, full: .85 }); ring(c, 0, 0, 8, .04, .14, .08, S.carnelian, { full: .8 }); dot(c, 0, 0, .05, S.honey);
    });
    return sheet;
  };

  // ---- The border of the board: one side of it, with half a corner at each end. `wide` and `total` are the border's width and the board's. ----
  const border = (wide, total, length = 2048) => {
    const sheet = canvas(length, Math.max(8, Math.round(length * wide / total))), c = sheet.getContext('2d'), S = STONE, h = sheet.height;
    const half = () => {
      const end = h, mid = length / 2, n = Math.max(3, Math.round((mid - end) / (h * 1.12))), step = (mid - end) / n;
      line(c, h * .032, S.jade, () => { c.moveTo(end, h / 2); for (let k = 0; k < n; k++) { const s = k % 2 ? 1 : -1; c.bezierCurveTo(end + (k + .3) * step, h * (.5 + s * .36), end + (k + .7) * step, h * (.5 + s * .36), end + (k + 1) * step, h / 2); } });
      for (let k = 0; k < n; k++) {
        const s = k % 2 ? 1 : -1, x = end + (k + .5) * step, y = h * (.5 - s * .06), at = end + k * step;
        for (const [dx, a, l] of [[.24, -.9, .26], [.76, .9 - PI, .26], [.5, 0, 0]]) if (l) petal(c, at + dx * step, h * (.5 + s * .23), s * a, h * l, h * .1, S.leaf, { bend: s * h * .04 });
        line(c, h * .026, S.jade, () => { c.moveTo(at + step * .06, h * (.5 - s * .03)); c.quadraticCurveTo(at + step * .25, h * (.5 - s * .3), x, y); });
        petal(c, at + step * .22, h * (.5 - s * .17), -s * .5, h * .2, h * .08, S.jade); petal(c, at + step * .8, h * (.5 - s * .1), PI + s * 1.1, h * .2, h * .08, S.leaf);
        const [o, i, m] = [[S.carnelian, S.coral, S.honey], [S.lapis, S.sky, S.honey], [S.amber, S.honey, S.carnelian]][k % 3]; blossom(c, x, y, h * .2, o, i, m, 6 + k % 2 * 2, k);
      }
      blossom(c, h / 2, h / 2, h * .25, S.carnelian, S.amber, S.honey, 8, PI / 8); ring(c, h / 2, h / 2, 4, h * .2, h * .15, h * .08, S.jade, { turn: PI / 4 });
      line(c, h * .03, S.onyx, () => { c.moveTo(end * .985, h * .13); c.lineTo(end * .985, h * .87); });
    };
    half(); c.save(); c.translate(length, 0); c.scale(-1, 1); half(); c.restore();
    c.fillStyle = S.onyx; c.fillRect(h * .1, h * .085, length - h * .2, h * .045); c.fillRect(h * .9, h * .87, length - h * 1.8, h * .045);        // black lines along both edges
    return sheet;
  };

  SM.art = { STONE, flowers, border };
})();
