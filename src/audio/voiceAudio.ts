import type { SpeakerId, ToneSpec, VoiceLine } from '../core/voice/lines';
import { SPEAKERS } from '../core/voice/lines';

export interface ToneRecord {
  lineId: string;
  speaker: SpeakerId;
  kind: 'tone' | 'clip';
  at: number;
}

/**
 * Plays the sound for a voice line: its recorded clip when the line has one,
 * otherwise the speaker's short synthesized tone. Browsers only allow audio
 * after a user gesture, so unlock() is called from the first key or click.
 */
export class VoiceAudio {
  private ctx: AudioContext | null = null;
  private clip: HTMLAudioElement | null = null;
  readonly played: ToneRecord[] = [];
  muted = false;

  unlock(): void {
    // Before the first key or click the browser refuses (and warns); wait for one.
    if (!this.ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (!this.ctx) {
      const Ctor = window.AudioContext as typeof AudioContext | undefined;
      if (!Ctor) return;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** The shared audio context, once a gesture has unlocked it (effects use it too). */
  get context(): AudioContext | null {
    return this.ctx;
  }

  play(line: VoiceLine): void {
    this.stop();
    const record: ToneRecord = { lineId: line.id, speaker: line.speaker, kind: line.audio ? 'clip' : 'tone', at: performance.now() };
    this.played.push(record);
    if (this.played.length > 50) this.played.shift();
    if (this.muted) return;
    if (line.audio) {
      this.clip = new Audio(line.audio);
      void this.clip.play().catch(() => {
        /* Autoplay refused: the subtitle still carries the line. */
      });
      return;
    }
    this.tone(SPEAKERS[line.speaker].tone);
  }

  stop(): void {
    if (this.clip) {
      this.clip.pause();
      this.clip = null;
    }
  }

  private tone(spec: ToneSpec): void {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    let t = ctx.currentTime + 0.01;
    for (const freq of spec.notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = spec.wave;
      osc.frequency.setValueAtTime(freq, t);
      const dur = spec.noteMs / 1000;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(spec.gain, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur + spec.gapMs / 1000;
    }
  }
}
