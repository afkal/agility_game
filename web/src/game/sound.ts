// Game sounds, made on the fly with the Web Audio API: sleigh bells,
// a soft note for a power-up or a cheer, a spring pad's rattle, fireworks, and the first line of Jingle Bells
// (James Lord Pierpont, 1857, in the public domain) for the finale. The
// carol behind Christmas Eve is in music.ts.
//
// One sound is a recording: the dog crunching a treat on the camp's courses,
// cut from "7 eating crunches" by StarNinjas on OpenGameArt
// (https://opengameart.org/content/7-eating-crunches, CC0).
//
// Browsers only play sound after the player has touched the page, so the
// game calls `unlock()` from its tap and key handlers.

import { type MusicNote, carol, musicRoom, playNote } from './music.ts';

const STORAGE_KEY = 'agility-sound';
const CRUNCH_URL = '/sounds/crunch.wav';

/** Ratios of a bell's partials to its note, and how loud each one rings. */
const BELL_PARTIALS: [number, number][] = [
  [1, 1],
  [2.76, 0.45],
  [5.4, 0.22],
  [8.93, 0.1],
];

/** Jingle Bells, first line: note frequencies (an octave up, bright as bells) and lengths in beats. */
const JINGLE_BELLS: [number, number][] = [
  [659.3, 1], [659.3, 1], [659.3, 2],
  [659.3, 1], [659.3, 1], [659.3, 2],
  [659.3, 1], [784, 1], [523.3, 1.5], [587.3, 0.5], [659.3, 4],
];
const BEAT = 0.2;

/**
 * The chime's notes, on a pentatonic scale from the G
 * below the treble clef's middle: low enough to stay soft, high enough for a
 * phone's speaker.
 */
const PENTATONIC = [392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5];

/** The music's notes are handed to the audio clock this many seconds ahead, to ride out a slow frame. */
const MUSIC_AHEAD = 0.3;

type AudioContextClass = typeof AudioContext;

export class ChristmasSounds {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  /** The crunch recording, once loaded; it starts loading when the audio does. */
  private crunchSample: AudioBuffer | null = null;
  private on: boolean;
  /** For the chime's notes: when the last one played and how far up the scale a row has climbed. */
  private lastChime = -Infinity;
  private chimeStep = 0;
  /** The background music: its notes, the next one to play, and when on the audio clock this round of it began. */
  private score: { notes: MusicNote[]; length: number; out: AudioNode; next: number; began: number } | null = null;

  constructor() {
    this.on = readSetting();
  }

  get enabled(): boolean {
    return this.on;
  }

  /** Turn the sounds on or off; the choice is remembered on this device. */
  setEnabled(on: boolean): void {
    this.on = on;
    try {
      localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch {
      // Private browsing may refuse storage; the choice then lasts this visit.
    }
    if (on) this.unlock();
  }

  /** Start the audio once the player has touched the page. Safe to call often. */
  unlock(): void {
    if (!this.on) return;
    if (!this.ctx) {
      const Context = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext) as
        | AudioContextClass
        | undefined;
      if (!Context) return;
      this.ctx = new Context();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      void this.load(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private async load(ctx: AudioContext): Promise<void> {
    try {
      const data = await (await fetch(CRUNCH_URL)).arrayBuffer();
      this.crunchSample = await ctx.decodeAudioData(data);
    } catch {
      // Without the recording, treats just make no crunch.
    }
  }

  /**
   * The dog crunching a treat: the recording, a little higher or lower each
   * time so a row of treats does not sound like one sample over and over. A
   * prize treat gets a second, deeper bite.
   */
  crunch(big = false): void {
    const a = this.ready();
    if (!a || !this.crunchSample) return;
    const bite = (delay: number, rate: number, volume: number) => {
      const source = a.ctx.createBufferSource();
      source.buffer = this.crunchSample;
      source.playbackRate.value = rate;
      const gain = a.ctx.createGain();
      gain.gain.value = volume;
      source.connect(gain).connect(a.out);
      source.start(a.now + delay);
    };
    bite(0, 0.92 + Math.random() * 0.16, 1);
    if (big) bite(0.13, 0.8, 0.9);
  }

  /**
   * Keep the background music going; call every frame while it should play.
   * It falls silent by itself when the calls stop, such as in a pause, and
   * goes on from the same note when they start again.
   */
  music(): void {
    const a = this.ready();
    if (!a) return;
    const score = (this.score ??= { ...carol(), out: musicRoom(a.ctx, a.out), next: 0, began: a.now + 0.2 });
    // After a pause the next note is already late: move the round's start so it plays now.
    const late = a.now - (score.began + score.notes[score.next]!.at);
    if (late > 0) score.began += late + 0.05;
    for (;;) {
      const note = score.notes[score.next]!;
      const when = score.began + note.at;
      if (when > a.now + MUSIC_AHEAD) return;
      playNote(a.ctx, score.out, note, when);
      if (++score.next === score.notes.length) {
        score.next = 0;
        score.began += score.length;
      }
    }
  }

  close(): void {
    void this.ctx?.close();
    this.ctx = null;
    this.score = null;
  }

  /** The audio clock, when sound may play now. */
  private ready(): { ctx: AudioContext; out: GainNode; now: number } | null {
    if (!this.on || !this.ctx || !this.master || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.master, now: this.ctx.currentTime };
  }

  /** One bell note at `freq`, `delay` seconds from now. */
  bell(freq: number, volume: number, decay = 0.9, delay = 0): void {
    const a = this.ready();
    if (!a) return;
    const start = a.now + delay;
    BELL_PARTIALS.forEach(([ratio, level], i) => {
      const osc = a.ctx.createOscillator();
      osc.frequency.value = freq * ratio;
      const gain = a.ctx.createGain();
      const length = decay / (1 + i * 0.7);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * level, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      osc.connect(gain).connect(a.out);
      osc.start(start);
      osc.stop(start + length + 0.05);
    });
  }

  /** A shake of sleigh bells: a few small bells and a metallic shimmer. */
  jingle(volume: number, delay = 0): void {
    const a = this.ready();
    if (!a) return;
    for (let i = 0; i < 4; i++) {
      this.bell(2300 + Math.random() * 1900, volume * 0.5, 0.18 + Math.random() * 0.1, delay + i * 0.018 + Math.random() * 0.015);
    }
    this.hiss(volume * 0.35, 0.06, 7000, delay);
  }

  /**
   * A soft, round note for a power-up or a cheer, like a tap on a wooden
   * bell. Notes close together climb a pentatonic scale.
   */
  chime(): void {
    const a = this.ready();
    if (!a) return;
    if (a.now - this.lastChime > 0.9) this.chimeStep = 0;
    this.lastChime = a.now;
    const freq = PENTATONIC[Math.min(this.chimeStep++, PENTATONIC.length - 1)]!;
    // A pure tone and a quiet octave, softened by a low-pass filter: no shrill partials.
    const filter = a.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    filter.connect(a.out);
    for (const [ratio, level, length] of [[1, 0.14, 0.32], [2, 0.04, 0.18]] as const) {
      const osc = a.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratio * 1.03, a.now);
      osc.frequency.exponentialRampToValueAtTime(freq * ratio, a.now + 0.04);
      const gain = a.ctx.createGain();
      gain.gain.setValueAtTime(0, a.now);
      gain.gain.linearRampToValueAtTime(level, a.now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, a.now + length);
      osc.connect(gain).connect(filter);
      osc.start(a.now);
      osc.stop(a.now + length + 0.05);
    }
  }

  /**
   * A spring pad throwing the dog up: a dull thump and a few quick rattles of
   * the springs, each a short burst of band-passed noise. Every one is a
   * little different, so bounce after bounce does not sound like one sample.
   */
  spring(): void {
    const a = this.ready();
    if (!a) return;
    const bite = a.ctx.createOscillator();
    bite.type = 'triangle';
    bite.frequency.setValueAtTime(190, a.now);
    bite.frequency.exponentialRampToValueAtTime(80, a.now + 0.05);
    const biteGain = a.ctx.createGain();
    biteGain.gain.setValueAtTime(0.22, a.now);
    biteGain.gain.exponentialRampToValueAtTime(0.0001, a.now + 0.06);
    bite.connect(biteGain).connect(a.out);
    bite.start(a.now);
    bite.stop(a.now + 0.08);

    const crackles = 3 + Math.floor(Math.random() * 2);
    let at = 0.004;
    for (let i = 0; i < crackles; i++) {
      const fade = 1 - i / (crackles + 1);
      this.crackle(0.55 * fade, 0.018 + Math.random() * 0.02, 1400 + Math.random() * 2200, at);
      at += 0.022 + Math.random() * 0.03;
    }
  }

  /** One rattle of a spring: a short, sharp burst of noise around `frequency`. */
  private crackle(volume: number, length: number, frequency: number, delay: number): void {
    const a = this.ready();
    if (!a) return;
    const start = a.now + delay;
    const source = a.ctx.createBufferSource();
    source.buffer = this.noiseBuffer(a.ctx);
    const filter = a.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.2;
    const gain = a.ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(a.out);
    source.start(start, Math.random() * 0.8);
    source.stop(start + length + 0.02);
  }

  /** A second of white noise, made once. */
  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }

  /** A firework bursting: a soft thump and a crackling rush. */
  pop(volume = 0.5): void {
    const a = this.ready();
    if (!a) return;
    const osc = a.ctx.createOscillator();
    osc.frequency.setValueAtTime(120, a.now);
    osc.frequency.exponentialRampToValueAtTime(45, a.now + 0.2);
    const gain = a.ctx.createGain();
    gain.gain.setValueAtTime(volume * 0.6, a.now);
    gain.gain.exponentialRampToValueAtTime(0.0001, a.now + 0.25);
    osc.connect(gain).connect(a.out);
    osc.start(a.now);
    osc.stop(a.now + 0.3);
    this.hiss(volume * 0.5, 0.55, 1800, 0.02);
  }

  /** The sleigh's bells for `seconds`, swelling as it comes and fading as it goes, and Jingle Bells. */
  finale(seconds: number): void {
    for (let t = 0; t < seconds; t += 0.15) {
      const swell = Math.sin((Math.PI * t) / seconds);
      this.jingle(0.08 + 0.22 * swell, t + Math.random() * 0.03);
    }
    let at = 1.2;
    for (const [freq, beats] of JINGLE_BELLS) {
      this.bell(freq * 2, 0.2, Math.min(beats * BEAT * 2.5, 1.4), at);
      at += beats * BEAT;
    }
  }

  /** Filtered noise: the shimmer of bells or the rush of a firework. */
  private hiss(volume: number, length: number, frequency: number, delay: number): void {
    const a = this.ready();
    if (!a) return;
    const start = a.now + delay;
    const source = a.ctx.createBufferSource();
    source.buffer = this.noiseBuffer(a.ctx);
    const filter = a.ctx.createBiquadFilter();
    filter.type = frequency > 4000 ? 'highpass' : 'bandpass';
    filter.frequency.value = frequency;
    const gain = a.ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(a.out);
    source.start(start, Math.random() * 0.4);
    source.stop(start + length + 0.05);
  }
}

function readSetting(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}
