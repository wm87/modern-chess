import { describe, expect, it } from 'vitest';
import { START_FEN, parseFen } from '../../src/core/fen';
import { claimDraw, flagFall, gameStatus, resign, resultOf, takeBack } from '../../src/core/game';
import { canStillMate } from '../../src/core/status';
import { continueWith, play } from '../helpers';

const FOOLS_MATE = ['f3', 'e5', 'g4', 'Qh4'];
const SHUFFLE = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];

describe('Automatisches Partieende', () => {
  it('erkennt Matt und den Sieger', () => {
    const game = play(START_FEN, ...FOOLS_MATE);
    expect(game.outcome).toEqual({ winner: 'b', reason: 'checkmate' });
    expect(resultOf(game)).toBe('0-1');
    expect(game.plies.at(-1)?.san).toBe('Qh4#');
    expect(() => continueWith(takeBack(game), 'Qh4', 'a3')).toThrow();
  });

  it('erkennt Patt', () => {
    const game = play('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(game.outcome).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('beendet die Partie bei der fünften Wiederholung', () => {
    const game = play(START_FEN, ...SHUFFLE, ...SHUFFLE, ...SHUFFLE, ...SHUFFLE);
    expect(game.outcome?.reason).toBe('fivefold');
  });

  it('beendet die Partie nach 75 Zügen, wertet ein Matt aber zuerst', () => {
    expect(play('4k3/8/8/8/8/8/8/R3K3 w - - 149 99', 'Ra2').outcome?.reason).toBe('seventyfive');
    expect(play('6k1/5ppp/8/8/8/8/8/K3R3 w - - 149 99', 'Re8').outcome?.reason).toBe('checkmate');
  });

  it.each([
    ['König gegen König', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', true],
    ['Springer gegen König', '4k3/8/8/8/8/8/8/4KN2 w - - 0 1', true],
    ['gleichfarbige Läufer', '4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1', true],
    ['ungleichfarbige Läufer', '2b1k3/8/8/8/8/8/8/2B1K3 w - - 0 1', false],
    ['Springer gegen Springer', '4kn2/8/8/8/8/8/8/4KN2 w - - 0 1', false],
    ['einzelner Bauer', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', false],
  ])('ungenügendes Material, %s: %s', (_, fen, dead) => {
    expect(play(fen).outcome?.reason === 'insufficient').toBe(dead);
  });
});

describe('Remis reklamieren', () => {
  it('geht erst ab der dritten Wiederholung', () => {
    const second = play(START_FEN, ...SHUFFLE);
    expect(() => claimDraw(second, 'threefold')).toThrow();
    const third = continueWith(second, ...SHUFFLE);
    expect(third.outcome).toBeNull();
    expect(resultOf(claimDraw(third, 'threefold'))).toBe('1/2-1/2');
  });

  it('geht nach 50 Zügen ohne Schlagen und Bauernzug', () => {
    const game = play('4k3/8/8/8/8/8/8/R3K3 w - - 99 80', 'Ra2');
    expect(gameStatus(game).claims).toEqual(['fifty']);
  });
});

describe('Aufgabe, Zeit und Zurücknehmen', () => {
  it.each([
    ['Springer', '4kn2/8/8/8/8/8/8/4KB2 w - - 0 1', true],
    ['Bauer', '4k3/7p/8/8/8/8/8/4KB2 w - - 0 1', true],
    ['Turm', '4kr2/8/8/8/8/8/8/4KB2 w - - 0 1', false],
    ['Dame', '3qk3/8/8/8/8/8/8/4KB2 w - - 0 1', false],
  ])('ein Läufer gegen %s kann noch mattsetzen: %s', (_, fen, possible) => {
    expect(canStillMate(parseFen(fen).board, 'w')).toBe(possible);
  });

  it('gibt bei Aufgabe dem Gegner den Sieg', () => {
    expect(resultOf(resign(play(START_FEN, 'e4'), 'b'))).toBe('1-0');
  });

  it('wertet Zeitüberschreitung als Remis, wenn der Gegner nicht mattsetzen kann', () => {
    const fen = '4k3/4q3/8/8/8/8/8/4KN2 w - - 0 1';
    const { board } = parseFen(fen);
    expect(canStillMate(board, 'w')).toBe(false);
    expect(canStillMate(board, 'b')).toBe(true);
    expect(flagFall(play(fen), 'b').outcome).toEqual({ winner: null, reason: 'timeout' });
    expect(flagFall(play(fen), 'w').outcome).toEqual({ winner: 'b', reason: 'timeout' });
  });

  it('öffnet eine beendete Partie beim Zurücknehmen wieder', () => {
    const game = takeBack(play(START_FEN, ...FOOLS_MATE), 2);
    expect(game.outcome).toBeNull();
    expect(game.plies.map(({ san }) => san)).toEqual(['f3', 'e5']);
  });
});
