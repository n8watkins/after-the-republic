import { controlsListHtml } from './controls';

/**
 * The HUD lives in the DOM over the canvas, anchored to the window rather
 * than the room, so text stays sharp and readable at every window size.
 */
export interface PauseHandlers {
  onResume: () => void;
  onToggleSound: () => void;
  onQuitToTitle: () => void;
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly subtitle: HTMLElement;
  private readonly speaker: HTMLElement;
  private readonly line: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly promptText: HTMLElement;
  private readonly carrying: HTMLElement;
  private readonly roomTitle: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly pause: HTMLElement;
  private readonly resumeButton: HTMLButtonElement;
  private readonly soundButton: HTMLButtonElement;
  private readonly controlsButton: HTMLButtonElement;
  private readonly pauseControls: HTMLElement;
  private readonly notice: HTMLElement;
  private noticeTimer = 0;
  private readonly health: HTMLElement;
  private readonly found: HTMLElement;
  private readonly cue: HTMLElement;
  private readonly cueLabel: HTMLElement;
  private readonly cueBar: HTMLElement;
  private roomTitleTimer = 0;
  private foundTimer = 0;
  private healthShown = '';

  constructor(root: HTMLElement, handlers: PauseHandlers) {
    this.root = root;
    root.innerHTML = `
      <div class="hud-top-left">
        <div class="health" role="img" aria-label="Health"></div>
        <div class="carrying" hidden></div>
      </div>
      <div class="room-title" aria-live="polite"></div>
      <div class="found" hidden role="status" aria-live="polite">
        <span class="found-name"></span><span class="found-help"></span>
      </div>
      <div class="hint">
        <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move</span>
        <span><kbd>Space</kbd> dodge</span>
        <span><kbd>Click</kbd> swing</span>
        <span><kbd>E</kbd> interact</span>
        <span><kbd>Esc</kbd> pause</span>
      </div>
      <div class="cue" hidden role="status" aria-live="assertive">
        <div class="cue-text"><kbd>E</kbd><span class="cue-label"></span></div>
        <div class="cue-bar"><span></span></div>
      </div>
      <div class="hud-bottom">
        <div class="prompt" hidden><kbd>E</kbd><span class="prompt-text"></span></div>
        <div class="subtitle" hidden role="status" aria-live="polite">
          <span class="speaker"></span><span class="line"></span>
        </div>
      </div>
      <div class="notice" hidden role="status" aria-live="polite"></div>
      <div class="pause" hidden role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <div class="pause-panel">
          <h1 id="pause-title">Paused</h1>
          <button type="button" data-action="resume">Resume</button>
          <button type="button" data-action="controls" aria-expanded="false">Controls</button>
          <div class="pause-controls" hidden>${controlsListHtml()}</div>
          <button type="button" data-action="sound" aria-pressed="true">Sound: on</button>
          <button type="button" data-action="quit">Quit to title</button>
        </div>
      </div>`;
    const q = <T extends HTMLElement>(sel: string) => {
      const el = root.querySelector<T>(sel);
      if (!el) throw new Error(`HUD element ${sel} missing`);
      return el;
    };
    this.subtitle = q('.subtitle');
    this.speaker = q('.speaker');
    this.line = q('.line');
    this.prompt = q('.prompt');
    this.promptText = q('.prompt-text');
    this.carrying = q('.carrying');
    this.roomTitle = q('.room-title');
    this.hint = q('.hint');
    this.pause = q('.pause');
    this.resumeButton = q<HTMLButtonElement>('[data-action="resume"]');
    this.resumeButton.addEventListener('click', handlers.onResume);
    this.soundButton = q<HTMLButtonElement>('.pause [data-action="sound"]');
    this.soundButton.addEventListener('click', handlers.onToggleSound);
    this.controlsButton = q<HTMLButtonElement>('[data-action="controls"]');
    this.pauseControls = q('.pause-controls');
    this.controlsButton.addEventListener('click', () => {
      const open = this.pauseControls.hidden;
      this.pauseControls.hidden = !open;
      this.controlsButton.setAttribute('aria-expanded', String(open));
    });
    q('[data-action="quit"]').addEventListener('click', handlers.onQuitToTitle);
    this.notice = q('.notice');
    this.health = q('.health');
    this.found = q('.found');
    this.cue = q('.cue');
    this.cueLabel = q('.cue-label');
    this.cueBar = q('.cue-bar span');
  }

  /** The HUD's root element, for panels that live in it. */
  get element(): HTMLElement {
    return this.root;
  }

  /**
   * A large timed cue in the middle of the screen (the slack interval), with
   * a bar draining as the time runs out. Null hides it.
   */
  setCue(text: string | null, left = 1): void {
    if (text === null) {
      this.cue.hidden = true;
      return;
    }
    if (this.cueLabel.textContent !== text) this.cueLabel.textContent = text;
    this.cueBar.style.transform = `scaleX(${Math.max(0, Math.min(1, left)).toFixed(3)})`;
    this.cue.hidden = false;
  }

  /** While a conversation is open, the bottom prompt and subtitle make way for its panel. */
  setTalking(talking: boolean): void {
    this.root.classList.toggle('is-talking', talking);
  }

  /** Health as pips; a short shake when it drops. */
  setHealth(current: number, max: number): void {
    const key = `${current}/${max}`;
    if (key === this.healthShown) return;
    const dropped = this.healthShown !== '' && current < Number(this.healthShown.split('/')[0]);
    this.healthShown = key;
    this.health.setAttribute('aria-label', `Health ${current} of ${max}`);
    this.health.replaceChildren(
      ...Array.from({ length: max }, (_, i) => {
        const pip = document.createElement('span');
        pip.className = i < current ? 'pip' : 'pip empty';
        return pip;
      }),
    );
    if (dropped) {
      this.health.classList.remove('hurt');
      void this.health.offsetWidth;
      this.health.classList.add('hurt');
    }
  }

  /** An item's name, shown the first time it is in hand, with how to use it. */
  showFound(name: string, help: string): void {
    const nameEl = this.found.querySelector('.found-name');
    const helpEl = this.found.querySelector('.found-help');
    if (nameEl) nameEl.textContent = name;
    if (helpEl) helpEl.textContent = help;
    this.found.hidden = false;
    this.found.classList.remove('show');
    void this.found.offsetWidth;
    this.found.classList.add('show');
    window.clearTimeout(this.foundTimer);
    this.foundTimer = window.setTimeout(() => this.found.classList.remove('show'), 4200);
  }

  showSubtitle(speakerName: string, color: string, text: string): void {
    this.speaker.textContent = speakerName;
    this.speaker.style.color = color;
    this.line.textContent = text;
    this.subtitle.hidden = false;
  }

  hideSubtitle(): void {
    this.subtitle.hidden = true;
  }

  setPrompt(text: string | null): void {
    if (text === null) {
      this.prompt.hidden = true;
      return;
    }
    if (this.promptText.textContent !== text) this.promptText.textContent = text;
    this.prompt.hidden = false;
  }

  setCarrying(names: string[]): void {
    this.carrying.hidden = names.length === 0;
    this.carrying.textContent = names.join(', ');
  }

  showRoomTitle(name: string): void {
    this.roomTitle.textContent = name;
    this.roomTitle.classList.remove('show');
    void this.roomTitle.offsetWidth;
    this.roomTitle.classList.add('show');
    window.clearTimeout(this.roomTitleTimer);
    this.roomTitleTimer = window.setTimeout(() => this.roomTitle.classList.remove('show'), 2200);
  }

  hideHint(): void {
    this.hint.classList.add('gone');
  }

  /** Arrows (and W, S) move between the pause menu's buttons; Enter and Space are the buttons' own. */
  handlePauseKey(event: KeyboardEvent): void {
    const step = ['ArrowDown', 's'].includes(event.key) ? 1 : ['ArrowUp', 'w'].includes(event.key) ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const items = [...this.pause.querySelectorAll<HTMLButtonElement>('.pause-panel > button')];
    const i = items.findIndex((b) => b === document.activeElement);
    items[(i < 0 ? (step > 0 ? 0 : items.length - 1) : i + step + items.length) % items.length]?.focus();
  }

  setSound(on: boolean): void {
    this.soundButton.textContent = on ? 'Sound: on' : 'Sound: off';
    this.soundButton.setAttribute('aria-pressed', String(on));
  }

  /** A short message at the top of the window (progress cannot be saved). */
  showNotice(text: string, ms = 7000): void {
    this.notice.textContent = text;
    this.notice.hidden = false;
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => (this.notice.hidden = true), ms);
  }

  /** Drop the item notice at once (a card or the pause menu is about to cover the room). */
  hideFound(): void {
    window.clearTimeout(this.foundTimer);
    this.found.classList.remove('show');
    this.found.hidden = true;
  }

  setPaused(paused: boolean): void {
    this.pause.hidden = !paused;
    if (!paused) {
      this.pauseControls.hidden = true;
      this.controlsButton.setAttribute('aria-expanded', 'false');
    }
    this.root.classList.toggle('is-paused', paused);
    if (paused) this.resumeButton.focus();
  }
}
