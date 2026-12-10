# After the Republic | Jam PRD v0.2

Working title. Design proposal for the December 18 browser jam. Numeric targets are first-playtest settings. The benchmark encounter and its dialogue are original working material.

## Player promise

Go beneath a settlement built from salvaged machinery. Find a robot with a tool you want. Hear what it uses that tool for. Decide what to do with that knowledge. The site remembers the result even if a different explorer comes back.

For players who enjoy discovering what a place does, hearing unusual characters, and choosing when a fight is worth the risk. The first complete release is one expedition with two materially different resolutions, a safe return, and a playable recovery path after death. Target 5–10 minutes on a first successful visit. Expand only after strangers voluntarily try the other route.

## World and perspective

Advanced automation outlasted the institutions that built it. Human enclaves preserve expertise through apprenticeship, shared tools and radio contact. Underground facilities still manufacture components. A newly printed joint on a centuries-old machine says more about the intervening years than an introductory timeline.

Explore and fight on an orthogonal floor grid drawn from a three-quarter overhead view. At the lift threshold, a single wide illustration reveals the scale of the buried works. At conversation distance, a large portrait shares the screen with the room. Retain the player's position, facing and visible exit throughout the exchange. Resume movement immediately on leaving dialogue. A side-view composition is worth testing for the establishing shot. A second movement or physics system would exceed the week.

## First expedition | The Drawbridge

The enclave's footbridge has washed out. Its replacement span lies across the river, too heavy to draw home. Below ground a cable tender carries a detachable magnetic spool capable of hauling it. The tender also uses the spool to keep a flooded service crossing open. These facts should be visible before the player commits.

| Beat | What the player does | What they see or hear |
|---|---|---|
| Camp | Pass the slack bridge cable on the way to the lift. Choose a pry bar or short-range pulse sidearm. | A rigger tests the cable, listens, and says “Still on the far bank. I can hear the hook.” |
| Descent | Walk to the gallery. Mark the way back. | A tiny explorer crosses the foreground of an immense winding drum. A fresh white ceramic replacement tooth interrupts the worn gear ring. |
| Discovery | Watch the tender fire its spool across the channel and reel a slab into place. | Same silhouette, sound and travel arc that the equipped item will use later. Let the player notice it before displaying the pickup name. |
| Investigation | Follow the moving cable to a jammed counterweight. Inspect its bent retaining pin. | Scraped paint shows the intended direction of travel. Inspection unlocks a specific proposal in conversation. |
| Decision | Ask for help, attack the tender, or withdraw. | The tender answers through a little speaker aimed at the water. It calls the slab “the road.” |
| Return | Deliver the portable spool or reconnect the tender's surface drive. | The same camp map gains a walkable bridge. The source of its power and the next greeting distinguish the outcomes. |

### Two resolutions worth playing

**Take the spool.** The tender braces, marks a straight firing lane, launches, then pauses to rewind. A melee explorer can dodge across the lane and close during rewind. A ranged explorer can use a pier for cover and fire during recovery. Defeat guarantees its identifiable spool. Equip it and use a marked anchor to cross the channel. At camp, mount it long enough to haul the bridge into place, then take it back. The player owns the tool. On revisiting the gallery the tender is silent and its service crossing has sagged.

**Free the counterweight.** Find the bent pin, ask the tender to slacken its line, and move the pin during the slack interval. No permanent class or item gate. The counterweight takes the slab's load, freeing the tender to drive the surface cable. The camp gets a working bridge and the underground crossing stays usable. The spool remains on the tender. On a return visit it recognizes the enclave's radio call and offers a lift across. This route trades portable equipment for a durable relationship and route.

**Retreat.** Keep carried finds if you reach camp. Inspecting a clue survives departure. The machine reholsters after losing contact. A player arriving without understanding the room can come back prepared. Every route should remain intelligible with audio muted.

## Voice and decision design

Two principal voices are enough for the slice. Cast the rigger with dry warmth, short breaths after physical effort, and the vocabulary of someone who works with tension every day. Cast the tender as an attentive operator who has spent a long time listening. Its voice can be soft and precise even when the chassis is huge. Record clean performances first. Apply a light speaker treatment after selecting the take.

| Trigger | Original audition line | Performance direction |
|---|---|---|
| First greeting | “Mind the yellow step. It used to be a little higher.” | Routine courtesy. The machine assumes you belong here. |
| Ask for spool | “You can have it when someone else holds the road.” | A practical answer. Leave room for the player to hear an offer or a refusal. |
| Counterweight inspected | “You found the pin? Good. When I say slack, pull.” | First hint of professional trust. |
| Slack interval | “Now. Easy … there.” | Match delivery to movement. Also show a slack cable and visual prompt. |
| Threat | “Behind the pier, please. Last time I missed.” | One warning before hostility. Give the player time to leave. |
| Successor arrives after a death here | “There were two sets of steps coming in. Only yours are going out.” | Quiet concern. Play once when the successor reaches the body. |
| Camp, alliance outcome | “That's someone on the other end. Feel it? Three short pulls.” | Rigger realizes the machine is responding. |
| Camp, salvage outcome | “That'll hold. Where'd you find a spool with a coat of fresh paint?” | Genuine curiosity. Leave judgment to the player. |

Budget 16–24 short clips including variants. Keep the explorer's replies as selectable text. Give each clip a speaker, subtitle, event, required world flags, priority and replay rule. Never overlap conversations. Suppress repeated warnings and suspend hostile timers while a choice is open. Allow skipping and replaying a critical line. Store clips locally in the build and track voice model, license, generation date and edits. One quiet stretch after the encounter lets the player hear its consequence.

## RPG rules and persistent state

- **Controls.** WASD moves, mouse aims, primary click attacks, Space dodges, E interacts, Q swaps equipped weapon, Esc closes dialogue or pauses. Support keyboard selection and readable focus in every choice.
- **Builds.** Starter loadout changes spacing. Start melee with faster dodge recovery or ranged with a faster reload. Both can negotiate and complete the expedition. First successful extraction offers a choice of one movement or equipment perk. Tune for a visible difference on the next trip.
- **Failure.** Zero health ends that explorer's life. Move carried item instances into a body at the last reachable floor coordinate. Inspecting the body shows name, trait, cause and possessions. Transfer loot once, keep the memorial record. Offer three named successors with one visible randomized trait and serviceable starter gear.
- **Inheritance.** Save discoveries, durable routes, machine disposition, camp upgrades and corpses across generations. Personal perks expire at death. Never place an essential objective exclusively behind a door requiring the dropped item. Several deaths in the same place must remain recoverable.
- **Lockdown.** For a second encounter only, test an optional sealed chamber. Warn with a closing gate and a visible mechanical override before commitment. Verify the escape works with either starter loadout. Seasons and visitors conditional on season plus death location belong in the future backlog.
- **Rare equipment.** Later finds may have finite, irreplaceable charges. Display remaining uses before commitment. The first spool is a reusable teaching item so experimentation cannot make the expedition unwinnable.

## Build plan and boundaries

Phaser 3, TypeScript and Vite. Ship static assets and a versioned local save. Represent each room, interactable, item definition and encounter with stable IDs. Store unique item instances separately from equipment definitions. Use the same spool behavior for the tender and explorer. Encode the two encounter outcomes as mutually exclusive states. Save death/inventory transfer, extraction and camp upgrades as complete transactions. Restore health and position safely after a page reload. Write tests specifically for repeated transfers, duplicate upgrades and interrupted transitions.

| Day | Deliverable | Pass condition |
|---|---|---|
| 1 | Graybox gallery, starter movement, collision, dodge, sample voice and three art treatments | Recognize the explorer, spool, exit and threat lane at actual browser size. |
| 2 | One enemy with both combat approaches and guaranteed salvage | Equip the same tool you saw and use it across a gap. |
| 3 | Counterweight puzzle, voice branches, retreat, camp before/after | Two playthroughs finish in observably different states. |
| 4 | Death, successor choice, body and save/reload | Recover a previous explorer's item once across a browser refresh. |
| 5 | Final scene, portraits, reactive recordings, captions and mix | A blind tester can follow the encounter both with sound and muted. |
| 6 | External playtest, accessibility, resize and startup profiling | Fix blockers before adding content. |
| 7 | Complete candidate and submission checks | Play from a fresh save to credits and through a successor run in the hosted preview. |

Keep one camp, one underground site, one named machine and two voices until both outcomes work. Extra depths, procedural room generation, city management and a regional map can wait. When behind, cut the establishing shot, extra variants and optional lockdown first. Preserve the voice performance, salvage interaction, meaningful peaceful route and ending.

## Playtest and release gates

Recruit three fresh testers. Observe silently. Record when they notice the tool, how they discover the first choice, why they fought or helped, whether they found the exit, and what they think changed at home. Ask “What did you want to do when you first saw the machine?” and “What would make you come back?” If everyone shoots before hearing it, change the approach animation or first sightline. If everyone chooses repair because the game labels it virtuous, show the practical value of keeping the spool. If players miss the radio response, fix the mix before adding lines.

Target a first meaningful action in 30 seconds. Check both branches and retreat from a clean save, death on each side of the crossing, repeated looting, reload after bridge repair, lost window focus, muted play and subtitle clipping. Boot without external services. Target under 50 MB before play, under 10 seconds to playable and 45+ median fps at 1080p. Review [jam requirements](JAM_RULES.md) before any submission. [Art guide and generation prompts](ART_DIRECTION.md).