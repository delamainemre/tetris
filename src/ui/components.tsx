import type { ReactNode } from 'react';
import type { Action } from '../engine';
import type { Popup } from './useTetris';

export function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-xl border border-white/10 bg-slate-900/70 p-2 shadow-lg shadow-black/30 backdrop-blur md:p-3 ${className}`}
    >
      <h2 className="mb-1 text-[10px] font-semibold tracking-[0.2em] text-slate-400 md:mb-2 md:text-xs">{title}</h2>
      {children}
    </section>
  );
}

export function Stat({ label, value, accent = false }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="text-[9px] font-semibold tracking-[0.18em] text-slate-500 md:text-[11px]">{label}</span>
      <span
        className={`font-mono text-sm font-bold tabular-nums md:text-2xl ${accent ? 'text-cyan-300' : 'text-slate-100'}`}
      >
        {value}
      </span>
    </div>
  );
}

const KEYS: [string, string][] = [
  ['← →', 'Hareket'],
  ['↓', 'Soft drop'],
  ['Space', 'Hard drop'],
  ['↑ / X', 'Döndür ↻'],
  ['Z / Ctrl', 'Döndür ↺'],
  ['A', '180°'],
  ['C / Shift', 'Hold'],
  ['P / Esc', 'Duraklat'],
  ['M', 'Ses aç/kapa'],
];

export function ControlsGuide() {
  return (
    <ul className="space-y-1 text-xs text-slate-400">
      {KEYS.map(([k, v]) => (
        <li key={k} className="flex items-center justify-between gap-2">
          <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
            {k}
          </kbd>
          <span>{v}</span>
        </li>
      ))}
    </ul>
  );
}

export function PopupLayer({ popups }: { popups: Popup[] }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/3 flex flex-col items-center gap-1">
      {popups.map((p) => (
        <div key={p.id} className="popup text-center">
          <div
            className={
              p.kind === 'big'
                ? 'bg-gradient-to-r from-fuchsia-300 via-cyan-200 to-amber-200 bg-clip-text text-2xl font-black tracking-wider text-transparent drop-shadow md:text-4xl'
                : p.kind === 'level'
                  ? 'text-xl font-black tracking-widest text-amber-300 md:text-3xl'
                  : 'text-lg font-extrabold tracking-wider text-white md:text-2xl'
            }
          >
            {p.title}
          </div>
          {p.sub.map((s) => (
            <div key={s} className="text-xs font-bold tracking-widest text-cyan-200/90 md:text-sm">
              {s}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="fade-in absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-lg bg-slate-950/75 p-4 text-center backdrop-blur-sm">
      {children}
    </div>
  );
}

export function Button({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="rounded-lg bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-5 py-2 text-sm font-bold text-slate-950 shadow-lg shadow-fuchsia-500/20 transition hover:scale-105 hover:brightness-110 active:scale-95"
    >
      {children}
    </button>
  );
}

function TouchBtn({
  label,
  action,
  press,
  release,
  className = '',
}: {
  label: string;
  action: Action;
  press: (a: Action) => void;
  release: (a: Action) => void;
  className?: string;
}) {
  return (
    <button
      className={`touch-none select-none rounded-xl border border-white/10 bg-white/10 py-3 text-lg font-bold text-slate-100 active:bg-white/25 ${className}`}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        press(action);
      }}
      onPointerUp={() => release(action)}
      onPointerCancel={() => release(action)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
}

export function TouchControls({
  press,
  release,
}: {
  press: (a: Action) => void;
  release: (a: Action) => void;
}) {
  const p = { press, release };
  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-5 gap-2 px-3 pb-3 md:hidden">
      <TouchBtn label="HOLD" action="hold" {...p} className="text-xs" />
      <TouchBtn label="↺" action="rotateCCW" {...p} />
      <TouchBtn label="180" action="rotate180" {...p} className="text-xs" />
      <TouchBtn label="↻" action="rotateCW" {...p} />
      <TouchBtn label="⤓" action="hardDrop" {...p} />
      <TouchBtn label="◀" action="left" {...p} className="col-span-2" />
      <TouchBtn label="▼" action="softDrop" {...p} />
      <TouchBtn label="▶" action="right" {...p} className="col-span-2" />
    </div>
  );
}
