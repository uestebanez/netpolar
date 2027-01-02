/**
 * Bootstraps netpolar: creates the game, the console, the topology and the tutor and wires them together.
 * @module main
 */

import { createGame } from './game.js';
import { formatIp } from './engine/ip.js';
import { isForwarding } from './engine/network.js';
import { createConsole } from './ui/console.js';
import { scanStatus } from './shell/nmap.js';
import { addressText, createAddressPicker } from './ui/address-picker.js';
import { createKeypad } from './ui/keypad.js';
import { findAddresses, findServices } from './ui/command-tree.js';
import { createTopology } from './ui/topology.js';
import { createDrawingView } from './ui/drawing-view.js';
import { createTutor } from './ui/tutor.js';
import { showStory } from './ui/story.js';
import { showDialog } from './ui/dialog.js';
import { createClock, formatTime, HURRY_SECONDS } from './ui/clock.js';
import { createTimesTable, showHall } from './ui/hall.js';
import { showMap } from './ui/map.js';
import { learntNotes, showNotes } from './ui/notes.js';
import { preloadScene, showScene } from './ui/scene.js';
import { wireConceptLinks } from './ui/concept.js';
import { showLogin, showPlayer } from './ui/account.js';
import { playerName, playerStorage, watchSaving, saveRecord, fetchRecords } from './player.js';
import { countVisit, countLevelStarted, countLevelSolved } from './stats.js';
import { isSoundOn, setSoundOn, playSound } from './sounds.js';
import { isMusicOn, setMusicOn, playSong, hurrySong, initMusic } from './music.js';
import {
  t,
  getLanguage,
  setLanguage,
  loadStoredLanguage,
  storeLanguage,
  overlayLevel,
  overlayWindowsLevel,
  overlayIndex,
  overlayStory,
} from './i18n.js';

/** What sounds after a command that only reads the machine it runs on, by the name the shells report in both systems. */
const READING_SOUNDS = { 'ip-addr': 'listed', 'ip-route-show': 'listed', 'ip-rule-show': 'listed', 'ip-route-get': 'queried', whois: 'queried' };
/** What sounds when something happens to the packet of a ping, of a trace and of an ssh. */
const PING_SOUNDS = { sent: 'sent', returned: 'returned', lost: 'failed' };
const TRACE_SOUNDS = { hop: 'scanned', returned: 'located', lost: 'failed' };
const SSH_SOUNDS = { sent: 'dialing', arrived: 'connected', lost: 'failed' };
const REFUSED_SOUNDS = { sent: 'dialing', returned: 'failed' };
/** Last seconds of a countdown, which are heard one by one. */
const TICKING_SECONDS = 10;
/** Pause between the sound of a command and the one of a solved level, in milliseconds. */
const SOUND_PAUSE = 600;
/** Time to see the answer of the last command before the result window opens on phones, in milliseconds. */
const RESULT_PAUSE = 700;
/** Time the defeat stays on screen before it can be closed, so that the Enter of a half-typed command does not skip it. */
const DEFEAT_HOLD = 1500;
const STORY_HIDDEN_KEY = 'netpolar.storyHidden.v1';
/** How many uses of commands the notebook had the last time it was opened. */
const NOTES_SEEN_KEY = 'netpolar.notesSeen.v1';
/** Whether the story already opened by itself during this visit. */
let storyAutoShown = false;
/** Whether the warning about the AI agents already opened by itself during this visit. */
let agentsAutoShown = false;
/** Closes that warning (it does nothing when it is not open). */
let closeAgents = () => {};

const game = createGame({ storage: playerStorage });
let currentView = null;
/** Number of ssh animations still on their way; while any runs, the console highlight waits for it to arrive. */
let pendingHostMoves = 0;
/** Level on screen with its texts in the current language and system (null until one is loaded). */
let shownLevel = null;
/** Texts of that level in the current language and system, as loadTexts returns them. */
let shownTexts = [];
/** True when the time ran out, until the player tries again. */
let defeated = false;
/**
 * Time of the attempt that solved the level and what came of it (null until then).
 * @type {{level: string, ms: number, entries: {name: string, ms: number}[], state: ('saving'|'saved'|'guest'|'failed')}|null}
 */
let lastTimes = null;
/** Why the game could not be loaded, kept to show the message again in another language. */
let loadError = null;
/** Grows on every text refresh, so a slower, older one is discarded. */
let textRefresh = 0;
/** System chosen last. The game switches to it when the level restarted for it reaches the screen. */
let wantedSystem = game.getSystem();
/** Level asked for last, which may still be loading (null until the first one is asked for). */
let wantedLevelId = null;
/** Phones, where the keypad replaces the keyboard. Same width as the narrow screens of the CSS. */
const phoneScreen = window.matchMedia('(max-width: 800px) and (pointer: coarse)');
/** What the terminal has answered in this level: the keypad offers the addresses seen there. */
let seenOutput = [];
/** Grows on every level start, so a slower, older one is discarded. */
let levelRequest = 0;
/**
 * Visit to an Academia step from a link in a challenge (null when there is none): step, challenge and page of its card.
 * @type {{to: string, from: string, page: number}|null}
 */
let detour = null;

// Before any widget is created, so they start in the chosen language.
setLanguage(loadStoredLanguage());

/**
 * Answers a command typed in the console: at once, or after the time it takes in reality, with the clock running.
 * @param {string} line - Command line.
 * @returns {import('./ui/console.js').CommandResponse} What the console must print.
 */
function handleCommand(line) {
  // Against the clock, nothing happens until the player says so: neither the time runs nor the network can be explored.
  if (line.trim() !== '' && clock.isPending() && currentView.level.timeLimit !== undefined && !currentView.solved) {
    return { output: t('console.notStarted'), clear: false, dimLines: [] };
  }
  if (line.trim() !== '' && !defeated) {
    startClock();
  }
  const wait = defeated ? null : game.waitOf(line);
  if (wait === null) {
    return runCommand(line);
  }
  return {
    output: wait.head,
    clear: false,
    dimLines: [],
    wait: {
      seconds: wait.seconds,
      status: (done, left) => scanStatus(wait.phase, done, left),
      finish() {
        // Its first line is already on screen.
        const response = runCommand(line);
        return { ...response, output: response.output.split('\n').slice(1).join('\n') };
      },
    },
  };
}

/**
 * Runs a command in the game and applies its effects to the UI, unless the time is over.
 * @param {string} line - Command line.
 * @returns {import('./ui/console.js').CommandResponse} What the console must print.
 */
function runCommand(line) {
  if (clock.check() || defeated) {
    return { output: '', clear: false, dimLines: [] };
  }
  const hiddenBefore = currentView.hiddenHosts.length;
  const outcome = game.run(line);
  // The addresses of the help are made-up examples.
  if (line.trim() !== 'help') {
    seenOutput.push(outcome.output);
  }
  // A successful ssh: the packet travels to the new host first, then the console highlight moves there.
  const entering = outcome.effects.some((effect) => effect.type === 'session' && effect.action === 'push');
  const isSsh = /^\s*ssh(\.exe)?\s/i.test(line);
  const isTrace = outcome.effects.some((effect) => effect.type === 'trace' || effect.type === 'scan');
  let sounds = PING_SOUNDS;
  if (outcome.effects.some((effect) => effect.refused)) {
    sounds = REFUSED_SOUNDS;
  } else if (isSsh) {
    sounds = SSH_SOUNDS;
  } else if (isTrace) {
    sounds = TRACE_SOUNDS;
  }
  const onEvent = (event) => {
    // The packet of an ssh that fails may arrive too: what gets lost then is the reply.
    if (sounds[event] !== undefined && (event !== 'arrived' || entering)) {
      playSound(sounds[event]);
    }
  };
  // A name nobody knows fails before any packet leaves.
  if (isSsh && outcome.output.startsWith('ssh: Could not resolve')) {
    playSound('failed');
  }
  // ip route get sends nothing: it fails when its table has no route.
  const noRoute = outcome.effects.some((effect) => effect.type === 'lookup' && effect.dev === null && !effect.local);
  let animation = Promise.resolve();
  const startsReactor = outcome.effects.some((effect) => effect.type === 'event' && effect.name === 'reactor');
  let clear = false;
  let dimLines = [];
  for (const effect of outcome.effects) {
    if (effect.type === 'clear') {
      clear = true;
    } else if (effect.type === 'dim') {
      dimLines = effect.lines;
    } else if (effect.type === 'ran' && READING_SOUNDS[effect.command] !== undefined) {
      playSound(noRoute ? 'failed' : READING_SOUNDS[effect.command]);
      animation = new Promise((resolve) => setTimeout(resolve, SOUND_PAUSE));
    } else if (effect.type === 'lookup') {
      topology.showLookup(effect);
    } else if (effect.type === 'trace') {
      animation = topology.showTrace(effect, { onEvent });
    } else if (effect.type === 'scan') {
      animation = topology.showScan(effect, { onEvent });
    } else if (effect.type === 'mutate') {
      // What a table answered before the change may no longer be true.
      topology.clearLookup();
    } else if (effect.type === 'animate') {
      if (entering) {
        pendingHostMoves += 1;
        animation = topology.animate(effect, { requestOnly: true, onEvent }).then(() => {
          pendingHostMoves -= 1;
          topology.setConsoleHost(currentView.consoleHost);
          return new Promise((resolve) => setTimeout(resolve, SOUND_PAUSE));
        });
      } else {
        animation = topology.animate(effect, { onEvent });
      }
    }
  }
  applyView(outcome.view);
  if (outcome.view.hiddenHosts.length !== hiddenBefore) {
    animation.then(() => drawingView.refit());
  }
  const scene = startsReactor ? 'reactor' : outcome.view.justSolved ? outcome.view.level.finale : undefined;
  if (scene !== undefined) {
    animation = animation.then(() => showScene(scene, { onStart: () => playSound('reactor'), onLine: () => playSound('located') }));
  }
  if (outcome.view.justSolved) {
    animation.then(() => {
      playSound('solved');
      setTimeout(() => tutor.openResult(), RESULT_PAUSE);
    });
  }
  return { output: outcome.output, clear, dimLines };
}

const clock = createClock(document.getElementById('clock'), { onSecond: handleSecond, onExpire: handleDefeat });

applyStaticTexts();
applySystemLook();

const topology = createTopology(document.getElementById('topology-drawing'));
const drawingView = createDrawingView(document.getElementById('topology'), document.getElementById('topology-drawing'));
const terminal = createConsole(document.getElementById('console'), { getPrompt: () => game.getPrompt(), onCommand: handleCommand, onBusy: (busy) => keypad.setBusy(busy) });
const keypadRoot = document.getElementById('keypad');
const keypad = createKeypad(keypadRoot, {
  getContext: keypadContext,
  onChange: (line) => terminal.setDraft(line),
  onRun: () => terminal.submit(),
  onStop: () => terminal.interrupt(),
});
createAddressPicker(document.getElementById('topology-drawing'), {
  targetAt: topology.targetAt,
  isReady: () => !terminal.isBusy() && (keypadRoot.hidden || keypad.expectsAddress()),
  onPick(choice) {
    if (keypadRoot.hidden) {
      terminal.insertAddress((before) => addressText(before, choice, game.getSystem()));
    } else {
      keypad.addAddress(choice);
    }
  },
});
phoneScreen.addEventListener('change', applyInputMode);
// The style shows the notice on a phone held sideways; once dismissed it stays away until the page is loaded again.
document.getElementById('rotate-dismiss').addEventListener('click', () => {
  document.getElementById('rotate-notice').hidden = true;
});

wireConceptLinks(document.getElementById('tutor'));
const tutor = createTutor(document.getElementById('tutor'), {
  onUndo() {
    topology.clearLookup();
    const view = game.undo();
    applyView(view);
    if (view.justSolved) {
      tutor.openResult();
    }
  },
  onReset() {
    restartLevel();
  },
  onNext() {
    const next = game.nextLevelId();
    if (next !== null) {
      startLevel(next);
    }
  },
  onSkipGroup() {
    const target = game.firstLevelOfNextGroup();
    if (target !== null) {
      startLevel(target);
    }
  },
  onPlay() {
    startClock();
  },
  onOpenLesson(id, page) {
    detour = { to: id, from: currentView.level.id, page };
    startLevel(id);
  },
  onReturn() {
    if (detour !== null) {
      startLevel(detour.from, detour.page);
    }
  },
  onTryMask(prefixLen) {
    const view = game.tryMask(prefixLen);
    applyView(view);
    if (view.justSolved) {
      playSound('solved');
      tutor.openResult();
    }
  },
  onAfterAction() {
    terminal.focus();
  },
});

/**
 * Tells the music of the level on screen.
 * @returns {{calm: string, hurry: string}} Names of its songs: when there is no hurry and while the clock runs down.
 */
function levelSongs() {
  return cachedIndex.groups.find((group) => group.levels.some(({ id }) => id === currentView.level.id)).songs;
}

/**
 * Starts the clock of the attempt, if it is not running yet, and with it the music of the hurry.
 * @returns {void}
 */
function startClock() {
  if (currentView === null || !clock.isPending() || currentView.solved) {
    return;
  }
  clock.start();
  if (currentView.level.timeLimit !== undefined) {
    playSong(levelSongs().hurry);
  }
}

/**
 * Raises the tension as a countdown gets to its end.
 * @param {number} left - Whole seconds left.
 * @returns {void}
 */
function handleSecond(left) {
  if (left === HURRY_SECONDS) {
    hurrySong();
  }
  if (left <= TICKING_SECONDS) {
    playSound('tick');
  }
}

/**
 * Ends an attempt whose time is over: the only way on is another one.
 * @returns {void}
 */
function handleDefeat() {
  closeAgents();
  terminal.interrupt();
  defeated = true;
  topology.clearAnimation();
  playSong(null);
  playSound('detected');
  const text = document.createElement('p');
  text.textContent = t('defeat.text');
  showDialog({ kind: 'defeat', title: t('defeat.title'), content: text, buttonLabel: t('defeat.retry'), holdMs: DEFEAT_HOLD, onClose: restartLevel });
}

/**
 * Explains what happens when the time of the clock runs out.
 * @returns {void}
 */
function showAgents() {
  closeAgents();
  const content = document.createElement('div');
  const isRunning = !clock.isPending() && !currentView.solved && !defeated;
  for (const key of ['agents.watching', 'agents.clock', isRunning ? 'agents.running' : 'agents.again']) {
    const text = document.createElement('p');
    text.textContent = t(key);
    content.append(text);
  }
  closeAgents = showDialog({
    kind: 'agents',
    title: t('agents.title'),
    content,
    buttonLabel: t('agents.close'),
    onClose() {
      closeAgents = () => {};
      terminal.focus();
    },
  });
}

/**
 * Opens the warning about the AI agents by itself, once per visit, on the first challenge.
 * @returns {void}
 */
function introduceAgents() {
  const isFirst = cachedIndex?.groups[0].levels[0].id === currentView.level.id;
  if (isFirst && currentView.level.timeLimit !== undefined && !agentsAutoShown) {
    agentsAutoShown = true;
    showAgents();
  }
}

/**
 * Starts another attempt at the level, straight at the goal and with the clock running.
 * @returns {void}
 */
function restartLevel() {
  topology.clearAnimation();
  seenOutput = [];
  defeated = false;
  lastTimes = null;
  const view = game.reset();
  currentView = view;
  shownLevel = shownLevelOf(view);
  topology.render(shownLevel);
  clock.reset(view.level.timeLimit);
  applyView(view, { resetTutor: true });
  drawingView.refit();
  terminal.reset(bannerFor(view.level));
  keypad.clear();
  startClock();
  terminal.focus();
}

/**
 * Puts the texts of the current language and system on the level of a view.
 * @param {import('./game.js').GameView} view - View returned by the game.
 * @returns {import('./engine/network.js').Level} The level to show.
 */
function shownLevelOf(view) {
  return localizeLevel(view.level, shownTexts);
}

/**
 * Stops the clock of a solved level and takes its time to the hall of fame.
 * @param {string} levelId - Level id.
 * @returns {void}
 */
function recordTime(levelId) {
  lastTimes = { level: levelId, ms: clock.stop(), entries: [], state: 'saving' };
  saveTime();
}

/**
 * Saves the time on the victory card for the player logged in and shows the best ones next to it.
 * @returns {Promise<void>} Resolves when the card is up to date.
 */
async function saveTime() {
  const times = lastTimes;
  times.state = 'saving';
  const isGuest = playerName() === null;
  try {
    if (!isGuest) {
      await saveRecord(times.level, times.ms);
    }
    times.entries = (await fetchRecords())[times.level] ?? [];
    times.state = isGuest ? 'guest' : 'saved';
  } catch {
    times.state = isGuest ? 'guest' : 'failed';
  }
  // Unless the player has moved on.
  if (times === lastTimes) {
    tutor.refreshOutro();
  }
}

/**
 * Lets a guest log in without leaving the level, or shows the window of the player.
 * @returns {void}
 */
function openAccount() {
  if (playerName() !== null) {
    // Loading the page again goes back to the login window.
    showPlayer({ onLeave: () => window.location.reload(), onClose: () => terminal.focus() });
    return;
  }
  showLogin({
    isStart: false,
    onClose() {
      renderPlayer();
      if (playerName() !== null) {
        if (cachedIndex !== null) {
          renderLocation(cachedIndex);
          renderTabs(cachedIndex);
        }
        if (lastTimes !== null) {
          saveTime();
        }
      }
      terminal.focus();
    },
  });
}

/** False while the progress of the player could not be saved. */
let isProgressSaved = true;

/**
 * Shows who is playing in the top bar.
 * @param {boolean} [isSaved] - False when the progress could not be saved.
 * @returns {void}
 */
function renderPlayer(isSaved = true) {
  isProgressSaved = isSaved;
  const button = document.getElementById('player-button');
  const name = playerName() ?? t('account.logIn');
  button.textContent = isSaved ? name : `${name} ⚠`;
  button.title = isSaved ? t('account.title') : t('account.unsaved');
}

/**
 * Opens the hall of fame.
 * @returns {Promise<void>} Resolves when it is on screen.
 */
async function openHall() {
  if (cachedIndex === null) {
    return;
  }
  const own = playerName();
  let records = {};
  let note = own === null ? t('hall.guest') : t('account.who', { name: own });
  try {
    records = await fetchRecords();
  } catch {
    note = t('account.no-server');
  }
  const levels = cachedIndex.groups.flatMap((group) =>
    group.levels.map(({ id, title }) => ({ title: `${group.tab} · ${title}`, entries: records[id] ?? [] })),
  );
  showHall(levels, { own, note, onClose: () => terminal.focus() });
}

/**
 * Opens the map with everything discovered so far, in any challenge.
 * @returns {Promise<void>} Resolves when it is on screen.
 */
async function openMap() {
  if (cachedIndex === null) {
    return;
  }
  const { solved } = game.getSharedProgress();
  const ids = cachedIndex.groups.flatMap((group) => group.levels.map(({ id }) => id)).filter((id) => solved[id]);
  try {
    const [map, ...solvedLevels] = await Promise.all([cachedIndex.map, ...ids].map((id) => loadLocalized(`${id}.json`, localizeLevel)));
    showMap({ map, solvedLevels, view: currentView, onClose: () => terminal.focus() });
  } catch (error) {
    // A map that cannot be loaded must not stop the game.
    console.warn(`The map could not be loaded: ${error.message}`);
  }
}

/**
 * Loads the notebook with what the player has learnt so far.
 * @returns {Promise<import('./ui/notes.js').Note[]>} The notes; rejects when they cannot be loaded.
 */
async function loadNotes() {
  const notes = await loadLocalized('notes.json', (base, [english]) => english ?? base);
  const order = cachedIndex.groups.flatMap((group) => group.levels.map(({ id }) => id));
  const { solved } = game.getSharedProgress();
  return learntNotes(notes, order, [currentView.level.id, ...order.filter((id) => solved[id])]);
}

/**
 * Counts the uses of commands in some notes.
 * @param {import('./ui/notes.js').Note[]} notes - The notes.
 * @returns {number} How many there are.
 */
function countUses(notes) {
  return notes.reduce((total, { uses }) => total + uses.length, 0);
}

/**
 * Marks the button of the notebook when it has something the player has not seen.
 * @returns {Promise<void>} Resolves when the button is up to date.
 */
async function markNotes() {
  try {
    const seen = Number(window.localStorage.getItem(NOTES_SEEN_KEY) ?? 0);
    document.getElementById('notes-button').classList.toggle('has-news', countUses(await loadNotes()) > seen);
  } catch {
    // The mark is only a help.
  }
}

/**
 * Opens the notebook.
 * @returns {Promise<void>} Resolves when it is on screen.
 */
async function openNotes() {
  if (cachedIndex === null || currentView === null) {
    return;
  }
  let notes;
  try {
    notes = await loadNotes();
  } catch (error) {
    // A notebook that cannot be loaded must not stop the game.
    console.warn(`The notebook could not be loaded: ${error.message}`);
    return;
  }
  showNotes(notes, { levelId: currentView.level.id, onClose: () => terminal.focus() });
  document.getElementById('notes-button').classList.remove('has-news');
  try {
    window.localStorage.setItem(NOTES_SEEN_KEY, String(countUses(notes)));
  } catch {
    // Without storage the mark comes back on the next visit.
  }
}

/**
 * Builds what the victory card says about the time.
 * @returns {HTMLElement|null} The time and the best ones, or null when there is no time.
 */
function createTimes() {
  if (lastTimes === null) {
    return null;
  }
  const { ms, entries, state } = lastTimes;
  const own = playerName();
  const box = document.createElement('div');
  box.className = 'card-times';
  const summary = document.createElement('p');
  summary.className = 'card-time';
  summary.textContent = t('hall.yourTime', { time: formatTime(ms, 2) });
  const best = entries.findIndex((entry) => entry.name === own);
  // The list keeps the best time of the player, which may be an older one.
  if (state === 'saved' && best >= 0 && entries[best].ms === Math.max(1, Math.round(ms))) {
    const medal = document.createElement('span');
    medal.textContent = best === 0 ? t('hall.record') : t('hall.place', { place: best + 1 });
    summary.append(' ', medal);
  }
  box.append(summary, createTimesTable(entries, own));
  if (state === 'guest' || state === 'failed') {
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'btn card-save';
    save.textContent = t(state === 'guest' ? 'account.save' : 'account.retry');
    save.addEventListener('click', state === 'guest' ? openAccount : saveTime);
    box.append(save);
  }
  return box;
}

/**
 * Builds the welcome line shown at the top of the console.
 * @param {import('./engine/network.js').Level} level - Current level.
 * @returns {string} Note of the current system in the current language.
 */
function bannerFor(level) {
  return t(game.getSystem() === 'windows' ? 'win.banner' : 'console.banner', { host: level.console });
}

/**
 * Gives the console the look of the system being played (the style reads it from <html data-system>).
 * @returns {void}
 */
function applySystemLook() {
  document.documentElement.dataset.system = game.getSystem();
}

/**
 * Lists what the keypad can offer: only addresses already in sight (network diagram, goal, mask control and answers of
 * the terminal), so it never gives away one that is still to be found.
 * @returns {import('./ui/command-tree.js').CommandContext} Addresses and interfaces on offer.
 */
function keypadContext() {
  if (currentView === null || shownLevel === null) {
    return { addresses: [], devices: [] };
  }
  const { hosts } = currentView.network;
  const known = shownLevel.hosts.filter((host) => host.inside === undefined && !currentView.hiddenHosts.includes(host.name));
  const drawn = [
    // As in the drawing: nothing of a segment nobody knows about, not even the address a router has there.
    ...shownLevel.segments.filter(({ id, inside }) => inside === undefined && currentView.knownSegments.has(id) && !currentView.unlabelledSegments.includes(id)).map((segment) => segment.label),
    ...hosts.filter((host) => known.some(({ name }) => name === host.name))
      .flatMap((host) => host.interfaces.filter((iface) => currentView.knownSegments.has(iface.segment)).flatMap((iface) => iface.addresses.map(({ ip }) => formatIp(ip)))),
  ];
  return {
    ...findServices(seenOutput),
    addresses: findAddresses([...drawn, ...tutor.maskNetworks(), ...shownLevel.goalText, ...seenOutput]),
    // Only a public service has a name of its own: the others are known by their address.
    names: hosts.map(({ name }) => name).filter((name) => /[a-z]\.[a-z]/.test(name)),
    devices: hosts.find((host) => host.name === currentView.consoleHost).interfaces.map((iface) => iface.name),
  };
}

/**
 * Shows the keypad on phones and leaves the keyboard everywhere else. The keypad only knows the Linux commands.
 * @returns {void}
 */
function applyInputMode() {
  const touch = phoneScreen.matches && game.getSystem() === 'linux';
  // Everything fits in one screen without the on-screen keyboard, so this layout goes with the keypad.
  document.documentElement.classList.toggle('one-screen', touch);
  keypadRoot.hidden = !touch;
  drawingView.setCompact(touch);
  tutor.setPopup(touch);
  terminal.setTouchInput(touch);
  keypad.clear();
}

/**
 * Marks the button of the chosen system in the selector.
 * @returns {void}
 */
function renderSystemSwitch() {
  for (const button of document.querySelectorAll('.system-option')) {
    button.setAttribute('aria-pressed', String(button.dataset.system === wantedSystem));
  }
}

/**
 * Switches to the other system: the level restarts, because its console history and ssh sessions
 * belong to the system left behind. Choosing the system already chosen does nothing.
 * @param {import('./game.js').System} system - System chosen.
 * @returns {void}
 */
function chooseSystem(system) {
  if (system === wantedSystem) {
    return;
  }
  wantedSystem = system;
  renderSystemSwitch();
  // With no level asked for yet, the first one already starts on the chosen system.
  if (wantedLevelId !== null) {
    startLevel(wantedLevelId);
  }
}

/**
 * Writes the texts of the page itself (the elements marked in index.html), its language and its title.
 * @returns {void}
 */
function applyStaticTexts() {
  document.documentElement.lang = getLanguage();
  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll('[data-i18n-label]')) {
    node.setAttribute('aria-label', t(node.dataset.i18nLabel));
  }
  for (const node of document.querySelectorAll('[data-i18n-title]')) {
    node.title = t(node.dataset.i18nTitle);
  }
  document.title = shownLevel === null ? t('app.title') : `netpolar - ${shownLevel.title}`;
}

/**
 * Loads a file that may not exist: a translation or a Windows variant of the texts.
 * @param {string} path - Path of the file.
 * @returns {Promise<Object|null>} Its contents, or null when it is missing or broken.
 */
async function loadOptional(path) {
  try {
    const response = await fetch(path, { cache: 'no-cache' });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * Loads the files that change the texts of a file of levels/ for the current language and a system.
 * @param {string} file - File name inside levels/.
 * @param {import('./game.js').System} system - System the texts are for.
 * @returns {Promise<(Object|null)[]>} English, Windows and English Windows files, in the order they
 *   apply; null for those that are not needed or do not exist.
 */
function loadTexts(file, system) {
  const english = getLanguage() === 'en';
  const windows = system === 'windows';
  return Promise.all([
    english ? loadOptional(`levels/en/${file}`) : null,
    windows ? loadOptional(`levels/windows/${file}`) : null,
    english && windows ? loadOptional(`levels/en/windows/${file}`) : null,
  ]);
}

/**
 * Puts the texts of the current language and system on a level.
 * @param {Object} level - Level file as stored (Spanish, Linux).
 * @param {(Object|null)[]} texts - Files returned by loadTexts.
 * @returns {Object} The level with its texts.
 */
function localizeLevel(level, [english, windows, englishWindows]) {
  return overlayWindowsLevel(overlayWindowsLevel(overlayLevel(level, english), windows), englishWindows);
}

/**
 * Puts the texts of the current language and system on the level index.
 * @param {import('./game.js').LevelIndex} index - Index as stored.
 * @param {(Object|null)[]} texts - Files returned by loadTexts.
 * @returns {import('./game.js').LevelIndex} The index with its texts.
 */
function localizeIndex(index, texts) {
  return texts.reduce((localized, translation) => overlayIndex(localized, translation), index);
}

/**
 * Loads a file of levels/ with its texts in the current language.
 * @param {string} file - File name inside levels/.
 * @param {function(Object, (Object|null)[]): Object} apply - Puts the files of loadTexts on the data.
 * @param {import('./game.js').System} [system] - System the texts are for; files without a Windows
 *   variant leave it out.
 * @returns {Promise<Object>} The data; rejects when the file itself cannot be loaded.
 */
async function loadLocalized(file, apply, system = 'linux') {
  const response = await fetch(`levels/${file}`, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`levels/${file}: HTTP ${response.status}`);
  }
  const [base, texts] = await Promise.all([response.json(), loadTexts(file, system)]);
  return apply(base, texts);
}

/**
 * Rewrites everything on screen in the current language. The game, the console history and the card
 * of the tutor stay as they are.
 * @returns {Promise<void>} Resolves when the texts are on screen (or a later refresh took over).
 */
async function refreshTexts() {
  textRefresh += 1;
  const token = textRefresh;
  const levelId = currentView === null ? null : currentView.level.id;
  const system = game.getSystem();
  const [indexTexts, levelTexts] = levelId === null
    ? [null, null]
    : await Promise.all([loadTexts('index.json', system), loadTexts(`${levelId}.json`, system)]);
  if (token !== textRefresh) {
    return;
  }
  if (levelId !== (currentView === null ? null : currentView.level.id) || system !== game.getSystem()) {
    // Another level or system was started while loading: translate that one instead.
    await refreshTexts();
    return;
  }
  if (levelId !== null) {
    cachedIndex = localizeIndex(baseIndex, indexTexts);
    shownTexts = levelTexts;
    shownLevel = shownLevelOf(currentView);
  }
  applyStaticTexts();
  renderPlayer(isProgressSaved);
  terminal.relabel();
  keypad.refresh();
  drawingView.relabel();
  const position = levelId === null ? -1 : groupPositionOf(cachedIndex, levelId);
  const group = position < 0 ? undefined : cachedIndex.groups[position];
  const next = position < 0 ? undefined : cachedIndex.groups[position + 1];
  tutor.relabel(shownLevel, {
    skipTab: levelId === null ? null : skipTabFor(cachedIndex, levelId),
    groupTab: group === undefined ? '' : group.tab,
    nextGroupTab: next === undefined ? null : next.tab,
    returnTitle: cachedIndex === null ? null : returnTitleFor(cachedIndex),
  });
  if (shownLevel !== null) {
    topology.relabel(shownLevel);
    renderLocation(cachedIndex);
    renderTabs(cachedIndex);
  }
  if (loadError !== null) {
    showLoadError(loadError);
  }
}

/**
 * Changes to the other language and remembers it.
 * @returns {void}
 */
function switchLanguage() {
  setLanguage(getLanguage() === 'es' ? 'en' : 'es');
  storeLanguage();
  refreshTexts();
}

/**
 * Finds the title of the challenge the player left to read an Academia step.
 * @param {import('./game.js').LevelIndex} index - Level index in the current language.
 * @returns {string|null} Title of the challenge, or null when the player did not come from one.
 */
function returnTitleFor(index) {
  if (detour === null) {
    return null;
  }
  return index.groups.flatMap((group) => group.levels).find((entry) => entry.id === detour.from).title;
}

/**
 * Pushes a game view to the tutor.
 * @param {import('./game.js').GameView} view - View returned by the game.
 * @param {{resetTutor?: boolean}} [options] - Set resetTutor to restart the tutor panel at the goal.
 * @returns {void}
 */
function applyView(view, options = {}) {
  currentView = view;
  // While an animation plays, the drawing reveals each machine when it answers and applies this at the end.
  topology.setHidden(view.hiddenHosts, view.disguisedHosts);
  topology.setUnlabelled(view.unlabelledSegments);
  topology.setAddresses(view.network.hosts);
  topology.setRouters(view.network.hosts.filter(isForwarding).map((host) => host.name));
  if (pendingHostMoves === 0) {
    topology.setConsoleHost(view.consoleHost);
  }
  if (options.resetTutor) {
    tutor.setLevel(shownLevel, false);
  }
  tutor.setGoals(view.goalStates);
  tutor.setStatus({ canUndo: view.canUndo });
  if (view.justSolved) {
    countLevelSolved(view.level.id, game.getSystem());
    recordTime(view.level.id);
    playSong(levelSongs().calm);
  }
  if (view.justSolved && cachedIndex !== null) {
    tutor.showOutro(buildOutroData(cachedIndex, view));
    renderLocation(cachedIndex);
    renderTabs(cachedIndex);
  }
  terminal.refreshPrompt();
}

/**
 * Shows where the player is in the top bar: "Challenge N of M" ("Step N of M" in training levels), title and one clickable dot per level
 * of the group (the group itself is shown by the active tab).
 * @param {import('./game.js').LevelIndex} index - Level index.
 * @returns {void}
 */
function renderLocation(index) {
  const box = document.getElementById('location');
  box.textContent = '';
  if (currentView === null) {
    return;
  }
  const levelId = currentView.level.id;
  const group = index.groups.find((g) => g.levels.some((l) => l.id === levelId));
  if (group === undefined) {
    return;
  }
  const position = group.levels.findIndex((l) => l.id === levelId);
  const solved = game.getProgress().solved;

  const unit = t(currentView.level.optional ? 'unit.step' : 'unit.challenge');
  const where = document.createElement('span');
  where.textContent = t('location.title', { unit, position: position + 1, total: group.levels.length, title: shownLevel.title });
  const dots = document.createElement('span');
  dots.className = 'location-dots';
  group.levels.forEach((entry, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    const classes = ['location-dot'];
    if (solved[entry.id] !== undefined) {
      classes.push('solved');
    }
    if (i === position) {
      classes.push('current');
    }
    const locked = !game.isLevelUnlocked(entry.id);
    if (locked) {
      classes.push('locked');
      dot.setAttribute('aria-disabled', 'true');
    }
    dot.className = classes.join(' ');
    dot.title = locked ? t('location.lockedTip', { unit: unit.toLowerCase(), position: i }) : entry.title;
    dot.setAttribute('aria-label', t(locked ? 'location.lockedLabel' : 'location.dotLabel', { unit, position: i + 1, title: entry.title }));
    dot.addEventListener('mousedown', (event) => event.preventDefault());
    dot.addEventListener('click', () => {
      if (i !== position && !locked) {
        startLevel(entry.id);
      }
    });
    dots.append(dot);
  });
  box.append(where, dots);
}

/**
 * Finds the position of the group that contains a level.
 * @param {import('./game.js').LevelIndex} index - Level index.
 * @param {string} levelId - Level id.
 * @returns {number} Position of the group in the index, or -1 when the level is not listed.
 */
function groupPositionOf(index, levelId) {
  return index.groups.findIndex((group) => group.levels.some((l) => l.id === levelId));
}

/**
 * Tells whether every level of a group is solved in the current system.
 * @param {{levels: {id: string}[]}} group - Group entry of the level index.
 * @returns {boolean} True when the group has levels and all of them are solved.
 */
function isGroupSolved(group) {
  const solved = game.getProgress().solved;
  return group.levels.length > 0 && group.levels.every((entry) => solved[entry.id] !== undefined);
}

/**
 * Label for the "skip" button of the intro of optional levels: the tab of the next group, if it is playable.
 * Must be called after the level has been loaded in the game.
 * @param {import('./game.js').LevelIndex} index - Level index.
 * @param {string} levelId - Id of the level being shown.
 * @returns {string|null} Tab label (e.g. "Level 1"), or null when there is nowhere to skip to.
 */
function skipTabFor(index, levelId) {
  const position = groupPositionOf(index, levelId);
  if (position < 0 || position + 1 >= index.groups.length || game.firstLevelOfNextGroup() === null) {
    return null;
  }
  return index.groups[position + 1].tab;
}

/**
 * Collects what the victory card needs: whether there is a next level and whether the group was just finished.
 * @param {import('./game.js').LevelIndex} index - Level index.
 * @param {import('./game.js').GameView} view - View of the action that solved the level.
 * @returns {import('./ui/tutor.js').OutroData} Data for the tutor.
 */
function buildOutroData(index, view) {
  const position = groupPositionOf(index, view.level.id);
  const group = index.groups[position];
  const next = position >= 0 ? index.groups[position + 1] : undefined;
  return {
    hasNext: game.nextLevelId() !== null,
    createTimes,
    groupComplete: view.firstSolve && group !== undefined && isGroupSolved(group),
    groupTab: group === undefined ? '' : group.tab,
    nextGroupTab: next === undefined ? null : next.tab,
    nextGroupState: next === undefined ? null : game.groupState(next.id),
  };
}

/**
 * Draws the level tabs in the top bar: the active group is highlighted, finished groups get a tick and
 * locked or not-yet-written groups are greyed out (and do nothing when clicked).
 * @param {import('./game.js').LevelIndex} index - Level index.
 * @returns {void}
 */
function renderTabs(index) {
  const nav = document.getElementById('tabs');
  nav.textContent = '';
  const activePosition = currentView === null ? -1 : groupPositionOf(index, currentView.level.id);
  index.groups.forEach((group, position) => {
    const state = game.groupState(group.id);
    const isActive = position === activePosition;
    const classes = ['tab'];
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.addEventListener('mousedown', (event) => event.preventDefault());
    if (isActive) {
      classes.push('active');
      tab.setAttribute('aria-current', 'page');
    }
    if (state === 'open') {
      const done = isGroupSolved(group);
      if (done) {
        classes.push('done');
      }
      tab.textContent = done ? `✓ ${group.tab}` : group.tab;
      tab.title = group.title;
      tab.addEventListener('click', () => {
        const target = game.firstUnsolvedLevelOf(group.id);
        if (!isActive && target !== null) {
          startLevel(target);
        }
      });
    } else {
      classes.push('locked');
      tab.textContent = `🔒 ${group.tab}`;
      tab.setAttribute('aria-disabled', 'true');
      tab.title = state === 'soon' ? t('tab.soon') : t('tab.lockedTip', { tab: index.groups[position - 1].tab });
    }
    tab.className = classes.join(' ');
    nav.append(tab);
  });
}

let indexPromise = null;
/** @type {import('./game.js').LevelIndex|null} Index as stored (Spanish). */
let baseIndex = null;
/** @type {import('./game.js').LevelIndex|null} Index with its texts in the current language and system. */
let cachedIndex = null;

/**
 * Loads the level index once and caches it.
 * @returns {Promise<import('./game.js').LevelIndex>} The index.
 */
function fetchIndexOnce() {
  if (indexPromise === null) {
    indexPromise = game.loadIndex().then((loaded) => {
      baseIndex = loaded;
      return loaded;
    });
  }
  return indexPromise;
}

/**
 * Shows a fatal loading error in the tutor area.
 * @param {Error} error - What went wrong.
 * @returns {void}
 */
function showLoadError(error) {
  loadError = error;
  const box = document.getElementById('tutor');
  box.textContent = '';
  const message = document.createElement('p');
  message.className = 'load-error';
  message.textContent = t('app.loadError', { message: error.message });
  box.append(message);
}

/**
 * Loads and starts a level on the chosen system. Only the latest call reaches the screen.
 * @param {string} id - Level id.
 * @param {number} [page] - Intro card to open, from 0 (the first by default).
 * @returns {Promise<void>} Resolves when the level is on screen, or when a later call took over.
 */
async function startLevel(id, page = 0) {
  levelRequest += 1;
  const request = levelRequest;
  wantedLevelId = id;
  try {
    const index = await fetchIndexOnce();
    // The step a challenge links to opens even if the player skipped the ones before it.
    if (!game.isLevelUnlocked(id) && !(detour !== null && detour.to === id)) {
      // Levels are played in order: a locked level (e.g. the last one played, from older progress)
      // falls back to the first unsolved level of its group, or to the very first level.
      const group = index.groups.find((g) => g.levels.some((l) => l.id === id));
      const fallback = group !== undefined && game.groupState(group.id) === 'open' ? game.firstUnsolvedLevelOf(group.id) : null;
      id = fallback !== null ? fallback : index.groups[0].levels[0].id;
    }
    // The texts are loaded first, so the level appears on screen already with them.
    const language = getLanguage();
    const system = wantedSystem;
    const [indexTexts, levelTexts] = await Promise.all([loadTexts('index.json', system), loadTexts(`${id}.json`, system)]);
    const view = await game.loadLevel(id, system, () => request === levelRequest);
    if (view === null) {
      return;
    }
    currentView = view;
    cachedIndex = localizeIndex(index, indexTexts);
    shownTexts = levelTexts;
    shownLevel = shownLevelOf(view);
    seenOutput = [];
    defeated = false;
    lastTimes = null;
    clock.reset(view.level.timeLimit);
    playSong(levelSongs().calm);
    setMenuOpen(false);
    applySystemLook();
    topology.render(shownLevel);
    terminal.reset(bannerFor(shownLevel));
    applyInputMode();
    tutor.setSkipTab(skipTabFor(cachedIndex, view.level.id));
    if (detour !== null && detour.to !== id) {
      detour = null;
    }
    tutor.setReturnTitle(returnTitleFor(cachedIndex));
    tutor.setLevel(shownLevel, !view.kept, page, view.kept ? { hasNext: game.nextLevelId() !== null } : null);
    if (view.level.hosts.some(({ services = [] }) => services.some(({ http }) => Object.values(http?.actions ?? {}).some(({ event }) => event === 'reactor')))) {
      preloadScene('reactor');
    }
    if (view.level.finale !== undefined) {
      preloadScene(view.level.finale);
    }
    applyView(view);
    // A solved level shows machines that were hidden when it was drawn.
    drawingView.refit();
    markNotes();
    renderLocation(cachedIndex);
    renderTabs(cachedIndex);
    document.title = `netpolar - ${shownLevel.title}`;
    if (game.getProgress().solved[view.level.id] === undefined) {
      countLevelStarted(view.level.id, game.getSystem());
    }
    terminal.focus();
    if (language !== getLanguage()) {
      refreshTexts();
    }
  } catch (error) {
    if (request === levelRequest) {
      showLoadError(error);
    }
    return;
  }
  // The story belongs to the challenges, not to the training: it opens on the first challenge level
  // reached in this visit, unless the player chose "No volver a mostrar".
  if (!currentView.level.optional && !storyAutoShown && !isStoryHidden()) {
    storyAutoShown = true;
    openStory(introduceAgents);
  } else {
    introduceAgents();
  }
}

/**
 * Chooses the first level to show: the last one played, or the first of the index.
 * @returns {Promise<void>} Resolves when the level is on screen.
 */
async function boot() {
  try {
    const index = await fetchIndexOnce();
    const ids = index.groups.flatMap((group) => group.levels.map((l) => l.id));
    const last = game.lastLevelId();
    await startLevel(last !== null && ids.includes(last) ? last : ids[0]);
  } catch (error) {
    showLoadError(error);
  }
}

/**
 * Tells whether the player chose not to see the story at start-up.
 * @returns {boolean} True when "No volver a mostrar" was checked.
 */
function isStoryHidden() {
  try {
    return window.localStorage.getItem(STORY_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Loads a text of the story in the current language.
 * @param {string} file - File name inside levels/.
 * @returns {Promise<import('./ui/story.js').Story|null>} The text, or null when it is missing or broken: the game works without it.
 */
async function loadTransmission(file) {
  let story;
  let language;
  try {
    // Loaded again if the language changes on the way.
    do {
      language = getLanguage();
      story = await loadLocalized(file, (base, [english]) => overlayStory(base, english));
    } while (language !== getLanguage());
  } catch {
    return null;
  }
  return story;
}

/**
 * Shows the story overlay; saves the "No volver a mostrar" choice on close.
 * @param {function(): void} [onRead] - Called once it is closed, or when it could not be loaded.
 * @returns {Promise<void>} Resolves once the overlay is on screen (or the story could not be loaded).
 */
async function openStory(onRead = () => {}) {
  const story = await loadTransmission('story.json');
  if (story === null) {
    onRead();
    return;
  }
  showStory(story, {
    hidden: isStoryHidden(),
    startLabel: t('story.start'),
    onClose(hidden) {
      try {
        if (hidden) {
          window.localStorage.setItem(STORY_HIDDEN_KEY, '1');
        } else {
          window.localStorage.removeItem(STORY_HIDDEN_KEY);
        }
      } catch {
        // Storage blocked: the choice is simply not remembered.
      }
      terminal.focus();
      onRead();
    },
  });
}

/**
 * Unfolds or folds the top bar on phones, where only the location is always in sight.
 * @param {boolean} open - True to show the levels, the buttons and the system selector.
 * @returns {void}
 */
function setMenuOpen(open) {
  document.documentElement.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
}

const menuButton = document.getElementById('menu-button');
menuButton.addEventListener('mousedown', (event) => event.preventDefault());
menuButton.addEventListener('click', () => setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true'));

const clockButton = document.getElementById('clock');
clockButton.addEventListener('mousedown', (event) => event.preventDefault());
clockButton.addEventListener('click', showAgents);

const mapButton = document.getElementById('map-button');
mapButton.addEventListener('mousedown', (event) => event.preventDefault());
mapButton.addEventListener('click', () => {
  setMenuOpen(false);
  openMap();
});

const notesButton = document.getElementById('notes-button');
notesButton.addEventListener('mousedown', (event) => event.preventDefault());
notesButton.addEventListener('click', () => {
  setMenuOpen(false);
  openNotes();
});

const hallButton = document.getElementById('hall-button');
hallButton.addEventListener('mousedown', (event) => event.preventDefault());
hallButton.addEventListener('click', () => {
  setMenuOpen(false);
  openHall();
});

const playerButton = document.getElementById('player-button');
playerButton.addEventListener('mousedown', (event) => event.preventDefault());
playerButton.addEventListener('click', () => {
  setMenuOpen(false);
  openAccount();
});
watchSaving(renderPlayer);

const storyButton = document.getElementById('story-button');
storyButton.addEventListener('mousedown', (event) => event.preventDefault());
storyButton.addEventListener('click', () => {
  setMenuOpen(false);
  openStory();
});

const musicButton = document.getElementById('music-button');
musicButton.setAttribute('aria-pressed', String(isMusicOn()));
musicButton.addEventListener('mousedown', (event) => event.preventDefault());
musicButton.addEventListener('click', () => {
  setMusicOn(!isMusicOn());
  musicButton.setAttribute('aria-pressed', String(isMusicOn()));
});

const fxButton = document.getElementById('fx-button');
fxButton.setAttribute('aria-pressed', String(isSoundOn()));
fxButton.addEventListener('mousedown', (event) => event.preventDefault());
fxButton.addEventListener('click', () => {
  setSoundOn(!isSoundOn());
  fxButton.setAttribute('aria-pressed', String(isSoundOn()));
  // Lets the player hear what was switched on, and check the volume.
  playSound('sent');
});

const languageButton = document.getElementById('language-button');
languageButton.addEventListener('mousedown', (event) => event.preventDefault());
languageButton.addEventListener('click', switchLanguage);

for (const button of document.querySelectorAll('.system-option')) {
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => chooseSystem(button.dataset.system));
}
renderSystemSwitch();

initMusic();
countVisit();
// The progress of the player decides the first level, so the game waits for them.
showLogin({
  isStart: true,
  switchLanguage,
  onClose() {
    renderPlayer();
    boot();
  },
});
