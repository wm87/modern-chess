import { describe, expect, it } from 'vitest';
import { FenError, START_FEN, parseFen, toFen } from '../../src/core/fen';
import { positionOf } from '../../src/core/game';
import { legalMoves } from '../../src/core/moves';
import { lineToSan, moveToSan, moveToUci, parseSan, parseUci } from '../../src/core/notation';
import { legalSans, play } from '../helpers';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
const EN_PASSANT = 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3';

describe('FEN', () => {
  it.each([START_FEN, KIWIPETE, EN_PASSANT])('gibt %s unverändert wieder aus', (fen) => {
    expect(toFen(parseFen(fen))).toBe(fen);
  });

  it.each([
    ['zu wenige Reihen', '8/8/8 w - - 0 1'],
    ['falsche Feldzahl', 'rnbqkbnr/ppppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
    ['unbekannte Figur', 'xnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
    ['fehlender König', 'rnbq1bnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1'],
    ['Bauer auf der Grundreihe', 'P3k3/8/8/8/8/8/8/4K3 w - - 0 1'],
    ['Gegner steht im Schach', '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1'],
    ['neun Bauern', '4k3/8/8/8/8/P7/PPPPPPPP/4K3 w - - 0 1'],
    ['mehr Damen, als umgewandelt sein können', 'QQQQQ3/QQQQQ3/8/7k/8/8/8/K7 b - - 0 1'],
    ['übergroßer Zugzähler', '4k3/8/8/8/8/8/8/4K2R w - - 40000 1'],
  ])('lehnt ab: %s', (_, fen) => {
    expect(() => parseFen(fen)).toThrow(FenError);
  });

  it('erlaubt neun Damen, weil acht davon umgewandelt sein können', () => {
    expect(() => parseFen('4k3/8/8/8/8/QQQQQQQQ/Q7/4K3 b - - 0 1')).not.toThrow();
  });

  it('nennt bei einem unbekannten Zeichen die richtige Reihe', () => {
    expect(() => parseFen('4k3/8/x7/8/8/8/8/4K3 w - - 0 1')).toThrow('Reihe 6');
  });

  it('nennt das En-passant-Feld nur, wenn wirklich geschlagen werden kann', () => {
    const fenAfter = (fen: string, san: string) => toFen(positionOf(play(fen, san)));
    expect(fenAfter(START_FEN, 'e4')).toContain(' b KQkq - 0 1');
    expect(fenAfter('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', 'd5')).toContain(' w - d6 0 2');
    // The pawn on e5 is pinned by the rook.
    expect(fenAfter('4r1k1/3p4/8/4P3/8/8/8/4K3 b - - 0 1', 'd5')).toContain(' w - - 0 2');
  });

  it('streicht Rochaderechte, die nicht zum Brett passen', () => {
    const position = parseFen('4k3/8/8/8/8/8/8/4K2R w KQkq - 0 1');
    expect(toFen(position)).toBe('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
  });
});

describe('Rochade', () => {
  it('ist auf beiden Seiten möglich', () => {
    const sans = legalSans('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(sans).toEqual(expect.arrayContaining(['O-O', 'O-O-O']));
  });

  it.each([
    ['im Schach', '4r1k1/8/8/8/8/8/8/4K2R w K - 0 1'],
    ['durch ein Schach', '5rk1/8/8/8/8/8/8/4K2R w K - 0 1'],
    ['in ein Schach', 'k5r1/8/8/8/8/8/8/4K2R w K - 0 1'],
  ])('ist verboten: %s', (_, fen) => {
    expect(legalSans(fen)).not.toContain('O-O');
  });

  it('ist lang erlaubt, wenn nur das b-Feld angegriffen ist', () => {
    expect(legalSans('1r4k1/8/8/8/8/8/8/R3K3 w Q - 0 1')).toContain('O-O-O');
  });

  it('entfällt, wenn der Turm geschlagen wurde', () => {
    const game = play('r3k2r/8/8/8/8/8/6b1/R3K2R b KQkq - 0 1', 'Bxh1');
    expect(toFen(positionOf(game))).toContain(' w Qkq ');
  });
});

describe('En passant', () => {
  it('schlägt den Bauern und nur direkt nach dem Doppelschritt', () => {
    const f5 = 37;
    expect(positionOf(play(EN_PASSANT, 'exf6')).board[f5]).toBeNull();
    expect(parseSan(positionOf(play(EN_PASSANT, 'a3', 'a6')), 'exf6')).toBeNull();
  });

  it('ist verboten, wenn dadurch der eigene König im Schach steht', () => {
    expect(legalSans('8/8/8/K2pP2r/8/8/8/7k w - d6 0 1')).not.toContain('exd6');
  });
});

describe('Notation', () => {
  it.each([
    ['Linie', 'Rad1', '4k3/8/8/8/8/8/4K3/R6R w - - 0 1'],
    ['Reihe', 'R1a4', 'R7/8/8/4k3/8/8/4K3/R7 w - - 0 1'],
    ['Feld', 'Qh4e4', '6k1/8/8/8/Q6Q/8/K7/7Q w - - 0 1'],
  ])('unterscheidet gleichartige Figuren nach %s: %s', (_, san, fen) => {
    expect(legalSans(fen)).toContain(san);
  });

  it('kennzeichnet Umwandlung, Schach und Matt', () => {
    expect(legalSans('7k/P7/8/8/8/8/8/K7 w - - 0 1')).toEqual(
      expect.arrayContaining(['a8=Q+', 'a8=R+', 'a8=B', 'a8=N']),
    );
    expect(legalSans('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1')).toContain('Re8#');
  });

  it('übersetzt eine Variante der Engine bis zum ersten unmöglichen Zug', () => {
    const line = ['e2e4', 'e7e5', 'g1f3', 'e5e4', 'b8c6'];
    expect(lineToSan(parseFen(START_FEN), line)).toEqual(['e4', 'e5', 'Nf3']);
  });

  it('liest jeden erzeugten Zug wieder ein', () => {
    const position = parseFen(KIWIPETE);
    for (const move of legalMoves(position)) {
      expect(parseSan(position, moveToSan(position, move))).toEqual(move);
      expect(parseUci(position, moveToUci(move))).toEqual(move);
    }
  });
});
