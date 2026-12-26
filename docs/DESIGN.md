# Design notes

Why the app looks and behaves the way it does, with the numbers in `app/index.html` and the iterations that led
to them. The goal is to feel more natural than uncovering a printed book word by word with your hand, and to stay
an unobtrusive companion to a meditation practice.

## Screen composition

- **Portrait:** top bar (back ‹ · "Contemplações" · preferences), title, then the Memorizar | Ler pill. The stage
  fills the rest. The bottom row has the ‹ and › arrows in the bottom corners and a faint ↺ between them.
  - *Deviation from the mockup, on purpose:* the mockup put the arrows beside the word. Moving them to the bottom
    corners gives the word the full screen width (about 25% larger for long words on a 360px phone) and puts
    them under the thumb for one-handed use.
- **Wide (aspect ≥ 1 and width ≥ 560px):** the arrows move to the vertical middle of the sides, the restart moves
  to the bottom centre, and the stage reserves `--inset: 84px` per side.
- **Short landscape (aspect ≥ 1 and height ≤ 600px):** a single compact header row (back · title · toggle ·
  preferences), so almost all the height goes to the word.
- **Hint line** only at the start ("Desliza para revelar a primeira palavra") and the end ("Fim da contemplação").
  No progress indicators anywhere, by request.

## Reveal engine (`Memorize`)

- **Elements:** each revealed unit is an absolutely positioned `div.u`, rendered at a 100px base and moved with
  `transform: translate(x,y) scale(s)`. It uses `translate`, not `translate3d`, so text re-rasterizes crisply
  once at rest.
- **Current unit size:** `fs = min(maxFs, 0.97·avail / width_em)`.
  - `baseFs = max(30, min(0.40·H, 0.27·avail, 168))` is the reference for the trail and for grouping.
  - `maxFs = max(30, min(0.42·H, 0.33·avail, 184))` lets short words like "de" or "é" grow a little bigger.
- **Vertical centering:** optical, not by the line box. `baseline = H/2 + 0.48·capHeight·fs`, with the baseline
  offset and cap height measured from the real font at startup.
- **Trail:** up to 3 previous units at `tfs = min(0.42·baseFs, 0.74·fs)`, opacities `.34, .17, .07`, aligned on
  the same baseline. There is an extra gap at paragraph breaks.
- **Edge fade:** a CSS mask whose stops (`--fade-a`, `--fade-b`, animated through `@property`) follow the
  current unit's left edge. The fade can never cover the current word. On wide layouts it also hides everything
  under the side arrows.
- **Concealment by construction:** units after the current one are never created. Going back fades the old
  current out to the right and removes it.
- **Transitions:** the previous unit steps aside first (transform 240ms, opacity 160ms). The new unit fades in
  70ms later and glides 48px from the right (transform 320ms). Easing is `cubic-bezier(.22,.78,.24,1)`.
  - *Iteration:* with equal timings, the shrinking previous unit overlapped the incoming one for most of the
    animation, so the timings were staggered.
- **Reduced motion:** opacity only.

## Smart grouping (`TextModel`)

- **Rules:** a word from `LEADS` (articles, contractions, short prepositions, possessives, demonstratives, clitic
  pronouns, `não`, `e`, `ou`) joins the next word if nothing closes it (no comma or full stop), within a
  paragraph. At most 3 atoms per group.
- **Width-aware:** a group only forms if it would still render at ≥ 50% of `baseFs`. If a group doesn't fit,
  leading connectors are released one by one ("de" | "uma lamparina"). When only the content word is left
  alone, the released connectors stay together ("a nossa" | "consciência").
  - *Iteration:* a fixed character cap let "as nossas incontáveis" fall to 30px on a 360px phone. Width-aware
    grouping raised the minimum to 44px.
  - Landscape therefore forms longer units ("de uma lamparina", "a nossa consciência"), which is what the brief
    asked for.
- **Punctuation-only tokens** (`–`) ride with the next word.
- **Text is never modified.** Grouping is presentation only, and `check:text` proves both modes rebuild the
  source exactly.

## Navigation

- **Swipe:** pointer events with `touch-action: none` on the stage. The swipe fires once when |dx| ≥ 34px and
  is horizontal-dominant (1.2×), and the rest of that gesture is ignored. A quick flick (< 280ms, ≥ 18px) also
  counts. Vertical drags do nothing.
- **Arrows:** 72px touch targets, disabled at the boundaries.
- **Keys:** ← and →, with key repeat ignored.
- **Restart:** the first tap turns ↺ into a "Recomeçar?" pill for 3.2s, and a second tap restarts. This protects
  against a stray thumb.
- **Screen wake lock:** requested while memorizing; rejection is tolerated.
- **Preferences sheet:** drag it down to close: past 30% of its height (at most 120px), or with a quick flick
  (> 0.45 px/ms over the last move). Shorter or slower drags spring back, and upward drags meet a small
  elastic stop. A drag that starts on a button never presses it. Tapping outside and Escape use the same
  slide-down close. Added 2026-11-30 after the owner found swipes on the sheet did nothing.
- **System Back:** one history entry per layer (`history.pushState({ctp})` with no URL change): catalogue
  `cat` → contemplation `c` → preferences `sheet`. Android/browser Back steps down one layer. The on-screen ‹,
  tapping outside, Escape and the drag-close also go through `history.back()` when their layer is on top, so
  history never goes stale. On restore, `syncLayers()` rebuilds the catalogue entry beneath the reopened view.
  `overscroll-behavior: none` keeps vertical drags from chaining into the host page's pull-to-refresh.
- **Faux-affordance rule:** after the grip that couldn't be dragged (2026-11-30), every interactive-looking
  element must be registered in `tools/check-affordances.js` with a behavioural test, and it must do everything
  a person would try with it.

## Persistence (`Store`)

- **State:** `{ view, currentId, mode, grouping, theme, through: {id: atomIndex}, updatedAt }`.
- **localStorage:** key `contemplacoes.v1`, written on every change.
- **Remote sync:** when the viewer is signed in (`db` and `user` capabilities), a debounced write to
  `data/users/<id>/state`. Rules allow only `admin` at the root and each person's own subtree, so only the owner
  syncs. Public-link visitors keep their place in their own browser only.
- **On load:** the newer of local and remote wins, unless the user has already interacted.
- **Reopening** returns straight to the last contemplation, mode and position.

## Visual identity

- **Colors:** warm paper and ink, taken from the owner's mockup.
  - Light: `--bg #f4efe7`, `--ink #3a3229`, `--muted #8a7f70`.
  - Dark (for night practice): `--bg #161411`, `--ink #ebe3d6`.
  - Theme follows the system by default. Preferences offer Automática, Clara and Escura via `data-app-theme`,
    which never fights the viewer's own `data-theme`.
- **Type:** system sans, bold 700 for the reveal (`-apple-system, …, Roboto, Inter, …`), with no web fonts, so it
  works offline and loads instantly.
- **Reading mode:** 19–22px, line-height 1.72, max 34em, first-line indent for later paragraphs.

## Ideas considered and left out

- Tapping the screen halves to advance: too easy to trigger by accident during meditation.
- Progress indicators: explicitly unwanted.
- Highlighting the memorized portion in reading mode: extra noise.
- A serif reading face: legibility first, and consistency with the reveal mode.

## Own texts and poems (2026-11-30)

The owner's friend wanted to memorize poems, verse by verse or stanza by stanza, and to add them himself from
photos or pasted text. One app serves everyone: the built-in contemplations stay curated in the repo, and each
person's own texts are theirs alone.

- **Where texts live.** Each viewer's texts live in `localStorage`, plus their private `data/users/<uid>/library`
  in the artifact store when they may write (owner, or someone invited as Editor). Public-link visitors from
  outside the account can only view the store, so their texts stay on their device, and the catalogue and the
  review say so.
- **Verbatim, even with Claude.**
  - Photos: Claude transcribes on the careful tier and lists doubtful words. The review shows the photos under
    the text.
  - Pastes: Claude only decides the structure, and its answer is thrown away unless it holds exactly the same
    non-space characters as the paste. This fixes double-spaced or broken verses without ever touching a word.
  - Everything passes through a review screen where the text is editable before saving.
- **Verse and stanza display.** These are vertical, unlike the horizontal word track: the block is fitted by
  binary search to the largest font where it fits (56% of the stage height for a verse, 84% for a stanza). Verses
  wrap with `text-wrap: balance`, and in stanzas a wrapped verse hangs, so its continuation reads as one verse.
  The previous block sits above, at half size and faded. Typical sizes on a 360×640 phone are 42–63px per verse
  and 35px per stanza; in landscape they are 80px and 50px.
- **Settings per kind.** Prose keeps `grouping` (Agrupada / Palavra a palavra); poems have `poemGrouping`
  (Agrupada / Palavra / Verso / Estrofe), default Verso. Switching mode mid-text never uncovers a hidden word:
  the regrouping boundary at `through` splits the unit that contains it.
- **Editing and deleting.** These live in the preferences sheet, under "Este texto", only for one's own texts.
  Deleting takes two taps. Changing an own text's words resets its position, while a title-only edit keeps it.

## Sentences, pages and notes (2026-12-01)

- **"Frase" for prose.** The owner wanted to reveal the contemplations sentence by sentence. A sentence ends at
  `. ? ! …`, closing quotes or brackets may follow, and every paragraph end also ends one. A question inside
  quotation marks ends its sentence ("…onde estarei amanhã?"). Sentences use the block layout (left-aligned,
  `text-wrap: pretty`, up to 84% of the stage height). The longest sentence (38 words) shows at 24px on a 360px
  phone; short ones go up to 60px. Poems keep four modes (Agrupada / Palavra / Verso / Estrofe); a fifth would
  not fit a 360px segmented control.
- **Pages before reading.** Choosing the camera on Android returns one photo at a time, so photos are now
  collected as numbered pages. "Adicionar página" adds the next one, × takes one out, and "Ler as N páginas" sends
  them all in one call. Each page is downscaled to ≤ 2200 px on its long side, upright, as JPEG 0.88, so a batch
  of phone photos stays within the image limits. Pages survive leaving the editor and Cancelar.
- **Doubts vs notes.** Claude once put English explanations into `doubts`, so they read as "words to confirm".
  `doubts` now only survive if they are ≤ 4 words and appear verbatim in the transcription. Remarks go in
  `notes`, asked for in European Portuguese, and each is shown as its own line.
- **Hint vs text on wide screens.** A stronger geometry check (the hint counts as an obstacle) found that on wide
  screens "Fim da contemplação" overlapped the last unit. This bug predated today. The hint now shares the bottom
  strip with ↺: centred at the start, beside ↺ at the end.

## Editor screens are layers (2026-12-01)

The owner chose "Colar texto", wanted the photo option instead, and pressed ‹. It skipped the options page
and left the editor, and `+` then reopened the empty paste box with no way back to the options. Fixes:
- **Layers.** Each editor screen has its own history layer: `ed` options, `ed2` paste or pages, `ed3` review.
  Back retraces them one at a time.
- **`+` opens on the options.** It resumes only real work in progress (a non-empty paste, collected pages or a
  review), and then rebuilds the layers beneath, so Back still reaches the options.
- **One step at a time elsewhere too.** Saving a new text leaves all editor layers with one `history.go(-depth)`,
  so Back from the new text goes to the catalogue. "Começar de novo" goes back to the options, and removing the
  last page goes back to the options.
- **A general guard.** The bug survived because its test encoded the wrong expectation. The guard now walks
  whole paths and requires Back to return the exact reverse.

## No built-in texts; a first-visit guide (2026-12-01)

The owner wanted to share the link without visitors getting his library.
- **His texts moved.** His two contemplations were written by Claude straight into his private library
  (`ArtifactData`, `data/users/me/library/texts/<id>`), with the same ids, titles and
  paragraphs, character for character. They were read back and compared by hash. `createdAt` keeps book order
  ahead of his later "Prece dos sete membros". `CONTEMPLATIONS` is now empty, so the page source carries no text
  of his.
- **First visit.** Three numbered steps (they are a real sequence): add a text, recite and reveal, choose the
  rhythm. Then "Adicionar o primeiro texto" and "Experimentar com um exemplo", which adds Pessoa's
  "Autopsicografia" and opens it verse by verse, so a newcomer feels the core interaction within one tap. In
  landscape the steps and the actions sit side by side. There is no modal tour: guided tours get swiped past, the
  owner ruled out onboarding screens, and the in-context hints ("Desliza para revelar…") teach the gesture where
  it is used.
- **End hint.** It is now "Fim do texto" / "Fim do poema" for everyone, since every text is the reader's own.
- **Labels (2026-12-03).** The owner asked that his two texts look exactly as if he had uploaded them, so their
  "Escopo inicial" group was removed from his library and from the copies in the repo. Own texts are labelled by
  kind, and the catalogue now says **"Prosa"** (it said "Texto") to match the editor's Tipo control (Poema / Prosa).
- **Why photos are unavailable (2026-12-03).** In a private window the owner saw no photo option, signed out and
  then signed in with a second account. The note used to say "open this page in Claude with your account" whatever
  the cause. It now names the cause the page actually sees: not inside Claude (`viewer`), no account in this view
  (`signedout`), Claude not offered to this account on this page (`claude`), or no image reading (`images`). A
  null `sample` is asked again on the next visit to the editor, so signing in is picked up. Whether claude.ai
  offers `sample` to viewers from other accounts on a public link is the platform's decision, and the docs don't
  say; the `claude` message is what such a viewer sees.
- **Confirmed (2026-12-03): only the owner can use Claude here.** A second personal account saw "inicia sessão"
  while signed in, because the platform gives viewers from other accounts no identity and no Claude. The
  Help Center confirms that Claude-powered parts of a shared artifact don't work for anyone outside the owner's
  organization (on individual plans, anyone but the owner), invited Editors included. The note now says this in
  one honest message, with a workaround: transcribe the photos in a Claude chat and paste the text. Without Claude,
  "Colar texto" no longer promises automatic organisation: it says that each line is a verse and a blank line
  separates stanzas.
- **Photos for everyone else, via a Claude chat (2026-12-03).** The owner pointed out that explaining a feature
  readers will never see only confuses them. For them, "Fotografias" is replaced by "Transcrever fotografias no
  Claude". One tap copies the app's transcription rules (`CHAT_PROMPT`: title apart, text in one code block,
  verses one per line, a blank line between stanzas) and opens a new Claude chat. They attach the photos, send,
  and paste the reply into "Colar texto". A prefilled chat link was considered and rejected: it is only documented
  for the desktop app (`claude://claude.ai/new?q=`), and the web form reportedly stopped working. A button relying
  on it would be a faux affordance. The first-visit step 1 says "Cola o texto (ou transcreve fotografias com a
  ajuda do Claude)" for these readers.
- **The chat link prefills (2026-12-03).** The owner tested `https://claude.ai/new?q=…` on Android: it opened the
  Claude app with the text in the message box, not sent, under a red "Use caution before sending" banner. The
  option now opens that link with the instructions (a link of about 1,700 characters), so the reader only attaches
  the photos and sends. The banner is deliberately not explained: people can read it, and the prompt, for themselves. The clipboard copy stays as a safety net, because the
  parameter is undocumented outside the desktop app.
- **Back from the chat, ready to save (2026-12-03).** The owner wanted Claude to answer with a link back to the
  app carrying the text, title and kind. Artifact pages receive only a plain `#name`, never a query string or
  data in the hash: the platform docs say so, and the owner's phone test with a diagnostic page confirmed it
  (`?q=` and `#titulo=Ola` arrived empty, `#ola` arrived). So the chat answers with one code block in a fixed format (`TÍTULO:`, `TIPO:`,
  `---`, text). When the chat link is tapped, the app is already waiting in the paste box. Pasting the block opens
  the review with everything filled in, and the reader only taps "Guardar". An ordinary paste works as before.

## Reordering the list and cropping photos (2026-12-09)

- **Reordering.** Press and hold a text in the catalogue (420 ms, before the browser's own long press at
  ~500 ms) until it lifts, move it, let go. A quick tap still opens it, and a quick drag still scrolls the list
  (any movement over 10 px before the lift cancels it). Near the list's top or bottom edge the list scrolls by
  itself, so a text can travel the whole list. A mouse drags directly (6 px), Alt+↑/↓ moves the focused text,
  and Escape puts a dragged text back. No grip handles: every row would carry one for something done rarely,
  and the long press is the platform's own convention for lists. The order is `Store.order` (ids), synced with
  the rest of the state to `data/users/<uid>/state`. Texts not in it (new ones, ones from another device) follow
  at the end, oldest first, and ids not shown are kept so that another device's texts keep their places.
- **Cropping.** The phone's camera owns its "retry / OK" screen, so the page cannot put anything there (the
  owner asked for it there, 2026-12-09). An in-page camera (`getUserMedia`) was offered and declined: it needs
  a new permission, may not work in every version of the mobile app, and gives worse photos for small print.
  So as soon as the camera's OK hands back one photo, the app opens it with the crop frame on it, "Tirar outra"
  (the next photo replaces this page), "Página inteira" and "Usar". Back or ‹ there drops the new photo, as the
  camera's own cancel would. Several photos chosen at once go to the pages, where tapping a page crops it
  (layer `edcrop`; Back leaves the page as it was). Corners and sides resize (26 px reach for fingers), inside
  moves, the dimmed part draws a new crop. The crop is kept as fractions of the upright photo, and the cropped
  part is what is sent to Claude and shown in the review. Opened from the options, the cropper takes the pages'
  place in history, so Back returns to the options exactly. In short landscape the photo sits beside the buttons.

## Effort, turning photos, the reader's own instructions (2026-12-10)

- **Effort "high"** on photo reading (owner's request). Still no model named: `modelTier` "complex" where
  offered, else "default". Pastes keep the platform's default effort.
- **Turning is the app's job, not the reader's.** The owner's photos reached Claude sideways, and the notes came
  back with doubts that confused him. A manual turn button was tried and removed the same day: the owner does
  not want to turn photos by hand, and Claude reads them either way. Photos are sent as taken. Claude answers
  `turn` (degrees clockwise to read each photo upright), and the review shows each page turned that way
  (`uprightView`, `turnBox` for the crop), so the photos beside the text read normally.
- **Fewer, better notes.** The prompt now says photos may be sideways, that a paragraph starts only with an
  indent or extra space, that a cropped page may start or end mid-page, and to write notes only for something the
  reader should really check, in European Portuguese addressing them as "tu".
- **The reader's own instructions** (Preferências → Fotografias → Instruções para o Claude), e.g. "titles in
  all caps: only initial capitals". `Store.photoNotes`, synced per reader. Added to every photo prompt (they win
  over the default rules: the reader's choice) and to the chat prompt for readers without photo reading. Offered
  only from the catalogue's preferences (a global setting; the sheet inside a text is already full). Its own
  layer `notes` above `sheet`: Back, ‹ and Escape return to the sheet. Saved as typed, no Save button.

## 《 》: the previous and next text (2026-12-17)

The owner memorizes several contemplations back to back and had to go back to the list for each. At the ends of
the memorizing bar, outside the step arrows, 《 and 》 open the previous / next text in the list's order (the
reader's arrangement), like a CD player's skip buttons. Quieter than the step arrows (`--faint`), disabled and
faded at the ends of the list, absent when there is only one text. A text resumes where it was left; one already
finished starts again, like a new track. Skipping replaces the text on the same layer (`c`): Back still goes to
the list in one step instead of walking back through every text visited. On wide screens they sit in the bottom
corners. At 360 px "Recomeçar?" still fits between the step arrows (tested).

## One library per account on a shared browser (2026-12-20)

What happened: in one Chrome profile the owner signed out and signed in as one of his Viewer accounts, and the
Viewer saw the owner's whole library. The app's copy lived in the browser (the artifact's own sandbox address, so
clearing claude.ai's data did not remove it) and was never tied to an account. Worse, had the Viewer added texts,
the owner's next sync there would have sent them into his private library. Separately, an old text whose deletion
(2026-12-09) never reached the store came back on a browser that downloaded the library afresh.

Fix: `Who` asks the platform who is signed in before the first screen, and every copy is kept under that account
(`…@<uid>`). Another account sees only its own library; the previous one waits for its owner (owner's choice (a)).
Browser encryption per account was considered and left out: nothing secret is known to the page to make a key from,
and the owner does not need it. Unmarked copies from before the fix are adopted only by the owner (no real Viewers
existed yet, owner's choice). Library pushes are retried until confirmed, and one failure no longer stops the rest.

Follow-up (owner's test, 2026-12-20): signing in as the owner on a browser he had never used showed the
first-visit screen for a split second before his library arrived from the store. Now, while an account's library
is still coming from the store and nothing is local yet, the list stays blank; the first-visit screen appears only
once it is certain there are no texts (or after 5 s, if the store never answers). Viewers, who have no store, see
it at once.

## Notes on each text (2026-12-22, from an interview with the owner)

- **What:** a summary of the contemplation's purpose and the object of the meditation (`text.notes`, plain text).
  Not verbatim, unlike the text: the only thing Claude writes in its own words.
- **Where:** a button beside Preferências on the text. One field, always editable, saved as typed (owner's choice
  over a read view with "Editar"). Never shown while memorizing.
- **From photos:** reading a new text also fills the notes, shown in the review. By default only from what the
  pages say, empty otherwise; the owner's "Instruções para o Claude" win over that and decide what goes where. So
  the cropper now says "só o que o Claude deve ler": the explanation around the text must stay in the photo.
- **For a text already there:** "Ler das fotografias" on the notes screen, through the same pages and cropping
  screens. The result **replaces** the notes (owner's choice; the pages screen says so), the text is never touched,
  and if the pages say nothing the old notes stay. A new text in progress waits meanwhile. Hidden where the page
  cannot read photos; the chat route's reply carries a `NOTAS:` field instead.
- **Travel with the text:** exports, shared links and files. Different notes make a text "Diferente do teu", and the
  comparison shows them. Files from before notes existed say nothing about them: no difference, nothing erased.
- `npm run check` runs the suites side by side (`tools/check-all.js`): about 60 s, the same checks as one after another.

**Also while reading (2026-12-26, owner's request).** "Ler" has the same 《 》 in the same place, so they do not move
when switching modes. The next text opens at its top and stays in "Ler". No memorizing position changes there: a
finished text starts again only when skipped to while memorizing. In landscape the buttons take the bottom corners
and the text keeps clear of them.
