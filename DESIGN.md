# Design system

What the site implements today. Tokens and styles are in `src/styles.css`. Components are in `src/components/`.

## Overview

The portal is for people who make, collect and attach Sound Worlds. It borrows the look of the [EIN public shelf](https://pds.ein.place/): cream paper, 2px ink borders, hard offset shadows, serif headings and one burnt orange. The one idea that carries it is the rhythm ring, twelve beats around a circle with one ring per layer. The ring appears on the first screen, in the composer, in the share image and in the on-chain cards.

Every section follows the same shape: a serif heading on the tiled background, one plain sentence, then one or two panels. A working control comes before any explanation.

## Colors

Hex, defined once in `:root`.

| Token | Value | Job |
| --- | --- | --- |
| `--cream` | `#eceadf` | Page, hover fill, neutral callout, disabled fill |
| `--paper` | `#f7f5ee` | Panels, header, footer, dialogs |
| `--card` | `#fffdf7` | Buttons, inputs, token cards, ring plate |
| `--ink` | `#141414` | Text, borders, shadows, focus ring, selected chips |
| `--ink-2` | `#3a3935` | Lead and section sentences |
| `--muted` | `#5b584f` | Notes, disabled text and border |
| `--orange` | `#c84b24` | Play buttons, headline accent, ring hand. Not for small text |
| `--orange-text` | `#a63a17` | Errors, link hover |
| `--orange-tint` | `#fbe9e1` | Failed callout, invalid field |
| `--emerald` | `#0b7a53` | Mint, bind and claim buttons, passed checks |
| `--emerald-tint` | `#e2f4ea` | Success callout |

Orange plays. Emerald sends a transaction. Ink connects.

Voice colours are `VOICE_COLORS` in `src/sound/card.ts`: glass `#75F4D3`, bell `#FFD47D`, kalimba `#FDA284`, marimba `#FF80B7`, musicbox `#C4ABFF`, pad `#88B6FF`, knock `#CAED80`. They match the contract's SVG palette, so do not change them. They always sit inside an ink outline and next to the voice's name.

Computed contrast on solid pairs: ink on paper 16.89, ink-2 on paper 10.60, muted on paper 6.52, muted on cream 5.89, orange-text on paper 5.94, orange-text on orange-tint 5.51, white on emerald 5.35, white on orange 4.68. Orange on paper is 4.29, so it is used only for the display headline.

There is no dark theme.

## Typography

System fonts only, so nothing is downloaded and the exact face depends on the device.

| Role | Family | Size token | Weight, line height |
| --- | --- | --- | --- |
| Headline | `--serif` | `--text-display`, 34px to 64px | 700, 1.04, tracking -0.02em |
| Section and dialog heading | `--serif` | `--text-h2`, 28px | 700, 1.15 |
| Panel, card and footer heading, amounts | `--serif`, amounts in `--sans` | `--text-h3`, 20px | 700, 1.25 |
| Body, inputs, large buttons | `--sans` | `--text-body`, 16px | 400 or 700, 1.5 |
| Labels, notes, buttons | `--sans` | `--text-sm`, 14px | 400 or 700 |
| Addresses, hashes, JSON, melodies | `--mono` | `--text-sm` or 16px in inputs | 400 |

Five sizes, two weights, three families. Text is sentence case with natural spacing. Changing numbers use `.num` for tabular figures. Addresses and hashes use `.wrap` and are shown whole, except the short form in the account button and "Owned by" line.

Always write "Mathematics" in full.

## Layout

- Content is at most 1220px wide with an 18px gutter (`--gutter`). Sections are 72px apart, 56px on phones. Items inside a panel are 16px apart (`--gap`).
- `.section-head` holds the heading and its sentence. In the gallery it holds the lookup form, aligned to the far edge.
- `.row` wraps controls with a 12px gap. `.stack` and `.stack-sm` stack them.

| Width | Changes |
| --- | --- |
| Up to 759px | Navigation moves to a second header row and the header's Stop button shows only its icon. Below 360px the site name is hidden visually. Every section is one column. In the composer the ring and Play come first, then the editor, then minting. Beat rows drop under the layer name. The connect sheet attaches to the bottom edge. |
| From 760px | Ring and player side by side. Binder and inspector use two columns. Earnings rows become one line. |
| From 980px | Hero becomes headline, ring, player. The composer has the editor on the left, preview and mint on the right. The headline stacks one phrase per line. |

Gallery cards fill the row at a minimum of 250px each. The header is sticky, and `scroll-padding-top` keeps anchors clear of it.

## Elevation & Depth

Depth is a hard ink shadow with no blur: `--shadow-lg` (6px) on panels and dialogs, `--shadow-sm` (3px) on buttons and token cards. Shadow and border are always used together. Do not nest one panel in another. Inside a panel, divide with an ink line or a cream callout.

The page background is `src/tiles.svg`, a Penrose rhomb field at 9% opacity, fixed behind the content. Dialogs dim the page with 55% ink.

## Shapes

Corners are square. The only circles are the rings, their beats and the busy spinner. Icons are small inline SVGs with 2 to 2.5px strokes.

## Components

- **Button**, `.btn`. Default is a card fill. `.btn-orange` plays, `.btn-emerald` sends a transaction, `.btn-ink` connects. `.btn-lg` is 48px high, default 44px, `.btn-sm` 40px. Hover lifts by 1px. Press moves the button onto its shadow. Disabled goes flat and cream. Focus is a 3px ink outline with a paper gap.
- **`PlayButton`**, `shared.tsx`. Takes an `id` and a `SoundWorld`. The whole page shares one player, so starting one sound stops the last, and the button reads "Stop" only for its own `id`. `useStep(id)` gives the current beat for drawing.
- **`WalletAction`**, `shared.tsx`. Use it for every transaction. It reads "Connect a wallet", then "Switch to Sepolia", then the real action. `busy` shows a spinner and keeps the label.
- **`TxStatus`** with `useTx()`, `shared.tsx` and `chain.ts`. Shows checking, signing, pending, done and failed in a live region with a transaction link. Contract errors become sentences in `REVERTS`.
- **`Ring`, `BeatStrip`, `LayerFacts`**, `Ring.tsx`. Three views of a recipe as it is heard. The ring has a text label. The strip is decorative because the facts beside it say the same.
- **`Dial`**, `Composer.tsx`. A slider and a number box for one value, with one label and one error.
- **Chips**, `.chips`. Native radio buttons in a fieldset. Selected is solid ink.
- **`Modal`**, `shared.tsx`. A native `<dialog>`. Escape, the backdrop and the close button all close it, and focus returns to the opener.
- **Callout**, `.callout`, with `.good` and `.bad`. Colour is always paired with words.
- **Token card**, `.token`. The image is the untouched `tokenURI` SVG. Loading is a `.skeleton` outline. Failure keeps the card's place and offers "Try again".

Motion is limited to 90 to 120ms transitions on buttons and disclosure arrows, the busy spinner, and the beat moving on the ring. With reduced motion, transitions and the ring's hand are off.

## Do's and Don'ts

- Do keep starter recipes labelled "not minted" wherever they appear.
- Do state the fee inside the button that charges it.
- Do show the on-chain card as the contract returns it.
- Don't put orange on small text. Use `--orange-text`.
- Don't add a font, a colour ramp or a rounded corner.
- Don't load anything from another host. The content security policy in `index.html` blocks it, apart from RPC calls.

To add a section: write `<section id aria-labelledby>`, add a `.section-head` with an `h2` and one sentence, put the controls in a `.panel`, use `WalletAction` and `TxStatus` for anything that costs gas, then add its link to the header navigation in `App.tsx`.
