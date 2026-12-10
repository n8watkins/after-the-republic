import type { RoomDef } from './types';

/**
 * The enclave camp on the west bank of the river.
 *
 *   x 32-608   camp ground: shelter (top left), crate with the pry bar,
 *              the rigger at the winch, the lift (lower right of the camp)
 *   x 608-704  the river; the broken footbridge reaches a little way out
 *   x 704-928  the far shore with the stranded span, out of reach
 *
 * The slack bridge cable runs from the winch to a post on the far shore.
 */
export const camp: RoomDef = {
  id: 'camp',
  name: 'The camp',
  width: 960,
  height: 544,
  backdrop: 'room.camp.backdrop',
  mood: 'day',
  spawns: [
    { id: 'start', x: 200, y: 248, facing: 'down' },
    { id: 'from-lift', x: 496, y: 384, facing: 'up' },
  ],
  areas: [
    { id: 'ground', kind: 'ground', x: 32, y: 64, w: 576, h: 448 },
    { id: 'path-west', kind: 'path', x: 96, y: 228, w: 448, h: 36 },
    { id: 'path-crate', kind: 'path', x: 236, y: 264, w: 40, h: 84 },
    { id: 'path-lift', kind: 'path', x: 462, y: 264, w: 52, h: 140 },
    { id: 'lift-pad', kind: 'lift-pad', x: 448, y: 404, w: 96, h: 88 },
    { id: 'river', kind: 'river', x: 608, y: 64, w: 96, h: 448 },
    { id: 'footbridge-stub', kind: 'deck', x: 608, y: 212, w: 32, h: 24 },
    { id: 'far-shore', kind: 'far-shore', x: 704, y: 64, w: 224, h: 448 },
    { id: 'cliff-north', kind: 'cliff', x: 0, y: 0, w: 960, h: 64 },
    { id: 'cliff-west', kind: 'cliff', x: 0, y: 64, w: 32, h: 480 },
    { id: 'cliff-east', kind: 'cliff', x: 928, y: 64, w: 32, h: 480 },
    { id: 'cliff-south', kind: 'cliff', x: 32, y: 512, w: 896, h: 32 },
  ],
  colliders: [
    { id: 'cliff-north', kind: 'wall', x: 0, y: 0, w: 960, h: 64 },
    { id: 'cliff-west', kind: 'wall', x: 0, y: 64, w: 32, h: 480 },
    { id: 'cliff-east', kind: 'wall', x: 928, y: 64, w: 32, h: 480 },
    { id: 'cliff-south', kind: 'wall', x: 32, y: 512, w: 896, h: 32 },
    // The river, split around the walkable stub of the broken footbridge.
    { id: 'river-north', kind: 'water', x: 608, y: 64, w: 96, h: 148 },
    { id: 'river-south', kind: 'water', x: 608, y: 236, w: 96, h: 276 },
    // Open water where the footbridge broke, until the span is drawn into place.
    { id: 'river-break', kind: 'water', x: 640, y: 212, w: 64, h: 24, hiddenWhenFlag: 'bridge.fixed' },
    { id: 'shelter', kind: 'prop', x: 104, y: 140, w: 112, h: 36 },
    { id: 'winch', kind: 'prop', x: 512, y: 192, w: 32, h: 12 },
    { id: 'crate', kind: 'prop', x: 238, y: 336, w: 36, h: 12 },
    { id: 'rigger', kind: 'prop', x: 474, y: 222, w: 16, h: 8 },
    { id: 'bench', kind: 'prop', x: 418, y: 212, w: 36, h: 8 },
  ],
  zones: [
    { id: 'camp.rigger', x: 392, y: 150, w: 210, h: 150 },
    // Across the fixed bridge: the end card (once per save).
    { id: 'camp.far-shore', x: 716, y: 64, w: 212, h: 448, shownWhenFlag: 'bridge.fixed' },
  ],
  // The span and the bridge cable are drawn and moved by CampWorks
  // (src/scenes/CampWorks.ts): stranded, hauled into place, or in place.
  props: [
    { id: 'shelter', art: 'prop.shelter', x: 160, y: 178, layer: 'standing' },
    { id: 'footbridge', art: 'prop.footbridge', x: 600, y: 240, layer: 'floor' },
    { id: 'lift', art: 'prop.lift', x: 496, y: 492, layer: 'floor' },
    { id: 'far-post', art: 'prop.anchor', x: 760, y: 204, layer: 'standing' },
    { id: 'winch', art: 'prop.winch', x: 528, y: 205, layer: 'standing' },
    // Salvage: the empty mounting bracket the spool hauled from.
    {
      id: 'winch-bracket',
      art: 'prop.winch-bracket',
      x: 528,
      y: 206,
      layer: 'standing',
      shownWhenFlag: ['outcome:salvage', 'bridge.fixed'],
    },
    // Alliance: the line from below comes up through a sheave in the ground.
    { id: 'sheave', art: 'prop.sheave', x: 574, y: 280, layer: 'floor', shownWhenFlag: 'outcome:alliance' },
    { id: 'crate', art: 'prop.crate', x: 256, y: 348, layer: 'standing' },
    {
      id: 'pry-bar',
      art: 'item.pry-bar',
      x: 256,
      y: 349,
      layer: 'standing',
      hiddenWhenFlag: 'taken:camp.pry-bar',
    },
    { id: 'rigger', art: 'rigger', x: 482, y: 230, layer: 'standing', animate: true, shadow: true },
    // The rigger's bench: tools, a coil of line, and the keepsake once it is home.
    { id: 'bench', art: 'prop.bench', x: 436, y: 220, layer: 'standing' },
    { id: 'keepsake', art: 'item.tooth', x: 442, y: 205, layer: 'standing', shownWhenFlag: 'keepsake.home' },
  ],
  interactables: [
    {
      id: 'camp.pry-bar',
      kind: 'pickup',
      x: 256,
      y: 360,
      radius: 30,
      prompt: 'Take the pry bar',
      itemId: 'pry-bar',
      takenFlag: 'taken:camp.pry-bar',
      hiddenWhenFlag: 'taken:camp.pry-bar',
    },
    { id: 'camp.rigger', kind: 'talk', x: 482, y: 244, radius: 34, prompt: 'Talk', conversation: 'rigger' },
    {
      id: 'camp.winch',
      kind: 'action',
      action: 'mount-spool',
      x: 528,
      y: 224,
      radius: 24,
      prompt: 'Mount the spool on the winch',
      shownWhenFlag: ['outcome:salvage', 'has:spool'],
      hiddenWhenFlag: 'bridge.fixed',
    },
    {
      id: 'camp.lift',
      kind: 'lift',
      x: 496,
      y: 448,
      radius: 36,
      prompt: 'Ride the lift down',
      to: { room: 'gallery', spawn: 'from-lift' },
    },
  ],
  cables: [],
  anchors: [],
};
