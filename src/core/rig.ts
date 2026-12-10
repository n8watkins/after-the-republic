import type { Vec } from './geometry';

/**
 * The gallery's rigging around the tender, in room pixels: the jammed
 * counterweight in the alcove, the cable that runs from it to the tender's
 * arch, and where that cable goes once the counterweight holds the slab.
 * The tender's rules (tender.ts) do not need these; the encounter and its
 * view do.
 */
export const RIG = {
  /** Counterweight art anchor (bottom-center) in the alcove. */
  counterweight: { x: 304, y: 84 },
  /** How far it drops once freed and takes the load. */
  drop: 10,
  /** The interactable at the pin (gallery data). */
  pinId: 'gallery.pin',
  /** Where the pulled pin comes to rest on the alcove floor. */
  pinRest: { x: 340, y: 94 },
  /** Pulley at the top of the alcove, above the counterweight. */
  alcovePulley: { x: 304, y: 22 },
  /** Pulley on the wall edge above the tender's bay. */
  bayPulley: { x: 546, y: 66 },
  /** Pulley on the wall edge above the channel, over the slab's eye. */
  channelPulley: { x: 688, y: 66 },
  /** The surface cable comes down the wall to the tender's ring here. */
  surfaceTop: { x: 592, y: 0 },
} as const satisfies Record<string, Vec | number | string>;
