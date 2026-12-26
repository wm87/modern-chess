import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sound } from '../../src/ui/sound';

const createParam = () => ({
  value: 0,
  setValueAtTime: () => undefined,
  exponentialRampToValueAtTime: () => undefined,
});

const createNode = () => ({
  gain: createParam(),
  frequency: createParam(),
  connect: <T>(target: T): T => target,
  start: () => undefined,
  stop: () => undefined,
});

/** Behaves like Firefox when the page is closed before the audio has started. */
class ClosingAudioContext {
  readonly state = 'suspended';
  readonly currentTime = 0;
  readonly sampleRate = 48_000;
  readonly destination = {};
  readonly createGain = createNode;
  readonly createOscillator = createNode;
  readonly createBufferSource = createNode;
  readonly createBiquadFilter = createNode;
  readonly createBuffer = () => ({ getChannelData: () => new Float32Array(8) });
  readonly resume = () => Promise.reject(new Error('Navigated away from page'));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Töne', () => {
  it('melden keinen Fehler, wenn die Seite vor dem Start der Tonausgabe schließt', async () => {
    vi.stubGlobal('AudioContext', ClosingAudioContext);
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    new Sound().play('move');
    await new Promise((resolve) => setTimeout(resolve, 10));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
