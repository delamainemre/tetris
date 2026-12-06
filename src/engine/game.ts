import {
  clearRows,
  collides,
  createBoard,
  dropY,
  findFullRows,
  isBlocked,
  mergePiece,
  pieceCollides,
} from './board';
import {
  ARR_MS,
  COLS,
  DAS_MS,
  HIDDEN_ROWS,
  LINE_CLEAR_DELAY_MS,
  LOCK_DELAY_MS,
  MAX_LEVEL,
  MAX_LOCK_RESETS,
  NEXT_COUNT,
  SOFT_DROP_FACTOR,
  gravityIntervalMs,
  levelForScore,
  lockDelayMs,
} from './constants';
import { getCells, pieceSize } from './pieces';
import { SevenBag, mulberry32 } from './randomizer';
import { HARD_DROP_POINTS, SOFT_DROP_POINTS, evaluateLock } from './scoring';
import { getKicks } from './srs';
import type {
  Action,
  ActivePiece,
  Board,
  GameEvent,
  GameStatus,
  PieceType,
  Rotation,
  TSpin,
} from './types';

export interface GameOptions {
  seed?: number;
  startLevel?: number;
  lockDelay?: number;
  maxLockResets?: number;
  /** pause between a line clear and the next spawn (used for the flash animation) */
  lineClearDelay?: number;
  das?: number;
  arr?: number;
  softDropFactor?: number;
  nextCount?: number;
}

/**
 * Pure game state machine. No DOM / React dependencies.
 * Drive it with `update(dtMs)` and input via `press()` / `release()`; read `drainEvents()` for feedback.
 */
export class Game {
  readonly opts: Required<GameOptions>;

  board!: Board;
  active: ActivePiece | null = null;
  holdPiece: PieceType | null = null;
  canHold = true;
  queue: PieceType[] = [];
  status: GameStatus = 'playing';

  score = 0;
  lines = 0;
  level = 1;
  combo = -1;
  backToBack = false;

  /** rows currently flashing before collapse */
  clearing: { rows: number[]; elapsed: number } | null = null;

  private bag!: SevenBag;
  private events: GameEvent[] = [];

  private gravityAcc = 0;
  private lockTimer = 0;
  private lockResets = 0;
  private lowestY = 0;
  private lastMoveWasRotation = false;
  private lastKickIndex = 0;

  // input state (DAS / ARR / soft drop)
  private heldLeft = false;
  private heldRight = false;
  private dasDir: -1 | 0 | 1 = 0;
  private dasTimer = 0;
  private arrTimer = 0;
  softDropping = false;

  constructor(options: GameOptions = {}) {
    this.opts = {
      seed: options.seed ?? Math.floor(Math.random() * 2 ** 31),
      startLevel: options.startLevel ?? 1,
      lockDelay: options.lockDelay ?? LOCK_DELAY_MS,
      maxLockResets: options.maxLockResets ?? MAX_LOCK_RESETS,
      lineClearDelay: options.lineClearDelay ?? LINE_CLEAR_DELAY_MS,
      das: options.das ?? DAS_MS,
      arr: options.arr ?? ARR_MS,
      softDropFactor: options.softDropFactor ?? SOFT_DROP_FACTOR,
      nextCount: options.nextCount ?? NEXT_COUNT,
    };
    this.reset();
  }

  reset(seed = this.opts.seed): void {
    this.board = createBoard();
    this.bag = new SevenBag(mulberry32(seed));
    this.queue = [];
    this.fillQueue();
    this.holdPiece = null;
    this.canHold = true;
    this.status = 'playing';
    this.score = 0;
    this.lines = 0;
    this.level = this.opts.startLevel;
    this.combo = -1;
    this.backToBack = false;
    this.clearing = null;
    this.events = [];
    this.heldLeft = this.heldRight = this.softDropping = false;
    this.dasDir = 0;
    this.spawn(this.takeNext());
  }

  // ───────────────────────── public queries ─────────────────────────

  get ghostY(): number | null {
    return this.active ? dropY(this.board, this.active) : null;
  }

  /** 0..1 progress of the lock-delay timer (for visual feedback) */
  get lockProgress(): number {
    if (!this.active || !this.isGrounded()) return 0;
    return Math.min(1, this.lockTimer / this.lockDelay);
  }

  /** lock delay for the current level (shrinks as the level rises) */
  get lockDelay(): number {
    return lockDelayMs(this.level, this.opts.lockDelay);
  }

  get gravityInterval(): number {
    return gravityIntervalMs(this.level);
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ───────────────────────── input ─────────────────────────

  press(action: Action): void {
    if (this.status !== 'playing') return;
    switch (action) {
      case 'left':
        this.heldLeft = true;
        this.startDas(-1);
        break;
      case 'right':
        this.heldRight = true;
        this.startDas(1);
        break;
      case 'softDrop':
        this.softDropping = true;
        this.gravityAcc = Math.max(this.gravityAcc, this.softDropInterval());
        break;
      case 'hardDrop':
        this.hardDrop();
        break;
      case 'rotateCW':
        this.rotate(1);
        break;
      case 'rotateCCW':
        this.rotate(-1);
        break;
      case 'rotate180':
        this.rotate(2);
        break;
      case 'hold':
        this.hold();
        break;
    }
  }

  release(action: Action): void {
    switch (action) {
      case 'left':
        this.heldLeft = false;
        if (this.dasDir === -1) this.heldRight ? this.startDas(1, false) : (this.dasDir = 0);
        break;
      case 'right':
        this.heldRight = false;
        if (this.dasDir === 1) this.heldLeft ? this.startDas(-1, false) : (this.dasDir = 0);
        break;
      case 'softDrop':
        this.softDropping = false;
        break;
    }
  }

  releaseAll(): void {
    this.heldLeft = this.heldRight = this.softDropping = false;
    this.dasDir = 0;
  }

  togglePause(): void {
    if (this.status === 'over') return;
    this.status = this.status === 'paused' ? 'playing' : 'paused';
    this.releaseAll();
    this.events.push({ type: 'pause', paused: this.status === 'paused' });
  }

  // ───────────────────────── main loop ─────────────────────────

  update(dt: number): void {
    if (this.status !== 'playing') return;

    if (this.clearing) {
      this.clearing.elapsed += dt;
      if (this.clearing.elapsed >= this.opts.lineClearDelay) this.finishClear();
      return;
    }
    if (!this.active) return;

    this.updateAutoShift(dt);
    if (!this.active) return;

    if (this.isGrounded()) {
      this.gravityAcc = 0;
      this.lockTimer += dt;
      if (this.lockTimer >= this.lockDelay || this.lockResets >= this.opts.maxLockResets) {
        this.lock();
      }
      return;
    }

    this.gravityAcc += dt;
    const interval = this.softDropping ? this.softDropInterval() : this.gravityInterval;
    while (this.gravityAcc >= interval) {
      this.gravityAcc -= interval;
      if (!this.stepDown(this.softDropping)) {
        this.gravityAcc = 0;
        break;
      }
    }
  }

  // ───────────────────────── piece operations ─────────────────────────

  /** Attempts to move the active piece. Returns true on success. */
  tryMove(dx: number, dy: number): boolean {
    const p = this.active;
    if (!p || pieceCollides(this.board, p, dx, dy)) return false;
    const wasGrounded = this.isGrounded();
    p.x += dx;
    p.y += dy;
    this.lastMoveWasRotation = false;
    if (dy > 0) this.onDescend();
    if (dx !== 0) {
      this.onManipulated(wasGrounded);
      this.events.push({ type: 'move' });
    }
    return true;
  }

  /** dir: 1 = CW, -1 = CCW, 2 = 180. Returns true if rotation (possibly kicked) succeeded. */
  rotate(dir: 1 | -1 | 2): boolean {
    const p = this.active;
    if (!p || this.status !== 'playing' || p.type === 'O') return false;
    const from = p.rotation;
    const to = (((from + dir) % 4) + 4) % 4 as Rotation;
    const kicks = getKicks(p.type, from, to);
    const wasGrounded = this.isGrounded();
    for (let i = 0; i < kicks.length; i++) {
      const [kx, ky] = kicks[i];
      if (!collides(this.board, p.type, to, p.x + kx, p.y + ky)) {
        p.x += kx;
        p.y += ky;
        p.rotation = to;
        this.lastMoveWasRotation = true;
        this.lastKickIndex = i;
        if (p.y > this.lowestY) this.onDescend();
        this.onManipulated(wasGrounded);
        this.events.push({ type: 'rotate', kicked: i > 0 });
        return true;
      }
    }
    return false;
  }

  hardDrop(): void {
    const p = this.active;
    if (!p || this.status !== 'playing') return;
    const target = dropY(this.board, p);
    const distance = target - p.y;
    if (distance > 0) {
      p.y = target;
      this.lastMoveWasRotation = false;
    }
    this.score += distance * HARD_DROP_POINTS;
    this.updateLevel();
    this.events.push({ type: 'hardDrop', distance });
    this.lock();
  }

  hold(): void {
    if (!this.active || !this.canHold || this.status !== 'playing') return;
    const current = this.active.type;
    const next = this.holdPiece ?? this.takeNext();
    this.holdPiece = current;
    this.canHold = false;
    this.events.push({ type: 'hold' });
    this.spawn(next);
  }

  isGrounded(): boolean {
    return !!this.active && pieceCollides(this.board, this.active, 0, 1);
  }

  // ───────────────────────── internals ─────────────────────────

  private softDropInterval(): number {
    return Math.min(this.gravityInterval / this.opts.softDropFactor, 50);
  }

  private startDas(dir: -1 | 1, moveNow = true): void {
    this.dasDir = dir;
    this.dasTimer = 0;
    this.arrTimer = 0;
    if (moveNow) this.tryMove(dir, 0);
  }

  private updateAutoShift(dt: number): void {
    if (this.dasDir === 0) return;
    const { das, arr } = this.opts;
    const before = this.dasTimer;
    this.dasTimer += dt;
    if (this.dasTimer < das) return;
    if (arr <= 0) {
      while (this.tryMove(this.dasDir, 0));
      return;
    }
    if (before < das) {
      this.tryMove(this.dasDir, 0);
      this.arrTimer = this.dasTimer - das;
    } else {
      this.arrTimer += dt;
    }
    while (this.arrTimer >= arr) {
      this.arrTimer -= arr;
      if (!this.tryMove(this.dasDir, 0)) {
        this.arrTimer = 0;
        break;
      }
    }
  }

  private stepDown(soft: boolean): boolean {
    if (!this.tryMove(0, 1)) return false;
    if (soft) {
      this.score += SOFT_DROP_POINTS;
      this.updateLevel();
    }
    return true;
  }

  private onDescend(): void {
    const p = this.active!;
    this.lockTimer = 0;
    if (p.y > this.lowestY) {
      this.lowestY = p.y;
      this.lockResets = 0; // new lowest row → fresh set of resets (guideline)
    }
  }

  /** Called after a successful shift/rotation: resets lock delay (limited). */
  private onManipulated(wasGrounded: boolean): void {
    if (!(wasGrounded || this.isGrounded())) return;
    if (this.lockResets < this.opts.maxLockResets) {
      this.lockResets++;
      this.lockTimer = 0;
    }
  }

  private fillQueue(): void {
    while (this.queue.length < Math.max(this.opts.nextCount, 7)) this.queue.push(this.bag.next());
  }

  private takeNext(): PieceType {
    const t = this.queue.shift()!;
    this.fillQueue();
    return t;
  }

  private spawn(type: PieceType): void {
    const size = pieceSize(type);
    const cells = getCells(type, 0);
    const top = Math.min(...cells.map(([, y]) => y));
    const piece: ActivePiece = {
      type,
      rotation: 0,
      x: Math.floor((COLS - size) / 2),
      // top filled row lands on the last buffer row, so the piece peeks into the field
      y: HIDDEN_ROWS - 1 - top,
    };
    if (pieceCollides(this.board, piece)) piece.y -= 1;
    this.active = piece;
    this.gravityAcc = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.lowestY = piece.y;
    this.lastMoveWasRotation = false;
    this.lastKickIndex = 0;

    if (pieceCollides(this.board, piece)) {
      // block out
      this.gameOver();
      return;
    }
    // Guideline: piece immediately drops one row if possible
    if (!pieceCollides(this.board, piece, 0, 1)) {
      piece.y += 1;
      this.lowestY = piece.y;
    }
  }

  private detectTSpin(p: ActivePiece): TSpin {
    if (p.type !== 'T' || !this.lastMoveWasRotation) return 'none';
    // corners of the 3x3 box: TL, TR, BR, BL
    const corners: [number, number][] = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ];
    const filled = corners.map(([cx, cy]) => isBlocked(this.board, p.x + cx, p.y + cy));
    const count = filled.filter(Boolean).length;
    if (count < 3) return 'none';
    const front = filled[p.rotation] && filled[(p.rotation + 1) % 4];
    if (front || this.lastKickIndex === 4) return 'full';
    return 'mini';
  }

  private lock(): void {
    const p = this.active;
    if (!p) return;
    const tSpin = this.detectTSpin(p);
    mergePiece(this.board, p);
    this.active = null;
    this.canHold = true;
    this.events.push({ type: 'lock' });

    const rows = findFullRows(this.board);

    // top out: any block still above the visible field after this lock's line clears ends the game
    // (each cleared row below a cell pulls it down one row)
    const overflows = getCells(p.type, p.rotation).some(([, cy]) => {
      const y = p.y + cy;
      if (y >= HIDDEN_ROWS || rows.includes(y)) return false;
      return y + rows.filter((r) => r > y).length < HIDDEN_ROWS;
    });
    if (overflows) {
      this.gameOver();
      return;
    }

    const result = evaluateLock(rows.length, tSpin, {
      level: this.level,
      combo: this.combo,
      backToBack: this.backToBack,
    });
    this.score += result.points;
    this.updateLevel();
    this.combo = result.combo;
    this.backToBack = result.backToBack;

    if (rows.length > 0 || tSpin !== 'none') {
      this.events.push({
        type: 'clear',
        lines: rows.length,
        rows,
        tSpin,
        backToBack: result.b2bBonus,
        combo: result.combo,
        points: result.points,
      });
    }

    if (rows.length > 0) {
      this.lines += rows.length;
      if (this.opts.lineClearDelay > 0) {
        this.clearing = { rows, elapsed: 0 };
        return;
      }
      clearRows(this.board, rows);
    }
    this.spawn(this.takeNext());
  }

  private finishClear(): void {
    if (!this.clearing) return;
    clearRows(this.board, this.clearing.rows);
    this.clearing = null;
    this.spawn(this.takeNext());
  }

  /** Level follows the score (thresholds in `scoreForLevel`) and never goes down. */
  private updateLevel(): void {
    const newLevel = Math.min(MAX_LEVEL, Math.max(this.opts.startLevel, levelForScore(this.score)));
    if (newLevel > this.level) {
      this.level = newLevel;
      this.events.push({ type: 'levelUp', level: newLevel });
    }
  }

  private gameOver(): void {
    this.status = 'over';
    this.releaseAll();
    this.events.push({ type: 'gameOver' });
  }
}
