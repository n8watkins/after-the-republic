import { describe, expect, it } from 'vitest';
import { LOGICAL, computeViewport } from '../../src/core/viewport';

describe('viewport', () => {
  it.each([
    [1920, 1080, 1, { width: 640, height: 360, deviceZoom: 3 }],
    [2560, 1440, 1, { width: 640, height: 360, deviceZoom: 4 }],
    [1366, 768, 1, { width: 683, height: 384, deviceZoom: 2 }],
    [3440, 1440, 1, { width: 860, height: 360, deviceZoom: 4 }],
    [1024, 640, 1, { width: 640, height: 400, deviceZoom: 1.6 }],
    [1536, 864, 1.25, { width: 640, height: 360, deviceZoom: 3 }],
  ])('%ix%i at dpr %d', (w, h, dpr, expected) => {
    const v = computeViewport(w, h, dpr);
    expect(v).toMatchObject(expected);
    expect(v.cssZoom).toBeCloseTo(expected.deviceZoom / dpr, 6);
  });

  it('always covers the window and shows at least the logical frame', () => {
    for (const [w, h] of [
      [800, 600],
      [1280, 720],
      [1440, 900],
      [3840, 2160],
      [1000, 1000],
    ] as const) {
      const v = computeViewport(w, h, 1);
      expect(v.width * v.cssZoom).toBeGreaterThanOrEqual(w);
      expect(v.height * v.cssZoom).toBeGreaterThanOrEqual(h);
      expect(v.width).toBeGreaterThanOrEqual(LOGICAL.w);
      expect(v.height).toBeGreaterThanOrEqual(LOGICAL.h);
      if (v.deviceZoom >= 2) expect(Number.isInteger(v.deviceZoom)).toBe(true);
    }
  });
});
