/**
 * Drives the production export in Chromium against a local anvil fork of Sepolia.
 * The fork runs the deployed contracts, so mint, bind, clear and claim are real calls that spend nothing.
 *
 *   npm run build && npm run test:e2e
 *
 * Needs `anvil` (Foundry) on PATH and a Chromium for playwright-core, or CHROMIUM=/path/to/chrome.
 * SHOTS=dir writes screenshots.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const { chromium } = await import(process.env.IMD_PLAYWRIGHT ?? 'playwright-core');
const FORK_URL = process.env.FORK_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com';
const PUBLIC_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
const SHOTS = process.env.SHOTS;
const ANVIL = 'http://127.0.0.1:8599';
const COMPOSER = '0x1111aaaabbbbccccddddeeeeffff000011112222';
const PLANE_OWNER = '0x2222aaaabbbbccccddddeeeeffff000011112222';
const NFT = '0xe059a4e65541df3020d3d9b127bcf96e6ca6c839';
const TREASURY = '0x293a101C65A367263141E0F354f1c6fCD190CEf3';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
const check = (ok, name) => {
  if (!ok) throw new Error(`FAILED: ${name}`);
  passed++;
  console.log(`ok ${passed} ${name}`);
};
const rpc = async (method, params = []) => {
  const res = await fetch(ANVIL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const json = await res.json();
  if (json.error) throw Object.assign(new Error(json.error.message), json.error);
  return json.result;
};

/* ---------- local fork and static server ---------- */
const anvil = spawn('anvil', ['--fork-url', FORK_URL, '--port', '8599', '--chain-id', '11155111', '--silent'], { stdio: 'inherit' });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  // Served under a subpath, the way an IPFS gateway does.
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/ipfs\/cid\//, '');
  try {
    const file = path === '' || path === '/' ? 'index.html' : path;
    const body = readFileSync(join('dist', file));
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(8598, '127.0.0.1');
const SITE = 'http://127.0.0.1:8598/ipfs/cid/';

let browser;
try {
  for (let i = 0; ; i++) {
    try {
      await rpc('eth_blockNumber');
      break;
    } catch (e) {
      if (i > 60) throw e;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  for (const a of [COMPOSER, PLANE_OWNER]) {
    await rpc('anvil_impersonateAccount', [a]);
    await rpc('anvil_setBalance', [a, '0xde0b6b3a7640000']);
  }
  const already = Number(await rpc('eth_call', [{ to: NFT, data: '0x18160ddd' }, 'latest']));

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const problems = [];
  const outside = new Set();
  page.on('pageerror', (e) => problems.push(`pageerror ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console ${m.text()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));

  let offline = false;
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(SITE) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    outside.add(new URL(url).host);
    if (url.startsWith(PUBLIC_RPC) && !offline) {
      const res = await fetch(ANVIL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: route.request().postData() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: await res.text() });
    }
    return route.abort();
  });

  /* An EIP-6963 wallet: starts on mainnet, switches on request, signs through the fork. */
  const wallet = { account: COMPOSER, chainId: '0x1', reject: false, authorised: false, sent: [] };
  await page.exposeBinding('__wallet', async (_, { method, params }) => {
    if (method === 'eth_requestAccounts') wallet.authorised = true;
    if (method === 'eth_requestAccounts' || method === 'eth_accounts') return { result: wallet.authorised ? [wallet.account] : [] };
    if (method === 'wallet_revokePermissions') return { result: null, _: (wallet.authorised = false) };
    if (method === 'eth_chainId') return { result: wallet.chainId };
    if (method === 'wallet_switchEthereumChain' && wallet.unknownChain) return { error: { code: 4902, message: 'Unrecognized chain ID' } };
    if (method === 'wallet_addEthereumChain') {
      wallet.added = params[0];
      return { result: null, chain: (wallet.chainId = params[0].chainId) };
    }
    if (method === 'wallet_switchEthereumChain') return { result: null, chain: (wallet.chainId = params[0].chainId) };
    if (method === 'eth_sendTransaction') {
      if (wallet.reject) return { error: { code: 4001, message: 'User rejected the request.' } };
      wallet.sent.push(params[0]);
    }
    if (method.startsWith('wallet_')) return { error: { code: 4200, message: 'Unsupported method' } };
    try {
      return { result: await rpc(method, params) };
    } catch (e) {
      return { error: { code: e.code ?? -32603, message: e.message } };
    }
  });
  await page.addInitScript(() => {
    const listeners = {};
    const provider = {
      on: (e, f) => (listeners[e] ??= new Set()).add(f),
      removeListener: (e, f) => listeners[e]?.delete(f),
      request: async (args) => {
        const { result, error, chain } = await window.__wallet({ method: args.method, params: args.params ?? [] });
        if (error) throw Object.assign(new Error(error.message), error);
        if (chain) listeners.chainChanged?.forEach((f) => f(chain));
        return result;
      },
    };
    const detail = Object.freeze({ provider, info: { uuid: 'e2e00000-0000-4000-8000-000000000001', name: 'Fork Wallet', rdns: 'test.fork.wallet', icon: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E' } });
    const announce = () => dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
    addEventListener('eip6963:requestProvider', announce);
    announce();
    // Listen in on whatever reaches the speakers.
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode) {
        const meter = to.context.createAnalyser();
        connect.call(this, meter);
        window.__level = () => {
          const d = new Float32Array(meter.fftSize);
          meter.getFloatTimeDomainData(d);
          return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
        };
      }
      return connect.call(this, to, ...rest);
    };
  });
  const loudest = (ms = 1200) =>
    page.evaluate(async (t) => {
      let max = 0;
      for (const end = performance.now() + t; performance.now() < end; await new Promise(requestAnimationFrame)) max = Math.max(max, window.__level?.() ?? 0);
      return max;
    }, ms);
  const shot = (name, options = {}) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`), ...options });
  const visible = (text, scope = page) => scope.getByText(text).first().waitFor({ timeout: 12_000 });

  /* ---------- gallery and sound ---------- */
  await page.goto(SITE);
  await page.getByTestId('supply').waitFor();
  check((await page.getByTestId('supply').innerText()) === `${already.toLocaleString('en-GB')} / 10,000`, 'supply is read from totalSupply()');
  if (already === 0) await visible('No Sound World is minted yet');
  await shot('home-1440', { fullPage: true });

  for (const name of ['Soil and Rain', 'Seven Voices', 'Slow Orbit']) {
    await page.getByRole('radio', { name }).check({ force: true });
    await page.getByRole('button', { name: `Play ${name}` }).first().click();
    check((await loudest()) > 0.003, `${name} is audible`);
    if (name === 'Seven Voices') await shot('playing-1440');
    await page.locator('.hero').getByRole('button', { name: `Stop ${name}` }).click();
  }
  await page.waitForTimeout(300);
  check((await loudest(200)) < 0.001, 'Stop silences the loop');

  /* ---------- import and preflight ---------- */
  const compose = page.locator('#compose');
  await compose.locator('input[type=file]').first().setInputFiles('tests/fixtures/sound-theme.json');
  await visible('Loaded sound-theme.json', compose);
  await visible('rounded from 0.123456 to 0.1235', compose);
  await visible('Sepolia returns the same recipe hash', compose);
  await visible('Nobody has minted this recipe', compose);
  const hash = await page.getByTestId('recipe-hash').innerText();
  check(/^0x[0-9a-f]{64}$/.test(hash), 'imported recipe passes recipeHash() on Sepolia');

  await compose.locator('#world-name').fill('it\'s <bad>');
  check(await compose.locator('.preview .btn-orange').isDisabled(), 'an invalid name blocks the draft');
  await visible('The contract rejects them', compose);
  await compose.locator('#world-name').fill('Tide & Lantern');
  await compose.locator('.preview .btn-orange').click();
  check((await loudest()) > 0.003, 'the imported draft is audible');
  await compose.locator('.preview .btn-orange').click();

  await compose.locator('input[type=file]').first().setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"schema":"nope"}') });
  await visible('not an ein-sound-theme/1 recipe', compose);

  await compose.getByRole('button', { name: 'Add a layer' }).click();
  check((await compose.locator('.layer').count()) === 4, 'a layer can be added');
  await compose.getByRole('button', { name: 'Remove layer 4' }).click();
  check((await compose.locator('.layer').count()) === 3 && (await page.getByTestId('recipe-hash').innerText()) === hash, 'removing it restores the same recipe hash');

  /* ---------- connect, switch, mint ---------- */
  await compose.getByRole('button', { name: 'Connect a wallet' }).click();
  await shot('connect-1440');
  check(await page.getByRole('button', { name: 'Coinbase Wallet' }).isVisible(), 'Coinbase Wallet is listed after the EIP-6963 wallet');
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  check((await page.evaluate(() => document.activeElement?.textContent)) === 'Connect a wallet', 'Escape closes the sheet and returns focus');
  await compose.getByRole('button', { name: 'Connect a wallet' }).click();
  await page.getByRole('button', { name: 'Fork Wallet' }).click();
  await page.locator('.account').waitFor();
  check(wallet.chainId === '0xaa36a7', 'connecting asks the wallet for Sepolia');

  const mint = compose.getByRole('button', { name: 'Mint for 0.005 ETH' });
  await mint.waitFor();
  wallet.reject = true;
  await mint.click();
  await visible('You declined the request in your wallet', compose);
  check(wallet.sent.length === 0, 'declining a mint sends nothing');
  wallet.reject = false;
  const preview = await compose.locator('.card-preview').getAttribute('src');
  await mint.click();
  await visible('is minted as sound #', compose);
  check(BigInt(wallet.sent[0].value) === 5_000_000_000_000_000n && wallet.sent[0].to.toLowerCase() === NFT, 'mint sends 0.005 ETH to PlaneSoundNFT');
  const id = already + 1;
  await visible(`You minted this recipe as sound #${id}`, compose);
  check(await mint.isDisabled(), 'the same recipe cannot be minted twice');
  check((await page.getByTestId('supply').innerText()).startsWith(`${id} /`), 'supply updates after the mint');
  await shot('minted-1440');

  /* ---------- token and inspector ---------- */
  const card = page.locator('#gallery .token').first();
  await card.locator('img').waitFor();
  const image = await card.locator('img').getAttribute('src');
  check(await card.locator('img').evaluate((i) => i.decode().then(() => i.naturalWidth === 600)), 'the tokenURI SVG renders in the gallery');
  const svg = Buffer.from(image.split(',')[1], 'base64').toString();
  check(decodeURIComponent(preview.slice(preview.indexOf(',') + 1)) === svg, 'the card preview equals the on-chain SVG byte for byte');
  await card.getByRole('button', { name: /^Inspect/ }).click();
  const dialog = page.locator('dialog');
  await visible(hash, dialog);
  check((await dialog.locator('.layers > li').count()) === 3 && new URL(page.url()).hash === `#sound-${id}`, 'the inspector lists each layer and has a link');
  await dialog.getByRole('button', { name: /^Play/ }).click();
  check((await loudest()) > 0.003, 'the minted token is audible from its tokenURI');
  await dialog.getByRole('button', { name: /^Silence layer 1/ }).click();
  await dialog.locator('details summary').first().click();
  await shot('inspector-1440');
  await dialog.getByRole('button', { name: /^Stop/ }).click();
  const [saved] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download sound-theme.json' }).click()]);
  check(JSON.parse(readFileSync(await saved.path(), 'utf8')).name === 'Tide & Lantern', 'the recipe downloads as sound-theme.json');

  /* ---------- bind ---------- */
  await dialog.getByRole('button', { name: 'Bind to a plane' }).click();
  const binder = page.locator('#binder');
  check((await binder.locator('#sound-id').inputValue()) === String(id), 'the inspector hands the sound to the binder');
  // A different wallet owns the plane, so the three-way split is visible.
  await page.locator('.account .btn').last().click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  wallet.account = PLANE_OWNER;
  await page.getByRole('banner').getByRole('button', { name: 'Connect' }).click();
  await page.getByRole('button', { name: 'Fork Wallet' }).click();
  await binder.getByRole('button', { name: 'Mint a free Plane Art test plane' }).click();
  await visible('is yours and selected below', binder);
  await binder.getByRole('button', { name: 'Bind for 0.001 ETH' }).click();
  await visible('now carries sound #', binder);
  check(BigInt(wallet.sent.at(-1).value) === 1_000_000_000_000_000n, 'bindSound sends 0.001 ETH');
  await visible('Its soundtrack:', binder);
  await binder.getByRole('button', { name: 'Replace for 0.001 ETH' }).waitFor();
  await shot('bound-1440', { fullPage: true });
  await binder.getByRole('button', { name: 'Clear soundtrack' }).click();
  await visible('has no soundtrack now', binder);
  await visible('It has no soundtrack', binder);
  check(true, 'clearSound removes the binding');

  /* ---------- earnings ---------- */
  const account = page.locator('#account');
  await account.fill(COMPOSER);
  const share = page.getByTestId('pending-PlaneSoundBinder');
  await page.waitForFunction(() => document.querySelector('[data-testid="pending-PlaneSoundBinder"]').textContent === '0.0009 ETH');
  check((await share.innerText()) === '0.0009 ETH', 'holder and composer shares are credited');
  check(await page.locator('.ledgers button').first().isDisabled(), 'another account cannot be claimed for');
  await account.fill(TREASURY);
  await page.waitForFunction(() => /^0\.0\d+ ETH$/.test(document.querySelector('[data-testid="pending-PlaneSoundNFT"]').textContent));
  check(true, 'pendingWithdrawals is read on both contracts');
  await page.locator('.account .btn').last().click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  wallet.account = COMPOSER;
  await page.getByRole('banner').getByRole('button', { name: 'Connect' }).click();
  await page.getByRole('button', { name: 'Fork Wallet' }).click();
  await account.fill(COMPOSER);
  await page.locator('.ledgers li').first().getByRole('button', { name: 'Claim earnings' }).click();
  await visible('0.0009 ETH is in your wallet', page.locator('#earnings'));
  await page.waitForFunction(() => document.querySelector('[data-testid="pending-PlaneSoundBinder"]').textContent === '0 ETH');
  check(true, 'claimEarnings pays out and empties the ledger');
  await page.locator('#earnings').scrollIntoViewIfNeeded();
  await shot('claimed-1440');

  /* ---------- wrong network, reload, phone, failure ---------- */
  await page.reload();
  await page.locator('.account').waitFor();
  check(true, 'the connection survives a reload');
  wallet.chainId = '0x1';
  wallet.unknownChain = true;
  await page.reload();
  await page.getByRole('banner').getByRole('button', { name: 'Switch to Sepolia' }).click();
  await page.getByRole('banner').getByRole('button', { name: 'Switch to Sepolia' }).waitFor({ state: 'detached' });
  check(wallet.chainId === '0xaa36a7', 'the wrong network offers a switch to Sepolia');
  check(wallet.added.rpcUrls.join() === PUBLIC_RPC, 'a wallet without Sepolia is offered the public RPC');
  wallet.unknownChain = false;

  await page.goto(`${SITE}#sound-${id}`);
  await page.reload();
  await page.locator('dialog img').waitFor();
  check(true, 'a sound link opens the inspector');
  await page.keyboard.press('Escape');

  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => scrollTo(0, 0));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over === 0, `no horizontal scroll at ${width}`);
    if (width < 1440) await shot(`home-${width}`);
    if (width === 390 || width === 768) await shot(`home-${width}-full`, { fullPage: true });
  }
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const height = () => page.locator('.bar').evaluate((e) => e.offsetHeight);
    const before = await height();
    await page.locator('.hero .btn-orange').click();
    await page.locator('.stop').waitFor();
    check((await height()) === before && before < 110, `the header keeps two rows while playing at ${width}`);
    await shot(`header-${width}`, { clip: { x: 0, y: 0, width, height: 420 } });
    await page.locator('.stop').click();
  }
  await page.locator('#gallery').getByRole('button', { name: /^Inspect/ }).first().click();
  await page.locator('dialog img').waitFor();
  await shot('inspector-390');
  await page.keyboard.press('Escape');

  check(problems.length === 0, `no console errors or failed requests ${problems.slice(0, 3).join(' | ')}`);
  check([...outside].every((h) => h === new URL(PUBLIC_RPC).host), `the only outside host is the Sepolia RPC (${[...outside].join(', ')})`);

  offline = true;
  await page.reload();
  await visible('Sepolia did not answer');
  check(await page.locator('.hero').getByRole('button', { name: /^Play/ }).isEnabled(), 'sound still plays when Sepolia is unreachable');
  await shot('offline-390', { fullPage: true });
  console.log(`\n${passed} checks passed`);
} finally {
  await browser?.close();
  server.close();
  anvil.kill();
}
