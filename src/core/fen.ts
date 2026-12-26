import { isInCheck, kingSquare } from './attacks';
import { legalMoves } from './moves';
import { fileName, fileOf, parseSquare, rankOf, squareAt, squareName } from './squares';
import { opposite } from './types';
import type { Board, Color, Piece, PieceType, Position, Square } from './types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** The message is written for players and can be shown as it is. */
export class FenError extends Error {
  override readonly name = 'FenError';
}

const PAWNS = 8;
/** Pieces of each side at the start. Any more of them must be promoted pawns. */
const STARTING_PIECES = [
  ['n', 2],
  ['b', 2],
  ['r', 2],
  ['q', 1],
] as const;

/** File of the king at the start of a classic game. */
const CLASSIC_KING_FILE = 4;

const holds = (board: Board, square: Square, color: Color, type: PieceType): boolean =>
  board[square]?.color === color && board[square].type === type;

function parseBoard(text: string): (Piece | null)[] {
  const rows = text.split('/');
  if (rows.length !== 8) throw new FenError('Die Stellung braucht genau 8 Reihen.');

  const board = new Array<Piece | null>(64).fill(null);
  rows.forEach((row, index) => {
    const rank = 7 - index;
    let file = 0;
    for (const char of row) {
      if (/[1-8]/.test(char)) {
        file += Number(char);
      } else if (/[pnbrqk]/i.test(char)) {
        if (file < 8) {
          const type = char.toLowerCase() as PieceType;
          board[squareAt(file, rank)] = { color: char === type ? 'b' : 'w', type };
        }
        file += 1;
      } else {
        throw new FenError(`Unbekanntes Zeichen „${char}“ in Reihe ${rank + 1}.`);
      }
    }
    if (file !== 8) throw new FenError(`Reihe ${rank + 1} hat nicht genau 8 Felder.`);
  });
  return board;
}

function assertPlayable(board: Board): void {
  for (const [color, name] of [
    ['w', 'Weiß'],
    ['b', 'Schwarz'],
  ] as const) {
    const count = (type: PieceType): number =>
      board.filter((piece) => piece?.type === type && piece.color === color).length;
    if (count('k') !== 1) throw new FenError(`${name} braucht genau einen König.`);

    // Stockfish crashes on positions with more pieces than promotions allow.
    const promoted = STARTING_PIECES.reduce(
      (sum, [type, amount]) => sum + Math.max(0, count(type) - amount),
      0,
    );
    if (count('p') + promoted > PAWNS) {
      throw new FenError(`${name} hat mehr Figuren, als in einer Partie möglich sind.`);
    }
  }
  const strayPawn = board.some(
    (piece, square) => piece?.type === 'p' && (rankOf(square) === 0 || rankOf(square) === 7),
  );
  if (strayPawn) throw new FenError('Auf der ersten und achten Reihe darf kein Bauer stehen.');
}

/** Rooks of one color that may castle, the one on the king's side first. */
function castlingRooks(text: string, board: Board, color: Color, chess960: boolean): Square[] {
  const king = kingSquare(board, color);
  const rank = color === 'w' ? 0 : 7;
  if (rankOf(king) !== rank) return [];

  const isRook = (square: Square): boolean => holds(board, square, color, 'r');
  const rooks = [...text].flatMap((letter) => {
    const name = letter.toLowerCase();
    if ((letter === name) !== (color === 'b')) return [];
    if (name !== 'k' && name !== 'q') {
      const square = parseSquare(`${name}${rank + 1}`);
      return square !== null && isRook(square) ? [square] : [];
    }
    const outside = name === 'k' ? [7, 6, 5, 4, 3, 2, 1] : [0, 1, 2, 3, 4, 5, 6];
    const outermost = outside
      .map((file) => squareAt(file, rank))
      .find((square) => isRook(square) && square > king === (name === 'k'));
    if (outermost === undefined) return [];
    // Many published FENs keep rights of rooks that have left their corner.
    const classic = !chess960 && fileOf(king) === CLASSIC_KING_FILE;
    return classic && fileOf(outermost) !== outside[0] ? [] : [outermost];
  });
  const sides = [rooks.find((rook) => rook > king), rooks.find((rook) => rook < king)];
  return sides.filter((rook) => rook !== undefined);
}

/**
 * Understands the classic letters KQkq as well as the files used for Chess960.
 * Rights that contradict the board are ignored.
 */
function parseCastling(
  text: string,
  board: Board,
  chess960: boolean,
): Pick<Position, 'castling' | 'chess960'> {
  if (!/^(-|[a-hkq]{1,4})$/i.test(text)) throw new FenError('Die Rochaderechte sind ungültig.');
  const rooksOf = (color: Color): Square[] => castlingRooks(text, board, color, chess960);
  const isClassic = (rook: Square, color: Color): boolean =>
    fileOf(kingSquare(board, color)) === CLASSIC_KING_FILE && [0, 7].includes(fileOf(rook));
  const [white, black] = [rooksOf('w'), rooksOf('b')];
  return {
    castling: [...white, ...black],
    chess960: !(
      white.every((rook) => isClassic(rook, 'w')) && black.every((rook) => isClassic(rook, 'b'))
    ),
  };
}

function castlingToFen({ castling, chess960 }: Position): string {
  const letters = castling.map((rook) => {
    const letter = chess960 ? fileName(rook) : fileOf(rook) === 7 ? 'k' : 'q';
    return rankOf(rook) === 0 ? letter.toUpperCase() : letter;
  });
  return letters.join('') || '-';
}

function parseEnPassant(text: string, board: Board, turn: Color): Square | null {
  if (text === '-') return null;
  const square = parseSquare(text);
  if (square === null) throw new FenError('Das En-passant-Feld ist ungültig.');

  const behind = turn === 'w' ? 8 : -8;
  const plausible =
    rankOf(square) === (turn === 'w' ? 5 : 2) &&
    !board[square] &&
    !board[square + behind] &&
    holds(board, square - behind, opposite(turn), 'p');
  return plausible ? square : null;
}

function parseCounter(text: string, minimum: number): number {
  // Four digits exceed every possible game, and Stockfish rejects much larger numbers.
  if (!/^\d{1,4}$/.test(text)) throw new FenError('Die Zugzähler sind ungültig.');
  return Math.max(minimum, Number(text));
}

/**
 * @param chess960 Whether the text is known to stem from a Chess960 game. Only
 *   matters for the letters KQkq if the king stands on its classic square.
 */
export function parseFen(fen: string, chess960 = false): Position {
  const [placement = '', turn = 'w', castling = '-', enPassant = '-', half = '0', full = '1'] = fen
    .trim()
    .split(/\s+/);

  const board = parseBoard(placement);
  assertPlayable(board);
  if (turn !== 'w' && turn !== 'b') throw new FenError('Am Zug muss „w“ oder „b“ sein.');

  const position: Position = {
    board,
    turn,
    ...parseCastling(castling, board, chess960),
    enPassant: parseEnPassant(enPassant, board, turn),
    halfmoves: parseCounter(half, 0),
    fullmoves: parseCounter(full, 1),
  };
  if (isInCheck(position, opposite(turn))) {
    throw new FenError('Die Seite, die nicht am Zug ist, darf nicht im Schach stehen.');
  }
  return position;
}

function boardToFen(board: Board): string {
  const rows: string[] = [];
  for (let rank = 7; rank >= 0; rank -= 1) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < 8; file += 1) {
      const piece = board[squareAt(file, rank)];
      if (!piece) {
        empty += 1;
        continue;
      }
      if (empty > 0) row += String(empty);
      empty = 0;
      row += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
    }
    rows.push(empty > 0 ? row + String(empty) : row);
  }
  return rows.join('/');
}

/**
 * Identifies a position for the repetition rule. The en passant square only
 * counts if the capture is actually legal (FIDE Laws of Chess, article 9.2.3).
 */
export function positionKey(position: Position): string {
  const castling = castlingToFen(position);
  const capturable =
    position.enPassant !== null && legalMoves(position).some((move) => move.kind === 'enPassant');
  const enPassant =
    capturable && position.enPassant !== null ? squareName(position.enPassant) : '-';
  return `${boardToFen(position.board)} ${position.turn} ${castling} ${enPassant}`;
}

export const toFen = (position: Position): string =>
  `${positionKey(position)} ${position.halfmoves} ${position.fullmoves}`;

export const startPosition = (): Position => parseFen(START_FEN);
