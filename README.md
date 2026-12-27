# netpolar

Browser game to learn how to explore an unknown network. It continues the story of [netlab](https://netlab.estebanez.me).

Work in progress: there is a sketch of the first challenge, in Spanish.

## Run it

```
uv run serve.py
```

Then open http://localhost:8001. There is nothing to build or install: plain HTML, CSS and JavaScript modules.

## Where things are

| Path | What it holds |
|---|---|
| `levels/` | The challenges and the story, as JSON. The format is described in `js/engine/network.js` (`Level`, `Goal`). |
| `js/engine/` | The simulated network. |
| `js/shell/` | The commands (`nmap` in `nmap.js`). |
| `js/music/`, `js/music.js` | The songs, the synthesiser and the player. |
| `js/sounds.js` | The sound effects. |
| `js/hall-of-fame.js` | The best times. |
| `art/` | The 3D scene behind the picture of the story. |
| `js/ui/` | What is on screen. |
| `docs/DESIGN.md` | Decisions and open points. |

The music and the effects are made with the Web Audio API: there are no audio files.
