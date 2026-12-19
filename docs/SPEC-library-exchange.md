# Exportar, Importar, Partilhar: spec (agreed with the owner, 2026-12-19; built the same day)

Why: Viewers' texts live only in their browser, so clearing browser data loses them, and nobody can hand texts
to someone else. The owner's library is synced in the artifact's store, but he wants the same actions.

The artifact stays **invitation only**, and every invitee is a **Viewer**. Viewers can read the store but
never write it (platform rule: `view` only widens reads). That decides who can make links.

## The file

One JSON file. The app treats every file the same way: it does not care whether it is a backup or something
passed on by hand.

```json
{ "format": "contemplacoes", "version": 1, "exportedAt": "2026-12-19T…Z",
  "texts": [{ "id", "title", "author", "kind", "paragraphs", "createdAt", "updatedAt" }],
  "order": ["id", …],
  "settings": { "grouping", "poemGrouping", "theme", "mode", "photoNotes", "through": { "id": atom } } }
```

`settings` is present only in files made by **Exportar**. Files made by **Partilhar** carry only `texts`.

## Exportar (Preferências of the catalogue → Biblioteca)

Writes everything that is the reader's: all texts, the order, where they stopped in each text, the reveal
settings, the theme and their instructions for Claude. Saved through the platform's `downloads` capability, which
shows its own confirmation. There is no reminder or "last backup" line.

## Importar (Preferências → Biblioteca, and the first-visit screen)

Pick a file, then a **preview**:
- **New** texts are added at the end of the list.
- **Identical** texts are marked "já tens" and skipped.
- **Different** texts get, per text, "Manter o meu" (pre-selected) or "Usar o recebido", plus
  **"Ver diferenças"**. This opens its own screen (Back returns to the preview). The two versions are side by side
  in landscape and one above the other in portrait. Only differing paragraphs are shown, with changed words
  highlighted.
- If the file has `settings`, a checkbox **"Usar também as preferências, posições e instruções deste ficheiro"**,
  ticked by default.
- Nothing is ever deleted (merge). With the checkbox ticked, settings, instructions and positions come from the
  file.

The first-visit screen (no texts yet, as after clearing browser data) gets a third, quieter button:
**"Restaurar uma cópia ou importar textos"**.

## Partilhar

- **From the catalogue's Preferências:** a compact list of all texts, all ticked, with a checkbox on the left of
  each to leave some out.
- **From a text's own Preferências:** just that text.
- **The owner:** a **link**. The app stores a snapshot of the chosen texts in the store (`shares/…`, readable by
  every invitee, written only by the owner). The link is the artifact's address plus `#` and a short code.
  Tapping it opens the app straight on the import preview. Someone not yet invited lands on the platform's
  access page; once invited, the same link works. The link goes out through the phone's share sheet when the
  frame allows it, or is copied.
- **A Viewer:** the **file** (texts only) **plus a message**, through the phone's share sheet when the frame
  allows it. Example message: "Para juntares estes textos às tuas Contemplações, abre <app>#importar e escolhe
  este ficheiro." `#importar` opens the app on Importar. Otherwise the fallback is to save the file and copy the
  message.
- A Viewer is never offered a link they cannot make.

## Platform finding (2026-12-19): no share sheet from the page

The platform's own guidance says the sandbox **ignores Web Share** (`navigator.share`), and no capability
replaces it. So "a file plus a message through the share sheet" is very likely impossible from inside the
artifact. Possible routes, to be settled by the phone test below:
- An Android `intent:` link that opens the system share sheet with **text only** (no file).
- `wa.me/?text=…`, which opens WhatsApp with the message written in. Is a long message accepted? If so, a Viewer's
  texts could travel **inside the message** (compact), and the receiver pastes it into Importar, the way the
  chat reply is pasted today.
- Copying the message (clipboard writes work after a tap) plus downloading the file, then attaching it by hand.

## Settled by the phone test (2026-12-19)

No share sheet (`navigator.share` does not exist). The owner's link goes out by "Copiar ligação" or "Enviar pelo
WhatsApp" (`wa.me`, tested). A Viewer's Partilhar saves a file with the chosen texts (`downloads`, tested), which they
attach where they like. Texts are never sent inside a message (owner's decision). In the comparison, only a few words
around each difference are shown, so one changed word in a long paragraph is found at once.

## Was to verify on the owner's phone before building ("Teste de partilha", https://claude.ai/artifact/VJmwoBwGinpdcBg3Fa4SBY)

1. Confirm `navigator.share` is ignored (text only, `.json` and `.txt` files). Does the `intent:` link open
   the share sheet? Does `wa.me` open WhatsApp with a short message, and with a ~4000-character one?
2. Do link codes with digits (`#p7k2m9`) arrive, besides plain words like `#importar`?
3. Does the `downloads` capability save the `.json` in his browser? Does copying to the clipboard work?

## Platform facts this rests on

- Only a plain `#name` reaches the page (tested 2026-12-03). Query strings and `#key=value` do not.
- `downloads.save` allows `json` and `txt`. Some Claude Android apps cannot save files (`host_unavailable`), and
  the owner uses Chrome.
- The main artifact's stored `db` rules will need a `shares` rule (read `view`, write `admin`), so the next
  publish must pass `capabilities` explicitly, with `downloads` added.
