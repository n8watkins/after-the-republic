/** The design frame. Every window shows at least this much of the room. */
export const LOGICAL = { w: 640, h: 360 } as const;

export interface Viewport {
  /** Size of the game canvas in logical (room) pixels. */
  width: number;
  height: number;
  /** CSS pixels per logical pixel. */
  cssZoom: number;
  /** Device pixels per logical pixel; an integer whenever the window allows. */
  deviceZoom: number;
}

/**
 * Fit the logical frame to a window without bars.
 *
 * The zoom is chosen in device pixels so pixels stay square and crisp on
 * high-DPI screens. At 2x or more it is rounded down to an integer and the
 * leftover space shows more of the room; below 2x an integer zoom would mean
 * 1x and a tiny game, so the exact fit is used instead.
 * The canvas then covers the whole window: the room view grows along the
 * longer axis (a 3440x1440 window shows 860x360 logical pixels).
 */
export function computeViewport(cssWidth: number, cssHeight: number, devicePixelRatio = 1): Viewport {
  const dpr = devicePixelRatio > 0 ? devicePixelRatio : 1;
  const deviceW = Math.max(1, Math.round(cssWidth * dpr));
  const deviceH = Math.max(1, Math.round(cssHeight * dpr));
  const fit = Math.min(deviceW / LOGICAL.w, deviceH / LOGICAL.h);
  const deviceZoom = fit >= 2 ? Math.floor(fit) : fit;
  return {
    width: Math.ceil(deviceW / deviceZoom),
    height: Math.ceil(deviceH / deviceZoom),
    cssZoom: deviceZoom / dpr,
    deviceZoom,
  };
}
