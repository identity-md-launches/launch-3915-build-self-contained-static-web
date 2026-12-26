import { SCALES, type SoundWorld } from './recipe';

/** Same order as VOICES. These are the colours written into every on-chain card. */
export const VOICE_COLORS = ['#75F4D3', '#FFD47D', '#FDA284', '#FF80B7', '#C4ABFF', '#88B6FF', '#CAED80'] as const;

/** The SVG RhythmCard.sol returns for this recipe and ID, drawn before the token exists. */
export function previewCard(w: SoundWorld, id: string): string {
  const rings = w.layers
    .map((l, i) => {
      const r = 204 - 24 * i;
      const offset = (120 + l.rotation) % 12;
      let steps = '';
      for (let beat = 0; beat < 12; beat++) {
        const hit = (beat * l.pulses) % 12 < l.pulses;
        steps += `<circle transform="rotate(${((beat + offset) % 12) * 30})" cy="-${r}${hit ? '" r="8"/>' : '" r="2" opacity=".45"/>'}`;
      }
      return `<g fill="${VOICE_COLORS[l.voice]}${l.muted ? '" opacity=".32">' : '">'}<circle r="${r}" fill="none" stroke="#455064" stroke-width="1"/>${steps}</g>`;
    })
    .join('');
  const escape = (s: string) => s.replace(/&/g, '&amp;');
  const title =
    `<text x="32" y="602" xml:space="preserve" font-size="24">${escape(w.name.slice(0, 32))}` +
    (w.name.length > 32 ? `<tspan x="32" dy="30">${escape(w.name.slice(32))}</tspan></text>` : '</text>');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720" width="600" height="720" font-family="monospace" fill="#F2F6FC">' +
    '<rect width="600" height="720" fill="#0C1220"/>' +
    '<path stroke="#334155" d="M32 66H568M32 556H568"/>' +
    '<g font-size="16"><text x="32" y="43" letter-spacing="3">TILED PLANES</text>' +
    `<text x="568" y="43" text-anchor="end" fill="#75F4D3">SOUND / ${id}</text></g>` +
    '<g transform="translate(300 310)"><circle r="219" fill="#101929" stroke="#273247"/>' +
    '<g fill="#91A2BA" text-anchor="middle" font-size="13"><text y="-225">12</text><text x="232" y="5">03</text><text y="235">06</text><text x="-232" y="5">09</text></g>' +
    rings +
    '<path fill="#75F4D3" d="M-29 -11L0 -26 29 -11 0 4Z"/>' +
    '<path stroke="#75F4D3" stroke-width="3" fill="none" d="M-29 0L0 15 29 0M-29 11L0 26 29 11"/></g>' +
    title +
    `<g fill="#91A2BA" font-size="16"><text x="32" y="685">${SCALES[w.scale]} / ${w.layers.length === 1 ? '1 layer' : `${w.layers.length} layers`}</text>` +
    '<text x="568" y="685" text-anchor="end">12 beats / base 10/27 s</text></g></svg>'
  );
}

export const svgDataUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
