// Christmas Eve sounds, made on the fly with the Web Audio API: sleigh bells,
// a chime for each cookie, fireworks, and the first line of Jingle Bells
// (James Lord Pierpont, 1857, in the public domain) for the finale.
//
// Browsers only play sound after the player has touched the page, so the
// game calls `unlock()` from its tap and key handlers.

const STORAGE_KEY = 'agility-sound';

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

type AudioContextClass = typeof AudioContext;

export class ChristmasSounds {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private on: boolean;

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
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  close(): void {
    void this.ctx?.close();
    this.ctx = null;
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

  /** A little chime for a collected cookie. */
  chime(): void {
    this.bell(1318.5, 0.11, 0.5);
    this.bell(1975.5, 0.07, 0.45, 0.06);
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
    if (!this.noise) {
      this.noise = a.ctx.createBuffer(1, a.ctx.sampleRate, a.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const start = a.now + delay;
    const source = a.ctx.createBufferSource();
    source.buffer = this.noise;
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
