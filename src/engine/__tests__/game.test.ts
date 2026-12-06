import { describe, expect, it } from 'vitest';
import { gravityIntervalMs, levelForScore, lockDelayMs, scoreForLevel } from '../constants';
import { Game } from '../game';
import { PIECE_TYPES } from '../pieces';
import { SevenBag, mulberry32 } from '../randomizer';
import { boardFrom } from './helpers';

const occupied = (g: Game) => g.board.flat().filter(Boolean).length;

function landed(seed = 7) {
  const g = new Game({ seed, lineClearDelay: 0 });
  while (g.tryMove(0, 1));
  return g;
}

describe('7-bag randomizer', () => {
  it('every bag of 7 contains each piece exactly once', () => {
    const bag = new SevenBag(mulberry32(42));
    for (let n = 0; n < 50; n++) {
      const set = Array.from({ length: 7 }, () => bag.next()).sort();
      expect(set).toEqual([...PIECE_TYPES].sort());
    }
  });

  it('is deterministic for a seed', () => {
    const a = new SevenBag(mulberry32(3));
    const b = new SevenBag(mulberry32(3));
    for (let i = 0; i < 21; i++) expect(a.next()).toBe(b.next());
  });

  it('game keeps at least 5 pieces in the next queue', () => {
    const g = new Game({ seed: 1 });
    expect(g.queue.length).toBeGreaterThanOrEqual(5);
  });
});

describe('spawning', () => {
  it('spawns centered at the top', () => {
    const g = new Game({ seed: 1 });
    expect(g.active).not.toBeNull();
    expect(g.active!.x).toBe(g.active!.type === 'O' ? 4 : 3);
    expect(g.active!.rotation).toBe(0);
  });
});

describe('lock delay', () => {
  it('a grounded piece does not lock before the delay', () => {
    const g = landed();
    g.update(499);
    expect(occupied(g)).toBe(0);
    g.update(2);
    expect(occupied(g)).toBe(4);
  });

  it('moving resets the delay, but only up to 15 times', () => {
    const g = landed();
    const first = g.active;
    for (let i = 0; i < 14; i++) {
      g.update(400);
      expect(g.tryMove(i % 2 ? 1 : -1, 0)).toBe(true);
    }
    g.update(400);
    expect(g.active).toBe(first); // still alive after 14 resets
    expect(occupied(g)).toBe(0);
    g.tryMove(1, 0); // 15th reset
    g.update(16); // reset budget exhausted → locks immediately
    expect(occupied(g)).toBe(4);
  });
});

describe('drops', () => {
  it('hard drop locks instantly and scores 2 per cell', () => {
    const g = new Game({ seed: 3, lineClearDelay: 0 });
    const distance = g.ghostY! - g.active!.y;
    g.hardDrop();
    expect(distance).toBeGreaterThan(10);
    expect(g.score).toBe(distance * 2);
    expect(occupied(g)).toBe(4);
  });

  it('soft drop scores 1 per cell', () => {
    const g = new Game({ seed: 3, lineClearDelay: 0 });
    g.press('softDrop');
    g.update(50 * 5 + 1);
    expect(g.score).toBeGreaterThanOrEqual(5);
    expect(g.score).toBeLessThanOrEqual(6);
  });

  it('gravity moves the piece one row per interval at level 1', () => {
    const g = new Game({ seed: 3 });
    const y = g.active!.y;
    g.update(gravityIntervalMs(1) - 1);
    expect(g.active!.y).toBe(y);
    g.update(2);
    expect(g.active!.y).toBe(y + 1);
  });
});

describe('hold', () => {
  it('can hold only once per piece', () => {
    const g = new Game({ seed: 5, lineClearDelay: 0 });
    const first = g.active!.type;
    const second = g.queue[0];
    g.hold();
    expect(g.holdPiece).toBe(first);
    expect(g.active!.type).toBe(second);
    g.hold();
    expect(g.active!.type).toBe(second); // ignored
    g.hardDrop();
    expect(g.canHold).toBe(true);
    const current = g.active!.type;
    g.hold();
    expect(g.active!.type).toBe(first);
    expect(g.holdPiece).toBe(current);
  });
});

describe('line clears, levels and game over', () => {
  it('clears lines through the game and updates score/lines', () => {
    const g = new Game({ seed: 1, lineClearDelay: 0 });
    g.board = boardFrom(['XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.']);
    g.active = { type: 'I', rotation: 1, x: 7, y: 2 };
    g.hardDrop();
    expect(g.lines).toBe(4);
    expect(occupied(g)).toBe(0);
    expect(g.backToBack).toBe(true);
  });

  it('line clear delay keeps rows until the animation ends', () => {
    const g = new Game({ seed: 1, lineClearDelay: 200 });
    g.board = boardFrom(['XXXXXXXXX.']);
    g.active = { type: 'I', rotation: 1, x: 7, y: 2 };
    g.hardDrop();
    expect(g.clearing?.rows).toHaveLength(1);
    expect(g.active).toBeNull();
    g.update(200);
    expect(g.clearing).toBeNull();
    expect(g.active).not.toBeNull();
  });

  it('level thresholds grow: 500, 1500, 3000, 5000', () => {
    expect([2, 3, 4, 5].map(scoreForLevel)).toEqual([500, 1500, 3000, 5000]);
    expect(levelForScore(499)).toBe(1);
    expect(levelForScore(500)).toBe(2);
    expect(levelForScore(1499)).toBe(2);
    expect(levelForScore(1500)).toBe(3);
  });

  it('levels up when the score passes 500, and the game gets harder', () => {
    const g = new Game({ seed: 1, lineClearDelay: 0 });
    g.score = 450;
    g.board = boardFrom(['XXXXXXXXX.']);
    g.active = { type: 'I', rotation: 1, x: 7, y: 2 };
    g.hardDrop(); // single (+100) pushes the score past 500
    expect(g.score).toBeGreaterThanOrEqual(500);
    expect(g.level).toBe(2);
    expect(g.drainEvents()).toContainEqual({ type: 'levelUp', level: 2 });
    expect(gravityIntervalMs(2)).toBeLessThan(gravityIntervalMs(1));
    expect(lockDelayMs(10)).toBeLessThan(lockDelayMs(1));
  });

  it('top out: a lock leaving blocks above the field ends the game', () => {
    const g = new Game({ seed: 1, lineClearDelay: 0 });
    g.board = boardFrom(Array.from({ length: 18 }, () => 'XXXXXXXX..'));
    // vertical I on the left column stack: its top two cells end up above the field
    g.active = { type: 'I', rotation: 1, x: -2, y: 0 };
    g.hardDrop();
    expect(g.status).toBe('over');
  });

  it('lock out: a piece locking entirely above the field ends the game', () => {
    const g = new Game({ seed: 1, lineClearDelay: 0 });
    g.board = boardFrom(Array.from({ length: 20 }, () => '.XXXXXXXX.'));
    g.active = { type: 'O', rotation: 0, x: 4, y: 0 };
    g.hardDrop();
    expect(g.status).toBe('over');
    expect(g.drainEvents()).toContainEqual({ type: 'gameOver' });
  });

  it('block out: game over when a new piece cannot spawn', () => {
    const g = new Game({ seed: 1, lineClearDelay: 0 });
    g.board = boardFrom(Array.from({ length: 22 }, () => 'XXXXXXX...'));
    g.active = { type: 'O', rotation: 0, x: 8, y: 0 };
    g.hardDrop(); // no line clear, the next spawn overlaps the stack
    expect(g.status).toBe('over');
  });

  it('pause stops the clock', () => {
    const g = new Game({ seed: 3 });
    const y = g.active!.y;
    g.togglePause();
    g.update(5000);
    expect(g.active!.y).toBe(y);
    g.togglePause();
    expect(g.status).toBe('playing');
  });
});
