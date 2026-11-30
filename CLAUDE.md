# Contemplações — notes for Claude

A personal library for memorizing Buddhist meditation contemplations **word for word**, built as a single-file
Claude Artifact. The owner (GitHub `raulfpc`) uses it daily from the Claude mobile app, often while meditating
with eyes half closed. They peek at the screen, recite the next word mentally, then reveal it. It replaces covering a
printed book with one hand.

- **Live artifact:** https://claude.ai/artifact/PDXtrAH1Bn8z3TXtqrvWWG
- **Source of truth:** `app/index.html`, published as-is. The Artifact publisher wraps it in the
  `<!doctype html><html><head>…<body>` skeleton, so the file has none of those tags.
- **Original brief (read it once):** `docs/BRIEF.md`. **Design rationale and numbers:** `docs/DESIGN.md`.

## The usual task: add a contemplation from photos

Use the project skill **`add-contemplation`** (`.claude/skills/add-contemplation/SKILL.md`). In short:
transcribe verbatim, append to `CONTEMPLATIONS`, run `npm run check`, look at screenshots, publish to the
**same URL**, then commit and push.

## Non-negotiables (from the owner)

- **Verbatim text.** Never summarize, translate, modernize, correct or paraphrase. Keep every accent, quote mark
  (`“ ”`), dash (`–`) and punctuation mark. Drop page numbers, running headers, section headings and the
  introductory line ("Contemplamos, como segue:"). Rejoin words hyphenated only by printed line breaks. Cross-check
  against every photo before publishing.
- **Simplicity.** No progress bars, percentages, counters, scores, badges, streaks, onboarding, decorative
  Buddhist imagery, gradients or extra settings. Every element must justify itself. The text dominates.
- **Concealment.** A word that hasn't been revealed must not be visible, or even present in the DOM.
- **One gesture = one step.** No skipping, momentum or double advances.
- **No faux affordances. The owner must never have to find one.** Anything that looks interactive (a button, a grip
  or handle, a pointer or grab cursor, a sheet, a swipeable or scrollable area, a hint like "Desliza…") must do what
  it signals, including platform conventions: swipe a sheet down to close it, system Back steps down one layer
  (sheet → contemplation → catalogue), Escape closes, touch scrolling works. Before building any element, ask
  "what will a person try with this?" and implement and test all of it. `npm run check:affordances` enforces
  this: an interactive-looking element without a registered behavioural test fails the build.
- **Maximum legibility** for a half-closed-eyes glance. Big, bold, plain system sans.
- **Portuguese UI labels.** The UI copy follows the owner's mockup ("Desliza para revelar…"). The contemplation
  texts are whatever edition is photographed, kept exactly as printed.
- The owner prefers being shown a finished, self-validated result over being asked minor design questions.

## Architecture (all in `app/index.html`, one `<script>`)

| Section | What it holds |
|---|---|
| 1. `CONTEMPLATIONS` | Source data: `{ id, title, group, paragraphs: [string] }`. Only place text lives. |
| 2. `TextModel` | `atoms()` = original words (punctuation-only tokens like `–` ride with the next word). `units()` = what one step reveals. Smart grouping joins short connectors (`LEADS` set) to the next word, at most 3 atoms, and only if the group still renders ≥ 50% of the base size (`fits`). |
| 3. `Store` | Persistence. `localStorage['contemplacoes.v1']` instantly; plus a private per-person doc in the artifact `db` at `data/users/<userId>/state` (syncs devices; only for the signed-in owner). |
| 4. `Memorize` | Reveal engine: absolute-positioned units moved with `transform` (translate+scale from a 100px base), current unit centered and fitted, up to 3 faded trailing units, a moving CSS mask that never touches the current unit. Future units are never created. |
| 5. `bindGestures` | Pointer-event swipe: fires once per gesture as soon as it is clearly horizontal (34px), or on a quick flick. |
| 6. `App` | Catalogue, contemplation view, Memorizar/Ler toggle, preferences sheet (grouping, theme; drag down to close), restart (two taps), wake lock, regrouping on resize/rotation, system Back via one history entry per layer (`pushLayer`/`onPopState`). |

Position is saved as `through[id]` = index of the last revealed **atom**, not unit, so it survives grouping
changes and rotation. Regrouping forces a unit boundary at `through`, so it never uncovers a hidden word.
Consequences:
- **Never change an existing contemplation's `id`.**
- Editing an existing text (only to fix a transcription error) shifts saved positions after that point. That's
  acceptable, but mention it.

## Publishing

- From a new session: first `Artifact` with `action: "read"` and the URL above. Diff what comes back against
  `app/index.html` (strip the skeleton). The page never republishes itself, so they should match; if not, ask.
- Then publish with `file_path: app/index.html` and `url: <the URL above>`. **Omit `capabilities`** so the stored
  declaration is kept. It is `{"db": {"rules": [{"path": "", "read": "admin", "write": "admin"},
  {"path": "data/users/{self}", "read": "interact", "write": "interact"}]}, "user": {}}`. Omit `icon` (it is
  `book`). Never publish without `url`: that would create a second artifact.
- Sharing (public link) is set by the owner in the artifact's Share menu. Claude cannot change it.

## Validation loop (mandatory, not optional)

Use the project skill **`visual-qa`**. Short version:

```bash
npm run check          # text integrity + interactions + affordance audit + per-unit geometry at 12 sizes
npm run shots          # out/shots/*.png and contact sheets out/shots/sheet-*.png
```

Then actually **Read the contact sheets** and judge them. Iterate until both the checks and your eyes are happy.

Environment notes:
- Cloud containers have Chromium + Playwright pre-installed: `require('playwright')` works from anywhere. Do
  **not** run `playwright install` or add playwright to package.json.
- Locally the font stack falls through to **Inter** (installed in the container), which approximates Roboto/SF on
  phones. On phones, Android uses Roboto and iOS uses SF.
- The published URL is private unless the owner shared it publicly, and the `db`/`user` sync only runs inside
  claude.ai's viewer, so tests run on the local preview (`out/preview.html`, built by `tools/lib.js`). The link is
  public (since 2026-11-30), but claude.ai serves headless browsers a bot-check page ("Just a moment…"), so
  Playwright cannot load the live artifact. Don't try to get around it; test locally.
- ImageMagick `montage` is available for contact sheets.

## Repo map

```
app/index.html                 the artifact (publish this file)
sources/<id>/                  the original photographs + NOTES.md per contemplation
tools/                         preview builder and checks (Playwright)
docs/BRIEF.md                  the owner's original request, verbatim
docs/DESIGN.md                 decisions, formulas, what was tried and why
docs/mockup.jpg                the owner's visual mockup (ignore its progress bar / %)
.claude/skills/                add-contemplation, visual-qa
```
