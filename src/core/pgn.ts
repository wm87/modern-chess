import { START_FEN, parseFen, startPosition, toFen } from './fen';
import { newGame, playMove, positionOf, resultOf, takeBack } from './game';
import type { Game, Ply, Result } from './game';
import { parseSan } from './notation';
import { addVariation, pathOf } from './variations';
import type { Variation } from './variations';

export type PgnTags = Readonly<Record<string, string>>;

export interface PgnGame {
  readonly tags: PgnTags;
  readonly game: Game;
  readonly variations: readonly Variation[];
  /** Result as recorded in the file, which may stem from a resignation. */
  readonly result: Result;
}

/** The message is written for players and can be shown as it is. */
export class PgnError extends Error {
  override readonly name = 'PgnError';
}

const ROSTER_DEFAULTS: PgnTags = {
  Event: '?',
  Site: '?',
  Date: '????.??.??',
  Round: '?',
  White: '?',
  Black: '?',
};
const DERIVED_TAGS = new Set(['Result', 'SetUp', 'FEN', 'Variant']);
const LINE_LENGTH = 79;

const tagLine = (name: string, value: string): string =>
  `[${name} "${value.replace(/[\\"]/g, '\\$&')}"]`;

/** @param numbered Whether a move of Black needs its number, as after a variation. */
function writePly({ san, move, position }: Ply, numbered: boolean): string[] {
  if (move.color === 'w') return [`${position.fullmoves}.`, san];
  // The move number has already gone up after a move of Black.
  return numbered ? [`${position.fullmoves - 1}...`, san] : [san];
}

function moveTokens(game: Game, variations: readonly Variation[]): string[] {
  // A variation replaces a move. Beyond the end of the game it repeats the last one.
  const branches = variations.map((variation) => {
    const replaced = Math.min(variation.from, game.plies.length - 1);
    const moves = pathOf(game, variation).slice(replaced);
    const tokens = moves.flatMap((ply, index) => writePly(ply, index === 0));
    return { replaced, text: `(${tokens.join(' ')})` };
  });

  let numbered = true;
  const tokens = game.plies.flatMap((ply, index) => {
    const written = writePly(ply, numbered);
    const texts = branches.filter(({ replaced }) => replaced === index).map(({ text }) => text);
    numbered = texts.length > 0;
    return [...written, ...texts.flatMap((text) => text.split(' '))];
  });
  return [...tokens, resultOf(game)];
}

function wrap(tokens: readonly string[]): string {
  const lines: string[] = [];
  let line = '';
  for (const token of tokens) {
    if (line && line.length + 1 + token.length > LINE_LENGTH) {
      lines.push(line);
      line = token;
    } else {
      line = line ? `${line} ${token}` : token;
    }
  }
  return [...lines, line].join('\n');
}

export function toPgn(
  game: Game,
  tags: PgnTags = {},
  variations: readonly Variation[] = [],
): string {
  const written = Object.entries({ ...ROSTER_DEFAULTS, ...tags }).filter(
    ([name]) => !DERIVED_TAGS.has(name),
  );
  const rosterSize = Object.keys(ROSTER_DEFAULTS).length;
  const lines = written.map(([name, value]) => tagLine(name, value));
  // The standard places the result right after the other roster tags.
  lines.splice(rosterSize, 0, tagLine('Result', resultOf(game)));

  const fen = toFen(game.start);
  if (game.start.chess960) lines.push(tagLine('Variant', 'Chess960'));
  if (fen !== START_FEN) lines.push(tagLine('SetUp', '1'), tagLine('FEN', fen));
  return `${lines.join('\n')}\n\n${wrap(moveTokens(game, variations))}\n`;
}

const TOKEN = /\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]|\{[^}]*\}|;[^\n]*|\$\d+|[()]|[^\s(){};]+/g;
const RESULTS: readonly string[] = ['1-0', '0-1', '1/2-1/2', '*'];

const isResult = (text: string | undefined): text is Result =>
  text !== undefined && RESULTS.includes(text);

/** Move numbers, comments, annotation glyphs and "e.p." carry no move. */
const isNoise = (token: string): boolean => /^([{;$].*|\d+|[.!?]+|e\.p\.?|)$/s.test(token);

interface Line {
  readonly game: Game;
  /** An impossible move makes the rest of a variation unreadable. */
  readonly broken: boolean;
}

function beginLine({ FEN, Variant = '' }: PgnTags): Line {
  const start = FEN === undefined ? startPosition() : parseFen(FEN, /960|fischer/i.test(Variant));
  return { game: newGame(start), broken: false };
}

function playSan(game: Game, san: string): Game | null {
  const move = parseSan(positionOf(game), san);
  // Older games may continue beyond draws that end a game automatically today.
  return move && playMove({ ...game, outcome: null }, move);
}

function describeImpossible(game: Game, san: string): string {
  const { turn, fullmoves } = positionOf(game);
  return `Zug ${fullmoves}${turn === 'w' ? '.' : '...'} ${san} ist nicht möglich.`;
}

/** Reads the first game of a file including its variations. */
export function parsePgn(text: string): PgnGame {
  const tags: Record<string, string> = {};
  /** Lines interrupted by the variation that is being read, the game itself first. */
  const outer: Line[] = [];
  const paths: (readonly Ply[])[] = [];
  let line: Line | null = null;
  let result: Result | null = null;

  for (const [token, tag, value] of text.matchAll(TOKEN)) {
    if (tag !== undefined && value !== undefined) {
      if (line) break;
      tags[tag] = value.replace(/\\(.)/g, '$1');
      continue;
    }
    const san = token.replace(/^\d+\.+/, '');
    if (isNoise(san)) continue;
    if (isResult(token)) {
      if (outer.length > 0) continue;
      result = token;
      break;
    }

    const current: Line = line ?? beginLine(tags);
    if (token === '(') {
      outer.push(current);
      line = { ...current, game: takeBack(current.game) };
    } else if (token === ')') {
      paths.push(current.game.plies);
      line = outer.pop() ?? current;
    } else if (!current.broken) {
      const game = playSan(current.game, san);
      if (!game && outer.length === 0) throw new PgnError(describeImpossible(current.game, san));
      line = game ? { game, broken: false } : { ...current, broken: true };
    }
  }
  if (!line && Object.keys(tags).length === 0) {
    throw new PgnError('Der Text enthält keine Schachpartie.');
  }

  const last = line ?? beginLine(tags);
  const { game } = outer[0] ?? last;
  const variations = [...paths, last.game.plies].reduce<readonly Variation[]>(
    (kept, path) => addVariation(kept, game, path),
    [],
  );
  const recorded = isResult(tags.Result) ? tags.Result : '*';
  return { tags, game, variations, result: game.outcome ? resultOf(game) : (result ?? recorded) };
}
