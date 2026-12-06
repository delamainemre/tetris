import {
  COLS,
  HIDDEN_ROWS,
  PIECE_COLORS,
  ROWS,
  getCells,
  type Game,
  type PieceType,
} from '../engine';

/** Rows of the hidden buffer that are drawn above the field so spawning pieces are visible. */
export const BUFFER_DRAWN = HIDDEN_ROWS;

export function setupCanvas(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amt > 0 ? (255 - c) * amt : c * amt))));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

export function drawBlock(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  size: number,
  color: string,
  alpha = 1,
): void {
  const pad = Math.max(1, size * 0.04);
  const s = size - pad * 2;
  const x = px + pad;
  const y = py + pad;
  const r = Math.max(2, size * 0.14);
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createLinearGradient(x, y, x, y + s);
  grad.addColorStop(0, shade(color, 0.25));
  grad.addColorStop(1, shade(color, -0.25));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, s, s, r);
  ctx.fill();
  // inner highlight
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.roundRect(x + s * 0.12, y + s * 0.1, s * 0.76, s * 0.18, r * 0.6);
  ctx.fill();
  ctx.restore();
}

function drawGhostBlock(ctx: CanvasRenderingContext2D, px: number, py: number, size: number, color: string) {
  const pad = Math.max(1.5, size * 0.08);
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.12;
  ctx.fillRect(px + pad, py + pad, size - pad * 2, size - pad * 2);
  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, size * 0.06);
  ctx.setLineDash([size * 0.18, size * 0.12]);
  ctx.strokeRect(px + pad, py + pad, size - pad * 2, size - pad * 2);
  ctx.restore();
}

export function drawBoard(ctx: CanvasRenderingContext2D, game: Game, cell: number, time: number): void {
  const w = COLS * cell;
  const top = BUFFER_DRAWN * cell; // y of the visible field
  const h = (ROWS - HIDDEN_ROWS) * cell;
  const rowOffset = HIDDEN_ROWS - BUFFER_DRAWN;
  const toY = (row: number) => (row - rowOffset) * cell;

  ctx.clearRect(0, 0, w, top + h);

  // field background
  ctx.fillStyle = 'rgba(10, 14, 28, 0.92)';
  ctx.fillRect(0, top, w, h);

  // grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(x * cell + 0.5, top);
    ctx.lineTo(x * cell + 0.5, top + h);
  }
  for (let y = 1; y < ROWS - HIDDEN_ROWS; y++) {
    ctx.moveTo(0, top + y * cell + 0.5);
    ctx.lineTo(w, top + y * cell + 0.5);
  }
  ctx.stroke();

  // danger tint when the stack is high
  const highest = game.board.findIndex((row) => row.some(Boolean));
  if (highest >= 0 && highest < HIDDEN_ROWS + 4 && game.status !== 'over') {
    const pulse = 0.08 + 0.06 * Math.sin(time / 180);
    ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
    ctx.fillRect(0, top, w, cell * 4);
  }

  // settled blocks
  const clearing = game.clearing;
  const clearT = clearing ? Math.min(1, clearing.elapsed / game.opts.lineClearDelay) : 0;
  const clearingRows = new Set(clearing?.rows ?? []);
  // visible field only: settled blocks are never drawn above the top line
  for (let y = HIDDEN_ROWS; y < ROWS; y++) {
    const row = game.board[y];
    const isClearing = clearingRows.has(y);
    for (let x = 0; x < COLS; x++) {
      const c = row[x];
      if (!c) continue;
      if (isClearing) {
        // collapse toward the center column with a white flash
        const s = cell * (1 - clearT);
        const cx = x * cell + (cell - s) / 2;
        const cy = toY(y) + (cell - s) / 2;
        if (s > 1) drawBlock(ctx, cx, cy, s, PIECE_COLORS[c]);
      } else {
        drawBlock(ctx, x * cell, toY(y), cell, PIECE_COLORS[c]);
      }
    }
    if (isClearing) {
      ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - clearT)})`;
      const spread = w * (0.4 + 0.6 * clearT);
      ctx.fillRect((w - spread) / 2, toY(y), spread, cell);
    }
  }

  // ghost + active piece
  const p = game.active;
  if (p && game.status !== 'over') {
    const color = PIECE_COLORS[p.type];
    const cells = getCells(p.type, p.rotation);
    const gy = game.ghostY!;
    if (gy !== p.y) {
      for (const [cx, cy] of cells) {
        if (gy + cy >= rowOffset) drawGhostBlock(ctx, (p.x + cx) * cell, toY(gy + cy), cell, color);
      }
    }
    // dim slightly as the lock delay runs out
    const alpha = 1 - game.lockProgress * 0.35;
    for (const [cx, cy] of cells) {
      if (p.y + cy >= rowOffset) drawBlock(ctx, (p.x + cx) * cell, toY(p.y + cy), cell, color, alpha);
    }
  }

  // field border line between buffer and field
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, top + 0.5);
  ctx.lineTo(w, top + 0.5);
  ctx.stroke();
}

/** Draws a single piece centered in a box (used for Hold / Next). */
export function drawPreview(
  ctx: CanvasRenderingContext2D,
  type: PieceType,
  cx: number,
  cy: number,
  cell: number,
  alpha = 1,
): void {
  const cells = getCells(type, 0);
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX + 1;
  const h = Math.max(...ys) - minY + 1;
  const ox = cx - (w * cell) / 2;
  const oy = cy - (h * cell) / 2;
  for (const [x, y] of cells) {
    drawBlock(ctx, ox + (x - minX) * cell, oy + (y - minY) * cell, cell, PIECE_COLORS[type], alpha);
  }
}
