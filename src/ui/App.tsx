import { COLS, MAX_LEVEL, VISIBLE_ROWS, scoreForLevel } from '../engine';
import { Button, ControlsGuide, Overlay, Panel, PopupLayer, Stat, TouchControls } from './components';
import { BUFFER_DRAWN } from './render';
import { previewCell, useTetris } from './useTetris';

export default function App() {
  const t = useTetris();
  const { hud, cell } = t;
  const pc = previewCell(cell);
  const sideWidth = pc * 4 + 16;
  const fieldW = COLS * cell;
  const bufferH = BUFFER_DRAWN * cell;
  const fieldH = VISIBLE_ROWS * cell;

  return (
    <div className="flex min-h-dvh flex-col bg-[radial-gradient(ellipse_at_top,_#1e1b4b_0%,_#0b0f1a_55%,_#05070d_100%)] text-slate-100">
      <main className="flex flex-1 items-center justify-center px-2 pt-2 md:px-6">
        <div className="flex items-start gap-2 md:gap-6">
          {/* ── left: hold + stats ── */}
          <aside className="flex flex-col gap-2 md:gap-4" style={{ marginTop: bufferH }}>
            <Panel title="HOLD">
              <canvas ref={t.holdCanvas} style={{ width: sideWidth }} />
            </Panel>
            <Panel title="STATS" className="md:w-44">
              <div className="flex flex-col gap-1.5 md:gap-3">
                <Stat label="SCORE" value={hud.score.toLocaleString()} accent />
                <Stat label="LEVEL" value={hud.level} />
                <Stat
                  label="SONRAKİ LV"
                  value={hud.level >= MAX_LEVEL ? 'MAX' : scoreForLevel(hud.level + 1).toLocaleString()}
                />
                <Stat label="LINES" value={hud.lines} />
                <Stat label="BEST" value={hud.best.toLocaleString()} />
                <div className="flex flex-wrap gap-1 text-[9px] font-bold tracking-wider md:text-[10px]">
                  {hud.b2b && <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-fuchsia-300">B2B</span>}
                  {hud.combo > 0 && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300">COMBO ×{hud.combo}</span>
                  )}
                </div>
              </div>
            </Panel>
          </aside>

          {/* ── center: board ── */}
          <div className="relative" ref={t.shakeRef}>
            <div
              className="pointer-events-none absolute rounded-lg ring-1 ring-white/15 shadow-[0_0_60px_-10px_rgba(34,211,238,0.35)]"
              style={{ top: bufferH, left: 0, width: fieldW, height: fieldH }}
            />
            <canvas ref={t.boardCanvas} className="block" />
            <div className="absolute" style={{ top: bufferH, left: 0, width: fieldW, height: fieldH }}>
              <PopupLayer popups={t.popups} />

              {!t.started && (
                <Overlay>
                  <h1 className="bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-amber-200 bg-clip-text text-4xl font-black tracking-widest text-transparent md:text-5xl">
                    TETRIS
                  </h1>
                  <p className="text-sm text-slate-300">SRS · 7-Bag · Hold · T-Spin</p>
                  <Button onClick={t.start}>Başla</Button>
                  <p className="hidden text-xs text-slate-500 md:block">veya Enter / Space</p>
                </Overlay>
              )}

              {t.started && hud.status === 'paused' && (
                <Overlay>
                  <h2 className="text-3xl font-black tracking-widest">DURAKLATILDI</h2>
                  <Button onClick={t.togglePause}>Devam Et</Button>
                  <button className="text-sm text-slate-400 underline hover:text-slate-200" onClick={t.start}>
                    Yeniden başlat
                  </button>
                  <p className="hidden text-xs text-slate-500 md:block">P / Esc ile devam</p>
                </Overlay>
              )}

              {hud.status === 'over' && (
                <Overlay>
                  <h2 className="text-3xl font-black tracking-widest text-rose-400 md:text-4xl">GAME OVER</h2>
                  <div className="font-mono text-2xl font-bold">{hud.score.toLocaleString()}</div>
                  {hud.score > 0 && hud.score >= hud.best && (
                    <div className="text-sm font-bold tracking-widest text-amber-300">YENİ REKOR!</div>
                  )}
                  <div className="text-sm text-slate-400">
                    Level {hud.level} · {hud.lines} satır
                  </div>
                  <Button onClick={t.start}>Yeniden Başla</Button>
                  <p className="hidden text-xs text-slate-500 md:block">veya Enter / R</p>
                </Overlay>
              )}
            </div>
          </div>

          {/* ── right: next + guide ── */}
          <aside className="flex flex-col gap-2 md:gap-4" style={{ marginTop: bufferH }}>
            <Panel title="NEXT">
              <canvas ref={t.nextCanvas} style={{ width: sideWidth }} />
            </Panel>
            <div className="flex gap-1 md:gap-2">
              <button
                onClick={t.togglePause}
                className="flex-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs font-semibold hover:bg-white/10"
                title="Duraklat (P / Esc)"
              >
                {hud.status === 'paused' ? '▶' : '❚❚'}
              </button>
              <button
                onClick={t.toggleMute}
                className="flex-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs font-semibold hover:bg-white/10"
                title="Ses (M)"
              >
                {hud.muted ? '🔇' : '🔊'}
              </button>
            </div>
            <Panel title="KONTROLLER" className="hidden md:block md:w-44">
              <ControlsGuide />
            </Panel>
          </aside>
        </div>
      </main>
      <TouchControls press={t.press} release={t.release} />
    </div>
  );
}
