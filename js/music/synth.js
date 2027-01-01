/**
 * Four-channel synthesiser with the character of the Amiga: short waves of eight bits, two channels to each side, chords
 * played as fast arpeggios and a filter that takes the edge off. It works on any audio context, also one that renders to memory.
 * @module music/synth
 */

/** Samples in one cycle of a wave. */
const WAVE_LENGTH = 64;
/** Rate the drums are made at: low on purpose, it gives them their grain. */
const DRUM_RATE = 14000;
/** Time each note of an arpeggio sounds: one screen refresh of a television. */
const ARP_STEP = 0.02;
/** Side of each channel (-1 left, 1 right). The original was all or nothing, which tires with headphones. */
const SIDES = { bass: -0.35, arp: 0.6, lead: -0.45, drums: 0.3 };
const FADE = 0.006;

/** Level of each instrument. */
const LEVELS = { bass: 0.42, arp: 0.13, lead: 0.2, drums: 0.5, round: 0.5, glass: 0.2, flute: 0.26, hollow: 0.15, chime: 0.24, reed: 0.2, growl: 0.36, brass: 0.19 };

/**
 * Rounds a sample to eight bits.
 * @param {number} value - Sample from -1 to 1.
 * @returns {number} The same sample with 256 levels.
 */
function toEightBits(value) {
  return Math.max(-1, Math.min(1, Math.round(value * 127) / 127));
}

/**
 * Makes a buffer from a function.
 * @param {BaseAudioContext} context - Audio context.
 * @param {number} length - Samples.
 * @param {number} rate - Sample rate.
 * @param {function(number): number} sampleAt - Gives each sample, by position.
 * @returns {AudioBuffer} The buffer.
 */
function makeBuffer(context, length, rate, sampleAt) {
  const buffer = context.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = toEightBits(sampleAt(i));
  }
  return buffer;
}

/**
 * Makes the wave of each instrument with pitch.
 * @param {BaseAudioContext} context - Audio context.
 * @returns {Object<string, AudioBuffer>} One cycle of each wave: the usual one of each channel and those a song may choose instead.
 */
function makeWaves(context) {
  const wave = (shape) => makeBuffer(context, WAVE_LENGTH, context.sampleRate, (i) => shape(i / WAVE_LENGTH));
  return {
    // A saw with a square under it: dark and full.
    bass: wave((x) => 0.55 * (1 - 2 * x) + 0.4 * (x < 0.5 ? 1 : -1)),
    // A narrow pulse, thin enough to leave room for the rest.
    arp: wave((x) => (x < 0.25 ? 0.9 : -0.3)),
    // Half saw, half sine: it sings over the rest without hurting.
    lead: wave((x) => 0.5 * (1 - 2 * x) + 0.45 * Math.sin(2 * Math.PI * x) + 0.1 * Math.sin(6 * Math.PI * x)),
    // Almost only the note itself: soft and deep.
    round: wave((x) => 0.8 * Math.sin(2 * Math.PI * x) + 0.18 * Math.sin(4 * Math.PI * x)),
    // High overtones over a clean note, like a small bell.
    glass: wave((x) => 0.6 * Math.sin(2 * Math.PI * x) + 0.22 * Math.sin(8 * Math.PI * x) + 0.12 * Math.sin(14 * Math.PI * x)),
    // Air and little else.
    flute: wave((x) => 0.75 * Math.sin(2 * Math.PI * x) + 0.16 * Math.sin(4 * Math.PI * x) + 0.08 * Math.sin(6 * Math.PI * x)),
    // A square: bright and hollow.
    hollow: wave((x) => (x < 0.5 ? 0.75 : -0.75)),
    // The comb of a music box: the note and overtones far above it.
    chime: wave((x) => 0.62 * Math.sin(2 * Math.PI * x) + 0.2 * Math.sin(12 * Math.PI * x) + 0.14 * Math.sin(20 * Math.PI * x)),
    // Only odd overtones, softer and softer: wood and breath.
    reed: wave((x) => 0.7 * Math.sin(2 * Math.PI * x) + 0.24 * Math.sin(6 * Math.PI * x) + 0.12 * Math.sin(10 * Math.PI * x)),
    // A saw that folds over itself: an engine that does not want to start.
    growl: wave((x) => 0.8 * Math.sin(2 * Math.PI * x + 1.6 * Math.sin(2 * Math.PI * x)) + 0.18 * (1 - 2 * x)),
    // Overtones that fall slowly, like a horn.
    brass: wave((x) => [1, 2, 3, 4, 5, 6].reduce((sum, k) => sum + (0.5 / k ** 0.8) * Math.sin(2 * Math.PI * k * x), 0)),
  };
}

/**
 * Makes the drums.
 * @param {BaseAudioContext} context - Audio context.
 * @returns {Object<string, AudioBuffer>} Buffers by letter: kick, snare, closed hat, open hat and tom.
 */
function makeDrums(context) {
  const drum = (seconds, shape) => makeBuffer(context, Math.round(seconds * DRUM_RATE), DRUM_RATE, (i) => shape(i / DRUM_RATE));
  const noise = () => Math.random() * 2 - 1;
  /** Phase of a tone that falls from `from + low` to `low` Hz. */
  const falling = (time, from, low, speed) => 2 * Math.PI * (low * time + (from / speed) * (1 - Math.exp(-speed * time)));
  let previous = 0;
  const hiss = () => {
    const sample = noise();
    const bright = (sample - previous) / 2;
    previous = sample;
    return bright;
  };
  return {
    k: drum(0.24, (time) => Math.sin(falling(time, 170, 46, 32)) * Math.exp(-time * 13)),
    s: drum(0.2, (time) => 0.7 * noise() * Math.exp(-time * 22) + 0.45 * Math.sin(falling(time, 90, 180, 30)) * Math.exp(-time * 26)),
    h: drum(0.05, (time) => 0.5 * hiss() * Math.exp(-time * 90)),
    o: drum(0.22, (time) => 0.5 * hiss() * Math.exp(-time * 16)),
    t: drum(0.22, (time) => 0.8 * Math.sin(falling(time, 110, 92, 18)) * Math.exp(-time * 14)),
  };
}

/**
 * Creates the synthesiser.
 * @param {BaseAudioContext} context - Audio context.
 * @returns {{output: GainNode, play: function(import('./songs.js').NoteEvent, number, number): void}} Its output, not connected to
 *   anything yet, and the function that plays a note at a time, given the seconds a row lasts.
 */
export function createSynth(context) {
  const output = context.createGain();
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 6500;
  filter.connect(output);
  const waves = makeWaves(context);
  const drums = makeDrums(context);
  const channels = Object.fromEntries(Object.entries(SIDES).map(([name, side]) => {
    const panner = context.createStereoPanner();
    panner.pan.value = side;
    panner.connect(filter);
    return [name, panner];
  }));
  // The melody repeats itself, quieter, on the other side.
  const echo = context.createDelay(1);
  const echoLevel = context.createGain();
  echoLevel.gain.value = 0.3;
  const echoSide = context.createStereoPanner();
  echoSide.pan.value = 0.6;
  echo.connect(echoLevel).connect(echoSide).connect(filter);
  echoLevel.connect(echo);
  channels.lead.connect(echo);

  /**
   * Plays a drum.
   * @param {string} letter - Which one.
   * @param {number} time - When, in seconds of the context.
   * @returns {void}
   */
  function playDrum(letter, time) {
    const source = context.createBufferSource();
    source.buffer = drums[letter];
    const level = context.createGain();
    level.gain.value = LEVELS.drums;
    source.connect(level).connect(channels.drums);
    source.start(time);
  }

  return {
    output,
    play({ channel, pitch, chord, drum, rows, voice = channel }, time, rowSeconds) {
      if (channel === 'drums') {
        playDrum(drum, time);
        return;
      }
      const end = time + rows * rowSeconds;
      const source = context.createBufferSource();
      source.buffer = waves[voice];
      source.loop = true;
      const rate = (pitch * WAVE_LENGTH) / context.sampleRate;
      source.playbackRate.setValueAtTime(rate, time);
      const level = context.createGain();
      const peak = LEVELS[voice];
      level.gain.setValueAtTime(0, time);
      level.gain.linearRampToValueAtTime(peak, time + FADE);
      if (chord !== undefined) {
        for (let step = 1; time + step * ARP_STEP < end; step += 1) {
          source.playbackRate.setValueAtTime(rate * 2 ** (chord[step % chord.length] / 12), time + step * ARP_STEP);
        }
        level.gain.setTargetAtTime(peak * 0.45, time + FADE, 0.18);
      } else if (channel === 'bass') {
        level.gain.setTargetAtTime(peak * 0.5, time + FADE, 0.12);
      } else if (channel === 'arp') {
        // A single note is plucked: it dies away by itself.
        level.gain.setTargetAtTime(peak * 0.12, time + FADE, 0.16);
      } else {
        level.gain.setTargetAtTime(peak * 0.7, time + FADE, 0.25);
        // Long notes start to tremble after a moment, as a singer would.
        if (rows >= 4) {
          const vibrato = context.createOscillator();
          vibrato.frequency.value = 5.5;
          const depth = context.createGain();
          depth.gain.setValueAtTime(0, time);
          depth.gain.linearRampToValueAtTime(rate * 0.009, time + 0.35);
          vibrato.connect(depth).connect(source.playbackRate);
          vibrato.start(time);
          vibrato.stop(end);
        }
        echo.delayTime.setValueAtTime(rowSeconds * 3, time);
      }
      level.gain.setTargetAtTime(0, end - FADE * 3, FADE);
      source.connect(level).connect(channels[channel]);
      source.start(time);
      source.stop(end + FADE * 3);
    },
  };
}
