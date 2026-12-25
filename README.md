# Adventure Arcade

Ariel & Arielle's great Japan × Korea adventure, one silly arcade game at a time.

A game library styled as a shelf of cartridges: pick one, it drops into the console, and the
cabinet boots the game. No login. Save a name and your scores go on the leaderboards.

- **Astro 7** (server-rendered, TypeScript `strictest`) on **Cloudflare Workers**
- **Cloudflare D1** for release state, players and scores
- **GitHub Actions** for lint, typecheck, build and deploy

## Run it locally

```bash
bun install
cp .dev.vars.example .dev.vars   # sets the backoffice passcode for local use
bun run dev                      # applies migrations to a local D1, then starts Astro
```

Open http://localhost:4321. The backoffice is at `/backoffice`.

## How it fits together

| Path                          | What it is                                                            |
| ----------------------------- | --------------------------------------------------------------------- |
| `src/games/registry.ts`       | The list of games (title, stop on the trip, cartridge colour)         |
| `src/games/<slug>/`           | Each game: `index.html`, `main.ts`, `i18n.ts`, generated `assets.js`  |
| `src/games/engine/`           | Shared engine: see below                                              |
| `src/pages/index.astro`       | The library: shelf, hall of fame, latest news                         |
| `src/pages/play/[slug].astro` | The cabinet: game in an iframe plus its high scores                   |
| `src/pages/cabinet/[slug].ts` | Serves game HTML; unreleased games only to the backoffice             |
| `src/pages/backoffice/`       | Release management, moderation and messages, behind a shared passcode |
| `src/pages/api/`              | `player`, `scores`, `leaderboard/[slug]`, `inbox`                     |
| `migrations/`                 | D1 schema                                                             |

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

### Messages

The backoffice (`/backoffice/messages`) sends announcements: to everyone, or to one or a few
chosen players. A player finds them behind the envelope beside their name on the library page,
which shows how many are new; opening the inbox marks them read. The backoffice lists what was
sent, how many players opened each, and can delete one from every inbox. An announcement for
everyone goes to the players who had a name when it was sent, so a new name starts with an empty
inbox. The inbox is kept on the device too, so it can be read with no signal.

A player can answer a message from their inbox, and the backoffice can answer back. Each of
those conversations is between that one player and the arcade, even under an announcement for
everyone: nobody else it was sent to sees it. The backoffice shows them under the announcement,
one per player, marks the ones it hasn't shown before as new (and counts them on its front
page), and can delete a single reply.

Underneath, an announcement is a conversation with one message in it (`migrations/0010_messages.sql`,
`src/lib/messages.ts`): a `threads` row with a `kind` and an audience (`everyone`, or the players in
`thread_members`), its `messages` (each from the arcade or from a player) and, per player, how far
they have read (`thread_reads`). A message with `with_player_id` set is kept between that player and
the arcade; without it, it is for the thread's whole audience. Direct messages and a forum fit the same tables: a new kind in
`src/lib/message-text.ts`, a way for a player to post a message, and a view of a whole thread.

### Languages

The arcade speaks English, Japanese, Korean and Hebrew (`src/i18n/lang.ts`). The picker on the
library page saves the choice in a cookie; without one the browser's own languages decide. Copy is
written in English in the code, and each language has a dictionary from that English to its own
words: `src/i18n/shell.ts` for the pages, each game's `i18n.ts` for the game.

Hebrew is written right to left. The pages are served with `dir="rtl"` and mirror themselves. A
game keeps its layout (the HUD, the buttons and the canvas stay where they are) and only its text
turns: see `engine/i18n.ts`. Hebrew letters come from Handjet, embedded in `engine/font.css` by
`tools/build_hebrew_font.py`.

### Releasing games

In the backoffice each game has one of four states:

- **Hidden** (the default for a new game): not in the library at all.
- **Coming soon**: a locked cartridge on the shelf. Give it a date and time and the cartridge
  shows "OPENS <date>", then unlocks itself at that moment.
- **Released**: playable.
- **Retired**: taken off the shelf; its scores are kept.

Anything that isn't playable yet can be previewed from the backoffice; preview scores are not
saved. You can also generate revocable, optionally expiring test links from a game's card in the
backoffice to share a preview of that single game without giving access to the backoffice.

## Add a game

1. Put the game in `src/games/<slug>/`: `index.html` (markup and styles, with
   `<link rel="stylesheet" href="../engine/font.css">` and `<script type="module" src="./main.ts"></script>`),
   `main.ts` (the code, in strict TypeScript) and `assets.js` (images as data URIs, written by its tool in `tools/`).
   `tools/build-games.mjs` bundles them into one self-contained file; games make no network requests.
2. Use the shared engine in `src/games/engine/` instead of writing these again:

   | Module                          | What it gives a game                                                     |
   | ------------------------------- | ------------------------------------------------------------------------ |
   | `base.css`                      | The page reset, stage, HUD, overlays, panels and buttons every game has  |
   | `dom.ts`                        | `byId`, `canvasById`, `buttonById`, `context2d`                          |
   | `input.ts`                      | `worldPoint`: a tap's place in world pixels                              |
   | `draw.ts`                       | `img`, `pixelPainter`, `textPainter`, `clamp`, `lerp`                    |
   | `loop.ts`                       | `startLoop(update, draw)`: the frame loop                                |
   | `audio.ts`                      | `beep`, the mute button (remembered across games), the shared output     |
   | `arcade.ts`                     | Level buttons, `bestScore`, `stored`, `reportScore(score)`               |
   | `i18n.ts`                       | `gameTranslator`: the game's words in Japanese, Korean and Hebrew        |
   | `cutscene.ts` + `cutscene.css`  | The full-screen, tap-to-turn-the-page opening story                      |
   | `shade.ts`                      | A WebGL lighting pass (Hikarikyu)                                        |
   | `walk.ts` (+ `walk-math.ts`)    | A first-person walk through pictures with depth, in WebGL2 (Tatamystery) |
   | `world.ts`                      | A world to explore: places, hotspots, what is carried, facts that stay   |
   | `explore.ts`                    | Joins a world to the walk view, touch, sound, the save and full screen   |
   | `save.ts`                       | A long game's save: on the device, and on the player's other devices     |
   | `ambience.ts`                   | A place's sound in layers (wind, water, leaves, birds...), cross-fading  |
   | `music.ts` (+ `music-score.ts`) | A score that writes itself in Japanese scales: pad, flute, koto, bell    |
   | `immerse.ts`                    | Full screen, screen kept awake, buttons that go when nothing is touched  |
   | `pause.ts`                      | Pause button and pause overlay with resume and back-to-library controls  |

   Link `../engine/base.css` after `font.css` and keep only what differs in the game's own
   `<style>`. Write the copy in English through `t(...)` from the game's `i18n.ts`, which holds
   its Japanese, Korean and Hebrew dictionaries. Keep the best score under `<slug>.best`. Once `main.ts`
   grows past a thousand lines or so, split it the way the larger games do (`rules.ts` or
   `state.ts`, `config.ts`, `render.ts`, `sfx.ts`).

3. Add an entry to `src/games/registry.ts` (its `country` picks the Japan or Korea shelf) and a
   square cover at `public/covers/<slug>.png`.
   A game held sideways (Narumble!) also sets `landscape: true`: the cabinet gives it a wide
   screen, and on an upright phone the game turns itself a quarter turn.
4. Push. It shows up in the backoffice as "Hidden" until you mark it coming soon or release it.

## Exploring games

A game to wander in and work out (first person, from painted views or photographs, with things
to find or pick up and a state that stays) is mostly data. Tatamystery (`src/games/tatamystery/`)
is the one to copy from:

- **The views** are stops of the walk view (`engine/walk.ts`): a picture, its depth picture, its
  lens and the lamps that light it. `tools/build_tatamystery.py` makes them. A place that can
  look two ways (a lantern lit or not) has a stop for each.
- **The world** (`world.ts`, read by `engine/world.ts`) lists the places and, in each, the
  hotspots: where in the picture, what kind (`go`, `back`, `look`, `take`, `use`), when it is
  there (`when`), what it needs in hand (`needs`) and what it does (`act`): set a fact, give an
  item, go somewhere, say a line, write a clue in the notebook, play a sound, end the visit.
  A place also names the places that look left and right from the same spot (`turns`), its
  sound (`air`: how loud each layer of the ambience is there) and its music (`mood`).
  Tatamystery builds all of this from its stops; a game with puzzles writes it by hand.
- **`explore(...)`** (`engine/explore.ts`) does the rest: dragging to look and on past the edge
  to turn, tapping to walk and touch, the item in hand, the marks over the view (`hints`, and
  `onMarks` for a game's own), the walk between views, the ambience and music crossing over,
  the save after every change, the full screen, and the arcade's bar put away.

The save goes to the device at once and, through the cabinet page, to the arcade
(`/api/saves/<slug>`, the `saves` table), kept with the player's name. Another device signed in
as the same player (a link code) picks it up when it opens the game: whichever copy was saved
last is carried on from. With no name saved or no signal it waits on the device and is sent later.

Write the game's test with `checkWorld` (ways to places that don't exist, items nothing gives,
places nothing leads to) and by playing the world through (`walkthrough`, or as
`tests/engine/tatamystery.test.ts` does, by walking every way).

An iPhone gives a web page no full screen; the arcade has one only when opened from the Home
Screen, and the game's title says so to the players that is true for.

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
python3 tools/build_tatamystery.py   # sheets 200-254 and 260-294: one scene per stop, listed in tools/tatamystery_stops.json; works out each scene's depth (tools/walk_depth.py, needs onnxruntime and fetches a depth model on first run)
python3 tools/build_sakescade.py      # sheets 110-116: barrels, specials (tinted per label), blockers, the three full-screen cutscene pictures (the wall is also title and cover), rack
python3 tools/build_seatkansen.py  # sheets 120-127: passengers, hats, the car, the station, the seat, guest stars, the conductors, the cover
python3 tools/build_kaizoom.py       # sheets 100-108: passengers, captains, ship, deck pieces, pier, lake, race, cameos, cover
python3 tools/build_chiongong.py     # the temple, the monks and the cutscene pictures
python3 tools/build_yoshis_cafe.py   # sheets 140-147: faces (5 moods each), cups, the bar, the three cutscene pictures, cover
python3 tools/build_narumble.py       # sheets 603-609: the seven people of Narumble! (vendor, runner, child, backpacker, Svetlana and Boris, mascot, monk), 24 frames each; sheets 620-629: the ten places
python3 tools/build_kirieizan.py      # sheets 800-810: seven misty Mount Hiei scenes, Ariel & Arielle hikers, wild deer & props, cover, keepsake
python3 tools/build_signsekai.py      # sheets 710-713: Shinsekai night street, 8 iconic 3D signs & rival facades, cast & food icons, square cover
python3 tools/build_kabanzai.py       # sheets 900-903: ryokan room, 20 packable clothes & souvenirs, cover
python3 tools/build_seoulingo.py      # sheets 910-922 (plus Ariel & Arielle from 704): Ariel, Arielle, Molly & TEB, 7 Seoul hosts, 10 drinks & anju, 7 Seoul venue interiors, 4-friend cover
python3 tools/build_uzumaze.py        # sheets 910-913: Naruto Strait, boats & icons, couple portraits, cover
python3 tools/build_aizomatch.py      # sheets 930-933: Bando Shoten workshop, shibori tools & folds, Master Bando & couple portraits, cover
python3 tools/build_murakeep.py       # sheets 940-945: Geiyo Islands chart, towers/ships/keeps/entrepot/sekibune/carrack, cast portraits, candlelit council hall, cover
python3 tools/build_hanoitori.py      # sheets 950-953: Omoide Yokocho yakitori grill backdrop, 4 Hanoi cuts + 4 specials/VIP, Ariel/Arielle/Chef portraits, cover
python3 tools/build_shokkenki.py      # sheets 950-954: Ariel, Arielle, Ramen Chef & Tama-chan lucky cat portraits, 12 ramen/slot icons, Tokyo ramen alley backdrop, cover
```

Hikarikyu's backgrounds, big eggs, glass eggs, trees, flowers and story pictures come from the
sheets; the net, pond, wind pillars, rain and haze are still drawn in code.

`art/preview/` holds the generated strips so you can see what each game got.

## Checks

```bash
bun run check        # binding types, Prettier, ESLint, astro check
bun run test:engine  # unit tests for the engine and the language helpers (tests/engine/)
bun run test:games   # replays every game and compares it with its recording (tests/games/)
```

CI runs all three, and the build, on every pull request and before every deploy.

`test:games` plays each game for 90 seconds on each level with seeded randomness, a frozen clock
and seeded taps, swipes and key presses, and compares the canvas pixels, the page text and the
scores reported with the recordings. CSS animations are held still for the run. A pure refactor
must pass it unchanged; after an intended gameplay change, re-record with
`bun run test:games:record`.

Pixels depend on the machine's text rendering and Chromium, so each recording notes the renderer
it was made with. `--pixels auto` (what CI uses) compares pixels only on a matching machine and
always checks the scores and page text; `bun tools/game-replay.mjs stamp` notes this machine's
renderer in the recordings that pass here. `--jobs 4` plays four games at once.

The replay can't see the page's styles. After moving a game's CSS, run
`bun tools/style-check.mjs --base <git ref> <slug>`, which compares every element's computed
style with the page at that ref.

## Build

`tools/build-games.mjs` bundles and minifies each game's script and styles into its one HTML
file. The cabinet serves a released game with an ETag, so a device that already has it gets an
empty 304 answer instead of the whole game again. Nearly all of a game's size is its pictures.
