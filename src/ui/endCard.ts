/**
 * The end card: shown once per save on crossing the fixed bridge. Title,
 * which way it went, a credits placeholder, and two ways on.
 */
export interface EndCardHandlers {
  onKeepExploring: () => void;
  onNewGame: () => void;
}

export class EndCard {
  private readonly root: HTMLElement;
  private readonly summary: HTMLElement;
  private readonly buttons: HTMLButtonElement[];

  constructor(host: HTMLElement, handlers: EndCardHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'end-card';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'end-title');
    this.root.innerHTML = `
      <div class="end-panel">
        <p class="end-kicker">The bridge holds</p>
        <h1 id="end-title">After the Republic</h1>
        <div class="end-summary"></div>
        <p class="end-credits">A proof-of-concept demo. Credits to come.</p>
        <div class="end-actions">
          <button type="button" data-action="keep">Keep exploring</button>
          <button type="button" data-action="new">New game</button>
        </div>
      </div>`;
    const summary = this.root.querySelector<HTMLElement>('.end-summary');
    const keep = this.root.querySelector<HTMLButtonElement>('[data-action="keep"]');
    const fresh = this.root.querySelector<HTMLButtonElement>('[data-action="new"]');
    if (!summary || !keep || !fresh) throw new Error('end card elements missing');
    this.summary = summary;
    this.buttons = [keep, fresh];
    keep.addEventListener('click', handlers.onKeepExploring);
    fresh.addEventListener('click', handlers.onNewGame);
    host.appendChild(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** `summary` is one line per paragraph: which way it went, then the keepsake if it came home. */
  show(summary: readonly string[]): void {
    this.summary.replaceChildren(
      ...summary.map((text) => {
        const p = document.createElement('p');
        p.textContent = text;
        return p;
      }),
    );
    this.root.hidden = false;
    this.buttons[0]?.focus();
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** Arrows move between the two buttons; Enter and Space press the focused one. */
  handleKey(event: KeyboardEvent): void {
    const i = this.buttons.findIndex((b) => b === document.activeElement);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].includes(event.key)) {
      event.preventDefault();
      this.buttons[(i + 1) % this.buttons.length]?.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) (this.buttons[i] ?? this.buttons[0])?.click();
    }
  }
}
