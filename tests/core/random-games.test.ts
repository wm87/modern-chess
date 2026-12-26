import { describe, expect, it } from 'vitest';
import { startPosition } from '../../src/core/fen';
import { newGame, playMove, positionOf } from '../../src/core/game';
import type { Game } from '../../src/core/game';
import { legalMoves } from '../../src/core/moves';
import { parsePgn, toPgn } from '../../src/core/pgn';
import { createRandom } from '../fake-engine';

const LINE_LENGTH = 79;
const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);

function playRandomly(seed: number): Game {
  const random = createRandom(seed);
  let game = newGame(startPosition());
  while (!game.outcome && game.plies.length < 150) {
    const moves = legalMoves(positionOf(game));
    const move = moves[Math.floor(random() * moves.length)];
    if (!move) break;
    game = playMove(game, move);
  }
  return game;
}

describe('PGN zufälliger Partien', () => {
  const games = SEEDS.map(playRandomly);

  it('ergibt beim Lesen wieder dieselbe Partie', () => {
    for (const game of games) expect(parsePgn(toPgn(game)).game).toEqual(game);
  });

  it('füllt jede Zeile so weit wie erlaubt', () => {
    for (const game of games) {
      const [, moves = ''] = toPgn(game).trimEnd().split('\n\n');
      const lines = moves.split('\n');
      lines.forEach((line, index) => {
        expect(line.length).toBeLessThanOrEqual(LINE_LENGTH);
        const [next] = lines[index + 1]?.split(' ') ?? [];
        if (next) expect(line.length + 1 + next.length).toBeGreaterThan(LINE_LENGTH);
      });
    }
  });
});
