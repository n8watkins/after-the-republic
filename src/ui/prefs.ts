import type { SaveStorage } from '../core/save';

/**
 * Player preferences, kept apart from the game save: starting a new game
 * never resets them, and a damaged save never loses them.
 */
export const PREFS_KEY = 'after-the-republic.prefs';

export interface Prefs {
  sound: boolean;
}

export const DEFAULT_PREFS: Prefs = { sound: true };

export function loadPrefs(storage: SaveStorage | null): Prefs {
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PREFS_KEY) ?? 'null');
    if (typeof parsed === 'object' && parsed !== null && typeof (parsed as Prefs).sound === 'boolean') {
      return { sound: (parsed as Prefs).sound };
    }
  } catch {
    /* Unreadable preferences fall back to the defaults. */
  }
  return { ...DEFAULT_PREFS };
}

export function savePrefs(storage: SaveStorage | null, prefs: Prefs): void {
  if (!storage) return;
  try {
    storage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* Blocked or full: the choice holds for this visit only. */
  }
}
