-- A player can now be signed in on more than one device: each device has its own token.
-- players.token_hash stays (it is the first device's token), but sign-in looks here.
CREATE TABLE player_tokens (
  token_hash TEXT PRIMARY KEY,
  player_id  TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE INDEX player_tokens_by_player ON player_tokens (player_id);

INSERT INTO player_tokens (token_hash, player_id, created_at)
SELECT token_hash, id, created_at FROM players;

-- A short code shown on a signed-in device and typed on another to sign in there too.
-- Used once, and only for a few minutes.
CREATE TABLE link_codes (
  code_hash  TEXT PRIMARY KEY,
  player_id  TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

-- Counts things worth limiting (wrong link codes, new names) per network, for a short while.
-- Only a hash of the address is kept.
CREATE TABLE rate_hits (
  bucket   TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  at       TEXT NOT NULL
);

CREATE INDEX rate_hits_by_key ON rate_hits (bucket, key_hash, at);
