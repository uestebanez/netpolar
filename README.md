# netpolar

Browser game to learn how to explore an unknown network. It continues the story of [netlab](https://netlab.estebanez.me).

Work in progress: there is a sketch of the first challenge, in Spanish.

## Run it

```
uv run serve.py
```

Then open http://localhost:8001. There is nothing to build or install: plain HTML, CSS and JavaScript modules.

That server only gives files, so the times stay in the browser. To try the players and the shared hall of fame (needs Node.js):

```
npx wrangler d1 execute netpolar --local --file server/schema.sql
npx wrangler dev --port 8002
```

Then open http://localhost:8002. The first command creates the database in this computer and is needed only once.

## Where things are

| Path | What it holds |
|---|---|
| `levels/` | The challenges and the story, as JSON. The format is described in `js/engine/network.js` (`Level`, `Goal`). |
| `js/engine/` | The simulated network. |
| `js/shell/` | The commands (`nmap` in `nmap.js`). |
| `js/music/`, `js/music.js` | The songs, the synthesiser and the player. |
| `js/sounds.js` | The sound effects. |
| `js/hall-of-fame.js` | The best times, shared or of this browser. |
| `server/` | The server: players and shared times. |
| `art/` | The 3D scene behind the picture of the story. |
| `js/ui/` | What is on screen. |
| `docs/DESIGN.md` | Decisions and open points. |

The music and the effects are made with the Web Audio API: there are no audio files.
