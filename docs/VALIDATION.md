# Validation

Worker's own report, 26 December 2026. It is not an independent certification.

## Scope and assumptions

One page with five parts: first screen, gallery with inspector, composer, binder and earnings. All were reviewed in the production export, served under a subpath the way an IPFS gateway serves it.

- The live gallery is empty: `totalSupply()` returned 0. Minted states were reviewed on a local fork of Sepolia that runs the deployed contracts.
- The first screen therefore plays a starter recipe labelled "not minted". It switches to the newest token once one exists.
- "RPC fallback" was read as: the visitor's own RPC if they set one, then publicnode.
- Voices and playback rules follow the Tiled Planes studio's own engine.

## Checks that ran

| Check | Result |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm test` | 36 of 36. Includes the ABI hash vector published in the contract README |
| `npm run build` | exit 0 |
| `npm run test:e2e` | 43 of 43, Chromium with a mock EIP-6963 wallet on an anvil fork |
| Live Sepolia in Chromium, read only | Supply `0 / 10,000` and a matching `recipeHash()` were read from publicnode |
| Playback against the studio engine | 38,454 notes from 2,335 random recipes were identical. 1,665 recipes with an orbit layer rotated below -1 were left out, because the studio engine can produce no pitch for them |
| ABI against compiled source | All 16 PlaneSoundNFT and PlaneSoundBinder function selectors match a build of commit c33ac76 |
| taste@1 probe | 15 of 16 at 320, 390 and 1440 wide |

The end-to-end run covers: all three starters and a minted token producing sound at the output, Stop, file import with reported rounding, a refused file, an invalid name, preflight, connect, network switch, adding Sepolia to a wallet that lacks it, a declined mint, a mint, duplicate refusal, preview equal to the on-chain SVG byte for byte, inspector and its link, download, a steady phone header, test plane, bind, clear, pending balances on both contracts, claim, reload, an unreachable RPC, no horizontal scroll at 320, 390, 768, 1024 and 1440, no console errors, and no outside host except the RPC.

One end-to-end run failed on the check for focus after closing the connect sheet. The test had looked before the dialog finished closing. It now waits, and later runs passed.

The probe's failed check is `chrome`, for border and shadow on one surface. The brief asks for "2px #141414 ink borders, hard offset shadows", so it stays.

## Interface review

Better Interface guide, all six domains.

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Tab order over the first 16 stops, each with a 3px focus outline. Play and Stop by keyboard. Escape and focus return on the dialog. Reduced motion. Labels and errors read from source |
| Layout | Checked | Screenshots at 320, 390, 768, 1024 and 1440. Text doubled to 200% by root font size at 640 and 1280 with no horizontal scroll |
| Writing | Checked | Source and rendered states |
| Typography | Checked | Five sizes, two weights, three families by the probe |
| Colors | Checked | Solid pairs computed, listed in DESIGN.md. The probe passed all text it could measure |
| UI | Checked | Rest, disabled, busy, success, failure, empty and offline states on screenshots |

### Findings, all fixed

| Severity | Where | Problem | Fix |
| --- | --- | --- | --- |
| High | `src/config.ts:21` | A wallet without Sepolia would have been given a third-party RPC from viem's defaults | The chain now carries only the RPC named in the brief. Covered by a test |
| Medium | `src/components/Composer.tsx:446` | After a successful mint, the checks showed a red "already minted" failure beside the success message | The check now says you minted this recipe and gives its number |
| Medium | `src/components/Gallery.tsx:284` | The on-chain card and the sound turn rotated layers in opposite directions, with no explanation | The inspector explains it when a sound is affected |
| Medium | `src/styles.css:44` | The headline broke as "Mint / it." at 390 and 1440 | Each phrase stays on one line |
| Medium | `src/App.tsx:34` | Remix and Bind scrolled the page but left keyboard focus behind | Focus moves to the section with the view |
| Medium | `src/styles.css:277` | On phones, a connected account and the Stop button pushed the header onto an extra row | Stop shrinks to its icon and the header keeps two rows. Covered by a test |
| Low | `src/styles.css:39` | The tile background showed seams on wide screens | One fixed image covers the window |
| Low | `src/styles.css:305` | A gap opened between the preview and mint panels | The preview row now fits its content |
| Low | `src/styles.css:71` | Section sentences floated to the right of their headings | They sit under the heading |

## Not checked

- No transaction was sent to live Sepolia, and no real wallet extension, wallet app or Coinbase sign-in was used. The Coinbase row was confirmed to open `keys.coinbase.com`, nothing further.
- Safari, iOS and Firefox were not run. Only Chromium was available.
- No physical phone, screen reader or browser zoom was used. Phone results are emulated, and enlarged text was set through the root font size.
- Nobody listened to the sound. Output level was measured, and notes were compared with the studio engine.
- Screenshots used Liberation and DejaVu in place of Georgia and system fonts, so line breaks can differ slightly on real devices.
- The on-chain SVG draws 13px labels inside the artwork. They are small on cards and come from the contract.

Complete for the stated scope, with the limits above.
