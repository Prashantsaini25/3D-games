/* Everything on the wall beside the board, and what is laid over the board: the window, the result, the falling petals. */
self.BC = self.BC || {};
{
  const $ = id => document.getElementById(id), all = q => [...document.querySelectorAll(q)];

  /* The twelve opponents. Each pair of ratings has a piece for a face, from pawn to king. */
  const RIVALS = {
    800: ['p', 'Beginner', 'Knows the moves, but often leaves pieces where you can take them.'],
    1000: ['p', 'Novice', 'Takes what is free, and still misses a lot.'],
    1200: ['n', 'Casual player', 'Sees simple threats. Slips under pressure.'],
    1400: ['n', 'Keen amateur', 'Keeps pieces defended most of the time.'],
    1600: ['b', 'Club player', 'Will find a two-move trick if you allow one.'],
    1800: ['b', 'Strong club player', 'Gives little away. You need a plan.'],
    2000: ['r', 'Expert', 'Rarely slips, and punishes you when you do.'],
    2200: ['r', 'Candidate master', 'Turns a small edge into a win.'],
    2400: ['q', 'International master', 'Sees deep. One loose move can decide it.'],
    2600: ['q', 'Grandmaster', 'Almost no mistakes to wait for.'],
    2800: ['k', 'World class', 'The level of a world champion.'],
    3000: ['k', 'Beyond any human', 'No person has ever been rated this high.'],
  };

  const ui = BC.ui = {
    $, RIVALS,

    /* A group of choices: marks the chosen one, and lets the arrow keys move between them. */
    choose(name, value) { for (const b of all(`[data-set="${name}"]`)) { const on = b.dataset.value === String(value); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } },
    choices(change) {
      for (const group of all('[role=radiogroup]')) {
        group.addEventListener('click', e => { const b = e.target.closest('[role=radio]'); if (b) change(b.dataset.set, b.dataset.value); });
        group.addEventListener('keydown', e => {
          const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (!way) return;
          e.preventDefault(); e.stopPropagation();
          const list = [...group.querySelectorAll('[role=radio]')], i = list.indexOf(document.activeElement), next = list[Math.min(list.length - 1, Math.max(0, i + way))];
          next.focus(); change(next.dataset.set, next.dataset.value);
        });
      }
    },

    stairs() {
      const box = $('stairs');
      BC.opponent.LEVELS.forEach(({ rating }, n) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: rating });
        b.setAttribute('role', 'radio'); b.dataset.set = 'rating'; b.dataset.value = rating; b.style.setProperty('--n', n);
        box.append(b);
      });
      box.append(this.climber = document.createElement('i'));
      $('versus').innerHTML = BC.glyphs.svg('K') + BC.glyphs.svg('k');
    },
    rating(rating, record) {
      const [kind, name, note] = RIVALS[rating], { won = 0, lost = 0, drawn = 0 } = record[rating] || {}, played = won + lost + drawn;
      this.choose('rating', rating);
      $('rating').textContent = rating; $('ratingName').textContent = name;
      $('ratingNote').textContent = played ? `${note} You have won ${won} of ${played} ${played === 1 ? 'game' : 'games'}.` : note;
      for (const b of $('stairs').children) if (b.dataset.value) {
        const beaten = !!(record[b.dataset.value] || {}).won;
        b.classList.toggle('beaten', beaten);
        b.setAttribute('aria-label', `${b.dataset.value}, ${RIVALS[b.dataset.value][1]}${beaten ? ', beaten' : ''}`);
      }
      if (this.climber.dataset.kind !== kind) { this.climber.dataset.kind = kind; this.climber.innerHTML = BC.glyphs.svg(kind); }
      this.climb(rating);
    },
    climb(rating) {
      const step = $('stairs').querySelector(`[data-value="${rating}"]`);
      if (step && step.offsetWidth) this.climber.style.transform = `translate(${step.offsetLeft + step.offsetWidth / 2}px, ${-step.offsetHeight + 4}px)`;
    },

    /* The two players' places: name, what they have captured, and whose move it is. */
    plate(id, { name, face, taken, ahead, turn, status }) {
      const el = $(id), key = JSON.stringify([name, face, taken, ahead, turn, status]);
      if (el.dataset.key === key) return;
      el.dataset.key = key;
      el.classList.toggle('turn', turn);
      el.querySelector('.face').innerHTML = BC.glyphs.svg(face); el.dataset.color = BC.rules.colorOf(face);
      el.querySelector('strong').textContent = name;
      el.querySelector('em').textContent = status || '';
      const order = 'qrbnp', won = el.querySelector('.won');
      won.innerHTML = [...taken].sort((a, b) => order.indexOf(a.toLowerCase()) - order.indexOf(b.toLowerCase())).map(p => BC.glyphs.svg(p)).join('') + (ahead > 0 ? `<b>+${ahead}</b>` : '');
      won.setAttribute('aria-label', taken.length ? `${taken.length} captured${ahead > 0 ? `, ${ahead} ahead` : ''}` : '');
    },

    moves(sans, at, first) {
      const list = $('moves'), shown = list.sans || [];
      list.dataset.empty = first;
      if (shown.length > sans.length || shown.some((s, i) => s !== sans[i])) list.replaceChildren();
      const have = list.querySelectorAll('button').length;
      sans.slice(have).forEach((san, k) => {
        const i = have + k;
        if (i % 2 === 0) { const li = document.createElement('li'), n = document.createElement('span'); n.textContent = i / 2 + 1 + '.'; li.append(n); list.append(li); }
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: san });
        b.dataset.ply = i + 1;
        list.lastElementChild.append(b);
      });
      list.sans = [...sans];
      for (const b of list.querySelectorAll('button')) { const on = +b.dataset.ply === at; if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); b.tabIndex = on ? 0 : -1; }
      this.follow();
    },
    /* Keeps the move that is shown in sight. */
    follow() {
      const list = $('moves'), now = list.querySelector('[aria-current]');
      if (now) { const a = now.getBoundingClientRect(), b = list.getBoundingClientRect(); list.scrollTop += Math.max(0, a.bottom - b.bottom + 4) + Math.min(0, a.top - b.top - 4); list.scrollLeft += Math.max(0, a.right - b.right + 40) + Math.min(0, a.left - b.left - 40); }
    },

    /* Asks which piece a pawn becomes, next to the square it reached. Resolves to q, r, b, n, or null. */
    promote(color, [x, y]) {
      const box = $('promote'), stage = $('stage').getBoundingClientRect(), before = document.activeElement;
      return new Promise(done => {
        const end = kind => { box.hidden = true; box.replaceChildren(); removeEventListener('keydown', key, true); removeEventListener('pointerdown', away, true); before && before.focus({ preventScroll: true }); done(kind); };
        const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(null); } };
        const away = e => { if (!box.contains(e.target)) { e.stopPropagation(); e.preventDefault(); end(null); } };
        for (const [kind, name] of [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']]) {
          const b = Object.assign(document.createElement('button'), { type: 'button', innerHTML: BC.glyphs.svg(BC.rules.pieceFor(color, kind)), title: name });
          b.setAttribute('aria-label', name); b.onclick = () => end(kind);
          box.append(b);
        }
        box.hidden = false;
        const { offsetWidth: w, offsetHeight: h } = box, inside = (v, size, room) => Math.min(room - size / 2 - 8, Math.max(size / 2 + 8, v));
        box.style.left = inside(x - stage.left, w, stage.width) + 'px'; box.style.top = inside(y - stage.top, h, stage.height) + 'px';
        box.firstChild.focus({ preventScroll: true });
        addEventListener('keydown', key, true); addEventListener('pointerdown', away, true);
      });
    },

    result(title, text, next) {
      $('resultTitle').textContent = title; $('resultText').textContent = text;
      $('nextBtn').hidden = !next; $('nextBtn').textContent = next || '';
    },
    say(text) { $('say').textContent = text; },

    /* A window cut through the wall for the menu, as in the old houses of Jodhpur: a cusped arch standing on two small brackets,
       a painted border that follows it, a frame round the whole and a flower in each corner. Worked out for the space there is. */
    window(width, height) {
      const { min, max, PI, sin, cos, hypot } = Math, u = min(11, max(4.5, min(width, height) * .012)), w = min(width, height * 1.32), h = min(height, w * 1.16), x0 = (width - w) / 2, y0 = (height - h) / 2, cx = width / 2, N = 4;
      const f = (...v) => v.map(n => n.toFixed(1)).join(' ');
      const opening = inset => {
        const a = w / 2 - 6 * u - inset, top = y0 + 6.6 * u + inset, foot = y0 + h - 6 * u - inset, rise = min((foot - top) * .4, a * .95), spring = top + rise;
        // The cusps lie on a flattened arch, and between them the edge swells outwards; the first swelling reaches as far as the wall below it.
        const cusps = b => Array.from({ length: N + 1 }, (_, i) => { const q = PI / 2 * i / (N + .62); return [b * cos(q), rise * .81 * sin(q) ** .92]; }), swell = .56, sink = Math.sqrt(swell * swell - .25);
        const reach = ([[x1, y1], [x2, y2]]) => (x1 + x2) / 2 - sink * (y2 - y1) + swell * hypot(x2 - x1, y2 - y1);
        let b = a; for (let i = 0; i < 4; i++) b *= a / reach(cusps(b));
        const at = cusps(b), size = i => { const [[x1, y1], [x2, y2]] = [at[i], at[i + 1]], c = swell * hypot(x2 - x1, y2 - y1); return f(c, c); };
        const [g, last] = at[N], ly = spring - last, widest = spring - at[1][1] / 2 + sink * (at[0][0] - at[1][0]);
        let d = '';
        for (let i = 0; i < N; i++) d += `A${size(i)} 0 0 1 ${f(cx - at[i + 1][0], spring - at[i + 1][1])}`;
        d += `C${f(cx - g * .9, ly - g * .62, cx - g * .3, top + g * .3, cx, top)}C${f(cx + g * .3, top + g * .3, cx + g * .9, ly - g * .62, cx + g, ly)}`;
        for (let i = N - 1; i > 0; i--) d += `A${size(i)} 0 0 1 ${f(cx + at[i][0], spring - at[i][1])}`;
        const start = `M${f(cx - a, foot)}V`, end = `V${f(foot)}Z`;
        return { a, foot, d: `${start}${f(spring)}H${f(cx - at[0][0])}${d}A${size(0)} 0 0 1 ${f(cx + at[0][0], spring)}H${f(cx + a)}${end}`, line: `${start}${f(widest)}${d}A${size(0)} 0 0 1 ${f(cx + a, widest)}${end}` };
      };
      const flower = (x, y, r) => { let d = `M${f(x - r * .17, y)}a${f(r * .17, r * .17)} 0 1 0 ${f(r * .34, 0)}a${f(r * .17, r * .17)} 0 1 0 ${f(-r * .34, 0)}Z`; for (let i = 0; i < 8; i++) { const p = (k, t) => f(x + r * k * cos(i * PI / 4 + t), y + r * k * sin(i * PI / 4 + t)); d += `M${p(.3, 0)}Q${p(.72, -.44)} ${p(1, 0)}Q${p(.72, .44)} ${p(.3, 0)}Z`; } return d; };
      const near = opening(0), back = opening(u * 2.2), far = 4 * max(width, height), set = (id, values) => { for (const k in values) $(id).setAttribute(k, values[k]); };
      const wall = `M${-far} ${-far}H${far}V${far}H${-far}Z${near.d}`, m = 1.7 * u, corner = 4.3 * u + m;
      set('arch', { viewBox: `0 0 ${width} ${height}` });
      set('archReveal', { d: near.d + back.d });
      set('archSill', { d: `M${f(cx - near.a, near.foot)}H${f(cx + near.a)}L${f(cx + back.a, back.foot)}H${f(cx - back.a)}Z` });
      set('archWall', { d: wall }); set('archOutside', { d: wall });
      set('archBand', { d: near.line, 'stroke-width': 5.2 * u }); set('archGap', { d: near.line, 'stroke-width': 3 * u });
      set('archFrame', { d: `M${f(x0 + m, y0 + m)}H${f(x0 + w - m)}V${f(y0 + h - m)}H${f(x0 + m)}Z`, 'stroke-width': max(1.5, u * .28) });
      set('archFlowers', { d: flower(x0 + corner, y0 + corner, u * 2.9) + flower(x0 + w - corner, y0 + corner, u * 2.9) });
    },
    /* The same limewash as in the 3D scene, in the shade of the room. */
    wash() {
      BC.world.limewash(512, '#2d5c9f', '#5f90d2', '#1b417b', 21).toBlob(blob => {
        const url = URL.createObjectURL(blob);
        document.documentElement.style.setProperty('--wash', `url(${url})`);
        $('washImage').setAttribute('href', url);
      });
    },

    /* Marigold petals for a win. */
    petals() {
      const c = $('petals'), g = c.getContext('2d'), k = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight, id = this.shower = {};
      c.width = w * k; c.height = h * k;
      const hues = ['#ffb01f', '#f58a07', '#ffc845', '#e8720c'], size = Math.min(1, .55 + w / 1800);
      const bits = Array.from({ length: Math.round(90 + w * .06) }, () => ({ x: Math.random() * w, y: -20 - Math.random() * h * 1.1, v: 95 + Math.random() * 90, r: (6 + Math.random() * 8) * size, a: Math.random() * 7, s: (Math.random() - .5) * 5, p: Math.random() * 7, hue: hues[Math.floor(Math.random() * 4)] }));
      let last = performance.now(), t = 0;
      const fall = now => {
        const dt = Math.min(50, now - last) / 1000; last = now; t += dt;
        g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
        if (this.shower !== id) return;
        let left = 0;
        for (const b of bits) {
          b.y += b.v * dt; b.a += b.s * dt;
          if (b.y > h + 20) continue;
          left++;
          g.save(); g.translate(b.x + Math.sin(t * 1.4 + b.p) * 26, b.y); g.rotate(b.a); g.scale(1, .35 + .65 * Math.abs(Math.sin(t * 2.6 + b.p)));
          g.fillStyle = b.hue; g.beginPath(); g.moveTo(-b.r, 0); g.bezierCurveTo(-b.r * .7, -b.r, b.r * .7, -b.r * .9, b.r, -b.r * .1); g.bezierCurveTo(b.r * .8, b.r * .8, -b.r * .5, b.r * .8, -b.r, 0); g.fill(); g.restore();
        }
        if (left) requestAnimationFrame(fall);
      };
      requestAnimationFrame(fall);
    },
  };
}
