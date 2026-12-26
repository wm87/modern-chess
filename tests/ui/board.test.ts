// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { START_FEN, parseFen } from '../../src/core/fen';
import { positionOf } from '../../src/core/game';
import { legalMoves } from '../../src/core/moves';
import { moveToUci } from '../../src/core/notation';
import { parseSquare } from '../../src/core/squares';
import { HtmlBoard } from '../../src/ui/html-board';
import { Selection } from '../../src/ui/selection';
import { cellOf, diffBoards, squareInCell } from '../../src/ui/stage';
import { describeOutcome, germanSan } from '../../src/ui/text';
import { play } from '../helpers';

function diffAfter(fen: string, san: string) {
  const game = play(fen, san);
  return diffBoards(game.start.board, positionOf(game).board);
}

const at = (name: string) => parseSquare(name);

describe('Unterschiede zwischen zwei Stellungen', () => {
  it('erkennt beide Figuren einer Rochade', () => {
    const { moved, removed, added } = diffAfter('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O');
    expect(moved).toHaveLength(2);
    expect(moved).toContainEqual({ from: at('e1'), to: at('g1') });
    expect(moved).toContainEqual({ from: at('h1'), to: at('f1') });
    expect([removed, added]).toEqual([[], []]);
  });

  it('entfernt den Bauern bei en passant', () => {
    const diff = diffAfter('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6');
    expect(diff.moved).toEqual([{ from: at('e5'), to: at('d6') }]);
    expect(diff.removed).toEqual([at('d5')]);
  });

  it('ersetzt den Bauern bei einer Umwandlung', () => {
    const diff = diffAfter('7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a8=Q');
    expect(diff).toEqual({ moved: [], removed: [at('a7')], added: [at('a8')] });
  });
});

describe('Brett', () => {
  function setup(fen: string, flipped = false) {
    const position = parseFen(fen);
    const played: string[][] = [];
    const selection = new Selection(
      (moves) => played.push(moves.map(moveToUci)),
      () => {
        render();
      },
    );
    const board = new HtmlBoard(selection);
    const render = () => {
      board.render({
        position,
        flipped,
        lastMove: null,
        check: null,
        hint: null,
        arrows: [],
        ...selection.view,
      });
    };
    selection.setLegal(legalMoves(position));
    render();
    document.body.replaceChildren(board.element);

    const square = (name: string) => {
      const button = board.element.querySelector<HTMLButtonElement>(`[data-square="${name}"]`);
      if (!button) throw new Error(`Feld ${name} fehlt`);
      return button;
    };
    return { board, played, square };
  }

  it('zeigt alle Figuren und benennt die Felder', () => {
    const { board, square } = setup(START_FEN);
    expect(board.element.querySelectorAll('.piece')).toHaveLength(32);
    expect(square('d1').getAttribute('aria-label')).toBe('d1, weiße Dame');
    expect(square('e4').getAttribute('aria-label')).toBe('e4, leer');
  });

  it('zieht mit zwei Klicks und markiert die Ziele', () => {
    const { board, played, square } = setup(START_FEN);
    square('g1').click();
    const targets = [...board.element.querySelectorAll<HTMLElement>('.target')];
    expect(targets.map(({ dataset }) => dataset.square).sort()).toEqual(['f3', 'h3']);
    square('f3').click();
    expect(played).toEqual([['g1f3']]);
    expect(board.element.querySelectorAll('.target')).toHaveLength(0);
  });

  it('wechselt die Auswahl und hebt sie beim zweiten Klick auf', () => {
    const { played, square } = setup(START_FEN);
    square('g1').click();
    square('e2').click();
    expect(square('e2').classList.contains('selected')).toBe(true);
    square('e2').click();
    expect(square('e2').classList.contains('selected')).toBe(false);
    expect(played).toEqual([]);
  });

  it('bietet bei einer Umwandlung alle vier Figuren an', () => {
    const { played, square } = setup('7k/P7/8/8/8/8/8/K7 w - - 0 1');
    square('a7').click();
    square('a8').click();
    expect(played).toEqual([['a7a8q', 'a7a8r', 'a7a8b', 'a7a8n']]);
  });

  it.each([
    [false, 'e3'],
    [true, 'e1'],
  ])('folgt den Pfeiltasten, gedreht: %s', (flipped, expected) => {
    const { square } = setup(START_FEN, flipped);
    square('e2').focus();
    square('e2').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(square(expected));
  });

  it('rechnet Felder und Bildschirmposition verlustfrei um', () => {
    for (const flipped of [false, true]) {
      for (let square = 0; square < 64; square += 1) {
        expect(squareInCell(cellOf(square, flipped), flipped)).toBe(square);
      }
    }
  });
});

describe('Texte', () => {
  it('übersetzt Züge und Ergebnisse', () => {
    expect(['Nxe5+', 'O-O-O', 'exd8=Q#', 'bxc3'].map(germanSan)).toEqual([
      'Sxe5+',
      '0-0-0',
      'exd8=D#',
      'bxc3',
    ]);
    expect(describeOutcome({ winner: 'w', reason: 'checkmate' })).toBe(
      'Weiß gewinnt durch Schachmatt',
    );
  });
});
