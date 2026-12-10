import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/core/state';
import { LINE_GAP_MS, VoiceDirector } from '../../src/core/voice/director';
import { SPEAKERS, VOICE_LINES, lineDuration, type VoiceLine } from '../../src/core/voice/lines';

function line(id: string, overrides: Partial<VoiceLine> = {}): VoiceLine {
  return {
    id,
    speaker: 'tender',
    text: `Line ${id}.`,
    direction: '',
    triggers: [`event:${id}`],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
    durationMs: 1000,
    ...overrides,
  };
}

describe('voice registry', () => {
  it('has unique ids, known speakers and complete fields', () => {
    const ids = new Set<string>();
    for (const l of VOICE_LINES) {
      expect(ids.has(l.id)).toBe(false);
      ids.add(l.id);
      expect(SPEAKERS[l.speaker]).toBeDefined();
      expect(l.text.length).toBeGreaterThan(0);
      expect(l.triggers.length).toBeGreaterThan(0);
      expect(l.audio).toBe('');
      expect(l.text).not.toMatch(/—/);
    }
  });

  it('holds every line from the PRD voice table, the rigger opener and the tender barks', () => {
    const texts = VOICE_LINES.map((l) => l.text);
    expect(texts).toContain('Still on the far bank. I can hear the hook.');
    expect(texts).toContain('Mind the yellow step. It used to be a little higher.');
    expect(texts).toContain('There were two sets of steps coming in. Only yours are going out.');
    expect(VOICE_LINES.filter((l) => l.id.startsWith('tender.bark-')).map((l) => l.id)).toEqual([
      'tender.bark-hostile',
      'tender.bark-calm',
    ]);
    // The PRD budget is 16 to 24 clips in total.
    expect(VOICE_LINES.length).toBeLessThanOrEqual(24);
  });

  it('gives each speaker a different tone', () => {
    expect(SPEAKERS.rigger.tone).not.toEqual(SPEAKERS.tender.tone);
  });

  it('keeps subtitles up long enough to read', () => {
    for (const l of VOICE_LINES) expect(lineDuration(l)).toBeGreaterThanOrEqual(2600);
  });
});

describe('voice director', () => {
  it('plays the rigger opener when the explorer reaches the rigger', () => {
    const director = new VoiceDirector(VOICE_LINES);
    const state = createInitialState();
    expect(director.trigger('zone:camp.rigger', state, 0)?.id).toBe('rigger.hear-the-hook');
    const events = director.tick(0, (l) => (state.voicePlayed[l.id] = 1));
    expect(events).toEqual([expect.objectContaining({ type: 'start', line: expect.objectContaining({ speaker: 'rigger' }) })]);
  });

  it('never overlaps lines: later triggers wait for the current one and a gap', () => {
    const director = new VoiceDirector([line('a'), line('b')]);
    const state = createInitialState();
    director.trigger('event:a', state, 0);
    director.trigger('event:b', state, 10);
    expect(director.tick(10, () => {})).toMatchObject([{ type: 'start', line: { id: 'a' } }]);
    expect(director.tick(500, () => {})).toEqual([]);
    expect(director.current?.line.id).toBe('a');
    expect(director.tick(1010, () => {})).toMatchObject([{ type: 'end', line: { id: 'a' } }]);
    expect(director.current).toBeNull();
    expect(director.tick(1010 + LINE_GAP_MS - 1, () => {})).toEqual([]);
    expect(director.tick(1010 + LINE_GAP_MS, () => {})).toMatchObject([{ type: 'start', line: { id: 'b' } }]);
  });

  it('plays "once" lines once, as recorded in world state', () => {
    const director = new VoiceDirector([line('a')]);
    const state = createInitialState();
    director.trigger('event:a', state, 0);
    director.tick(0, (l) => (state.voicePlayed[l.id] = (state.voicePlayed[l.id] ?? 0) + 1));
    expect(director.trigger('event:a', state, 5000)).toBeNull();
    // A fresh director (after a reload) still respects the saved count.
    expect(new VoiceDirector([line('a')]).trigger('event:a', state, 0)).toBeNull();
  });

  it('does not queue the same line twice', () => {
    const director = new VoiceDirector([line('a', { replay: { kind: 'repeat', minGapMs: 0 } })]);
    const state = createInitialState();
    expect(director.trigger('event:a', state, 0)).not.toBeNull();
    expect(director.trigger('event:a', state, 0)).toBeNull();
    expect(director.queued).toHaveLength(1);
  });

  it('respects the repeat gap', () => {
    const director = new VoiceDirector([line('a', { replay: { kind: 'repeat', minGapMs: 5000 } })]);
    const state = createInitialState();
    director.trigger('event:a', state, 0);
    director.tick(0, () => {});
    director.tick(1000, () => {});
    expect(director.trigger('event:a', state, 4000)).toBeNull();
    expect(director.trigger('event:a', state, 5000)).not.toBeNull();
  });

  it('checks required and blocking flags', () => {
    const director = new VoiceDirector(VOICE_LINES);
    const state = createInitialState();
    expect(director.trigger('event:camp.bridge-fixed', state, 0)).toBeNull();
    expect(director.select('zone:camp.rigger', state, 0)?.id).toBe('rigger.hear-the-hook');
    state.outcome = 'salvage';
    expect(director.trigger('event:camp.bridge-fixed', state, 0)).toBeNull();
    state.flags['bridge.fixed'] = true;
    expect(director.trigger('event:camp.bridge-fixed', state, 0)?.id).toBe('rigger.salvage-return');
    // The rigger's ordinary greeting changes by ending.
    expect(director.select('zone:camp.rigger', state, 0)?.id).toBe('rigger.greet-salvage');
    state.outcome = 'alliance';
    expect(director.select('zone:camp.rigger', state, 0)?.id).toBe('rigger.greet-alliance');
  });

  it('holds for a conversation: the current line ends, the queue empties, nothing new starts', () => {
    const director = new VoiceDirector([line('a'), line('b'), line('c')]);
    const state = createInitialState();
    director.trigger('event:a', state, 0);
    director.trigger('event:b', state, 0);
    director.tick(0, () => {});
    expect(director.hold(100)).toMatchObject({ type: 'end', line: { id: 'a' } });
    expect(director.queued).toEqual([]);
    expect(director.trigger('event:c', state, 200)).toBeNull();
    expect(director.tick(5000, () => {})).toEqual([]);
    director.release(5000);
    expect(director.tick(5000, () => {})).toEqual([]);
    director.trigger('event:c', state, 5000);
    expect(director.tick(5000 + LINE_GAP_MS, () => {})).toMatchObject([{ type: 'start', line: { id: 'c' } }]);
  });

  it('drops place-bound lines when the room is left, and keeps event lines', () => {
    const director = new VoiceDirector([
      line('arrive'),
      line('hook', { triggers: ['zone:camp.rigger'], replay: { kind: 'repeat', minGapMs: 0 } }),
    ]);
    const state = createInitialState();
    director.trigger('event:arrive', state, 0);
    director.tick(0, () => {});
    // The zone line waits behind the playing one, and the explorer leaves for the gallery.
    director.trigger('zone:camp.rigger', state, 100);
    expect(director.queued.map((l) => l.id)).toEqual(['hook']);
    expect(director.leaveRoom(200)).toBeNull();
    expect(director.queued).toEqual([]);
    expect(director.current?.line.id).toBe('arrive');
    // A zone line already playing ends.
    director.tick(5000, () => {});
    director.trigger('zone:camp.rigger', state, 5000);
    director.tick(5000 + LINE_GAP_MS, () => {});
    expect(director.current?.line.id).toBe('hook');
    expect(director.leaveRoom(5400)).toMatchObject({ type: 'end', skipped: true, line: { id: 'hook' } });
  });

  it('skips the current line and moves on after the gap', () => {
    const director = new VoiceDirector([line('a'), line('b')]);
    const state = createInitialState();
    director.trigger('event:a', state, 0);
    director.trigger('event:b', state, 0);
    director.tick(0, () => {});
    expect(director.skip(100)).toMatchObject({ type: 'end', skipped: true, line: { id: 'a' } });
    expect(director.tick(100 + LINE_GAP_MS, () => {})).toMatchObject([{ type: 'start', line: { id: 'b' } }]);
  });
});
