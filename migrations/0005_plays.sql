-- One row per visit to a game's cabinet, for the backoffice analytics. Scores only exist when
-- someone with a saved name finishes a round, so this is what counts everyone else: visits that
-- never got past the title screen, rounds finished anonymously, and time spent playing.
-- The device makes the id and sends the row again as the visit goes on; each send can only grow
-- the numbers, so a retry or an out-of-order send can't undo anything.
-- No IP address is kept: where a visit came from is only Cloudflare's country / region / city.
CREATE TABLE plays (
  id          TEXT PRIMARY KEY,
  game_slug   TEXT NOT NULL,
  player_id   TEXT REFERENCES players (id) ON DELETE SET NULL,
  started_at  TEXT NOT NULL,   -- ISO 8601 UTC, by the server's clock
  updated_at  TEXT NOT NULL,
  engaged     INTEGER NOT NULL DEFAULT 0,  -- 1 once the game was touched (a tap or a key)
  rounds      INTEGER NOT NULL DEFAULT 0,  -- final scores the game reported
  best        INTEGER,                     -- highest of those, saved name or not
  seconds     INTEGER NOT NULL DEFAULT 0,  -- time with the game on screen and someone playing
  level       INTEGER,         -- difficulty last picked: its place in the game's list, from 0
  level_name  TEXT,            -- and its name, in the player's language
  stage       INTEGER,         -- furthest stage cleared, for games that report stages
  stages      INTEGER,         -- out of how many
  -- Where and how, from the first send of the visit:
  country     TEXT,            -- ISO 3166 code, e.g. JP
  region      TEXT,
  city        TEXT,
  device      TEXT,            -- phone, tablet or desktop
  app         INTEGER,         -- 1 when opened from the home-screen app
  lang        TEXT,            -- the arcade's language for that visitor: en, ja or ko
  local_hour  INTEGER          -- 0-23 on the player's own clock
);

CREATE INDEX plays_by_game ON plays (game_slug, started_at);
CREATE INDEX plays_by_start ON plays (started_at);
CREATE INDEX plays_by_player ON plays (player_id, started_at);
