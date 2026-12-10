/**
 * The conversation panel: a large portrait beside the speaker's line and the
 * explorer's replies, anchored to the bottom of the window so the room and
 * the explorer stay visible above it. Pure DOM; TalkController drives it.
 */
export interface PanelNode {
  /** Speaker name, or a note's title. */
  heading: string;
  headingColor: string;
  /** Portrait image URL; null for a note. */
  portrait: string | null;
  portraitAlt: string;
  text: string;
  choices: { text: string; seen: boolean }[];
}

export interface PanelHandlers {
  onPick: (index: number) => void;
  onHover: (index: number) => void;
  /** A click on the line itself: finish revealing it. */
  onSkip: () => void;
}

export class ConversationPanel {
  private readonly root: HTMLElement;
  private readonly portrait: HTMLImageElement;
  private readonly heading: HTMLElement;
  private readonly line: HTMLElement;
  private readonly lineShown: HTMLElement;
  private readonly lineRest: HTMLElement;
  private readonly choices: HTMLOListElement;
  private buttons: HTMLButtonElement[] = [];
  private text = '';

  constructor(host: HTMLElement, handlers: PanelHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'talk';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Conversation');
    this.root.innerHTML = `
      <div class="talk-body">
        <div class="talk-heading"></div>
        <p class="talk-line" aria-live="polite"><span class="talk-shown"></span><span class="talk-rest" aria-hidden="true"></span></p>
        <ol class="talk-choices"></ol>
        <div class="talk-keys" aria-hidden="true"><kbd>&uarr;</kbd><kbd>&darr;</kbd> or <kbd>1</kbd>-<kbd>9</kbd> choose, <kbd>Enter</kbd> reply, <kbd>Esc</kbd> close</div>
      </div>
      <img class="talk-portrait" alt="" width="64" height="64" />`;
    const q = <T extends HTMLElement>(sel: string) => {
      const el = this.root.querySelector<T>(sel);
      if (!el) throw new Error(`conversation element ${sel} missing`);
      return el;
    };
    this.portrait = q<HTMLImageElement>('.talk-portrait');
    this.heading = q('.talk-heading');
    this.line = q('.talk-line');
    this.lineShown = q('.talk-shown');
    this.lineRest = q('.talk-rest');
    this.choices = q<HTMLOListElement>('.talk-choices');
    this.line.addEventListener('click', handlers.onSkip);
    this.choices.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest('button');
      const i = button ? this.buttons.indexOf(button) : -1;
      if (i >= 0) handlers.onPick(i);
    });
    this.choices.addEventListener('mousemove', (e) => {
      const button = (e.target as HTMLElement).closest('button');
      const i = button ? this.buttons.indexOf(button) : -1;
      if (i >= 0) handlers.onHover(i);
    });
    host.appendChild(this.root);
  }

  get element(): HTMLElement {
    return this.root;
  }

  show(node: PanelNode): void {
    this.root.hidden = false;
    this.root.classList.toggle('is-note', node.portrait === null);
    this.heading.textContent = node.heading;
    this.heading.style.color = node.headingColor;
    if (node.portrait) {
      this.portrait.hidden = false;
      if (this.portrait.src !== node.portrait) this.portrait.src = node.portrait;
      this.portrait.alt = node.portraitAlt;
    } else {
      this.portrait.hidden = true;
    }
    this.text = node.text;
    this.buttons = node.choices.map((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      // Keyboard input is handled for the whole window; buttons never take focus.
      b.tabIndex = -1;
      b.className = c.seen ? 'talk-choice is-seen' : 'talk-choice';
      const n = document.createElement('span');
      n.className = 'talk-n';
      n.textContent = String(i + 1);
      const t = document.createElement('span');
      t.textContent = c.text;
      b.append(n, t);
      return b;
    });
    this.choices.replaceChildren(
      ...this.buttons.map((b) => {
        const li = document.createElement('li');
        li.appendChild(b);
        return li;
      }),
    );
  }

  /**
   * Reveal the line up to `chars`. The rest is laid out invisibly, so the
   * panel never changes size while the line types in.
   */
  reveal(chars: number): void {
    const shown = this.text.slice(0, chars);
    if (this.lineShown.textContent !== shown) {
      this.lineShown.textContent = shown;
      this.lineRest.textContent = this.text.slice(chars);
    }
    const done = chars >= this.text.length;
    this.root.classList.toggle('is-revealing', !done);
  }

  setFocus(index: number): void {
    this.buttons.forEach((b, i) => {
      b.classList.toggle('is-focus', i === index);
      b.setAttribute('aria-current', i === index ? 'true' : 'false');
    });
  }

  hide(): void {
    this.root.hidden = true;
  }
}
