export type Cue = 'move' | 'capture' | 'check' | 'end' | 'solved';

interface Knock {
  /** Pitch of the wooden body in hertz. */
  readonly pitch: number;
  readonly volume: number;
  /** Seconds after the cue. */
  readonly delay: number;
}

const KNOCKS: Readonly<Record<Cue, readonly Knock[]>> = {
  move: [{ pitch: 190, volume: 0.5, delay: 0 }],
  capture: [
    { pitch: 260, volume: 0.6, delay: 0 },
    { pitch: 150, volume: 0.7, delay: 0.06 },
  ],
  check: [
    { pitch: 190, volume: 0.5, delay: 0 },
    { pitch: 420, volume: 0.45, delay: 0.11 },
  ],
  end: [
    { pitch: 330, volume: 0.5, delay: 0 },
    { pitch: 247, volume: 0.5, delay: 0.16 },
    { pitch: 165, volume: 0.6, delay: 0.32 },
  ],
  solved: [
    { pitch: 262, volume: 0.5, delay: 0 },
    { pitch: 392, volume: 0.5, delay: 0.12 },
  ],
};

const DECAY = 0.12;

/** Synthesizes the sound of wooden pieces, so no audio files are needed. */
export class Sound {
  enabled = true;
  #context: AudioContext | null = null;
  #noise: AudioBuffer | null = null;

  play(cue: Cue): void {
    if (!this.enabled || !('AudioContext' in globalThis)) return;
    this.#context ??= new AudioContext();
    // Browsers keep audio suspended until the first interaction with the page.
    // Firefox rejects the request if the page is closed before the audio has started.
    if (this.#context.state === 'suspended') this.#context.resume().catch(() => undefined);
    for (const knock of KNOCKS[cue]) this.#knock(this.#context, knock);
  }

  #knock(context: AudioContext, { pitch, volume, delay }: Knock): void {
    const start = context.currentTime + delay;
    const end = start + DECAY;

    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    gain.connect(context.destination);

    const body = context.createOscillator();
    body.frequency.setValueAtTime(pitch * 1.6, start);
    body.frequency.exponentialRampToValueAtTime(pitch, start + 0.03);
    body.connect(gain);
    body.start(start);
    body.stop(end);

    const click = context.createBufferSource();
    click.buffer = this.#noiseFor(context);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = pitch * 9;
    click.connect(filter).connect(gain);
    click.start(start);
  }

  #noiseFor(context: AudioContext): AudioBuffer {
    if (this.#noise) return this.#noise;
    const buffer = context.createBuffer(
      1,
      Math.ceil(context.sampleRate * 0.02),
      context.sampleRate,
    );
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = (Math.random() * 2 - 1) * (1 - index / samples.length);
    }
    this.#noise = buffer;
    return buffer;
  }
}
