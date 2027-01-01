# netpolar

Browser game to learn how to explore an unknown network. It continues the story of [netlab](https://netlab.estebanez.me).

Work in progress: levels 1 to 4 can be played, with two challenges each, in Spanish and English.

## Run it

```
uv run serve.py
```

Then open http://localhost:8001. There is nothing to build or install: plain HTML, CSS and JavaScript modules.

Players and the hall of fame need a second server, which keeps the data in this computer (needs Node.js):

```
npx wrangler d1 execute netpolar --local --file server/schema.sql
npx wrangler dev --port 8002
```

The first command creates the database and is needed only once. Without this server the game can be played as a guest.

## Where things are

| Path | What it holds |
|---|---|
| `levels/` | The challenges and the story, as JSON. The format is described in `js/engine/network.js` (`Level`, `Goal`). |
| `levels/en/` | Their English texts. See "Languages" in `docs/DESIGN.md`. |
| `js/engine/` | The simulated network. |
| `js/shell/` | The commands (`nmap` in `nmap.js`, `curl` in `curl.js`, `whois` in `whois.js`). |
| `js/music/`, `js/music.js` | The songs, the synthesiser and the player. |
| `js/sounds.js` | The sound effects. |
| `js/player.js` | The player: login, progress and best times. |
| `server/` | The server of the players and their times. |
| `art/` | The 3D scenes behind the pictures of the story, the reactor and the fibre link. |
| `js/ui/` | What is on screen. |
| `docs/DESIGN.md` | Decisions and open points. |

The music and the effects are made with the Web Audio API: there are no audio files.
