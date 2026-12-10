import { controlsListHtml } from './controls';

export interface TitleHandlers {
  onContinue: () => void;
  /** Called after the player confirmed (or there was nothing to lose). */
  onNewGame: () => void;
  onToggleSound: () => void;
}

export const PREMISE = 'The bridge is out, and the tool that could mend it is in the hands of a machine below the camp.';

/**
 * The title screen: name, one line of premise, Continue (only when there is
 * something to continue) and New game (which asks first when it would throw
 * a game away), the controls and the sound switch. Pure DOM, over the world.
 */
export class TitleScreen {
  private readonly root: HTMLElement;
  private readonly continueButton: HTMLButtonElement;
  private readonly newButton: HTMLButtonElement;
  private readonly soundButton: HTMLButtonElement;
  private readonly note: HTMLElement;
  private readonly confirm: HTMLElement;
  private readonly cancelButton: HTMLButtonElement;
  private readonly discardButton: HTMLButtonElement;
  private canContinue = false;

  constructor(
    host: HTMLElement,
    private readonly handlers: TitleHandlers,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'title-screen';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'title-name');
    this.root.innerHTML = `
      <div class="title-panel">
        <p class="title-kicker">A proof-of-concept demo</p>
        <h1 id="title-name">After the Republic</h1>
        <p class="title-premise">${PREMISE}</p>
        <div class="title-menu">
          <button type="button" data-action="continue">Continue</button>
          <button type="button" data-action="new">New game</button>
          <button type="button" data-action="sound" aria-pressed="true"></button>
        </div>
        <p class="title-note" role="status" hidden></p>
        <section class="title-controls" aria-label="Controls">
          <h2>Controls</h2>
          ${controlsListHtml()}
        </section>
      </div>
      <div class="confirm" hidden role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text">
        <div class="confirm-panel">
          <h2 id="confirm-title">Start over?</h2>
          <p id="confirm-text">Your saved game will be discarded.</p>
          <div class="confirm-actions">
            <button type="button" data-action="cancel">Keep my game</button>
            <button type="button" data-action="discard">Discard and start over</button>
          </div>
        </div>
      </div>`;
    const q = <T extends HTMLElement>(sel: string) => {
      const el = this.root.querySelector<T>(sel);
      if (!el) throw new Error(`title element ${sel} missing`);
      return el;
    };
    this.continueButton = q<HTMLButtonElement>('[data-action="continue"]');
    this.newButton = q<HTMLButtonElement>('[data-action="new"]');
    this.soundButton = q<HTMLButtonElement>('[data-action="sound"]');
    this.note = q('.title-note');
    this.confirm = q('.confirm');
    this.cancelButton = q<HTMLButtonElement>('[data-action="cancel"]');
    this.discardButton = q<HTMLButtonElement>('[data-action="discard"]');

    this.continueButton.addEventListener('click', () => handlers.onContinue());
    this.soundButton.addEventListener('click', () => handlers.onToggleSound());
    this.newButton.addEventListener('click', () => this.askOrStart());
    this.cancelButton.addEventListener('click', () => this.closeConfirm());
    this.discardButton.addEventListener('click', () => {
      this.closeConfirm();
      handlers.onNewGame();
    });
    host.appendChild(this.root);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  get confirming(): boolean {
    return !this.confirm.hidden;
  }

  /** `canContinue`: there is a game to go on with (a save, or one in progress). */
  show(canContinue: boolean, sound: boolean): void {
    this.canContinue = canContinue;
    this.continueButton.hidden = !canContinue;
    this.setSound(sound);
    this.closeConfirm();
    this.root.hidden = false;
    this.focusFirst();
  }

  hide(): void {
    this.closeConfirm();
    this.root.hidden = true;
  }

  setSound(on: boolean): void {
    this.soundButton.textContent = on ? 'Sound: on' : 'Sound: off';
    this.soundButton.setAttribute('aria-pressed', String(on));
  }

  /** A line under the menu (progress cannot be saved here). */
  setNote(text: string | null): void {
    this.note.hidden = text === null;
    this.note.textContent = text ?? '';
  }

  private askOrStart(): void {
    if (!this.canContinue) {
      this.handlers.onNewGame();
      return;
    }
    this.confirm.hidden = false;
    this.cancelButton.focus();
  }

  private closeConfirm(): void {
    if (this.confirm.hidden) return;
    this.confirm.hidden = true;
    if (this.open) this.newButton.focus();
  }

  private focusFirst(): void {
    (this.canContinue ? this.continueButton : this.newButton).focus();
  }

  private focusables(): HTMLButtonElement[] {
    const scope = this.confirming ? this.confirm : this.root.querySelector<HTMLElement>('.title-menu');
    return [...(scope?.querySelectorAll<HTMLButtonElement>('button') ?? [])].filter((b) => !b.hidden);
  }

  /** Arrows (and W, S, A, D) move between buttons; Esc backs out of the question. Enter and Space are the buttons' own. */
  handleKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeConfirm();
      return;
    }
    const step = ['ArrowDown', 'ArrowRight', 's', 'd'].includes(event.key) ? 1 : ['ArrowUp', 'ArrowLeft', 'w', 'a'].includes(event.key) ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const items = this.focusables();
    if (items.length === 0) return;
    const i = items.findIndex((b) => b === document.activeElement);
    const next = i < 0 ? (step > 0 ? 0 : items.length - 1) : (i + step + items.length) % items.length;
    items[next]?.focus();
  }
}
