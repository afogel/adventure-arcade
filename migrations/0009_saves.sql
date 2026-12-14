-- A long game's progress, kept with the player so that their other devices can carry on from
-- it: one save per player and game. `data` is the game's own state as JSON; `saved_at` is when
-- the device saved it (the later of two wins), `progress` how far through it is, 0..1.
CREATE TABLE saves (
  player_id  TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  game_slug  TEXT NOT NULL,
  version    INTEGER NOT NULL,
  progress   REAL NOT NULL DEFAULT 0,
  data       TEXT NOT NULL,
  saved_at   TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (player_id, game_slug)
);
