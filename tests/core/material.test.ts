import { describe, expect, it } from 'vitest';
import { START_FEN, parseFen } from '../../src/core/fen';
import { materialLead } from '../../src/core/material';

describe('Materialvorteil', () => {
  it('nennt überzählige Figuren beider Seiten, Punkte aber nur der führenden', () => {
    const { board } = parseFen('4k3/ppp5/8/8/8/8/PP6/RN2K3 w - - 0 1');
    expect(materialLead(board, 'w')).toEqual({ pieces: ['r', 'n'], points: 7 });
    expect(materialLead(board, 'b')).toEqual({ pieces: ['p'], points: 0 });
  });

  it('ist zu Beginn ausgeglichen', () => {
    const { board } = parseFen(START_FEN);
    expect(materialLead(board, 'w')).toEqual({ pieces: [], points: 0 });
  });
});
