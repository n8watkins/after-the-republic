import { LOOP_FLAGS, TENDER_FLAGS } from '../state';
import type { ConvChoice, ConversationDef } from './conversation';

/**
 * Every conversation in the demo, as data. Speaker lines are voice line ids
 * (src/core/voice/lines.ts), so the same subtitle, tone and replay records
 * apply. The explorer's replies are plain text, kept short.
 */

const LEAVE: ConvChoice = { id: 'leave', text: 'Leave.', next: null };

/** The tender's questions, offered again after each answer. */
const TENDER_HUB: readonly ConvChoice[] = [
  { id: 'ask-spool', text: 'Can I have that spool?', next: 'spool' },
  { id: 'what-doing', text: 'What are you doing?', next: 'road' },
  {
    id: 'propose',
    text: 'Your counterweight is jammed by a bent pin. I can pull it.',
    requires: [LOOP_FLAGS.pinInspected],
    blockedBy: [LOOP_FLAGS.proposed],
    effects: [
      { kind: 'flag', flag: LOOP_FLAGS.proposed },
      { kind: 'event', name: 'proposed' },
    ],
    next: 'pin',
  },
  { id: 'when', text: 'When do I pull?', requires: [LOOP_FLAGS.proposed], next: 'pin' },
  {
    id: 'need-anyway',
    text: 'I need the spool anyway.',
    blockedBy: [TENDER_FLAGS.warned],
    effects: [{ kind: 'event', name: 'threaten' }],
    next: null,
  },
  LEAVE,
];

export const CONVERSATIONS = {
  tender: {
    id: 'tender',
    speaker: 'tender',
    starts: [{ node: 'allied', requires: ['outcome:alliance'] }, { node: 'hub' }],
    nodes: {
      hub: { id: 'hub', say: 'tender.talk-open', mood: 'attentive', choices: TENDER_HUB },
      spool: { id: 'spool', say: 'tender.ask-spool', mood: 'neutral', choices: TENDER_HUB },
      road: { id: 'road', say: 'tender.the-road', mood: 'neutral', choices: TENDER_HUB },
      pin: {
        id: 'pin',
        say: 'tender.pin-found',
        mood: 'attentive',
        choices: [{ id: 'go', text: "I'll go to the pin.", next: null }],
      },
      allied: { id: 'allied', say: 'tender.allied-open', mood: 'neutral', choices: [LEAVE] },
    },
  },
  rigger: {
    id: 'rigger',
    speaker: 'rigger',
    starts: [
      { node: 'after-salvage', requires: [LOOP_FLAGS.bridgeFixed, 'outcome:salvage'] },
      { node: 'after-alliance', requires: [LOOP_FLAGS.bridgeFixed, 'outcome:alliance'] },
      { node: 'hub' },
    ],
    nodes: {
      hub: {
        id: 'hub',
        say: 'rigger.talk-open',
        choices: [{ id: 'listening', text: 'What are you listening for?', next: 'listening' }, LEAVE],
      },
      listening: { id: 'listening', say: 'rigger.listening', choices: [LEAVE] },
      'after-salvage': {
        id: 'after-salvage',
        say: 'rigger.greet-salvage',
        choices: [{ id: 'listening', text: 'What are you listening for?', next: 'listening' }, LEAVE],
      },
      'after-alliance': {
        id: 'after-alliance',
        say: 'rigger.greet-alliance',
        choices: [{ id: 'listening', text: 'What are you listening for?', next: 'listening' }, LEAVE],
      },
    },
  },
  'note.pin': {
    id: 'note.pin',
    speaker: null,
    title: 'Bent retaining pin',
    starts: [{ node: 'note' }],
    nodes: {
      note: {
        id: 'note',
        text:
          'A bent pin jams the counterweight in its rails. Fresh scrapes in the paint run straight down: the weight is meant to drop. ' +
          'Its cable runs over to the machine, which is holding the load instead. With that line tight, the pin will not budge.',
        choices: [{ id: 'done', text: 'Step back.', next: null }],
      },
    },
  },
} as const satisfies Record<string, ConversationDef>;

export type ConversationId = keyof typeof CONVERSATIONS;

export function getConversation(id: ConversationId): ConversationDef {
  return CONVERSATIONS[id];
}

export function isConversationId(value: unknown): value is ConversationId {
  return typeof value === 'string' && Object.hasOwn(CONVERSATIONS, value);
}
