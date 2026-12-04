-- Scores made offline are queued on the device and sent when it reconnects. Each carries a
-- random reference so a retry (say, the reply got lost on hotel wifi) can't count it twice.
ALTER TABLE scores ADD COLUMN client_ref TEXT;

CREATE UNIQUE INDEX scores_by_client_ref ON scores (player_id, client_ref) WHERE client_ref IS NOT NULL;
