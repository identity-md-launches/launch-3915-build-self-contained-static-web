import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useSwitchChain } from 'wagmi';
import { explain, useSigner, type TxState } from '../chain';
import { chain, links } from '../config';
import { audioSupported, player, usePlayer } from '../sound/player';
import type { SoundWorld } from '../sound/recipe';

/** Moves between sections: every surface can hand a sound to another one. */
export interface AppActions {
  openConnect: () => void;
  inspect: (id: number) => void;
  remix: (world: SoundWorld, from: string) => void;
  bindSound: (id: number) => void;
}
export const AppContext = createContext<AppActions | null>(null);
export const useApp = () => useContext(AppContext)!;

export function PlayButton({ id, world, className = 'btn', label = 'Play' }: { id: string; world: SoundWorld | null; className?: string; label?: string }) {
  const { key } = usePlayer();
  const playing = key === id;
  const text = playing ? 'Stop' : label;
  return (
    <button
      type="button"
      className={className}
      disabled={!playing && (!world || !audioSupported())}
      aria-label={world ? `${text} ${world.name}` : undefined}
      onClick={() => (playing ? player.stop() : world && player.play(id, world))}
    >
      <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true">
        {playing ? <path d="M1 1h10v10H1z" /> : <path d="M2 0.5 11.5 6 2 11.5z" />}
      </svg>
      {text}
    </button>
  );
}

/** The step to draw on a surface, or -1 when something else is playing. */
export const useStep = (id: string) => {
  const s = usePlayer();
  return s.key === id ? s.step : -1;
};

export function PlayStatus({ id, idle }: { id: string; idle: string }) {
  const s = usePlayer();
  if (!audioSupported()) return <p className="note">This browser has no WebAudio, so it cannot play sound.</p>;
  if (s.key !== id) return <p className="note">{idle}</p>;
  if (s.held) return <p className="note">The browser is holding sound back. Press Stop, then Play.</p>;
  return <p className="note num">Beat {Math.max(s.step, 0) + 1} of 12</p>;
}

/** A native modal: focus moves in, Escape and the backdrop close it, focus returns to the opener. */
export function Modal({ title, onClose, className = '', children }: { title: string; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    if (!ref.current?.open) ref.current?.showModal();
    return () => opener?.focus?.();
  }, []);
  return (
    <dialog ref={ref} className={`modal ${className}`} aria-labelledby="modal-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="modal-body">
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** A transaction button that first walks the visitor through connecting and switching network. */
export function WalletAction({ children, onClick, disabled, busy, className = 'btn' }: { children: ReactNode; onClick: () => void; disabled?: boolean; busy?: boolean; className?: string }) {
  const { connected, ready } = useSigner();
  const { openConnect } = useApp();
  const switching = useSwitchChain();
  if (!connected)
    return (
      <button type="button" className={className} onClick={openConnect}>
        Connect a wallet
      </button>
    );
  if (!ready)
    return (
      <span className="stack-sm">
        <button type="button" className={className} disabled={switching.isPending} onClick={() => switching.mutate({ chainId: chain.id })}>
          Switch to {chain.name}
        </button>
        {switching.error && <span className="error-text">{explain(switching.error)}</span>}
      </span>
    );
  return (
    <button type="button" className={className} disabled={disabled || busy} aria-busy={busy} onClick={onClick}>
      {busy && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

const PROGRESS = {
  checking: 'Checking the call on Sepolia.',
  signing: 'Confirm the transaction in your wallet.',
  pending: 'Sent. Waiting for Sepolia to confirm it.',
};

export function TxStatus({ state, children }: { state: TxState; children?: ReactNode }) {
  const hash = 'hash' in state ? state.hash : undefined;
  return (
    <div className="tx" role="status">
      {state.status !== 'idle' && (
        <div className={`callout ${state.status === 'error' ? 'bad' : state.status === 'done' ? 'good' : ''}`}>
          <p>{'message' in state ? state.message : PROGRESS[state.status]}</p>
          {hash && (
            <a href={links.tx(hash)} target="_blank" rel="noreferrer">
              View transaction
            </a>
          )}
          {state.status === 'done' && children}
        </div>
      )}
    </div>
  );
}

export const AddressLink = ({ address, children }: { address: string; children?: ReactNode }) => (
  <a className="mono wrap" href={links.address(address)} target="_blank" rel="noreferrer">
    {children ?? address}
  </a>
);

/** Reads a token or plane ID typed by a visitor. Null when it is not a positive whole number. */
export const parseId = (text: string): number | null => {
  const t = text.trim().replace(/^#/, '');
  return /^[1-9]\d{0,14}$/.test(t) ? Number(t) : null;
};
