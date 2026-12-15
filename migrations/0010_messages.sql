-- Messages. For now the only kind is an announcement: one message from the arcade (written in
-- the backoffice) to everyone or to chosen players, read in the player's inbox.
--
-- The shape is a conversation rather than a notice, so that direct messages and a forum can be
-- added without moving anything: a thread has a kind, an audience, and any number of messages,
-- each from the arcade or from a player. A direct message is a thread between two members; a
-- forum topic is a thread for everyone that players may answer.

CREATE TABLE threads (
  id              TEXT PRIMARY KEY,
  -- 'announcement' today. Checked in the code (src/lib/message-text.ts), not here, so that a
  -- new kind ('dm', 'topic') needs no rebuild of this table.
  kind            TEXT NOT NULL,
  -- 'everyone': every player who had joined when it was sent. 'members': the players in
  -- thread_members, and nobody else.
  audience        TEXT NOT NULL CHECK (audience IN ('everyone', 'members')),
  subject         TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  -- When its newest message was written: what the inbox sorts by, and what "read" is measured
  -- against, so an answer in a thread makes it unread again.
  last_message_at TEXT NOT NULL
);

CREATE INDEX threads_by_latest ON threads (last_message_at DESC);

CREATE TABLE thread_members (
  thread_id TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  PRIMARY KEY (thread_id, player_id)
);

CREATE INDEX thread_members_by_player ON thread_members (player_id);

CREATE TABLE messages (
  id          TEXT PRIMARY KEY,
  thread_id   TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
  -- Who wrote it: 'arcade' (the backoffice; sender_id is null) or 'player'.
  sender_kind TEXT NOT NULL DEFAULT 'arcade' CHECK (sender_kind IN ('arcade', 'player')),
  sender_id   TEXT REFERENCES players (id) ON DELETE SET NULL,
  body        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE INDEX messages_by_thread ON messages (thread_id, created_at);

-- How far each player has read each thread. No row: never opened.
CREATE TABLE thread_reads (
  thread_id TEXT NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  read_at   TEXT NOT NULL,
  PRIMARY KEY (thread_id, player_id)
);

CREATE INDEX thread_reads_by_player ON thread_reads (player_id);
