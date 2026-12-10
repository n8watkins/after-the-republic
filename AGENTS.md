# Development instructions
Read PRD.md and JAM_RULES.md before changing the game.

- Optimize for exploration, responsive combat, visible salvage, persistent generations, and distinctive state-reactive voices. Keep the settlement automatic. No large lore or management scope without approval.
- Implement one testable vertical slice at a time. Prefer original content and small data-driven modules. Keep changes scoped; coordinate shared interfaces, avoid concurrent edits to the same files.
- Use TypeScript, Phaser/Vite as proposed unless a prototype establishes a better choice. Keep the shipped game fully static with bundled/offline-capable assets. Never embed credentials. Do not add tracking, ads, monetization or login.
- Document licenses and creation dates for assets (including AI voices/art); do not copy existing games or finished game-specific systems. Preserve development history.
- Test movement, dodge, spool pickup/use, both endings, retreat, death, successor arrival, body recovery and save reload. Check keyboard/mouse, responsive layouts, frame rate, performance and audio subtitles.
- Before claiming a feature complete, run relevant tests and actually play the scenario when possible. Report blockers honestly.
- No publishing/submitting externally until Nathan authorizes the actual release. The source repository is public (approved Dec 10, 2026): never commit secrets, unlicensed assets or private notes.
