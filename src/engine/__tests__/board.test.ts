import { describe, expect, it } from 'vitest';
import { clearRows, collides, createBoard, dropY, findFullRows, mergePiece } from '../board';
import { COLS, ROWS } from '../constants';
import { boardFrom } from './helpers';

describe('collision', () => {
  const board = createBoard();

  it('board has 22 logical rows and 10 columns', () => {
    expect(board.length).toBe(ROWS);
    expect(ROWS).toBeGreaterThanOrEqual(22);
    expect(board[0].length).toBe(COLS);
  });

  it('detects left and right walls', () => {
    // T spawn occupies box columns 0..2
    expect(collides(board, 'T', 0, 0, 5)).toBe(false);
    expect(collides(board, 'T', 0, -1, 5)).toBe(true);
    expect(collides(board, 'T', 0, 7, 5)).toBe(false);
    expect(collides(board, 'T', 0, 8, 5)).toBe(true);
  });

  it('detects the floor', () => {
    // T spawn occupies box rows 0..1
    expect(collides(board, 'T', 0, 3, ROWS - 2)).toBe(false);
    expect(collides(board, 'T', 0, 3, ROWS - 1)).toBe(true);
  });

  it('detects existing blocks', () => {
    const b = boardFrom(['....X.....']);
    // T flat bottom row at y = ROWS-1 would overlap (4, ROWS-1)
    expect(collides(b, 'T', 0, 3, ROWS - 2)).toBe(true);
    expect(collides(b, 'T', 0, 3, ROWS - 3)).toBe(false);
  });

  it('dropY finds the resting row', () => {
    const b = boardFrom(['XXXXXXXXX.']);
    // vertical I (rotation 1, column offset 2) into the well at x = 9
    expect(dropY(b, { type: 'I', rotation: 1, x: 7, y: 0 })).toBe(ROWS - 4);
    expect(dropY(b, { type: 'O', rotation: 0, x: 0, y: 0 })).toBe(ROWS - 3);
  });
});

describe('line clearing', () => {
  it('finds full rows', () => {
    const b = boardFrom(['XXXXXXXXXX', 'XXXX.XXXXX', 'XXXXXXXXXX']);
    expect(findFullRows(b)).toEqual([ROWS - 3, ROWS - 1]);
  });

  it('clears rows and shifts the stack down', () => {
    const b = boardFrom(['X.........', 'XXXXXXXXXX', '.X........', 'XXXXXXXXXX']);
    clearRows(b, findFullRows(b));
    expect(b.length).toBe(ROWS);
    expect(b[ROWS - 1].map((c) => (c ? 'X' : '.')).join('')).toBe('.X........');
    expect(b[ROWS - 2].map((c) => (c ? 'X' : '.')).join('')).toBe('X.........');
    expect(b[0].every((c) => c === null)).toBe(true);
    expect(findFullRows(b)).toEqual([]);
  });

  it('merging an I into a well completes a Tetris', () => {
    const b = boardFrom(['XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.']);
    const piece = { type: 'I' as const, rotation: 1 as const, x: 7, y: 0 };
    piece.y = dropY(b, piece);
    mergePiece(b, piece);
    expect(findFullRows(b)).toHaveLength(4);
  });
});
