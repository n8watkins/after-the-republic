/**
 * Who is exploring: a name and a cloak. The first explorer is Ines in ochre;
 * each successor takes the next name from the list and a cloak that is never
 * the same as the one before. Deterministic, so tests and reloads agree.
 */

export const CLOAK_IDS = ['ochre', 'madder', 'sea', 'slate', 'linen'] as const;
export type CloakId = (typeof CLOAK_IDS)[number];

export interface CloakColors {
  /** Mantle base, shade (the side away from the light), light (the lit edge), deep (the hem). */
  base: string;
  shade: string;
  light: string;
  deep: string;
}

/**
 * Dyed cloth of the river enclave. Ochre is the treatment's own; the others
 * are dyes a skilled enclave would have: madder red, sea-glass green, slate
 * blue, undyed linen. Each stays clear of the gallery's floor and water.
 */
export const CLOAKS: Readonly<Record<CloakId, CloakColors>> = {
  ochre: { base: '#CB944F', shade: '#AE7A3D', light: '#E2B675', deep: '#93652F' },
  madder: { base: '#B8604A', shade: '#97493A', light: '#D8836A', deep: '#76372C' },
  sea: { base: '#6FA597', shade: '#57887C', light: '#93C4B6', deep: '#426A61' },
  slate: { base: '#6B88A6', shade: '#566F8A', light: '#8FAAC4', deep: '#42576D' },
  linen: { base: '#C9BE9C', shade: '#A99E7E', light: '#E2D9BC', deep: '#877D61' },
};

export const FIRST_EXPLORER = { name: 'Ines', cloak: 'ochre' } as const satisfies { name: string; cloak: CloakId };

/** Twenty original names for those who come after. */
export const SUCCESSOR_NAMES = [
  'Oren',
  'Tamsin',
  'Halle',
  'Wren',
  'Pell',
  'Asha',
  'Bram',
  'Lio',
  'Maren',
  'Cato',
  'Ysolde',
  'Dov',
  'Neve',
  'Ruel',
  'Sefa',
  'Tobin',
  'Ilka',
  'Corrin',
  'Anouk',
  'Edda',
] as const;

const SUCCESSOR_CLOAKS: readonly CloakId[] = ['madder', 'sea', 'slate', 'linen', 'ochre'];

export function isCloakId(value: unknown): value is CloakId {
  return typeof value === 'string' && (CLOAK_IDS as readonly string[]).includes(value);
}

/**
 * The explorer of a generation (1 is Ines). Past the list, names come round
 * again with a numeral, so every marker still reads differently.
 */
export function explorerFor(generation: number): { name: string; cloak: CloakId } {
  if (generation <= 1) return { ...FIRST_EXPLORER };
  const i = generation - 2;
  const base = SUCCESSOR_NAMES[i % SUCCESSOR_NAMES.length] ?? 'Oren';
  const round = Math.floor(i / SUCCESSOR_NAMES.length);
  const name = round === 0 ? base : `${base} ${ROMAN[Math.min(round, ROMAN.length - 1)]}`;
  const cloak = SUCCESSOR_CLOAKS[i % SUCCESSOR_CLOAKS.length] ?? 'madder';
  return { name, cloak };
}

const ROMAN = ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;
