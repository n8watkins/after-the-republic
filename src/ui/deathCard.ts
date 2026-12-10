/** What the death card says: who fell, where, what their body keeps, and who comes next. */
export interface DeathCardInfo {
  name: string;
  /** Where they fell ('in the gallery'). */
  place: string;
  /** The water carried the body to the near bank. */
  washed: boolean;
  /** Names of what the body still holds. */
  items: string[];
  successor: string;
}

const SETTLE_MS = 900;

function list(names: string[]): string {
  const lower = names.map((n) => n.toLowerCase());
  if (lower.length <= 1) return lower[0] ?? '';
  return `${lower.slice(0, -1).join(', ')} and ${lower[lower.length - 1]}`;
}

/** The card's lines, as data (tests read them too). */
export function deathCardLines(info: DeathCardInfo): string[] {
  const lines = [`Fell ${info.place}.`];
  if (info.washed) lines.push("The water carried the body back to the gallery's near bank.");
  if (info.items.length > 0) lines.push(`It still holds the ${list(info.items)}.`);
  lines.push(`Next down the lift: ${info.successor}.`);
  return lines;
}

/**
 * The death card: a quiet panel over a dark screen, naming the one who fell.
 * Any key (after a moment) goes on as the successor.
 */
export class DeathCard {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly body: HTMLElement;
  private openedAt = 0;

  constructor(host: HTMLElement, private readonly onClose: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'death-card';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'death-title');
    this.root.innerHTML = `
      <div class="death-panel">
        <p class="death-kicker">Lost below</p>
        <h1 id="death-title"></h1>
        <div class="death-lines"></div>
        <p class="death-hint">Press any key</p>
      </div>`;
    const title = this.root.querySelector<HTMLElement>('h1');
    const body = this.root.querySelector<HTMLElement>('.death-lines');
    if (!title || !body) throw new Error('death card elements missing');
    this.title = title;
    this.body = body;
    this.root.addEventListener('pointerdown', () => this.tryClose());
    host.appendChild(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(info: DeathCardInfo): void {
    this.title.textContent = info.name;
    this.body.replaceChildren(
      ...deathCardLines(info).map((text, i, all) => {
        const p = document.createElement('p');
        p.textContent = text;
        if (i === all.length - 1) p.className = 'death-next';
        return p;
      }),
    );
    this.root.hidden = false;
    this.root.classList.remove('show');
    void this.root.offsetWidth;
    this.root.classList.add('show');
    this.openedAt = performance.now();
  }

  hide(): void {
    this.root.hidden = true;
  }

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
