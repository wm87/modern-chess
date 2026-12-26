import type { Difficulty, PuzzleState } from '../app/puzzles';
import type { PuzzleTheme } from '../core/puzzles';
import { opposite } from '../core/types';
import { COLOR_NAMES } from './text';

export const DIFFICULTY_NAMES: Readonly<Record<Difficulty, string>> = {
  easier: 'Leichter',
  matched: 'Passend zu deiner Wertung',
  harder: 'Schwerer',
};

export const THEME_NAMES: Readonly<Record<PuzzleTheme, string>> = {
  mateIn1: 'Matt in 1',
  mateIn2: 'Matt in 2',
  mateIn3: 'Matt in 3',
  mateIn4: 'Matt in 4',
  fork: 'Gabel',
  pin: 'Fesselung',
  skewer: 'Spieß',
  discoveredAttack: 'Abzugsangriff',
  hangingPiece: 'Ungedeckte Figur',
  trappedPiece: 'Gefangene Figur',
  deflection: 'Ablenkung',
  attraction: 'Hinlenkung',
  sacrifice: 'Opfer',
  intermezzo: 'Zwischenzug',
  quietMove: 'Stiller Zug',
  defensiveMove: 'Verteidigung',
  zugzwang: 'Zugzwang',
  backRankMate: 'Grundreihenmatt',
  smotheredMate: 'Ersticktes Matt',
  advancedPawn: 'Vorgerückter Bauer',
  promotion: 'Umwandlung',
  opening: 'Eröffnung',
  endgame: 'Endspiel',
};

export function describePuzzle({ phase, feedback, game, change, progress }: PuzzleState): string {
  if (phase === 'failed') return 'Die Aufgaben konnten nicht geladen werden.';
  if (!game) return 'Aufgaben werden geladen …';
  switch (feedback) {
    case 'right':
      return 'Richtig! Wie geht es weiter?';
    case 'wrong':
      return 'Das ist nicht der beste Zug. Versuch es noch einmal.';
    case 'solved':
      if (change === null) return 'Gelöst. Diese Aufgabe zählt nicht.';
      // A failed first attempt has ended the streak.
      return progress.streak > 0 ? 'Gelöst!' : 'Gelöst, aber nicht im ersten Versuch.';
    case 'shown':
      return phase === 'done' ? 'Das war die Lösung.' : 'Die Lösung wird gezeigt …';
    case null:
      return phase === 'watch'
        ? 'Der Gegner zieht …'
        : `Finde den besten Zug für ${COLOR_NAMES[opposite(game.start.turn)]}.`;
  }
}
