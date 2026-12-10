/**
 * The HUD lives in the DOM over the canvas, anchored to the window rather
 * than the room, so text stays sharp and readable at every window size.
 */
export interface PauseHandlers {
  onResume: () => void;
  onNewGame: () => void;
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
  private roomTitleTimer = 0;

  constructor(root: HTMLElement, handlers: PauseHandlers) {
    this.root = root;
    root.innerHTML = `
      <div class="hud-top-left"><div class="carrying" hidden></div></div>
      <div class="room-title" aria-live="polite"></div>
      <div class="hint">
        <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move</span>
        <span><kbd>Space</kbd> dodge</span>
        <span><kbd>Click</kbd> swing</span>
        <span><kbd>E</kbd> interact</span>
        <span><kbd>Esc</kbd> pause</span>
      </div>
      <div class="hud-bottom">
        <div class="prompt" hidden><kbd>E</kbd><span class="prompt-text"></span></div>
        <div class="subtitle" hidden role="status" aria-live="polite">
          <span class="speaker"></span><span class="line"></span>
        </div>
      </div>
      <div class="pause" hidden role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <div class="pause-panel">
          <h1 id="pause-title">Paused</h1>
          <button type="button" data-action="resume">Resume</button>
          <button type="button" data-action="new-game">New game</button>
          <p class="pause-help">WASD move, mouse aims, left click swings, Space dodges, E interacts, Enter skips a line.</p>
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
    q('[data-action="new-game"]').addEventListener('click', handlers.onNewGame);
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

  setPaused(paused: boolean): void {
    this.pause.hidden = !paused;
    this.root.classList.toggle('is-paused', paused);
    if (paused) this.resumeButton.focus();
  }
}
