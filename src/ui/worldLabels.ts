export interface WorldLabel {
  id: string;
  text: string;
  /** Window (client) position of the label's bottom center. */
  x: number;
  y: number;
  /** A cloak color for the small swatch beside the name. */
  color: string;
}

/**
 * Small name tags over things in the room (the markers of the fallen), kept
 * in the HTML HUD so the text stays sharp at every window size. The room
 * scene passes window positions each frame.
 */
export class WorldLabels {
  private readonly root: HTMLElement;
  private readonly els = new Map<string, HTMLElement>();

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'world-labels';
    host.prepend(this.root);
  }

  set(labels: readonly WorldLabel[]): void {
    const keep = new Set(labels.map((l) => l.id));
    for (const [id, el] of this.els) {
      if (!keep.has(id)) {
        el.remove();
        this.els.delete(id);
      }
    }
    for (const l of labels) {
      let el = this.els.get(l.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'world-label';
        el.innerHTML = '<span class="world-label-swatch"></span><span class="world-label-text"></span>';
        this.root.appendChild(el);
        this.els.set(l.id, el);
      }
      const text = el.querySelector<HTMLElement>('.world-label-text');
      if (text && text.textContent !== l.text) text.textContent = l.text;
      const swatch = el.querySelector<HTMLElement>('.world-label-swatch');
      if (swatch) swatch.style.background = l.color;
      el.style.transform = `translate(${Math.round(l.x)}px, ${Math.round(l.y)}px) translate(-50%, -100%)`;
    }
  }

  clear(): void {
    this.set([]);
  }
}
