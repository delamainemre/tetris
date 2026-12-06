import { COLS, ROWS } from './constants';
import { getCells } from './pieces';
import type { ActivePiece, Board, PieceType, Rotation } from './types';

export function createBoard(rows = ROWS, cols = COLS): Board {
  return Array.from({ length: rows }, () => Array<PieceType | null>(cols).fill(null));
}

/** True if (x, y) is outside the walls/floor or occupied. Cells above the top are treated as blocked. */
export function isBlocked(board: Board, x: number, y: number): boolean {
  if (x < 0 || x >= board[0].length || y < 0 || y >= board.length) return true;
  return board[y][x] !== null;
}

export function collides(
  board: Board,
  type: PieceType,
  rotation: Rotation,
  x: number,
  y: number,
): boolean {
  for (const [cx, cy] of getCells(type, rotation)) {
    if (isBlocked(board, x + cx, y + cy)) return true;
  }
  return false;
}

export function pieceCollides(board: Board, p: ActivePiece, dx = 0, dy = 0): boolean {
  return collides(board, p.type, p.rotation, p.x + dx, p.y + dy);
}

/** Writes the piece into the board (mutates). */
export function mergePiece(board: Board, p: ActivePiece): void {
  for (const [cx, cy] of getCells(p.type, p.rotation)) {
    const y = p.y + cy;
    const x = p.x + cx;
    if (y >= 0 && y < board.length && x >= 0 && x < board[0].length) board[y][x] = p.type;
  }
}

export function findFullRows(board: Board): number[] {
  const rows: number[] = [];
  board.forEach((row, y) => {
    if (row.every((c) => c !== null)) rows.push(y);
  });
  return rows;
}

/** Removes the given rows and shifts everything above down (mutates and returns the board). */
export function clearRows(board: Board, rows: number[]): Board {
  if (rows.length === 0) return board;
  const remove = new Set(rows);
  const kept = board.filter((_, y) => !remove.has(y));
  const cols = board[0].length;
  const fresh = Array.from({ length: rows.length }, () => Array<PieceType | null>(cols).fill(null));
  const next = [...fresh, ...kept];
  board.length = 0;
  board.push(...next);
  return board;
}

/** Lowest y the piece can fall to from its current position. */
export function dropY(board: Board, p: ActivePiece): number {
  let y = p.y;
  while (!collides(board, p.type, p.rotation, p.x, y + 1)) y++;
  return y;
}
