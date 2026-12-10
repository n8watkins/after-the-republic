import type { ArtId } from './artIds';

/** What an item is. Definitions never change at runtime and are never saved. */
export interface ItemDef {
  id: string;
  name: string;
  kind: 'weapon' | 'tool' | 'keepsake';
  art: ArtId;
  /** At most one instance may exist in the world (pry bar, spool). */
  unique: boolean;
  /** Shown with the item's name when it is first picked up. */
  help?: string;
}

/** One specific item the explorer carries. Saved in world state. */
export interface ItemInstance {
  uid: string;
  defId: string;
}

export const ITEMS = {
  'pry-bar': {
    id: 'pry-bar',
    name: 'Pry bar',
    kind: 'weapon',
    art: 'item.pry-bar',
    unique: true,
  },
  spool: {
    id: 'spool',
    name: 'Magnetic spool',
    kind: 'tool',
    art: 'item.spool',
    unique: true,
    help: 'Right click to fire it at a marked anchor.',
  },
  /** The keepsake: the worn tooth the fresh one replaced, left on the overlook ledge. */
  tooth: {
    id: 'tooth',
    name: 'Worn gear tooth',
    kind: 'keepsake',
    art: 'item.tooth',
    unique: true,
    help: 'The one the new tooth replaced. Worth showing the rigger.',
  },
} as const satisfies Record<string, ItemDef>;

export type ItemId = keyof typeof ITEMS;

export function getItemDef(id: string): ItemDef | undefined {
  return Object.hasOwn(ITEMS, id) ? ITEMS[id as ItemId] : undefined;
}
