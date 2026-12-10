import { ART } from '../art/registry';
import type { ArtId } from '../core/artIds';

const cache = new Map<ArtId, string>();

/**
 * An image URL for art shown in the HTML HUD (portraits). Image files are
 * used as they are; code-drawn placeholders are painted once into a canvas
 * and kept as a data URL. The HUD scales them up with crisp pixels.
 */
export function artUrl(id: ArtId): string {
  const hit = cache.get(id);
  if (hit) return hit;
  const source = ART[id].source;
  let url: string;
  if (source.kind === 'image') {
    url = source.url;
  } else {
    const pixels = source.draw();
    const canvas = document.createElement('canvas');
    canvas.width = pixels.width;
    canvas.height = pixels.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height), 0, 0);
    url = canvas.toDataURL('image/png');
  }
  cache.set(id, url);
  return url;
}
