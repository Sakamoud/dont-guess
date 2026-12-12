> Note: this file records the first design (the paper slip on a dark desk). The shipped screen is the light dashboard defined at the end of `public/styles.css`. The verdict badge, the highlighter and the copy rules below still apply.

# Design rules for Don't Guess

Read this before changing anything in `public/`. It keeps fast edits on Build Day consistent with the look that was reviewed.

## The idea

A library front desk at night. The desk is dark green. The one bright object on screen is a paper slip. The slip carries the verdict as a rubber stamp and the proof as yellow highlighter.

If the use case changes tomorrow, keep the slip, the stamp and the highlighter. Change only the words in `public/config.js`.

## What must stay true

- **One bright object.** Only the slip is paper-colored. The rail and desk stay dark and quiet.
- **Color means verdict.** Blue ink is "on record". Red ink is "not on record" or "pages conflict". Yellow is a quoted sentence from a source. No other colors, and none of these three used for decoration.
- **The stamp is the verdict.** Every finished slip gets exactly one stamp. A refusal never looks like an answer.
- **Never answer without a source.** If the sources don't say, or disagree, the slip refuses and offers the handoff. This holds in sample mode too.
- **Proof is the exact sentence.** Each source shows the sentence it was quoted from, highlighted, with a link to the page.

## Color

| Role | Value |
| --- | --- |
| Rail | `#15251f` |
| Desk | `#0f1b17` |
| Raised row on the rail | `#1d3129` |
| Text on dark: primary, secondary, muted | `#e8eee9`, `#adbbb3`, `#8a9c93` |
| Paper | `#fbf8f1` |
| Ink: primary, secondary, muted | `#1f1b16`, `#5e554a`, `#776e62` |
| Stamp blue | `#233f8e` |
| Stamp red | `#ad261e` |
| Highlighter | `#ffe45e` |

All are CSS variables at the top of `public/styles.css`. Use the variables, never new hex values.

## Type

IBM Plex, self-hosted in `public/fonts/` so it works with no Wi-Fi.

- **Plex Sans**: all interface text and labels. Weights 400, 500, 600.
- **Plex Serif**: the headline (28/34) and the answer on the slip (30/40). Nothing else.
- **Plex Mono**: data only. Slip number and time, page addresses, the progress lines, the stamp. Never for ordinary labels.
- Sentence case everywhere. The stamp is the only uppercase text, because it is an object.
- No trailing periods on labels, buttons or headlines.

## Spacing and shape

- Everything sits on a 4px grid.
- Rail is 360px wide. Slip is up to 680px wide, centered on the desk.
- Controls are 44px tall with an 8px radius. The slip has square corners and a torn bottom edge.
- Rows inside the slip are separated by a dashed rule, 12px above and 16px below the content.
- At 1280x800 every state, including a handed-off conflict slip, must fit without scrolling.

## Motion

- The slip rises 12px and fades in over 420ms.
- The stamp lands 480ms later, over 320ms: from 1.7x scale down past flat to 0.96, then settles at 1. This is the one authored moment. Do not add others.
- Hover and press changes are 140ms.
- One easing curve for entrances: `cubic-bezier(0.23, 1, 0.32, 1)`.
- `prefers-reduced-motion` turns the slip and stamp animations off.

## Copy

- Refusals speak plainly in the first person: "I won't guess on this one".
- Say who the person is: "Hand off to a librarian", not "Hand off".
- The page always shows whether it is running on sample data or live web search.

## Do not add

Pills, gradients, glows, emoji, icon tiles, numbered lists for decoration (01 / 02 / 03), a cream page background, or a second accent color.
