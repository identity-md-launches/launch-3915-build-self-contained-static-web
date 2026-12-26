import { useEffect, useState } from 'react';
import { explain, isMissingToken, useProvenance, useSupply, useToken } from '../chain';
import { links, MAX_SUPPLY, SOUND_NFT } from '../config';
import { VOICE_COLORS } from '../sound/card';
import { player, usePlayer } from '../sound/player';
import { exportTheme, SCALES, VOICES, type SoundWorld } from '../sound/recipe';
import { STARTERS } from '../sound/starters';
import { cardDiffers } from '../sound/timing';
import { BeatStrip, LayerFacts, Ring } from './Ring';
import { AddressLink, Modal, parseId, PlayButton, PlayStatus, useApp, useStep } from './shared';

const PAGE = 8;
const count = new Intl.NumberFormat('en-GB');

export function Supply() {
  const supply = useSupply();
  if (supply.data === undefined)
    return supply.error ? (
      <p className="supply">
        <span className="error-text">{explain(supply.error)}</span>{' '}
        <button type="button" className="link-btn" onClick={() => void supply.refetch()}>
          Read supply again
        </button>
      </p>
    ) : (
      <p className="supply">Reading supply from Sepolia</p>
    );
  return (
    <p className="supply">
      <strong className="num" data-testid="supply">
        {count.format(supply.data)} / {count.format(MAX_SUPPLY)}
      </strong>{' '}
      minted on Sepolia
    </p>
  );
}

/** First screen: a playable Sound World. The newest minted one when it exists, a labelled starter until then. */
export function Hero() {
  const { remix } = useApp();
  const supply = useSupply();
  const newest = useToken(supply.data ? supply.data : null);
  const [picked, setPicked] = useState<number | null>(null);
  const onChain = picked === null ? newest.data : undefined;
  const world: SoundWorld = onChain?.world ?? STARTERS[picked ?? 0]!;
  const id = 'hero';
  const step = useStep(id);

  useEffect(() => player.update(id, world), [world]);

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">
          <span>Play it.</span> <span>Mint it.</span>{' '}
          <span>
            <em>Bind it.</em>
          </span>
        </h1>
        <p className="lede">Sound Worlds are twelve-beat loops for seven synthesised voices, stored whole on Sepolia.</p>
      </div>
      <div className="deck">
        <Ring world={world} step={step} />
        <div className="deck-side">
          <h2 className="deck-title">{world.name}</h2>
          <p className="note">{onChain ? `Sound #${supply.data}, the newest mint` : 'Starter recipe, not minted'}</p>
          <div className="row">
            <PlayButton id={id} world={world} className="btn btn-orange btn-lg" />
            <button type="button" className="btn btn-lg" onClick={() => remix(world, onChain ? `Sound #${supply.data}` : world.name)}>
              Remix and mint
            </button>
          </div>
          <PlayStatus id={id} idle={`${world.layers.length} layers, ${SCALES[world.scale]} scale`} />
          <fieldset className="chips">
            <legend>Listen to</legend>
            {newest.data && (
              <label className="chip">
                <input type="radio" name="hero-world" checked={picked === null} onChange={() => setPicked(null)} />
                <span>Newest mint</span>
              </label>
            )}
            {STARTERS.map((s, i) => (
              <label className="chip" key={s.name}>
                <input type="radio" name="hero-world" checked={!onChain && (picked ?? 0) === i} onChange={() => setPicked(i)} />
                <span>{s.name}</span>
              </label>
            ))}
          </fieldset>
          <Supply />
        </div>
      </div>
    </section>
  );
}

export function Gallery() {
  const { inspect } = useApp();
  const supply = useSupply();
  const [page, setPage] = useState(0);
  const [lookup, setLookup] = useState('');
  const [lookupError, setLookupError] = useState('');
  const total = supply.data ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const first = total - page * PAGE;
  const ids = Array.from({ length: Math.max(0, Math.min(PAGE, first)) }, (_, i) => first - i);

  return (
    <section id="gallery" aria-labelledby="gallery-title">
      <div className="section-head">
        <h2 id="gallery-title">Sound gallery</h2>
        <form
          className="lookup"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const id = parseId(lookup);
            if (!id) return setLookupError('Enter a sound number, such as 1.');
            if (supply.data !== undefined && id > supply.data) return setLookupError(`Sound #${id} is not minted yet.`);
            setLookupError('');
            inspect(id);
          }}
        >
          <label htmlFor="lookup">Sound number</label>
          <div className="row">
            <input id="lookup" name="sound-number" inputMode="numeric" autoComplete="off" value={lookup} aria-invalid={!!lookupError} aria-describedby="lookup-error" onChange={(e) => setLookup(e.target.value)} />
            <button type="submit" className="btn">
              Open sound
            </button>
          </div>
          <p id="lookup-error" className="error-text" role="status">
            {lookupError}
          </p>
        </form>
      </div>

      {supply.isPending && (
        <div className="grid" aria-busy="true" aria-label="Reading the gallery">
          <div className="token skeleton" />
          <div className="token skeleton" />
        </div>
      )}
      {supply.error && supply.data === undefined && (
        <div className="panel">
          <p>{explain(supply.error)}</p>
          <button type="button" className="btn" onClick={() => void supply.refetch()}>
            Try again
          </button>
        </div>
      )}
      {supply.data === 0 && (
        <div className="panel empty">
          <h3>No Sound World is minted yet</h3>
          <p>
            <AddressLink address={SOUND_NFT}>PlaneSoundNFT</AddressLink> is live on Sepolia with zero mints. The first one appears here within 20 seconds of confirmation.
          </p>
          <a className="btn btn-orange" href="#compose">
            Compose the first one
          </a>
        </div>
      )}
      {total > 0 && (
        <>
          <ul className="grid">
            {ids.map((id) => (
              <TokenCard key={id} id={id} />
            ))}
          </ul>
          {pages > 1 && (
            <nav className="pager" aria-label="Gallery pages">
              <button type="button" className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Newer
              </button>
              <span className="num">
                Page {page + 1} of {pages}
              </span>
              <button type="button" className="btn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
                Older
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

function TokenCard({ id }: { id: number }) {
  const token = useToken(id);
  const { inspect } = useApp();
  const world = token.data?.world;
  if (token.error)
    return (
      <li className="token">
        <div className="token-body">
          <h3>Sound #{id}</h3>
          <p className="error-text">{explain(token.error)}</p>
          <button type="button" className="btn" onClick={() => void token.refetch()}>
            Try again
          </button>
        </div>
      </li>
    );
  if (!world) return <li className="token skeleton" aria-label={`Loading sound ${id}`} />;
  return (
    <li className="token">
      <img src={token.data!.image} width={600} height={720} alt={`On-chain rhythm rings for ${world.name}`} />
      <div className="token-body">
        <h3 className="wrap">{world.name}</h3>
        <p className="note">
          Sound #{id}, {world.layers.length === 1 ? '1 layer' : `${world.layers.length} layers`}, {SCALES[world.scale]}
        </p>
        <div className="row">
          <PlayButton id={`token:${id}`} world={world} />
          <button type="button" className="btn" aria-label={`Inspect ${world.name}`} onClick={() => inspect(id)}>
            Inspect
          </button>
        </div>
      </div>
    </li>
  );
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** One minted sound: the card from tokenURI, every layer, provenance, and what to do next. */
export function Inspector({ id, onClose }: { id: number; onClose: () => void }) {
  const token = useToken(id);
  const provenance = useProvenance(id);
  const { remix, bindSound } = useApp();
  const [quiet, setQuiet] = useState<ReadonlySet<number>>(new Set());
  const key = `token:${id}`;
  const playing = usePlayer().key === key;
  const step = useStep(key);
  const world = token.data?.world;

  useEffect(() => {
    if (playing && world) player.update(key, world, quiet);
  }, [playing, key, world, quiet]);

  const toggle = (i: number) => {
    const next = new Set(quiet);
    if (!next.delete(i)) next.add(i);
    setQuiet(next);
  };

  return (
    <Modal title={world ? world.name : `Sound #${id}`} onClose={onClose} className="inspector">
      {token.error ? (
        <div className="stack">
          <p>{isMissingToken(token.error) ? `Sound #${id} is not minted yet.` : explain(token.error)}</p>
          <button type="button" className="btn" onClick={() => void token.refetch()}>
            Try again
          </button>
        </div>
      ) : !world ? (
        <p>Reading sound #{id} from Sepolia</p>
      ) : (
        <div className="inspect">
          <div className="inspect-art">
            <img src={token.data!.image} width={600} height={720} alt={`On-chain rhythm rings for ${world.name}`} />
            <PlayButton id={key} world={world} className="btn btn-orange btn-lg" />
            <PlayStatus id={key} idle={`Sound #${id}, ${SCALES[world.scale]} scale, ${world.speedBps / 1000}x speed`} />
            <div className="row">
              <button type="button" className="btn" onClick={() => remix(world, `Sound #${id}`)}>
                Remix
              </button>
              <button type="button" className="btn" onClick={() => bindSound(id)}>
                Bind to a plane
              </button>
              <button type="button" className="btn" onClick={() => download(`sound-${id}-sound-theme.json`, exportTheme(world))}>
                Download sound-theme.json
              </button>
            </div>
          </div>
          <div className="stack">
            <h3>Layers</h3>
            {world.layers.some(cardDiffers) && (
              <p className="note">The on-chain card turns rotated layers clockwise. The studio engine plays them turned the other way. The beats below show what you hear.</p>
            )}
            <ol className="layers">
              {world.layers.map((layer, i) => (
                <li key={i}>
                  <div className="layer-line">
                    <span className="swatch" style={{ background: VOICE_COLORS[layer.voice] }} />
                    <h4>{VOICES[layer.voice]}</h4>
                    {layer.muted && <span className="note">muted by its composer</span>}
                    {playing && !layer.muted && (
                      <button type="button" className="btn btn-sm" aria-pressed={quiet.has(i)} aria-label={`Silence layer ${i + 1}, ${VOICES[layer.voice]}`} onClick={() => toggle(i)}>
                        Silence
                      </button>
                    )}
                  </div>
                  <BeatStrip layer={layer} step={step} />
                  <details>
                    <summary>Settings for layer {i + 1}</summary>
                    <LayerFacts layer={layer} />
                  </details>
                </li>
              ))}
            </ol>
            <h3>Provenance</h3>
            {provenance.error ? (
              <p className="error-text">{explain(provenance.error)}</p>
            ) : (
              <dl className="provenance">
                <dt>Composer</dt>
                <dd>{provenance.data ? <AddressLink address={provenance.data.creator} /> : 'Reading'}</dd>
                <dt>Holder</dt>
                <dd>{provenance.data ? <AddressLink address={provenance.data.owner} /> : 'Reading'}</dd>
                <dt>Recipe hash</dt>
                <dd className="mono wrap">{provenance.data?.hash ?? 'Reading'}</dd>
                {token.data!.animationUrl && (
                  <>
                    <dt>Offline player, not checked by this site</dt>
                    <dd className="mono wrap">{token.data!.animationUrl}</dd>
                  </>
                )}
              </dl>
            )}
            <a href={links.token(id)} target="_blank" rel="noreferrer">
              View on Etherscan
            </a>
          </div>
        </div>
      )}
    </Modal>
  );
}
