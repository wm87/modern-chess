import type { Puzzle } from '../src/core/puzzles';

/** Puzzle 00sHx from the Lichess database. */
export const MATE_IN_TWO: Puzzle = {
  id: '00sHx',
  fen: 'q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17',
  moves: ['e8d7', 'a2e6', 'd7d8', 'f7f8'],
  rating: 1760,
  themes: ['mateIn2'],
};

/** Both rooks can deliver mate, although only one of them is noted. */
export const TWO_MATES: Puzzle = {
  id: 'rooks',
  fen: '7k/8/6K1/8/8/8/8/RR6 b - - 0 1',
  moves: ['h8g8', 'a1a8'],
  rating: 500,
  themes: ['mateIn1'],
};
