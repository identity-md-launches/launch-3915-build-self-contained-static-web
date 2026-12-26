import { ZERO_HASH, type SoundLayer, type SoundWorld } from './recipe';

const layer = (l: Partial<SoundLayer>): SoundLayer => ({
  voice: 0,
  gainBps: 1000,
  panBps: 0,
  octave: 0,
  detuneCents: 0,
  pulses: 4,
  rotation: 0,
  direction: 0,
  durationCentiBeats: 100,
  respond: true,
  muted: false,
  melody: [0, 2, 4, 7],
  ...l,
});
const world = (w: Partial<SoundWorld> & Pick<SoundWorld, 'name' | 'layers'>): SoundWorld => ({
  scale: 0,
  rootCents: 0,
  speedBps: 1000,
  boardEnabled: true,
  epoch: 0,
  bundleHash: ZERO_HASH,
  bundleCid: '',
  ...w,
});

export const newLayer = (index: number) =>
  layer({ voice: index % 7, gainBps: 800, pulses: [3, 5, 4, 7, 2, 1, 6][index % 7]!, respond: false });

/** Recipes that ship with the site. None of them is a minted token. */
export const STARTERS: readonly SoundWorld[] = [
  // The studio's own default layers, Soil and Rain.
  world({
    name: 'Soil and Rain',
    layers: [
      layer({ voice: 0, gainBps: 1200, panBps: -300, pulses: 4, durationCentiBeats: 140 }),
      layer({ voice: 2, gainBps: 800, panBps: 350, octave: 1, pulses: 3, rotation: 1, melody: [4, 2, 0, 2], direction: 2, durationCentiBeats: 70, respond: false }),
    ],
  }),
  world({
    name: 'Seven Voices',
    scale: 2,
    speedBps: 1100,
    layers: [
      layer({ voice: 0, gainBps: 700, panBps: -400, pulses: 2, durationCentiBeats: 300, melody: [0, 3] }),
      layer({ voice: 1, gainBps: 500, panBps: 500, octave: 1, pulses: 1, rotation: 6, durationCentiBeats: 400, melody: [4] }),
      layer({ voice: 2, gainBps: 900, panBps: 250, pulses: 5, direction: 2, durationCentiBeats: 80, melody: [0, 2, 4, 5, 7] }),
      layer({ voice: 3, gainBps: 1100, panBps: -250, octave: -1, pulses: 4, durationCentiBeats: 60, melody: [0, 0, 3, 4] }),
      layer({ voice: 4, gainBps: 450, panBps: 700, octave: 1, pulses: 7, direction: 3, durationCentiBeats: 50, melody: [9, 7, 5, 4, 2] }),
      layer({ voice: 5, gainBps: 800, octave: -1, pulses: 1, durationCentiBeats: 1100, melody: [0] }),
      layer({ voice: 6, gainBps: 700, panBps: -100, octave: -1, pulses: 3, rotation: 2, durationCentiBeats: 30, melody: [0, 2] }),
    ],
  }),
  world({
    name: 'Slow Orbit',
    scale: 3,
    rootCents: -300,
    speedBps: 600,
    layers: [
      layer({ voice: 5, gainBps: 1200, octave: -1, pulses: 2, durationCentiBeats: 600, melody: [0, 3] }),
      layer({ voice: 0, gainBps: 900, panBps: -600, pulses: 5, direction: 3, durationCentiBeats: 300, melody: [0, 2, 3, 5, 8] }),
      layer({ voice: 1, gainBps: 500, panBps: 600, octave: 1, pulses: 3, direction: 1, durationCentiBeats: 400, melody: [1, 4, 6] }),
    ],
  }),
];
