/**
 * Voice registry. Every spoken line is data. Until recorded clips exist,
 * playback shows the subtitle and a short synthesized tone per speaker; when a
 * clip is ready, set `audio` to its path under public/ and nothing else changes.
 *
 * Trigger strings the game emits:
 *   zone:<zoneId>          the explorer walked into a room zone
 *   interact:<id>          the explorer pressed E on a talk interactable
 *   event:<name>           a game event (later steps define these)
 *   choice:<name>          a conversation choice (later steps)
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
    triggers: ['zone:camp.rigger', 'interact:camp.rigger'],
    requiresFlags: [],
    blockedByFlags: ['ending:alliance', 'ending:salvage'],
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
    id: 'tender.ask-spool',
    speaker: 'tender',
    text: 'You can have it when someone else holds the road.',
    direction: 'A practical answer that could be an offer or a refusal.',
    triggers: ['choice:ask-spool'],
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
    triggers: ['event:counterweight.inspected'],
    requiresFlags: ['inspected:counterweight'],
    blockedByFlags: [],
    replay: { kind: 'once' },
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
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
  },
  {
    id: 'rigger.alliance-return',
    speaker: 'rigger',
    text: "That's someone on the other end. Feel it? Three short pulls.",
    direction: 'The rigger realizes the machine is responding.',
    triggers: ['event:camp.return'],
    requiresFlags: ['ending:alliance'],
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
  },
  {
    id: 'rigger.salvage-return',
    speaker: 'rigger',
    text: "That'll hold. Where'd you find a spool with a coat of fresh paint?",
    direction: 'Genuine curiosity. Judgment is left to the player.',
    triggers: ['event:camp.return'],
    requiresFlags: ['ending:salvage'],
    blockedByFlags: [],
    replay: { kind: 'once' },
    audio: '',
  },
];

/** Reading time: long enough to read at the smallest window size. */
export function lineDuration(line: VoiceLine): number {
  return line.durationMs ?? Math.max(2600, 1400 + line.text.length * 55);
}
