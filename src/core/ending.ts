import { FAR_FLAGS, LOOP_FLAGS, hasFlag, hasItem, type Outcome, type WorldState } from './state';

/**
 * The camp after: the bridge drawn into place, once, and the end card, once.
 * Each is saved as one complete step by the caller (one update, one save).
 */

/** Salvage: at the winch with the spool in hand, before the bridge is fixed. */
export function canMountSpool(state: Readonly<WorldState>): boolean {
  return state.outcome === 'salvage' && hasItem(state, 'spool') && !hasFlag(state, LOOP_FLAGS.bridgeFixed);
}

/** Alliance: the bridge is drawn into place from below as soon as the explorer is back at camp. */
export function bridgeDueOnArrival(state: Readonly<WorldState>): boolean {
  return state.outcome === 'alliance' && !hasFlag(state, LOOP_FLAGS.bridgeFixed);
}

/**
 * Fix the bridge. Exactly once per save, and only when something can pull it:
 * the spool on the winch (salvage) or the tender from below (alliance).
 * The spool stays in the explorer's inventory throughout, so nothing can be
 * lost or duplicated by a reload in the middle of the sequence.
 */
export function fixBridge(state: WorldState): boolean {
  if (hasFlag(state, LOOP_FLAGS.bridgeFixed)) return false;
  if (!canMountSpool(state) && !bridgeDueOnArrival(state)) return false;
  state.flags[LOOP_FLAGS.bridgeFixed] = true;
  return true;
}

export function endCardDue(state: Readonly<WorldState>): boolean {
  return hasFlag(state, LOOP_FLAGS.bridgeFixed) && !hasFlag(state, LOOP_FLAGS.endCardSeen);
}

/** The end card is shown once per save. Returns false if it was already seen. */
export function markEndCardSeen(state: WorldState): boolean {
  if (!endCardDue(state)) return false;
  state.flags[LOOP_FLAGS.endCardSeen] = true;
  return true;
}

/**
 * The keepsake comes home: carried into camp, it goes onto the rigger's bench,
 * once. One step (the caller saves it): out of the inventory and on the bench
 * together, so a reload can neither lose it nor show it twice.
 */
export function deliverKeepsake(state: WorldState): boolean {
  if (state.roomId !== 'camp' || hasFlag(state, FAR_FLAGS.keepsakeHome) || !hasItem(state, 'tooth')) return false;
  state.inventory = state.inventory.filter((i) => i.defId !== 'tooth');
  state.flags[FAR_FLAGS.keepsakeHome] = true;
  return true;
}

/** The end card's line about the keepsake, if it was brought home before the card. */
export function keepsakeLine(state: Readonly<WorldState>): string | null {
  return hasFlag(state, FAR_FLAGS.keepsakeHome) ? "The worn gear tooth from the far bank sits on the rigger's bench." : null;
}

/** Which way it went, in one line, for the end card. */
export function endingLine(outcome: Outcome): string {
  switch (outcome) {
    case 'salvage':
      return 'You took the spool. The winch hauled the bridge home, and the road below sank.';
    case 'alliance':
      return 'You freed the counterweight. The tender pulls the bridge from below.';
    case 'none':
      return 'The bridge is in place.';
  }
}
