import { hasFact, type WorldState } from '../state';
import { lineDuration, type VoiceLine } from './lines';

/** Pause between two queued lines, so they never run together. */
export const LINE_GAP_MS = 300;

export interface PlayingLine {
  line: VoiceLine;
  startedAt: number;
  endsAt: number;
}

export type VoiceEvent = { type: 'start'; line: VoiceLine; endsAt: number } | { type: 'end'; line: VoiceLine; skipped: boolean };

/**
 * Decides which line plays and when. Engine-free and clock-driven: the caller
 * passes `now` (ms) and applies the returned events (show subtitle, play
 * tone). Lines never overlap; later triggers wait in a queue.
 */
export class VoiceDirector {
  private readonly queue: VoiceLine[] = [];
  private playing: PlayingLine | null = null;
  private readonly lastStart = new Map<string, number>();
  private nextFreeAt = 0;
  private holding = false;

  constructor(private readonly lines: readonly VoiceLine[]) {}

  get current(): PlayingLine | null {
    return this.playing;
  }

  get queued(): readonly VoiceLine[] {
    return this.queue;
  }

  /** While held (a conversation is open), nothing starts and new triggers are dropped. */
  get held(): boolean {
    return this.holding;
  }

  /** The first line, in registry order, that this trigger may play now. */
  select(trigger: string, state: Readonly<WorldState>, now: number): VoiceLine | null {
    if (this.holding) return null;
    for (const line of this.lines) {
      if (!line.triggers.includes(trigger)) continue;
      if (!line.requiresFlags.every((f) => hasFact(state, f))) continue;
      if (line.blockedByFlags.some((f) => hasFact(state, f))) continue;
      if (this.playing?.line.id === line.id || this.queue.some((q) => q.id === line.id)) continue;
      if (line.replay.kind === 'once' && (state.voicePlayed[line.id] ?? 0) > 0) continue;
      if (line.replay.kind === 'repeat') {
        const last = this.lastStart.get(line.id);
        if (last !== undefined && now - last < line.replay.minGapMs) continue;
      }
      return line;
    }
    return null;
  }

  /** Queue the line for a trigger, if any. Returns the queued line. */
  trigger(trigger: string, state: Readonly<WorldState>, now: number): VoiceLine | null {
    const line = this.select(trigger, state, now);
    if (line) this.queue.push(line);
    return line;
  }

  /**
   * Advance time. `onStart` records the play in world state (a line counts as
   * played when it starts, so a reload mid-line never repeats a "once" line).
   */
  tick(now: number, onStart: (line: VoiceLine) => void): VoiceEvent[] {
    const events: VoiceEvent[] = [];
    if (this.playing && now >= this.playing.endsAt) {
      events.push({ type: 'end', line: this.playing.line, skipped: false });
      this.playing = null;
      this.nextFreeAt = now + LINE_GAP_MS;
    }
    if (!this.playing && !this.holding && now >= this.nextFreeAt) {
      const next = this.queue.shift();
      if (next) {
        const endsAt = now + lineDuration(next);
        this.playing = { line: next, startedAt: now, endsAt };
        this.lastStart.set(next.id, now);
        onStart(next);
        events.push({ type: 'start', line: next, endsAt });
      }
    }
    return events;
  }

  /** Skip the current line. The next queued line follows after the gap. */
  skip(now: number): VoiceEvent | null {
    if (!this.playing) return null;
    const line = this.playing.line;
    this.playing = null;
    this.nextFreeAt = now + LINE_GAP_MS;
    return { type: 'end', line, skipped: true };
  }

  /**
   * A conversation takes the voice: the current line ends (returned, so the
   * caller can clear its subtitle), queued lines are dropped, and nothing
   * plays until release(). Conversations never overlap other lines.
   */
  hold(now: number): VoiceEvent | null {
    this.holding = true;
    this.queue.length = 0;
    return this.skip(now);
  }

  /**
   * The explorer leaves the room: lines that belong to a place in it (zone
   * triggers only) are dropped, queued or playing, so a camp line that was
   * waiting behind another never plays in the next room. Lines that answer
   * an event keep their place.
   */
  leaveRoom(now: number): VoiceEvent | null {
    const placeBound = (line: VoiceLine) => line.triggers.every((t) => t.startsWith('zone:'));
    for (let i = this.queue.length - 1; i >= 0; i -= 1) {
      const queued = this.queue[i];
      if (queued && placeBound(queued)) this.queue.splice(i, 1);
    }
    return this.playing && placeBound(this.playing.line) ? this.skip(now) : null;
  }

  release(now: number): void {
    this.holding = false;
    this.nextFreeAt = Math.max(this.nextFreeAt, now + LINE_GAP_MS);
  }

  /** Drop everything (new game). */
  reset(): void {
    this.queue.length = 0;
    this.playing = null;
    this.lastStart.clear();
    this.nextFreeAt = 0;
    this.holding = false;
  }
}
