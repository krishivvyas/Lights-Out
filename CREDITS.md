# Credits

**LIGHTS OUT** — made with 💖 by LaughingHermit.

All art is original, painted in code with the claude-drawing skill (Grainy Picture Book brushes; sources in `art/src/`). Characters, props and furniture are painted cut-out sprites from the same scripts; the house is 3D geometry built in code. All music and sound effects are synthesized in code.

The wordmark and the text baked into icons/loading cards were rendered at build time with the Windows system fonts Georgia Bold and Comic Sans MS Bold; no font files are shipped with the game.

## Libraries
| Library | License | Source |
|---|---|---|
| three.js | MIT | https://github.com/mrdoob/three.js |
| Tone.js | MIT | https://github.com/Tonejs/Tone.js |
| React / React DOM | MIT | https://github.com/facebook/react |
| Vite | MIT | https://github.com/vitejs/vite |
| Tailwind CSS | MIT | https://github.com/tailwindlabs/tailwindcss |
| PartyServer (ISC) / partysocket (MIT) | ISC / MIT | https://github.com/cloudflare/partykit |
| @supabase/supabase-js | MIT | https://github.com/supabase/supabase-js |
| Vitest | MIT | https://github.com/vitest-dev/vitest |
| tsx | MIT | https://github.com/privatenumber/tsx |
| puppeteer-core | Apache-2.0 | https://github.com/puppeteer/puppeteer |
| PGlite (tests only) | Apache-2.0 | https://github.com/electric-sql/pglite |
| wrangler | MIT OR Apache-2.0 | https://github.com/cloudflare/workers-sdk |
| TypeScript | Apache-2.0 | https://github.com/microsoft/TypeScript |

## Services (free tiers, no billing)
- Cloudflare Workers + Durable Objects + Workers static assets (hosts the game and its server)
- Google public STUN server (helps voice calls find each other)
- Supabase (optional Google sign-in and saved progress, free plan)
