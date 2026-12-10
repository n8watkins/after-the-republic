/**
 * Voice registry. Every spoken line is data. Until recorded clips exist,
 * playback shows the subtitle and a short synthesized tone per speaker; when a
 * clip is ready, set `audio` to its path under public/ and nothing else changes.
 *
 * Trigger strings the game emits:
 *   zone:<zoneId>          the explorer walked into a room zone
 *   event:<name>           a game event
 *   talk                   never emitted: the line is spoken inside a
 *                          conversation (src/core/talk/conversations.ts)
 *
 * requiresFlags and blockedByFlags take world facts (hasFact in state.ts):
 * flags, outcome:<none|salvage|alliance> and has:<itemId>.
 */
export type SpeakerId = 'rigger' | 'tender';

export type Waveform = 'sine' | 'triangle' | 'square' | 'sawtooth';

export interface ToneSpec {
  wave: Waveform;
  /** Notes played one after another, in Hz. */
  notes: number[];
  noteMs: number;
  gapMs: number;
  /** Peak gain, 0 to 1. Kept low: it is a cue, not music. */
  gain: number;
}

export interface Speaker {
  id: SpeakerId;
  name: string;
  /** Subtitle name color. */
  color: string;
  tone: ToneSpec;
}

export type ReplayRule =
  | { kind: 'once' }
  /** May play again, but not within minGapMs of its last start. */
  | { kind: 'repeat'; minGapMs: number };

export interface VoiceLine {
  id: string;
  speaker: SpeakerId;
  text: string;
  /** Performance note for the voice actor or model. */
  direction: string;
  triggers: string[];
  /** All of these world flags must be set. */
  requiresFlags: string[];
  /** None of these world flags may be set. */
  blockedByFlags: string[];
  replay: ReplayRule;
  /** Path to a recorded clip relative to the site root; empty until one exists. */
  audio: string;
  /** How long the subtitle stays up; estimated from the text when absent. */
  durationMs?: number;
}

export const SPEAKERS: Readonly<Record<SpeakerId, Speaker>> = {
  rigger: {
    id: 'rigger',
    name: 'Rigger',
    color: '#E2B675',
    tone: { wave: 'triangle', notes: [196, 247], noteMs: 90, gapMs: 35, gain: 0.16 },
  },
  tender: {
    id: 'tender',
    name: 'Tender',
    color: '#9FD0C7',
    tone: { wave: 'sine', notes: [784, 659, 698], noteMs: 60, gapMs: 25, gain: 0.12 },
  },
};

export const VOICE_LINES: readonly VoiceLine[] = [
  {
    id: 'rigger.hear-the-hook',
    speaker: 'rigger',
    text: 'Still on the far bank. I can hear the hook.',
    direction: 'Tests the cable, listens, then speaks. Dry, unhurried.',
    triggers: ['zone:camp.rigger'],
    requiresFlags: [],
    blockedByFlags: ['bridge.fixed'],
    replay: { kind: 'repeat', minGapMs: 15000 },
    audio: '',
  },
  {
    id: 'rigger.talk-open',
    speaker: 'rigger',
    text: "Span's too heavy to haul by hand. We need something stronger on the line.",
    direction: 'Talking while still listening to the cable. Practical, not discouraged.',
    triggers: ['talk'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'rigger.listening',
    speaker: 'rigger',
    text: "Tension. A line tells you what's on the other end, if you keep quiet long enough.",
    direction: 'Dry warmth. A craft secret, offered freely.',
    triggers: ['talk'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'rigger.greet-salvage',
    speaker: 'rigger',
    text: 'Bridge holds. That winch never pulled like that before.',
    direction: 'The ordinary greeting after the salvage ending. Satisfied, a little puzzled.',
    triggers: ['zone:camp.rigger', 'talk'],
    requiresFlags: ['bridge.fixed', 'outcome:salvage'],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 15000 },
    audio: '',
  },
  {
    id: 'rigger.greet-alliance',
    speaker: 'rigger',
    text: 'Still pulling back, now and then. Like someone saying hello.',
    direction: 'The ordinary greeting after the alliance ending. A hand on the line, smiling.',
    triggers: ['zone:camp.rigger', 'talk'],
    requiresFlags: ['bridge.fixed', 'outcome:alliance'],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 15000 },
    audio: '',
  },
  {
    id: 'tender.greeting',
    speaker: 'tender',
    text: 'Mind the yellow step. It used to be a little higher.',
    direction: 'Routine courtesy. The machine assumes you belong here.',
    triggers: ['event:tender.first-greeting'],
    requiresFlags: [],
    blockedByFlags: ['tender.warned', 'tender.defeated'],
    replay: { kind: 'once' },
    audio: '',
  },
  {
    id: 'tender.talk-open',
    speaker: 'tender',
    text: 'Go on. I am listening.',
    direction: 'Opening a conversation. The horn turns to you; the rest of it keeps working.',
    triggers: ['talk'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'tender.ask-spool',
    speaker: 'tender',
    text: 'You can have it when someone else holds the road.',
    direction: 'A practical answer that could be an offer or a refusal.',
    triggers: ['talk'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'tender.the-road',
    speaker: 'tender',
    text: 'Holding the road. This slab is the road, and a road should be there when feet arrive.',
    direction: 'Explaining its work simply, as if it were obvious. No self-pity.',
    triggers: ['talk'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'tender.pin-found',
    speaker: 'tender',
    text: 'You found the pin? Good. When I say slack, pull.',
    direction: 'First hint of professional trust.',
    triggers: ['talk'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'tender.slack-now',
    speaker: 'tender',
    text: 'Now. Easy ... there.',
    direction: 'Matched to the movement, with a slack cable and a visual prompt.',
    triggers: ['event:tender.slack-interval'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
    // Up for the whole slack interval (TENDER.slackMs).
    durationMs: 3400,
  },
  {
    id: 'tender.slack-missed',
    speaker: 'tender',
    text: 'Taking it back up. Again, when I say.',
    direction: 'Missed the interval. Patient, no blame at all.',
    triggers: ['event:tender.slack-missed'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'tender.freed',
    speaker: 'tender',
    text: 'There. The weight holds the road now. My line can go to the surface.',
    direction: 'The pin is out and the counterweight takes the load. Quiet relief, already planning.',
    triggers: ['event:tender.pin-pulled'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
  },
  {
    id: 'tender.allied-open',
    speaker: 'tender',
    text: 'The road holds itself now. I pull for the surface.',
    direction: 'Opening a conversation after the alliance. Content, busy.',
    triggers: ['talk'],
    requiresFlags: ['outcome:alliance'],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'tender.allied-nudge',
    speaker: 'tender',
    text: 'Easy. That plate is new.',
    direction: 'Struck with the pry bar after the alliance. Mild, not alarmed.',
    triggers: ['event:tender.nudged'],
    requiresFlags: ['outcome:alliance'],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 4000 },
    audio: '',
  },
  {
    id: 'tender.threat',
    speaker: 'tender',
    text: 'Behind the pier, please. Last time I missed.',
    direction: 'One warning before hostility, with time to leave.',
    triggers: ['event:tender.threatened'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
  },
  {
    id: 'tender.bark-hostile',
    speaker: 'tender',
    text: 'I did ask. Mind the lane.',
    direction: 'Combat bark as it braces. Not angry; sorry it came to this.',
    triggers: ['event:tender.hostile'],
    requiresFlags: [],
    blockedByFlags: ['tender.defeated'],
    replay: { kind: 'repeat', minGapMs: 20000 },
    audio: '',
  },
  {
    id: 'tender.bark-calm',
    speaker: 'tender',
    text: 'Back to the road, then.',
    direction: 'Reholstering after losing contact. Relieved, back to work.',
    triggers: ['event:tender.calm'],
    requiresFlags: [],
    blockedByFlags: ['tender.defeated'],
    replay: { kind: 'repeat', minGapMs: 20000 },
    audio: '',
  },
  {
    id: 'tender.two-sets-of-steps',
    speaker: 'tender',
    text: 'There were two sets of steps coming in. Only yours are going out.',
    direction: 'Quiet concern. Plays once.',
    triggers: ['event:successor.reached-body'],
    requiresFlags: [],
    blockedByFlags: ['tender.defeated'],
    replay: { kind: 'once' },
    audio: '',
  },
  {
    id: 'tender.carry-1',
    speaker: 'tender',
    text: 'My run comes through here. Stand by my arch. I have you.',
    direction: 'First lift over the flooded cut. Explaining why it is here as it takes the weight. Soft, sure.',
    triggers: ['event:tender.carry-1'],
    requiresFlags: ['outcome:alliance'],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'tender.carry-2',
    speaker: 'tender',
    text: 'Keep your feet in. It is a long way down.',
    direction: 'Over the drop. Practical, a little protective. Not a joke.',
    triggers: ['event:tender.carry-2'],
    requiresFlags: ['outcome:alliance'],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'tender.carry-3',
    speaker: 'tender',
    text: 'The boom keeps its own time. We go above it.',
    direction: 'Over the turning boom. Precise; it has watched that machine for a long time.',
    triggers: ['event:tender.carry-3'],
    requiresFlags: ['outcome:alliance'],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'rigger.new-arrival',
    speaker: 'rigger',
    text: "Nobody came up the lift. You're next on the line, then. Listen before you pull.",
    direction: 'A new explorer at camp after a death. Quiet, steady, not unkind; the work goes on.',
    triggers: ['event:successor.arrived'],
    requiresFlags: [],
    blockedByFlags: [],
    replay: { kind: 'repeat', minGapMs: 0 },
    audio: '',
  },
  {
    id: 'rigger.keepsake',
    speaker: 'rigger',
    text: "That's a drive tooth, worn on the loaded side. Whatever turns that is still pulling hard.",
    direction: 'Turning the keepsake over on the bench. Professional interest; a little unsettled.',
    triggers: ['event:camp.keepsake-home'],
    requiresFlags: ['keepsake.home'],
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
  },
  {
    id: 'rigger.alliance-return',
    speaker: 'rigger',
    text: "That's someone on the other end. Feel it? Three short pulls.",
    direction: 'The rigger realizes the machine is responding.',
    triggers: ['event:camp.bridge-fixed'],
    requiresFlags: ['bridge.fixed', 'outcome:alliance'],
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
  },
  {
    id: 'rigger.salvage-return',
    speaker: 'rigger',
    text: "That'll hold. Where'd you find a spool with a coat of fresh paint?",
    direction: 'Genuine curiosity. Judgment is left to the player.',
    triggers: ['event:camp.bridge-fixed'],
    requiresFlags: ['bridge.fixed', 'outcome:salvage'],
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
  },
];

/** Reading time: long enough to read at the smallest window size. */
export function lineDuration(line: VoiceLine): number {
  return line.durationMs ?? Math.max(2600, 1400 + line.text.length * 55);
}
