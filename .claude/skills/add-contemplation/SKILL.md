---
name: add-contemplation
description: Add a new contemplation (or any text) to the owner's library in the Contemplações artifact from photographs of book pages. Use when the owner sends photos of a text to memorize, or asks to add, fix or retitle one of his texts.
---

> Since 2026-12-01 the app has **no built-in texts**. The owner's texts live in his private library in the
> artifact store, so adding one means writing a document there. It doesn't mean editing `app/index.html` or
> republishing.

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

## 2. Write it into the owner's library

Build the document by program (never retype the text after transcribing it):

```json
{
  "id": "kebab-case-ascii-id",
  "title": "Título em português",
  "author": "",
  "kind": "prose",
  "paragraphs": ["…", "…"],
  "notes": "",
  "createdAt": 1796100000000,
  "updatedAt": 1796100000000
}
```

- `id`: stable forever, since saved positions are keyed by it.
- `title`: the owner's title if they gave one; otherwise the book's section title.
- `group`: leave it out. The owner wants his texts to look exactly like ones he uploaded, labelled "Prosa" or
  "Poema" by kind. Only add a group if he asks for one.
- `kind`: `"poem"` if each verse should be its own line, in which case use `"\n"` between verses.
- `paragraphs`: one string per printed paragraph or stanza.
- `notes`: the text's notes, not verbatim: a short summary, in European Portuguese, of the purpose of the
  contemplation and the object of the meditation, only from what the pages say; `""` if they don't. The owner's own
  instructions (`photoNotes` in `data/users/me/state`) win. Never overwrite notes that are already there unasked.
- `createdAt`: sets the order in the catalogue (book order).

1. `ArtifactData` `action: "list"`, `collection: "data/users/me/library/texts"` to see what's there. It must
   not already hold the id, unless you are fixing that text.
2. `ArtifactData` `action: "set"`, same collection, `doc_id` = the id, `file_path` = the JSON file. To fix an
   existing text, pass its `if_version`, and tell the owner that saved positions after the change may shift.
3. Read it back with `get`. Compare `paragraphs` with your file, byte for byte (a hash is fine).
4. Save the same JSON as `sources/<id>/text.json`, beside the photos.

Save the photos to `sources/<id>/` (`1-page-NN.jpg`, `2-…`) and write `sources/<id>/NOTES.md`: pages, the start and
end words, rejoined words, any doubtful readings, and the date.

## 3. Validate

To see how the new text reveals, add it temporarily to `tools/fixtures/contemplations.json` (the tests seed it
as a reader's own text). Then:

```bash
npm run check:text          # must say the new text rebuilds exactly in every mode, at all sizes
npm run check:geometry      # no clipping or collisions for any unit
SIZES=360x640,844x390 STEPS=0,3,12 npm run shots
```

Read the grouping that `check:text` prints. Make sure no group reads oddly and nothing long gets grouped. Keeping
it in the fixture is fine: the fixture mirrors the owner's library.

## 4. Commit, push, report

1. No republish is needed, because the app reads the text from his library. He sees it the next time he opens
   the app.
2. `git add -A && git commit` (message: "Add contemplation: <title>"), then `git push`.
3. Tell the owner in a few lines: the title, the page range, the rejoined words, and any doubtful readings.
