-- A player can answer a message sent to them, and the arcade can answer back. Those messages
-- are between that one player and the arcade, even when the thread is for everyone: `with_player_id`
-- names the player a message is kept between. Null (every message so far) is a message for the
-- thread's whole audience, which is also what a forum's answers will be.
ALTER TABLE messages ADD COLUMN with_player_id TEXT REFERENCES players (id) ON DELETE CASCADE;

CREATE INDEX messages_by_side ON messages (with_player_id, thread_id);

-- When the backoffice last looked at a thread's answers: later ones are shown there as new.
ALTER TABLE threads ADD COLUMN arcade_read_at TEXT;
