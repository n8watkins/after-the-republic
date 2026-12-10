import Phaser from 'phaser';
import { commitDeath, dismissDeathCard, lastBody } from '../core/death';
import { getItemDef } from '../core/items';
import type { RoomId } from '../core/rooms/types';
import { FAR_FLAGS, hasFlag } from '../core/state';
import type { GameSession } from '../game/session';
import type { DeathCardInfo } from '../ui/deathCard';
import type { ExplorerView } from './views/explorerView';

/** The quiet beat before the card: they fall, the room holds, then goes dark. */
const BEAT = { fallMs: 900, fadeMs: 1600 } as const;

/** The card for the body that fell last. */
function cardInfo(session: GameSession): DeathCardInfo | null {
  const state = session.store.get();
  const body = lastBody(state);
  if (!body) return null;
  return {
    name: body.name,
    place: body.place,
    washed: body.washed,
    items: body.items.map((i) => getItemDef(i.defId)?.name ?? i.defId),
    successor: state.explorer.name,
  };
}

/**
 * The death card is read: it is no longer due (saved), the HUD shows the
 * successor, and the rigger greets them at camp.
 */
function closeCard(session: GameSession, then: () => void): void {
  session.store.update((s) => dismissDeathCard(s));
  session.save();
  session.freezeHud(false);
  then();
  session.emit('event:successor.arrived');
}

/** A reload while the death card was due shows it again, over the successor at camp. */
export function resumeDeathCard(session: GameSession): void {
  if (!hasFlag(session.store.get(), FAR_FLAGS.deathCardDue)) return;
  const info = cardInfo(session);
  if (!info) {
    session.store.update((s) => dismissDeathCard(s));
    session.save();
    return;
  }
  session.showDeathCard(info, () => closeCard(session, () => {}));
}

/**
 * The explorer has fallen at zero health. The world moves on at once, as one
 * saved step (a body holding what was theirs, the successor at camp, the card
 * due), so a reload at any moment of the beat never loses or duplicates a
 * thing. On screen: they lie down, the room goes quiet and dark, and the card
 * names them. Then the scene restarts at camp with the successor.
 */
export function runDeathBeat(
  scene: Phaser.Scene,
  session: GameSession,
  view: ExplorerView,
  at: { roomId: RoomId; x: number; y: number },
): void {
  session.transitioning = true;
  session.freezeHud(true);
  session.cutVoice();
  session.prompt = null;
  session.hud.setPrompt(null);
  session.store.update((s) => {
    commitDeath(s, at);
  });
  session.save();

  view.fall();
  session.sfx.play('wreck', 0.4);
  const cam = scene.cameras.main;
  scene.time.delayedCall(BEAT.fallMs, () => {
    cam.fadeOut(BEAT.fadeMs, 4, 8, 10);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const info = cardInfo(session);
      if (!info) {
        closeCard(session, () => scene.scene.restart());
        return;
      }
      session.showDeathCard(info, () => closeCard(session, () => scene.scene.restart()));
    });
  });
}
