import { describe, expect, it } from 'vitest';
import { createBoard } from '../board';
import { Game } from '../game';
import { getCells } from '../pieces';
import { getKicks } from '../srs';
import { boardFrom } from './helpers';

const sorted = (c: readonly (readonly [number, number])[]) =>
  [...c].map(([x, y]) => `${x},${y}`).sort();

function gameWith(board = createBoard()) {
  const g = new Game({ seed: 1, lineClearDelay: 0 });
  g.board = board;
  return g;
}

describe('SRS rotation states', () => {
  it('T rotates through the four SRS states', () => {
    expect(sorted(getCells('T', 0))).toEqual(sorted([[1, 0], [0, 1], [1, 1], [2, 1]]));
    expect(sorted(getCells('T', 1))).toEqual(sorted([[1, 0], [1, 1], [2, 1], [1, 2]]));
    expect(sorted(getCells('T', 2))).toEqual(sorted([[0, 1], [1, 1], [2, 1], [1, 2]]));
    expect(sorted(getCells('T', 3))).toEqual(sorted([[1, 0], [0, 1], [1, 1], [1, 2]]));
  });

  it('I uses the 4x4 box (vertical in column 2 for state R)', () => {
    expect(sorted(getCells('I', 0))).toEqual(sorted([[0, 1], [1, 1], [2, 1], [3, 1]]));
    expect(sorted(getCells('I', 1))).toEqual(sorted([[2, 0], [2, 1], [2, 2], [2, 3]]));
    expect(sorted(getCells('I', 2))).toEqual(sorted([[0, 2], [1, 2], [2, 2], [3, 2]]));
    expect(sorted(getCells('I', 3))).toEqual(sorted([[1, 0], [1, 1], [1, 2], [1, 3]]));
  });
});

describe('SRS kick tables', () => {
  it('JLSTZ 0→R uses standard offsets (y flipped to board-down)', () => {
    expect(getKicks('T', 0, 1)).toEqual([[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]]);
  });

  it('I 0→R uses I-specific offsets', () => {
    expect(getKicks('I', 0, 1)).toEqual([[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]]);
  });

  it('O never kicks; 180 has its own table', () => {
    expect(getKicks('O', 0, 1)).toEqual([[0, 0]]);
    expect(getKicks('T', 0, 2)).toHaveLength(6);
  });

  it('every rotation pair has data', () => {
    for (const t of ['I', 'T', 'S', 'Z', 'J', 'L'] as const) {
      for (let from = 0; from < 4; from++) {
        for (const d of [1, 3, 2]) {
          const to = (from + d) % 4;
          expect(() => getKicks(t, from as 0, to as 0)).not.toThrow();
        }
      }
    }
  });
});

describe('wall kicks in game', () => {
  it('T against the left wall kicks right when rotating R→2', () => {
    const g = gameWith();
    g.active = { type: 'T', rotation: 1, x: -1, y: 10 };
    expect(g.rotate(1)).toBe(true);
    expect(g.active).toMatchObject({ rotation: 2, x: 0, y: 10 });
  });

  it('vertical I against the left wall kicks +2 when rotating R→0', () => {
    const g = gameWith();
    g.active = { type: 'I', rotation: 1, x: -2, y: 10 };
    expect(g.rotate(-1)).toBe(true);
    expect(g.active).toMatchObject({ rotation: 0, x: 0, y: 10 });
  });

  it('rotation fails when every kick is blocked', () => {
    const rows = Array.from({ length: 22 }, () => 'XXXX...XXX');
    const g = gameWith(boardFrom(rows));
    // vertical I in the 3-wide shaft (column 5) cannot become horizontal
    g.active = { type: 'I', rotation: 1, x: 3, y: 5 };
    expect(g.rotate(1)).toBe(false);
    expect(g.active!.rotation).toBe(1);
  });

  it('supports CCW and 180 rotation', () => {
    const g = gameWith();
    g.active = { type: 'J', rotation: 0, x: 3, y: 10 };
    g.rotate(-1);
    expect(g.active!.rotation).toBe(3);
    g.rotate(2);
    expect(g.active!.rotation).toBe(1);
  });
});

describe('T-spin detection', () => {
  it('scores a T-Spin Double', () => {
    const g = gameWith(
      boardFrom([
        '...X......', // overhang above the slot
        'XXX...XXXX',
        'XXXX.XXXXX',
      ]),
    );
    g.drainEvents();
    // T in state R sits beside the overhang; rotating CW tucks it into the slot
    g.active = { type: 'T', rotation: 1, x: 3, y: g.board.length - 3 };
    expect(g.rotate(1)).toBe(true);
    g.hardDrop();
    const clear = g.drainEvents().find((e) => e.type === 'clear');
    expect(clear).toMatchObject({ type: 'clear', lines: 2, tSpin: 'full', points: 1200 });
    expect(g.lines).toBe(2);
  });

  it('a T that just drops in is not a T-spin', () => {
    const g = gameWith(boardFrom(['XXX...XXXX', 'XXXX.XXXXX']));
    g.active = { type: 'T', rotation: 2, x: 3, y: 5 };
    g.hardDrop();
    const clear = g.drainEvents().find((e) => e.type === 'clear');
    expect(clear).toMatchObject({ lines: 2, tSpin: 'none' });
  });
});
