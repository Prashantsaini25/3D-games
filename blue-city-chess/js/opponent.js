/* The computer opponent: twelve rated players built on Stockfish.
   Stockfish looks at the position to a small, fixed depth and scores the candidate moves. The player then picks one,
   and the lower the rating the more often it settles for a worse one. Depth and `slack` were set by playing thousands
   of games: against Stockfish's own rated modes (UCI_Elo), which say what a number means, and between neighbours, so
   that every step up is one that can be felt. */
self.BC = self.BC || {};
{
  const LEVELS = [
    { rating: 800, depth: 1, lines: 60, slack: .0877 },
    { rating: 1000, depth: 1, lines: 60, slack: .059 },
    { rating: 1200, depth: 1, lines: 60, slack: .041 },
    { rating: 1400, depth: 1.4, lines: 60, slack: .0312 },
    { rating: 1600, depth: 1.8, lines: 60, slack: .0209 },
    { rating: 1800, depth: 3, lines: 60, slack: .0217 },
    { rating: 2000, depth: 4, lines: 30, slack: .0191 },
    { rating: 2200, depth: 5, lines: 20, slack: .0184 },
    { rating: 2400, depth: 6, lines: 12, slack: .019 },
    { rating: 2600, depth: 7, lines: 8, slack: .0179 },
    { rating: 2800, depth: 9, lines: 6, slack: .02 },
    { rating: 3000, depth: 11, lines: 5, slack: .013 },
  ];
  const levelFor = rating => LEVELS.find(l => l.rating === rating) || LEVELS[0];

  const OPENING = 10, OPENING_SLACK = .015;   // for the first ten half-moves even the strongest vary their choice a little
  const chance = cp => 1 / (1 + Math.exp(-.00368208 * cp));   // a score in centipawns as the expected result, 0 to 1

  /* lines: [{ move: 'e2e4', cp }], where a forced mate counts as a very large cp.
     previous: the move the player answers. Taking back is the first thing anyone sees, so it is rarely missed. */
  const pick = (lines, level, ply, previous, random = Math.random) => {
    const best = Math.max(...lines.map(l => l.cp));
    const slack = ply < OPENING ? Math.max(level.slack, OPENING_SLACK) : level.slack;
    const weights = lines.map(({ move, cp }) => {
      const cost = chance(best) - chance(cp) + Math.min(best - cp, 1000) / 10000;
      const takesBack = previous && previous.captured && move.slice(2, 4) === BC.rules.nameOf(previous.to);
      const mates = cp >= MATE - 1;
      return Math.exp(-cost / slack + (takesBack ? 1.5 : 0) + (mates ? 2 : 0));
    });
    let left = random() * weights.reduce((a, b) => a + b, 0);
    return lines.find((l, i) => (left -= weights[i]) <= 0) || lines[0];
  };

  const MATE = 10000;
  const readLine = text => {
    const m = /\bmultipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(text);
    if (!m || /(lower|upper)bound/.test(text)) return null;
    const n = +m[3];
    return { rank: +m[1], move: m[4], cp: m[2] === 'cp' ? n : n > 0 ? MATE - n : -MATE - n };
  };
  // A depth of 1.4 means: two half-moves deep on four moves out of ten, and one on the others.
  const goCommands = (game, level, seconds) => [
    `setoption name MultiPV value ${Math.min(level.lines, game.legal.length)}`,
    `position startpos${game.moves.length ? ' moves ' + game.line() : ''}`,
    `go depth ${Math.floor(level.depth + Math.random())} movetime ${seconds * 1000}`,
  ];

  /* Stockfish itself, in a Worker, spoken to in UCI. It is fetched only when somebody wants to play the computer. */
  class Engine {
    load() { return this.loading || (this.loading = this.start().catch(e => { this.loading = null; throw e; })); }
    async start() {
      const fromDisk = async () => {
        if (!self.startStockfish) await new Promise((done, fail) => document.head.append(Object.assign(document.createElement('script'), { src: 'js/lib/stockfish.js', onload: done, onerror: () => fail(Error('js/lib/stockfish.js did not load')) })));
        return new Worker(URL.createObjectURL(new Blob([`(${self.startStockfish})("${self.STOCKFISH_WASM}")`], { type: 'text/javascript' })));
      };
      const ways = [async () => new Worker('js/engine-worker.js'), fromDisk];
      if (location.protocol === 'file:') ways.shift();
      let why;
      for (const way of ways) {
        try { return await this.greet(await way()); } catch (e) { why = e; }
      }
      throw why;
    }
    greet(worker) {
      return new Promise((done, fail) => {
        const late = setTimeout(() => { worker.terminate(); fail(Error('the engine did not answer')); }, 45000);
        worker.onerror = e => { clearTimeout(late); worker.terminate(); e.preventDefault(); fail(Error(e.message || 'the engine could not start')); };
        worker.onmessage = ({ data }) => {
          if (data !== 'readyok') return;
          clearTimeout(late);
          this.worker = worker;
          worker.onmessage = e => this.hear && this.hear(String(e.data));
          worker.onerror = () => { this.worker = this.loading = this.busy = null; this.hear && this.hear('bestmove (none)'); };
          done(this);
        };
        for (const line of ['uci', 'isready']) worker.postMessage(line);
      });
    }
    send(line) { if (this.worker) this.worker.postMessage(line); }
    /* A new game: what the engine still knows of the last one is dropped before its next answer. */
    fresh() { this.cancel(); this.forget = true; return this.load(); }
    cancel() { this.job = (this.job || 0) + 1; if (this.busy) this.send('stop'); }

    /* The move the player of this level makes, as 'e2e4', or null if the question was withdrawn meanwhile. */
    async think(game, level) {
      this.cancel();
      const job = this.job, ply = game.moves.length, previous = game.last, ask = goCommands(game, level, 4);
      await this.load();
      await this.busy;
      if (job !== this.job) return null;
      if (this.forget) { this.forget = false; this.send('ucinewgame'); }
      const lines = [];
      let best = '';
      this.busy = new Promise(done => {
        this.hear = text => {
          const line = readLine(text);
          if (line) lines[line.rank - 1] = line;
          if (text.startsWith('bestmove')) { best = text.split(' ')[1]; this.hear = this.busy = null; done(); }
        };
      });
      ask.forEach(line => this.send(line));
      await this.busy;
      if (job !== this.job) return null;
      const found = lines.filter(Boolean);
      if (!found.length && best === '(none)') throw Error('the engine stopped');
      return found.length ? pick(found, level, ply, previous).move : best;
    }
  }

  BC.opponent = { LEVELS, levelFor, pick, readLine, goCommands, Engine };
}
