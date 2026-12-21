# Orbit design system

Orbit is a global savings product. It should read like a well-edited financial statement from people who care about you: calm, exact, warm. Typography, proportion and alignment carry the identity. Decoration does not.

## Principles

1. **The next money movement comes first.** Every screen answers one question: what is owed, by whom, and when. Everything else is secondary or hidden behind a link.
2. **Say it, don't badge it.** State is written as words in sentences or aligned columns, not in pills, chips, badges or icons.
3. **Remove before adding.** A card, a label or a divider has to earn its place. Most sections need neither a heading nor a container.
4. **One accent at a time.** Forest is the voice. Clay means attention: your turn, a miss, money at risk. Olive is quiet metadata. Never use clay as decoration.
5. **Honest numbers.** Local currency is an estimate and is labelled as one. USDC is the settlement asset and is always available nearby. Success appears only after the network confirms.
6. **Calm motion.** Content may rise 6px on entry. Nothing bounces, glows or loops, except the landing illustration, which turns slowly. All motion respects `prefers-reduced-motion`.

## Colour tokens (`app/src/app/globals.css`)

| Token | Hex | Use |
|---|---|---|
| `ivory` | #f6f3ea | Page ground. The only background. |
| `wash` | #eee8da | Selected rows, the current payout row, hover on options. |
| `sand` | #e7e0d2 | Row dividers, disabled fills, secondary buttons. |
| `sand-deep` | #d8cfbd | Section rules, input underlines. |
| `forest` | #183d32 | Headings, primary actions, selected marks, links. |
| `forest-soft` | #2b5446 | Hover for forest. |
| `olive` | #879078 | Metadata, placeholders. |
| `muted` | #6b6e64 | Secondary text (meets AA on ivory). |
| `charcoal` | #242722 | Body text and figures. |
| `clay` | #c98264 | The current recipient on the ring. |
| `clay-deep` | #9c5a3f | Misses, warnings, destructive text (AA on ivory). |

No gradients, glows, glass effects or dark mode. One shadow exists, on toasts only.

## Typography

- **Serif: Source Serif 4** (optical sizes). Used for headings, figures that matter (balances, pots, amounts due) and the wordmark.
- **Sans: Public Sans.** Used for interface text, labels, tables and buttons. It is neutral and legible, and it has proper tabular figures.
- Every figure uses the `num` utility (tabular lining figures). Columns of money align right.

| Role | Utility | Spec |
|---|---|---|
| Display (landing) | `t-display` | serif 500, 3.25rem → 4.75rem, lh 0.98, tracking −0.03em |
| Page title | `t-title` | serif 500, 2.25rem → 2.75rem, lh 1.04, tracking −0.025em |
| Section title | `t-section` | serif 500, 1.375rem, lh 1.2 |
| Figure | `t-figure` | serif 400, 2rem, tabular |
| Body | — | sans 16px, lh 1.6, max 62ch |
| Label | `t-label` | sans 500, 13px, muted, sentence case |
| Meta | — | sans 13px, olive |

- No uppercase tracking-wide eyebrows. Labels are sentence case.
- Paragraphs never run past about 62 characters. Use `text-pretty` and `text-balance` on headings to avoid orphans.

## Spacing and layout

- 4px base. Steps in use: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Between sections: 48px on mobile, 64px on desktop. Between a label and its content: 8–12px. Between rows: 12–14px of padding.
- **Containers:**
  - `narrow` (34rem) for forms and single-task flows (onboarding, create, join).
  - `wide` (68rem) for dashboard, orbit detail, record and receipts.
- **Breakpoints:**
  - mobile < 768
  - tablet 768–1023: a single column, but wider measure and top navigation
  - desktop ≥ 1024: two columns where content has two natural halves
- **Desktop splits:** the dashboard is focus (left) plus money and other orbits (right). Orbit detail is the ring and action (left, sticky) plus payout order and ledger (right). Record is history plus settings.

- **Responsive rules** (checked from 320px to 1680px with `npm run ui-e2e` and a width sweep):
  - No horizontal scroll at any width. Grid children that hold fixed-size things (the ring) get `min-w-0`.
  - Every tap target is at least about 44px. Small text links and quiet buttons use the `tap` utility, which enlarges the hit area without changing layout. `Button tone="quiet"` and `BackLink` already have it.
  - Figures never break mid-number. In a `Line`, the value wraps at spaces and the label gives way slowly.
  - The bottom bar and toasts respect the iPhone safe areas (`viewport-fit=cover`, `env(safe-area-inset-*)`).

## Components (`app/src/components/ui.tsx`)

Keep the set small. If a pattern appears once, it lives in its screen.

- **Button.** 6px radius, never a pill.
  - Sizes: default 48px tall (mobile primary actions are full width), `sm` 40px.
  - `primary`: forest fill with ivory text.
  - `secondary`: sand fill with forest text, no outline.
  - `quiet`: underlined forest text link.
  - Disabled: sand fill and olive text, explicit, never a faded opacity.
  - Pending: spinner plus a verb ("Waiting for the network…").
- **Input (`field`).** Underlined, no box, with a visible `t-label` above. Focus moves the underline to forest. Suffixes (such as USDC) sit inside the underline, right-aligned, in olive.
- **Select.** A native `<select>` styled like `field`. Use it for long settings lists (country, currency) on settings screens.
- **Options** (single choice, `role=radio`). Rows or a grid of rows with a radio mark.
  - Unselected: olive ring with charcoal text.
  - Selected: `wash` fill, forest dot inside a forest ring, forest semibold text.
  - Hover: `wash`. Focus: a 2px forest outline.
  - This is the only selected-state pattern in the app.
- **Section.** A rule above, a serif `t-section` title and an optional right-aligned quiet action. No box. Omit the title when the content is self-evident.
- **Line.** A two-column ledger row: label on the left (muted), value on the right (num, charcoal). Separated by `sand` hairlines.
- **Note.** A 2px left rule (olive, clay or forest), an optional semibold title and muted text. Use it only for consequences people must understand (collateral, defaults).
- **Ring.** One arc per member.
  - States: received (forest), receiving (clay), paid (forest-soft), covered (olive, dashed), missed (clay-deep, dotted), waiting (sand-deep).
  - Used on the orbit detail screen. The landing page has one labelled illustration. Nowhere else.
- **Toast.** Top-centre with a left rule. Its label is "Confirmed", "Done" or "Didn't go through". It links to the receipt.

## Navigation

- **Mobile:** a bottom bar with four text tabs: Orbits, Start, Receipts, Record. The selected tab is forest semibold with a 2px forest rule on the bar's top edge, directly above the label. There are no icons.
- **Tablet and desktop:** the same four items inline in the header, to the right of the wordmark. The selected item is forest with a 2px underline offset 6px.
- **Back:** a quiet "← Back" text link at the start of the content, on every size.
- **"Testnet":** shown once, as plain sentence-case olive text in the header.

## States

- **Selected:** use the Options pattern above. Never a border colour change alone.
- **Disabled:** sand and olive, with `cursor-not-allowed`. Nothing disabled may look primary.
- **Loading:** quiet text ("Reading the ledger…") or a single sand block in the shape of the content. No spinner pages.
- **Empty:** one sentence and the next action. No illustrations.
- **Error:** clay-deep text explaining in plain language what happened and what to do.

## Interaction

- Every money action shows the amount in the button ("Pay $20.00", "Join & set aside $20.00").
- Before committing money, the person sees what they put in, what they set aside, and what happens if they miss.
- Links to the public ledger open in a new tab and say where they go ("View receipt ↗").
- Hit targets are at least 44px. Focus is always visible.

## Never

- Rounded-card grids, nested cards, pill badges, emoji, decorative icons, icon libraries or stock illustration.
- Flags or region-specific motifs.
- Uppercase eyebrows, gradient text or glow.
- Dashboard statistics with no decision attached.
- Mock data in place of contract state.

Exception: the landing intro cards (`IntroCards.tsx`) are a swipeable deck of rounded forest cards, at the user's request. Keep that pattern to the landing page.
