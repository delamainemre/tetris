import type { PieceType, Rotation } from './types';

export const PIECE_TYPES: readonly PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

/** Spawn-orientation matrices following SRS (3x3 for JLSTZ, 4x4 for I, 2x2 for O). */
const SPAWN_SHAPES: Record<PieceType, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

export const PIECE_COLORS: Record<PieceType, string> = {
  I: '#22d3ee',
  O: '#facc15',
  T: '#c084fc',
  S: '#4ade80',
  Z: '#f87171',
  J: '#60a5fa',
  L: '#fb923c',
};

function rotateMatrixCW(m: number[][]): number[][] {
  const n = m.length;
  return m.map((_, y) => m.map((__, x) => m[n - 1 - x][y]));
}

export type Offset = readonly [x: number, y: number];

function cellsOf(m: number[][]): Offset[] {
  const out: Offset[] = [];
  m.forEach((row, y) => row.forEach((v, x) => v && out.push([x, y])));
  return out;
}

/** PIECE_CELLS[type][rotation] -> list of [x, y] offsets inside the bounding box. */
export const PIECE_CELLS: Record<PieceType, Offset[][]> = Object.fromEntries(
  PIECE_TYPES.map((t) => {
    const states: Offset[][] = [];
    let m = SPAWN_SHAPES[t];
    for (let r = 0; r < 4; r++) {
      states.push(cellsOf(m));
      m = rotateMatrixCW(m);
    }
    return [t, states];
  }),
) as Record<PieceType, Offset[][]>;

export function pieceSize(type: PieceType): number {
  return SPAWN_SHAPES[type].length;
}

export function getCells(type: PieceType, rotation: Rotation): Offset[] {
  return PIECE_CELLS[type][rotation];
}
