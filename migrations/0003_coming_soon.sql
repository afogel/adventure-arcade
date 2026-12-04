-- Games are now hidden by default. "Coming soon" is an explicit choice: the cartridge is shown
-- locked, and if a release time is set it unlocks itself at that moment.
-- SQLite can't change a CHECK constraint in place, so the table is rebuilt.
CREATE TABLE games_new (
  slug        TEXT PRIMARY KEY,
  status      TEXT NOT NULL DEFAULT 'hidden' CHECK (status IN ('hidden', 'coming_soon', 'released', 'retired')),
  released_at TEXT,            -- ISO 8601 UTC. In the future = unlocks then.
  updated_at  TEXT NOT NULL
);

-- Games that were "in development" were already shown as coming soon, so they stay visible.
INSERT INTO games_new (slug, status, released_at, updated_at)
SELECT slug, CASE status WHEN 'development' THEN 'coming_soon' ELSE status END, released_at, updated_at
FROM games;

DROP TABLE games;
ALTER TABLE games_new RENAME TO games;
