export type SoundName =
  | 'move'
  | 'rotate'
  | 'hold'
  | 'softLock'
  | 'hardDrop'
  | 'clear1'
  | 'clear2'
  | 'clear3'
  | 'tetris'
  | 'tspin'
  | 'levelUp'
  | 'gameOver'
  | 'pause';

const STORAGE_KEY = 'tetris.muted';

/** Tiny synth: every effect is generated with oscillators, no audio files. */
export class SoundFx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted: boolean;

  constructor() {
    this.muted = typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1';
  }

  /** Must be called from a user gesture before sounds can play. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
    return this.muted;
  }

  private tone(
    freq: number,
    dur: number,
    { type = 'square' as OscillatorType, gain = 0.2, delay = 0, slideTo = 0 } = {},
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private arpeggio(notes: number[], step: number, type: OscillatorType, gain = 0.18): void {
    notes.forEach((f, i) => this.tone(f, step * 1.6, { type, gain, delay: i * step }));
  }

  play(name: SoundName): void {
    if (this.muted || !this.ctx) return;
    switch (name) {
      case 'move':
        return this.tone(330, 0.03, { type: 'square', gain: 0.05 });
      case 'rotate':
        return this.tone(520, 0.05, { type: 'triangle', gain: 0.12, slideTo: 700 });
      case 'hold':
        return this.tone(440, 0.08, { type: 'triangle', gain: 0.12, slideTo: 330 });
      case 'softLock':
        return this.tone(140, 0.08, { type: 'sine', gain: 0.25 });
      case 'hardDrop':
        this.tone(180, 0.12, { type: 'sine', gain: 0.35, slideTo: 60 });
        return this.tone(90, 0.06, { type: 'square', gain: 0.06 });
      case 'clear1':
        return this.arpeggio([523, 659], 0.05, 'square');
      case 'clear2':
        return this.arpeggio([523, 659, 784], 0.05, 'square');
      case 'clear3':
        return this.arpeggio([523, 659, 784, 988], 0.05, 'square');
      case 'tetris':
        return this.arpeggio([523, 659, 784, 1047, 1319], 0.06, 'sawtooth', 0.14);
      case 'tspin':
        return this.arpeggio([392, 587, 784, 1175], 0.055, 'triangle', 0.22);
      case 'levelUp':
        return this.arpeggio([440, 554, 659, 880, 1109], 0.07, 'triangle', 0.2);
      case 'gameOver':
        return this.arpeggio([392, 330, 262, 196, 131], 0.16, 'sawtooth', 0.15);
      case 'pause':
        return this.tone(660, 0.07, { type: 'sine', gain: 0.15 });
    }
  }
}
