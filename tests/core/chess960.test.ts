import { describe, expect, it } from 'vitest';
import { CHESS960_COUNT, chess960Position, chess960Rank } from '../../src/core/chess960';
import { START_FEN, parseFen, toFen } from '../../src/core/fen';
import { positionOf } from '../../src/core/game';
import { legalMoves } from '../../src/core/moves';
import { moveToUci, parseUci } from '../../src/core/notation';
import { legalSans, perft, play } from '../helpers';

// Reference counts by Andrew Grant: https://www.chessprogramming.org/Chess960_Perft_Results
const REFERENCES: readonly (readonly [fen: string, ...counts: number[]])[] = [
  ['bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9', 21, 528, 12189],
  ['2nnrbkr/p1qppppp/8/1ppb4/6PP/3PP3/PPP2P2/BQNNRBKR w HEhe - 1 9', 21, 807, 18002],
  ['b1q1rrkb/pppppppp/3nn3/8/P7/1PPP4/4PPPP/BQNNRKRB w GE - 1 9', 20, 479, 10471],
  ['qbbnnrkr/2pp2pp/p7/1p2pp2/8/P3PP2/1PPP1KPP/QBBNNR1R w hf - 0 9', 22, 593, 13440],
  ['bnqnrbkr/1pp2pp1/p7/3pP2p/4P1P1/8/PPPP3P/BNQNRBKR w HEhe d6 0 9', 31, 984, 28677],
  ['nrk1brnq/pp1p1pp1/7p/b1p1p3/1P6/6P1/P1PPPPQP/NRKBBRN1 w FBfb - 2 9', 29, 675, 20352],
  ['r1bnkqrb/1ppppppp/p3n3/8/6P1/4N3/PPPPPPRP/RNB1KQ1B w Aga - 1 9', 23, 457, 11416],
];

describe('Schach960: Startstellungen', () => {
  it('folgt der üblichen Nummerierung', () => {
    expect(chess960Rank(0)).toBe('BBQNNRKR');
    expect(chess960Rank(518)).toBe('RNBQKBNR');
    expect(chess960Rank(959)).toBe('RKRNNQBB');
    expect(toFen(chess960Position(518))).toBe(START_FEN);
  });

  it('liefert 960 verschiedene Stellungen, die alle Regeln erfüllen', () => {
    const ranks = Array.from({ length: CHESS960_COUNT }, (_, number) => chess960Rank(number));
    expect(new Set(ranks).size).toBe(CHESS960_COUNT);
    for (const rank of ranks) {
      expect([...rank].sort().join('')).toBe('BBKNNQRR');
      expect(rank).toMatch(/R.*K.*R/);
      expect((rank.indexOf('B') + rank.lastIndexOf('B')) % 2).toBe(1);
    }
    expect(() => chess960Position(960)).toThrow();
  });
});

describe('Schach960: Zuggenerator gegen Referenzzahlen', () => {
  for (const [fen, ...counts] of REFERENCES) {
    it(fen, { timeout: 60_000 }, () => {
      const position = parseFen(fen);
      expect(toFen(position)).toBe(fen);
      expect(counts.map((_, index) => perft(position, index + 1))).toEqual(counts);
    });
  }
});

describe('Schach960: Rochade', () => {
  const [f1, g1] = [5, 6];

  it('tauscht König und Turm, wenn sie nebeneinander stehen', () => {
    const { board } = positionOf(play('4k3/8/8/8/8/8/8/5KR1 w G - 0 1', 'O-O'));
    expect(board[g1]?.type).toBe('k');
    expect(board[f1]?.type).toBe('r');
  });

  it('wird als Zug des Königs auf den eigenen Turm geschrieben', () => {
    const position = parseFen('4k3/8/8/8/8/8/8/1R3K1R w HB - 0 1');
    const castling = legalMoves(position).filter(({ kind }) => kind.startsWith('castle'));
    expect(castling.map(moveToUci).sort()).toEqual(['f1b1', 'f1h1']);
    expect(parseUci(position, 'f1g1')?.kind).toBe('normal');
  });

  it('ist verboten, wenn der wegziehende Turm ein Schach freigibt', () => {
    expect(legalSans('4k3/8/8/8/8/8/8/1RK5 w B - 0 1')).toContain('O-O-O');
    expect(legalSans('4k3/8/8/8/8/8/8/rRK5 w B - 0 1')).not.toContain('O-O-O');
  });

  it('versteht auch die Schreibweise KQkq', () => {
    const fen = 'bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w KQkq - 0 1';
    expect(toFen(parseFen(fen))).toContain(' w HFhf - 0 1');
  });

  it('bleibt im normalen Schach beim gewohnten Königszug', () => {
    const position = parseFen('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(parseUci(position, 'e1g1')?.kind).toBe('castleKing');
    expect(parseUci(position, 'e1c1')?.kind).toBe('castleQueen');
  });
});
