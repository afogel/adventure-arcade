# Adventure Arcade

Ariel & Arielle's great Japan × Korea adventure, one silly arcade game at a time.

A game library styled as a shelf of cartridges: pick one, it drops into the console, and the
cabinet boots the game. No login. Save a name and your scores go on the leaderboards.

- **Astro 7** (server-rendered, TypeScript `strictest`) on **Cloudflare Workers**
- **Cloudflare D1** for release state, players and scores
- **GitHub Actions** for lint, typecheck, build and deploy

## Run it locally

```bash
npm install
cp .dev.vars.example .dev.vars   # sets the backoffice passcode for local use
npm run dev                      # applies migrations to a local D1, then starts Astro
```

Open http://localhost:4321. The backoffice is at `/backoffice`.

## How it fits together

| Path                          | What it is                                                    |
| ----------------------------- | ------------------------------------------------------------- |
| `src/games/registry.ts`       | The list of games (title, stop on the trip, cartridge colour) |
| `src/games/<slug>/`           | Each game: `index.html`, `main.ts`, generated `assets.js`     |
| `src/games/engine/`           | Shared engine: sound, drawing, frame loop, scores, font       |
| `src/pages/index.astro`       | The library: shelf, hall of fame, latest news                 |
| `src/pages/play/[slug].astro` | The cabinet: game in an iframe plus its high scores           |
| `src/pages/cabinet/[slug].ts` | Serves game HTML; unreleased games only to the backoffice     |
| `src/pages/backoffice/`       | Release management and moderation, behind a shared passcode   |
| `src/pages/api/`              | `player`, `scores`, `leaderboard/[slug]`                      |
| `migrations/`                 | D1 schema                                                     |

### Players and the leaderboard

There are no accounts. Saving a name creates a player and stores a secret token in that
browser's `localStorage`; the token is what lets that device post scores under that name.
Scores made before saving a name are kept on the device and posted when the name is saved.
Names are unique. Clearing browser data or switching device means picking a new name.

### Offline play

The arcade works with no signal. A service worker (`public/sw.js`) keeps the library, every
released game and its cabinet page on the device; each visit to the library refreshes that copy.
Scores made offline are queued in `localStorage` with a random reference and the time they were
played, and are sent when the device is back online (on reconnect, or next time the arcade is
opened). The reference makes retries safe: the server never counts the same score twice. A pill
at the bottom of the screen shows when you're offline and how many scores are waiting.
On a phone, "Add to Home Screen" installs it like an app.

The Hall of Fame gives 3 / 2 / 1 points for holding 1st / 2nd / 3rd on each released game.

### Releasing games

In the backoffice each game has one of four states:

- **Hidden** (the default for a new game): not in the library at all.
- **Coming soon**: a locked cartridge on the shelf. Give it a date and time and the cartridge
  shows "OPENS <date>", then unlocks itself at that moment.
- **Released**: playable.
- **Retired**: taken off the shelf; its scores are kept.

Anything that isn't playable yet can be previewed from the backoffice; preview scores are not
saved.

## Add a game

1. Put the game in `src/games/<slug>/`: `index.html` (markup and styles, with
   `<link rel="stylesheet" href="../engine/font.css">` and `<script type="module" src="./main.ts"></script>`),
   `main.ts` (the code, in strict TypeScript) and `assets.js` (images as data URIs, written by its tool in `tools/`).
   `tools/build-games.mjs` bundles them into one self-contained file; games make no network requests.
2. Use the shared engine in `src/games/engine/` for sound, drawing helpers, the frame loop, the
   level buttons and the best score, and report the final score with `reportScore(score)` from
   `engine/arcade.ts`.
3. Add an entry to `src/games/registry.ts` (its `country` picks the Japan or Korea shelf) and a
   square cover at `public/covers/<slug>.png`.
4. Push. It shows up in the backoffice as "Hidden" until you mark it coming soon or release it.

## Character art

The source sprite sheets live in `art/sheets/`. Each game has a small Python script in `tools/`
that cuts the frames it needs out of those sheets, removes the backdrop and writes the result to
the game's `assets.js` (needs `pip install pillow numpy`):

```bash
python3 tools/build_kaiten_chomp.py
python3 tools/build_shibuya_scramble.py
python3 tools/build_onsensei.py
python3 tools/build_omakasher.py
python3 tools/build_uniqlost.py      # also writes the walkable grids from tools/uniqlost_maps.json
python3 tools/build_shikattacku.py
python3 tools/build_golden_gaiden.py  # sheets 50-55
python3 tools/build_sumimasprint.py   # sheets 19-34: streets, her, him, crowd, icons, props, Chabad mobile, cutscene
python3 tools/build_kappaslashi.py    # sheets 60-71: objects (outlines traced), knives, hands, street, shop, keepers, board, story
python3 tools/build_hikarikyu.py      # sheets 80-90: eggs, glass eggs, six backgrounds, trees, the old tree's shape, flowers, story, cover
python3 tools/build_sakescade.py      # sheets 110-116: barrels, specials (tinted per label), blockers, the three full-screen cutscene pictures (the wall is also title and cover), rack
python3 tools/build_hakonundrum.py  # sheets 120-127: passengers, hats, ship, lake and pier, seat, guest stars, captains, cover
python3 tools/build_kaizoom.py       # sheets 100-108: passengers, captains, ship, deck pieces, pier, lake, race, cameos, cover
python3 tools/build_yoshis_cafe.py   # sheets 140-147: faces (5 moods each), cups, the bar, the three cutscene pictures, cover
```

Hikarikyu's backgrounds, big eggs, glass eggs, trees, flowers and story pictures come from the
sheets; the net, pond, wind pillars, rain and haze are still drawn in code.

`art/preview/` holds the generated strips so you can see what each game got.

## Checks

```bash
npm run check        # binding types, Prettier, ESLint, astro check — the same as CI
npm run test:games   # replays every game and compares it with its recording (tests/games/)
```

`test:games` plays each game for 90 seconds on each level with seeded randomness, a frozen clock
and seeded taps, swipes and key presses, and compares the canvas pixels, the page text and the
scores reported with the recordings. A pure refactor must pass it unchanged; after an intended
gameplay change, re-record with `npm run test:games:record`. Pixels depend on the machine's text
rendering, so record and check on the same machine.

ESLint runs typescript-eslint's `strictTypeChecked` and `stylisticTypeChecked` presets plus
Astro's strict accessibility rules, with zero warnings allowed. `astro check` fails on hints.

## Deploy

Two workflows: `ci.yml` checks every pull request, and `deploy.yml` runs on every push to `main`:
it runs the same checks, then applies D1 migrations and deploys the Worker.
One-time setup:

In the GitHub repository settings, add these Actions secrets:

- `CLOUDFLARE_API_TOKEN` with the permissions **Workers Scripts: Edit** and **D1: Edit**
- `CLOUDFLARE_ACCOUNT_ID` (optional when the token only covers one account)
- `ADMIN_PASSCODE`, the backoffice passcode. Each deploy uploads it to Cloudflare as a Worker
  secret; to change it, update the GitHub secret and re-run the Deploy workflow.

The D1 database (`adventure-arcade`) already exists and is referenced in `wrangler.jsonc`.
