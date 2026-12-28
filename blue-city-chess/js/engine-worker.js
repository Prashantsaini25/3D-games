/* Runs Stockfish off the main thread. Opened from disk, a page may not start this file, so opponent.js then does the same from a Blob. */
importScripts('lib/stockfish.js');
startStockfish(STOCKFISH_WASM);
