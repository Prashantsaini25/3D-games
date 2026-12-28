/* The flat pieces, for the 2D board and everywhere a piece appears as a small picture.
   Each is drawn in a box of 100 by 100. `body` is the silhouette, `lines` the carving. The knight's outline is shared with the 3D knight. */
self.BC = self.BC || {};
{
  const FOOT = 'M24 90C21 90 20 88 20 86C20 81 24 79 28 78L72 78C76 79 80 81 80 86C80 88 79 90 76 90Z';
  const HORSE = 'M29 80C28 70 33 63 40 57C44 53.5 46.5 50.5 47 46.5C43 50.5 39 52 34.5 52C32 54.5 30.5 57.5 27.5 59.5C24.5 61.5 21 61 18.8 58.8C16.2 56.2 15.2 52.5 16 48.5C17.5 43 21.5 38.5 24.5 32.5C26.5 28 29 24.5 33.5 21.5C33.5 16.5 35 11.5 38.5 7.5C41 9.5 43 12.5 44 15.5C46.5 12.5 49.5 10.5 53 10C54 13 54 16 53.2 18.6C67 25 76.5 39 76.5 57C76.5 66 75 73 72.5 80Z';

  const SET = {
    p: {
      body: ['M50 18C58.5 18 65 24.5 65 32.5C65 37.5 62.5 41.5 59 44L65 47C67 48 67 52 65 52.5L57.5 53C58 64 62 71 70 78L30 78C38 71 42 64 42.5 53L35 52.5C33 52 33 48 35 47L41 44C37.5 41.5 35 37.5 35 32.5C35 24.5 41.5 18 50 18Z', FOOT],
      lines: ['M41 53L59 53', 'M31 78L69 78'],
    },
    r: {
      body: ['M29 14L40 14L40 21L45 21L45 14L55 14L55 21L60 21L60 14L71 14L71 31L64 38L64 40C64 56 66 68 72 78L28 78C34 68 36 56 36 40L36 38L29 31Z', FOOT],
      lines: ['M31 30L69 30', 'M36.5 39L63.5 39', 'M30 78L70 78'],
      light: 'M28 12L55 12L55 31L51.5 39C51.5 56 52 68 56 78L62 78L62 92L18 92L18 78L28 78C34 68 36 56 36 40L28 32Z',
    },
    n: {
      body: [HORSE, FOOT],
      lines: ['M31 80L71 80', 'M19.5 55.5C22.5 55 25 53.5 27 51', 'M47 46.5C49.5 43 50 39.5 49 36', 'M56 27C62 33 66 41 67.5 50', 'M52 33C57 39 60 46.5 61 55'],
      dots: [[35.5, 30.5, 2.7], [21.3, 48.5, 1.7]],
    },
    b: {
      body: ['M50 6.5C53.5 6.5 56 9 56 12C56 14 55 15.5 53.5 16.8C62 22.5 67 30 67 37.5C67 42.5 64.5 46.5 60 49L66 51.5C68 52.5 68 56.5 66 57L58 57.5C58.5 66 62.5 72 70.5 78L29.5 78C37.5 72 41.5 66 42 57.5L34 57C32 56.5 32 52.5 34 51.5L40 49C35.5 46.5 33 42.5 33 37.5C33 30 38 22.5 46.5 16.8C45 15.5 44 14 44 12C44 9 46.5 6.5 50 6.5Z', FOOT],
      lines: ['M41 57.5L59 57.5', 'M40 49.5L60 49.5', 'M31 78L69 78', 'M59.5 23.5L51.5 34.5'],
    },
    q: {
      body: ['M50 7.5C52.8 7.5 55 9.7 55 12.3C55 14 54.2 15.4 53 16.3L56.8 29L62.8 17.6C61.6 16.7 60.8 15.3 60.8 13.7C60.8 11 63 8.9 65.7 8.9C68.4 8.9 70.5 11 70.5 13.7C70.5 16.2 68.6 18.2 66.2 18.5L66.5 31L73.5 23.5C73.2 22.9 73 22.2 73 21.5C73 18.9 75.1 16.8 77.7 16.8C80.3 16.8 82.4 18.9 82.4 21.5C82.4 24 80.5 26 78.1 26.2L65.5 47L67.5 48.5C69.5 49.5 69.5 53.5 67.5 54L59.5 54.5C60 64.5 64 71.5 72 78L28 78C36 71.5 40 64.5 40.5 54.5L32.5 54C30.5 53.5 30.5 49.5 32.5 48.5L34.5 47L21.9 26.2C19.5 26 17.6 24 17.6 21.5C17.6 18.9 19.7 16.8 22.3 16.8C24.9 16.8 27 18.9 27 21.5C27 22.2 26.8 22.9 26.5 23.5L33.5 31L33.8 18.5C31.4 18.2 29.5 16.2 29.5 13.7C29.5 11 31.6 8.9 34.3 8.9C37 8.9 39.2 11 39.2 13.7C39.2 15.3 38.4 16.7 37.2 17.6L43.2 29L47 16.3C45.8 15.4 45 14 45 12.3C45 9.7 47.2 7.5 50 7.5Z', FOOT],
      lines: ['M36 47L64 47', 'M40 54.5L60 54.5', 'M31 78L69 78'],
    },
    k: {
      body: ['M46.3 4.5L53.7 4.5L53.2 9L61 8.2L61 15.6L53.2 14.8L53.9 23C61 23.3 67.5 25 70.5 27.5C71.5 28.5 71.5 30 71 31.5L63.5 46.5L67.5 49C69.5 50 69.5 54 67.5 54.5L59.5 55C60 65 64 72 72 78L28 78C36 72 40 65 40.5 55L32.5 54.5C30.5 54 30.5 50 32.5 49L36.5 46.5L29 31.5C28.5 30 28.5 28.5 29.5 27.5C32.5 25 39 23.3 46.1 23L46.8 14.8L39 15.6L39 8.2L46.8 9Z', FOOT],
      lines: ['M36.5 46.5L63.5 46.5', 'M40 55L60 55', 'M31 78L69 78', 'M34 32.5C44 29 56 29 66 32.5'],
    },
  };

  const INK = { w: { edge: '#1b2552', width: 7, fill: '#fffdf5', shade: '#c9d3ea', line: '#1b2552' }, b: { edge: '#161f48', width: 3.5, fill: '#333e76', shade: '#161f48', line: '#d5def4' } };

  let serial = 0;
  /* Light comes from the left: the whole body is laid down in shade, then a narrower copy of it in the light. */
  const markup = (piece, ink = INK[BC.rules.colorOf(piece)]) => {
    const kind = piece.toLowerCase(), { body, lines, light, dots = [] } = SET[kind], id = 'g' + ++serial, d = body.join('');
    return `<clipPath id="${id}"><path d="${d}"/></clipPath>`
      + `<path d="${d}" fill="none" stroke="${ink.edge}" stroke-width="${ink.width}" stroke-linejoin="round"/><path d="${d}" fill="${ink.shade}"/>`
      + `<g clip-path="url(#${id})"><path d="${light || d}" fill="${ink.fill}"${light ? '' : ` transform="${kind === 'n' ? 'translate(-7 0)' : 'translate(9.5 0) scale(.67 1)'}"`}/></g>`
      + lines.map(l => `<path d="${l}" fill="none" stroke="${ink.line}" stroke-width="3" stroke-linecap="round"/>`).join('')
      + dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ink.line}"/>`).join('');
  };
  const svg = (piece, ink) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true">${markup(piece, ink)}</svg>`;

  BC.glyphs = { svg, markup, HORSE, INK };
}
