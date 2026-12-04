-- Release state for each game in src/games/registry.ts. A game with no row is "in development".
CREATE TABLE games (
  slug        TEXT PRIMARY KEY,
  status      TEXT NOT NULL DEFAULT 'development' CHECK (status IN ('development', 'released', 'retired')),
  released_at TEXT,            -- ISO 8601 UTC. In the future = scheduled release.
  updated_at  TEXT NOT NULL
);

-- No accounts: a player is a name plus a secret token kept in the browser's localStorage.
CREATE TABLE players (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  name_key   TEXT NOT NULL UNIQUE,   -- lowercased name, so "Ariel" and "ariel" can't both exist
  avatar     TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE scores (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  game_slug  TEXT NOT NULL,
  player_id  TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  score      INTEGER NOT NULL CHECK (score >= 0),
  kind       TEXT NOT NULL DEFAULT 'play' CHECK (kind IN ('play', 'first', 'best', 'crown')),
  created_at TEXT NOT NULL
);

CREATE INDEX scores_by_game ON scores (game_slug, score DESC);
CREATE INDEX scores_by_player ON scores (player_id, game_slug);
