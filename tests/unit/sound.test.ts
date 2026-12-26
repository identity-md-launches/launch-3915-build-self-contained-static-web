import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { previewCard } from '../../src/sound/card';
import { exportTheme, importTheme, localRecipeHash, parseTokenUri, validateWorld, ZERO_HASH, type SoundLayer, type SoundWorld } from '../../src/sound/recipe';
import { STARTERS } from '../../src/sound/starters';
import { beatSeconds, cardDiffers, degreeAt, isHit, notesAt, scaleCents } from '../../src/sound/timing';

const fixture = readFileSync(new URL('../fixtures/sound-theme.json', import.meta.url), 'utf8');

/** The single-layer vector published in the contract repository's README. */
const vector: SoundWorld = {
  name: 'Tile & Tide', scale: 2, rootCents: -117, speedBps: 1005, boardEnabled: true, epoch: 7, bundleHash: ZERO_HASH, bundleCid: '',
  layers: [{ voice: 0, gainBps: 305, panBps: -5, octave: -2, detuneCents: 31, pulses: 3, rotation: -1, direction: 0, durationCentiBeats: 108, respond: true, muted: false, melody: [-128, 0, 127] }],
};
const base = STARTERS[0]!;
const withLayer = (patch: Partial<SoundLayer>): SoundWorld => ({ ...base, layers: [{ ...base.layers[0]!, ...patch }] });

describe('recipe hash', () => {
  it('matches the published ABI test vector', () => {
    expect(localRecipeHash(vector)).toBe('0xce501d8d07c1e94371496263614a93fd1d251a530fec6f9c1d171c3d0879015b');
  });
  it('changes with layer order and flags', () => {
    const seen = [base, { ...base, layers: [...base.layers].reverse() }, { ...base, boardEnabled: false }].map(localRecipeHash);
    expect(new Set(seen).size).toBe(3);
  });
});

describe('import and export', () => {
  it('reads a studio export into contract integers and reports rounding', () => {
    const { world, notes } = importTheme(fixture);
    expect(world).toMatchObject({ name: 'Tide & Lantern', scale: 2, rootCents: -200, speedBps: 1250, epoch: 3 });
    expect(world.layers[1]).toMatchObject({ voice: 2, gainBps: 800, panBps: 350, octave: 1, detuneCents: 7, direction: 2, durationCentiBeats: 70, melody: [4, 2, 0, -2] });
    expect(world.layers[2]!.gainBps).toBe(1235);
    expect(notes.some((n) => n.includes('0.123456'))).toBe(true);
    expect(validateWorld(world)).toEqual([]);
  });
  it('round-trips every starter through sound-theme.json', () => {
    for (const s of STARTERS) expect(importTheme(exportTheme(s)).world).toEqual(s);
  });
  it('reads recipes wrapped in NFT metadata', () => {
    expect(importTheme({ properties: { sound_theme: JSON.parse(fixture) } }).world.name).toBe('Tide & Lantern');
  });
  it('keeps contract integers when both forms are present', () => {
    const { world } = importTheme({ schema: 'ein-sound-theme/1', clock: 'ein-clock/1', loopBeats: 12, speedBps: 1005, speed: 1.005, layers: [{ voice: 'glass', gainBps: 305, gain: 0.0305, melody: [0] }] });
    expect([world.speedBps, world.layers[0]!.gainBps]).toEqual([1005, 305]);
  });
  it.each([
    ['not json', 'not valid JSON'],
    ['{"schema":"other/1"}', 'not an ein-sound-theme/1'],
    ['{"schema":"ein-sound-theme/1","layers":[]}', 'one to seven layers'],
    ['{"schema":"ein-sound-theme/1","clock":{"loopBeats":16},"layers":[{}]}', 'twelve-beat'],
    ['{"schema":"ein-sound-theme/1","layers":[{"voice":"kazoo"}]}', 'Layer 1 voice'],
    ['{"schema":"ein-sound-theme/1","layers":[{"gain":"loud"}]}', 'must be a number'],
    ['{"schema":"ein-sound-theme/1","layers":[{"melody":[0.5]}]}', 'whole numbers'],
  ])('refuses %s', (text, message) => expect(() => importTheme(text)).toThrow(message));
  it('refuses token metadata whose image is not an inline SVG', () => {
    expect(() => parseTokenUri('data:application/json;utf8,{"image":"https://example.com/x.svg"}')).toThrow('unexpected format');
  });
});

describe('validation mirrors the contract', () => {
  it('accepts the vector and every starter', () => {
    for (const w of [vector, ...STARTERS]) expect(validateWorld(w)).toEqual([]);
  });
  it.each<[string, SoundWorld, string]>([
    ['empty name', { ...base, name: '' }, 'name'],
    ['65 characters', { ...base, name: 'a'.repeat(65) }, 'name'],
    ['quote in name', { ...base, name: "it's" }, 'name'],
    ['non-ASCII name', { ...base, name: 'Café' }, 'name'],
    ['CID with a path', { ...base, bundleCid: 'bafy/index.html' }, 'bundleCid'],
    ['slow speed', { ...base, speedBps: 249 }, 'speedBps'],
    ['wide root', { ...base, rootCents: 1201 }, 'rootCents'],
    ['no layers', { ...base, layers: [] }, 'layers'],
    ['eight layers', { ...base, layers: Array(8).fill(base.layers[0]) }, 'layers'],
    ['loud layer', withLayer({ gainBps: 3501 }), 'layers.0.gainBps'],
    ['thirteen pulses', withLayer({ pulses: 13 }), 'layers.0.pulses'],
    ['short note', withLayer({ durationCentiBeats: 9 }), 'layers.0.durationCentiBeats'],
    ['empty melody', withLayer({ melody: [] }), 'layers.0.melody'],
    ['melody beyond int8', withLayer({ melody: [128] }), 'layers.0.melody'],
  ])('rejects %s', (_, w, field) => expect(validateWorld(w).map((x) => x.field)).toEqual([field]));
});

describe('playback rules', () => {
  const layer = (patch: Partial<SoundLayer>) => ({ ...base.layers[0]!, ...patch });
  const hits = (l: SoundLayer) => Array.from({ length: 12 }, (_, s) => s).filter((s) => isHit(l, s));
  it('keeps the 10/27 clock', () => {
    expect(beatSeconds({ speedBps: 1000 })).toBeCloseTo(10 / 27, 12);
    expect(beatSeconds({ speedBps: 4000 })).toBeCloseTo(10 / 108, 12);
  });
  it('gives every pulse count exactly that many beats, at any rotation', () => {
    for (let pulses = 0; pulses <= 12; pulses++) for (const rotation of [-120, -7, 0, 5, 120]) expect(hits(layer({ pulses, rotation }))).toHaveLength(pulses);
  });
  it('orders melodies by direction', () => {
    const melody = [10, 20, 30];
    const run = (direction: number, rotation = 0) => Array.from({ length: 6 }, (_, s) => degreeAt(layer({ pulses: 12, melody, direction, rotation }), s));
    expect(run(0)).toEqual([10, 20, 30, 10, 20, 30]);
    expect(run(1)).toEqual([30, 20, 10, 30, 20, 10]);
    expect(run(2)).toEqual([10, 20, 30, 20, 10, 20]);
    expect(run(3)).toEqual([20, 20, 20, 20, 20, 20]);
    expect(run(3, -2).every((n) => melody.includes(n))).toBe(true);
  });
  it('folds negative degrees into lower octaves', () => {
    expect(scaleCents(0, -1)).toBe(-100);
    expect(scaleCents(2, 5)).toBe(1200);
  });
  it('limits the summed gain of a beat and leaves muted layers out', () => {
    const loud = { ...base, layers: Array(7).fill(layer({ pulses: 12, gainBps: 3500 })) };
    expect(notesAt(loud, 0).reduce((n, e) => n + e.gain, 0)).toBeCloseTo(0.24, 9);
    expect(notesAt(withLayer({ muted: true }), 0)).toEqual([]);
    expect(notesAt(withLayer({}), 0, new Set([0]))).toEqual([]);
  });
  it('knows when the on-chain card and the sound turn differently', () => {
    expect(cardDiffers({ pulses: 4, rotation: 3 })).toBe(false);
    expect(cardDiffers({ pulses: 5, rotation: 1 })).toBe(true);
  });
});

it('escapes ampersands and wraps long names in the card preview', () => {
  const svg = previewCard({ ...vector, name: `Tile & Tide ${'x'.repeat(40)}` }, '1');
  expect(svg).toContain('Tile &amp; Tide');
  expect(svg).toContain('<tspan x="32" dy="30">');
});
