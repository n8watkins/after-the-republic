# After the Republic | Proof-of-concept plan v0.3

Working title.
This version replaces the v0.2 jam PRD (see git history) with a narrower plan: a one-week proof-of-concept demo.
The demo is built so it can be entered in the OpenGame jam if it is good enough, and that call is made on the candidate build.

## What the demo has to prove

1. **The beat works.** A player sees a machine use a tool, wants the tool, hears what the machine uses it for, and hesitates before choosing.
2. **The voice carries it.** Two voiced characters make the choice feel like it is about someone, with sound on and with sound muted.
3. **The tool is worth having.** Whichever way the player gets across the water, the crossing is fun and leads somewhere worth seeing.
4. **The look can be produced.** The art method below gives a room that reads clearly and looks finished without hand-drawn animation.

If these four hold, the larger game (more sites, more machines, generations of explorers) is worth building.
If one fails, the demo shows which one.

## The demo in one paragraph

The enclave's footbridge has washed out and its replacement span lies across the river, too heavy to draw home.
Below ground, a cable tender carries a magnetic spool that could haul it.
The tender also uses that spool to hold a slab in place as a crossing it calls "the road."
The player goes down, watches it work, and either takes the spool by force or frees a jammed counterweight so the tender can help.
Either way they cross the water, see what lies beyond, and come home to a bridge that works for a different reason.
Target length is 5 to 10 minutes on a first successful run.

## Scope

**One of each.** One camp, one underground room with a far bank, one machine, two voices, one weapon, one salvaged tool.

**In**
- Movement, dodge and a pry bar attack from a three-quarter overhead view on an orthogonal floor.
- The tender as a working machine first and an opponent only if attacked.
- Conversation with a large portrait beside the room, voiced lines and subtitles.
- Two endings (salvage, alliance) plus retreat.
- The spool as a tool the player uses, with the same behavior the tender showed.
- A short far bank that pays off the crossing.
- A minimal death and successor path.
- A local save that survives a page reload.

**Cut from v0.2, kept as backlog**
- The ranged starter weapon and loadout choice.
- Explorer traits, the three-successor pick and extraction perks.
- Finite-charge equipment and the lockdown chamber.
- Tester-driven selection between art treatments.
- Hand-animated walk cycles.

## Walkthrough

| Beat | What the player does | What they see or hear |
|---|---|---|
| Camp | Pass the slack bridge cable on the way to the lift. Pick up the pry bar. | The rigger tests the cable, listens, and says "Still on the far bank. I can hear the hook." |
| Descent | Walk from the lift into the gallery. | The room opens onto black water with the far bank visible and out of reach. |
| Discovery | Watch the tender fire its spool across the channel and reel a slab into place. | The same silhouette, sound and travel arc the spool will have in the player's hands. No pickup name yet. |
| Investigation | Follow the moving cable to a jammed counterweight. Inspect its bent retaining pin. | Scraped paint shows the intended direction of travel. Inspecting unlocks a proposal in conversation. |
| Decision | Ask for help, attack the tender, or withdraw. | The tender answers through a little speaker aimed at the water. |
| Crossing | Cross to the far bank with the spool, or carried by the tender. | See "The far bank" below. |
| Return | Come back up to camp. | The same camp map gains a walkable bridge. What powers it and what the rigger says differ by ending. Credits follow. |

### The three ways it can go

**Take the spool.**
The tender gives one warning, then braces, marks a straight firing lane, launches, and pauses to rewind.
The player dodges across the lane and closes during the rewind.
Defeat always drops the spool.
At camp it is mounted on the winch and hauls the bridge into place.
On the way out, the tender is silent and its slab crossing has sagged into the water.

**Free the counterweight.**
The player finds the bent pin, asks the tender to slacken its line, and pulls the pin during the slack interval.
The counterweight takes the slab's load, which frees the tender to drive the surface cable.
The camp gets a working bridge and the tender keeps its spool.
The tender recognizes the enclave afterward and offers a lift across.

**Retreat.**
The player can leave at any point before or during the fight.
The tender reholsters after losing contact.
Anything inspected stays known, so a player who left confused can return prepared.

### The far bank

The far bank is the payoff for the crossing and the answer to "why did I want that tool."

- **With the spool:** the player fires it at marked anchors and is reeled across three gaps, the last one timed against moving machinery.
- **With the tender:** the tender fires its own line and carries the player over the same gaps, talking as it goes.
- **At the end:** a ledge overlooking the winding hall, shown as one wide illustration: a drum the size of a building, and one freshly made ceramic tooth in a worn gear ring.
  Something down here is still making parts.
- **To carry home:** one keepsake from the ledge that appears at camp in the final scene.

The far bank is short: three crossings and the overlook.
It must be completable on either route and must never trap the player on the wrong side.

### Death and the successor

One version only.

- At zero health the explorer dies and a body is left at the last safe floor position, holding whatever they carried.
- A new named explorer starts at camp.
- Reaching the body returns the carried items once and shows the dead explorer's name.
- The first time a successor reaches a body in the gallery, the tender says its line about the two sets of steps.
- Dying repeatedly in the same place must stay recoverable, and nothing essential may sit only on a body.

## Voice

Two voices: the rigger at camp and the tender below.
The rigger has dry warmth and the vocabulary of someone who works with tension every day.
The tender is an attentive operator who has spent a long time listening, soft and precise even though the chassis is huge.
The explorer's replies are selectable text.

| Trigger | Line | Direction |
|---|---|---|
| First greeting | "Mind the yellow step. It used to be a little higher." | Routine courtesy. The machine assumes you belong here. |
| Ask for spool | "You can have it when someone else holds the road." | A practical answer that could be an offer or a refusal. |
| Counterweight inspected | "You found the pin? Good. When I say slack, pull." | First hint of professional trust. |
| Slack interval | "Now. Easy ... there." | Matched to the movement, with a slack cable and a visual prompt. |
| Threat | "Behind the pier, please. Last time I missed." | One warning before hostility, with time to leave. |
| Successor reaches a body | "There were two sets of steps coming in. Only yours are going out." | Quiet concern. Plays once. |
| Camp, alliance ending | "That's someone on the other end. Feel it? Three short pulls." | The rigger realizes the machine is responding. |
| Camp, salvage ending | "That'll hold. Where'd you find a spool with a coat of fresh paint?" | Genuine curiosity. Judgment is left to the player. |

Add lines for the tender's crossing on the alliance route and a few short combat and idle barks, for 16 to 24 clips in total.

Rules for playback:
- Every clip has a speaker, subtitle, trigger, required world flags and a replay rule.
- Conversations never overlap, and hostile timers pause while a choice is open.
- Lines can be skipped, and every route stays understandable with audio muted.
- Clips ship inside the build, with the voice model, license, generation date and edits recorded for each.

## Art method

The treatment is **Ceramic Depths** from the [art direction guide](ART_DIRECTION.md): bone-white ceramic against deep blue-green iron, with a coral warning color.
The guide's prompts still apply; the production method below replaces its hand-animation steps.

- **Rooms are painted backdrops.** One image for the gallery and far bank, and one for camp with two edited variants for the endings. Collision, anchors and interactables are laid over the image as data.
- **The tender is built from parts.** Body, arch, legs, horn and spool are separate pieces moved in code. The spool is its own piece so the tender and the player use the same object.
- **The explorer is small and cloaked.** A few frames per facing, with the mantle hiding the legs, plus attack and dodge poses.
- **Portraits are single images.** One neutral tender portrait with attentive and alarmed edits, and one rigger portrait.
- **The overlook is one illustration.**
- **Effects are drawn in code.** Cable, firing lane, sparks, water shimmer and lighting.

Logical frame 640 by 360, drawn nearest-neighbor at integer zoom where space allows, with the camera and HUD adapting to the window.
Every generated image needs cleanup to one consistent pixel size before it goes in.
Graybox shapes stand in until each piece of art is ready, so code never waits on art.

## Controls

WASD moves, the mouse aims, left click attacks or fires the spool, Space dodges, E interacts, Esc closes dialogue or pauses.
Every choice can be made with the keyboard and shows a readable focus.

## Build

Phaser 3, TypeScript and Vite, shipped as a static bundle with all assets local.

- Rooms, interactables, items and encounters are data with stable IDs.
- One spool behavior is shared by the tender and the explorer.
- The two endings are mutually exclusive saved states.
- Death with item transfer, the ending and the camp change are each saved as a single complete step.
- Reloading the page restores a safe position and never duplicates an item or an upgrade.
- Automated tests cover the save steps above; movement, combat and both routes are checked by playing them.

## Order of work

**Progress (December 10):** steps 1 to 4 are built and merged, and step 6 is in progress.
The OpenGame deploy in step 1 and all of step 5 are postponed: the build uses art drawn in code and subtitles with a tone until generated images and recorded voices are made.

Each step ends with something that can be played.
Art and voice generation run alongside from the first step, because they depend on outside tools.

| Step | Deliverable | Pass condition |
|---|---|---|
| 1 | Project scaffold, graybox gallery, movement, collision, dodge, one sample voice line, a placeholder build deployed to OpenGame as a private preview | The explorer, exit and water read clearly at browser size, and the deploy pipeline is known to work. |
| 2 | The tender: working routine, warning, fight, guaranteed spool drop, spool usable by the player | The player uses the same tool they watched, across a gap. |
| 3 | Counterweight route, conversation with portraits and subtitles, retreat, camp before and after | Two playthroughs end in visibly different states. This is the full loop. |
| 4 | The far bank on both routes, the overlook, death and successor, save and reload | Both routes reach the overlook, and a body's items are recovered once across a page refresh. |
| 5 | Final backdrops, tender parts, explorer, portraits, all voice clips, mix | The demo is followable with sound on and with sound muted. |
| 6 | Polish, the five required window sizes, startup and frame rate, one or two outside players | Blockers fixed before anything is added. |
| 7 | Candidate build and submission checks | A fresh save plays to credits on both routes, and through a death, in the hosted preview. |

**Dates that are fixed:** candidate published by December 16, entries close December 18 at 11:59 pm PT.

**If behind, cut in this order:** the timed third crossing, the keepsake, the tender's portrait variants, extra barks, the overlook illustration.
Never cut the voice, the spool in the player's hands, the peaceful route or the ending.

## Checks before calling it done

- Both endings and retreat from a clean save.
- Death on each side of the water, and twice in the same place.
- Looting a body twice gives nothing the second time.
- Reload after the bridge is fixed.
- Window loses focus mid-fight and mid-dialogue.
- Muted play, and subtitles at the smallest window size.
- Boots with no network, under 50 MB before play, playable in under 10 seconds, 45 fps or better at 1080p.
- Everything in the [jam requirements](JAM_RULES.md).

## Questions to ask outside players

- What did you want to do when you first saw the machine?
- Why did you fight, help or leave?
- What do you think changed at home?
- Would you play the other way?

If everyone attacks before hearing the tender, change the first sightline or the approach.
If everyone helps because it feels like the labeled good choice, make the value of owning the spool more visible.
