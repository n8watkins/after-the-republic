import { drawTinyExplorer } from '../art/draw/characters';
import { OVERLOOK_EXPLORER, OVERLOOK_SIZE } from '../art/draw/overlook';
import { PixelCanvas } from '../art/pixels';
import type { CloakId } from '../core/identity';
import { artUrl } from './portraits';

/** The two lines under the overlook illustration. */
export const OVERLOOK_LINES = [
  'One tooth in the great ring is new, still chalk-white from the kiln.',
  'Something down here is still making parts.',
] as const;

/** Keys pressed this soon after it opens are the ones that brought the explorer here. */
const SETTLE_MS = 700;

const figures = new Map<CloakId, string>();

/** The explorer's own small figure, in their cloak, on a transparent layer the size of the illustration. */
function figureUrl(cloak: CloakId): string {
  const hit = figures.get(cloak);
  if (hit) return hit;
  const pixels = new PixelCanvas(OVERLOOK_SIZE.w, OVERLOOK_SIZE.h);
  drawTinyExplorer(pixels, OVERLOOK_EXPLORER.x, OVERLOOK_EXPLORER.y, cloak);
  const canvas = document.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height), 0, 0);
  const url = canvas.toDataURL('image/png');
  figures.set(cloak, url);
  return url;
}

/** Paint the illustration ahead of time, so opening it never stalls a frame. */
export function prepareOverlook(cloak: CloakId): void {
  artUrl('illustration.overlook');
  figureUrl(cloak);
}

/**
 * The overlook: one wide illustration filling the window, the explorer small
 * on the lip in their own cloak, two lines of text, and any key to return.
 */
export class OverlookView {
  private readonly root: HTMLElement;
  private readonly base: HTMLImageElement;
  private readonly figure: HTMLImageElement;
  private openedAt = 0;

  constructor(host: HTMLElement, private readonly onClose: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'overlook';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'The winding hall');
    this.root.innerHTML = `
      <div class="overlook-frame">
        <img class="overlook-art" alt="A winding drum the size of a building, its gear ring of worn ceramic teeth with one new white tooth; the explorer small on the ledge." />
        <img class="overlook-art overlook-figure" alt="" />
      </div>
      <div class="overlook-text">
        <p>${OVERLOOK_LINES[0]}</p>
        <p class="overlook-strong">${OVERLOOK_LINES[1]}</p>
        <p class="overlook-hint">Press any key</p>
      </div>`;
    const imgs = this.root.querySelectorAll<HTMLImageElement>('img');
    const [base, figure] = [imgs[0], imgs[1]];
    if (!base || !figure) throw new Error('overlook elements missing');
    this.base = base;
    this.figure = figure;
    this.root.addEventListener('pointerdown', () => this.tryClose());
    host.appendChild(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(cloak: CloakId): void {
    this.base.src = artUrl('illustration.overlook');
    this.figure.src = figureUrl(cloak);
    this.root.hidden = false;
    this.root.classList.remove('show');
    void this.root.offsetWidth;
    this.root.classList.add('show');
    this.openedAt = performance.now();
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** Any key returns to play (after a moment, so a held key does not skip it). */
  handleKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (event.repeat) return;
    this.tryClose();
  }

  private tryClose(): void {
    if (!this.open || performance.now() - this.openedAt < SETTLE_MS) return;
    this.hide();
    this.onClose();
  }
}
