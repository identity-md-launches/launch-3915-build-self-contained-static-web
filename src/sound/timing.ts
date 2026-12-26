import type { SoundLayer, SoundWorld } from './recipe';

/**
 * Playback rules of ein-sound-theme/1, matched to the Tiled Planes studio engine
 * (sound-theme-engine.js, v20261226sound2) so a recipe sounds the same here as it does there.
 */
const SCALE_STEPS = [
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 8, 10],
  [0, 2, 4, 7, 9],
  [0, 2, 4, 6, 8, 10],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
] as const;
/** The summed gain of one beat is held under this level. */
const MIX_GAIN = 0.24;

type Pattern = Pick<SoundLayer, 'pulses' | 'rotation'>;
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Seconds per beat: 10/27 divided by the recipe's speed. */
export const beatSeconds = (w: Pick<SoundWorld, 'speedBps'>) => 10 / 27 / (w.speedBps / 1000);

/** Does this layer's pattern fall on this beat? Ignores mute. */
export const isHit = (l: Pattern, step: number) => (mod(step + l.rotation, 12) * l.pulses) % 12 < l.pulses;

/** The on-chain card turns positive rotation clockwise. The studio engine turns it the other way. */
export const cardHit = (l: Pattern, step: number) => (mod(step - l.rotation, 12) * l.pulses) % 12 < l.pulses;

export const cardDiffers = (l: Pattern) => Array.from({ length: 12 }, (_, s) => isHit(l, s) !== cardHit(l, s)).some(Boolean);

export function degreeAt(l: SoundLayer, step: number): number {
  let count = 0;
  for (let k = 0; k <= step; k++) if (isHit(l, k)) count++;
  const o = Math.max(0, count - 1);
  const n = l.melody.length;
  let i = o % n;
  if (l.direction === 1) i = n - 1 - (o % n);
  else if (l.direction === 2) {
    const period = Math.max(1, 2 * n - 2);
    const p = o % period;
    i = p < n ? p : period - p;
  } else if (l.direction === 3) i = mod(o * 3 + l.rotation + 1, n); // mod keeps negative rotations in range
  return l.melody[i]!;
}

export function scaleCents(scale: number, degree: number): number {
  const steps = SCALE_STEPS[scale]!;
  return steps[mod(degree, steps.length)]! * 100 + 1200 * Math.floor(degree / steps.length);
}

export interface Note {
  layer: number;
  voice: number;
  cents: number;
  gain: number;
  pan: number;
  seconds: number;
  /** Alternate beats use the voice's second timbre. */
  hand: boolean;
}

export function noteFor(w: SoundWorld, layer: number, step: number): Note {
  const l = w.layers[layer]!;
  return {
    layer,
    voice: l.voice,
    cents: w.rootCents + scaleCents(w.scale, degreeAt(l, step)) + l.octave * 1200 + l.detuneCents,
    gain: l.gainBps / 10_000,
    pan: l.panBps / 1000,
    seconds: (l.durationCentiBeats / 100) * beatSeconds(w),
    hand: (step + layer) % 2 === 1,
  };
}

export function notesAt(w: SoundWorld, step: number, silenced: ReadonlySet<number> = new Set()): Note[] {
  const k = mod(step, 12);
  const notes = w.layers.flatMap((l, i) => (!l.muted && !silenced.has(i) && isHit(l, k) ? [noteFor(w, i, k)] : []));
  const total = notes.reduce((sum, n) => sum + n.gain, 0);
  return total > MIX_GAIN ? notes.map((n) => ({ ...n, gain: (n.gain * MIX_GAIN) / total })) : notes;
}
