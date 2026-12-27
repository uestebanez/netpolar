/**
 * The music of the game, written for four channels like the one of the home computers of the late eighties: bass,
 * arpeggios (the notes of a chord played so fast that they sound at once), melody and drums. All of it is original.
 * This file only holds the scores; js/music/synth.js makes the sounds.
 * @module music/songs
 */

/** Rows (sixteenth notes) in a bar. */
export const BAR_ROWS = 16;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Semitones over the root of each kind of chord. */
const CHORDS = { m: [0, 3, 7], M: [0, 4, 7] };

/** Bass figures: "semitones over the root:rows". */
const BASS = {
  rest: '-:16',
  hold: '0:16',
  walk: '0:6 0:2 7:4 12:4',
  drive: '0:2 0:2 12:1 0:1 0:2 0:2 7:1 12:1 0:2 7:2',
  pulse: '0:1 0:1 12:1 0:1 0:1 12:1 0:1 12:1 0:1 0:1 12:1 0:1 0:1 12:1 7:1 12:1',
};

/** Rhythms of the arpeggios: "x" starts the chord, "." lets it sound, "-" silences it. */
const ARPS = {
  rest: '-'.repeat(16),
  pad: 'x...............',
  sparse: 'x..-..x..-..x..-',
  offbeat: '--x.--x.--x.--xx',
  stabs: 'x-x-x..-x-x-x..-',
};

/** Drum bars: kick, snare, closed hat, open hat and tom, one at a time. */
const DRUMS = {
  rest: '................',
  ticks: 'h...h...h...h.h.',
  soft: 'k...h...s..kh...',
  beat: 'k.h.s.hkk.h.s.hh',
  fill: 'k.h.s.hks.stssts',
  rush: 'k.hks.hkk.hks.oh',
  alarm: 'k.kks.kkk.kksskk',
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

/**
 * One note of a score.
 * @typedef {Object} NoteEvent
 * @property {'bass'|'arp'|'lead'|'drums'} channel - Channel that plays it.
 * @property {number} [pitch] - Frequency in Hz (all but the drums).
 * @property {number} rows - How long it lasts.
 * @property {number[]} [chord] - Semitones the arpeggio goes through.
 * @property {string} [drum] - Letter of the drum.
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
 * @returns {NoteEvent[][]} One list per row.
 */
function compileBar([chord, bass, arp, drums, lead]) {
  const rows = Array.from({ length: BAR_ROWS }, () => []);
  const [root, kind] = chord.split(' ');
  for (const { what, row, rows: length } of timeline(BASS[bass])) {
    // Low enough to be felt, high enough for the speakers of a laptop.
    rows[row].push({ channel: 'bass', pitch: pitchOf(`${root}${NOTE_NAMES.indexOf(root) >= 9 ? 1 : 2}`, Number(what)), rows: length });
  }
  for (const match of ARPS[arp].matchAll(/x\.*/g)) {
    rows[match.index].push({ channel: 'arp', pitch: pitchOf(`${root}4`), chord: CHORDS[kind], rows: match[0].length });
  }
  for (const { what, row, rows: length } of timeline(lead)) {
    rows[row].push({ channel: 'lead', pitch: pitchOf(what), rows: length });
  }
  [...DRUMS[drums]].forEach((drum, row) => {
    if (drum !== '.') {
      rows[row].push({ channel: 'drums', drum, rows: 1 });
    }
  });
  return rows;
}

/**
 * Puts the parts of a song one after another.
 * @param {number} bpm - Speed in beats (four rows) per minute.
 * @param {Object<string, string[][]>} parts - Bars of each part.
 * @param {string[]} order - Parts in the order they play.
 * @param {number} loopFrom - Position in that order the song goes back to when it ends.
 * @returns {Song & {loopRow: number}} The song.
 */
function compileSong(bpm, parts, order, loopFrom) {
  const barsOf = (names) => names.flatMap((name) => parts[name]);
  return {
    bpm,
    rows: barsOf(order).flatMap(compileBar),
    loopRow: barsOf(order.slice(0, loopFrom)).length * BAR_ROWS,
  };
}

/** Songs by name: `explore` when there is no hurry and `countdown` while the clock runs down. */
export const SONGS = {
  explore: compileSong(102, EXPLORE_PARTS, ['intro', 'theme', 'chorus', 'silence', 'theme', 'chorus', 'chorus', 'silence'], 1),
  countdown: compileSong(148, COUNTDOWN_PARTS, ['intro', 'theme', 'chase', 'theme', 'chase', 'chase'], 1),
};
