# OpenGame jam compliance
Checked Dec 9, 2026 PT. Official rules take precedence; recheck at submission.

Sources: https://opengame.io/rules (updated Dec 9); https://opengame.io/jam ; https://docs.opengame.io/reference/limits

## Eligibility and IP
- Individual entry under Nathan's own account; no team/company entries. Assistance may be credited. Ask organizers before treating collaborator contributions as co-development if unclear. Max two entries and one account.
- New game-specific work after kickoff Nov 18; preserve dated commits and development notes. General-purpose tools and properly licensed packs allowed; do not import finished game-specific systems, reskins, existing levels or tutorial games.
- Keep license/attribution record for all third-party and generated code, art, fonts, music and voice assets. Check each provider's terms for distributable browser assets. No unlicensed likenesses/voice clones.
- Original fictional universe, no Fallout assets, maps or names. Content must comply with platform rules (including restrictions on sexual content, hate and harassment).
- Winner may need source/history and eligibility, tax and payment documentation; respond within 14 days of notification. Winning games stay published for at least one year. Ownership retained; platform receives hosting/promotion license under entry terms.

## Build and review
- Static browser build; root index.html; desktop keyboard and mouse; no required install, account or sign-in.
- No ads, external ad pixels/session recording, payment or crypto. No secrets/API keys in build. Use platform SDK for analytics if needed.
- First frame must work without external service access and appear within 30s. Prefer local bundle for game and voices. No blocked origins/CSP violations.
- ZIP <=4 GB, extracted <=5 GB, <=25,000 files, <=200:1 compression ratio; no symlinks or paths with traversal. Per-file cap in docs: 1 GiB.
- Performance targets: initial download <50 MB, playable <10 seconds, peak memory <1.2 GB, 45+ median FPS at 1080p.
- Test resize and full usable layout at 1920x1080, 1366x768, 2560x1440, 3440x1440 and 1024x640.
- Complete, cohesive playable experience, not a technical demonstration. No required length; a short game with an objective or replayable loop is eligible.

## Submission
- OpenGame CLI deployment, submit release to jam, choose RPG primary genre (includes action RPG/roguelike). Consider ElevenLabs sponsor track if genuine API use qualifies; verify detailed sponsor requirements. Sponsor credits are separate from cash.
- Review private preview; publish eligible release, then verify entry is actually published and entered. Upload must finish by Dec 18 11:59 PM PT. Do not rely on the limited post-close review grace; have a published fallback at close.
- Publish candidate by Dec 16 to allow review and recovery. Docs list 5 deploys per 24h; account for that constraint.
- Record final submitted release, rules version and commit SHA. No after-deadline fixes for judged version.
- Judging: creativity, depth, fun, performance and visual fidelity equally weighed. Judges nominate and platform team selects final winners. Plays/likes/scores don't matter. One cash award per entry.

## Before submission
- [ ] Fresh game history and asset licensing evidence
- [ ] Build and offline boot test
- [ ] Responsive desktop keyboard/mouse playthrough
- [ ] Voice assets compressed/licensed/captioned
- [ ] Complete loop, no softlocks or game-breaking bugs
- [ ] Secret scan and deployment checks
- [ ] Preview reviewed, entry published and track selected
- [ ] Current rules and sponsor requirements checked
