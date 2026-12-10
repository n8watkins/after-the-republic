import { portraitArt } from '../art/registry';
import { hasFact, type WorldStore } from '../core/state';
import {
  choose,
  closeConversation,
  focusChoice,
  moveFocus,
  startConversation,
  type ConvEffect,
  type ConvEventName,
  type ConvState,
} from '../core/talk/conversation';
import { getConversation, type ConversationId } from '../core/talk/conversations';
import { SPEAKERS, VOICE_LINES, type VoiceLine } from '../core/voice/lines';
import { ConversationPanel } from '../ui/conversationPanel';
import { artUrl } from '../ui/portraits';

/** Characters per ms while a line types in. Enter, Space or a click skip to the end. */
const REVEAL_PER_MS = 0.055;

/** What TalkController needs from the session (kept narrow so it stays testable by playing). */
export interface TalkHost {
  readonly store: WorldStore;
  save(): void;
  /** The conversation takes the voice: ambient lines stop and wait. */
  holdVoice(): void;
  releaseVoice(): void;
  /** Speak a line inside the conversation: its tone or clip, counted as played. */
  speak(line: VoiceLine): void;
  stopVoice(): void;
}

export interface TalkView {
  id: string;
  speaker: string | null;
  mood: string;
  text: string;
  revealed: boolean;
  choices: string[];
  focus: number;
}

/**
 * Runs one conversation at a time: the pure machine (src/core/talk), the
 * panel, the typed-in line, keyboard and mouse, and the replies' effects.
 * Flags are written to the world and saved at once; events are handed to the
 * room (the tender's encounter) after the conversation has closed, so
 * whatever they say is never talked over.
 */
export class TalkController {
  private conv: ConvState | null = null;
  private revealMs = 0;
  private readonly panel: ConversationPanel;
  private readonly eventListeners = new Set<(name: ConvEventName) => void>();
  private readonly openListeners = new Set<(open: boolean) => void>();

  constructor(
    private readonly host: TalkHost,
    hudRoot: HTMLElement,
  ) {
    this.panel = new ConversationPanel(hudRoot, {
      onPick: (i) => this.pick(i),
      onHover: (i) => this.focus(i),
      onSkip: () => this.finishReveal(),
    });
  }

  get open(): boolean {
    return this.conv !== null;
  }

  get view(): TalkView | null {
    const c = this.conv;
    if (!c) return null;
    return {
      id: c.def.id,
      speaker: c.def.speaker,
      mood: c.node.mood ?? 'neutral',
      text: this.lineText(),
      revealed: this.revealed,
      choices: c.choices.map((x) => x.text),
      focus: c.focus,
    };
  }

  onEvent(listener: (name: ConvEventName) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  onOpenChange(listener: (open: boolean) => void): () => void {
    this.openListeners.add(listener);
    return () => this.openListeners.delete(listener);
  }

  start(id: ConversationId): boolean {
    if (this.conv) return false;
    this.host.holdVoice();
    this.conv = startConversation(getConversation(id), this.facts);
    for (const l of this.openListeners) l(true);
    this.enterNode();
    return true;
  }

  close(): void {
    if (!this.conv) return;
    this.conv = closeConversation(this.conv);
    this.conv = null;
    this.panel.hide();
    this.host.releaseVoice();
    for (const l of this.openListeners) l(false);
  }

  /** Advance the typed-in line. Called every frame while the room runs. */
  update(dtMs: number): void {
    if (!this.conv || this.revealed) return;
    this.revealMs += dtMs;
    this.panel.reveal(this.revealedChars);
  }

  /**
   * Keys while a conversation is open. Every key is taken (so the room never
   * sees W, S, Space or E as movement, dodge or interact), except modifiers.
   */
  handleKey(event: KeyboardEvent): boolean {
    if (!this.conv) return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    event.preventDefault();
    const key = event.key;
    if (key === 'Escape') {
      this.close();
      return true;
    }
    if (event.repeat) return true;
    const digit = /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
    if (digit >= 0) {
      if (digit < this.conv.choices.length) this.pick(digit);
      return true;
    }
    if (key === 'ArrowUp' || key === 'w' || key === 'W') this.step(-1);
    else if (key === 'ArrowDown' || key === 's' || key === 'S') this.step(1);
    else if (key === 'Enter' || key === ' ') {
      if (this.revealed) this.pick(this.conv.focus);
      else this.finishReveal();
    }
    return true;
  }

  private get facts() {
    return (fact: string) => hasFact(this.host.store.get(), fact);
  }

  private get revealedChars(): number {
    return Math.floor(this.revealMs * REVEAL_PER_MS);
  }

  private get revealed(): boolean {
    return this.revealedChars >= this.lineText().length;
  }

  private lineText(): string {
    const node = this.conv?.node;
    if (!node) return '';
    if (node.text) return node.text;
    return VOICE_LINES.find((l) => l.id === node.say)?.text ?? '';
  }

  private step(delta: number): void {
    if (!this.conv) return;
    // The first press while a line types in only finishes it.
    if (!this.revealed) {
      this.finishReveal();
      return;
    }
    this.conv = moveFocus(this.conv, delta);
    this.panel.setFocus(this.conv.focus);
  }

  private focus(index: number): void {
    if (!this.conv || !this.revealed) return;
    this.conv = focusChoice(this.conv, index);
    this.panel.setFocus(this.conv.focus);
  }

  /** Skip the line: show all of it now and stop its sound. */
  private finishReveal(): void {
    if (!this.conv || this.revealed) return;
    this.revealMs = this.lineText().length / REVEAL_PER_MS + 1;
    this.panel.reveal(this.lineText().length);
    this.host.stopVoice();
  }

  private pick(index: number): void {
    if (!this.conv) return;
    const events: ConvEventName[] = [];
    const apply = (effects: readonly ConvEffect[]) => {
      const flags = effects.filter((e) => e.kind === 'flag');
      if (flags.length > 0) {
        this.host.store.update((s) => {
          for (const f of flags) s.flags[f.flag] = true;
        });
        this.host.save();
      }
      for (const e of effects) if (e.kind === 'event') events.push(e.name);
    };
    this.finishReveal();
    const result = choose(this.conv, index, this.facts, apply);
    if (!result.choice) return;
    if (result.state.closed) {
      this.close();
    } else {
      this.conv = result.state;
      this.enterNode();
    }
    for (const name of events) for (const l of this.eventListeners) l(name);
  }

  private enterNode(): void {
    const c = this.conv;
    if (!c) return;
    const def = c.def;
    const line = c.node.say ? VOICE_LINES.find((l) => l.id === c.node.say) : undefined;
    const speaker = def.speaker ? SPEAKERS[def.speaker] : null;
    this.panel.show({
      heading: speaker ? speaker.name : (def.title ?? ''),
      headingColor: speaker ? speaker.color : '#CB944F',
      portrait: def.speaker ? artUrl(portraitArt(def.speaker, c.node.mood)) : null,
      portraitAlt: def.speaker === 'tender' ? `The tender, ${c.node.mood ?? 'neutral'}` : def.speaker === 'rigger' ? 'The rigger' : '',
      text: this.lineText(),
      choices: c.choices.map((x) => ({ text: x.text, seen: c.chosen.includes(x.id) })),
    });
    this.revealMs = 0;
    this.panel.reveal(0);
    this.panel.setFocus(c.focus);
    if (line) this.host.speak(line);
  }
}
