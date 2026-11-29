---
name: add-contemplation
description: Add a new contemplation to the Contemplações artifact from photographs of book pages. Use when the owner sends photos of a meditation text to memorize, or asks to add, fix or retitle a contemplation.
---

# Add a contemplation from photographs

The owner photographs pages of their meditation book and wants each contemplation added to the existing
catalogue, at the same artifact URL. Accuracy matters more than anything else: they will memorize this text word
for word.

## 1. Transcribe verbatim

1. Work out the page order. The owner usually says which photo comes first. Otherwise use the page numbers and
   the sentence that runs across the break.
2. Find where the contemplation starts and ends. It is normally the italic block after an introductory line like
   "Contemplamos, como segue:". If the start or end is ambiguous, ask.
3. Transcribe exactly:
   - Keep every word, accent, cedilla, capital letter and punctuation mark, including typographic quotes
     `“ ”`, en dash `–`, parentheses and the order of `?”.`
   - **Rejoin** words split by a line-end hyphen (`ou-` / `tro` → `outro`). Keep real hyphens that belong to the
     word (e.g. `bem-estar`, or `-se` / `-lo` enclitics). If unsure, zoom in and check whether the hyphen falls at
     the end of a printed line.
   - **Exclude** page numbers, running headers (e.g. `MEDITAÇÃO DE UMA PESSOA DE ESCOPO INICIAL`), section
     headings (e.g. `A MEDITAÇÃO PROPRIAMENTE DITA`) and the introductory line.
   - **Paragraphs:** a new paragraph starts at a first-line indent, not at a page break.
   - Do not correct apparent typos or modernize spelling. If something looks like a printing error, keep it as
     printed and tell the owner.
4. Cross-check: read your transcription against each photo line by line, a second time, with the image zoomed
   in. Count the sentences per page.

## 2. Add it to the data

In `app/index.html`, append to the `CONTEMPLATIONS` array:

```js
{
  id: "kebab-case-ascii-id",      // stable forever; saved positions are keyed by it
  title: "Título em português",    // the owner's title if they gave one; otherwise the book's section title
  group: "Escopo inicial",         // optional eyebrow in the catalogue (e.g. from the running header); omit if unknown
  paragraphs: [ "…", "…" ]         // one string per printed paragraph, single spaces, no line breaks
}
```

Keep catalogue order meaningful (book order). Don't touch the existing entries. If you must fix an existing text,
note that saved positions after the change may shift.

Save the photos to `sources/<id>/` (`1-page-NN.jpg`, `2-…`) and write `sources/<id>/NOTES.md`: pages, the start and
end words, rejoined words, any doubtful readings, and the date.

## 3. Validate

Follow the `visual-qa` skill. At a minimum:

```bash
npm run check:text          # must say the new contemplation rebuilds exactly, in both modes, at all sizes
npm run check               # everything
SIZES=360x640,844x390 STEPS=0,3,12 npm run shots
```

Read the grouping that `check:text` prints for the new text. Make sure no group reads oddly and nothing long
gets grouped. The `LEADS` set in `TextModel` can be extended for new connectors, but keep it conservative. Then
look at the screenshots.

## 4. Publish, commit, push

1. `Artifact` `action: "read"` on the artifact URL (see CLAUDE.md), then publish `app/index.html` with that `url`.
   Omit `capabilities` and `icon`.
2. `git add -A && git commit` (message: "Add contemplation: <title>"), then `git push`.
3. Tell the owner in a few lines: the title, the page range, the rejoined words, and any doubtful readings.
