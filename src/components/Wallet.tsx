import { useEffect, useRef, useState } from 'react';
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain, type Connector } from 'wagmi';
import { explain, short, useSigner } from '../chain';
import { chain } from '../config';
import { isMobileBrowser, OPEN_IN } from '../wallet/open-in';
import { WALLET_ICONS } from '../wallet/wallet-icons';
import { AddressLink, Modal, useApp } from './shared';

const svgUri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

/** The header control: connect, switch network, or show who is connected. */
export function WalletControl() {
  const { address, connected, ready } = useSigner();
  const { openConnect } = useApp();
  const disconnect = useDisconnect();
  const switching = useSwitchChain();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', onDown);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  if (!connected || !address)
    return (
      <button type="button" className="btn btn-ink" onClick={openConnect}>
        Connect
      </button>
    );
  return (
    <div className="account" ref={box}>
      {!ready && (
        <button type="button" className="btn btn-orange" disabled={switching.isPending} onClick={() => switching.mutate({ chainId: chain.id })}>
          Switch to {chain.name}
        </button>
      )}
      <button ref={trigger} type="button" className="btn mono" aria-expanded={open} aria-controls="account-menu" aria-label={`Account ${short(address)}`} onClick={() => setOpen(!open)}>
        {short(address)}
      </button>
      {open && (
        <div className="account-menu" id="account-menu">
          <AddressLink address={address} />
          {switching.error && <p className="error-text">{explain(switching.error)}</p>}
          <button type="button" className="btn" onClick={() => { disconnect.mutate({}); setOpen(false); }}>
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}

export function ConnectSheet({ onClose }: { onClose: () => void }) {
  const mobile = isMobileBrowser();
  const connectors = useConnectors();
  const { isConnected } = useConnection();
  const { mutate, isPending, variables, error } = useConnect();
  useEffect(() => {
    if (isConnected) onClose();
  }, [isConnected, onClose]);

  // Named extensions first. wagmi's generic injected row is only for a browser where discovery found none.
  const isInjected = (c: Connector) => c.type === 'injected';
  const named = connectors.some((c) => isInjected(c) && c.id !== 'injected');
  const rows = [...connectors.filter(isInjected), ...connectors.filter((c) => !isInjected(c))].filter((c) => !(c.id === 'injected' && (named || mobile)));
  const label = (c: Connector) => (c.id === 'injected' ? 'Browser wallet' : c.id === 'coinbaseWalletSDK' && mobile ? 'Coinbase Smart Wallet' : c.name);
  const icon = (c: Connector) => c.icon?.trim() ?? (WALLET_ICONS[c.id] ? svgUri(WALLET_ICONS[c.id]!) : undefined);

  return (
    <Modal title="Connect a wallet" onClose={onClose} className="sheet">
      <div className="wallet-rows">
        {mobile &&
          OPEN_IN.map((w) => (
            <a key={w.id} className="wallet-row" href={w.href(location.href)}>
              <img width={28} height={28} src={svgUri(WALLET_ICONS[w.id]!)} alt="" />
              Open in {w.name}
            </a>
          ))}
        {rows.map((c) => {
          const src = icon(c);
          return (
            <button key={c.uid} type="button" className="wallet-row" disabled={isPending} onClick={() => mutate({ connector: c, chainId: chain.id })}>
              {src ? (
                <img width={28} height={28} src={src} alt="" />
              ) : (
                <svg className="wallet-generic" width={28} height={28} viewBox="0 0 28 28" aria-hidden="true">
                  <path d="M4 8h18v13H4zM4 8l13-4v4M17 13h7v4h-7z" />
                </svg>
              )}
              {label(c)}
              {isPending && variables?.connector === c && <span className="note">Waiting for the wallet</span>}
            </button>
          );
        })}
      </div>
      <div role="status">{error && <p className="error-text">{explain(error)}</p>}</div>
      <p className="note">You need Sepolia test ETH. This site never asks for a mainnet transaction.</p>
    </Modal>
  );
}
