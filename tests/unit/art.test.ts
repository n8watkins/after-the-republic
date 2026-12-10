import { describe, expect, it } from 'vitest';
import { ART } from '../../src/art/registry';
import { ART_IDS, CHARACTER_FRAME, EXPLORER_FRAME_COUNT } from '../../src/core/artIds';
import { ROOMS } from '../../src/core/rooms';

describe('art registry', () => {
  it('has exactly one entry per art id', () => {
    expect(Object.keys(ART).sort()).toEqual([...ART_IDS].sort());
  });

  it.each(ART_IDS)('draws %s as a non-empty placeholder', (id) => {
    const entry = ART[id];
    if (entry.source.kind !== 'code') return;
    const canvas = entry.source.draw();
    let opaque = 0;
    for (let i = 3; i < canvas.data.length; i += 4) if ((canvas.data[i] ?? 0) > 0) opaque += 1;
    expect(opaque).toBeGreaterThan(0);
    if (entry.frames) {
      expect(canvas.width % entry.frames.w).toBe(0);
      expect(canvas.height).toBe(entry.frames.h);
    }
  });

  it('draws the explorer at about 24x38 with every frame', () => {
    const sheet = ART.explorer.source.kind === 'code' ? ART.explorer.source.draw() : null;
    expect(sheet?.width).toBe(CHARACTER_FRAME.w * EXPLORER_FRAME_COUNT);
    expect(CHARACTER_FRAME).toEqual({ w: 24, h: 38 });
  });

  it('paints backdrops at room size', () => {
    for (const room of Object.values(ROOMS)) {
      const entry = ART[room.backdrop];
      if (entry.source.kind !== 'code') continue;
      const canvas = entry.source.draw();
      expect([canvas.width, canvas.height]).toEqual([room.width, room.height]);
    }
  });
});
