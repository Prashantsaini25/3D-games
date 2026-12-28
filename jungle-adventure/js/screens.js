/* What lies over the picture: the map, the counters, short messages, dialogs, and the iris that closes and opens between two places. */
self.JA = self.JA || {};
{
  const $ = id => document.getElementById(id), { PI, hypot, max, min } = Math;

  const line = (d, w = 2.4) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const ICONS = {
    heart: '<path d="M12 21C5 15.6 2.4 12 2.4 8.4A4.9 4.9 0 0 1 12 6.8a4.9 4.9 0 0 1 9.6 1.6C21.6 12 19 15.6 12 21z" fill="currentColor"/>',
    coin: '<circle cx="12" cy="12" r="10" fill="#f9c22e"/><circle cx="12" cy="12" r="6.6" fill="none" stroke="#a8590f" stroke-width="2" stroke-dasharray="3.4 3.5" stroke-linecap="round"/><circle cx="12" cy="12" r="1.9" fill="#a8590f"/>',
    ruby: '<path d="M7 3.6h10l5 6.2L12 21.4 2 9.8z" fill="currentColor"/><path d="M7 3.6l5 6.2 5-6.2M2 9.8h20M12 9.8v11.6" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.3"/>',
    bell: '<path d="M12 2.4a2 2 0 0 1 2 2c3 1.1 4.2 4 4.2 7.6 0 2.4.8 3.6 2 4.9H3.8c1.2-1.3 2-2.5 2-4.9 0-3.6 1.2-6.5 4.2-7.6a2 2 0 0 1 2-2zM9.2 18.6h5.6a2.8 2.8 0 0 1-5.6 0z" fill="currentColor"/>',
    pause: line('M8 5v14M16 5v14', 3.6), help: line('M8.3 8.6a3.8 3.8 0 1 1 5.3 3.5c-1.1.5-1.6 1.2-1.6 2.4M12 19.2v.1', 2.9),
    loud: '<path d="M3 9h4l5.5-4.5v15L7 15H3z" fill="currentColor"/>' + line('M16 8.5a5 5 0 0 1 0 7M18.7 5.8a9 9 0 0 1 0 12.4', 2.2),
    quiet: '<path d="M3 9h4l5.5-4.5v15L7 15H3z" fill="currentColor"/>' + line('M16.5 9.5l5 5M21.5 9.5l-5 5', 2.2),
    jump: '<path d="M12 2.5l8 8.7h-4.7v6.3H8.7v-6.3H4z" fill="currentColor"/>' + line('M6 21.2h2M11 21.2h2M16 21.2h2', 2.2),
    staff: line('M5 20L15.5 5.5', 3) + line('M19.5 9.5q1.7 4.5-1 8.5M15.6 12q1 3-.7 5.7', 2.2),
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  for (const o of document.querySelectorAll('[data-icon]')) o.innerHTML = icon(o.dataset.icon);

  // ---- The seven places: a painted sign for each, a line about it, and for a hidden one the rumour that leads there
  const eyes = (...at) => at.map(([x, y, r = 3.4]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff8e8"/><circle cx="${x}" cy="${y + .3}" r="${r * .5}" fill="#1a1426"/>`).join('');
  const rows = (d, hue, w = 2.2, dash = '4.5 3.8') => `<path d="${d}" fill="none" stroke="${hue}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${dash}"/>`;
  const both = side => side + `<g transform="matrix(-1 0 0 1 64 0)">${side}</g>`;
  const SIGNS = {
    banyan: `<path fill="#f8b83a" d="M0 0h64v64H0z"/><circle cx="46" cy="21" r="13" fill="#d8432a"/>${rows('M46 12.5a8.5 8.5 0 1 0 .1 0', '#fff2c4')}<path d="M10 33v17M38 30v20" stroke="#9c3a2c" stroke-width="2.6"/><path d="M19 54c3-9 2-17-4-25l5-2 5 9 2-14 6 1-3 14c-1 6 0 11 3 17z" fill="#9c3a2c"/><g fill="#1d7a62"><circle cx="12" cy="26" r="10"/><circle cx="23" cy="16" r="12"/><circle cx="34" cy="26" r="9"/></g>${rows('M6 25q6-6 12 0M14 14q9-9 18 1M28 26q6-6 12 0M17 21q6-5 12 0', '#8fd8a0')}<path d="M0 52q16-5 32-2t32-2v16H0z" fill="#17394a"/>${rows('M4 58q14-3 28-1t28-1', '#f6dfa0', 2.4)}`,
    river: `<path fill="#2f8f90" d="M0 0h64v64H0z"/>${rows('M8 4l-3 9M24 2l-3 9M44 4l-3 9M58 10l-3 9M14 18l-2 6', '#dff6ee', 1.8, '20 0')}<path d="M0 44q8-6 16 0t16 0 16 0 16 0v20H0z" fill="#1b86a0"/>${rows('M-2 51q8-6 16 0t16 0 16 0 16 0 16 0', '#d9f7ee')}${rows('M4 59q8-6 16 0t16 0 16 0 16 0', '#7fd8dc')}<g transform="rotate(-20 32 28)"><path d="M8 29c8-14 27-16 37-3l11-10c-2 8-2 14 0 22l-11-9C35 42 17 42 8 29z" fill="#f0b04a"/>${rows('M23 20.5q5 8 0 17M30 19q6 9 0 20M37 21q5 8 0 16', '#c8452e', 2.4)}${eyes([16, 27])}</g>`,
    caves: `<path fill="#2a1c5c" d="M0 0h64v64H0z"/><circle cx="32" cy="35" r="18" fill="#e96f4f"/>${rows('M32 22a13 13 0 1 0 .1 0', '#f7c98a')}<path d="M0 0h64v9l-5-3-5 13-6-12-7 9-7-10-6 14-8-14-6 11-7-11-7 8z" fill="#0d3340"/><path d="M32 47c-3-6-7-6-9-3-4-5-11-5-19 2 2-14 13-20 23-14l2-6 3 5 3-5 2 6c10-6 21 0 23 14-8-7-15-7-19-2-2-3-6-3-9 3z" fill="#1d0f3e"/>${rows('M10 38q7-6 14-2M54 38q-7-6-14-2', '#ff9d62', 2)}${eyes([28, 34], [36, 34])}`,
    temple: `<path fill="#f79a4c" d="M0 0h64v64H0z"/><circle cx="32" cy="24" r="24" fill="#ffd98a"/>${both(`<path d="M27 17C15 5 0 13 4 31c2 11 13 14 21 7z" fill="#1f7f86"/>${rows('M20 17Q9 17 9 28', '#ffe0a0')}${rows('M21 24q-6 1-6 7', '#ffb27a')}`)}<path d="M32 9c10 0 16 8 15 19-1 8-5 11-7 15-1 5-1 12-1 22H25c0-10 0-17-1-22-2-4-6-7-7-15C16 17 22 9 32 9z" fill="#7d1f3a"/><path d="M32 10l7 10-7 13-7-13z" fill="#eaa51f"/>${rows('M32 15l3.5 5.5L32 27l-3.5-6.5z', '#c2362f', 2, '.1 3.6')}${rows('M27 45h10M27 51h10M27 57h10', '#ffcf6a')}${both('<path d="M25 39c-4 3-9 3-13-1 1 9 9 12 14 8z" fill="#fff6dc"/>')}${eyes([22, 28], [42, 28])}`,
    hollow: `<path fill="#1f1c5a" d="M0 0h64v64H0z"/><circle cx="50" cy="13" r="8" fill="#f6f0d2"/>${rows('M50 1a12 12 0 1 0 .1 0', '#b9c6ee', 1.8, '.1 4')}<path d="M0 54q16-5 32-2t32-2v14H0z" fill="#3a1240"/>${rows('M4 60q14-3 28-1t28-1', '#f7d268')}<path d="M26 36h12l2 19H24z" fill="#fbe6bd"/>${rows('M29 42v10M35 42v10', '#d89a50', 1.8)}<path d="M8 40c0-15 11-23 24-23s24 8 24 23c-15 3-33 3-48 0z" fill="#d8352f"/><g fill="#fff1d0"><circle cx="20" cy="31" r="3.2"/><circle cx="32" cy="25" r="3.6"/><circle cx="44" cy="31" r="3.2"/><circle cx="32" cy="36" r="2.4"/><circle cx="14" cy="37" r="1.8"/><circle cx="50" cy="37" r="1.8"/></g><g fill="#ffe98a"><circle cx="11" cy="14" r="2"/><circle cx="25" cy="9" r="1.6"/><circle cx="8" cy="48" r="1.7"/><circle cx="55" cy="47" r="2"/></g>`,
    falls: `<path fill="#43b2c4" d="M0 0h64v64H0z"/>${rows('M22 0v64', '#e9fbf4', 2.8, '11 7')}${rows('M28 5v59', '#2f9fb6', 2.8, '13 7')}${rows('M35 0v64', '#bff0ea', 2.8, '9 8')}${rows('M42 3v61', '#e9fbf4', 2.8, '14 8')}${both(`<path d="M0 0h17c-4 20 3 42-1 64H0z" fill="#2c1a4a"/>${rows('M11 2c-3 20 3 40 0 60', '#8fe0cc')}${rows('M4 0v64', '#f4b45a')}`)}<path d="M25 24h14l7 8-14 17-14-17z" fill="#e0183f"/><path d="M25 24h14l7 8H18z" fill="#ff7a8c"/><path d="M25 24l7 8 7-8M32 32v17" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.4"/>`,
    canopy: `<path fill="#8fcbe0" d="M0 0h64v64H0z"/><circle cx="32" cy="29" r="27" fill="#fff6d8"/>${rows('M32 5a24 24 0 1 0 .1 0', '#f0562f', 2.4)}<circle cx="13" cy="31" r="7" fill="#c9702a"/><circle cx="51" cy="31" r="7" fill="#c9702a"/><circle cx="13" cy="31" r="3.6" fill="#f6cfa0"/><circle cx="51" cy="31" r="3.6" fill="#f6cfa0"/><circle cx="32" cy="30" r="18" fill="#c9702a"/>${rows('M22 18q10-7 20 0M18 25q2-3 5-4M46 25q-2-3-5-4', '#fff0c0')}<path d="M32 26c5-6 14-3 13 4 3 8-3 16-13 16s-16-8-13-16c-1-7 8-10 13-4z" fill="#f6cfa0"/>${eyes([26, 30], [38, 30])}<path d="M27 40q5 4 10 0" fill="none" stroke="#7a2a1c" stroke-width="2.2" stroke-linecap="round"/><path d="M0 50q10-9 20 0 5 6 12 3 7 3 12-3 10-9 20 0v14H0z" fill="#2f8f45"/>${rows('M4 56q8-6 15 1M45 57q7-7 15-1M27 60h10', '#c9e86a')}`,
  };
  const SAYS = {
    banyan: 'A gentle path under the old trees. Mind the beetles.',
    river: 'Ride the logs across. The river does not wait.',
    caves: 'Bats sleep on the roof, but not for long.',
    temple: 'An old elephant guards the bell and lets nobody by.',
    hollow: 'Toadstools as big as drums. Bounce!',
    falls: 'This is where the river keeps its rubies.',
    canopy: 'Only monkeys come up here.',
  };
  const RUMOURS = {
    hollow: 'They say fireflies gather somewhere under the high ground of Banyan Walk.',
    falls: 'On Monsoon River, somebody heard an echo behind the great fall.',
    canopy: 'In the Caves of Echoes, one vine hangs down from somewhere.',
  };
  // For each hint: how it reads for a keyboard, and for fingers.
  const HINTS = {
    run: ['Run with ← →, jump with Space. Hold it to jump higher.', 'Slide on the left to run. Tap ↑ to jump, hold it to jump higher.'],
    foe: ['Jump on animals, or press X to swing your staff.', 'Jump on animals, or swing your staff with the other button.'],
    quills: ['Quills! Use your staff here, not your feet.', 'Quills! Use your staff here, not your feet.'],
    vine: ['Press ↑ to climb the vine.', 'Slide up on the left to climb the vine.'],
    rocks: ['Loose rocks break under your staff.', 'Loose rocks break under your staff.'],
    lamp: ['A lit lamp keeps your place.', 'A lit lamp keeps your place.'],
    boss: ['Let him run into the wall. Then tap him with your staff.', 'Let him run into the wall. Then tap him with your staff.'],
  };

  // ---- The trail on the map
  const SPOTS = { banyan: [50, 58, 31], river: [150, 46, 31], caves: [250, 60, 31], temple: [350, 46, 31], hollow: [100, 140, 24], falls: [200, 130, 24], canopy: [300, 142, 24] }, HIGH = 182;
  const WAYS = [['banyan', 'river'], ['river', 'caves'], ['caves', 'temple'], ['banyan', 'hollow'], ['river', 'falls'], ['caves', 'canopy']];
  const way = ([a, b]) => { const [x0, y0] = SPOTS[a], [x1, y1, r] = SPOTS[b]; return r > 30 ? `M${x0} ${y0}C${x0 + 45} ${y0 - 14} ${x1 - 45} ${y1 + 14} ${x1} ${y1}` : `M${x0} ${y0}C${x0 + 4} ${y0 + 62} ${x1 - 34} ${y1 + 6} ${x1} ${y1}`; };
  const trail = (places, chosen, pick) => {
    const at = Object.fromEntries(places.map(p => [p.id, p])), box = $('trail');
    box.innerHTML = `<svg viewBox="0 0 400 ${HIGH}" aria-hidden="true"><g fill="none">` + WAYS.map(w => `<path class="bed" d="${way(w)}"/>`).join('') + WAYS.map(w => `<g class="${at[w[1]].open ? '' : 'dim'}"><path class="rail" d="${way(w)}"/><path class="gap" d="${way(w)}"/><path class="mid" d="${way(w)}"/></g>`).join('') + '</g></svg>';
    for (const p of places) {
      const [x, y, r] = SPOTS[p.id], b = document.createElement('button'), wide = r * 2 * 100 / 74;
      b.className = `spot${p.open ? '' : p.hidden ? ' unknown' : ' closed'}${p.id === chosen ? ' chosen' : ''}`; b.dataset.id = p.id; b.setAttribute('aria-label', p.open ? p.name + (p.done ? ', bell rung' : '') : p.hidden ? 'A hidden place, not found yet' : p.name + ', not open yet'); if (p.id === chosen) b.setAttribute('aria-current', 'true');
      Object.assign(b.style, { left: x / 4 + '%', top: y / HIGH * 100 + '%', width: wide / 4 + '%' });
      b.innerHTML = `<svg class="rings" viewBox="0 0 100 100" aria-hidden="true"><circle class="bed" cx="50" cy="50" r="50"/><circle class="one" cx="50" cy="50" r="41.5"/><circle class="two" cx="50" cy="50" r="47"/></svg>` + (p.open || !p.hidden ? `<svg class="sign" viewBox="0 0 64 64" aria-hidden="true">${SIGNS[p.id]}</svg>` : '<b aria-hidden="true">?</b>') + (p.done ? `<span class="rung">${icon('bell')}</span>` : '');
      b.onclick = () => pick(p.id); box.append(b);
    }
  };
  const gems = found => found.map(f => `<span class="gem${f ? ' got' : ''}">${icon('ruby')}</span>`).join('');
  const place = ({ name, line, coins, of, found, open, done }) => {
    $('placeName').textContent = name; $('placeLine').textContent = line; $('play').hidden = !open; $('tally').hidden = !open; $('play').textContent = done ? 'Play again' : 'Play';
    $('tally').innerHTML = `<span>${icon('coin')}${coins} of ${of}</span><span role="img" aria-label="${found.filter(Boolean).length} of ${found.length} rubies">${gems(found)}</span>`;
  };

  // ---- Counters, hints and names
  const hud = ({ life, coins, found }) => {
    const h = $('hearts'); if (h.dataset.n !== String(life)) { h.innerHTML = [1, 2, 3].map(i => `<span class="${i <= life ? '' : 'lost'}">${icon('heart')}</span>`).join(''); h.setAttribute('aria-label', `${life} of 3 hearts`); if (h.dataset.n > life) nudge(h, 'shake'); else if (h.dataset.n) nudge(h, 'pop'); h.dataset.n = life; }
    const c = $('coins'); if (c.textContent !== String(coins)) { c.textContent = coins; c.setAttribute('aria-label', coins + ' coins'); if (coins) nudge($('purse'), 'pop'); }
    const g = $('gems'), n = found.map(Number).join(''); if (g.dataset.n !== n) { g.innerHTML = gems(found); g.setAttribute('aria-label', `${found.filter(Boolean).length} of ${found.length} rubies`); if (g.dataset.n !== undefined && n > g.dataset.n) nudge(g, 'pop'); g.dataset.n = n; }
  };
  const nudge = (o, name) => { o.classList.remove('pop', 'shake'); void o.offsetWidth; o.classList.add(name); };
  const show = (o, text, seconds) => { clearTimeout(o.timer); o.textContent = text; o.classList.add('on'); o.timer = setTimeout(() => o.classList.remove('on'), seconds * 1000); };
  const quiet = () => { for (const id of ['hint', 'banner']) { clearTimeout($(id).timer); $(id).classList.remove('on'); } };

  // ---- Dialogs: a title, something to read, and buttons. The first button is the one that Enter presses; `back` is what Escape does.
  const sheet = ({ title, body = '', buttons, back }) => {
    const d = $('sheet'), since = performance.now(); d.innerHTML = `<div class="rows" aria-hidden="true"><i></i><i></i></div><h2 id="sheetTitle">${title}</h2>${body}<div class="buttons">${buttons.map(([label], i) => `<button${i ? '' : ' class="first"'}>${label}</button>`).join('')}</div>`;
    const act = f => { if (performance.now() - since < 350) return; d.oncancel = null; d.close(); f(); };
    [...d.querySelectorAll('.buttons button')].forEach((b, i) => { b.onclick = () => act(buttons[i][1]); });
    d.oncancel = e => { e.preventDefault(); if (back) act(back); }; if (!d.open) d.showModal(); d.scrollTop = 0; d.querySelector('.first').focus({ preventScroll: true });
  };

  /* The iris: a hole in the painted earth, ringed with rows of dashes. k = 0 is wide open, 1 is shut. For whoever wants less movement (`calm`) the earth just fades in and out. */
  const iris = (k, x, y, theme, calm) => {
    const c = $('iris'), w = innerWidth, h = innerHeight, s = min(2, devicePixelRatio || 1); c.hidden = k <= 0; if (k <= 0) return;
    if (c.width !== Math.round(w * s) || c.height !== Math.round(h * s)) { c.width = Math.round(w * s); c.height = Math.round(h * s); }
    const g = c.getContext('2d'), far = hypot(max(x, w - x), max(y, h - y)), r = (1 - k) * (far + 70) - 70 * k; g.setTransform(s, 0, 0, s, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = theme.base;
    if (calm) { g.clearRect(0, 0, w, h); g.globalAlpha = k; g.fillRect(0, 0, w, h); g.globalAlpha = 1; return; }
    g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let j = 0; j < 5; j++) { const q = r + 13 + j * 17; if (q < 4) continue; const n = Math.round(2 * PI * q / (j % 2 ? 15 : 26)), step = 2 * PI * q / n; g.strokeStyle = theme.marks[j % 2]; g.lineWidth = j % 2 ? 7 : 5.5; g.globalAlpha = 1 - j * .19; g.setLineDash(j % 2 ? [.1, step - .1] : [step * .5, step * .5]); g.lineDashOffset = j * 9; g.beginPath(); g.arc(x, y, q, 0, 2 * PI); g.stroke(); }
    g.globalAlpha = 1; g.setLineDash([]); if (r > 0) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, r, 0, 2 * PI); g.fill(); }
  };

  /* The page wears the colours of the place. */
  const dress = theme => { const s = document.documentElement.style; for (const [k, v] of [['base', theme.base], ['a', theme.marks[0]], ['b', theme.marks[1]], ['grass', theme.grass[0]], ['grass2', theme.grass[1]]]) s.setProperty('--' + k, v); document.querySelector('meta[name=theme-color]').content = theme.base; };

  JA.ui = { $, icon, gems, trail, place, hud, show, quiet, sheet, iris, dress, SAYS, RUMOURS, HINTS };
}
