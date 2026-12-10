# After the Republic — Game PRD v0.1
Date: December 9, 2026 (PT) · Working title · Jam deadline December 18

## Pitch
A 2D action RPG set after an AI-driven disaster. Explore abandoned underground infrastructure, defeat machines, recover their equipment, and return with discoveries that rebuild your settlement. If you die, a new explorer inherits the world you left behind — including your predecessor's remains.

## Goals and creative priorities
1. Exploration first: curiosity, discovery, risk, escape, and returning with something valuable.
2. A distinctive voice showcase: memorable performances integrated into gameplay; not constant exposition.
3. Responsive, immediately fun combat: movement, aim, dodge, readable attacks, melee and ranged builds.
4. Cohesive high-density pixel art, original retro-industrial sci-fi visual identity.
5. Scalable content through reusable rooms, enemies, weapons and encounters.
6. A complete browser game in one week; ship early and reserve time for review.

## Player experience
Start in a small survivor camp. Choose equipment and descend into a nearby underground facility. Explore physically, discover rooms and strange machines, acquire visible enemy equipment, take calculated risks, escape or die, and deliver discoveries home. The settlement visibly improves automatically. A new facility depth or capability becomes accessible. Repeat.

## Signature mechanics
- **Visible salvage:** the actual weapon or module an enemy carries can be obtained after its defeat. Equipment can enable traversal or interaction, not only higher damage. E.g. a cutting tool opens an otherwise sealed passage.
- **Irreplaceable technology:** selected devices have finite charge or wear, cannot be manufactured or repaired, and have discoverable limitations. The player chooses when to spend their power.
- **Risk and escape:** ordinary exits are available throughout an expedition; occasional telegraphed lockdowns, malfunctioning elevators or awakened guardians change the escape route. Never require unavoidable random death. Let retreat be a valid tactic.
- **Persistent world, mortal characters:** on death archive the explorer and create a lootable corpse at the death location. Keep settlement gains, stashed gear, discovered routes and durable world changes. Lose character XP/perks and carried gear until reclaimed. Offer 3 randomized successors with distinct traits and a basic viable loadout. No family-tree/aging simulation. Save atomically to prevent duplication or lost progress.
- **Automatic home progression:** discoveries delivered at camp trigger visible improvements and useful services. No manual construction, population micromanagement or city economy. Three stages maximum for the jam.

## Combat and RPG
Top-down real-time 2D. WASD movement, mouse aim, primary attack, dodge (Space), interact (E), swap weapon (Q), optional device (F). Dodge has cooldown and a short invulnerability window; use clear encounter telegraphs and forgiving starter difficulty. Melee and ranged are equally viable; equipment and simple perks define builds rather than locked classes. Prototype a third tech-oriented playstyle only after the first two work. Aim for impactful hits, clear enemy feedback, and low input latency. Avoid complicated melee combos or large skill trees.
Attributes/traits can affect damage, health, dodge recovery, technical ability and exploration. Start with 3 useful perks and measure whether they matter before expanding.

## Voice as a design pillar
Showcase range and quality, not total dialogue minutes. Use original, licensed synthetic voices (e.g. ElevenLabs) and record/generate assets ahead of time.
- Companion/operator on radio: practical warnings, contextual reactions to discoveries and evacuation.
- Machine voices: distinct personalities (cold service robot, degraded security unit, unsettling intact intelligence); enemy tells and shutdown lines.
- Settlement residents: personal reactions to salvaged technology, loss of a previous explorer, an upgraded home.
- Recovered recordings: brief contradictory accounts of the disaster; optional rather than required for understanding.
- One flagship encounter: a machine speaks before and during a fight, reacts to damage or retreat, and changes its delivery as its state changes. Its words convey information or personality, not just flavor.
- Audio tests: compare clean vs radio-processed lines, emotional vs restrained performance, state-reactive vs ambient lines. A/B test with subtitles and mute.
- Captions for every meaningful line, readable speaker labels, audio controls, no unskippable long dialogue, no need for microphone. Sound-independent cues for threats.
- Pre-generated compressed audio; trigger via events with cooldowns/priority so overlapping lines never obscure gameplay. No client API keys or runtime network dependency. Track provider/voice permission/asset provenance; avoid imitating identifiable people.

## Art direction
Original high-density top-down pixel art: industrial deterioration, analog signage, concrete, weathered steel, desaturated earth tones and concentrated color accents marking unusual technology. Strong silhouettes and readable attacks. Aim for consistent 32px world tile grid and larger detailed sprites; confirm scale in a mock room before committing. Pixel-perfect nearest-neighbor scaling where practical, responsive camera and UI. Use original sprite/tileset assets, layered lights and restrained particles. Avoid copying any existing game assets, UI or maps. Art references are inspiration only.

## Prototype experiments (first 24–48 hours)
- Combat sandbox: one room, melee/ranged, dodge, one robot. Test responsiveness and readability.
- Visible salvage: defeat robot, equip its actual weapon, open a route you couldn't access.
- Voice encounter: 3 distinct voice styles, context-triggered lines and subtitles; test whether voice makes a robot encounter memorable.
- Escape surprise: one lockdown with a fair alternate exit.
- Death and inheritance: force a death, pick successor, return and recover corpse gear.
Gate: if the 5-minute loop is not fun with rough art, fix it before adding maps or lore.

## Jam release scope
Must ship: camp, 1–2 underground facilities (reusable rooms), 3 robot archetypes, 2 melee weapons, 3 ranged weapons, 2 utility devices, 3 perks, 2–3 successor traits sets, 1 lockdown scenario, persistent corpse, 2 home upgrades, one clear objective (restore an underground power/communications system), complete end screen/continue. 15–25 minute first playthrough is a design target, not a rule. Include tutorial through gameplay and restart.
Should ship: 3 depths, more modular loot, 5–8 characters/voice identities, optional logs, memorial.
Stretch: procedural room permutations, tech build, additional factions and areas. Cut these first if time is short.
Out of scope: open world, city builder, complex politics, multiplayer, extensive story, live LLM NPCs, complex crafting.

## Technical approach (proposed)
Phaser 3 + TypeScript + Vite; use lightweight HTML UI or Phaser UI to avoid unnecessary complexity. Static build, bundled assets, local versioned save with recovery/reset. Keep content data-driven, using typed definitions of weapons, modules, rooms, enemy behaviors and voice events. Separate renderer/input from persistent game state. Stable entity/item IDs; seeded encounter variation. Pure rules for salvage, death and unlocks; test them independently.
Proposed components: game scenes (camp, expedition, death/selection), combat, equipment, map, voice/audio, world/settlement/legacy state and content registries. Prefer small vertical slices over parallel unintegrated systems.

## One-week plan (Pacific time)
- Dec 9–10: project setup, art/voice experiments, playable movement, attack/dodge.
- Dec 11: one complete room encounter, visible salvage, melee/ranged.
- Dec 12: expedition exit/lockdown, camp upgrades, death/successor/corpse loop.
- Dec 13: end-to-end 5-minute slice; playtest and decide which features to cut.
- Dec 14–15: expand content and flagship voice encounter; integrate original art and sound.
- Dec 16: complete game release candidate, upload preview, test review and publish eligible build.
- Dec 17: fix issues, gameplay polish and regression checks.
- Dec 18: buffer for review; final submission well before 11:59 PM PT.
This is a proposed schedule, not an estimated guarantee. Freeze features by Dec 16.

## Acceptance criteria
- Within 60 seconds a new player can move, dodge, attack and discover a meaningful object.
- Melee and ranged can beat the first encounter, and dodge timing is legible.
- Defeated weapon-bearing enemy drops the equipment it used; player can equip it and use it.
- Player can retreat, survive a lockdown via a discoverable alternative, or die.
- Death retains settlement progress; successor can recover prior corpse exactly once. Reload preserves state.
- Returning with an artifact visibly upgrades home and changes a capability.
- Voice triggers respond to meaningful game states, have subtitles, and remain optional to comprehension.
- A complete short run has clear objective, satisfying payoff, and replay path.
- Keyboard/mouse, responsive desktop rendering, no login, no external network requirement to start.
- Target initial download <50 MB, playable <10 s, median 45+ fps at 1080p; verify all five required viewports. See JAM_RULES.md.

## Open decisions
Working title, exact art scale/palette and combat tuning, artifact rules, successor traits, final narrative and the cause of the disaster. Only settle narrative details when they serve the gameplay.
