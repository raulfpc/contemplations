# Contemplações — notes for Claude

A personal library for memorizing Buddhist meditation contemplations **word for word**, built as a single-file
Claude Artifact. The owner (GitHub `raulfpc`) uses it daily from the Claude mobile app, often while meditating
with eyes half closed. They peek at the screen, recite the next word mentally, then reveal it. It replaces covering a
printed book with one hand.

Anyone who opens it can **add their own texts** (a friend of the owner uses it for poems): from photographs
(Claude transcribes them on the viewer's own account) or pasted text. Poems can be revealed **verse by verse** or
**stanza by stanza**, prose **sentence by sentence**.

**Since 2026-12-01 the app ships with no built-in texts.** The owner wanted the link fully shareable, so his
contemplations are now his own texts, in his private library in the artifact store
(`data/users/<his id>/library/texts/<id>`), with the same ids, so his saved positions still apply. A first-time
visitor sees a short three-step guide, "Adicionar o primeiro texto" and "Experimentar com um exemplo" (Pessoa's
"Autopsicografia", public domain, `EXAMPLE` in the app). The repo keeps an exact copy of each of the owner's texts
in `sources/<id>/text.json` (and `tools/fixtures/contemplations.json`, which the tests use).

- **Live artifact:** https://claude.ai/artifact/PDXtrAH1Bn8z3TXtqrvWWG
- **Source of truth:** `app/index.html`, published as-is. The Artifact publisher wraps it in the
  `<!doctype html><html><head>…<body>` skeleton, so the file has none of those tags.
- **Original brief (read it once):** `docs/BRIEF.md`. **Design rationale and numbers:** `docs/DESIGN.md`.

## The usual task: add a contemplation from photos

The owner can do this himself in the app (`+` → Fotografias). When he asks Claude to do it, use the project skill
**`add-contemplation`**: transcribe verbatim, write the text into **his** private library with `ArtifactData`
(`collection: "data/users/me/library/texts"`; `me` resolves to the person Claude acts for, i.e. the owner), read
it back and compare, keep a copy in `sources/<id>/`, then commit and push. No app change or republish is needed.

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
- **Every screen is a layer; Back retraces any path exactly.** System Back and the on-screen ‹ must return
  through the screens in the reverse order they were visited, never skip one and never leave the app early
  (e.g. review → paste box → options → catalogue). Re-entering a flow starts at its first screen unless work is
  in progress, and even then Back still reaches the first screen. Any new screen goes into `PATHS` in
  `tools/check-affordances.js`, which walks each path and requires the exact reverse on Back. (Added 2026-12-01
  after the owner found ‹ on the paste box skipped the options page.)
- **Maximum legibility** for a half-closed-eyes glance. Big, bold, plain system sans.
- **Portuguese UI labels.** The UI copy follows the owner's mockup ("Desliza para revelar…"). The contemplation
  texts are whatever edition is photographed, kept exactly as printed.
- The owner prefers being shown a finished, self-validated result over being asked minor design questions.

## Architecture (all in `app/index.html`, one `<script>`)

| Section | What it holds |
|---|---|
| 1. `CONTEMPLATIONS`, `EXAMPLE` | Built-in texts shown to everyone: **empty** by design. `EXAMPLE` = the poem the first screen offers. |
| 2. `TextModel` | `atoms()` = original words, each with its `para` (stanza) and `line` (verse); punctuation-only tokens like `–` ride with the next word. `units(atoms, mode)` = what one step reveals: `word`, `smart` (short connectors joined to the next word, ≤ 3 atoms, never across a verse, only if it still renders ≥ 50% of base size), `line` (a verse), `stanza`, `sentence` (ends at . ? ! …, closing quotes may follow, or at a paragraph end). `fromEditable`/`toEditable`: blank line = stanza/paragraph; in a poem each line is a verse. |
| 3. `Who`, `Cloud`, `Store`, `Library` | `Who` resolves the signed-in claude.ai account **before the app starts**: the browser keeps one copy per account (`localStorage['contemplacoes.v1@<uid>']`, `['contemplacoes.texts.v1@<uid>']`; `@anon` without an id; the plain keys only outside claude.ai), so another account on the same browser sees only its own library (owner, 2026-12-20, after a Viewer saw the owner's cached texts). Unmarked copies from before: adopted by the owner, dropped for anyone else. `Cloud` resolves `{db, uid}` only if this viewer may write (owner, editor). `Store`: settings + positions, synced to `data/users/<uid>/state`. `Library`: the viewer's own texts `{id, title, author, kind: 'poem'|'prose', paragraphs, notes, createdAt, updatedAt}` (`notes`: optional plain text, see `docs/DESIGN.md`, Notes), synced to `data/users/<uid>/library/texts/<id>`; deletions are tombstones; every save/deletion is retried until the store confirms it. View-only visitors keep everything in their browser and the UI says so. |
| 3b. `Importer` | Photos (collected as pages first, each optionally cropped, then downscaled to ≤ 2200 px) → `sample.json` with images (`modelTier` "complex" where offered, else "default"; `effort: "high"`; the reader's own instructions from `Store.photoNotes` appended): verbatim transcription + structure + `doubts` (kept only if they are ≤ 4 words actually in the text) + `about` (the text's **notes**: a short summary of the purpose and the object of the meditation, only from what the pages say, else empty) + `notes` (Portuguese remarks for the reader about the reading; not the text's notes). `notesFromPhotos` asks for `about` alone, for an existing text. Headings are never stanzas; parts of other texts on the pages are left out. Paste → Claude may only decide verse/stanza breaks; the answer is accepted only if it has **exactly the same non-space characters** (line-end hyphens may be rejoined), else the paste is kept as is (`local()`). Always followed by a human review step. |
| 4. `Memorize` | Reveal engine, two layouts: `track` (words/groups on one horizontal line, faded trail to the left) and `line`/`stanza`/`sentence` blocks (largest font that fits, bottom `--reserve` strip kept free for the hint and ↺, wrapped verses hang-indented in stanzas, previous block faded above). Future units are never created. |
| 5. `bindGestures` | Pointer-event swipe: fires once per gesture as soon as it is clearly horizontal (34px), or on a quick flick. |
| 6. `App` | Catalogue (a first-visit guide when there are no texts; own texts in `Store.order`, reordered by long press and drag, mouse drag or Alt+↑/↓; sections only if built-in texts ever return), text view (《 》 at the ends of the bar skip to the previous/next text in list order, same layer, in Memorizar and in Ler; a finished text restarts, only when memorizing), Memorizar/Ler, preferences sheet (reveal mode per kind: prose `grouping` = Agrupada/Palavra/Frase, poems `poemGrouping` = Agrupada/Palavra/Verso/Estrofe; Editar/Apagar for own texts; theme; drag down to close), editor (`+`: choose → pages (add, remove) or paste → working → review → save; drafts and pages survive leaving), restart (two taps), wake lock, regrouping on resize/rotation, system Back via one history entry per layer: `cat` → `c` → `sheet`; `cat` → `ed` (options) → `ed2` (paste or pages) → `ed3` (review); a page's crop is `edcrop` above `ed2` (no manual turning: Claude reports each photo's `turn` and the review shows it upright) (a single new photo from the options opens the cropper on `ed2` itself; Back there drops that photo); editing an own text: `c` → `ed` (its review); from the catalogue's sheet, the reader's instructions for Claude are `notes` above `sheet`; a text's notes are `tn` above `c` (button beside Preferências; one always-editable field, saved as typed), with the pages Claude reads them from above it (`ed2`, `edcrop`, editor in mode `notes`). **Exportar / Importar / Partilhar** (`docs/SPEC-library-exchange.md`): catalogue sheet → Biblioteca; a text's sheet → Partilhar; first-visit screen → "Restaurar uma cópia ou importar textos". Screens `imp` (choose a file) → `imp2` (preview: new / different / já tens, settings checkbox) → `impd` (word diff), and `share`; overlays above `cat` or `sheet`, each entry carries `xd` (depth) so "Juntar à biblioteca" leaves in one step. Links: `#importar` opens Importar; `#p-<code>` opens the owner's shared snapshot `shares/<code>`. |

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
  {"path": "data/users/{self}", "read": "interact", "write": "interact"}, {"path": "shares", "read": "view",
  "write": "admin"}]}, "user": {}, "sample": {"images": true}, "downloads": true}` (`sample` with images since
  2026-11-30; `downloads` and the `shares` rule since 2026-12-19: every invitee reads shared snapshots, only the
  owner writes them). Omit `icon` (it is `book`). Never publish without `url`: that would create a second artifact.
- Since 2026-12-23 sessions may have the `claude-artifacts` MCP tools instead of `Artifact`/`ArtifactData`: `get_artifact`
  (version; compare with the last one published), then `edit_version` with the changed passages (keeps the skeleton,
  capabilities and contract), then read back the changed lines. Library data: `db_get`, `db_list`, `db_write`.
- Who can save what: public-link visitors from outside the owner's account hold `view` and can never write the
  store, so their own texts stay in their browser. To give a friend synced texts, the owner invites them by email
  as **Editor** in the Share menu (that also lets them publish changes).
- **Who can use Claude inside the page (photo reading, paste structuring) depends on the link setting (owner's
  tests, 2026-12-04).** While "Anyone with the link" is on, invitees are capped at view and Claude works only for
  the owner. Since the owner turned public access off, invited people (a Team account as Commenter, a Free account
  as Viewer) get their role and Claude works for them too, on their own plan.
  **Model:** the app names no model, only a `modelTier`, picked from `limits().modelTiers`: photos `"complex"`
  (Opus) if this view offers it, else `"default"` (Sonnet), with `effort: "high"` (owner, 2026-12-10); pastes
  `"default"` at the platform's effort. `fast` is left on "auto" and answers are cached 5 min (platform default). Free plans may lack `"complex"`.
  The photos are also shrunk until their total fits `limits().images.maxInputBytes`. Unmapped error codes are
  shown in brackets after the generic message, so a screenshot tells what failed.
- Public-link viewers (when the link is public): Help Center, "Share
  artifacts": on Pro/Max/Ultra, "outside your organization" means anyone other than the owner, and for them "the
  parts that use connected apps or Claude don't work", even for invited Editors. Such viewers also get no
  identity (`user.me().id` is null), exactly like a signed-out viewer, so the page cannot tell the two apart. The
  app then hides the photo option, and offers **"Transcrever fotografias no Claude"** in its place. That link
  opens `https://claude.ai/new?q=<CHAT_PROMPT>` (the same verbatim rules, asking for the title apart and the
  text in one code block). On Android it opened the Claude app with the text **written in the message box, not
  sent** (owner's test, 2026-12-03), under a red "Use caution before sending" banner, deliberately left unexplained (the owner: people can read it and the prompt). This
  is undocumented outside the desktop app (`claude://claude.ai/new?q=`), so the prompt is also copied to the
  clipboard, and shown selected if copying fails. Tapping it also moves the app to the paste box (layer `ed2`),
  waiting. `CHAT_PROMPT` asks for **one code block** in a fixed format (`TÍTULO: …` / `TIPO: poema|prosa` / `NOTAS: …` / `---` /
  text). `parseChatReply` recognises it on paste (straight to the review) or on "Continuar", fills in title, kind
  and text, and the reader only taps "Guardar". Never mention the photo feature to readers who can't have it. It is not
  about Free vs paid, and it doesn't depend on Claude Code or the API: `sample` runs on the viewer's claude.ai
  account, when the platform allows it. Verified 2026-12-03 with a second personal account.
- **Data can't come back by link (verified 2026-12-03).** The owner asked for a return link carrying the text.
  Tested on his phone with the diagnostic artifact "Teste de endereço" (https://claude.ai/artifact/USbGRL4ir3fuXLbQfxghFy):
  `?q=…` → nothing arrives; `#ola` → arrives; `#titulo=Ola` → nothing arrives. Only a plain `#name` reaches the
  page, as the platform docs say. Encoding a text into letters and digits inside a `#name` was rejected: the chat
  would have to encode thousands of characters by hand, and one slip would corrupt the text silently. So the
  text comes back by copy and paste, in the fixed format above.
- Sharing (public link) is set by the owner in the artifact's Share menu. Claude cannot change it. The artifact is
  **invitation only** and every invitee is a **Viewer** (owner, 2026-12-19). Viewers and Commenters hold `view`: they
  read the store but never write it, so their texts live in their browser (Exportar is their backup), and they
  share by file, never by link.
- **Phone test 2026-12-19** ("Teste de partilha", https://claude.ai/artifact/VJmwoBwGinpdcBg3Fa4SBY):
  `navigator.share` does not exist in the frame (no share sheet, with or without files); `downloads.save` works
  (platform confirmation "Let this artifact download a file?"); clipboard writes work; `https://wa.me/?text=` opens
  WhatsApp with the message written (after a platform "Open this website?" prompt); `#p7k2m9` and `#p-7k2m` arrive.
  The owner declined sending texts inside WhatsApp messages: Viewers share files, the owner shares links.

## Validation loop (mandatory, not optional)

Use the project skill **`visual-qa`**. Short version:

```bash
npm run check          # every suite, several at once (tools/check-all.js, ~60 s): text, interactions, own texts/editor,
                       # affordance audit (in shards), per-unit geometry at 12 sizes
npm run shots          # out/shots/*.png and contact sheets out/shots/sheet-*.png
```

Then actually **Read the contact sheets** and judge them. Iterate until both the checks and your eyes are happy.

Environment notes:
- Cloud containers have Chromium + Playwright pre-installed: `require('playwright')` works from anywhere. Do
  **not** run `playwright install` or add playwright to package.json.
- Locally the font stack falls through to **Inter** (installed in the container), which approximates Roboto/SF on
  phones. On phones, Android uses Roboto and iOS uses SF.
- The published URL is private unless the owner shared it publicly, and the `db`/`user` sync only runs inside
  claude.ai's viewer, so tests run on the local preview (`out/preview.html`, built by `tools/lib.js`). Even when the
  link is public, claude.ai serves headless browsers a bot-check page ("Just a moment…"), so
  Playwright cannot load the live artifact. Don't try to get around it; test locally.
- ImageMagick `montage` is available for contact sheets.
- `tools/lib.js` `openPage({ seed, mock })`: `seed: [POEM]` puts the test poem ("Autopsicografia", Pessoa, public
  domain, `tools/fixtures/`) in the reader's library; `mock: { sample, db }` stands in for the claude.ai viewer
  (Claude reading photos / structuring pastes, the private store, the viewer's identity). The real `sample` and
  `db` only exist inside claude.ai, so these flows are verified against the stand-in.
- `ONLY=<text> node tools/check-affordances.js` runs a single affordance check while debugging.

## Repo map

```
app/index.html                 the artifact (publish this file)
sources/<id>/                  the original photographs + NOTES.md per contemplation
tools/                         preview builder and checks (Playwright)
docs/BRIEF.md                  the owner's original request, verbatim
docs/DESIGN.md                 decisions, formulas, what was tried and why
docs/INSTRUCOES-CLAUDE.md      the owner's instructions for reading photos (pasted in the app), with test results
docs/mockup.jpg                the owner's visual mockup (ignore its progress bar / %)
.claude/skills/                add-contemplation, visual-qa
```
