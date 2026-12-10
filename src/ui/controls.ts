/** The controls, in one place: the title screen and the pause menu both list them. */
export const CONTROLS: readonly { keys: readonly string[]; label: string }[] = [
  { keys: ['W', 'A', 'S', 'D'], label: 'Move' },
  { keys: ['Mouse'], label: 'Aim' },
  { keys: ['Click'], label: 'Swing the pry bar' },
  { keys: ['Right click'], label: 'Fire the spool, once you carry it' },
  { keys: ['Space'], label: 'Dodge' },
  { keys: ['E'], label: 'Interact and talk' },
  { keys: ['Enter'], label: 'Skip a line' },
  { keys: ['Esc'], label: 'Pause or close a conversation' },
];

/** The controls as a definition list (`class="controls-list"`). */
export function controlsListHtml(): string {
  const rows = CONTROLS.map(
    (c) => `<div class="controls-row"><dt>${c.keys.map((k) => `<kbd>${k}</kbd>`).join('')}</dt><dd>${c.label}</dd></div>`,
  ).join('');
  return `<dl class="controls-list">${rows}</dl>`;
}
