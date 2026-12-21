-- Shareable test links that grant preview access to a single unreleased game without backoffice
-- access. Only the SHA-256 hash of the token is stored; the link is shown once when created.
CREATE TABLE preview_links (
  id           TEXT PRIMARY KEY,
  token_hash   TEXT NOT NULL UNIQUE,
  game_slug    TEXT NOT NULL,
  label        TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL,
  expires_at   TEXT,
  last_used_at TEXT,
  uses         INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX preview_links_by_game ON preview_links (game_slug, created_at DESC);
CREATE INDEX preview_links_by_expiry ON preview_links (expires_at);
