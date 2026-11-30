---
name: visual-qa
description: Build → render → inspect → interact → refine loop for the Contemplações artifact. Use after any change to app/index.html, before publishing.
---

# Visual QA loop for Contemplações

The owner expects every version to be self-validated over several iterations: Claude acts as both developer
and UX reviewer. Screenshots only count once you have looked at them and judged them.

## Loop

1. **Automated checks:** `npm run check`
   - `check:text`: every contemplation rebuilds its source exactly in grouped and word modes, at 4 sizes. Prints
     the grouped units for review.
   - `check:interactions`: concealment, real touch swipes (CDP), flicks, vertical drags ignored, arrows, key
     repeat, reload restore, Memorizar/Ler switching, grouping switches never uncovering words, rotation,
     end-of-text, two-tap restart, persistence.
   - `check:geometry`: every unit at 12 sizes (320×568 … 1280×800, portrait and landscape), both modes. Fails on
     clipping or overlap with arrows, restart, toggle or title. Prints the min and max font size. Keep the
     **smallest grouped unit ≥ ~44px on a 360px phone**. A single long word can't be split and may go lower
     (e.g. "permanentemente" is 35px at 360px). That's acceptable as long as it fills the width cleanly.
2. **Screenshots:** `npm run shots` (env: `SIZES`, `STEPS`, `SCHEME=light|dark`, `FRAMES=1` for mid-transition
   frames). Read `out/shots/sheet-*.png`.
3. **Judge**, at minimum:
   - Is the current unit centered, huge and readable at a glance? Is anything clipped?
   - Are trailing words faint, small and fading at the left? Do they never sit under the side arrows (landscape)
     and never get masked into the current word?
   - Is the next word invisible?
   - Do light and dark both look calm and warm, with good contrast?
   - Does landscape feel designed (compact header, side arrows, bigger type), not stretched?
   - With `FRAMES=1`: do outgoing and incoming units overlap during the transition? They should not, beyond a
     faint instant.
   - Do the reading mode, settings sheet and catalogue look tidy?
4. **Refine** `app/index.html`, then go back to step 1. Do several passes. Fix what you find before the owner
   sees it.

## Known-good reference values (2026-11, Inter locally)

- 360×640: units 44–106px (35px for the single word "permanentemente"). 390×760: 48–116px. 844×390: 68–140px. 1280×800: 103–184px.
- Interaction suite: all PASS. Geometry: no collisions anywhere.

## Tips

- `tools/lib.js` `openPage()` gives you a page at any size or scheme. Write throwaway Playwright probes against
  `Memorize`, `TextModel`, `Store` and `App` globals when investigating.
- `Memorize.load(units, i)` jumps straight to any unit without animation (used by the geometry check).
- Mid-transition captures are timing-sensitive; screenshot latency is ~40ms.
