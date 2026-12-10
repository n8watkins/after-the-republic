import type { Collider, RoomDef } from './types';

/**
 * The far bank, through the dark doorway beyond the gallery's water. Four
 * ledges and three gaps, west to east, ending at a lip over the winding hall:
 *
 *   x 32-256     ledge A: the doorway back to the gallery (south wall)
 *   x 256-352    gap 1: a flooded cut
 *   x 352-512    ledge B
 *   x 512-608    gap 2: a drop, nothing below
 *   x 608-768    ledge C
 *   x 768-880    gap 3: water with the turning boom (src/core/sweep.ts)
 *   x 880-1056   ledge D: the overlook, the keepsake
 *   x 1056-1120  the hall: open darkness past the railing
 *
 * Two ways over every gap, both ways:
 * - The explorer's marked anchors (`anchors`): eastbound ones in the north
 *   half of each ledge, westbound ones in the south half, so a shot across
 *   never latches onto the ledge the explorer stands on.
 * - The allied tender's run posts (`runPosts`), along the north wall under
 *   the cable run it travels by. Only its own line latches onto them.
 */
const FLOOR_TOP = 96;
const FLOOR_H = 320;

/**
 * The boom's two piers in gap 3 (cover: they stop a spool). Between them is
 * only the circle the boom sweeps, so every line across gap 3 meets the boom
 * at some point in its turn, and the crossing is always timed. The tender's
 * run line passes north of them, above the north pier's top (y 150).
 */
export const BOOM_PIER_DEPTH = 76;
const PIER_X = 800;
const PIER_NORTH_Y = 150;
const PIER_SOUTH_Y = 340;

/** An anchor's post: a small solid the spool flies past (ids match the anchor). */
const post = (id: string, x: number, y: number): Collider => ({ id, kind: 'prop', x: x - 5, y: y - 6, w: 10, h: 6 });

const WASH = { room: 'gallery', x: 622, y: 132 } as const;

export const farbank: RoomDef = {
  id: 'farbank',
  name: 'The far bank',
  width: 1120,
  height: 448,
  backdrop: 'room.farbank.backdrop',
  mood: 'deep',
  spawns: [{ id: 'from-gallery', x: 136, y: 380, facing: 'up' }],
  areas: [
    { id: 'ledge-a', kind: 'ledge', x: 32, y: FLOOR_TOP, w: 224, h: FLOOR_H },
    { id: 'gap-1', kind: 'water', x: 256, y: FLOOR_TOP, w: 96, h: FLOOR_H },
    { id: 'ledge-b', kind: 'ledge', x: 352, y: FLOOR_TOP, w: 160, h: FLOOR_H },
    { id: 'gap-2', kind: 'drop', x: 512, y: FLOOR_TOP, w: 96, h: FLOOR_H },
    { id: 'ledge-c', kind: 'ledge', x: 608, y: FLOOR_TOP, w: 160, h: FLOOR_H },
    { id: 'gap-3', kind: 'water', x: 768, y: FLOOR_TOP, w: 112, h: FLOOR_H },
    { id: 'ledge-d', kind: 'ledge', x: 880, y: FLOOR_TOP, w: 176, h: FLOOR_H },
    { id: 'hall', kind: 'hall', x: 1056, y: 0, w: 64, h: 448 },
    { id: 'wall-north', kind: 'wall', x: 0, y: 0, w: 1056, h: FLOOR_TOP },
    { id: 'wall-west', kind: 'wall', x: 0, y: FLOOR_TOP, w: 32, h: 352 },
    { id: 'wall-south', kind: 'wall', x: 32, y: 416, w: 1024, h: 32 },
    { id: 'door-gallery', kind: 'doorway', x: 112, y: 416, w: 48, h: 32 },
  ],
  colliders: [
    { id: 'wall-north', kind: 'wall', x: 0, y: 0, w: 1056, h: FLOOR_TOP },
    { id: 'wall-west', kind: 'wall', x: 0, y: FLOOR_TOP, w: 32, h: 352 },
    { id: 'wall-south', kind: 'wall', x: 32, y: 416, w: 1024, h: 32 },
    { id: 'gap-1', kind: 'water', x: 256, y: FLOOR_TOP, w: 96, h: FLOOR_H },
    { id: 'gap-2', kind: 'drop', x: 512, y: FLOOR_TOP, w: 96, h: FLOOR_H },
    { id: 'gap-3', kind: 'water', x: 768, y: FLOOR_TOP, w: 112, h: FLOOR_H },
    { id: 'hall', kind: 'drop', x: 1056, y: 0, w: 64, h: 448 },
    { id: 'pier-north', kind: 'cover', x: PIER_X, y: PIER_NORTH_Y, w: 48, h: BOOM_PIER_DEPTH },
    { id: 'pier-south', kind: 'cover', x: PIER_X, y: PIER_SOUTH_Y, w: 48, h: BOOM_PIER_DEPTH },
    post('a-east', 200, 330),
    post('b-west', 408, 200),
    post('b-east', 456, 330),
    post('c-west', 664, 200),
    post('c-east', 712, 304),
    post('d-west', 936, 262),
    post('run-a-e', 200, 140),
    post('run-b-w', 408, 140),
    post('run-b-e', 456, 140),
    post('run-c-w', 664, 140),
    post('run-c-e', 712, 140),
    post('run-d-w', 936, 140),
  ],
  zones: [
    // Back through the doorway in the south wall.
    { id: 'farbank.door', x: 112, y: 404, w: 48, h: 12, to: { room: 'gallery', spawn: 'from-far-door' } },
    // The lip over the hall: the overlook, shown once on its own.
    { id: 'farbank.overlook', x: 1024, y: FLOOR_TOP, w: 32, h: FLOOR_H },
  ],
  props: [
    { id: 'a-east', art: 'prop.anchor', x: 200, y: 330, layer: 'standing' },
    { id: 'b-west', art: 'prop.anchor', x: 408, y: 200, layer: 'standing' },
    { id: 'b-east', art: 'prop.anchor', x: 456, y: 330, layer: 'standing' },
    { id: 'c-west', art: 'prop.anchor', x: 664, y: 200, layer: 'standing' },
    { id: 'c-east', art: 'prop.anchor', x: 712, y: 304, layer: 'standing' },
    { id: 'd-west', art: 'prop.anchor', x: 936, y: 262, layer: 'standing' },
    { id: 'run-a-e', art: 'prop.run-post', x: 200, y: 140, layer: 'standing' },
    { id: 'run-b-w', art: 'prop.run-post', x: 408, y: 140, layer: 'standing' },
    { id: 'run-b-e', art: 'prop.run-post', x: 456, y: 140, layer: 'standing' },
    { id: 'run-c-w', art: 'prop.run-post', x: 664, y: 140, layer: 'standing' },
    { id: 'run-c-e', art: 'prop.run-post', x: 712, y: 140, layer: 'standing' },
    { id: 'run-d-w', art: 'prop.run-post', x: 936, y: 140, layer: 'standing' },
    { id: 'railing', art: 'prop.railing', x: 1056, y: 416, layer: 'standing' },
    { id: 'pier-north', art: 'prop.boom-pier', x: PIER_X + 24, y: PIER_NORTH_Y + BOOM_PIER_DEPTH + 10, layer: 'standing' },
    { id: 'pier-south', art: 'prop.boom-pier', x: PIER_X + 24, y: PIER_SOUTH_Y + BOOM_PIER_DEPTH + 10, layer: 'standing' },
    // The keepsake: the worn tooth the new one replaced, by the lip.
    { id: 'tooth', art: 'item.tooth', x: 1010, y: 346, layer: 'standing', hiddenWhenFlag: 'taken:farbank.tooth', shadow: true },
  ],
  interactables: [
    {
      id: 'farbank.tooth',
      kind: 'pickup',
      x: 1010,
      y: 350,
      radius: 26,
      prompt: 'Pick up the worn tooth',
      itemId: 'tooth',
      takenFlag: 'taken:farbank.tooth',
      hiddenWhenFlag: 'taken:farbank.tooth',
    },
    {
      id: 'farbank.look',
      kind: 'action',
      action: 'overlook',
      x: 1036,
      y: 220,
      radius: 30,
      prompt: 'Look out over the hall',
      shownWhenFlag: 'overlook.seen',
    },
    // The allied tender's lifts: one each way over each gap.
    ...(
      [
        ['a-east', 1, 216, 'run-b-w', 'Ask for a lift across'],
        ['b-west', 1, 392, 'run-a-e', 'Ask for a lift back'],
        ['b-east', 2, 472, 'run-c-w', 'Ask for a lift across'],
        ['c-west', 2, 648, 'run-b-e', 'Ask for a lift back'],
        ['c-east', 3, 728, 'run-d-w', 'Ask for a lift across'],
        ['d-west', 3, 920, 'run-c-e', 'Ask for a lift back'],
      ] as const
    ).map(([side, gap, x, runPost, prompt]) => ({
      id: `farbank.carry.${side}`,
      kind: 'carry' as const,
      gap,
      x,
      y: 154,
      radius: 26,
      prompt,
      station: { x, y: 140 },
      post: runPost,
      shownWhenFlag: 'outcome:alliance',
    })),
  ],
  cables: [],
  anchors: [
    { id: 'a-east', x: 200, y: 330 },
    { id: 'b-west', x: 408, y: 200 },
    { id: 'b-east', x: 456, y: 330 },
    { id: 'c-west', x: 664, y: 200 },
    { id: 'c-east', x: 712, y: 304 },
    { id: 'd-west', x: 936, y: 262 },
  ],
  runPosts: [
    { id: 'run-a-e', x: 200, y: 140 },
    { id: 'run-b-w', x: 408, y: 140 },
    { id: 'run-b-e', x: 456, y: 140 },
    { id: 'run-c-w', x: 664, y: 140 },
    { id: 'run-c-e', x: 712, y: 140 },
    { id: 'run-d-w', x: 936, y: 140 },
  ],
  // The water under the gaps runs out through the gallery's culvert: a body
  // that cannot be reached here comes ashore on the gallery's near bank.
  regions: [
    { id: 'ledge-a', reach: 'road', x: 32, y: FLOOR_TOP, w: 224, h: FLOOR_H, washTo: WASH, place: 'on the far bank, by the doorway' },
    { id: 'ledge-b', reach: 'lift', x: 352, y: FLOOR_TOP, w: 160, h: FLOOR_H, washTo: WASH, place: 'on the far bank, past the first gap' },
    { id: 'ledge-c', reach: 'lift', x: 608, y: FLOOR_TOP, w: 160, h: FLOOR_H, washTo: WASH, place: 'on the far bank, before the boom' },
    // The lip (the overlook's zone) is named on its own; the rest of the ledge lies past the boom.
    { id: 'lip-d', reach: 'lift', x: 1024, y: FLOOR_TOP, w: 32, h: FLOOR_H, washTo: WASH, place: 'at the overlook' },
    { id: 'ledge-d', reach: 'lift', x: 880, y: FLOOR_TOP, w: 144, h: FLOOR_H, washTo: WASH, place: 'on the far bank, past the boom' },
  ],
};
