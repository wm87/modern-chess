import type { Outcome, Reason } from '../core/game';
import type { Grade } from '../core/review';
import type { Claim } from '../core/status';
import type { Color, Piece, PieceType, Position } from '../core/types';

export const COLOR_NAMES: Readonly<Record<Color, string>> = { w: 'Weiß', b: 'Schwarz' };

export const PIECE_NAMES: Readonly<Record<PieceType, string>> = {
  p: 'Bauer',
  n: 'Springer',
  b: 'Läufer',
  r: 'Turm',
  q: 'Dame',
  k: 'König',
};

export const GRADE_NAMES: Readonly<Record<Grade, string>> = {
  best: 'Bester Zug',
  good: 'Guter Zug',
  inaccuracy: 'Ungenauigkeit',
  mistake: 'Fehler',
  blunder: 'Grober Fehler',
};

/** Annotation glyphs as they are common in chess literature. */
export const GRADE_GLYPHS: Readonly<Record<Grade, string>> = {
  best: '',
  good: '',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};

export const CLAIM_NAMES: Readonly<Record<Claim, string>> = {
  threefold: 'Remis: dreifache Wiederholung',
  fifty: 'Remis: 50-Züge-Regel',
};

const REASONS: Readonly<Record<Reason, string>> = {
  checkmate: 'durch Schachmatt',
  stalemate: 'durch Patt',
  insufficient: 'wegen ungenügenden Materials',
  blocked: 'wegen vollständig blockierter Stellung',
  fivefold: 'durch fünffache Stellungswiederholung',
  seventyfive: 'nach der 75-Züge-Regel',
  threefold: 'durch dreifache Stellungswiederholung',
  fifty: 'nach der 50-Züge-Regel',
  agreement: 'durch Einigung',
  resignation: 'durch Aufgabe',
  timeout: 'durch Zeitüberschreitung',
  recorded: 'laut Partieaufzeichnung',
};

const GERMAN_LETTERS: Readonly<Record<string, string>> = {
  Q: 'D',
  R: 'T',
  B: 'L',
  N: 'S',
  O: '0',
};

export function describePiece({ color, type }: Piece): string {
  const ending = type === 'q' ? 'e' : 'er';
  return `${color === 'w' ? 'weiß' : 'schwarz'}${ending} ${PIECE_NAMES[type]}`;
}

export function describeOutcome({ winner, reason }: Outcome): string {
  if (winner) return `${COLOR_NAMES[winner]} gewinnt ${REASONS[reason]}`;
  if (reason === 'timeout') return 'Remis: Zeit abgelaufen, aber kein Matt mehr möglich';
  return `Remis ${REASONS[reason]}`;
}

/** Headline for the end of a game. All reasons without an entry are draws. */
const TITLES: Readonly<Partial<Record<Reason, string>>> = {
  checkmate: 'Schachmatt!',
  stalemate: 'Patt!',
  resignation: 'Aufgegeben',
  timeout: 'Zeit abgelaufen',
};

export const titleOf = ({ reason }: Outcome): string => TITLES[reason] ?? 'Remis';

/** Converts a move from PGN notation to the German piece letters. */
export const germanSan = (san: string): string =>
  san.replace(/[QRBNO]/g, (letter) => GERMAN_LETTERS[letter] ?? letter);

/** Adds move numbers to a line of play, for example "12… Sc6", "13. Lb5". */
export function numberMoves({ turn, fullmoves }: Position, sans: readonly string[]): string[] {
  const offset = turn === 'w' ? 0 : 1;
  return sans.map((san, index) => {
    const half = offset + index;
    const number = fullmoves + Math.floor(half / 2);
    if (half % 2 === 0) return `${number}. ${germanSan(san)}`;
    return index === 0 ? `${number}… ${germanSan(san)}` : germanSan(san);
  });
}
