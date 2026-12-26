import { useCallback, useEffect, useMemo, useState } from 'react';
import { BINDER, COLLECTIONS, links, PUBLIC_RPC, readCustomRpc, saveCustomRpc, SOUND_NFT } from './config';
import { Binder, Earnings } from './components/Binder';
import { Composer, type Draft } from './components/Composer';
import { Gallery, Hero, Inspector } from './components/Gallery';
import { AddressLink, AppContext, type AppActions } from './components/shared';
import { ConnectSheet, WalletControl } from './components/Wallet';
import { player, usePlayer } from './sound/player';
import { exportTheme, importTheme, validateWorld, type SoundWorld } from './sound/recipe';
import { STARTERS } from './sound/starters';

const DRAFT_KEY = 'plane-sound-draft';

function restoreDraft(): Draft {
  try {
    const saved = localStorage.getItem(DRAFT_KEY);
    if (saved) return { world: importTheme(saved).world, notes: [], from: '' };
  } catch {
    // An unreadable draft is replaced by the starter below.
  }
  return { world: STARTERS[0]!, notes: [], from: '' };
}

const soundFromHash = () => {
  const match = /^#sound-([1-9]\d{0,4})$/.exec(location.hash);
  return match ? Number(match[1]) : null;
};
/** Moves sight and keyboard focus to a section together. */
const goTo = (id: string) =>
  requestAnimationFrame(() => {
    const section = document.getElementById(id);
    if (!section) return;
    section.tabIndex = -1;
    section.focus({ preventScroll: true });
    section.scrollIntoView();
  });

export function App() {
  const [connecting, setConnecting] = useState(false);
  const [inspecting, setInspecting] = useState<number | null>(soundFromHash);
  const [draft, setDraft] = useState<Draft>(restoreDraft);
  const [soundText, setSoundText] = useState('');

  useEffect(() => {
    const onHash = () => setInspecting(soundFromHash());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (validateWorld(draft.world).length) return; // keep the last playable draft
    try {
      localStorage.setItem(DRAFT_KEY, exportTheme(draft.world));
    } catch {
      // Storage can be off. The draft still works for this visit.
    }
  }, [draft.world]);

  const closeInspector = useCallback(() => {
    setInspecting(null);
    if (soundFromHash()) history.replaceState(null, '', location.pathname + location.search);
  }, []);
  const closeConnect = useCallback(() => setConnecting(false), []);
  const actions = useMemo<AppActions>(
    () => ({
      openConnect: () => setConnecting(true),
      inspect: (id) => {
        history.replaceState(null, '', `#sound-${id}`); // shareable, without a jump in the page
        setInspecting(id);
      },
      remix: (world: SoundWorld, from: string) => {
        closeInspector();
        setDraft({ world, notes: from.startsWith('Sound #') ? ['Change any setting before you mint. This exact recipe is taken.'] : [], from });
        goTo('compose');
      },
      bindSound: (id) => {
        closeInspector();
        setSoundText(String(id));
        goTo('binder');
      },
    }),
    [closeInspector],
  );

  return (
    <AppContext.Provider value={actions}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main">
        <Hero />
        <Gallery />
        <Composer draft={draft} onDraft={setDraft} />
        <Binder soundText={soundText} onSoundText={setSoundText} />
        <Earnings />
      </main>
      <Footer />
      {inspecting !== null && <Inspector key={inspecting} id={inspecting} onClose={closeInspector} />}
      {connecting && <ConnectSheet onClose={closeConnect} />}
    </AppContext.Provider>
  );
}

function Header() {
  const { key, name } = usePlayer();
  return (
    <header className="bar">
      <div className="bar-in">
        <a className="brand" href="#main">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path className="ring-plane" d="M4 11L16 5l12 6-12 6z" />
            <path className="ring-planes" d="M4 16l12 6 12-6M4 21l12 6 12-6" />
          </svg>
          <span className="brand-name">Plane Sound</span>
        </a>
        <nav aria-label="Sections">
          <a href="#gallery">Gallery</a>
          <a href="#compose">Compose</a>
          <a href="#binder">Bind</a>
          <a href="#earnings">Earnings</a>
        </nav>
        <div className="bar-end">
          {key && (
            <button type="button" className="btn stop" aria-label={`Stop ${name}`} onClick={player.stop}>
              <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M1 1h10v10H1z" />
              </svg>
              <span>Stop</span>
            </button>
          )}
          <WalletControl />
        </div>
      </div>
    </header>
  );
}

function Footer() {
  const [rpc, setRpc] = useState(readCustomRpc);
  const [error, setError] = useState('');
  return (
    <footer>
      <div className="footer-in">
        <div>
          <h2>Contracts on Sepolia</h2>
          <dl className="provenance">
            <dt>PlaneSoundNFT</dt>
            <dd>
              <AddressLink address={SOUND_NFT} />
            </dd>
            <dt>PlaneSoundBinder</dt>
            <dd>
              <AddressLink address={BINDER} />
            </dd>
            {COLLECTIONS.map((c) => (
              <div key={c.address}>
                <dt>{c.contract}, for testing</dt>
                <dd>
                  <AddressLink address={c.address} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h2>Read more</h2>
          <ul className="links">
            <li>
              <a href={links.source}>Contract source and ABI</a>
            </li>
            <li>
              <a href={links.spec}>Sound World specification</a>
            </li>
            <li>
              <a href={links.studio}>Tiled Planes studio</a>
            </li>
            <li>
              <a href={links.mathematics}>Mathematics shelf</a>
            </li>
            <li>
              <a href={links.shelf}>EIN public shelf</a>
            </li>
            <li>
              <a href="./licenses/Apache-2.0.txt">Voices adapted from Melos, Apache-2.0</a>
            </li>
          </ul>
        </div>
        <div>
          <h2>Sepolia endpoint</h2>
          <form
            noValidate
            className="field"
            onSubmit={(e) => {
              e.preventDefault();
              const url = rpc.trim();
              if (url && !/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:|\/|$))/.test(url)) return setError('Enter an https:// address.');
              try {
                saveCustomRpc(url);
                location.reload();
              } catch {
                setError('This browser does not allow the site to save settings.');
              }
            }}
          >
            <label htmlFor="rpc">Your RPC URL, optional</label>
            <input id="rpc" className="mono" type="url" autoComplete="off" spellCheck={false} value={rpc} aria-invalid={!!error} aria-describedby="rpc-h" onChange={(e) => setRpc(e.target.value)} />
            <p id="rpc-h" className={error ? 'error-text' : 'note wrap'}>
              {error || `Falls back to ${new URL(PUBLIC_RPC).host}. Saved in this browser only.`}
            </p>
            <button type="submit" className="btn">
              Save and reload
            </button>
          </form>
        </div>
      </div>
    </footer>
  );
}
