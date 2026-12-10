import { CHARACTER_FRAME, type ArtId } from '../core/artIds';
import { ROOMS } from '../core/rooms';
import { drawRoomBackdrop } from './draw/backdrops';
import { drawExplorerSheet, drawRiggerSheet, drawShadow } from './draw/characters';
import {
  drawAnchor,
  drawCounterweight,
  drawCrate,
  drawDust,
  drawFootbridge,
  drawLift,
  drawPier,
  drawPryBar,
  drawShelter,
  drawSpan,
  drawSwing,
  drawWaterShimmer,
  drawWinch,
} from './draw/props';
import { drawSlab, drawSpark, drawSpool, drawTenderArch, drawTenderBody, drawTenderHorn, drawTenderLeg } from './draw/tender';
import type { PixelCanvas } from './pixels';

/** Frame grid for sheets; absent for single images. */
export interface FrameGrid {
  w: number;
  h: number;
}

export type ArtSource =
  /** Drawn in code at boot (the current placeholders). */
  | { kind: 'code'; draw: () => PixelCanvas }
  /** A file under public/, as a path relative to the site root, e.g. 'art/explorer.png'. */
  | { kind: 'image'; url: string };

export interface ArtEntry {
  source: ArtSource;
  /** Set for sprite sheets; frames are read left to right. */
  frames?: FrameGrid;
  /** Default anchor as a fraction of the frame: (0.5, 1) is bottom-center at the feet. */
  origin: { x: number; y: number };
}

const feet = { x: 0.5, y: 1 } as const;
const center = { x: 0.5, y: 0.5 } as const;
const topLeft = { x: 0, y: 0 } as const;
const code = (draw: () => PixelCanvas): ArtSource => ({ kind: 'code', draw });

/**
 * The art registry. To replace a placeholder with real art, change its
 * source to { kind: 'image', url: 'art/<file>.png' } and keep the frame grid
 * and origin (or update them to match the image). Nothing else changes.
 */
export const ART: Readonly<Record<ArtId, ArtEntry>> = {
  explorer: { source: code(drawExplorerSheet), frames: CHARACTER_FRAME, origin: feet },
  rigger: { source: code(drawRiggerSheet), frames: CHARACTER_FRAME, origin: feet },
  shadow: { source: code(drawShadow), origin: center },
  'item.pry-bar': { source: code(drawPryBar), origin: feet },
  'item.spool': { source: code(drawSpool), origin: center },
  'tender.body': { source: code(drawTenderBody), origin: feet },
  'tender.arch': { source: code(drawTenderArch), origin: feet },
  /** Hip at the top, so a leg swings from it. */
  'tender.leg': { source: code(drawTenderLeg), origin: { x: 0.5, y: 0.1 } },
  /** Pivot at the narrow end, so the horn turns toward what it hears. */
  'tender.horn': { source: code(drawTenderHorn), origin: { x: 0.08, y: 0.5 } },
  'prop.slab': { source: code(drawSlab), origin: topLeft },
  'fx.spark': { source: code(drawSpark), origin: center },
  'fx.swing': { source: code(drawSwing), origin: center },
  'fx.dust': { source: code(drawDust), origin: center },
  'fx.water-shimmer': { source: code(drawWaterShimmer), origin: topLeft },
  'prop.lift': { source: code(drawLift), origin: feet },
  'prop.pier': { source: code(drawPier), origin: feet },
  'prop.counterweight': { source: code(drawCounterweight), origin: feet },
  'prop.anchor': { source: code(drawAnchor), origin: feet },
  'prop.winch': { source: code(drawWinch), origin: feet },
  'prop.shelter': { source: code(drawShelter), origin: feet },
  'prop.crate': { source: code(drawCrate), origin: feet },
  'prop.span': { source: code(drawSpan), origin: feet },
  'prop.footbridge': { source: code(drawFootbridge), origin: feet },
  'room.camp.backdrop': { source: code(() => drawRoomBackdrop(ROOMS.camp)), origin: topLeft },
  'room.gallery.backdrop': { source: code(() => drawRoomBackdrop(ROOMS.gallery)), origin: topLeft },
};

export function artEntry(id: ArtId): ArtEntry {
  return ART[id];
}
