# LIGHTS OUT

![LIGHTS OUT](public/art/share-card.png)

**Hide as anything. Seek in the dark. Don't laugh.**

▶ **Play now: https://lightout.lightoutplay.workers.dev**

A multiplayer hide-and-seek game for the browser, on phones and computers. Hiders turn into cushions, kettles and potted plants in a picture-book house. The seekers walk through the dark with torches, looking for the cushion that wasn't there before. Some hiders get secret powers: teleport, squeaky toys, or bringing a friend back. If you use your microphone, the seeker can hear you giggle.

No account, no download, no ads. On a phone you can add it to your home screen, and Practice then works without internet.

Made with 💖 by LaughingHermit

## How to play

| You are | What you do |
|---|---|
| 🫣 **Hider** | Stand near an object and become a copy of it. You can walk around as the object, but it's slow and it scrapes. For you the house is brightly lit. |
| 🔦 **Seeker** | The house is dark. Use your torch, watch the noise radar, and poke anything suspicious. A wrong poke leaves you dizzy for a moment. Pick up batteries before the torch dies. |
| 👻 **Ghost** | You were caught. Float through walls and use your one BOO to help or trick the seeker. |

A round is 20 seconds of hiding and 2½ minutes of seeking. Everyone gets a turn as the seeker. In a friends' room the host is asked on Start whether bots should fill the empty seats; public rooms always fill them with bots.

Seekers can **listen**: they hear hiders who talk or laugh nearby, and the Listen button (E) shows ripples where something made a noise in the last few seconds.

### Hider classes

At the start of every match the game secretly deals out classes. There is always one **Teleporter** and one **Taunter**, and about half the time a **Saint**. Everyone else is a plain hider. Your teammates (and ghosts) know who is who; the seekers don't. Powers work while seeking is on, with the purple button (Q):

| Class | Power |
|---|---|
| ✨ **Teleporter** | Once a match: pick any room on the map and land there. A light shows everyone the landing spot for a few seconds, so hide again quickly. |
| 🦆 **Taunter** | 3 squeaky toys. Throw one where you're facing; it squeaks three times and shows up on the seekers' radar and Listen ripples. Fool a seeker into a wrong poke nearby for bonus points. Seekers can poke a toy to silence it. |
| 😇 **Saint** | Once a match: stand next to a caught friend's ghost and bring them back as a hider. Ghosts can see the Saint's halo. |

In the lobby the host can pick **1, 2 or 3 seekers**. With more seekers the seeking time is shorter, so it stays fair; at least two people always hide.

### Controls

| | Keyboard | Touch |
|---|---|---|
| Move | Arrow keys or WASD | Drag anywhere on the left |
| Become / unhide / poke | Space | Big button |
| Hop / listen / BOO | E | Small button |
| Sprint (hiders, a few seconds, loud) | Hold Shift | Hold the Sprint button |
| Class power (teleport, toy, revive) | Q | Purple button |
| Talk (hold-to-talk rooms) | Hold V | Talk button |
| Emotes | 1 to 4 | Emote bar |
| Scores | Hold Tab | Tap the "hiding" counter |

### Levels and the locker

Every match gives XP, and there is a new challenge each day. Levels unlock hats, torch colours, transform puffs and ghost trails in the **Locker**. They are only for looks: nobody gets an advantage. Progress is saved in your browser. Sign in with Google (in the Locker) to keep it on all your devices; clearing a browser's data then loses nothing.

New here? Tap **How to Play** for a short hands-on tutorial.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev          # the game:        http://localhost:5173
npm run server:dev   # the game server: http://127.0.0.1:1999 (second terminal)
```

**Practice** and **How to Play** need only the first command, because the whole game runs inside the browser. Quick Join and rooms also need the server.

In development the page looks for the server on port 1999 of the same computer. A deployed build uses its own address.

## Tests

| Command | What it checks |
|---|---|
| `npm run typecheck` | TypeScript for client, server and scripts |
| `npm test` | Rules, hider classes and powers, house generator, online rooms, Quick Join, XP and outfits, account saves (the Supabase rules run in a real Postgres) |
| `npm run sim` | 1,000 bot rounds per difficulty: win rate, broken rules, leaked hiding places (`npm run sim -- 400 normal 3` for 3 seekers) |
| `npm run test:ws` | A live server: join, drop, rejoin, limits (needs `server:dev`) |
| `npm run test:online` | Two real browsers in one room (needs `dev` and `server:dev`) |
| `npm run test:voice` | Two browsers really talking, with a fake microphone (needs `dev` and `server:dev`) |
| `npm run test:audio` | Every sound effect and the music (needs `dev`) |
| `npm run test:ui` | Menus, settings and the whole tutorial (needs `dev`) |
| `npm run test:phone` | Phone sizes, finger-sized buttons, offline Practice (needs `npm run build` and `npx vite preview --port 4173`) |
| `npm run test:powers` | Teleport map, toys, landing light, Saint halo and revive in Practice (needs `dev`) |
| `npm run test:persist` | Game tag, XP and mission progress are still there after closing and reopening the browser (needs `dev`, or `BASE_URL=<site>`) |
| `npm run test:slowphone` | On a slow phone connection the reveal card shows its pictures (needs `npm run build` + `npx vite preview --port 4173`, or `BASE_URL=<site>`) |
| `node scripts/play-test.mjs` | A whole practice match, with screenshots (needs `dev`) |
| `node scripts/creep-test.mjs` | Walking while disguised, and the mic meter (needs `dev`) |

The browser tests use your installed Chrome. Set `CHROME_PATH` if it isn't in the usual place.

## How it works

```
shared/   The game itself: rules, houses, bots. Runs on the server AND in the browser.
server/   Cloudflare Worker. One Durable Object per room, plus one matchmaker.
client/   React screens, Three.js house, Web Audio sound, networking.
art/src/  Python scripts that paint every picture.
scripts/  Simulations and browser tests.
tests/    Unit tests.
```

- **The server decides everything.** Browsers only send inputs such as "walk left" or "poke".
- **Cheating by reading network data doesn't work.** For the seeker, a disguised hider arrives as an ordinary object with the same fields as a real one. The simulation and unit tests check this.
- **Leaving never breaks a round.** A bot takes over right away, and the same browser gets its seat back when it returns.
- **Sounds are made in code.** There are no audio files.

More detail: the full design is in [docs/prompt.md](docs/prompt.md), the art guide in [art/STYLE.md](art/STYLE.md), and current status in [PROGRESS.md](PROGRESS.md).

### Repainting the art

```bash
python art/src/build_all.py   # about 8 minutes; needs numpy, Pillow and the claude-drawing library
```

## Privacy

- The microphone is off until you tap it. Nothing is ever recorded.
- The game server only receives a loudness number from 0 to 1, never sound.
- Voice goes directly from browser to browser, so people you talk with could see your IP address. In public rooms nobody connects to you until you tap the microphone.
- Your voice is only sent to players who are allowed to hear you at that moment.
- Your nickname, colour, volume settings and a random seat key are stored in your own browser.
- Signing in is optional. If you sign in with Google, Supabase stores your account (Google name and email) and one row of game progress: nickname, XP, level, outfit and match counts. Nothing else, and never anything about voice. Other players can't read it.

## Deploying

One Cloudflare Worker (free tier) serves both the game pages and the game server (`/parties/…`, Durable Objects).

```bash
npx wrangler login
npm run deploy        # builds the game, then deploys it; prints the address
```

The deployed game talks to the server at its own address, so it keeps working if the address or domain changes. `VITE_SERVER_HOST` is only needed if the server runs somewhere else.

### Sign-in (optional)

Without these steps the game works the same, and progress stays on each device. Everything below is on free plans that need no card.

1. **Supabase project.** At supabase.com create a free project. In **SQL Editor** paste all of `supabase/schema.sql` and run it.
2. **Google login.** In the Google Cloud console create an OAuth client (type "Web application"). Add this as an authorised redirect URI: `https://<your-project>.supabase.co/auth/v1/callback`. In Supabase → **Authentication → Sign In / Providers → Google**, turn it on and paste the client ID and secret.
3. **Where to come back to.** In Supabase → **Authentication → URL Configuration** set the Site URL to your game's address, and add `http://localhost:5173` to the redirect URLs for local testing.
4. **Tell the game.** In `.env.local` add `VITE_SUPABASE_URL=https://<your-project>.supabase.co` and `VITE_SUPABASE_ANON_KEY=<the anon / publishable key>`, then `npm run deploy`. Both are public values made to sit in the browser; the database rules decide what each player may touch. Never put the `service_role` / secret key here.

Optional server secrets, set with `npx wrangler secret put NAME`:

| Name | Purpose |
|---|---|
| `ADMIN_KEY` | Unlocks the test panel online. Without it, admin is off. |
| `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` | Cloudflare TURN relay, for players whose networks block direct voice connections. |

## Check on real devices

To try it on phones on your home Wi-Fi, run `npm run dev:lan` and `npm run server:lan` (instead of `dev` and `server:dev`), then open the "Network" address Vite prints (like `http://192.168.1.20:5173`) on the phone. Windows may ask to let Node through the firewall: allow it for private networks only. Phones only allow the microphone on HTTPS pages, so voice chat shows as unavailable this way; everything else works. Voice on phones is checked after deploying (Phase 14).

Automated tests can't cover these:

- [ ] Joystick and buttons on a real phone, both ways up
- [ ] Microphone permission: allow, deny, then allow again
- [ ] Sound starts on an iPhone after the first tap
- [ ] Smoothness on a mid-range phone
- [ ] Listen to the music and effects for a full match

## Credits

Every library, service and asset is listed in [CREDITS.md](CREDITS.md). All of them are free to use.
