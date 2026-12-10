/**
 * Ceramic Depths palette (ART_DIRECTION.md). The six named colors are the
 * treatment's; the shades below them are derived mixes used only by the
 * code-drawn placeholders, so swapped-in art is free to ignore them.
 */
export const PALETTE = {
  ink: '#16242B',
  slate: '#334B55',
  seaGlass: '#76A9A1',
  porcelain: '#CDD8CB',
  ochre: '#CB944F',
  coral: '#F57560',
} as const;

export const SHADES = {
  abyss: '#0A1317',
  inkDeep: '#101B21',
  inkLift: '#1D2F37',
  slateDeep: '#2A3F48',
  slateLift: '#3D5863',
  iron: '#24413F',
  ironLift: '#2F5450',
  seaGlassDeep: '#4F7F78',
  porcelainShade: '#A9B8AC',
  porcelainBright: '#E6EEE3',
  ochreDeep: '#93652F',
  ochreShade: '#AE7A3D',
  ochreLight: '#E2B675',
  coralDeep: '#B9483A',
  moss: '#56706A',
  mossDeep: '#465E58',
  mossLift: '#678279',
  river: '#24505A',
  riverDeep: '#1B3D46',
  timber: '#7A5A3A',
  timberDeep: '#5A4129',
  timberLift: '#94714B',
  skin: '#B88A68',
  skinShade: '#93684C',
  dirt: '#6E6A55',
  dirtDeep: '#5C5947',
  dirtLift: '#807B63',
} as const;

export type ColorName = keyof typeof PALETTE | keyof typeof SHADES;

export function color(name: ColorName): string {
  return name in PALETTE ? PALETTE[name as keyof typeof PALETTE] : SHADES[name as keyof typeof SHADES];
}

/** '#RRGGBB' to 0xRRGGBB for engine APIs. */
export function hexToInt(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}
