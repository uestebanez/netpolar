# netpolar — design

Second campaign of `netlab` (https://netlab.estebanez.me), as a game of its own. In netlab the player repairs a network
that is already drawn. Here the player starts almost blind, discovers the network and draws the map.

Status (2026-12-29): scope agreed with Unai for seven levels. Levels 1 to 3 can be played, with two challenges each, in Spanish and English. Each section says what is agreed,
what is a draft and what is open.

## Decisions

| Topic | Decision |
|---|---|
| Name | `netpolar`. `netrunner` and `netbreak` were dropped: other hacking games already use them. A quick web search found no game or program called netpolar; trademarks were not checked. |
| Repository | A new one, separate from netlab, which is finished and publishes from its `main` branch. |
| Shared code | Starts as a copy of netlab's code, without its levels. No submodule for now: the shared part (engine, shell) is what changes most. To be reconsidered if the same fixes keep being made twice. |
| Web address | `netpolar.estebanez.me`: a CNAME record in DreamHost that points to GitHub Pages. |
| Player data | Own prefix for the saved data instead of `netlab.`, and a GoatCounter site of its own. |
| Link with netlab | netpolar links to netlab, at the start of the story and in the top bar. netlab is not touched any more, so whether its ending links here is open. |
| Publishing | The repository is public and GitHub Pages publishes the `main` branch: whatever is pushed is online in minutes, so Unai is asked before pushing. |
| Usage statistics | GoatCounter, like netlab: visits and challenges started and solved, without cookies (`js/stats.js`). It has a site of its own, `netpolar.goatcounter.com`. Copies on a development computer send nothing. |
| Player | Has just learnt the basics of networks: no big jumps. One new idea per level. |
| Realism | As close as possible to what the player will find in the real world. |
| Addresses | "Internet" uses the ranges reserved for documentation (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24), so nobody scans a real network by copying a command. |
| Permission | The game says, outside the story, that this is only done on real networks with permission. |

## Rivalry and tension

Decided by Unai on 2026-12-27:

- **Music**, switched with the speaker button. Retro, tense and exciting, in the style of the Commodore Amiga, and always original:
  the reference tracks only set the mood and are not in the repository.
- **Effects**, switched apart with a text button, "Fx", crossed out when they are off.
- **Hall of fame** with the best times of each level, so that players compete.
- **Countdown** in some challenges, for example the last one of each level. If the time runs out, everybody dies. In the story,
  AI agents have infiltrated the network of the base and detect the player who takes too long.
- **Later**: improper operations that raise suspicion could also give the player away.

How the sketch does it:

- In challenges with a limit, the clock only starts with the button that starts to play, and no command runs before it (decided by Unai on
  2026-12-28). In the others an unseen clock counts up from the first command, so every one has a time.
- A solved challenge opens as it was left, with its whole network on the drawing. Only the restart button hides it again and starts the clock.
  What was found in a challenge that is not solved is not kept: it would make the next time shorter.
- **Map**, in the top bar: the network discovered in all the challenges, plus what has been found so far in the one on screen. Restarting a solved
  challenge removes nothing from it. `map` in `levels/index.json` names the level whose drawing holds the whole network: when a new challenge
  makes it bigger, it must point to that one.
- **Notebook** ("Libreta"), in the top bar, instead of the Academy of netlab (idea of Unai, 2026-12-28): how each command works, with an example.
  It grows as the player advances: every use of a command names the challenge that presents it (`from` in `levels/notes.json`), and it is there from
  the moment that challenge opens. What belongs to the challenge on screen is marked as new, and a dot on the button tells that there is something
  unread. The clock does not stop while it is open. A new command or option needs its note.
- A window explains the AI agents on entering the first challenge, once per visit, and again by pressing the clock (decided by Unai): when the
  time runs out they detect the player, lock the doors and leave everybody trapped, at the mercy of the mercenaries. So the clock is only seen in
  challenges with a limit.
- A level with `timeLimit` (seconds) counts down. The challenges have 180, and the last ones of levels 2, 3 and 4, which are longer, 240.
- The addresses of a level are always the same (decided by Unai: changing them in each attempt was confusing).
- The hall of fame is shared by all players (see below).
- Every level has music of its own (decided by Unai on 2026-12-28): a calm song and another one for the countdown, which speeds up in the last
  30 seconds. They are scores in `js/music/songs.js`, and `songs` in `levels/index.json` says which ones each level uses: `explore` and
  `countdown` in level 1, `vault` and `vaultHunt` in level 2, with mystery and tension, `signal` and `signalRush` in level 3, like an alarm, and `hangar` and
  `hangarRush` in level 4, like steps behind the player. The calm song must be tense too (Unai, 2027-01-01: quiet ones were discarded, and so
  were waltzes and odd metres): the player is always in danger. A new level needs its pair, and it must not sound like the others (Unai, 2026-12-29: they were too much
  alike): change key, speed, metre and instruments, not only the melody.

## Players and shared times

Decided by Unai on 2026-12-27: the simplest design that lets players go on where they were from any device and share the hall of fame.

- **The game opens with a login window**, every time. It is possible to play without a player: then the progress stays in the browser and
  the times are not saved. A guest can log in later without losing the attempt, and what they solved passes to the player.
- **What is stored**: player name, progress, best time of each level and a fingerprint of the password. No email, no real name, no
  address. The price is that a forgotten password cannot be recovered, so it is written twice when creating
  the player. Players can delete themselves with everything about them.
- **The password never leaves the browser**, because people repeat passwords: the browser turns it into a key with a slow calculation
  (PBKDF2, 600,000 rounds) and the server keeps a salted SHA-256 of it. Doing it in the browser also keeps the server within the 10 ms of
  processor of the free plan.
- **The browser measures the time and the server believes it.** Cheating is accepted: there are no prizes.
- There are no sessions: every request carries the name and the key, which the page keeps in memory until it is closed.
- When the progress cannot be saved, the button of the player shows a warning and the game keeps trying.

`js/player.js` talks to the server. The server (`server/worker.js`, two tables in `server/schema.sql`) is written for Cloudflare Workers and
D1, which is SQLite. The game itself stays in GitHub Pages, like netlab. Supabase was left out because its free projects are paused
after a week with little activity, and a file in the repository because writing to it needs a key that every player would see.

The server runs at `https://netpolar.netpolar.workers.dev`, in the Cloudflare account of Unai, with the free plan. The database is restricted to
the EU, which cannot be changed later. A change in `server/worker.js` is published with `npx wrangler deploy`, apart from the game.

The limit of attempts per player name (30 per minute) is approximate: Cloudflare takes some seconds to count, so a burst gets through.

## Languages

The game is in Spanish and in English. Spanish is the reference, and a text with no translation is shown in Spanish.

- **Where the English is**: the texts of the interface, in `js/i18n.js`; those of each file of `levels/`, in `levels/en/` with the same name.
  A new challenge needs its English file and its title in `levels/en/index.json`. An English list (cards, goals, paragraphs) must have as many
  items as the Spanish one, or it is ignored.
- **The notebook is different**: `levels/en/notes.json` replaces the whole Spanish file, so a change in one must be made in both.
- **Pages read with `curl`** are part of the network, which is not translated. So the level only names the page (`page.logbook`) and its text is in
  `js/i18n.js`, like the names of the machines (`kind.printer`). It changes with the language in the middle of a challenge.
- **What the commands print** is always in English, like the real ones.
- **The button** is in the top bar and also in the login window, which covers the bar.
- **Wording** (agreed with Unai on 2026-12-29): that of netlab, with short and plain sentences. Libreta is Notebook, bitácora is logbook, and domo,
  búnker and lanzadera are dome, bunker and shuttle.

## Levels

| Level | What the player learns | What the player does | New commands | Status |
|---|---|---|---|---|
| 1. Who is there? | To find which machines answer in a network | Explores an unknown internal network, with no NAT on the way | `nmap -sn` | Two challenges sketched |
| 2. What does each one offer? | A machine has several services, each on its port | Looks at the ports and works out what each machine is | `nmap`, `nmap -p-`, `nmap -sV`, `curl` | Two challenges made |
| 3. Which address do I go out with? | NAT: outside they see the router's address, not yours | Finds the way out of the base and gets into a directory that only serves the addresses on its list | `curl ifconfig.me` | Two challenges made |
| 4. What is on the other side? | To find which networks are outside, how big they are and whose | Finds the spaceport, whose address nobody tells, and the ship that is left | `whois`, `nmap -Pn` | Two challenges made |
| 5. Tunnels | To reach a private network through another machine | Enters a machine, finds the private network and gives the ship its order from the own terminal | `ssh -L` | Topic agreed, story to be adapted |
| 6. What is wrong with it? | To tell which program a machine runs and look for its known faults | Finds a system of the troops with a vulnerable program | Open | Topic agreed |
| 7. Breaking in | To exploit a fault with a console like Metasploit's | Enters that system and misleads the troops until the ship arrives | Open | Topic agreed |

The campaign ends in level 7 (decided by Unai on 2026-12-29). The aim is that the player gets the whole picture: how networks are discovered,
how machines, ports and programs are found, and how they are attacked. What they learn must be of use outside the game.

- Every challenge ends with a sentence or two about the defence: how what the player has just done could have been avoided.
- A game of its own about Metasploit is an idea for later, to be decided once level 7 is made. Weak and stolen passwords, which this campaign
  leaves out, would fit there. So the console of level 7 should be a separate piece of code.

NAT comes after levels 1 and 2 on purpose: first the player explores when everything can be seen, and then finds out why
sometimes it cannot. The player discovers NAT but never configures it.

### Level 1

Challenge 1, sketched. The player only knows the own terminal. `ip route` shows two networks, the one of the own cable and another one
behind a router. `nmap -sn` on each one finds the machines that answer, and they appear in the drawing. Nothing says how many there are.
They are drawn as unknown machines, named by their address: what each one is belongs to level 2.

Challenge 2, sketched. In a drawer of the desk with the terminal there was a note with an address, 10.90.7.20. Nobody knows who wrote it or why:
that machine may be important (decided by Unai on 2026-12-28; level 2 shows what it is). The table only has a default route for it.
`traceroute` shows the way, which gives away two things: 10.90.2.203, one of the unknown machines of challenge 1, is a router, and there is a
network in between, 10.90.5.0/24. Exploring that one and the one of the note completes the drawing. Lesson: the own table does not tell
everything that exists. The size of those networks is a guess (`/24`), and the game says so; level 4 shows how to find it out.

A bigger mask than `/24` was dropped as an idea for a challenge: copying the line of the table solves it.

### Level 2

The base needs energy. Order and story decided by Unai on 2026-12-28.

Challenge 1, "La máquina de la nota". `nmap 10.90.7.20` shows port 80, and `curl` reads its page: the logbook of the captain of the base.
Nearly all of it is blacked out. The only line that can be read says that the nuclear generator is controlled from a server of this network,
without saying which one. The other lines stay covered until Unai decides what they say.

Challenge 2, "El generador". The player looks at the ports of the unknown machines, and each one turns into what it is. One of them, 10.90.2.88,
answers but shows no open port: `nmap` only looks at the 1000 most usual ones. `nmap -p-` looks at all of them and finds 41730, but calls it
`unknown`. `nmap -sV` asks the program behind the port (decided by Unai): it is a web server, so `curl` can talk to it. There is a REST API there: `curl` asks for the state of the generator and `curl -X POST` with `/start` switches it on. Lesson: an unusual port hides nothing.

Switching it on opens a window with a photorealistic picture of the reactor that lights up, and three messages in green terminal letters over it
(`js/ui/scene.js`; the scene is in `art/reactor/`).

- `nmap` takes what the real one takes, without limits of the game (decided by Unai: it must be realistic). So `nmap -p-` on a whole network finds
  the generator with a single command. The challenge accepts it, but `nmap` takes as long as it says, with the clock running (decided by Unai):
  about 5 seconds for all the ports of one machine, 23 for a network and 90 for everything. The terminal shows the progress and Ctrl+C stops it.
  It is so in every level.
- What the other machines are was chosen to fill the network and means nothing in the story: printer, database, files, mail, remote desktop
  and telephony. Unai has not confirmed it.
- Rejected: `lynx`, a browser for the terminal, because nobody uses it in reality. `curl` is more realistic.

### Level 3

Agreed with Unai on 2026-12-29. A router joins the domes, through a fibre link, to other installations of the planet: mines of other companies and
science stations. Each one numbered its own network with private addresses, which may be the same as ours, so each one goes out to the fibre with
the address of its router. That is why there is NAT.

Challenge 1, "La salida". The power is back, and machines that were off have started up. `nmap -sn` on the networks already known finds a new one,
10.90.5.254: the router of the fibre, which did not show up in level 1 because it was off. Its page gives the address of a directory of
installations. Lesson: a network changes, so it is explored again.

Challenge 2, "El directorio". The directory, 198.51.100.150, answers `403 Forbidden` to the addresses that are not on its list, and lets anybody add
one with `curl -X POST`. The player adds the one of `ip addr` and is still refused. `curl ifconfig.me` tells the one they see from outside,
203.0.113.70, the router's. With that one on the list, the directory opens.

- `ifconfig.me` is a real service with its real name (decided by Unai: the player must be able to use it outside the game).
- The clue for the next levels is in the directory: there is a spaceport, which may have ships. It is not called a port, so that nobody takes it for a network port (Unai, 2027-01-01).
- When the directory lets the base in, a window shows the planet from outside, with the base very small and the fibre lighting up from it to the
  other installations (idea of Unai; `js/ui/scene.js`, scene in `art/fibre/`).
- The drawing never tells the outer address of the router before `ifconfig.me` does. Until then the segment of the fibre is not drawn (`knownWith`).
- `finale` names the picture of a level. `staysHidden` lists the machines that solving a challenge does not show, because the next one is about them.

Chosen without asking, for Unai to review: the router was off, has a page and is 10.90.5.254; the names in the directory; that the
directory and `ifconfig.me` are in the same network, 198.51.100.128/26, one router away.

Accepted simplification: a real directory would refuse a private address such as 10.90.1.10 instead of adding it.

### Level 4

Agreed with Unai on 2027-01-01. The player looks for the spaceport of the directory, whose address nobody tells, and finds out that there is a
ship left. The spaceport is abandoned (decided by Unai): its machines are still on, but there is nobody to ask for help.

![Network of level 4](img/level-4-network.png)

The upper part is what the player already knows, without changes. The lower one is new: the routers of the other installations, in the network of the
fibre, and the network of the spaceport behind its router.

The drawing of the challenges collapses the base into one box, so that the rest can be read on a phone (agreed with Unai on 2027-01-01). Only the
terminal and the router of the fibre stay out of it. The machines inside still work: they answer `nmap` and count as hops in `traceroute`. "Mapa"
always shows everything, as in the picture above. In the level files, `boxes` defines the box, and `inside` says which machines and segments it
holds.

Challenge 1, "¿De quién es?". The only clue is the address that `ifconfig.me` told, 203.0.113.70. If the router of the base is on the fibre, those of
the other installations are too. `whois` tells whose that address is and how big its block is: 203.0.113.64/27. `nmap -sn` on it finds four new
routers, and `curl` reads the page of each one, which says whose it is. The one of the spaceport, 203.0.113.90, gives the address of its web,
192.0.2.37. Lesson: first find out whose a network is and where it ends, then explore it, and never beyond.

- In level 3 the drawing tells the size of the network of the fibre, which is the answer to the first step. The cable stays there, but its label
  is not seen until `whois` tells it (`labelWhenAsked`), neither in the drawing nor in "Mapa".

- The word CIDR in the introduction opens a window that explains it (asked by Unai on 2027-01-02). Other words can have theirs: add them to
  `js/ui/concept.js`, with an example that gives nothing of the game away.

Challenge 2, "La que no contesta". The web of the spaceport says that the ships are controlled from 192.0.2.45. `nmap` says that the host seems down
and suggests `-Pn` itself, like the real one: a firewall drops the probes. `nmap -Pn` finds port 8080, and `curl` reads the state of the hangar.
Lesson: no answer does not mean no machine, and ignoring `ping` hides a machine but does not protect it.

- It has 240 seconds: with `-Pn` the ports that are filtered do not answer, and `nmap` waits for each one.
- The ship is an automatic freighter with fuel for a single trip (decided by Unai): everybody fits, it needs no crew and there is only one chance.
  The player cannot give it orders yet: that is level 5.
- The level ends with a picture of the freighter in the dark hangar, with its lights coming on.

Chosen without asking, for Unai to review: the new addresses, the texts of the pages, the names in `whois` ("Planetary Fibre Link", "Spaceport") and
that every router of the fibre has a page with the name of its installation.

Accepted simplifications: `whois` only looks for addresses, answers in the format of the North American registry whatever the block, and always gives the exact block (in reality it is sometimes the provider's).

Dropped: a challenge in another site of the same owner, which only repeated `whois` and `traceroute`, and one about outside machines not being able
to start a connection to the player.

### Level 5

Draft (2026-12-29): the private network is the one the ship is controlled from, and the level ends with the order to come, given with
`curl -X POST`, instead of reading the archive.

![Network of level 5](img/level-5-network.svg)

It was drawn before the map of level 4 changed, so it has to be drawn again. It is the map of level 4 plus one private network. The machine in the middle ("Mantenimiento") has a connection in both.

![What an SSH tunnel does](img/ssh-tunnel.svg)

```
ssh -L 8080:10.80.0.77:80 tecnico@198.51.100.161
curl http://localhost:8080
```

The first command opens the tunnel: port 8080 of the own terminal leads to port 80 of the archive. The second one reads the
archive's web page from the own terminal. The tunnel needs an account on the machine in the middle.

- Only `-L` is taught. Each tunnel leads to one place, so its address and port must be found first, with `nmap` from the
  machine in the middle. `-R` (letting the other side reach a service of yours) and `-D` (reaching any service of the other
  network) get at most one sentence.
- The concept of a tunnel must be explained carefully, with a drawing.
- `10.80.0.0/24` is provisional; netlab already uses 10.50.x.x and 10.60.x.x for something else.
- Rejected: finding in one machine the password that opens the next one. It looks like a puzzle, not like a real network.

### Levels 6 and 7

Unai wants the player to identify machines, ports and programs, look for their faults and exploit one. They are two levels because each one has a
single new idea. In the story the ship is already on its way, and the attack misleads the troops to gain time.

- The console is like Metasploit's, a program that gathers ready-made attacks against known faults, reduced to a few commands that work as the real
  ones. The vulnerable program and its fault are invented.
- NAT comes back as the obstacle: in many attacks the attacked machine connects back to the player, and the address of `ip addr` does not work.
- They will be the most expensive levels: a second console has to be simulated.

## Story

Unai leads the story. Nothing is added to it without asking.

What Unai has set:

- It follows netlab's ending: the antenna is repaired and everything is broadcast. Then a transmission of the corporation
  (Halvorsen-Kade) is picked up: it is sending troops to eliminate everyone in the colony, without leaving a trace.
- The colonists and the protagonist leave Thule-9 in one of the shuttles with the little fuel left. It is not enough to leave the
  planet, but it is enough to reach a small scientific base at the south pole that studied the climate. Maybe a way off the
  planet can be found there.
- The base was abandoned years ago for unknown reasons. There is no record of who owned it or what it was for.
- It is a set of domes anchored to the ground, with a generator that feeds them. They are completely sealed, and not only for
  lack of power: they have been welded so that they cannot be opened.
- Only a small dome is open: an emergency bunker with room for everybody. They go in and block the door by physical means.
  It will hold, at least for now.
- Inside there is no power, only green emergency lights and a terminal that runs on the emergency reserve. The game starts
  there: something must be done before they are found.
- The texts are told by the protagonist and have no signature.
- The aim of the campaign (2026-12-29) is to find a ship that still works and order it to come for them. It takes all the levels, not a single one.

### Mission start (draft in Spanish, wording not approved)

The sketch shows a shorter version (`levels/story.json`), without the two details Unai has not confirmed.

> Reparamos la antena y lo contamos todo: los registros, la imagen del pozo y lo que Halvorsen-Kade había hecho en Thule-9.
> Pedimos que alguien contestara.
>
> Unas horas después, la antena captó esto. No iba dirigido a nosotros.
>
> > **TRANSMISIÓN INTERCEPTADA · HALVORSEN-KADE · PRIORIDAD 1**
> >
> > Thule-9 ha emitido. Sale un equipo hacia la colonia.
> > Recoged a los dos prospectores. Que no quede nadie más, ni nada que encontrar.
>
> No esperamos a que llegaran. Subimos los 159 a una lanzadera de carga, con el poco combustible que quedaba. No bastaba
> para salir del planeta, pero sí para llegar al polo sur.
>
> Allí hay una pequeña base científica que estudiaba el clima. La abandonaron hace años y no consta por qué, ni de quién era.
>
> Son varios domos anclados al suelo y un generador. Están sellados: alguien soldó las puertas para que no se pudieran abrir.
>
> Solo queda abierto un domo pequeño, un búnker de emergencia. Cabemos todos. Entramos y bloqueamos la puerta. De momento,
> aguantará.
>
> No hay energía: solo las luces verdes de emergencia y un terminal que funciona con la reserva.
>
> Hay que hacer algo antes de que nos encuentren.

Details of the draft that Unai has not confirmed:

- The two prospectors are to be collected alive. It comes from netlab's level 7 ("Recoger el activo"); Unai's version is that
  everyone is to be eliminated.
- The shuttle is a cargo one, so that 159 people fit (158 colonists and the protagonist).

## What the engine lacks

netlab's packets only carry addresses. Needed, by level:

| Level | New in the engine and the shell |
|---|---|
| 1 | Done: `nmap -sn` and machines that appear out of nothing. |
| 2 | Done: services with ports on each machine; `nmap` for ports and for the programs behind them; `curl`, also with `-X POST`. |
| 3 | Done: NAT (the router changes the source address and remembers each connection to return the replies); web services with a list of addresses. |
| 4 | Done: `whois`; machines that drop the probes of `ping` and `nmap`; `nmap -Pn`; a segment whose label is learnt later than its cable; part of the network drawn as a single box. |
| 5 | Accounts in `ssh`; tunnels with `-L`. |

New commands must also be added to the phone keypad.

## Addresses from the drawing

Pressing an address or a machine on the drawing writes its IP at the cursor of the terminal, without running the command
(`js/ui/address-picker.js`).

- A machine with several addresses opens a menu: the game never decides which one is right.
- A network takes its mask only where the command accepts one: `10.0.3.0/24`, or `10.0.3.0 mask 255.255.255.0` in the
  `route add` of Windows.
- It replaces an address just before the cursor, half typed or complete.
- On phones it works only when the command expects an address, like the keypad.

## Installing the tools

A short card, the first time each tool appears, says how to get it on a real computer. Inside the game it is already installed.

- `whois` does not come with Windows. Microsoft offers one in Sysinternals:
  https://learn.microsoft.com/en-us/sysinternals/downloads/whois
- `nmap` does not come with Windows, nor with many Linux distributions.
- The `winget` package names (`Microsoft.Sysinternals.Whois`, `Insecure.Nmap`) come from third-party lists. Check them, and the
  output format of the Windows `whois`, on a real Windows before publishing.

## Open points

1. The challenges of levels 5, 6 and 7, and whether levels 1 and 2 need a third one.
   What the covered lines of the logbook say.
2. The details of the story of levels 5 to 7. Level 5 was designed before the polar base existed: it assumes an account given by the
   corporation. That has to be reconciled with an abandoned spaceport.
3. Whether Windows mode stays. It doubles the versions of each text; `whois` is no longer a reason to drop it.
4. How long each countdown lasts, and which challenges have one.
