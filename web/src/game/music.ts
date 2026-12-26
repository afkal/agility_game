// The background music of Christmas Eve: Deck the Halls (Welsh, traditional,
// in the public domain), played softly over and over like a music box with a
// low accompaniment. Written as notes and played by the Web Audio API, so
// there is no music file to load.

/** Seconds per beat. */
const BEAT = 0.46;
const LINE = 'G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2';
const LINE_CHORDS = 'C:4 C:4 G:2 C:2 G:2 C:2';

/** The tune in C major: "note:beats" one after another, four beats to a bar. */
export const MELODY = `${LINE} ${LINE}
  D4:1.5 E4:.5 F4:1 D4:1 E4:1.5 F4:.5 G4:1 D4:1 E4:.5 F#4:.5 G4:1 A4:.5 B4:.5 C5:1 B4:1 A4:1 G4:2
  G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 E4:1 D4:1 C4:2`;
/** Its accompaniment: "chord:beats". */
export const HARMONY = `${LINE_CHORDS} ${LINE_CHORDS} G:4 C:2 G:2 C:2 Am:2 G:4 C:4 C:4 F:2 C:2 G:2 C:2`;

/** The chords' notes, low enough to stay under the tune. */
const CHORDS: Record<string, [string, string, string]> = {
  C: ['C3', 'E3', 'G3'],
  F: ['F3', 'A3', 'C4'],
  G: ['G2', 'B2', 'D3'],
  Am: ['A2', 'C3', 'E3'],
};

/** Everything is played a fifth above the written C major, which suits a phone's speaker. */
const TRANSPOSE = 7;

export interface MusicNote {
  /** Seconds from the start of the carol. */
  at: number;
  freq: number;
  part: 'tune' | 'bass' | 'chord';
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function frequency(name: string): number {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name)!;
  const semitones = STEPS[letter!]! + (sharp ? 1 : 0) + (Number(octave) - 4) * 12 - 9 + TRANSPOSE;
  return 440 * 2 ** (semitones / 12);
}

/** "name:beats" pairs as names with the beat each starts on, and the beats in all. */
export function timed(line: string): { items: { name: string; at: number; beats: number }[]; beats: number } {
  let at = 0;
  const items = line.trim().split(/\s+/).map((part) => {
    const [name, length] = part.split(':') as [string, string];
    const item = { name, at, beats: Number(length) };
    at += item.beats;
    return item;
  });
  return { items, beats: at };
}

/** The carol as notes in the order they start, and its length in seconds: whole bars, so it repeats without a break. */
export function carol(): { notes: MusicNote[]; length: number } {
  const tune = timed(MELODY);
  const notes: MusicNote[] = tune.items.map((n) => ({ at: n.at * BEAT, freq: frequency(n.name), part: 'tune' }));
  // The bass on every other beat, the chord's upper notes on the beats between.
  for (const c of timed(HARMONY).items) {
    const [root, third, fifth] = CHORDS[c.name]!;
    for (let b = 0; b < c.beats; b++) {
      const at = (c.at + b) * BEAT;
      if (b % 2 === 0) notes.push({ at, freq: frequency(root), part: 'bass' });
      else for (const n of [third, fifth]) notes.push({ at, freq: frequency(n) * 2, part: 'chord' });
    }
  }
  notes.sort((a, b) => a.at - b.at);
  return { notes, length: tune.beats * BEAT };
}

/** How each part sounds: its overtones (ratio, level), its loudness and how long it rings, in seconds. */
const VOICES: Record<MusicNote['part'], { partials: [number, number][]; volume: number; ring: number }> = {
  tune: { partials: [[1, 1], [2, 0.22], [4, 0.07]], volume: 0.15, ring: 1.3 },
  bass: { partials: [[1, 1], [2, 0.5], [3, 0.15]], volume: 0.11, ring: 0.9 },
  chord: { partials: [[1, 1], [2, 0.1]], volume: 0.028, ring: 0.6 },
};

/** Play one note of the music at `when` on the audio clock. */
export function playNote(ctx: BaseAudioContext, out: AudioNode, note: MusicNote, when: number): void {
  const voice = VOICES[note.part];
  voice.partials.forEach(([ratio, level], i) => {
    const osc = ctx.createOscillator();
    osc.frequency.value = note.freq * ratio;
    const gain = ctx.createGain();
    // Overtones fade first, so a note starts bright and rings on soft.
    const ring = voice.ring / (1 + i);
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(voice.volume * level, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + ring);
    osc.connect(gain).connect(out);
    osc.start(when);
    osc.stop(when + ring + 0.05);
  });
}

/** A little room around the music: a quiet echo or two after each note. Returns where to play into. */
export function musicRoom(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const input = ctx.createGain();
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.23;
  const back = ctx.createGain();
  back.gain.value = 0.28;
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 2200;
  input.connect(out);
  input.connect(echo);
  echo.connect(soft).connect(back).connect(echo);
  back.connect(out);
  return input;
}
