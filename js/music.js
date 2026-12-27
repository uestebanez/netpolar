/**
 * Music player: which song sounds, how fast, and the switch of the music, apart from the one of the effects (js/sounds.js).
 * It starts switched on and the choice is remembered. A browser without audio just stays silent.
 * @module music
 */

import { SONGS } from './music/songs.js';
import { createSynth } from './music/synth.js';

const MUSIC_KEY = 'netpolar.music.v1';
/** Under the effects, which carry information. */
const VOLUME = 0.42;
/** How much faster the song goes when there is almost no time left. */
const HURRY = 1.14;
/** Notes are handed to the audio system this long before they sound, in seconds, and the player looks every so often, in ms. */
const LOOKAHEAD = 0.2;
const CHECK_MS = 50;

let enabled = loadEnabled();
/** Audio context, synthesiser of the song that sounds and master volume; made after the first click or key, as browsers ask. */
let audio = null;
/** Whether the player has already clicked or typed. */
let unlocked = false;
/** Name of the song that must sound (null for silence). */
let wanted = null;
let hurried = false;
/** Next row to play and when, in seconds of the context. */
let row = 0;
let rowTime = 0;
let timer = null;

/**
 * Reads the stored choice.
 * @returns {boolean} False only when the player switched the music off.
 */
function loadEnabled() {
  try {
    return localStorage.getItem(MUSIC_KEY) !== 'off';
  } catch {
    return true;
  }
}

/**
 * Hands over the notes that are about to sound.
 * @returns {void}
 */
function schedule() {
  const song = SONGS[wanted];
  const { context, synth } = audio;
  // After a pause of the page the rows missed are not played all at once.
  rowTime = Math.max(rowTime, context.currentTime + 0.02);
  while (rowTime < context.currentTime + LOOKAHEAD) {
    const rowSeconds = 15 / (song.bpm * (hurried ? HURRY : 1));
    for (const note of song.rows[row]) {
      synth.play(note, rowTime, rowSeconds);
    }
    rowTime += rowSeconds;
    row += 1;
    if (row === song.rows.length) {
      row = song.loopRow;
    }
  }
}

/**
 * Fades out what sounds and starts the wanted song from its beginning, if there is one and the music is on.
 * @returns {void}
 */
function restart() {
  clearInterval(timer);
  timer = null;
  if (audio !== null && audio.synth !== null) {
    const old = audio.synth.output;
    old.gain.setTargetAtTime(0, audio.context.currentTime, 0.08);
    setTimeout(() => old.disconnect(), 800);
    audio.synth = null;
  }
  if (!unlocked || !enabled || wanted === null) {
    return;
  }
  try {
    if (audio === null) {
      const context = new AudioContext();
      const master = context.createGain();
      master.gain.value = VOLUME;
      const limiter = context.createDynamicsCompressor();
      master.connect(limiter).connect(context.destination);
      audio = { context, master, synth: null };
    }
    audio.context.resume().catch(() => {});
    audio.synth = createSynth(audio.context);
    audio.synth.output.connect(audio.master);
    row = 0;
    rowTime = audio.context.currentTime + 0.1;
    schedule();
    timer = setInterval(schedule, CHECK_MS);
  } catch {
    // The game works the same without music.
  }
}

/**
 * Tells whether the music is on.
 * @returns {boolean} True when it is heard.
 */
export function isMusicOn() {
  return enabled;
}

/**
 * Switches the music on or off and remembers it.
 * @param {boolean} on - Whether it must be heard.
 * @returns {void}
 */
export function setMusicOn(on) {
  enabled = on;
  try {
    localStorage.setItem(MUSIC_KEY, on ? 'on' : 'off');
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
  restart();
}

/**
 * Chooses the song. Asking for the one that already sounds does not start it again.
 * @param {keyof typeof SONGS|null} name - Song, or null for silence.
 * @returns {void}
 */
export function playSong(name) {
  hurried = false;
  if (name !== wanted) {
    wanted = name;
    restart();
  }
}

/**
 * Speeds the song up: there is almost no time left. The next song goes at its own speed again.
 * @returns {void}
 */
export function hurrySong() {
  hurried = true;
}

/**
 * Lets the music start with the first click or key, and stops it while the page is out of sight.
 * @returns {void}
 */
export function initMusic() {
  const unlock = () => {
    document.removeEventListener('pointerdown', unlock);
    document.removeEventListener('keydown', unlock);
    unlocked = true;
    // The speaker button may be that first click: its own handler then decides.
    setTimeout(() => {
      if (timer === null) {
        restart();
      }
    }, 150);
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => {
    if (audio === null) {
      return;
    }
    if (document.hidden) {
      audio.context.suspend().catch(() => {});
    } else {
      audio.context.resume().catch(() => {});
    }
  });
}
