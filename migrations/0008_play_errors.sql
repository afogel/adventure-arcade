-- Errors a game threw during a visit (none caught them), as the cabinet page counted them, so
-- the analytics can show how often each game crashes, and on which devices. The errors
-- themselves go to the Cloudflare logs (src/lib/log.ts), which only keep them for a few days.
ALTER TABLE plays ADD COLUMN errors INTEGER NOT NULL DEFAULT 0;
