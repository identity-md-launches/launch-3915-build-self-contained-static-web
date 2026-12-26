# Plane Sound portal

A static site for PlaneSoundNFT (PLNSND) and PlaneSoundBinder on Sepolia. Visitors can listen to minted Sound Worlds, compose or import a recipe and mint it, bind a sound to a plane, and claim binding fees.

`dist/` is the finished export. It has no backend, account key, tracker or third-party script. Every asset URL is relative, so the folder works at a domain root, under an IPFS gateway path or at an ENS name.

## Install, preview, rebuild

Needs Node 22 or newer.

```sh
npm ci
npm run dev        # development server
npm run build      # typecheck, then write dist/
npm run preview    # serve dist/ locally
```

To look at the committed export without installing anything, serve the folder: `npx serve dist` or `python3 -m http.server -d dist`. Opening `index.html` from the file system does not work, because browsers block module scripts there.

## Contracts

Chain ID 11155111. Addresses, fees and the RPC live in `src/config.ts`. The ABI is in `src/abi.ts`, taken from [commit c33ac76](https://github.com/identity-md-launches/launch-3912-build-test-independently-review/tree/c33ac7687c106d25d9ea1c5a3e48b477142b6cf4).

| Contract | Address |
| --- | --- |
| PlaneSoundNFT | `0xe059a4e65541df3020d3d9b127bcf96e6ca6c839` |
| PlaneSoundBinder | `0x812d4e8e239ae4648821101a7ed1b899f1be8ea7` |
| MockPlaneArtNFT | `0x95824a17108570cb59184c64e74382f8fa97a7a4` |
| MockPlaneLevelCascade | `0x24838cc97d21184c8afa6a4f893e9f64f29f7810` |

Reads go to `https://ethereum-sepolia-rpc.publicnode.com`. A visitor can save their own RPC URL in the footer. It is tried first, and the public node stays as the fallback.

## How it works

- **Sound.** `src/sound/timing.ts` decides which notes fall on each of the twelve beats and `src/sound/tones.ts` synthesises the seven voices with WebAudio. There are no audio files.
- **Recipes.** `src/sound/recipe.ts` converts between `ein-sound-theme/1` JSON and the integer tuple the contract stores. It reads the studio's `sound-theme.json`, the on-chain `sound_theme`, and NFT metadata that wraps either. It lists every value it had to round.
- **Mint.** The recipe hash is computed locally, then compared with `recipeHash()` on Sepolia, and `recipeClaimed()` is checked. Every transaction is simulated before the wallet opens.
- **Wallets.** Browser wallets are found by EIP-6963. Phones get links that open the page in MetaMask, Coinbase Wallet or Phantom. Coinbase Smart Wallet is also offered. No relay and no project ID.

## Things to know

- **Rotation differs between card and sound.** The contract's SVG turns a positively rotated layer clockwise. The studio engine turns it the other way. This site plays recipes as the studio does, and shows the on-chain card unchanged. The rings and beat rows show what you hear, and the inspector says so when a sound is affected.
- **Orbit with negative rotation.** The studio engine looks up a melody note at a negative index for these layers and gets no pitch. This site wraps the index instead, so the layer sounds.
- **Finding planes.** The test collections cannot list tokens by owner, so the site checks the owner of the newest 500 planes. Older ones can be entered by number.
- **Rabby on phones is not listed.** No vendor-documented link was found for it. Its desktop extension is found by EIP-6963.
- **Share image.** `og:image` is a relative path because the final address is not known. Some services need an absolute URL. Set it in `index.html` once the site has a permanent address.

## Checks

```sh
npm run typecheck
npm test           # recipe hash, import, validation and playback rules
npm run test:e2e   # the export in Chromium, against an anvil fork of Sepolia
```

The end-to-end run needs [Foundry](https://getfoundry.sh) and a Chromium: run `npx playwright-core install chromium`, or set `CHROMIUM=/path/to/chrome`. It mints, binds, clears and claims on a local fork, so it spends nothing.

Last run on 26 December 2026, on the committed source:

| Command | Result |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm test` | 36 of 36 passed |
| `npm run build` | exit 0, 0.8 MB in `dist/` |
| `npm run test:e2e` | 43 of 43 checks passed |

No transaction was sent to the live Sepolia contracts. [docs/VALIDATION.md](docs/VALIDATION.md) has the interface review, findings and limits. [DESIGN.md](DESIGN.md) describes the design system.

## Other scripts

`node scripts/make-background.mjs` redraws the Penrose tile background. `node scripts/make-share.mjs` renders the share image and touch icon from the built page. Build again after either.

## Credits

The voices are adapted from Melos's tones, Apache-2.0. Wallet marks come from RainbowKit, MIT. Both license texts ship in `public/licenses/`.
