import Phaser from 'phaser';
import './style.css';
import { PALETTE } from './core/palette';
import { computeViewport } from './core/viewport';
import { installDebugHook } from './game/debugHook';
import { GameSession, browserStorage } from './game/session';
import { BootScene } from './scenes/BootScene';
import { RoomScene } from './scenes/RoomScene';

const gameRoot = document.getElementById('game');
const hudRoot = document.getElementById('hud');
if (!gameRoot || !hudRoot) throw new Error('index.html is missing #game or #hud');

// The game opens on the title screen. Two query parameters skip it, for tests
// and demo recordings (documented in e2e/helpers.ts):
//   ?new   starts a fresh game without reading the save, straight into play
//   ?skip  continues the save (or starts fresh if there is none), straight into play
const params = new URLSearchParams(window.location.search);
const fresh = params.has('new');
const skipTitle = fresh || params.has('skip');
const session = new GameSession(hudRoot, browserStorage(), { fresh, skipTitle });

const viewport = () => computeViewport(window.innerWidth, window.innerHeight, window.devicePixelRatio);
session.viewport = viewport();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: gameRoot,
  backgroundColor: PALETTE.ink,
  pixelArt: true,
  roundPixels: true,
  banner: false,
  // Voice and effects use WebAudio directly (src/audio); Phaser's audio stays off.
  audio: { noAudio: true },
  scale: {
    mode: Phaser.Scale.NONE,
    width: session.viewport.width,
    height: session.viewport.height,
    zoom: session.viewport.cssZoom,
    autoRound: false,
  },
  scene: [new BootScene(), new RoomScene(session)],
});

const hook = installDebugHook(session, game);

function fit(): void {
  const v = viewport();
  session.viewport = v;
  game.scale.resize(v.width, v.height);
  game.scale.setZoom(v.cssZoom);
}
window.addEventListener('resize', fit);

game.events.once(Phaser.Core.Events.READY, () => {
  fit();
  const room = game.scene.getScene('room');
  room.events.once(Phaser.Scenes.Events.CREATE, () => {
    hook.ready = true;
  });
});
