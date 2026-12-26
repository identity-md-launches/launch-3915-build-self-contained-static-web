import { useState } from 'react';
import { formatEther, getAddress, isAddress, parseEventLogs, type Address } from 'viem';
import { simulateContract } from 'wagmi/actions';
import { binderAbi, planeAbi, soundNftAbi } from '../abi';
import { explain, isMissingToken, PLANE_SCAN, short, useOwnedPlanes, usePending, usePlane, useSigner, useToken, useTx } from '../chain';
import { BIND_FEE, BINDER, chain, COLLECTIONS, config, SOUND_NFT } from '../config';
import { AddressLink, parseId, PlayButton, TxStatus, useApp, WalletAction } from './shared';

/** Names a minted sound and lets the visitor hear it. */
function SoundLine({ id, playKey }: { id: number; playKey: string }) {
  const token = useToken(id);
  const { inspect } = useApp();
  if (token.error) return <p className="error-text">{isMissingToken(token.error) ? `Sound #${id} is not minted yet.` : explain(token.error)}</p>;
  if (!token.data) return <p className="note">Reading sound #{id}</p>;
  return (
    <div className="row sound-line">
      <PlayButton id={playKey} world={token.data.world} className="btn btn-sm" />
      <button type="button" className="link-btn wrap" onClick={() => inspect(id)}>
        {token.data.world.name}, sound #{id}
      </button>
    </div>
  );
}

export function Binder({ soundText, onSoundText }: { soundText: string; onSoundText: (t: string) => void }) {
  const { address, connected, ready } = useSigner();
  const [collection, setCollection] = useState<Address>(COLLECTIONS[0].address);
  const [planeText, setPlaneText] = useState('');
  const planeId = parseId(planeText);
  const soundId = parseId(soundText);
  const plane = usePlane(collection, planeId);
  const sound = useToken(soundId);
  const owned = useOwnedPlanes(collection, ready ? address : undefined);
  const mintTx = useTx();
  const bindTx = useTx();
  const current = COLLECTIONS.find((c) => c.address === collection)!;
  const mine = !!plane.data?.owner && plane.data.owner === address;
  const bound = plane.data?.sound ?? 0;

  const mintPlane = () =>
    void mintTx.run({
      simulate: () => simulateContract(config, { address: collection, abi: planeAbi, functionName: 'mint', chainId: chain.id, account: address }),
      done: (receipt) => {
        const [event] = parseEventLogs({ abi: planeAbi, eventName: 'Transfer', logs: receipt.logs });
        const id = event ? String(event.args.tokenId) : '';
        if (id) setPlaneText(id);
        return id ? `${current.name} #${id} is yours and selected below.` : 'Your test plane is minted.';
      },
    });
  const bind = () =>
    void bindTx.run({
      simulate: () => simulateContract(config, { address: BINDER, abi: binderAbi, functionName: 'bindSound', args: [collection, BigInt(planeId!), BigInt(soundId!)], value: BIND_FEE, chainId: chain.id, account: address }),
      done: () => `${current.name} #${planeId} now carries sound #${soundId}.`,
    });
  const clear = () =>
    void bindTx.run({
      simulate: () => simulateContract(config, { address: BINDER, abi: binderAbi, functionName: 'clearSound', args: [collection, BigInt(planeId!)], chainId: chain.id, account: address }),
      done: () => `${current.name} #${planeId} has no soundtrack now.`,
    });

  return (
    <section id="binder" aria-labelledby="binder-title">
      <div className="section-head">
        <h2 id="binder-title">Bind a soundtrack</h2>
        <p>A plane carries one Sound World, and keeps it when the plane is transferred. Only the plane's current owner can change it.</p>
      </div>
      <div className="binder">
        <div className="panel">
          <h3>Choose a plane</h3>
          <fieldset className="chips">
            <legend>Test collection</legend>
            {COLLECTIONS.map((c) => (
              <label className="chip" key={c.address}>
                <input
                  type="radio"
                  name="collection"
                  checked={collection === c.address}
                  onChange={() => {
                    setCollection(c.address);
                    setPlaneText('');
                    mintTx.reset();
                    bindTx.reset();
                  }}
                />
                <span>{c.name}</span>
              </label>
            ))}
          </fieldset>
          <div className="stack">
            <WalletAction className="btn" onClick={mintPlane} busy={mintTx.busy}>
              Mint a free {current.name} test plane
            </WalletAction>
            <TxStatus state={mintTx.state} />
          </div>
          {ready &&
            (owned.data ? (
              owned.data.ids.length > 0 ? (
                <fieldset className="chips">
                  <legend>Planes you own</legend>
                  {owned.data.ids.slice(0, 24).map((id) => (
                    <label className="chip" key={id}>
                      <input type="radio" name="owned-plane" checked={planeId === id} onChange={() => setPlaneText(String(id))} />
                      <span className="num">#{id}</span>
                    </label>
                  ))}
                </fieldset>
              ) : (
                <p className="note">
                  This wallet owns no {current.name} test plane
                  {owned.data.total > PLANE_SCAN ? ` among the newest ${PLANE_SCAN}. Enter an older number below.` : '. Mint one above.'}
                </p>
              )
            ) : (
              <p className="note">{owned.error ? explain(owned.error) : 'Looking for your planes'}</p>
            ))}
          <div className="field">
            <label htmlFor="plane-id">Plane number</label>
            <input id="plane-id" inputMode="numeric" autoComplete="off" value={planeText} aria-describedby="plane-state" aria-invalid={!!planeText && !planeId} onChange={(e) => { setPlaneText(e.target.value); bindTx.reset(); }} />
          </div>
          <div id="plane-state" className="stack-sm" role="status">
            {!planeText ? (
              <p className="note">Enter any plane number to hear its soundtrack. No wallet is needed for that.</p>
            ) : !planeId ? (
              <p className="error-text">Enter a whole plane number, such as 1.</p>
            ) : plane.error ? (
              <p className="error-text">{explain(plane.error)}</p>
            ) : !plane.data ? (
              <p className="note">Reading plane #{planeId}</p>
            ) : !plane.data.owner ? (
              <p className="error-text">
                {current.name} #{planeId} does not exist yet.
              </p>
            ) : (
              <>
                <p>
                  Owned by {mine ? 'you' : <AddressLink address={plane.data.owner}>{short(plane.data.owner)}</AddressLink>}. {bound ? 'Its soundtrack:' : 'It has no soundtrack.'}
                </p>
                {bound > 0 && <SoundLine id={bound} playKey={`bound:${collection}:${planeId}`} />}
              </>
            )}
          </div>
        </div>

        <div className="panel">
          <h3>Choose a sound</h3>
          <div className="field">
            <label htmlFor="sound-id">Sound number</label>
            <input id="sound-id" inputMode="numeric" autoComplete="off" value={soundText} aria-describedby="sound-state" aria-invalid={!!soundText && !soundId} onChange={(e) => { onSoundText(e.target.value); bindTx.reset(); }} />
          </div>
          <div id="sound-state" role="status">
            {!soundText ? (
              <p className="note">Any minted sound works. You do not have to own it.</p>
            ) : !soundId ? (
              <p className="error-text">Enter a whole sound number, such as 1.</p>
            ) : (
              <SoundLine id={soundId} playKey={`pick:${soundId}`} />
            )}
          </div>
          <table>
            <caption>Where the 0.001 ETH goes</caption>
            <tbody>
              <tr>
                <th scope="row">Sound holder</th>
                <td className="num">80%</td>
                <td className="num">0.0008 ETH</td>
              </tr>
              <tr>
                <th scope="row">Original composer</th>
                <td className="num">10%</td>
                <td className="num">0.0001 ETH</td>
              </tr>
              <tr>
                <th scope="row">Treasury</th>
                <td className="num">10%</td>
                <td className="num">0.0001 ETH</td>
              </tr>
            </tbody>
          </table>
          <div className="row">
            <WalletAction className="btn btn-emerald btn-lg" onClick={bind} busy={bindTx.busy} disabled={!mine || !sound.data}>
              {bound ? 'Replace for 0.001 ETH' : 'Bind for 0.001 ETH'}
            </WalletAction>
            {ready && mine && bound > 0 && (
              <button type="button" className="btn" disabled={bindTx.busy} onClick={clear}>
                Clear soundtrack
              </button>
            )}
          </div>
          {connected && ready && planeId && plane.data?.owner && !mine && <p className="note">Connect the wallet that owns this plane to bind or clear it.</p>}
          {bound > 0 && mine && <p className="note">Clearing costs only gas. It does not refund earlier binds.</p>}
          <TxStatus state={bindTx.state} />
        </div>
      </div>
    </section>
  );
}

export function Earnings() {
  const { address } = useSigner();
  const [text, setText] = useState<string | null>(null);
  const value = (text ?? address ?? '').trim();
  const account = isAddress(value, { strict: false }) ? getAddress(value) : undefined;
  const pending = usePending(account);
  const own = !!account && account === address;
  return (
    <section id="earnings" aria-labelledby="earnings-title">
      <div className="section-head">
        <h2 id="earnings-title">Claim earnings</h2>
        <p>Binding fees wait on the contract until the account they belong to claims them. Each contract keeps its own balance.</p>
      </div>
      <div className="panel">
        <div className="field">
          <label htmlFor="account">Account</label>
          <input id="account" className="mono" autoComplete="off" spellCheck={false} value={text ?? address ?? ''} aria-invalid={!!value && !account} aria-describedby="account-h" onChange={(e) => setText(e.target.value)} />
          <p id="account-h" className={value && !account ? 'error-text' : 'note'}>
            {value && !account ? 'Enter a full address: 0x and 40 hex digits.' : own ? 'This is your connected wallet.' : 'Paste any address to see its balances. Claiming needs that wallet.'}
          </p>
        </div>
        {pending.error && (
          <div className="callout bad">
            <p>{explain(pending.error)}</p>
            <button type="button" className="btn btn-sm" onClick={() => void pending.refetch()}>
              Try again
            </button>
          </div>
        )}
        <ul className="ledgers">
          <Ledger name="PlaneSoundBinder" about="Shares from every soundtrack bound to your sounds." address={BINDER} amount={pending.data?.bind} own={own} loading={!!account && pending.isPending} />
          <Ledger name="PlaneSoundNFT" about="Mint fees. The contract credits these to the treasury only." address={SOUND_NFT} amount={pending.data?.mint} own={own} loading={!!account && pending.isPending} />
        </ul>
      </div>
    </section>
  );
}

function Ledger({ name, about, address, amount, own, loading }: { name: string; about: string; address: Address; amount: bigint | undefined; own: boolean; loading: boolean }) {
  const signer = useSigner();
  const { state, run, busy } = useTx();
  const claim = () =>
    void run({
      simulate: () =>
        address === BINDER
          ? simulateContract(config, { address, abi: binderAbi, functionName: 'claimEarnings', chainId: chain.id, account: signer.address })
          : simulateContract(config, { address, abi: soundNftAbi, functionName: 'claimEarnings', chainId: chain.id, account: signer.address }),
      done: (receipt) => {
        const [event] = parseEventLogs({ abi: soundNftAbi, eventName: 'EarningsClaimed', logs: receipt.logs });
        return event ? `${formatEther(event.args.amount)} ETH is in your wallet.` : 'Your earnings are in your wallet.';
      },
    });
  return (
    <li>
      <div>
        <h3>
          <AddressLink address={address}>{name}</AddressLink>
        </h3>
        <p className="note">{about}</p>
      </div>
      <p className="amount num" data-testid={`pending-${name}`}>
        {amount === undefined ? (loading ? 'Reading' : 'No account yet') : `${formatEther(amount)} ETH`}
      </p>
      <WalletAction className="btn btn-emerald" onClick={claim} busy={busy} disabled={!own || !amount}>
        Claim earnings
      </WalletAction>
      <TxStatus state={state} />
    </li>
  );
}
