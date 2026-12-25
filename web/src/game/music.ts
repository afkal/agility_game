// The background music of Christmas Eve: three old carols, all in the public
// domain, played softly one after another like a music box with a low
// accompaniment. Deck the Halls (Welsh, traditional), Silent Night (Franz
// Xaver Gruber, 1818) and We Wish You a Merry Christmas (English,
// traditional). Written as notes and played by the Web Audio API, so there is
// no music file to load.

interface Carol {
  /** Seconds per beat. */
  beat: number;
  /** Beats per bar: the accompaniment's pattern. */
  bar: 3 | 4;
  /** Beats before the first full bar. */
  pickup?: number;
  /** "note:beats" one after another, in C major. */
  melody: string;
  /** "chord:beats" from the first full bar on. */
  chords: string;
}

const DECK_LINE = 'G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2';
const DECK_CHORDS = 'C:4 C:4 G:2 C:2 G:2 C:2';

export const CAROLS: readonly Carol[] = [
  {
    beat: 0.46,
    bar: 4,
    melody: `${DECK_LINE} ${DECK_LINE}
      D4:1.5 E4:.5 F4:1 D4:1 E4:1.5 F4:.5 G4:1 D4:1 E4:.5 F#4:.5 G4:1 A4:.5 B4:.5 C5:1 B4:1 A4:1 G4:2
      G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 E4:1 D4:1 C4:2`,
    chords: `${DECK_CHORDS} ${DECK_CHORDS} G:4 C:2 G:2 C:2 Am:2 G:4 C:4 C:4 F:2 C:2 G:2 C:2`,
  },
  {
    beat: 0.58,
    bar: 3,
    melody: `G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3
      A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3
      D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 C4:6`,
    chords: 'C:12 G:6 C:6 F:6 C:6 F:6 C:6 G:6 C:6 C:3 G:3 C:6',
  },
  {
    beat: 0.42,
    bar: 3,
    pickup: 1,
    melody: `G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1
      E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2
      G4:1 C5:1 C5:1 C5:1 B4:2 B4:1 C5:1 B4:1 A4:1 G4:2 D5:1 E5:1 D5:1 C5:1 G5:1 G4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:5`,
    chords: 'C:3 F:3 D:3 G:3 E:3 Am:3 F:1 G:2 C:3 C:3 G:3 Am:3 G:3 C:3 G:3 F:1 G:2 C:5',
  },
];

/** The chords' notes, low enough to stay under the tune. */
const CHORDS: Record<string, [string, string, string]> = {
  C: ['C3', 'E3', 'G3'],
  F: ['F3', 'A3', 'C4'],
  G: ['G2', 'B2', 'D3'],
  D: ['D3', 'F#3', 'A3'],
  E: ['E3', 'G#3', 'B3'],
  Am: ['A2', 'C3', 'E3'],
};

/** Everything is played a fifth above the written C major, which suits a phone's speaker. */
const TRANSPOSE = 7;
/** A breath between carols, in seconds. */
const BETWEEN = 1.2;

export interface MusicNote {
  /** Seconds from the start of the medley. */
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

/** The whole medley as notes in the order they start, and its length in seconds before it begins again. */
export function medley(): { notes: MusicNote[]; length: number } {
  const notes: MusicNote[] = [];
  let start = 0;
  for (const carol of CAROLS) {
    const tune = timed(carol.melody);
    for (const n of tune.items) notes.push({ at: start + n.at * carol.beat, freq: frequency(n.name), part: 'tune' });
    // The bass on the first beat of a bar or chord, the chord's upper notes on the beats between.
    const pickup = carol.pickup ?? 0;
    for (const c of timed(carol.chords).items) {
      const [root, third, fifth] = CHORDS[c.name]!;
      for (let b = 0; b < c.beats; b++) {
        const at = start + (pickup + c.at + b) * carol.beat;
        const inBar = (c.at + b) % carol.bar;
        if (b === 0 || inBar === 0 || (carol.bar === 4 && inBar === 2)) notes.push({ at, freq: frequency(root), part: 'bass' });
        else for (const n of [third, fifth]) notes.push({ at, freq: frequency(n) * 2, part: 'chord' });
      }
    }
    start += tune.beats * carol.beat + BETWEEN;
  }
  notes.sort((a, b) => a.at - b.at);
  return { notes, length: start };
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
