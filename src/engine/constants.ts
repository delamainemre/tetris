export const COLS = 10;
export const VISIBLE_ROWS = 20;
/** buffer rows above the visible field where pieces spawn */
export const HIDDEN_ROWS = 2;
export const ROWS = VISIBLE_ROWS + HIDDEN_ROWS;

export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;
export const LINE_CLEAR_DELAY_MS = 280;
export const DAS_MS = 160;
export const ARR_MS = 35;
export const SOFT_DROP_FACTOR = 20;
export const LINES_PER_LEVEL = 10;
/** points needed to go from level 1 to level 2; each following level needs this much more than the last */
export const LEVEL_SCORE_STEP = 500;
export const MAX_LEVEL = 20;
export const NEXT_COUNT = 5;

/** Tetris Guideline gravity: seconds per row = (0.8 - (level - 1) * 0.007)^(level - 1) */
export function gravityIntervalMs(level: number): number {
  const l = Math.min(Math.max(level, 1), MAX_LEVEL);
  return Math.pow(0.8 - (l - 1) * 0.007, l - 1) * 1000;
}

/**
 * Total score needed to reach `level`. Thresholds grow each level:
 * L2 = 500, L3 = 1500, L4 = 3000, L5 = 5000, ...
 */
export function scoreForLevel(level: number): number {
  const l = Math.max(level, 1);
  return (LEVEL_SCORE_STEP * l * (l - 1)) / 2;
}

/** Highest level reached with the given score. */
export function levelForScore(score: number): number {
  let level = 1;
  while (level < MAX_LEVEL && score >= scoreForLevel(level + 1)) level++;
  return level;
}

/** Lock delay shrinks as levels go up (500ms → 250ms), so pieces settle faster. */
export function lockDelayMs(level: number, base = LOCK_DELAY_MS): number {
  const l = Math.min(Math.max(level, 1), MAX_LEVEL);
  return Math.max(base * 0.5, base - (l - 1) * 15);
}
