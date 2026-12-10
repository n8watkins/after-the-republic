import type { SpeakerId } from '../voice/lines';

/**
 * Conversations are data: nodes with a speaker line and the explorer's
 * replies, each reply gated by world facts and carrying effects. This module
 * is the small pure state machine that runs one. The caller supplies a fact
 * check (see hasFact in state.ts) and applies the effects it returns.
 */

/** Portrait variants move only the horn and the lens aperture (ART_DIRECTION.md, prompt 5). */
export type PortraitMood = 'neutral' | 'attentive' | 'alarmed';

/** Things a reply can do besides moving the conversation on. */
export type ConvEventName =
  /** The explorer proposed freeing the counterweight and the tender agreed. */
  | 'proposed'
  /** The explorer said they need the spool anyway: the tender's one warning. */
  | 'threaten';

export type ConvEffect = { kind: 'flag'; flag: string } | { kind: 'event'; name: ConvEventName };

export interface Gate {
  /** Every one of these facts must hold. */
  requires?: readonly string[];
  /** None of these facts may hold. */
  blockedBy?: readonly string[];
}

export interface ConvChoice extends Gate {
  id: string;
  /** The explorer's reply, as shown. */
  text: string;
  effects?: readonly ConvEffect[];
  /** Node to go to, or null to close the conversation. */
  next: string | null;
}

export interface ConvNode {
  id: string;
  /** Voice line id the speaker says on entering the node (src/core/voice/lines.ts). */
  say?: string;
  /** Narration with no speaker (inspection notes). */
  text?: string;
  mood?: PortraitMood;
  choices: readonly ConvChoice[];
}

export interface ConversationDef {
  id: string;
  /** Who speaks; null for a note (no portrait, no voice). */
  speaker: SpeakerId | null;
  /** Heading for a note. */
  title?: string;
  /** Where to begin: the first entry whose gate holds. */
  starts: readonly ({ node: string } & Gate)[];
  nodes: Readonly<Record<string, ConvNode>>;
}

export type FactCheck = (fact: string) => boolean;

export interface ConvState {
  def: ConversationDef;
  node: ConvNode;
  /** The replies offered now, in order. Number keys pick them 1, 2, 3... */
  choices: readonly ConvChoice[];
  /** Index into choices of the focused reply. */
  focus: number;
  /** Replies already chosen in this conversation, by id (shown dimmer). */
  chosen: readonly string[];
  closed: boolean;
}

export function gateOpen(gate: Gate, facts: FactCheck): boolean {
  return (gate.requires ?? []).every(facts) && !(gate.blockedBy ?? []).some(facts);
}

function enter(def: ConversationDef, nodeId: string, facts: FactCheck, chosen: readonly string[]): ConvState {
  const node = def.nodes[nodeId];
  if (!node) throw new Error(`Conversation ${def.id} has no node ${nodeId}`);
  const choices = node.choices.filter((c) => gateOpen(c, facts));
  if (choices.length === 0) throw new Error(`Conversation ${def.id} node ${nodeId} offers no reply`);
  return { def, node, choices, focus: 0, chosen, closed: false };
}

export function startConversation(def: ConversationDef, facts: FactCheck): ConvState {
  const start = def.starts.find((s) => gateOpen(s, facts));
  if (!start) throw new Error(`Conversation ${def.id} has no start for this world`);
  return enter(def, start.node, facts, []);
}

/** Move the focus up or down, wrapping around. */
export function moveFocus(s: ConvState, delta: number): ConvState {
  if (s.closed) return s;
  const n = s.choices.length;
  return { ...s, focus: (((s.focus + delta) % n) + n) % n };
}

export function focusChoice(s: ConvState, index: number): ConvState {
  if (s.closed || index < 0 || index >= s.choices.length) return s;
  return { ...s, focus: index };
}

export interface ChooseResult {
  state: ConvState;
  choice: ConvChoice | null;
  effects: readonly ConvEffect[];
}

/**
 * Pick a reply. `apply` runs the reply's effects before the next node is
 * entered, so replies gated on a flag just set are already offered (or gone).
 */
export function choose(s: ConvState, index: number, facts: FactCheck, apply: (effects: readonly ConvEffect[]) => void = () => {}): ChooseResult {
  const choice = s.choices[index];
  if (s.closed || !choice) return { state: s, choice: null, effects: [] };
  const effects = choice.effects ?? [];
  apply(effects);
  const chosen = s.chosen.includes(choice.id) ? s.chosen : [...s.chosen, choice.id];
  if (choice.next === null) return { state: { ...s, chosen, closed: true }, choice, effects };
  return { state: enter(s.def, choice.next, facts, chosen), choice, effects };
}

export function closeConversation(s: ConvState): ConvState {
  return s.closed ? s : { ...s, closed: true };
}
