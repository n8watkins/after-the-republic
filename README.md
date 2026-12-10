# After the Republic

Working title · OpenGame Game Jam #1 · December 2026

A high-density pixel-art action RPG set after an AI-driven catastrophe. Explore underground ruins, fight machines, salvage their equipment, and rebuild a settlement across generations of explorers.

**Design promise:** Discover something extraordinary, risk your life to retrieve it, and leave the next explorer a better world.

- [Proof-of-concept plan and game design](PRD.md)
- [Jam compliance](JAM_RULES.md)
- [Development guidance](AGENTS.md)

## Status

The proof-of-concept demo plays from start to finish (steps 1 to 4 of the plan).
You can take the tender's spool by force or free its counterweight, cross the far bank to the overlook, come home to a fixed bridge, and die and return as a successor.
Every image is a placeholder drawn in code, and every voice line is a subtitle with a synthesized tone.
Generated art and recorded voices (step 5) are postponed, and the OpenGame deploy has not been done yet.
A polish and performance pass (step 6) is in progress.

## Run it

Requires Node 24 and pnpm.

```
pnpm install
pnpm dev          # play at http://localhost:5210
pnpm test         # unit tests
pnpm test:e2e     # browser tests against the built game
pnpm build        # static bundle in dist/
```

Controls: WASD to move, mouse to aim, left click to swing, right click to fire the spool, Space to dodge, E to interact, Esc to pause.

## License

Source code is released under the [MIT License](LICENSE).
Art, audio, voice recordings, writing, design documents and the name "After the Republic" are copyright Nathan Watkins, all rights reserved, and are not covered by the MIT License.
