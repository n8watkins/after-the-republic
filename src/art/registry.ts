import { CHARACTER_FRAME, type ArtId } from '../core/artIds';
import { ROOMS } from '../core/rooms';
import { drawRoomBackdrop } from './draw/backdrops';
import { drawExplorerSheet, drawRiggerSheet, drawShadow } from './draw/characters';
import { BOOM_PIER_DEPTH } from '../core/rooms/farbank';
import { drawBench, drawBoomPier, drawCapstan, drawMarker, drawRailing, drawRunPost, drawTooth } from './draw/farbank';
import { drawOverlook } from './draw/overlook';
import type { PortraitMood } from '../core/talk/conversation';
import { drawRiggerPortrait, drawTenderPortrait } from './draw/portraits';
import {
  drawAnchor,
  drawCounterweight,
  drawCounterweightRails,
  drawCrate,
  drawDust,
  drawFootbridge,
  drawLift,
  drawPier,
  drawPin,
  drawPryBar,
  drawSheave,
  drawShelter,
  drawSpan,
  drawSwing,
  drawWaterShimmer,
  drawWinch,
  drawWinchBracket,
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
  explorer: { source: code(() => drawExplorerSheet('ochre')), frames: CHARACTER_FRAME, origin: feet },
  'explorer.madder': { source: code(() => drawExplorerSheet('madder')), frames: CHARACTER_FRAME, origin: feet },
  'explorer.sea': { source: code(() => drawExplorerSheet('sea')), frames: CHARACTER_FRAME, origin: feet },
  'explorer.slate': { source: code(() => drawExplorerSheet('slate')), frames: CHARACTER_FRAME, origin: feet },
  'explorer.linen': { source: code(() => drawExplorerSheet('linen')), frames: CHARACTER_FRAME, origin: feet },
  rigger: { source: code(drawRiggerSheet), frames: CHARACTER_FRAME, origin: feet },
  shadow: { source: code(drawShadow), origin: center },
  'item.pry-bar': { source: code(drawPryBar), origin: feet },
  'item.spool': { source: code(drawSpool), origin: center },
  'item.tooth': { source: code(drawTooth), origin: feet },
  'prop.marker': { source: code(drawMarker), origin: feet },
  'prop.bench': { source: code(drawBench), origin: feet },
  'prop.capstan': { source: code(drawCapstan), origin: { x: 0.5, y: 0.87 } },
  'prop.boom-pier': { source: code(() => drawBoomPier(BOOM_PIER_DEPTH)), origin: feet },
  'prop.run-post': { source: code(drawRunPost), origin: feet },
  'prop.railing': { source: code(drawRailing), origin: feet },
  'room.farbank.backdrop': { source: code(() => drawRoomBackdrop(ROOMS.farbank)), origin: topLeft },
  'illustration.overlook': { source: code(drawOverlook), origin: topLeft },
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
  'prop.counterweight-rails': { source: code(drawCounterweightRails), origin: feet },
  'prop.pin': { source: code(drawPin), origin: center },
  'prop.anchor': { source: code(drawAnchor), origin: feet },
  'prop.winch': { source: code(drawWinch), origin: feet },
  'prop.winch-bracket': { source: code(drawWinchBracket), origin: feet },
  'prop.sheave': { source: code(drawSheave), origin: feet },
  'prop.shelter': { source: code(drawShelter), origin: feet },
  'prop.crate': { source: code(drawCrate), origin: feet },
  'prop.span': { source: code(drawSpan), origin: feet },
  'prop.footbridge': { source: code(drawFootbridge), origin: feet },
  'room.camp.backdrop': { source: code(() => drawRoomBackdrop(ROOMS.camp)), origin: topLeft },
  'room.gallery.backdrop': { source: code(() => drawRoomBackdrop(ROOMS.gallery)), origin: topLeft },
  'portrait.tender.neutral': { source: code(() => drawTenderPortrait('neutral')), origin: topLeft },
  'portrait.tender.attentive': { source: code(() => drawTenderPortrait('attentive')), origin: topLeft },
  'portrait.tender.alarmed': { source: code(() => drawTenderPortrait('alarmed')), origin: topLeft },
  'portrait.rigger': { source: code(drawRiggerPortrait), origin: topLeft },
};

/** Portrait art for a speaker and mood (the tender has three; the rigger one). */
export function portraitArt(speaker: 'tender' | 'rigger', mood: PortraitMood = 'neutral'): ArtId {
  return speaker === 'rigger' ? 'portrait.rigger' : `portrait.tender.${mood}`;
}

export function artEntry(id: ArtId): ArtEntry {
  return ART[id];
}
