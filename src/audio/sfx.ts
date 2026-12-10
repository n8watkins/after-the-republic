/**
 * Sound effects, synthesized with WebAudio: no audio files. Each effect is a
 * short recipe of oscillators and filtered noise. The spool sounds the same
 * in the tender's hands and the explorer's (the same names are played).
 */
export type SfxName =
  /** The spool leaves its mount. */
  | 'launch'
  /** The line snaps tight. */
  | 'taut'
  /** One ratchet click of the reel. */
  | 'reel'
  /** The pry bar lands on ceramic. */
  | 'hit'
  /** The explorer is struck. */
  | 'hurt'
  | 'pickup'
  /** The spool strikes cover. */
  | 'clank'
  /** The firing lane is marked: a warning beep. */
  | 'mark'
  /** The spool seats back in its mount. */
  | 'stow'
  /** The tender goes down. */
  | 'wreck';

export interface SfxRecord {
  name: SfxName;
  at: number;
}

export class Sfx {
  readonly played: SfxRecord[] = [];
  muted = false;
  private noise: AudioBuffer | null = null;

  constructor(private readonly context: () => AudioContext | null) {}

  play(name: SfxName, volume = 1): void {
    this.played.push({ name, at: performance.now() });
    if (this.played.length > 80) this.played.shift();
    const ctx = this.context();
    if (this.muted || !ctx || ctx.state !== 'running' || volume <= 0) return;
    const out = ctx.createGain();
    out.gain.value = Math.min(1, volume);
    out.connect(ctx.destination);
    const t = ctx.currentTime + 0.005;
    RECIPES[name](this.kit(ctx, out), t);
  }

  private kit(ctx: AudioContext, out: AudioNode): Kit {
    return {
      tone: (wave, f0, f1, start, dur, gain, filter) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(f0, start);
        if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), start + dur);
        envelope(g.gain, start, dur, gain);
        let node: AudioNode = osc.connect(g);
        if (filter) {
          const bq = ctx.createBiquadFilter();
          bq.type = 'lowpass';
          bq.frequency.value = filter;
          node = node.connect(bq);
        }
        node.connect(out);
        osc.start(start);
        osc.stop(start + dur + 0.03);
      },
      noise: (type, f0, f1, start, dur, gain) => {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer(ctx);
        const bq = ctx.createBiquadFilter();
        bq.type = type;
        bq.frequency.setValueAtTime(f0, start);
        if (f1 !== f0) bq.frequency.exponentialRampToValueAtTime(Math.max(1, f1), start + dur);
        bq.Q.value = type === 'bandpass' ? 1.4 : 0.7;
        const g = ctx.createGain();
        envelope(g.gain, start, dur, gain);
        src.connect(bq).connect(g).connect(out);
        src.start(start);
        src.stop(start + dur + 0.03);
      },
    };
  }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noise) {
      const length = Math.floor(ctx.sampleRate * 1);
      this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      // Deterministic noise (a simple LCG), so sounds are the same every run.
      let s = 12345;
      for (let i = 0; i < length; i += 1) {
        s = (s * 1103515245 + 12345) >>> 0;
        data[i] = (s / 4294967296) * 2 - 1;
      }
    }
    return this.noise;
  }
}

interface Kit {
  tone(wave: OscillatorType, f0: number, f1: number, start: number, dur: number, gain: number, lowpass?: number): void;
  noise(type: BiquadFilterType, f0: number, f1: number, start: number, dur: number, gain: number): void;
}

function envelope(p: AudioParam, start: number, dur: number, peak: number): void {
  p.setValueAtTime(0, start);
  p.linearRampToValueAtTime(peak, start + Math.min(0.006, dur / 4));
  p.exponentialRampToValueAtTime(0.0001, start + dur);
}

const RECIPES: Record<SfxName, (k: Kit, t: number) => void> = {
  launch: (k, t) => {
    k.tone('sine', 150, 48, t, 0.14, 0.4);
    k.noise('bandpass', 1400, 380, t, 0.26, 0.22);
    k.tone('square', 260, 180, t + 0.01, 0.05, 0.05, 1200);
  },
  taut: (k, t) => {
    k.tone('triangle', 500, 610, t, 0.32, 0.22);
    k.tone('sine', 1220, 1220, t, 0.18, 0.07);
    k.noise('highpass', 3000, 3000, t, 0.03, 0.1);
  },
  reel: (k, t) => {
    k.tone('square', 920, 820, t, 0.018, 0.05, 2400);
    k.noise('bandpass', 2600, 2600, t, 0.02, 0.06);
  },
  hit: (k, t) => {
    k.tone('sine', 1650, 1600, t, 0.17, 0.2);
    k.tone('sine', 2480, 2400, t, 0.12, 0.1);
    k.noise('highpass', 2800, 2800, t, 0.04, 0.24);
    k.tone('sine', 190, 90, t, 0.09, 0.3);
  },
  hurt: (k, t) => {
    k.tone('sawtooth', 230, 70, t, 0.2, 0.28, 900);
    k.noise('lowpass', 900, 300, t, 0.09, 0.3);
  },
  pickup: (k, t) => {
    [523, 659, 784, 1047].forEach((f, i) => k.tone('sine', f, f, t + i * 0.075, 0.12, 0.14));
  },
  clank: (k, t) => {
    k.tone('square', 310, 300, t, 0.13, 0.1, 1800);
    k.tone('square', 466, 450, t, 0.1, 0.07, 1800);
    k.noise('bandpass', 2000, 1200, t, 0.06, 0.25);
  },
  mark: (k, t) => {
    k.tone('square', 660, 660, t, 0.07, 0.07, 2000);
    k.tone('square', 660, 660, t + 0.13, 0.07, 0.07, 2000);
  },
  stow: (k, t) => {
    k.tone('sine', 720, 540, t, 0.05, 0.12);
    k.noise('bandpass', 1800, 1800, t, 0.02, 0.08);
  },
  wreck: (k, t) => {
    k.tone('sawtooth', 320, 40, t, 0.9, 0.22, 700);
    k.noise('lowpass', 600, 120, t, 0.8, 0.28);
    k.tone('sine', 1650, 1500, t + 0.05, 0.3, 0.08);
  },
};
