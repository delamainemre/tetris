export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type Rotation = 0 | 1 | 2 | 3; // 0 = spawn, 1 = R (CW), 2 = 180, 3 = L (CCW)
export type Cell = PieceType | null;
/** board[y][x], y = 0 is the top of the (hidden) buffer */
export type Board = Cell[][];

export interface ActivePiece {
  type: PieceType;
  rotation: Rotation;
  /** top-left of the piece's bounding box on the board */
  x: number;
  y: number;
}

export type TSpin = 'none' | 'mini' | 'full';

export type GameStatus = 'playing' | 'paused' | 'over';

export type Action =
  | 'left'
  | 'right'
  | 'softDrop'
  | 'hardDrop'
  | 'rotateCW'
  | 'rotateCCW'
  | 'rotate180'
  | 'hold';

export type GameEvent =
  | { type: 'move' }
  | { type: 'rotate'; kicked: boolean }
  | { type: 'hold' }
  | { type: 'hardDrop'; distance: number }
  | { type: 'lock' }
  | {
      type: 'clear';
      lines: number;
      rows: number[];
      tSpin: TSpin;
      backToBack: boolean;
      combo: number;
      points: number;
    }
  | { type: 'levelUp'; level: number }
  | { type: 'pause'; paused: boolean }
  | { type: 'gameOver' };
