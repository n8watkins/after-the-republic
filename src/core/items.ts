import type { ArtId } from './artIds';

/** What an item is. Definitions never change at runtime and are never saved. */
export interface ItemDef {
  id: string;
  name: string;
  kind: 'weapon' | 'tool' | 'keepsake';
  art: ArtId;
  /** At most one instance may exist in the world (pry bar, spool). */
  unique: boolean;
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
} as const satisfies Record<string, ItemDef>;

export type ItemId = keyof typeof ITEMS;

export function getItemDef(id: string): ItemDef | undefined {
  return Object.hasOwn(ITEMS, id) ? ITEMS[id as ItemId] : undefined;
}
