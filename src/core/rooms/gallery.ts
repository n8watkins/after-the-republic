import type { RoomDef } from './types';

/**
 * The gallery under the enclave. Laid out for the whole demo, not only step 1:
 *
 *   x 32-640   near bank: lift (bottom left), counterweight alcove (top),
 *              pier for cover (middle), tender bay (right, by the water)
 *   x 640-736  black water channel; the slab lane is where the tender's
 *              "road" will sit
 *   x 736-928  far bank: visible, out of reach, anchors and a dark doorway
 *
 * Floor units are 32 px. Walls are 96 px deep at the top: 72 px of wall top
 * and a 24 px front face, so the player's head can overlap the face.
 */
export const gallery: RoomDef = {
  id: 'gallery',
  name: 'The gallery',
  width: 960,
  height: 544,
  backdrop: 'room.gallery.backdrop',
  mood: 'deep',
  spawns: [
    { id: 'from-lift', x: 112, y: 392, facing: 'right' },
    { id: 'from-far-door', x: 832, y: 132, facing: 'down' },
  ],
  areas: [
    { id: 'near-bank', kind: 'floor', x: 32, y: 96, w: 608, h: 416 },
    { id: 'alcove', kind: 'alcove', x: 256, y: 32, w: 96, h: 64 },
    { id: 'tender-bay', kind: 'tender-bay', x: 480, y: 168, w: 144, h: 120 },
    { id: 'lift-pad', kind: 'lift-pad', x: 64, y: 408, w: 96, h: 88 },
    { id: 'channel', kind: 'water', x: 640, y: 96, w: 96, h: 416 },
    { id: 'slab-lane', kind: 'slab-lane', x: 640, y: 212, w: 96, h: 36 },
    { id: 'far-bank', kind: 'far-bank', x: 736, y: 96, w: 192, h: 416 },
    { id: 'wall-top-west', kind: 'wall', x: 0, y: 0, w: 256, h: 96 },
    { id: 'wall-alcove-back', kind: 'wall', x: 256, y: 0, w: 96, h: 32 },
    { id: 'wall-top-east', kind: 'wall', x: 352, y: 0, w: 608, h: 96 },
    { id: 'wall-west', kind: 'wall', x: 0, y: 96, w: 32, h: 448 },
    { id: 'wall-east', kind: 'wall', x: 928, y: 96, w: 32, h: 448 },
    { id: 'wall-south', kind: 'wall', x: 32, y: 512, w: 896, h: 32 },
    { id: 'culvert', kind: 'doorway', x: 652, y: 70, w: 72, h: 26 },
    { id: 'far-door', kind: 'doorway', x: 808, y: 52, w: 48, h: 44 },
  ],
  colliders: [
    { id: 'wall-top-west', kind: 'wall', x: 0, y: 0, w: 256, h: 96 },
    { id: 'wall-alcove-back', kind: 'wall', x: 256, y: 0, w: 96, h: 32 },
    { id: 'wall-top-east', kind: 'wall', x: 352, y: 0, w: 608, h: 96 },
    { id: 'wall-west', kind: 'wall', x: 0, y: 96, w: 32, h: 448 },
    { id: 'wall-east', kind: 'wall', x: 928, y: 96, w: 32, h: 448 },
    { id: 'wall-south', kind: 'wall', x: 32, y: 512, w: 896, h: 32 },
    { id: 'channel', kind: 'water', x: 640, y: 96, w: 96, h: 416 },
    { id: 'pier', kind: 'cover', x: 426, y: 312, w: 44, h: 24 },
    { id: 'counterweight', kind: 'prop', x: 282, y: 60, w: 44, h: 24 },
    // Anchor posts. Ids match the anchors below; the spool flies past them.
    { id: 'far-anchor-1', kind: 'prop', x: 779, y: 230, w: 10, h: 6 },
    { id: 'far-anchor-2', kind: 'prop', x: 863, y: 406, w: 10, h: 6 },
    { id: 'near-anchor-north', kind: 'prop', x: 599, y: 134, w: 10, h: 6 },
    { id: 'near-anchor-south', kind: 'prop', x: 599, y: 446, w: 10, h: 6 },
  ],
  zones: [
    { id: 'gallery.water-edge', x: 560, y: 96, w: 80, h: 416 },
    // The dark doorway on the far bank: through to the far bank's ledges.
    { id: 'gallery.far-door', x: 812, y: 96, w: 40, h: 14, to: { room: 'farbank', spawn: 'from-gallery' } },
  ],
  // The far bank is reached only across the slab: while the tender holds it,
  // or for good after the alliance. After the salvage only the spool crosses.
  regions: [
    {
      id: 'far-bank',
      reach: 'road',
      x: 736,
      y: 96,
      w: 192,
      h: 416,
      washTo: { room: 'gallery', x: 622 },
      place: "on the gallery's far bank",
    },
  ],
  props: [
    { id: 'lift', art: 'prop.lift', x: 112, y: 496, layer: 'floor' },
    { id: 'pier', art: 'prop.pier', x: 448, y: 336, layer: 'standing' },
    // The counterweight, its pin and its cable are drawn and moved by RigView
    // (src/scenes/views/rigView.ts) at RIG.counterweight.
    { id: 'far-anchor-1', art: 'prop.anchor', x: 784, y: 236, layer: 'standing' },
    { id: 'far-anchor-2', art: 'prop.anchor', x: 868, y: 412, layer: 'standing' },
    { id: 'near-anchor-north', art: 'prop.anchor', x: 604, y: 140, layer: 'standing' },
    { id: 'near-anchor-south', art: 'prop.anchor', x: 604, y: 452, layer: 'standing' },
    // Where the tender stood: its spool, once it has been defeated.
    {
      id: 'dropped-spool',
      art: 'item.spool',
      x: 536,
      y: 276,
      layer: 'standing',
      shownWhenFlag: 'tender.defeated',
      hiddenWhenFlag: 'taken:gallery.spool',
      shadow: true,
    },
  ],
  interactables: [
    {
      id: 'gallery.lift',
      kind: 'lift',
      x: 112,
      y: 452,
      radius: 36,
      prompt: 'Ride the lift up',
      to: { room: 'camp', spawn: 'from-lift' },
    },
    {
      // No name until it is in hand: the player has only seen it work.
      id: 'gallery.spool',
      kind: 'pickup',
      x: 536,
      y: 276,
      radius: 30,
      prompt: 'Pick it up',
      itemId: 'spool',
      takenFlag: 'taken:gallery.spool',
      shownWhenFlag: 'tender.defeated',
      hiddenWhenFlag: 'taken:gallery.spool',
    },
    {
      // Offered only while the tender is calm (TenderEncounter decides).
      id: 'gallery.tender',
      kind: 'talk',
      x: 548,
      y: 272,
      radius: 56,
      prompt: 'Talk',
      conversation: 'tender',
      hiddenWhenFlag: 'tender.defeated',
    },
    {
      // During the slack interval the same spot offers "Pull the pin".
      id: 'gallery.pin',
      kind: 'inspect',
      x: 332,
      y: 104,
      radius: 24,
      prompt: 'Inspect the pin',
      conversation: 'note.pin',
      setsFlag: 'inspected:counterweight',
      hiddenWhenFlag: 'outcome:alliance',
    },
  ],
  cables: [],
  // Two on each bank, so the channel can always be crossed both ways.
  anchors: [
    { id: 'far-anchor-1', x: 784, y: 236 },
    { id: 'far-anchor-2', x: 868, y: 412 },
    { id: 'near-anchor-north', x: 604, y: 140 },
    { id: 'near-anchor-south', x: 604, y: 452 },
  ],
};
