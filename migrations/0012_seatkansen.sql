-- Hakonundrum is renamed Seatkansen: its release state, scores, plays and saves follow it to the
-- new slug.
UPDATE games SET slug = 'seatkansen' WHERE slug = 'hakonundrum';
UPDATE scores SET game_slug = 'seatkansen' WHERE game_slug = 'hakonundrum';
UPDATE plays SET game_slug = 'seatkansen' WHERE game_slug = 'hakonundrum';
UPDATE saves SET game_slug = 'seatkansen' WHERE game_slug = 'hakonundrum';
