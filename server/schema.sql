-- Everything the server knows about the players. No email, no address, no real name.
CREATE TABLE IF NOT EXISTS players (
  -- Lower case name, so "Ana" and "ana" are the same player.
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  salt TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  -- What the game saves to go on where the player was, as JSON.
  progress TEXT NOT NULL
);

-- Best time of each player in each level.
CREATE TABLE IF NOT EXISTS records (
  player TEXT NOT NULL,
  level TEXT NOT NULL,
  ms INTEGER NOT NULL,
  PRIMARY KEY (player, level)
);
