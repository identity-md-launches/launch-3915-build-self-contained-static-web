import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { formatEther, keccak256, parseEventLogs } from 'viem';
import { simulateContract } from 'wagmi/actions';
import { soundNftAbi } from '../abi';
import { explain, useEthBalance, usePreflight, useSigner, useSupply, useTx } from '../chain';
import { chain, config, links, MAX_SUPPLY, MINT_FEE, SOUND_NFT } from '../config';
import { previewCard, svgDataUri, VOICE_COLORS } from '../sound/card';
import { player } from '../sound/player';
import { DIRECTIONS, exportTheme, importTheme, LAYER_LIMITS, localRecipeHash, MAX_LAYERS, SCALES, validateWorld, VOICES, ZERO_HASH, type Issue, type SoundLayer, type SoundWorld } from '../sound/recipe';
import { newLayer, STARTERS } from '../sound/starters';
import { download } from './Gallery';
import { BeatStrip, Ring } from './Ring';
import { PlayButton, PlayStatus, TxStatus, useApp, useStep, WalletAction } from './shared';

const KEY = 'draft';
const MAX_FILE = 256 * 1024;

export interface Draft {
  world: SoundWorld;
  notes: string[];
  from: string;
}

function NumberInput({ value, unit = 1, onChange, ...rest }: { value: number; unit?: number; onChange: (v: number) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  // Keep half-typed text such as "-" or "0." until it becomes a number.
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      type="number"
      {...rest}
      value={text ?? String(value / unit)}
      onChange={(e) => {
        setText(e.target.value);
        const n = e.target.valueAsNumber;
        if (Number.isFinite(n)) onChange(Math.round(n * unit) || 0);
      }}
      onBlur={() => setText(null)}
    />
  );
}

/** A slider and a number box for the same value, sharing one label and one error. */
function Dial({ label, value, limits, unit = 1, step = 1, issue, onChange }: { label: string; value: number; limits: readonly [number, number]; unit?: number; step?: number; issue?: string; onChange: (v: number) => void }) {
  const id = useId();
  const common = { min: limits[0] / unit, max: limits[1] / unit };
  return (
    <div className="dial">
      <label htmlFor={id}>{label}</label>
      <input type="range" aria-label={`${label} slider`} {...common} step={step / unit} value={value / unit} onChange={(e) => onChange(Math.round(e.target.valueAsNumber * unit) || 0)} />
      <NumberInput id={id} {...common} step={1 / unit} unit={unit} value={value} onChange={onChange} aria-invalid={!!issue} aria-describedby={issue ? `${id}-e` : undefined} />
      {issue && (
        <p id={`${id}-e`} className="error-text">
          {issue}
        </p>
      )}
    </div>
  );
}

function MelodyInput({ melody, issue, onChange }: { melody: readonly number[]; issue?: string; onChange: (m: number[]) => void }) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const parse = (t: string) => t.split(/[\s,]+/).filter(Boolean).map((n) => (/^[-+]?\d+$/.test(n) ? Number(n) || 0 : NaN));
  return (
    <div className="field">
      <label htmlFor={id}>Melody, as scale degrees</label>
      <input
        id={id}
        className="mono"
        autoComplete="off"
        spellCheck={false}
        value={text ?? melody.map((n) => (Number.isNaN(n) ? '?' : n)).join(', ')}
        aria-invalid={!!issue}
        aria-describedby={`${id}-h`}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parse(e.target.value));
        }}
        onBlur={() => !issue && setText(null)}
      />
      <p id={`${id}-h`} className={issue ? 'error-text' : 'note'}>
        {issue ?? '0 is the root. 1 to 32 notes, separated by commas.'}
      </p>
    </div>
  );
}

function LayerEditor({ world, index, startOpen, issues, step, onChange, onMove, onRemove, onDuplicate }: { world: SoundWorld; index: number; startOpen: boolean; issues: Issue[]; step: number; onChange: (l: SoundLayer) => void; onMove: (by: number) => void; onRemove: () => void; onDuplicate: () => void }) {
  const layer = world.layers[index]!;
  const id = useId();
  const count = world.layers.length;
  const issue = (key: string) => issues.find((x) => x.field === `layers.${index}.${key}`)?.message;
  const set = <K extends keyof SoundLayer>(key: K, value: SoundLayer[K]) => onChange({ ...layer, [key]: value });
  const broken = issues.some((x) => x.field.startsWith(`layers.${index}.`));
  return (
    <details className="layer" open={startOpen}>
      <summary>
        <span className="swatch" style={{ background: VOICE_COLORS[layer.voice] }} />
        <span className="layer-name">
          {index + 1}. {VOICES[layer.voice]}
          {layer.muted && ', muted'}
          {broken && <span className="error-text"> needs a fix</span>}
        </span>
        <BeatStrip layer={layer} step={step} />
      </summary>
      <div className="layer-body">
        <div className="pair">
          <div className="field">
            <label htmlFor={`${id}-v`}>Voice</label>
            <select id={`${id}-v`} value={layer.voice} onChange={(e) => set('voice', Number(e.target.value))}>
              {VOICES.map((v, i) => (
                <option key={v} value={i}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-d`}>Direction</label>
            <select id={`${id}-d`} value={layer.direction} onChange={(e) => set('direction', Number(e.target.value))}>
              {DIRECTIONS.map((v, i) => (
                <option key={v} value={i}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
        <MelodyInput melody={layer.melody} issue={issue('melody')} onChange={(m) => set('melody', m)} />
        <div className="dials">
          <Dial label="Pulses in 12 beats" value={layer.pulses} limits={LAYER_LIMITS.pulses} issue={issue('pulses')} onChange={(v) => set('pulses', v)} />
          <Dial label="Rotation" value={layer.rotation} limits={LAYER_LIMITS.rotation} issue={issue('rotation')} onChange={(v) => set('rotation', v)} />
          <Dial label="Gain" value={layer.gainBps} limits={LAYER_LIMITS.gainBps} unit={10_000} step={100} issue={issue('gainBps')} onChange={(v) => set('gainBps', v)} />
          <Dial label="Pan" value={layer.panBps} limits={LAYER_LIMITS.panBps} unit={1000} step={50} issue={issue('panBps')} onChange={(v) => set('panBps', v)} />
          <Dial label="Octave" value={layer.octave} limits={LAYER_LIMITS.octave} issue={issue('octave')} onChange={(v) => set('octave', v)} />
          <Dial label="Detune in cents" value={layer.detuneCents} limits={LAYER_LIMITS.detuneCents} issue={issue('detuneCents')} onChange={(v) => set('detuneCents', v)} />
          <Dial label="Duration in beats" value={layer.durationCentiBeats} limits={LAYER_LIMITS.durationCentiBeats} unit={100} step={10} issue={issue('durationCentiBeats')} onChange={(v) => set('durationCentiBeats', v)} />
        </div>
        <div className="row">
          <label className="check">
            <input type="checkbox" checked={layer.muted} onChange={(e) => set('muted', e.target.checked)} />
            Muted
          </label>
          <label className="check">
            <input type="checkbox" checked={layer.respond} onChange={(e) => set('respond', e.target.checked)} />
            Responds to board moves
          </label>
        </div>
        <div className="row">
          <button type="button" className="btn btn-sm" disabled={issues.length > 0} onClick={() => player.audition(world, index)}>
            Hear one note
          </button>
          <button type="button" className="btn btn-sm" disabled={count >= MAX_LAYERS} onClick={onDuplicate}>
            Duplicate
          </button>
          <button type="button" className="btn btn-sm" disabled={index === 0} onClick={() => onMove(-1)}>
            Move up
          </button>
          <button type="button" className="btn btn-sm" disabled={index === count - 1} onClick={() => onMove(1)}>
            Move down
          </button>
          <button type="button" className="btn btn-sm" disabled={count === 1} onClick={onRemove}>
            Remove layer {index + 1}
          </button>
        </div>
      </div>
    </details>
  );
}

function ImportPanel({ onImport }: { onImport: (text: string, from: string) => string | null }) {
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const read = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE) setError('This file is over 256 KB. Choose sound-theme.json, not the whole bundle.');
    else setError(onImport(await f.text(), f.name) ?? '');
    if (file.current) file.current.value = '';
  };
  return (
    <div
      className={`import ${over ? 'over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void read(e.dataTransfer.files[0]);
      }}
    >
      <div className="row">
        <label className="btn file-btn">
          Import sound-theme.json
          <input ref={file} type="file" accept=".json,application/json" onChange={(e) => void read(e.target.files?.[0])} />
        </label>
        <div className="field inline">
          <label htmlFor="starter">Start from</label>
          <select id="starter" value="" onChange={(e) => onImport(exportTheme(STARTERS[Number(e.target.value)]!), STARTERS[Number(e.target.value)]!.name)}>
            <option value="" disabled>
              Choose a starter
            </option>
            {STARTERS.map((s, i) => (
              <option key={s.name} value={i}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <details>
        <summary>Paste JSON instead</summary>
        <div className="field">
          <label htmlFor="paste">Recipe JSON</label>
          <textarea id="paste" className="mono" rows={5} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="button" className="btn btn-sm" onClick={() => setError(onImport(text, 'pasted JSON') ?? '')}>
            Import pasted JSON
          </button>
        </div>
      </details>
      <p className="error-text" role="status">
        {error}
      </p>
    </div>
  );
}

export function Composer({ draft, onDraft }: { draft: Draft; onDraft: (d: Draft) => void }) {
  const { world } = draft;
  const issues = useMemo(() => validateWorld(world), [world]);
  const valid = issues.length === 0;
  const step = useStep(KEY);
  const [revision, setRevision] = useState(0);
  const [openLayer, setOpenLayer] = useState(0);
  const layers = world.layers;

  useEffect(() => {
    if (valid) player.update(KEY, world);
  }, [world, valid]);

  const edit = (patch: Partial<SoundWorld>) => onDraft({ ...draft, world: { ...world, ...patch } });
  const issue = (field: string) => issues.find((x) => x.field === field)?.message;
  const restructure = (next: SoundLayer[], focus: number) => {
    setOpenLayer(focus);
    edit({ layers: next });
    setRevision(revision + 1); // remount layer editors so half-typed text never follows the wrong layer
  };
  const importText = (text: string, from: string): string | null => {
    try {
      const { world: next, notes } = importTheme(text);
      onDraft({ world: next, notes, from });
      setOpenLayer(0);
      setRevision(revision + 1);
      return null;
    } catch (error) {
      return explain(error);
    }
  };

  return (
    <section id="compose" aria-labelledby="compose-title">
      <div className="section-head">
        <h2 id="compose-title">Compose and mint</h2>
        <p>
          Build one to seven layers here, or bring a recipe from the{' '}
          <a href={links.studio} target="_blank" rel="noreferrer">
            Tiled Planes studio
          </a>
          . Composing and listening are free.
        </p>
      </div>
      <div className="compose">
        <div className="panel preview">
          <Ring world={world} step={step} />
          <div className="row">
            <PlayButton id={KEY} world={valid ? world : null} className="btn btn-orange btn-lg" label="Play draft" />
            <button type="button" className="btn" disabled={!valid} onClick={() => download('sound-theme.json', exportTheme(world))}>
              Download sound-theme.json
            </button>
          </div>
          <PlayStatus id={KEY} idle={valid ? 'Edits are heard while the loop plays.' : 'Fix the marked settings to play this draft.'} />
        </div>

        <div className="panel editor">
          <ImportPanel onImport={importText} />
          {draft.from && (
            <div className="callout" role="status">
              <p>Loaded {draft.from}.</p>
              {draft.notes.length > 0 && (
                <ul>
                  {draft.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="field">
            <label htmlFor="world-name">Name</label>
            <input id="world-name" autoComplete="off" value={world.name} aria-invalid={!!issue('name')} aria-describedby="world-name-h" onChange={(e) => edit({ name: e.target.value })} />
            <p id="world-name-h" className={issue('name') ? 'error-text' : 'note'}>
              {issue('name') ?? `${world.name.length} of 64 characters`}
            </p>
          </div>
          <div className="field">
            <label htmlFor="world-scale">Scale</label>
            <select id="world-scale" value={world.scale} onChange={(e) => edit({ scale: Number(e.target.value) })}>
              {SCALES.map((s, i) => (
                <option key={s} value={i}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="dials">
            <Dial label="Speed" value={world.speedBps} limits={[250, 4000]} unit={1000} step={50} issue={issue('speedBps')} onChange={(v) => edit({ speedBps: v })} />
            <Dial label="Root in cents" value={world.rootCents} limits={[-1200, 1200]} step={100} issue={issue('rootCents')} onChange={(v) => edit({ rootCents: v })} />
          </div>
          <label className="check">
            <input type="checkbox" checked={world.boardEnabled} onChange={(e) => edit({ boardEnabled: e.target.checked })} />
            Board link starts on
          </label>

          <h3>Layers</h3>
          <div className="layer-list">
            {layers.map((_, i) => (
              <LayerEditor
                key={`${revision}-${i}`}
                world={world}
                index={i}
                startOpen={i === openLayer}
                issues={issues}
                step={step}
                onChange={(next) => edit({ layers: layers.map((l, j) => (j === i ? next : l)) })}
                onDuplicate={() => restructure([...layers.slice(0, i + 1), layers[i]!, ...layers.slice(i + 1)], i + 1)}
                onRemove={() => restructure(layers.filter((_, j) => j !== i), Math.max(0, i - 1))}
                onMove={(by) => {
                  const next = [...layers];
                  [next[i], next[i + by]] = [next[i + by]!, next[i]!];
                  restructure(next, i + by);
                }}
              />
            ))}
          </div>
          <button type="button" className="btn" disabled={layers.length >= MAX_LAYERS} onClick={() => restructure([...layers, newLayer(layers.length)], layers.length)}>
            {layers.length >= MAX_LAYERS ? 'Seven layers is the limit' : 'Add a layer'}
          </button>
          <details className="extras">
            <summary>The Mathematics of a ring</summary>
            <p>
              A layer with <span className="mono">p</span> pulses sounds on beat <span className="mono">s</span> when <span className="mono">(s + rotation) × p mod 12</span> is less than <span className="mono">p</span>. That spreads the pulses as evenly as twelve beats allow. Each beat lasts <span className="mono">10/27</span> of a second, divided by the speed.
            </p>
          </details>
          <BundleFields world={world} issue={issue} edit={edit} />
        </div>

        <MintPanel world={world} issues={issues} />
      </div>
    </section>
  );
}

function BundleFields({ world, issue, edit }: { world: SoundWorld; issue: (f: string) => string | undefined; edit: (p: Partial<SoundWorld>) => void }) {
  const hash = world.bundleHash === ZERO_HASH ? '' : world.bundleHash;
  const field = (name: string) => ({ 'aria-invalid': !!issue(name), 'aria-describedby': issue(name) ? `${name}-e` : undefined });
  const error = (name: string) =>
    issue(name) && (
      <p id={`${name}-e`} className="error-text">
        {issue(name)}
      </p>
    );
  return (
    <details className="extras" open={!!(hash || world.bundleCid) || undefined}>
      <summary>Bundle and epoch, optional</summary>
      <div className="stack">
        <div className="field">
          <label htmlFor="bundle-cid">IPFS CID of your offline player</label>
          <input id="bundle-cid" className="mono" autoComplete="off" spellCheck={false} value={world.bundleCid} {...field('bundleCid')} onChange={(e) => edit({ bundleCid: e.target.value.trim() })} />
          {error('bundleCid')}
        </div>
        <div className="field">
          <label htmlFor="bundle-hash">Keccak-256 hash of your bundle</label>
          <input id="bundle-hash" className="mono" autoComplete="off" spellCheck={false} value={hash} {...field('bundleHash')} onChange={(e) => edit({ bundleHash: (e.target.value.trim() || ZERO_HASH) as SoundWorld['bundleHash'] })} />
          {error('bundleHash')}
          <label className="btn btn-sm file-btn">
            Hash a bundle file
            <input
              type="file"
              accept=".zip,application/zip"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) edit({ bundleHash: keccak256(new Uint8Array(await file.arrayBuffer())) });
              }}
            />
          </label>
          <p className="note">The file is hashed on this device and never uploaded.</p>
        </div>
        <div className="field">
          <label htmlFor="epoch">Epoch</label>
          <NumberInput id="epoch" min={0} max={0xffffffff} value={world.epoch} {...field('epoch')} onChange={(v) => edit({ epoch: v })} />
          {error('epoch')}
        </div>
      </div>
    </details>
  );
}

function Check({ state, children }: { state: 'ok' | 'bad' | 'wait'; children: React.ReactNode }) {
  return (
    <li className={`check-${state}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        {state === 'ok' ? <path d="M3 8.5l3.5 3.5L13 4.5" /> : state === 'bad' ? <path d="M4 4l8 8M12 4l-8 8" /> : <path d="M3 8h10" />}
      </svg>
      <span>
        <span className="sr">{state === 'ok' ? 'Passed: ' : state === 'bad' ? 'Failed: ' : 'Waiting: '}</span>
        {children}
      </span>
    </li>
  );
}

function MintPanel({ world, issues }: { world: SoundWorld; issues: Issue[] }) {
  const { inspect } = useApp();
  const { address, ready } = useSigner();
  const supply = useSupply();
  const balance = useEthBalance(ready ? address : undefined);
  const settled = useDebounced(world, 400);
  const current = settled === world;
  const valid = issues.length === 0;
  const settledValid = useMemo(() => validateWorld(settled).length === 0, [settled]);
  const preflight = usePreflight(settledValid ? settled : null);
  const { state, run, busy, reset } = useTx();
  const [minted, setMinted] = useState<{ id: number; hash: string } | null>(null);
  const card = useDeferredValue(valid ? world : null);
  const nextId = supply.data === undefined ? '?' : String(supply.data + 1);
  const cardUri = useMemo(() => card && svgDataUri(previewCard(card, nextId)), [card, nextId]);

  const checked = valid && current ? preflight.data : undefined;
  const failure = valid && current ? preflight.error : null;
  const soldOut = supply.data !== undefined && supply.data >= MAX_SUPPLY;
  const poor = balance.data !== undefined && balance.data < MINT_FEE;
  const mine = minted && checked?.hash === minted.hash ? minted.id : null;
  const passed = !!checked?.matches && !checked.claimed && !soldOut && !poor;

  useEffect(() => {
    if (state.status === 'error') reset(); // an old failure does not describe an edited recipe
  }, [world]);

  const mint = () => {
    setMinted(null);
    void run({
      simulate: () => simulateContract(config, { address: SOUND_NFT, abi: soundNftAbi, functionName: 'mintSoundWorld', args: [world], value: MINT_FEE, chainId: chain.id, account: address }),
      done: (receipt) => {
        const [event] = parseEventLogs({ abi: soundNftAbi, eventName: 'SoundWorldMinted', logs: receipt.logs });
        const id = event ? Number(event.args.tokenId) : null;
        if (event) setMinted({ id: Number(event.args.tokenId), hash: event.args.recipeHash });
        return id ? `${world.name} is minted as sound #${id}.` : 'Your Sound World is minted.';
      },
    });
  };

  return (
    <div className="panel mint">
      <h3>Check and mint</h3>
      {cardUri && <img className="card-preview" src={cardUri} width={600} height={720} alt={`Preview of the on-chain card for ${world.name}`} />}
      <ul className="checks">
        {valid ? (
          <Check state="ok">Every setting is inside the contract's limits.</Check>
        ) : (
          issues.slice(0, 5).map((x) => (
            <Check key={x.field} state="bad">
              {x.message}
            </Check>
          ))
        )}
        {valid && !failure && (
          <>
            <Check state={checked ? (checked.matches ? 'ok' : 'bad') : 'wait'}>
              {checked ? (checked.matches ? 'Sepolia returns the same recipe hash.' : 'Sepolia returns a different hash. Do not mint.') : 'Asking Sepolia for the recipe hash.'}
            </Check>
            <Check state={checked ? (checked.claimed && !mine ? 'bad' : 'ok') : 'wait'}>
              {checked ? (mine ? `You minted this recipe as sound #${mine}. Change any setting to mint another.` : checked.claimed ? 'This exact recipe is already minted. Change any setting.' : 'Nobody has minted this recipe.') : 'Looking for an earlier mint.'}
            </Check>
          </>
        )}
        {soldOut && <Check state="bad">All 10,000 Sound Worlds are minted.</Check>}
        {ready && poor && <Check state="bad">This wallet holds {Number(formatEther(balance.data!)).toFixed(4)} Sepolia ETH, less than the mint fee.</Check>}
      </ul>
      {failure && (
        <div className="callout bad">
          <p>{explain(failure)}</p>
          <button type="button" className="btn btn-sm" onClick={() => void preflight.refetch()}>
            Check again
          </button>
        </div>
      )}
      {valid && (
        <dl className="provenance">
          <dt>Recipe hash</dt>
          <dd className="mono wrap" data-testid="recipe-hash">
            {localRecipeHash(world)}
          </dd>
        </dl>
      )}
      <WalletAction className="btn btn-emerald btn-lg" onClick={mint} disabled={!passed} busy={busy}>
        Mint for 0.005 ETH
      </WalletAction>
      <p className="note">Sepolia test ETH, plus gas. A mint is permanent: the recipe cannot be edited or minted twice. The fee goes to the project treasury.</p>
      <TxStatus state={state}>
        {minted && (
          <button type="button" className="btn btn-sm" onClick={() => inspect(minted.id)}>
            Open sound #{minted.id}
          </button>
        )}
      </TxStatus>
    </div>
  );
}

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}
