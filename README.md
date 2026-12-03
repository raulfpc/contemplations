# Contemplações

A quiet, mobile-first companion for memorizing Buddhist meditation contemplations word for word.

The whole text sits on one continuous horizontal line. You recite the next word in your mind, swipe (or tap an
arrow, or press →), and only then does it appear: large, bold and centred, while earlier words drift left and
fade. It is the digital version of covering a book with your hand and uncovering one word at a time.

**Open it:** https://claude.ai/artifact/PDXtrAH1Bn8z3TXtqrvWWG (a Claude Artifact, used from the Claude mobile app)

## Features

- **Memorizar:** word-by-word or smart grouping ("o óleo", "uma lamparina", "a nossa mente"). The grouping adapts
  to the screen, so landscape shows longer units in bigger type.
- **Ler:** the full text, for calm reading.
- **Your own texts:** tap + to add a poem, a prayer or any text, from photographs (Claude transcribes them word for
  word) or pasted text. You review it before saving. Poems can be revealed verse by verse or stanza by stanza.
- **Continuity:** reopens where you left off. Restarting takes two taps.
- **Appearance:** light and dark themes. The screen stays awake while memorizing. No progress bars, scores or
  streaks.

## Contemplations

The app ships with no texts: everyone builds their own library. The owner's contemplations live in his private
library, and exact copies are kept here:

| Title | Source |
|---|---|
| Os perigos dos renascimentos inferiores | `sources/perigos-renascimentos-inferiores/` |
| Meditação sobre buscar refúgio | `sources/buscar-refugio/` |

## Working on it

The app is one file, `app/index.html`, published as a Claude Artifact. The checks use Playwright with Chromium
(pre-installed in Claude Code cloud sessions):

```bash
npm run check     # transcription integrity, interactions, per-unit geometry at 12 screen sizes
npm run shots     # screenshots + contact sheets in out/shots/
npm run preview   # writes out/preview.html (the page wrapped as the Artifact publisher does)
```

See `CLAUDE.md` for the full workflow (adding contemplations, publishing, validation), `docs/DESIGN.md` for the
design rationale, and `docs/BRIEF.md` for the original request.
