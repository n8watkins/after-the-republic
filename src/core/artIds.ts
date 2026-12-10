/**
 * Every visual in the game is requested by one of these IDs. The art registry
 * (src/art/registry.ts) maps each ID to either a code-drawn placeholder or an
 * image file; game code never knows which.
 */
export const ART_IDS = [
  'explorer',
  'rigger',
  'shadow',
  'item.pry-bar',
  /** The spool: on the tender's flank, in flight, dropped, and in the explorer's hands. */
  'item.spool',
  'tender.body',
  'tender.arch',
  'tender.leg',
  'tender.horn',
  'prop.slab',
  'fx.spark',
  'fx.swing',
  'fx.dust',
  'fx.water-shimmer',
  'prop.lift',
  'prop.pier',
  'prop.counterweight',
  'prop.counterweight-rails',
  'prop.pin',
  'prop.anchor',
  'prop.winch',
  'prop.winch-bracket',
  'prop.sheave',
  'prop.shelter',
  'prop.crate',
  'prop.span',
  'prop.footbridge',
  'room.camp.backdrop',
  'room.gallery.backdrop',
  /** Speaking portraits, 64x64, shown large in the conversation panel. */
  'portrait.tender.neutral',
  'portrait.tender.attentive',
  'portrait.tender.alarmed',
  'portrait.rigger',
] as const;

export type ArtId = (typeof ART_IDS)[number];

/** Frame size of character sheets. Both code-drawn and image sheets use it. */
export const CHARACTER_FRAME = { w: 24, h: 38 } as const;

/** Frame indices inside the 'explorer' sheet. */
export const EXPLORER_FRAMES = {
  down: [0, 1],
  up: [2, 3],
  side: [4, 5],
  dodge: 6,
} as const;

export const EXPLORER_FRAME_COUNT = 7;

/** Frame indices inside the 'rigger' sheet: idle, listening to the cable. */
export const RIGGER_FRAME_COUNT = 2;
