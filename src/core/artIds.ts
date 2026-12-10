import type { CloakId } from './identity';

/**
 * Every visual in the game is requested by one of these IDs. The art registry
 * (src/art/registry.ts) maps each ID to either a code-drawn placeholder or an
 * image file; game code never knows which.
 */
export const ART_IDS = [
  /** The explorer sheet, one per cloak (src/core/identity.ts); 'explorer' is ochre. */
  'explorer',
  'explorer.madder',
  'explorer.sea',
  'explorer.slate',
  'explorer.linen',
  'rigger',
  'shadow',
  'item.pry-bar',
  /** The spool: on the tender's flank, in flight, dropped, and in the explorer's hands. */
  'item.spool',
  /** The keepsake: a worn ceramic gear tooth. */
  'item.tooth',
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
  /** A fallen explorer's marker: a stake with a strip of cloth. */
  'prop.marker',
  /** The rigger's bench at camp, where the keepsake ends up. */
  'prop.bench',
  /** The far bank's turning boom: its hub in the water. */
  'prop.capstan',
  /** The stone piers either side of the boom (they stop lines that would go round it). */
  'prop.boom-pier',
  /** The tender's run posts on the far bank (its own anchors, not the explorer's). */
  'prop.run-post',
  /** The railing at the overlook's lip. */
  'prop.railing',
  'room.camp.backdrop',
  'room.gallery.backdrop',
  'room.farbank.backdrop',
  /** The overlook: one wide illustration of the winding hall, 640x360. */
  'illustration.overlook',
  /** Speaking portraits, 64x64, shown large in the conversation panel. */
  'portrait.tender.neutral',
  'portrait.tender.attentive',
  'portrait.tender.alarmed',
  'portrait.rigger',
] as const;

export type ArtId = (typeof ART_IDS)[number];

/** Frame size of character sheets. Both code-drawn and image sheets use it. */
export const CHARACTER_FRAME = { w: 24, h: 38 } as const;

/** Frame indices inside the explorer sheets. */
export const EXPLORER_FRAMES = {
  down: [0, 1],
  up: [2, 3],
  side: [4, 5],
  dodge: 6,
  /** Lying still: the death beat, and a body left behind. */
  fallen: 7,
} as const;

export const EXPLORER_FRAME_COUNT = 8;

/** The explorer sheet for a cloak. */
export function explorerArt(cloak: CloakId): ArtId {
  return cloak === 'ochre' ? 'explorer' : `explorer.${cloak}`;
}

/** Frame indices inside the 'rigger' sheet: idle, listening to the cable. */
export const RIGGER_FRAME_COUNT = 2;
