import { describe, expect, it } from 'vitest';
import { basePoints, evaluateLock, isDifficult } from '../scoring';

const fresh = { level: 1, combo: -1, backToBack: false };

describe('base line clear points', () => {
  it('single / double / triple / tetris', () => {
    expect(basePoints(1, 'none')).toBe(100);
    expect(basePoints(2, 'none')).toBe(300);
    expect(basePoints(3, 'none')).toBe(500);
    expect(basePoints(4, 'none')).toBe(800);
  });

  it('t-spins', () => {
    expect(basePoints(0, 'full')).toBe(400);
    expect(basePoints(1, 'full')).toBe(800);
    expect(basePoints(2, 'full')).toBe(1200);
    expect(basePoints(3, 'full')).toBe(1600);
    expect(basePoints(0, 'mini')).toBe(100);
    expect(basePoints(1, 'mini')).toBe(200);
  });

  it('multiplies by level', () => {
    expect(evaluateLock(4, 'none', { ...fresh, level: 3 }).points).toBe(2400);
  });
});

describe('combo', () => {
  it('first clear has no combo bonus, then 50 × combo × level', () => {
    const a = evaluateLock(1, 'none', fresh);
    expect(a.combo).toBe(0);
    expect(a.points).toBe(100);

    const b = evaluateLock(1, 'none', { ...fresh, combo: a.combo });
    expect(b.combo).toBe(1);
    expect(b.points).toBe(100 + 50);

    const c = evaluateLock(2, 'none', { level: 2, combo: b.combo, backToBack: false });
    expect(c.combo).toBe(2);
    expect(c.points).toBe(300 * 2 + 50 * 2 * 2);
  });

  it('a lock without lines resets combo', () => {
    expect(evaluateLock(0, 'none', { ...fresh, combo: 4 }).combo).toBe(-1);
  });
});

describe('back-to-back', () => {
  it('tetris and t-spin clears are difficult; regular clears are not', () => {
    expect(isDifficult(4, 'none')).toBe(true);
    expect(isDifficult(1, 'full')).toBe(true);
    expect(isDifficult(1, 'mini')).toBe(true);
    expect(isDifficult(3, 'none')).toBe(false);
    expect(isDifficult(0, 'full')).toBe(false);
  });

  it('second consecutive tetris gets 1.5×', () => {
    const first = evaluateLock(4, 'none', fresh);
    expect(first.b2bBonus).toBe(false);
    expect(first.backToBack).toBe(true);
    const second = evaluateLock(4, 'none', { level: 1, combo: -1, backToBack: first.backToBack });
    expect(second.b2bBonus).toBe(true);
    expect(second.points).toBe(1200);
  });

  it('t-spin double after tetris gets B2B', () => {
    const r = evaluateLock(2, 'full', { level: 1, combo: -1, backToBack: true });
    expect(r.points).toBe(1800);
  });

  it('a non-difficult clear breaks the chain, a no-line lock keeps it', () => {
    expect(evaluateLock(1, 'none', { ...fresh, backToBack: true }).backToBack).toBe(false);
    expect(evaluateLock(0, 'none', { ...fresh, backToBack: true }).backToBack).toBe(true);
  });
});
