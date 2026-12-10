import { describe, expect, it } from 'vitest';
import { getRoom } from '../../src/core/rooms';
import { createInitialState, hasFact, type WorldState } from '../../src/core/state';
import {
  choose,
  closeConversation,
  focusChoice,
  moveFocus,
  startConversation,
  type ConvEffect,
  type ConversationDef,
} from '../../src/core/talk/conversation';
import { CONVERSATIONS, getConversation, isConversationId } from '../../src/core/talk/conversations';
import { VOICE_LINES } from '../../src/core/voice/lines';

function factsOf(state: WorldState) {
  return (f: string) => hasFact(state, f);
}

function applier(state: WorldState, events: string[]) {
  return (effects: readonly ConvEffect[]) => {
    for (const e of effects) {
      if (e.kind === 'flag') state.flags[e.flag] = true;
      else events.push(e.name);
    }
  };
}

const texts = (s: { choices: readonly { text: string }[] }) => s.choices.map((c) => c.text);
const lineText = (id: string | undefined) => VOICE_LINES.find((l) => l.id === id)?.text;

describe('conversation data', () => {
  const defs = Object.values(CONVERSATIONS) as ConversationDef[];

  it('speaks only lines that exist, in the right voice, and every node can be left', () => {
    for (const def of defs) {
      for (const node of Object.values(def.nodes)) {
        if (def.speaker) {
          const line = VOICE_LINES.find((l) => l.id === node.say);
          expect(line, `${def.id}.${node.id}`).toBeDefined();
          expect(line?.speaker).toBe(def.speaker);
        } else {
          expect(node.text, `${def.id}.${node.id}`).toBeTruthy();
        }
        // At least one reply is always offered, whatever the world.
        expect(node.choices.some((c) => !c.requires?.length && !c.blockedBy?.length), `${def.id}.${node.id}`).toBe(true);
        for (const c of node.choices) if (c.next !== null) expect(def.nodes[c.next], `${def.id} -> ${c.next}`).toBeDefined();
      }
      expect(def.starts.at(-1)?.requires ?? [], `${def.id} needs an unconditional start`).toEqual([]);
    }
  });

  it('uses American spelling and plain dashes in everything shown', () => {
    const shown = [
      ...defs.flatMap((d) => Object.values(d.nodes).flatMap((n) => [n.text ?? '', ...n.choices.map((c) => c.text)])),
      ...VOICE_LINES.map((l) => l.text),
    ];
    for (const t of shown) {
      expect(t).not.toMatch(/—/);
      expect(t).not.toMatch(/colour|harbour|centre|metre|grey|realise/i);
    }
  });

  it('is referenced by the rooms that open it', () => {
    for (const room of [getRoom('camp'), getRoom('gallery')]) {
      for (const i of room.interactables) {
        if (i.kind === 'talk' || i.kind === 'inspect') expect(isConversationId(i.conversation), i.id).toBe(true);
      }
    }
  });
});

describe('the conversation machine', () => {
  it('opens the tender at its hub with the replies the world allows', () => {
    const state = createInitialState();
    const s = startConversation(getConversation('tender'), factsOf(state));
    expect(lineText(s.node.say)).toBe('Go on. I am listening.');
    expect(texts(s)).toEqual(['Can I have that spool?', 'What are you doing?', 'I need the spool anyway.', 'Leave.']);
    expect(s.focus).toBe(0);
  });

  it('answers the spool question and what it is doing, then offers the hub again', () => {
    const state = createInitialState();
    const facts = factsOf(state);
    let s = startConversation(getConversation('tender'), facts);
    s = choose(s, 0, facts).state;
    expect(lineText(s.node.say)).toBe('You can have it when someone else holds the road.');
    expect(s.chosen).toEqual(['ask-spool']);
    s = choose(s, 1, facts).state;
    expect(lineText(s.node.say)).toMatch(/slab is the road/);
    expect(texts(s)).toContain('Leave.');
    expect(s.closed).toBe(false);
  });

  it('offers the proposal only after the pin is inspected, and only once', () => {
    const state = createInitialState();
    const facts = factsOf(state);
    const events: string[] = [];
    expect(texts(startConversation(getConversation('tender'), facts))).not.toContain(
      'Your counterweight is jammed by a bent pin. I can pull it.',
    );
    state.flags['inspected:counterweight'] = true;
    let s = startConversation(getConversation('tender'), facts);
    const at = texts(s).indexOf('Your counterweight is jammed by a bent pin. I can pull it.');
    expect(at).toBeGreaterThanOrEqual(0);
    const r = choose(s, at, facts, applier(state, events));
    s = r.state;
    expect(lineText(s.node.say)).toBe('You found the pin? Good. When I say slack, pull.');
    expect(state.flags['counterweight.proposed']).toBe(true);
    expect(events).toEqual(['proposed']);
    expect(choose(s, 0, facts).state.closed).toBe(true);
    // Afterwards: no second proposal, but a reminder.
    const again = startConversation(getConversation('tender'), facts);
    expect(texts(again)).not.toContain('Your counterweight is jammed by a bent pin. I can pull it.');
    expect(texts(again)).toContain('When do I pull?');
  });

  it('"I need the spool anyway" closes with the warning; once warned it is not offered', () => {
    const state = createInitialState();
    const facts = factsOf(state);
    const events: string[] = [];
    const s = startConversation(getConversation('tender'), facts);
    const r = choose(s, texts(s).indexOf('I need the spool anyway.'), facts, applier(state, events));
    expect(r.state.closed).toBe(true);
    expect(events).toEqual(['threaten']);
    state.flags['tender.warned'] = true;
    expect(texts(startConversation(getConversation('tender'), facts))).not.toContain('I need the spool anyway.');
  });

  it('after the alliance the tender opens differently', () => {
    const state = createInitialState();
    state.outcome = 'alliance';
    const s = startConversation(getConversation('tender'), factsOf(state));
    expect(lineText(s.node.say)).toBe('The road holds itself now. I pull for the surface.');
  });

  it('the rigger greets differently by ending once the bridge is fixed', () => {
    const state = createInitialState();
    const facts = factsOf(state);
    expect(startConversation(getConversation('rigger'), facts).node.say).toBe('rigger.talk-open');
    state.outcome = 'salvage';
    state.flags['bridge.fixed'] = true;
    expect(startConversation(getConversation('rigger'), facts).node.say).toBe('rigger.greet-salvage');
    state.outcome = 'alliance';
    expect(startConversation(getConversation('rigger'), facts).node.say).toBe('rigger.greet-alliance');
  });

  it('moves the focus with wrap-around, and ignores out-of-range picks', () => {
    const state = createInitialState();
    const facts = factsOf(state);
    let s = startConversation(getConversation('tender'), facts);
    s = moveFocus(s, -1);
    expect(s.focus).toBe(s.choices.length - 1);
    s = moveFocus(s, 1);
    expect(s.focus).toBe(0);
    s = focusChoice(s, 2);
    expect(s.focus).toBe(2);
    expect(focusChoice(s, 99).focus).toBe(2);
    const r = choose(s, 99, facts);
    expect(r.choice).toBeNull();
    expect(r.state).toBe(s);
  });

  it('closes on Leave and on Esc, and a closed conversation takes no more input', () => {
    const state = createInitialState();
    const facts = factsOf(state);
    const s = startConversation(getConversation('tender'), facts);
    const left = choose(s, s.choices.length - 1, facts).state;
    expect(left.closed).toBe(true);
    expect(choose(left, 0, facts).choice).toBeNull();
    expect(moveFocus(left, 1)).toBe(left);
    expect(closeConversation(s).closed).toBe(true);
  });

  it('shows the pin note as narration with one way out', () => {
    const s = startConversation(getConversation('note.pin'), () => false);
    expect(s.def.speaker).toBeNull();
    expect(s.node.text).toMatch(/scrapes/);
    expect(s.node.text).toMatch(/meant to drop/);
    expect(texts(s)).toEqual(['Step back.']);
  });
});
