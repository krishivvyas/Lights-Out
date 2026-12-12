# LIGHTS OUT – Progress

## Decisions
- Name: LIGHTS OUT | Art style: claude-drawing **storybook watercolor** (cozy hand-painted picture-book; moonlit blue + warm lamp orange) | Folder: C:\Users\krish\OneDrive\Desktop\imp\Chapaa (moved here from C:\dev\lights-out on 2026-12-12 at the user's request; inside OneDrive, so if npm installs hit locked files, pause OneDrive sync)
- Signature: "Made with 💖 by LaughingHermit" (home footer, Credits screen, README, CREDITS.md, package.json author)
- Spec source: C:\Users\krish\OneDrive\Desktop\imp\Chapaa\prompt.md (copied to docs/prompt.md)
- Any user-approved changes to prompt.md: none
- Implementation choices: `motion` not used (plain CSS animations; motion@15 was <2 weeks old). puppeteer-core pinned ^25 (v26 too new). Secondary button = one `secondary` message (hop / listen / boo by role). Small disguisable props never block movement (so disguised hiders behave identically). Clients receive the HouseLayout (no seed); disguisable props only via snapshots.

## Phases (from prompt.md §17)
- [x] 1 Scaffold + house gen + 2.5D scene — verified 2026-12-11: 7 tests pass (1000 seeds valid), screenshots desktop 1280×720 + phone 844×390 ok, movement ok
- [x] 2 Engine core — verified 2026-12-11: 23 unit tests (phases, rotation, transform/undisguise/hop, poke hit/miss+stun, catch→ghost, BOO credit, battery+pickups, listen ripples, modifiers, validators); solo Practice round played in browser (desktop + phone)
- [x] 3 Bots + sim — verified 2026-12-11: `npm run sim` 1000 rounds/difficulty, 0 violations, 0 leaks. Seeker win: easy 64.5%, **normal 47.8%**, hard 32.5%
- [x] 4 Lighting — verified 2026-12-11: darkness, local seeker spotlight w/ shadows (others unshadowed), moonlit windows, pulsing night-lights, player glow (= server 2.2-tile near sight), thunder flash, cut-away walls, quality manager (auto steps down <45 fps; phone starts Medium). Real-GPU FPS not measurable headless (SwiftShader ~15 fps) → re-check on a real phone in Phase 13
- [x] 5 Art pass — verified 2026-12-12: 57 painted assets in public/art (≈3.3 MB, largest 221 KB) built by `python art/src/build_all.py` (style guide art/STYLE.md); 30 procedural low-poly props + 14 furniture pieces (client/game/propMeshes.ts); night-owl kid rig (client/game/characters.ts); painted floor/wall/rug/decor textures in houseMesh.ts; key-art home screen with parallax, HUD icons/emotes/role cards/award stickers, favicon + manifest + OG image. typecheck ✅ tests ✅ (23) play-test desktop ✅ 0 console errors; home on phone landscape + portrait ✅
- [x] 6 Animation & juice — verified 2026-12-12: client/game/fx.ts (GPU point particles: poof dust+sparkles, dust rings, foot dust, ghost burst; pop-up sprites BONK!/BOO!/emote bubbles; flashlight dust motes); kid rig: breathing, look-around, bouncy walk w/ squash-stretch + lean, pop-in / squash-spin vanish, caught sequence (prop jitters → kid bursts out with "!" → dizzy stars → floats up into a wispy, glowing ghost), stun dizzy stars; props: elastic transform pop + settle wobble, hop anticipation/arc/landing squash + dust ring; seeker: torch sway while walking, flicker worsens below 50 % battery, catch = flash + 0.25 s slow-mo + camera punch-in; house: swaying curtains, spinning ceiling fans (fade near you), moonlight shafts; UI: role-card light sweep, CAUGHT! splash, award sticker wobble, results confetti, icon boing; haptics (client/game/haptics.ts); Reduce motion respected (OS setting; no shake/punch/slow-mo, smaller tweens). Seekers only see puffs they could see (no visual leak of out-of-sight transforms/BOO fakes). typecheck ✅ tests ✅ play-test desktop+phone ✅ juice-test ✅ 0 console errors. Deferred: XP bar sparkle + unlock confetti (no XP until Phase 12), action sounds (Phase 7).
- [x] 6b REDESIGN — 2026-12-12 (user request): painted cut-out kids/props/furniture (client/game/sprites.ts, characters.ts; propMeshes.ts deleted), long-lens camera, house bright + warm for hiders/ghosts and dark ONLY for the seeker, hiders walk around while disguised (slow, noisy, settles on a tile), HUD noise meter + live mic waveform + seeker radar (ui/NoisePanel.tsx, voice/mic.ts), better map gen. `npm run sim` 1001 rounds each: easy 64.7%, **normal 47.9%**, hard 41.5%, 0 violations, 0 leaks. creep-test desktop + phone landscape ✅
- [x] 7 Audio — 2026-12-12: 31 synthesized SFX (audio/sfx.ts), positional + wall-muffled (audio/audio.ts), adaptive Tone.js music home/hide/seek (audio/music.ts, lazy-loaded), event mapping (audio/director.ts), volume panel (ui/SoundButton.tsx). audio-test ✅ (levels + music follows phase). NOT checked by ear: a human should listen once. Unlock jingle waits for Phase 12.
- [x] 8 Online — 2026-12-12: server/roomCore.ts (all room rules, no Cloudflare APIs, unit-tested) + room.ts / matchmaker.ts / registry.ts / index.ts shells, wrangler.jsonc; client net/online.ts (reconnect, seat key), game/prediction.ts, ui/Home.tsx, ui/Lobby.tsx, routes / · /r/CODE · /practice. Vitest 39 ✅, test:ws ✅ (wrangler dev), test:online ✅ (two Chrome contexts, repeated runs). Rooms keep state in memory only and freeze while empty, close after 60 s.
- [x] 9 Proximity voice — 2026-12-12: client/voice/proximity.ts (WebRTC mesh, smaller id offers, sessions, watchdog, replaceTrack per peer), volumes decided by the server in shared/views.ts voiceMix (`View.voice`, `View.voiceTo`), hold-to-talk (V / Talk button), per-player mute + report, music ducking, public rooms opt-in, optional Cloudflare TURN. test:voice ✅ (two Chromes, fake mic: lobby, mute, ptt, off/on, volume follows server 24/24). NOT tested: real networks / phones, TURN.
- [x] 10 Quick Join — 2026-12-12: done together with Phase 8 (registry.ts, seat reservation, 10 s public countdown, online counter).
- [x] 11 UI screens + admin — 2026-12-12: settings panel (sound, picture quality, less movement, colour-blind rings; ui/SoundButton.tsx + profile/prefs.ts), Credits, interactive Tutorial (/tutorial, ui/Tutorial.tsx), 🛡️ test tools inside settings (ui/AdminPanel.tsx; online needs ADMIN_KEY). test:ui ✅ desktop, portrait, landscape. Left out: Locker (needs XP, Phase 12), mic device picker, bot debug overlay.
- [ ] 12 Profiles / Supabase
- [ ] 13 Perf + mobile + PWA
- [ ] 14 README, CREDITS, final tests, deploy (with approval)

## Current state
- Next: Phase 12 (XP, locker, optional Supabase login: ask the user before creating anything in the cloud), then 13 (PWA, real phones), 14 (deploy, with approval).
- Last verified commands: npm run typecheck ✅ | npm test ✅ (40) | npm run sim ✅ (normal 47.9%) | scripts/play-test.mjs desktop ✅ (0 console errors)
- Known issues / TODO: ESLint/Prettier not installed yet; HUD is functional but unstyled (Phase 11); browser tests read window.__lo and window.__audio (dev only)

## Running / deployed
- Local: client :5173 (npx vite), server :1999 (npm run server:dev; add `--persist-to <folder outside OneDrive>` if .wrangler gets locked)
- Prod server: not deployed | Prod client: not deployed
- Secrets set: none

## Architecture notes
- shared/engine.ts (authoritative sim), shared/views.ts (redaction: seeker only gets props it can currently see; client keeps a "remembered props" map), shared/bots.ts (bots use buildView/eventsFor only), shared/simcore.ts (sim + checkSeekerView leak checker, also used by vitest).
- Bots think at the END of engine.step so they see that tick's events; host must call engine.flushEvents() after building views.
- client: net/transport.ts (Transport interface), net/localEngine.ts (LocalTransport; offline admin unlocked; bot0 seeks round 1), game/controller.ts (glue), game/scene.ts + lighting.ts + houseMesh.ts, ui/Hud.tsx, ui/strings.ts.
- `window.__lo = {ctl, transport}` exposed for browser tests (admin cmds: skip, plus30, minus30, forceSeeker, battery, modifier, endRound, reveal, spawnBot, removeBot).

## Notes for the next session
- Lights are a FIXED pool (lighting.ts). Never add/remove lights or dispose the old house before the new one has drawn: Three.js then recompiles every shader and weak GPUs freeze for seconds.
- README.md exists (2026-12-12); update its feature list when phases land.
- Art: edit art/src/*.py and rerun `python art/src/build_all.py` (needs numpy + Pillow and the claude-drawing lib; path overridable with env CLAUDE_DRAWING_LIB). UI paths live in client/ui/art.ts. Phase 5 skipped: curtains texture, cosmetic icons (no cosmetics yet), per-colour emote sticker variants.
- Kids are sprites with front/side/back views (6×4 frame sheets kid-0..7.webp); props/furniture come from atlases + JSON metadata in client/game/*-atlas.json. build_all.py takes ~8 min.
- More browser checks: `scripts/creep-test.mjs` (walk while disguised + fake mic), `scripts/audio-test.mjs` (every SFX level + music moods).
- In Git Bash set `MSYS_NO_PATHCONV=1` before passing URL paths like `/practice` to node scripts.
- Screenshot helper: `node scripts/shot.mjs <path> <name> [w h touch] [key ms]` (needs vite running) → screenshots/
- Play-through: `node scripts/play-test.mjs [w h touch prefix]` (Practice: hide, transform, seek, forced seeker round, results).
- Animation check: `node scripts/juice-test.mjs [w h touch prefix]` burst-screenshots role card, transform, hop, emote, getting caught, catching, BONK, confetti (pokes the LocalTransport engine via window.__lo; waits on the caught clock because headless SwiftShader runs ~15 fps).
