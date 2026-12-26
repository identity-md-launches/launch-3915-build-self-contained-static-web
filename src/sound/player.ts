import { useSyncExternalStore } from 'react';
import type { SoundWorld } from './recipe';
import { beatSeconds, noteFor, notesAt, type Note } from './timing';
import { frequencyOf, strike } from './tones';

/** One transport for the whole page: starting a world stops the one before it. */
export interface PlayerState {
  /** Which surface is playing, such as "token:3" or "draft". Null when stopped. */
  key: string | null;
  name: string;
  /** Beat being heard, 0 to 11, or -1 before the first one. */
  step: number;
  /** The browser is holding audio back. */
  held: boolean;
}

const STOPPED: PlayerState = { key: null, name: '', step: -1, held: false };
const LOOKAHEAD = 0.2;

let state = STOPPED;
const listeners = new Set<() => void>();
const set = (next: PlayerState) => {
  state = next;
  listeners.forEach((l) => l());
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let session: { bus: GainNode; sources: Set<AudioScheduledSourceNode> } | null = null;
let world: SoundWorld | null = null;
let silenced: ReadonlySet<number> = new Set();
let timer = 0;
let frame = 0;
let nextStep = 0;
let nextTime = 0;
let queue: { step: number; at: number }[] = [];

export const audioSupported = () =>
  typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window);

function context(): AudioContext {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    // Play through the iPhone silent switch where the browser supports it.
    const audioSession = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (audioSession) audioSession.type = 'playback';
    ctx = new Ctor();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 5;
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(compressor);
    compressor.connect(ctx.destination);
    // Freeze the clock, and with it the loop, while the page is in the background.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx?.suspend();
      else if (state.key) void ctx?.resume();
    });
  }
  return ctx;
}

function send(note: Note, at: number) {
  if (!ctx || !session) return;
  const { sources, bus } = session;
  const tone = { voice: note.voice, frequency: frequencyOf(note.cents), at, seconds: note.seconds, gain: note.gain, pan: note.pan, hand: note.hand };
  for (const s of strike(ctx, bus, tone)) {
    sources.add(s);
    s.addEventListener('ended', () => sources.delete(s), { once: true });
  }
}

function openSession() {
  const bus = context().createGain();
  bus.connect(master!);
  session = { bus, sources: new Set() };
}

/** Fade everything out over 25 ms, then drop it. */
function closeSession() {
  if (!ctx || !session) return;
  const { bus, sources } = session;
  const t = ctx.currentTime;
  bus.gain.setValueAtTime(1, t);
  bus.gain.linearRampToValueAtTime(0, t + 0.025);
  for (const s of sources) s.stop(t + 0.03);
  setTimeout(() => bus.disconnect(), 120);
  session = null;
}

function schedule() {
  if (!ctx || !world || ctx.state !== 'running') return;
  // A stalled page restarts from now instead of firing the beats it missed.
  if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + LOOKAHEAD) {
    for (const note of notesAt(world, nextStep, silenced)) send(note, nextTime);
    queue.push({ step: nextStep, at: nextTime });
    nextTime += beatSeconds(world);
    nextStep = (nextStep + 1) % 12;
  }
}

function draw() {
  if (!ctx || !state.key) return;
  let step = state.step;
  while (queue.length && queue[0]!.at <= ctx.currentTime) step = queue.shift()!.step;
  const held = ctx.state !== 'running';
  if (step !== state.step || held !== state.held) set({ ...state, step, held });
  frame = requestAnimationFrame(draw);
}

export const player = {
  play(key: string, next: SoundWorld) {
    const c = context(); // created and resumed inside the visitor's tap
    player.stop();
    void c.resume().then(schedule);
    openSession();
    world = next;
    silenced = new Set();
    nextStep = 0;
    nextTime = c.currentTime + 0.08;
    queue = [];
    set({ key, name: next.name, step: -1, held: false });
    timer = window.setInterval(schedule, 40);
    schedule();
    frame = requestAnimationFrame(draw);
  },
  stop() {
    clearInterval(timer);
    cancelAnimationFrame(frame);
    closeSession();
    world = null;
    if (state.key) set(STOPPED);
  },
  /** Apply edits or listening mutes to the running loop without restarting it. */
  update(key: string, next: SoundWorld, quiet: ReadonlySet<number> = new Set()) {
    if (state.key !== key) return;
    world = next;
    silenced = quiet;
    if (next.name !== state.name) set({ ...state, name: next.name });
  },
  /** One note from one layer. */
  audition(next: SoundWorld, layer: number) {
    const c = context();
    void c.resume();
    if (!session) openSession();
    send({ ...noteFor(next, layer, 0), hand: false }, c.currentTime + 0.03);
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const usePlayer = () => useSyncExternalStore(subscribe, () => state);
