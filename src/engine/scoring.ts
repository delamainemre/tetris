import type { TSpin } from './types';

export const LINE_POINTS = [0, 100, 300, 500, 800] as const;
export const TSPIN_POINTS = [400, 800, 1200, 1600] as const;
export const TSPIN_MINI_POINTS = [100, 200, 400] as const;
export const COMBO_POINTS = 50;
export const SOFT_DROP_POINTS = 1;
export const HARD_DROP_POINTS = 2;
export const B2B_MULTIPLIER = 1.5;

/** Base points (before level multiplier) for a lock that cleared `lines` lines. */
export function basePoints(lines: number, tSpin: TSpin): number {
  if (tSpin === 'full') return TSPIN_POINTS[Math.min(lines, 3)];
  if (tSpin === 'mini') return TSPIN_MINI_POINTS[Math.min(lines, 2)];
  return LINE_POINTS[Math.min(lines, 4)];
}

/** "Difficult" clears keep/extend a Back-to-Back chain: Tetris or any T-Spin that clears lines. */
export function isDifficult(lines: number, tSpin: TSpin): boolean {
  return lines > 0 && (lines === 4 || tSpin !== 'none');
}

export interface ScoreState {
  level: number;
  /** -1 = no active combo; 0 = first clear; n = n-th consecutive clear after the first */
  combo: number;
  /** true when the previous line clear was difficult */
  backToBack: boolean;
}

export interface ScoreResult {
  points: number;
  combo: number;
  backToBack: boolean;
  /** true when the B2B bonus was applied to this clear */
  b2bBonus: boolean;
  comboPoints: number;
}

export function evaluateLock(lines: number, tSpin: TSpin, s: ScoreState): ScoreResult {
  let points = basePoints(lines, tSpin) * s.level;

  if (lines === 0) {
    // T-spin with no lines still scores, but resets combo and does not break B2B.
    return { points, combo: -1, backToBack: s.backToBack, b2bBonus: false, comboPoints: 0 };
  }

  const difficult = isDifficult(lines, tSpin);
  const b2bBonus = difficult && s.backToBack;
  if (b2bBonus) points = Math.floor(points * B2B_MULTIPLIER);

  const combo = s.combo + 1;
  const comboPoints = combo > 0 ? COMBO_POINTS * combo * s.level : 0;

  return {
    points: points + comboPoints,
    combo,
    backToBack: difficult,
    b2bBonus,
    comboPoints,
  };
}
