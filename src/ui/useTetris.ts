import { useCallback, useEffect, useRef, useState } from 'react';
import { SoundFx } from '../audio/sound';
import { COLS, Game, VISIBLE_ROWS, type Action, type GameEvent, type GameStatus } from '../engine';
import { BUFFER_DRAWN, drawBoard, drawPreview, setupCanvas } from './render';

export interface Hud {
  score: number;
  level: number;
  lines: number;
  combo: number;
  b2b: boolean;
  status: GameStatus;
  best: number;
  muted: boolean;
}

export interface Popup {
  id: number;
  title: string;
  sub: string[];
  kind: 'normal' | 'big' | 'level';
}

const KEYMAP: Record<string, Action> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowDown: 'softDrop',
  Space: 'hardDrop',
  ArrowUp: 'rotateCW',
  KeyX: 'rotateCW',
  KeyZ: 'rotateCCW',
  ControlLeft: 'rotateCCW',
  ControlRight: 'rotateCCW',
  KeyA: 'rotate180',
  KeyC: 'hold',
  ShiftLeft: 'hold',
  ShiftRight: 'hold',
};

const BEST_KEY = 'tetris.best';
const LINE_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'];

function computeCell(): number {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const md = w >= 768;
  const byH = Math.floor((h - (touch || !md ? 200 : 56)) / (VISIBLE_ROWS + BUFFER_DRAWN));
  // side panel = preview canvas + panel padding/border (stats panel is 176px wide on md+)
  const side = (c: number) => Math.max(md ? 176 : 0, previewCell(c) * 4 + 16 + (md ? 26 : 18));
  const chrome = md ? 2 * 24 + 48 : 2 * 8 + 16;
  let c = Math.min(36, byH);
  while (c > 12 && COLS * c + 2 * side(c) + chrome > w) c--;
  return Math.max(12, c);
}

export function previewCell(cell: number): number {
  return Math.max(9, Math.round(cell * 0.62));
}

export function useTetris() {
  const gameRef = useRef<Game | null>(null);
  if (!gameRef.current) gameRef.current = new Game();
  const soundRef = useRef<SoundFx | null>(null);
  if (!soundRef.current) soundRef.current = new SoundFx();

  const boardCanvas = useRef<HTMLCanvasElement>(null);
  const holdCanvas = useRef<HTMLCanvasElement>(null);
  const nextCanvas = useRef<HTMLCanvasElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);

  const [started, setStarted] = useState(false);
  const startedRef = useRef(false);
  const [cell, setCell] = useState(computeCell);
  const [popups, setPopups] = useState<Popup[]>([]);
  const popupId = useRef(0);

  const readBest = () => Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
  const [hud, setHud] = useState<Hud>(() => ({
    score: 0,
    level: 1,
    lines: 0,
    combo: -1,
    b2b: false,
    status: 'playing',
    best: readBest(),
    muted: soundRef.current!.muted,
  }));
  const hudRef = useRef(hud);

  const pushPopup = useCallback((p: Omit<Popup, 'id'>) => {
    const id = ++popupId.current;
    setPopups((list) => [...list.slice(-2), { ...p, id }]);
    window.setTimeout(() => setPopups((list) => list.filter((x) => x.id !== id)), 1400);
  }, []);

  // ───────── responsive sizing ─────────
  useEffect(() => {
    const onResize = () => setCell(computeCell());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // ───────── event handling (sound + feedback) ─────────
  const handleEvents = useCallback(
    (events: GameEvent[]) => {
      const sfx = soundRef.current!;
      const hardDropped = events.some((e) => e.type === 'hardDrop');
      for (const e of events) {
        switch (e.type) {
          case 'move':
            sfx.play('move');
            break;
          case 'rotate':
            sfx.play('rotate');
            break;
          case 'hold':
            sfx.play('hold');
            break;
          case 'hardDrop':
            sfx.play('hardDrop');
            shakeRef.current?.animate(
              [
                { transform: 'translateY(0)' },
                { transform: `translateY(${Math.min(6, 2 + e.distance / 4)}px)` },
                { transform: 'translateY(0)' },
              ],
              { duration: 140, easing: 'ease-out' },
            );
            break;
          case 'lock':
            if (!hardDropped) sfx.play('softLock');
            break;
          case 'clear': {
            if (e.tSpin !== 'none') sfx.play('tspin');
            else if (e.lines === 4) sfx.play('tetris');
            else if (e.lines > 0) sfx.play(`clear${e.lines as 1 | 2 | 3}`);
            const title = [
              e.tSpin === 'full' ? 'T-SPIN' : e.tSpin === 'mini' ? 'T-SPIN MINI' : '',
              LINE_NAMES[e.lines],
            ]
              .filter(Boolean)
              .join(' ');
            const sub: string[] = [];
            if (e.backToBack) sub.push('BACK-TO-BACK');
            if (e.combo > 0) sub.push(`${e.combo} COMBO`);
            sub.push(`+${e.points.toLocaleString()}`);
            pushPopup({ title, sub, kind: e.lines === 4 || e.tSpin !== 'none' ? 'big' : 'normal' });
            break;
          }
          case 'levelUp':
            sfx.play('levelUp');
            pushPopup({ title: `LEVEL ${e.level}`, sub: ['Hız arttı!'], kind: 'level' });
            break;
          case 'pause':
            sfx.play('pause');
            break;
          case 'gameOver':
            sfx.play('gameOver');
            break;
        }
      }
    },
    [pushPopup],
  );

  // ───────── rAF loop with delta time ─────────
  useEffect(() => {
    const game = gameRef.current!;
    let raf = 0;
    let last = performance.now();
    const pc = previewCell(cell);

    const frame = (now: number) => {
      const dt = Math.min(now - last, 100); // clamp after tab switches
      last = now;

      if (startedRef.current) {
        game.update(dt);
        const events = game.drainEvents();
        if (events.length) handleEvents(events);
      }

      // board
      const bc = boardCanvas.current;
      if (bc) {
        const ctx = setupCanvas(bc, COLS * cell, (VISIBLE_ROWS + BUFFER_DRAWN) * cell);
        drawBoard(ctx, game, cell, now);
      }
      // hold
      const hc = holdCanvas.current;
      if (hc) {
        const w = pc * 4 + 16;
        const h = pc * 2 + 20;
        const ctx = setupCanvas(hc, w, h);
        ctx.clearRect(0, 0, w, h);
        if (game.holdPiece) drawPreview(ctx, game.holdPiece, w / 2, h / 2, pc, game.canHold ? 1 : 0.3);
      }
      // next queue
      const nc = nextCanvas.current;
      if (nc) {
        const w = pc * 4 + 16;
        const slot = pc * 3;
        const count = game.opts.nextCount;
        const h = slot * count + 8;
        const ctx = setupCanvas(nc, w, h);
        ctx.clearRect(0, 0, w, h);
        game.queue.slice(0, count).forEach((t, i) => {
          const scale = i === 0 ? 1 : 0.85;
          drawPreview(ctx, t, w / 2, 4 + slot * i + slot / 2, pc * scale, i === 0 ? 1 : 0.8);
        });
      }

      // HUD (only re-render React when something changed)
      const prev = hudRef.current;
      if (
        prev.score !== game.score ||
        prev.level !== game.level ||
        prev.lines !== game.lines ||
        prev.combo !== game.combo ||
        prev.b2b !== game.backToBack ||
        prev.status !== game.status
      ) {
        const best = Math.max(prev.best, game.score);
        if (game.status === 'over' && prev.status !== 'over') localStorage.setItem(BEST_KEY, String(best));
        const next: Hud = {
          ...prev,
          score: game.score,
          level: game.level,
          lines: game.lines,
          combo: game.combo,
          b2b: game.backToBack,
          status: game.status,
          best,
        };
        hudRef.current = next;
        setHud(next);
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [cell, handleEvents]);

  // ───────── actions exposed to UI ─────────
  const start = useCallback(() => {
    soundRef.current!.unlock();
    gameRef.current!.reset(Math.floor(Math.random() * 2 ** 31));
    gameRef.current!.drainEvents();
    setPopups([]);
    startedRef.current = true;
    setStarted(true);
  }, []);

  const togglePause = useCallback(() => {
    if (startedRef.current) gameRef.current!.togglePause();
  }, []);

  const toggleMute = useCallback(() => {
    const muted = soundRef.current!.toggleMute();
    hudRef.current = { ...hudRef.current, muted };
    setHud(hudRef.current);
  }, []);

  const press = useCallback((a: Action) => {
    soundRef.current!.unlock();
    if (startedRef.current) gameRef.current!.press(a);
  }, []);
  const release = useCallback((a: Action) => gameRef.current!.release(a), []);

  // ───────── keyboard ─────────
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const action = KEYMAP[e.code];
      if (action || e.code === 'Space') e.preventDefault();
      soundRef.current!.unlock();

      const game = gameRef.current!;
      if (!startedRef.current || game.status === 'over') {
        // Space only starts the very first game, so hard-drop spam can't skip the Game Over screen
        const isStartKey =
          e.code === 'Enter' || e.code === 'KeyR' || (e.code === 'Space' && !startedRef.current);
        if (!e.repeat && isStartKey) start();
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) togglePause();
        return;
      }
      if (e.code === 'KeyM') {
        if (!e.repeat) toggleMute();
        return;
      }
      if (e.code === 'KeyR' && game.status === 'paused') {
        start();
        return;
      }
      if (action && !e.repeat) game.press(action); // DAS/ARR is handled by the engine
    };
    const onUp = (e: KeyboardEvent) => {
      const action = KEYMAP[e.code];
      if (action) gameRef.current!.release(action);
    };
    const onBlur = () => {
      const game = gameRef.current!;
      game.releaseAll();
      if (startedRef.current && game.status === 'playing') game.togglePause();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [start, togglePause, toggleMute]);

  return {
    boardCanvas,
    holdCanvas,
    nextCanvas,
    shakeRef,
    cell,
    hud,
    popups,
    started,
    start,
    togglePause,
    toggleMute,
    press,
    release,
  };
}
