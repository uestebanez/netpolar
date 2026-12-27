-- Everything the server knows about the players. No email, no address, no real name.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  -- Lower case name, so "Ana" and "ana" are the same player.
  handle TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  key_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);

-- Attempts in progress or not claimed by a player yet. They are deleted after a day.
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  level TEXT NOT NULL,
  started INTEGER NOT NULL,
  ms INTEGER
);
CREATE INDEX IF NOT EXISTS attempts_started ON attempts (started);

-- Best time of each player in each level.
CREATE TABLE IF NOT EXISTS times (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level TEXT NOT NULL,
  ms INTEGER NOT NULL,
  PRIMARY KEY (user_id, level)
);
CREATE INDEX IF NOT EXISTS times_level ON times (level, ms);
