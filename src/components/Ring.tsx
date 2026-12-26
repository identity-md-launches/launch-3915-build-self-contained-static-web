import { VOICE_COLORS } from '../sound/card';
import { DIRECTIONS, VOICES, type SoundLayer, type SoundWorld } from '../sound/recipe';
import { isHit } from '../sound/timing';

const BEATS = Array.from({ length: 12 }, (_, i) => i);
const at = (radius: number, beat: number): [number, number] => {
  const angle = (beat * Math.PI) / 6;
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
};

/** Rhythm rings as they are heard: one ring per layer, twelve beats clockwise from the top. */
export function Ring({ world, step = -1, silenced }: { world: SoundWorld; step?: number; silenced?: ReadonlySet<number> }) {
  const label = `Rhythm rings. ${world.layers.map((l) => `${VOICES[l.voice]} plays ${BEATS.filter((b) => isHit(l, b)).length} of 12 beats${l.muted ? ', muted' : ''}`).join('; ')}.`;
  const [hx, hy] = at(222, Math.max(step, 0));
  return (
    <svg className="ring" viewBox="-240 -240 480 480" role="img" aria-label={label}>
      <circle r="224" className="ring-plate" />
      {step >= 0 && <line className="ring-hand" x2={hx} y2={hy} />}
      {world.layers.map((layer, i) => {
        const radius = 204 - 24 * i;
        return (
          <g key={i} opacity={layer.muted || silenced?.has(i) ? 0.3 : 1}>
            <circle r={radius} className="ring-track" />
            {BEATS.map((b) => {
              const [cx, cy] = at(radius, b);
              return isHit(layer, b) ? (
                <circle key={b} cx={cx} cy={cy} r={b === step ? 12 : 9} fill={VOICE_COLORS[layer.voice]} className="ring-hit" />
              ) : (
                <circle key={b} cx={cx} cy={cy} r="2.5" className="ring-rest" />
              );
            })}
          </g>
        );
      })}
      <path className="ring-plane" d="M-29 -11L0 -26 29 -11 0 4Z" />
      <path className="ring-planes" d="M-29 0L0 15 29 0M-29 11L0 26 29 11" />
    </svg>
  );
}

/** One layer's twelve beats in a row. The text beside it carries the same facts. */
export function BeatStrip({ layer, step = -1 }: { layer: SoundLayer; step?: number }) {
  return (
    <span className="strip" aria-hidden="true">
      {BEATS.map((b) => (
        <span key={b} className={b === step ? 'now' : undefined} style={isHit(layer, b) ? { background: VOICE_COLORS[layer.voice] } : undefined} />
      ))}
    </span>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export function LayerFacts({ layer }: { layer: SoundLayer }) {
  const pan = layer.panBps === 0 ? 'centre' : `${Math.abs(layer.panBps) / 10}% ${layer.panBps < 0 ? 'left' : 'right'}`;
  const facts: [string, string][] = [
    ['Pulses', `${layer.pulses} of 12`],
    ['Rotation', signed(layer.rotation)],
    ['Direction', DIRECTIONS[layer.direction]!],
    ['Gain', String(layer.gainBps / 10_000)],
    ['Pan', pan],
    ['Octave', signed(layer.octave)],
    ['Detune', `${signed(layer.detuneCents)} cents`],
    ['Duration', `${layer.durationCentiBeats / 100} beats`],
    ['Board', layer.respond ? 'responds' : 'off'],
    ['Melody', layer.melody.join(', ')],
  ];
  return (
    <dl className="facts">
      {facts.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
