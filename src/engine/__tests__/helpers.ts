import { createBoard } from '../board';
import type { Board, PieceType } from '../types';

/**
 * Builds a 22x10 board whose BOTTOM rows match the given strings ('X' = filled, '.' = empty).
 * The last string is the bottom row.
 */
export function boardFrom(rows: string[], fill: PieceType = 'Z'): Board {
  const board = createBoard();
  const offset = board.length - rows.length;
  rows.forEach((r, i) => {
    [...r].forEach((ch, x) => {
      board[offset + i][x] = ch === '.' ? null : fill;
    });
  });
  return board;
}
