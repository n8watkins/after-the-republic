import Phaser from 'phaser';
import { ART } from '../art/registry';
import { ART_IDS } from '../core/artIds';

/**
 * Turns every art ID into a texture: image files are loaded, code-drawn
 * placeholders are painted into canvases. Sheets get numbered frames either
 * way, so game code uses the same frame numbers for both.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    for (const id of ART_IDS) {
      const entry = ART[id];
      if (entry.source.kind !== 'image') continue;
      if (entry.frames) {
        this.load.spritesheet(id, entry.source.url, { frameWidth: entry.frames.w, frameHeight: entry.frames.h });
      } else {
        this.load.image(id, entry.source.url);
      }
    }
  }

  create(): void {
    for (const id of ART_IDS) {
      const entry = ART[id];
      if (entry.source.kind !== 'code') continue;
      const pixels = entry.source.draw();
      const canvas = document.createElement('canvas');
      canvas.width = pixels.width;
      canvas.height = pixels.height;
      // Phaser reads every canvas texture back once; a software canvas makes that cheap and quiet.
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('2D canvas unavailable');
      ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height), 0, 0);
      const texture = this.textures.addCanvas(id, canvas);
      if (texture && entry.frames) {
        const count = Math.floor(pixels.width / entry.frames.w);
        for (let i = 0; i < count; i += 1) texture.add(i, 0, i * entry.frames.w, 0, entry.frames.w, entry.frames.h);
      }
    }
    this.scene.start('room');
  }
}
