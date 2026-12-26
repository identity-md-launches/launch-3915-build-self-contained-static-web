// SPDX-License-Identifier: Apache-2.0
// Adapted from Melos's tones (melos-tones.js, Tiled Planes, pds.ein.place), Apache-2.0.
// Changes: ported to TypeScript, scheduled on the AudioContext clock into a caller-supplied output,
// and reduced to the seven voices. The partials, envelopes and pitches are unchanged.
// License text: public/licenses/Apache-2.0.txt

export interface Tone {
  voice: number;
  frequency: number;
  at: number;
  seconds: number;
  gain: number;
  pan: number;
  hand: boolean;
}

/** [frequency ratio, level, decay time constant in seconds] */
type Partial = readonly [number, number, number];

/** Middle C and the cents above it. */
export const frequencyOf = (cents: number) => 261.6256 * 2 ** (cents / 1200);

let noise: AudioBuffer | null = null;
function noiseFor(ctx: BaseAudioContext) {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  const length = Math.floor(ctx.sampleRate * 0.25);
  noise = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** Schedules one note and returns its sources so the caller can stop them early. */
export function strike(ctx: BaseAudioContext, output: AudioNode, tone: Tone): AudioScheduledSourceNode[] {
  const { frequency: f, at: t, gain, hand } = tone;
  if (gain <= 0 || f < 16 || f > 20_000) return []; // outside hearing
  const sources: AudioScheduledSourceNode[] = [];
  let out = output;
  if (tone.pan && ctx.createStereoPanner) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, tone.pan));
    pan.connect(output);
    out = pan;
  }
  const run = (node: AudioScheduledSourceNode, end: number) => {
    node.start(t);
    node.stop(end);
    sources.push(node);
  };
  const partials = (base: number, list: readonly Partial[], level: number, attack: number) => {
    for (const [ratio, amount, decay] of list) {
      const osc = ctx.createOscillator();
      const vca = ctx.createGain();
      osc.frequency.value = base * ratio;
      vca.gain.setValueAtTime(0.0001, t);
      vca.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * amount), t + attack);
      vca.gain.setTargetAtTime(0.0001, t + attack, decay);
      osc.connect(vca).connect(out);
      run(osc, t + attack + 5 * decay + 0.05);
    }
  };

  switch (tone.voice) {
    case 0: // glass
      partials(f, hand ? [[1, 0.6, 1.6], [1.0023, 0.6, 1.6]] : [[1, 1, 1.6], [2, 0.06, 0.6]], gain * 0.9, 0.025);
      break;
    case 1: // bell
      if (hand) partials(f * 0.5, [[1, 0.85, 1.25], [2, 0.26, 0.52], [3, 0.06, 0.16]], gain * 0.85, 0.006);
      else partials(f, [[0.5, 0.22, 1.7], [1, 0.78, 1.4], [2, 0.34, 0.68], [2.756, 0.13, 0.24], [4, 0.045, 0.11]], gain * 0.88, 0.005);
      break;
    case 2: // kalimba
      partials(hand ? f / 2 : f, [[1, 0.95, 0.78], [2, 0.15, 0.22], [2.95, 0.05, 0.032]], gain, 0.002);
      break;
    case 3: // marimba
      partials(f, hand ? [[1, 0.9, 0.15], [3.98, 0.14, 0.022]] : [[1, 1, 0.36], [3.98, 0.18, 0.04]], gain * 1.05, 0.003);
      break;
    case 4: // musicbox
      partials(hand ? f / 2 : f, [[1, 0.9, 0.85], [2, 0.24, 0.32], [4, 0.07, 0.09]], gain, 0.002);
      break;
    case 5: {
      // pad: a triangle through a gentle low-pass, slow to rise
      const base = hand ? f / 2 : f;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const vca = ctx.createGain();
      const end = t + Math.max(0.85, tone.seconds * 1.6);
      osc.type = 'triangle';
      osc.frequency.value = base;
      filter.type = 'lowpass';
      filter.frequency.value = Math.min(base * 3.2, ctx.sampleRate / 2.1);
      filter.Q.value = 0.4;
      vca.gain.setValueAtTime(0.0001, t);
      vca.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.85), t + 0.07);
      vca.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(filter).connect(vca).connect(out);
      run(osc, end + 0.05);
      break;
    }
    default: {
      // knock: a short triangle drop with a burst of filtered noise
      const base = hand ? f / 2 : f;
      const length = hand ? 0.12 : 0.22;
      const osc = ctx.createOscillator();
      const vca = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.97, t + length);
      vca.gain.setValueAtTime(0.0001, t);
      vca.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 1.6), t + 0.003);
      vca.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(vca).connect(out);
      run(osc, t + length + 0.02);
      const burst = ctx.createBufferSource();
      const band = ctx.createBiquadFilter();
      const wash = ctx.createGain();
      burst.buffer = noiseFor(ctx);
      band.type = 'bandpass';
      band.frequency.value = hand ? 900 : 2400;
      band.Q.value = 1;
      wash.gain.setValueAtTime(gain * (hand ? 0.4 : 1.1), t);
      wash.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      burst.connect(band).connect(wash).connect(out);
      run(burst, t + 0.04);
    }
  }
  return sources;
}
