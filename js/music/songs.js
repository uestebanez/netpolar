/**
 * The music of the game, written for four channels like the one of the home computers of the late eighties: bass,
 * arpeggios (the notes of a chord played so fast that they sound at once, or one by one), melody and drums. All of it is original.
 * This file only holds the scores; js/music/synth.js makes the sounds.
 * @module music/songs
 */

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Semitones over the root of each kind of chord. */
const CHORDS = { m: [0, 3, 7], M: [0, 4, 7], d: [0, 3, 6], x: [0, 3, 7, 11], j: [0, 4, 7, 11], n: [0, 3, 7, 10], s: [0, 5, 7, 12] };

/** Bass figures: "semitones over the root:rows". Those of a song in 6/8 or in 3/4 have bars of 12 rows instead of 16, and
 * those of a song in 7/8 have 14. */
const BASS = {
  rest: '-:16',
  hold: '0:16',
  walk: '0:6 0:2 7:4 12:4',
  drive: '0:2 0:2 12:1 0:1 0:2 0:2 7:1 12:1 0:2 7:2',
  heart: '0:2 0:6 0:2 0:6',
  creep: '0:3 0:3 1:2 0:3 0:3 -1:2',
  engine: '0:1 0:1 12:1 0:1 0:1 12:1 0:1 0:1 6:1 0:1 0:1 12:1 0:1 0:1 7:1 6:1',
  pulse: '0:1 0:1 12:1 0:1 0:1 12:1 0:1 12:1 0:1 0:1 12:1 0:1 0:1 12:1 7:1 12:1',
  bounce: '-:2 0:2 -:2 0:2 -:2 0:2 -:2 0:1 12:1',
  swell: '0:12',
  sway: '0:6 7:6',
  skip: '0:4 7:2 12:4 7:2',
  waltz: '0:4 -:8',
  stride: '0:4 7:4 12:4',
  limp: '0:2 0:2 12:2 0:2 0:2 7:1 12:1 10:2',
  stagger: '0:1 0:1 0:1 -:1 12:2 0:1 0:1 0:1 -:1 7:2 10:1 12:1',
};

/** Rhythms of the arpeggios: "x" starts the chord, "." lets it sound, "-" silences it. A digit plays a single note of the chord. */
const ARPS = {
  rest: '-'.repeat(16),
  pad: 'x...............',
  sparse: 'x..-..x..-..x..-',
  offbeat: '--x.--x.--x.--xx',
  stabs: 'x-x-x..-x-x-x..-',
  uneven: 'x.-x.-x.-x.-x-x-',
  spark: '0123120301231203',
  drift: '3.....1.....',
  bells: '0..2..3..2..',
  rise: '0.1.2.3.2.1.',
  turns: '-...2...3...',
  crank: '0.2.1.3.2.1.',
  cogs: '0.20.10.20.123',
  shouts: 'x-..x-..x-..xx',
};

/** Drum bars: kick, snare, closed hat, open hat and tom, one at a time. */
const DRUMS = {
  rest: '................',
  ticks: 'h...h...h...h.h.',
  soft: 'k...h...s..kh...',
  beat: 'k.h.s.hkk.h.s.hh',
  fill: 'k.h.s.hks.stssts',
  heart: 'k..k....k..k....',
  sneak: 'k..kh...h..kh.h.',
  hunt: 'k.hkh.s.hkh.s.hh',
  rush: 'k.hks.hkk.hks.oh',
  alarm: 'k.kks.kkk.kksskk',
  floor: 'k.o.k.oskho.k.os',
  climb: 'k.o.k.oskssktsts',
  breath: 'k.....h..h..',
  swing: 'k..h.hs..h..',
  dust: 'k.......h...',
  waltz: 'k...h.h.s...',
  seven: 'k.h.s.h.k.s.hh',
  sprint: 'k.hks.h.kks.ts',
  topple: 'k.s.k.s.ststtt',
};

/**
 * Bars of the calm theme and of the countdown one. Each bar is [chord, bass, arpeggio, drums, melody]; the melody is
 * "note:rows", with "-" for a silence.
 */
const EXPLORE_PARTS = {
  intro: [
    ['E m', 'hold', 'rest', 'rest', '-:16'],
    ['E m', 'walk', 'sparse', 'rest', '-:16'],
    ['C M', 'walk', 'sparse', 'ticks', '-:16'],
    ['B M', 'walk', 'sparse', 'ticks', '-:12 B3:2 D#4:2'],
  ],
  theme: [
    ['E m', 'drive', 'sparse', 'soft', 'E4:6 G4:2 F#4:4 B3:4'],
    ['E m', 'drive', 'sparse', 'soft', 'E4:8 -:4 D4:2 E4:2'],
    ['C M', 'drive', 'sparse', 'soft', 'G4:6 E4:2 C4:4 E4:4'],
    ['D M', 'drive', 'sparse', 'soft', 'D4:4 F#4:4 A4:8'],
    ['A m', 'drive', 'sparse', 'soft', 'A4:6 C5:2 B4:4 A4:4'],
    ['E m', 'drive', 'sparse', 'soft', 'E4:8 -:4 G4:2 A4:2'],
    ['B M', 'drive', 'sparse', 'soft', 'B4:6 A4:2 F#4:4 D#4:4'],
    ['B M', 'drive', 'sparse', 'fill', 'B3:12 -:4'],
  ],
  chorus: [
    ['E m', 'drive', 'offbeat', 'beat', 'B4:3 E5:3 G5:2 F#5:4 E5:4'],
    ['D M', 'drive', 'offbeat', 'beat', 'D5:6 A4:2 F#4:8'],
    ['C M', 'drive', 'offbeat', 'beat', 'C5:3 E5:3 G5:2 E5:4 C5:4'],
    ['B M', 'drive', 'offbeat', 'beat', 'D#5:8 B4:8'],
    ['E m', 'drive', 'offbeat', 'beat', 'E5:3 G5:3 B5:2 A5:4 G5:4'],
    ['G M', 'drive', 'offbeat', 'beat', 'D5:6 B4:2 G4:8'],
    ['A m', 'drive', 'offbeat', 'beat', 'A4:4 C5:4 E5:4 A5:4'],
    ['B M', 'drive', 'offbeat', 'fill', 'F#5:6 D#5:2 B4:8'],
  ],
  silence: [
    ['E m', 'hold', 'pad', 'ticks', '-:16'],
    ['F M', 'hold', 'pad', 'ticks', '-:8 C5:4 A4:4'],
    ['E m', 'hold', 'pad', 'ticks', 'B4:12 -:4'],
    ['B M', 'walk', 'pad', 'fill', '-:8 F#4:4 D#4:4'],
  ],
};

const COUNTDOWN_PARTS = {
  intro: [
    ['E m', 'pulse', 'rest', 'ticks', '-:16'],
    ['E m', 'pulse', 'stabs', 'ticks', '-:16'],
    ['F M', 'pulse', 'stabs', 'rush', '-:16'],
    ['B M', 'pulse', 'stabs', 'fill', '-:8 B4:2 C5:2 D5:2 D#5:2'],
  ],
  theme: [
    ['E m', 'pulse', 'offbeat', 'rush', 'E5:2 B4:1 E5:1 G5:2 F#5:2 E5:2 B4:2 D5:2 E5:2'],
    ['E m', 'pulse', 'offbeat', 'rush', '-:4 E5:2 D5:2 B4:4 G4:4'],
    ['F M', 'pulse', 'offbeat', 'rush', 'F5:2 C5:1 F5:1 A5:2 G5:2 F5:2 C5:2 E5:2 F5:2'],
    ['F M', 'pulse', 'offbeat', 'rush', '-:4 F5:2 E5:2 C5:4 A4:4'],
    ['A m', 'pulse', 'offbeat', 'rush', 'A4:2 C5:2 E5:2 A5:6 G5:2 E5:2'],
    ['C M', 'pulse', 'offbeat', 'rush', 'G5:4 E5:4 C5:2 D5:2 E5:4'],
    ['B M', 'pulse', 'offbeat', 'rush', 'D#5:2 F#5:2 B5:4 A5:2 F#5:2 D#5:4'],
    ['B M', 'pulse', 'offbeat', 'fill', 'B4:1 C5:1 B4:1 A#4:1 B4:4 D#5:4 F#5:4'],
  ],
  chase: [
    ['E m', 'pulse', 'stabs', 'alarm', 'E4:1 -:1 E4:1 -:1 F4:2 E4:2 -:8'],
    ['F M', 'pulse', 'stabs', 'alarm', 'F4:1 -:1 F4:1 -:1 G4:2 F4:2 -:8'],
    ['G M', 'pulse', 'stabs', 'alarm', 'G4:1 -:1 G4:1 -:1 A4:2 G4:2 -:8'],
    ['B M', 'pulse', 'stabs', 'fill', 'B4:4 C5:4 D#5:4 F#5:4'],
  ],
};

/** Level 2: something is hidden in the network. The same tune creeps while the player looks around and hunts when the clock runs. */
const VAULT_PARTS = {
  intro: [
    ['D m', 'heart', 'rest', 'heart', '-:16'],
    ['D x', 'heart', 'pad', 'heart', '-:16'],
    ['D m', 'heart', 'rest', 'heart', '-:12 A4:2 G#4:2'],
    ['G# d', 'heart', 'pad', 'heart', '-:16'],
  ],
  whisper: [
    ['D m', 'creep', 'uneven', 'sneak', 'D5:3 C#5:3 A4:6 -:4'],
    ['D x', 'creep', 'uneven', 'sneak', '-:4 F4:2 G#4:2 A4:8'],
    ['A# M', 'creep', 'uneven', 'sneak', 'D5:3 F5:3 E5:6 -:4'],
    ['G# d', 'creep', 'uneven', 'sneak', 'D5:4 B4:4 G#4:8'],
    ['D m', 'creep', 'uneven', 'sneak', 'D5:3 C#5:3 A4:4 D5:2 F5:4'],
    ['G m', 'creep', 'uneven', 'sneak', 'A#4:6 A4:2 G4:8'],
    ['D# M', 'creep', 'uneven', 'sneak', 'G4:4 A#4:4 D#5:8'],
    ['A M', 'creep', 'uneven', 'fill', 'E5:4 C#5:4 A4:6 -:2'],
  ],
  hollow: [
    ['D x', 'hold', 'pad', 'ticks', '-:8 C#5:8'],
    ['D# M', 'hold', 'pad', 'ticks', '-:8 A#4:8'],
    ['D x', 'hold', 'pad', 'heart', 'A4:3 G#4:3 A4:10'],
    ['G# d', 'heart', 'pad', 'fill', '-:8 F4:4 E4:4'],
  ],
  chase: [
    ['D m', 'engine', 'uneven', 'hunt', 'D5:3 C#5:3 D5:2 F5:3 E5:3 D5:2'],
    ['D m', 'engine', 'uneven', 'hunt', 'A4:3 G#4:3 A4:6 -:4'],
    ['D# M', 'engine', 'uneven', 'hunt', 'D#5:3 D5:3 D#5:2 G5:3 F5:3 D#5:2'],
    ['D m', 'engine', 'uneven', 'hunt', 'D5:3 C#5:3 A4:6 -:4'],
    ['A# M', 'engine', 'uneven', 'hunt', 'F5:3 D5:3 A#4:2 F5:4 G5:4'],
    ['G m', 'engine', 'uneven', 'hunt', 'A#5:3 A5:3 G5:2 D5:8'],
    ['G# d', 'engine', 'stabs', 'hunt', 'G#5:3 F5:3 D5:2 B4:3 D5:3 F5:2'],
    ['A M', 'engine', 'stabs', 'fill', 'E5:4 C#5:4 A4:2 A#4:2 C#5:2 E5:2'],
  ],
  alarm: [
    ['D m', 'engine', 'stabs', 'rush', 'D5:1 -:1 D5:1 -:1 D#5:2 D5:2 -:8'],
    ['G# d', 'engine', 'stabs', 'rush', 'G#4:1 -:1 G#4:1 -:1 B4:2 D5:2 -:8'],
    ['D m', 'engine', 'stabs', 'rush', 'F5:1 -:1 F5:1 -:1 E5:2 D5:2 -:8'],
    ['A M', 'engine', 'stabs', 'fill', 'C#5:4 E5:4 G5:4 A5:4'],
  ],
};

/**
 * Level 3: the base finds out that it is not alone. A slow song in 6/8 and in a major key, open like the sky, and a bright race with the
 * same chords.
 */
const SIGNAL_PARTS = {
  intro: [
    ['A j', 'swell', 'drift', '-', '-:12'],
    ['D j', 'swell', 'drift', '-', '-:12'],
    ['A j', 'swell', 'bells', '-', '-:12'],
    ['E s', 'swell', 'bells', '-', '-:6 B4:6'],
  ],
  call: [
    ['A j', 'sway', 'rise', 'breath', 'C#5:6 B4:2 A4:4'],
    ['D j', 'sway', 'rise', 'breath', 'F#4:4 A4:2 C#5:6'],
    ['F# n', 'sway', 'rise', 'breath', 'E5:6 C#5:4 B4:2'],
    ['E s', 'sway', 'rise', 'breath', 'B4:10 -:2'],
    ['A j', 'sway', 'rise', 'breath', 'C#5:6 E5:4 F#5:2'],
    ['D j', 'sway', 'rise', 'breath', 'A5:6 F#5:6'],
    ['B n', 'sway', 'rise', 'breath', 'D5:4 C#5:2 B4:6'],
    ['E s', 'sway', 'rise', 'breath', 'E5:10 -:2'],
  ],
  answer: [
    ['G j', 'skip', 'rise', 'swing', 'B4:4 D5:2 F#5:6'],
    ['D j', 'skip', 'rise', 'swing', 'E5:4 F#5:2 A5:6'],
    ['A j', 'skip', 'rise', 'swing', 'G#5:4 E5:2 C#5:6'],
    ['E s', 'skip', 'rise', 'swing', 'B4:4 C#5:2 E5:6'],
    ['G j', 'skip', 'rise', 'swing', 'B5:6 A5:2 F#5:4'],
    ['D j', 'skip', 'rise', 'swing', 'A5:6 E5:2 F#5:4'],
    ['B n', 'skip', 'rise', 'swing', 'D5:4 F#5:2 A5:6'],
    ['E s', 'skip', 'rise', 'swing', 'B5:10 -:2'],
  ],
  horizon: [
    ['A j', 'swell', 'bells', '-', 'E5:12'],
    ['G j', 'swell', 'bells', '-', 'F#5:12'],
    ['D j', 'swell', 'drift', '-', 'C#5:6 A4:6'],
    ['E s', 'swell', 'drift', '-', '-:12'],
  ],
};

const SIGNAL_RUSH_PARTS = {
  intro: [
    ['F# n', 'rest', 'spark', 'ticks', '-:16'],
    ['D j', 'rest', 'spark', 'ticks', '-:16'],
    ['A M', 'bounce', 'spark', 'floor', '-:16'],
    ['E s', 'bounce', 'spark', 'climb', '-:8 E5:2 F#5:2 G#5:2 B5:2'],
  ],
  race: [
    ['F# n', 'bounce', 'spark', 'floor', 'C#6:3 A5:3 F#5:2 A5:4 C#6:4'],
    ['D j', 'bounce', 'spark', 'floor', 'B5:3 A5:3 F#5:2 A5:8'],
    ['A M', 'bounce', 'spark', 'floor', 'C#6:3 A5:3 E5:2 A5:4 B5:4'],
    ['E s', 'bounce', 'spark', 'floor', 'G#5:3 B5:3 E5:2 B5:8'],
    ['F# n', 'bounce', 'spark', 'floor', 'C#6:3 A5:3 F#5:2 A5:4 C#6:4'],
    ['D j', 'bounce', 'spark', 'floor', 'D6:3 C#6:3 A5:2 F#5:8'],
    ['B n', 'bounce', 'spark', 'floor', 'F#5:2 A5:2 B5:2 D6:6 C#6:4'],
    ['E s', 'bounce', 'spark', 'climb', 'B5:4 G#5:4 B5:4 E6:4'],
  ],
  flight: [
    ['D j', 'bounce', 'stabs', 'floor', 'F#5:6 A5:6 C#6:4'],
    ['E M', 'bounce', 'stabs', 'floor', 'B5:6 G#5:6 E5:4'],
    ['F# n', 'bounce', 'stabs', 'floor', 'A5:6 C#6:6 E6:4'],
    ['A M', 'bounce', 'stabs', 'climb', 'C#6:8 B5:4 A5:4'],
  ],
};

/**
 * Level 4: a hangar where nobody works any more. A slow waltz in F minor, like a music box that somebody left wound up, and a limping race
 * in bars of seven, which never lets the player settle.
 */
const HANGAR_PARTS = {
  intro: [
    ['F m', 'swell', 'turns', '-', '-:12'],
    ['C# j', 'swell', 'turns', '-', '-:12'],
    ['F m', 'swell', 'turns', 'dust', '-:12'],
    ['C M', 'swell', 'turns', 'dust', '-:8 G4:4'],
  ],
  box: [
    ['F m', 'waltz', 'turns', 'dust', 'G#4:4 C5:4 F5:4'],
    ['D# M', 'waltz', 'turns', 'dust', 'D#5:8 A#4:4'],
    ['C# j', 'waltz', 'turns', 'dust', 'C5:4 C#5:4 F5:4'],
    ['G# M', 'waltz', 'turns', 'dust', 'D#5:12'],
    ['A# m', 'waltz', 'turns', 'dust', 'C#5:6 C5:2 A#4:4'],
    ['F m', 'waltz', 'turns', 'dust', 'C5:8 G#4:4'],
    ['G d', 'waltz', 'turns', 'dust', 'A#4:4 G4:4 C#5:4'],
    ['C M', 'waltz', 'turns', 'dust', 'C5:6 A#4:2 G4:4'],
  ],
  dance: [
    ['F m', 'stride', 'crank', 'waltz', 'F5:6 G5:2 G#5:4'],
    ['C# j', 'stride', 'crank', 'waltz', 'G#5:4 F5:4 C5:4'],
    ['D# M', 'stride', 'crank', 'waltz', 'G5:6 F5:2 D#5:4'],
    ['C m', 'stride', 'crank', 'waltz', 'D#5:8 C5:4'],
    ['A# m', 'stride', 'crank', 'waltz', 'F5:4 C#5:4 A#4:4'],
    ['G# M', 'stride', 'crank', 'waltz', 'C5:4 D#5:4 G#5:4'],
    ['C# j', 'stride', 'crank', 'waltz', 'F5:8 C#5:4'],
    ['C M', 'stride', 'crank', 'waltz', 'E5:4 G5:4 -:4'],
  ],
  empty: [
    ['F m', 'swell', 'turns', '-', '-:4 C5:8'],
    ['C# j', 'swell', 'turns', '-', '-:12'],
    ['A# m', 'swell', 'turns', 'dust', '-:4 C#5:8'],
    ['C s', 'swell', 'turns', 'dust', '-:12'],
  ],
};

const HANGAR_RUSH_PARTS = {
  intro: [
    ['F m', 'limp', 'cogs', '-', '-:14'],
    ['F m', 'limp', 'cogs', 'seven', '-:14'],
    ['C# M', 'limp', 'cogs', 'seven', '-:14'],
    ['C M', 'limp', 'cogs', 'topple', '-:8 C5:2 C#5:2 E5:2'],
  ],
  limp: [
    ['F m', 'limp', 'cogs', 'seven', 'F5:2 G#5:2 C6:4 A#5:2 G#5:2 G5:2'],
    ['F m', 'limp', 'cogs', 'seven', 'F5:6 C5:2 D#5:2 F5:4'],
    ['D# M', 'limp', 'cogs', 'seven', 'G5:2 A#5:2 D#6:4 C#6:2 A#5:2 G5:2'],
    ['D# M', 'limp', 'cogs', 'seven', 'A#5:8 G5:2 D#5:4'],
    ['C# M', 'limp', 'cogs', 'seven', 'F5:2 G#5:2 C#6:4 C6:2 G#5:2 F5:2'],
    ['A# m', 'limp', 'cogs', 'seven', 'C#6:4 A#5:4 F5:2 C#5:4'],
    ['G d', 'limp', 'cogs', 'seven', 'G5:2 A#5:2 C#6:2 A#5:2 G5:2 A#5:4'],
    ['C M', 'limp', 'cogs', 'topple', 'C6:4 G5:4 E5:2 G5:4'],
  ],
  engine: [
    ['F m', 'stagger', 'shouts', 'sprint', 'C6:1 -:1 C6:1 -:1 G#5:4 F5:2 G#5:4'],
    ['F# M', 'stagger', 'shouts', 'sprint', 'C#6:1 -:1 C#6:1 -:1 A#5:4 F#5:2 A#5:4'],
    ['F m', 'stagger', 'shouts', 'sprint', 'C6:1 -:1 C6:1 -:1 G#5:4 C6:2 F6:4'],
    ['C M', 'stagger', 'shouts', 'topple', 'E6:4 C6:4 A#5:2 G5:4'],
  ],
};

/**
 * One note of a score.
 * @typedef {Object} NoteEvent
 * @property {'bass'|'arp'|'lead'|'drums'} channel - Channel that plays it.
 * @property {number} [pitch] - Frequency in Hz (all but the drums).
 * @property {number} rows - How long it lasts.
 * @property {number[]} [chord] - Semitones the arpeggio goes through.
 * @property {string} [drum] - Letter of the drum.
 * @property {string} [voice] - Instrument that plays it, by the names of js/music/synth.js (the one named like the channel by default).
 */

/**
 * A song ready to play.
 * @typedef {{bpm: number, rows: NoteEvent[][]}} Song - Speed and notes that start in each row.
 */

/**
 * Converts a note to its frequency.
 * @param {string} name - Note with its octave ("F#4").
 * @param {number} [shift] - Semitones to add.
 * @returns {number} Frequency in Hz.
 */
function pitchOf(name, shift = 0) {
  const [, letter, octave] = /^([A-G]#?)(\d)$/.exec(name);
  return 440 * 2 ** ((NOTE_NAMES.indexOf(letter) - 9 + (Number(octave) - 4) * 12 + shift) / 12);
}

/**
 * Splits "x:rows" items and says in which row each one starts.
 * @param {string} text - Items separated by spaces.
 * @returns {{what: string, row: number, rows: number}[]} The items, silences left out.
 */
function timeline(text) {
  let row = 0;
  return text.split(' ').map((item) => {
    const [what, length] = item.split(':');
    const entry = { what, row, rows: Number(length) };
    row += entry.rows;
    return entry;
  }).filter(({ what }) => what !== '-');
}

/**
 * Turns one bar into the notes that start in each of its rows.
 * @param {string[]} bar - [chord, bass, arpeggio, drums, melody].
 * @param {Object<string, string>} voices - Instrument of each channel that does not use its usual one.
 * @returns {NoteEvent[][]} One list per row.
 */
function compileBar([chord, bass, arp, drums, lead], voices) {
  // Four beats of four rows, three of four, two of six or seven of two.
  const rows = Array.from({ length: ARPS[arp].length }, () => []);
  const [root, kind] = chord.split(' ');
  for (const { what, row, rows: length } of timeline(BASS[bass])) {
    // Low enough to be felt, high enough for the speakers of a laptop.
    rows[row].push({ channel: 'bass', pitch: pitchOf(`${root}${NOTE_NAMES.indexOf(root) >= 9 ? 1 : 2}`, Number(what)), rows: length });
  }
  for (const match of ARPS[arp].matchAll(/([x\d])\.*/g)) {
    const single = match[1] !== 'x';
    const steps = CHORDS[kind];
    const shift = single ? steps[match[1] % steps.length] + 12 * Math.floor(match[1] / steps.length) : 0;
    rows[match.index].push({ channel: 'arp', pitch: pitchOf(`${root}4`, shift), chord: single ? undefined : steps, rows: match[0].length });
  }
  for (const { what, row, rows: length } of timeline(lead)) {
    rows[row].push({ channel: 'lead', pitch: pitchOf(what), rows: length });
  }
  [...(DRUMS[drums] ?? '')].forEach((drum, row) => {
    if (drum !== '.') {
      rows[row].push({ channel: 'drums', drum, rows: 1 });
    }
  });
  for (const note of rows.flat().filter(({ channel }) => voices[channel] !== undefined)) {
    note.voice = voices[note.channel];
  }
  return rows;
}

/**
 * Puts the parts of a song one after another.
 * @param {number} bpm - Speed in beats (four rows) per minute.
 * @param {Object<string, string[][]>} parts - Bars of each part.
 * @param {string[]} order - Parts in the order they play.
 * @param {number} loopFrom - Position in that order the song goes back to when it ends.
 * @param {Object<string, string>} [voices] - Instrument of each channel that does not use its usual one.
 * @returns {Song & {loopRow: number}} The song.
 */
function compileSong(bpm, parts, order, loopFrom, voices = {}) {
  const rowsOf = (names) => names.flatMap((name) => parts[name]).flatMap((bar) => compileBar(bar, voices));
  return {
    bpm,
    rows: rowsOf(order),
    loopRow: rowsOf(order.slice(0, loopFrom)).length,
  };
}

/** Songs by name. Each level has two, named in levels/index.json: one when there is no hurry and another one while the clock runs down. */
export const SONGS = {
  explore: compileSong(102, EXPLORE_PARTS, ['intro', 'theme', 'chorus', 'silence', 'theme', 'chorus', 'chorus', 'silence'], 1),
  countdown: compileSong(148, COUNTDOWN_PARTS, ['intro', 'theme', 'chase', 'theme', 'chase', 'chase'], 1),
  vault: compileSong(92, VAULT_PARTS, ['intro', 'whisper', 'hollow', 'whisper', 'hollow'], 1),
  vaultHunt: compileSong(132, VAULT_PARTS, ['intro', 'chase', 'alarm', 'chase', 'whisper', 'alarm'], 1),
  signal: compileSong(88, SIGNAL_PARTS, ['intro', 'call', 'answer', 'horizon', 'call', 'answer', 'answer', 'horizon'], 1, { bass: 'round', arp: 'glass', lead: 'flute' }),
  signalRush: compileSong(128, SIGNAL_RUSH_PARTS, ['intro', 'race', 'flight', 'race', 'flight', 'flight'], 1, { arp: 'glass', lead: 'hollow' }),
  hangar: compileSong(112, HANGAR_PARTS, ['intro', 'box', 'dance', 'empty', 'box', 'dance', 'dance', 'empty'], 1, { bass: 'round', arp: 'chime', lead: 'reed' }),
  hangarRush: compileSong(156, HANGAR_RUSH_PARTS, ['intro', 'limp', 'engine', 'limp', 'engine', 'engine'], 1, { bass: 'growl', arp: 'arp', lead: 'brass' }),
};
