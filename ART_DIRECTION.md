# Art direction | The Drawbridge

Companion to [PRD](PRD.md). These are treatments and production prompts.

**Decided in PRD v0.3:** the treatment is Ceramic Depths, and the production method in the PRD's "Art method" section (painted backdrops, a tender built from parts, a small cloaked explorer) replaces the hand-animation and tester-selection steps below. The other two treatments are kept for reference.

## Visual references and what to study

| Reference | Study | Application |
|---|---|---|
| [Primordia](https://wadjeteyegames.com/games/primordia/) | Character-scale machinery, expressive robot voices, carefully composed pixel-art locations | Give the tender a legible occupation and stage its first conversation as a portrait beside a working machine. |
| [CrossCode](https://www.cross-code.com/en/home) | Readable floor space, height cues, directional movement | Keep the playable floor and cover edges legible even when the architecture is dense. |
| [NORCO](https://store.steampowered.com/app/1221250/NORCO/) | Industrial spaces with local identity and a strong fixed composition | Give one optional wide shot enough specificity to tell a player how people used this place. |
| [The Fall](https://store.steampowered.com/app/290770/The_Fall/) | Silhouettes in side view, conversation staged against infrastructure | Test the side view for the discovery image while preserving the overhead movement plane. |
| [Bastion](https://www.supergiantgames.com/games/bastion/) | A voice acknowledging an action at the moment the player takes it | Trigger a short exchange when the explorer lowers their weapon or gets the cable slack. |

Use these works for observation. Generate original shapes, compositions, characters, station names and assets. Source real-world reference photos of winding drums, ferry cables, counterweights, loom shuttles and patched canvas. A mechanism with an understandable job makes better reference material than a generic “sci-fi corridor.”

## Shared visual grammar

**Human work.** Ochre cloth, ceramic-handled tools, polished contact points, lashings made to be retied. The river enclave is skilled at maintaining its own equipment. Give its repairs consistent stitch spacing and splice patterns. Avoid treating an entire population as interchangeable ragged scavengers.

**Machine work.** Load-bearing arches, replaceable shell segments, fresh parts on old joints. A specimen that was repaired this morning can live beside a gallery abandoned for decades. The tender has a low asymmetrical frame, one bridge-like arch over its back, a prominent side-mounted spool with three bright ribs, and a little voice horn pointed downriver. Carry those identifiers across every view.

**Pixel density.** Proposed logical frame 640 × 360, 32 px floor units, explorer about 24 × 38 px and tender about 78 × 58 px. Render nearest-neighbor at integer zoom where space permits; adapt camera bounds and anchor HUD to the viewport. One strong silhouette at a distance, finer detail at close range. Keep paths quieter than walls, use silhouette, motion and subtitles alongside color. Painted concept illustrations require cleanup before they are usable game sprites.

## Three treatments to audition

| Treatment | Starter palette | Where detail goes | Likely weakness |
|---|---|---|---|
| **Ceramic Depths** (first pick) | ink #16242B, slate #334B55, sea glass #76A9A1, porcelain #CDD8CB, ochre #CB944F, signal coral #F57560 | Hairline fractures in pale shell plates, concentric wear on the spool, dark open water | Pale plates can merge with pale architecture. Place a dark recess behind the robot. |
| **Silt and Signal** | peat #242722, clay #5F5142, moss #78836B, linen #C3B698, amber #E4AE58, blue #70B9CF | Water marks, repaired cloth, mineral deposits, cool powered components | Dense textures can hide bullets. Reserve the highest contrast for moving objects. |
| **Night Foundry** | midnight #171C31, indigo #333851, violet #69557B, mint #89D8B4, chalk #D6D4BF, vermilion #EA735A | Deep silhouettes, luminous seams, occasional clean new parts | Glow can overwhelm the voice portrait. Use small hard highlights and restrained halos. |

## Image prompts

**First batch.** Generate one wide image per treatment. Use the common scene below plus exactly one treatment suffix. Keep the tool, model, aspect ratio and reference composition constant; use the same seed if supported. Compare at full size and at 640 × 360.

### 1–3. Comparable gameplay frames

> Original 16:9 pixel-art gameplay frame of an underground river crossing in a far future where machine industry survived human civilization. Orthogonal three-quarter top-down view, horizontal and vertical walls, visible short front faces. In the lower left a small explorer in a short ochre rain mantle stands on a dark dry landing. A cable tender midway up the right bank holds a slab over a narrow black channel using a visible taut cable. Low six-legged frame, single arch over its back, large detachable circular spool with three pale ribs on its left flank, little horn facing the water. A bent pin and counterweight sit in an alcove above the slab. Return lift and clear floor path on left. Compose as a playable room with enough open space to dodge. Crisp clustered pixels, consistent pixel size, original shapes, restrained atmosphere. Keep edges of cover, cable and walkway readable. Leave dialogue and interface to the game engine. No lettering, logos or watermarks.

- **Ceramic Depths suffix.** Matte bone-white ceramic against deep blue-green iron, chalky cracked shell, one freshly fired plate, red-orange warning lamp. Cool reflected water light creates a quiet chamber.
- **Silt and Signal suffix.** Brown river sediment on retired iron, moss in the high-water band, expertly tied linen lashings, warm amber lamps, cold blue light confined to active machinery. Damp and inhabited.
- **Night Foundry suffix.** Indigo chambers, graphite structural ribs, hard mint machine highlights, coral warning vanes and sparse violet reflected light. Restrict glow to the profile of powered parts. Keep walking surfaces matte.

### 4. Discovery illustration

> Wide 16:9 original pixel-art establishing shot, lateral cutaway across a vast underground winding hall. In the bottom quarter the ochre-cloaked explorer and a six-legged ceramic cable tender stand on opposite banks of a narrow water channel. The tender's shoulder spool is visibly linked to a slab crossing. Behind them a winding drum the size of a building disappears into darkness. One replacement tooth is pristine ivory. The only human intervention is a careful hand-spliced repair to the foreground guide rope. Off-center framing, crisp clustered pixels, dark edges and restrained reflected light. Use the approved gameplay frame as palette and character reference. No text or interface.

### 5. Speaking portrait

> Original square pixel-art portrait cropped around the upper assembly of the approved cable tender. Strong three-quarter profile facing left into dialogue space. A recessed amber aperture, ceramic cheek plate with a hand-sized repair and small directional speaker horn. Thoughtful, industrial, capable of delicate work. Communicate attention through horn angle and lens aperture. Preserve the approved silhouette, palette and three-rib spool at the edge of frame. A flat dark background, readable at 128 px. No lettering. Deliver one neutral pose.

Create attentive and alarmed variants by editing that approved portrait; move only horn and aperture. Keep portrait framing and light direction locked.

### 6. Explorer and tender production reference

> Orthogonal three-quarter overhead game asset reference on plain neutral background. One full-body explorer in a rain mantle carrying a pry bar stands beside the much larger six-legged cable tender. Both face south-east; feet on one baseline. Low mechanical frame with single dorsal arch; left-flank spool visibly detachable, three pale ribs. All extremities fit inside the frame, separated silhouettes, even illumination, no floor or cast shadows. Original high-density pixel clusters, limited palette from the supplied room. Make the spool visible at thumbnail size.

Extract/redraw each on its own transparent canvas. Anchor at the feet. For walking cycles, retain one approved keyframe and animate by hand before generating additional directions. Use a separate spool layer so both combat and salvage use the same object.

### 7. Camp before and after

> Original top-down pixel-art river settlement, one screen. A broken footbridge leads from the left bank toward a span stranded on the far shore. Handwoven rain shelter, carefully fitted metal winch mount, polished handles and rope drying on pegs. The enclave's skill is visible in the joinery. Keep a clear approach from the lift at lower right to the broken bridge, and leave the far bank walkable. Daylight, ochre textiles, muted water. Match the approved exploration scale. No labels or figures.

Edit the approved frame twice. For salvage, pull the bridge into place and leave an empty spool mounting bracket at the winch. For alliance, show the same completed bridge with a taut powered line disappearing below ground. Preserve the underlying terrain and collision footprint.

### 8. Portable spool pickup

> Original isolated inventory icon, compact magnetic winding spool with the same three ivory ribs, dark ceramic housing and crescent attachment shoe as the approved tender. Three-quarter view, crisp edge contrast, simplified pixel clusters, transparent background, centered, generous margin. Designed to remain recognizable at 32 × 32 pixels.

### 9. Radio operator portrait

> Original square pixel portrait of the enclave's bridge rigger. A middle-aged person listening through a handmade single-ear receiver, looking slightly down at a cable held just outside frame. An ochre waterproof collar has been repaired with orderly contrasting stitches. Warm practical light from below the awning, restrained concentration around the eyes, dark plain background. One cropped portrait, matched to the tender portrait's pixel scale. No text, insignia or decorative UI.

## Selection and handoff

1. Show the three room frames unlabeled for five seconds each. Ask testers to point at the player, the exit, the machine's removable tool and the traversable floor. Record errors before discussing taste.
2. Place the favorite frame behind moving placeholder sprites. Dodge along the cable and past cover, then display a two-line caption at the smallest target viewport. Check whether the character, moving threat, speaker and route stay clear.
3. Audition the same line twice against the portrait, once with a dry performance and once with modest speaker processing. Ask what the machine wants. Preserve the take that carries intention most clearly.
4. Lock one palette, tile scale, sprite baseline and model reference image. Separate collision, props, portraits and HUD. Keep editable source outside the deploy bundle. Record model/tool, prompt, date, parent image, edits and distribution rights for every accepted asset.
5. Prioritize the actual playable room, two protagonists, detachable spool, portrait and camp change. Produce the wide discovery illustration after the interactive encounter works.
