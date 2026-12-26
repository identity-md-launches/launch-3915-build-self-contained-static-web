import { encodeAbiParameters, keccak256, type Hex } from 'viem';
import { soundNftAbi } from '../abi';

export const SCHEMA = 'ein-sound-theme/1';
export const VOICES = ['glass', 'bell', 'kalimba', 'marimba', 'musicbox', 'pad', 'knock'] as const;
export const SCALES = ['major', 'minor', 'pentatonic', 'whole', 'chromatic'] as const;
export const DIRECTIONS = ['forward', 'reverse', 'pingpong', 'orbit'] as const;
export const MAX_LAYERS = 7;
export const ZERO_HASH: Hex = `0x${'0'.repeat(64)}`;

export interface SoundLayer {
  voice: number;
  gainBps: number;
  panBps: number;
  octave: number;
  detuneCents: number;
  pulses: number;
  rotation: number;
  direction: number;
  durationCentiBeats: number;
  respond: boolean;
  muted: boolean;
  melody: readonly number[];
}

/** The exact typed tuple accepted by recipeHash() and mintSoundWorld(). Integers only. */
export interface SoundWorld {
  name: string;
  scale: number;
  rootCents: number;
  /** Thousandths of the base speed, despite the name: 1000 is 1x. */
  speedBps: number;
  boardEnabled: boolean;
  epoch: number;
  bundleHash: Hex;
  bundleCid: string;
  layers: readonly SoundLayer[];
}

export const LAYER_LIMITS = {
  gainBps: [0, 3500],
  panBps: [-1000, 1000],
  octave: [-3, 3],
  detuneCents: [-1200, 1200],
  pulses: [0, 12],
  rotation: [-120, 120],
  durationCentiBeats: [10, 1200],
} as const;

export interface Issue {
  field: string;
  message: string;
}

const whole = (v: number, [min, max]: readonly [number, number]) => Number.isInteger(v) && v >= min && v <= max;

export const nameIssue = (name: string): string | null => {
  if (!name.length) return 'Enter a name.';
  if (name.length > 64) return `Shorten the name to 64 characters. It has ${name.length}.`;
  if (!/^[\x20-\x7e]*$/.test(name)) return 'Use plain ASCII characters only. Accents, symbols and emoji cannot be stored.';
  if (/[<>"'\\]/.test(name)) return 'Remove < > " \' and \\ from the name. The contract rejects them.';
  return null;
};

export const cidIssue = (cid: string): string | null => {
  if (cid.length > 96) return 'Use a CID of 96 characters or fewer.';
  if (/^[a-z2-7]*$/.test(cid) || /^[A-Z2-7]*$/.test(cid) || /^[1-9A-HJ-NP-Za-km-z]*$/.test(cid)) return null;
  return 'Enter the CID alone, in base32 or base58, without ipfs:// or a path.';
};

/** Every bound enforced by PlaneSoundNFT.recipeHash(), reported together instead of one revert at a time. */
export function validateWorld(w: SoundWorld): Issue[] {
  const issues: Issue[] = [];
  const add = (field: string, message: string | null | false) => {
    if (message) issues.push({ field, message });
  };
  add('name', nameIssue(w.name));
  add('bundleCid', cidIssue(w.bundleCid));
  add('bundleHash', !/^0x[0-9a-fA-F]{64}$/.test(w.bundleHash) && 'Enter a 32-byte hash: 0x and 64 hex digits.');
  add('scale', !whole(w.scale, [0, 4]) && 'Choose one of the five scales.');
  add('rootCents', !whole(w.rootCents, [-1200, 1200]) && 'Set the root between -1200 and 1200 cents.');
  add('speedBps', !whole(w.speedBps, [250, 4000]) && 'Set the speed between 0.25x and 4x.');
  add('epoch', !whole(w.epoch, [0, 0xffffffff]) && 'Use a whole epoch from 0 to 4294967295.');
  if (w.layers.length < 1 || w.layers.length > MAX_LAYERS) add('layers', 'Use one to seven layers.');
  w.layers.forEach((l, i) => {
    const bad = (key: string, message: string) => issues.push({ field: `layers.${i}.${key}`, message: `Layer ${i + 1}: ${message}` });
    if (!whole(l.voice, [0, 6])) bad('voice', 'choose one of the seven voices.');
    if (!whole(l.direction, [0, 3])) bad('direction', 'choose one of the four directions.');
    if (!whole(l.gainBps, LAYER_LIMITS.gainBps)) bad('gainBps', 'set gain between 0 and 0.35.');
    if (!whole(l.panBps, LAYER_LIMITS.panBps)) bad('panBps', 'set pan between -1 and 1.');
    if (!whole(l.octave, LAYER_LIMITS.octave)) bad('octave', 'set the octave between -3 and 3.');
    if (!whole(l.detuneCents, LAYER_LIMITS.detuneCents)) bad('detuneCents', 'set detune between -1200 and 1200 cents.');
    if (!whole(l.pulses, LAYER_LIMITS.pulses)) bad('pulses', 'use 0 to 12 pulses.');
    if (!whole(l.rotation, LAYER_LIMITS.rotation)) bad('rotation', 'set rotation between -120 and 120.');
    if (!whole(l.durationCentiBeats, LAYER_LIMITS.durationCentiBeats)) bad('durationCentiBeats', 'set duration between 0.1 and 12 beats.');
    if (l.melody.length < 1 || l.melody.length > 32 || !l.melody.every((n) => whole(n, [-128, 127])))
      bad('melody', 'enter 1 to 32 whole notes from -128 to 127, separated by commas.');
  });
  return issues;
}

const recipeInputs = soundNftAbi.find((x) => x.type === 'function' && x.name === 'recipeHash')!.inputs;

/** keccak256(abi.encode(input)), the value the contract computes. Throws when a field is outside its type. */
export function localRecipeHash(world: SoundWorld): Hex {
  return keccak256(encodeAbiParameters(recipeInputs, [world]));
}

/* ---------- ein-sound-theme/1 JSON ---------- */

export class ImportError extends Error {}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

export interface Imported {
  world: SoundWorld;
  /** Anything the import had to change, in plain words. */
  notes: string[];
}

/** Accepts a studio sound-theme.json, an on-chain sound_theme, or NFT metadata that wraps either. */
export function importTheme(source: unknown): Imported {
  let raw: unknown = source;
  if (typeof source === 'string') {
    try {
      raw = JSON.parse(source);
    } catch {
      throw new ImportError('This is not valid JSON. Export sound-theme.json from the studio and try again.');
    }
  }
  if (isObject(raw) && isObject(raw.properties) && isObject(raw.properties.sound_theme)) raw = raw.properties.sound_theme;
  if (!isObject(raw) || raw.schema !== SCHEMA) throw new ImportError(`This is not an ${SCHEMA} recipe. Choose the sound-theme.json from your bundle.`);

  const notes: string[] = [];
  const number = (o: Json, key: string, fallback: number, where: string): number => {
    const v = o[key];
    if (v === undefined || v === null) return fallback;
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
    if (!Number.isFinite(n)) throw new ImportError(`${where} must be a number.`);
    return n;
  };
  const integer = (value: number, where: string) => {
    const r = Math.round(value) || 0;
    if (r !== value) notes.push(`${where} rounded from ${value} to ${r}.`);
    return r;
  };
  /** Integers written by the contract win. Studio decimals are converted, and any loss is reported. */
  const scaled = (o: Json, exact: string, decimal: string, unit: number, fallback: number, where: string): number => {
    if (o[exact] !== undefined) return integer(number(o, exact, 0, where), where);
    const v = number(o, decimal, fallback, where);
    const r = Math.round(v * unit) || 0;
    if (Math.abs(r / unit - v) > 1e-9) notes.push(`${where} rounded from ${v} to ${r / unit}.`);
    return r;
  };
  const choice = (v: unknown, names: readonly string[], fallback: string, where: string): number => {
    const i = names.indexOf(String(v ?? fallback));
    if (i < 0) throw new ImportError(`${where} "${String(v).slice(0, 24)}" is not one of: ${names.join(', ')}.`);
    return i;
  };

  const clock = isObject(raw.clock) ? raw.clock : raw;
  if (number(clock, 'loopBeats', 12, 'Loop length') !== 12) throw new ImportError('This recipe does not use the twelve-beat loop.');
  if (number(clock, 'numerator', 10, 'Clock') !== 10 || number(clock, 'denominator', 27, 'Clock') !== 27)
    throw new ImportError('This recipe does not use the 10/27 clock.');
  const layers = raw.layers;
  if (!Array.isArray(layers) || layers.length < 1 || layers.length > MAX_LAYERS) throw new ImportError('A recipe needs one to seven layers.');

  const world: SoundWorld = {
    name: String(raw.name ?? 'Untitled sound world'),
    scale: choice(raw.scale, SCALES, 'major', 'Scale'),
    rootCents: integer(number(raw, 'rootCents', 0, 'Root'), 'Root'),
    speedBps: scaled(raw.speedBps !== undefined ? raw : clock, 'speedBps', 'speed', 1000, 1, 'Speed'),
    boardEnabled: raw.boardEnabled !== false,
    epoch: Math.max(0, integer(number(raw, 'epoch', 0, 'Epoch'), 'Epoch')),
    bundleHash: (typeof raw.bundleHash === 'string' && raw.bundleHash ? raw.bundleHash : ZERO_HASH) as Hex,
    bundleCid: typeof raw.bundleCid === 'string' ? raw.bundleCid : '',
    layers: layers.map((entry, i) => {
      if (!isObject(entry)) throw new ImportError(`Layer ${i + 1} is not an object.`);
      const at = (s: string) => `Layer ${i + 1} ${s}`;
      const melody = entry.melody ?? [0, 2, 4, 7];
      if (!Array.isArray(melody) || !melody.every((n) => typeof n === 'number' && Number.isInteger(n)))
        throw new ImportError(at('melody must be a list of whole numbers.'));
      return {
        voice: choice(entry.voice, VOICES, 'glass', at('voice')),
        gainBps: scaled(entry, 'gainBps', 'gain', 10_000, 0.1, at('gain')),
        panBps: scaled(entry, 'panBps', 'pan', 1000, 0, at('pan')),
        octave: integer(number(entry, 'octave', 0, at('octave')), at('octave')),
        detuneCents: integer(number(entry, 'detuneCents', 0, at('detune')), at('detune')),
        pulses: integer(number(entry, 'pulses', 4, at('pulses')), at('pulses')),
        rotation: integer(number(entry, 'rotation', 0, at('rotation')), at('rotation')),
        direction: choice(entry.direction, DIRECTIONS, 'forward', at('direction')),
        durationCentiBeats: scaled(entry, 'durationCentiBeats', 'durationBeats', 100, 1, at('duration')),
        respond: entry.respond !== false,
        muted: Boolean(entry.muted),
        melody: melody.map((n: number) => n || 0),
      };
    }),
  };
  if (layers.some((l) => isObject(l) && l.name)) notes.push('Layer names stay in your file. The contract does not store them.');
  return { world, notes };
}

/** A sound-theme.json the Tiled Planes studio reads. Bundle fields are extra keys the studio ignores. */
export function exportTheme(w: SoundWorld): string {
  const theme = {
    schema: SCHEMA,
    name: w.name,
    clock: { schema: 'ein-clock/1', numerator: 10, denominator: 27, loopBeats: 12, speed: w.speedBps / 1000 },
    rootCents: w.rootCents,
    scale: SCALES[w.scale],
    epoch: w.epoch,
    boardEnabled: w.boardEnabled,
    ...(w.bundleHash !== ZERO_HASH ? { bundleHash: w.bundleHash } : {}),
    ...(w.bundleCid ? { bundleCid: w.bundleCid } : {}),
    layers: w.layers.map((l, i) => ({
      id: `layer-${i + 1}`,
      name: `Layer ${i + 1}`,
      voice: VOICES[l.voice],
      gain: l.gainBps / 10_000,
      pan: l.panBps / 1000,
      octave: l.octave,
      detuneCents: l.detuneCents,
      pulses: l.pulses,
      rotation: l.rotation,
      melody: l.melody,
      direction: DIRECTIONS[l.direction],
      durationBeats: l.durationCentiBeats / 100,
      respond: l.respond,
      muted: l.muted,
    })),
  };
  return `${JSON.stringify(theme, null, 2)}\n`;
}

export interface TokenMetadata {
  image: string;
  animationUrl: string | null;
  world: SoundWorld;
}

/** tokenURI is `data:application/json;utf8,` followed by one JSON document. Only the SVG inside is Base64. */
export function parseTokenUri(uri: string): TokenMetadata {
  const prefix = 'data:application/json;utf8,';
  if (!uri.startsWith(prefix)) throw new ImportError('The token metadata is in an unexpected format.');
  const json: unknown = JSON.parse(uri.slice(prefix.length));
  if (!isObject(json) || typeof json.image !== 'string' || !json.image.startsWith('data:image/svg+xml;base64,'))
    throw new ImportError('The token image is in an unexpected format.');
  return { image: json.image, animationUrl: typeof json.animation_url === 'string' ? json.animation_url : null, world: importTheme(json).world };
}
