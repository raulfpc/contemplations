# Original brief (verbatim)

The owner's request that started the project, 2026-11-29. It came with three images: the two book photographs
now in `sources/perigos-renascimentos-inferiores/`, and the mockup in `docs/mockup.jpg`.

---

Build me a polished, mobile-first, interactive Claude Artifact web application for memorizing Buddhist meditation contemplations word for word.

The application should be called Contemplations and should become a small personal library of contemplations that I can regularly revisit through the native Claude mobile app.

I have attached two photographs containing the first contemplation, together with a visual mockup that illustrates the intended memorization experience and aesthetic direction.

1. Content and textual accuracy

Transcribe the contemplation from the two photographs verbatim, preserving every word, accent, punctuation mark and original Portuguese expression. Do not summarize, translate, modernize, correct or paraphrase anything.

The photograph containing page 70 comes first, and the other photograph continues the same contemplation.

The contemplation begins with “Quando o óleo de uma lamparina…” and ends with “…o alimento de seres humanos?”.

Exclude page numbers, running headers, section headings and introductory instructions. Rejoin words that were hyphenated solely because of printed line breaks.

Cross-check your transcription against both photographs before proceeding.

2. Catalogue

Create a minimal, elegant catalogue of contemplations.

For now, it will contain only one entry, provisionally titled “Os perigos dos renascimentos inferiores”.

However, structure the underlying data so that additional contemplations can easily be introduced in the future without changing the application's architecture.

Selecting a contemplation should open it directly.

3. Memorization mode — the core experience

This is the most important feature of the entire application.

When memorizing a contemplation, I mentally recite each upcoming word before revealing it to verify that I remembered it correctly. I currently achieve this with a physical book by covering the text with my hand and progressively uncovering each word.

I want a digital equivalent of that experience.

Imagine the entire contemplation arranged along one continuous horizontal line, moving through a viewport:

- Large, bold, exceptionally legible typography. No special or decorative fonts are necessary.
- The currently revealed word or group of words is horizontally and vertically centered within the memorization area.
- Previously revealed words gently fade away towards the left edge.
- Upcoming words enter from the right as I deliberately advance through the contemplation.
- Unrevealed words must remain completely concealed until I explicitly advance. I must not accidentally see the next word in my peripheral vision.
- The transition should be short, smooth and satisfying, but with a relatively narrow fading region.
- Each navigation action should snap the next word into focus rather than requiring precise manual positioning.

Consider that I may use this application as a memorization companion during meditation, with my eyes partially closed. I should be able to briefly peek at the screen and effortlessly recognize the revealed words without having to fully open my eyes or interrupt my concentration.

Make the revealed text as large and legible as reasonably possible.

Do not simply implement a conventional horizontally scrollable text container. Build a deliberate, controlled, word-by-word revelation experience with smooth horizontal transitions.

Support three navigation mechanisms:

- Horizontal touch swipes: swipe left to advance and right to go backwards.
- Discreet left and right navigation arrows near the respective screen edges, with generous touch targets.
- Left and right keyboard arrow keys when using a computer.

One normal gesture or arrow press should advance exactly one revelation unit. Avoid accidental skipping, double advancement or uncontrolled scrolling momentum.

At the beginning of the contemplation, all words should be concealed until I deliberately reveal the first one.

Refer to the attached visual mockup for the general composition of this screen, particularly the central typography, fading previous words, navigation arrows, mode toggle and overall visual simplicity. However, disregard the progress bar and percentage displayed in the mockup.

4. Intelligent word grouping

Although textual accuracy is essential, navigating every grammatical article individually could become tedious.

Implement two selectable revelation settings:

Word by word: reveal literally one word at a time.

Smart grouping: group short Portuguese articles and similar grammatical connectors with the immediately following word when appropriate, so that expressions such as “o óleo”, “uma lamparina” or “a nossa mente” can be revealed as small meaningful units.

Keep this grouping conservative. Never reveal entire sentences or long phrases at once.

Grouping is strictly a presentation mechanism and must never modify the original transcription.

Default to smart grouping, but make switching to strict word-by-word memorization easy.

5. Reading mode

Provide a second mode where the complete contemplation can be read naturally.

This mode should have:

- Conventional vertical scrolling.
- Comfortable, highly legible typography and line spacing.
- Appropriate paragraph formatting.
- Generous but mobile-efficient margins.
- The exact same source text used by memorization mode.

Provide an obvious, elegant toggle between “Memorizar” and “Ler”.

Switching between modes should not lose my memorization position.

6. Continuity and restarting

Provide a discreet, easily accessible way to restart the contemplation from the beginning.

Implement persistence of my current memorization position, selected mode, revelation settings and selected contemplation between sessions using whatever suitable storage mechanisms are available within the Artifact environment.

The application should be designed for frequent daily use, with minimal friction when reopening it.

Do not introduce progress bars, percentages, completion statistics, scores or other unnecessary indicators. This is a meditation companion, not a productivity or gamified learning application.

7. Visual identity and mobile UX

The interface should feel peaceful, contemplative, refined and exceptionally simple.

Take inspiration from premium minimalist reading and meditation applications, as well as the attached visual mockup.

Use:

- Warm, subtle, neutral colours.
- Simple, exceptionally legible typography.
- Generous negative space.
- Extremely restrained animations.
- Light and dark mode support.
- Portuguese interface labels.
- Large, comfortable touch targets.

Avoid decorative Buddhist imagery, unnecessary cards, gradients, gamification, scores, badges, onboarding screens or excessive settings.

The contemplation itself should dominate the experience.

Optimize primarily for portrait-oriented Android and iPhone displays, including relatively narrow screens. Account for mobile safe areas and the embedded Claude Artifact viewport.

However, also fully support landscape orientation. Rotating the phone horizontally should allow the application to take advantage of the additional screen width, potentially displaying significantly larger revelation units. Landscape mode should feel intentionally designed rather than merely being a stretched version of the portrait layout.

Adapt the typography responsively to the available screen dimensions and the length of the current revelation unit. Short words can be displayed particularly large, while longer words and grouped expressions should remain fully readable.

Ensure that the text never collides with the navigation arrows, gets clipped or requires additional scrolling to become fully visible.

The memorization experience should be comfortable to operate with one hand.

8. Technical implementation

Implement this as a fully functional, self-contained interactive Claude Artifact, not a mockup or a design proposal.

Use a simple, maintainable architecture with clear separation between:

- Contemplation source data.
- Text tokenization and intelligent grouping.
- Navigation and memorization state.
- Memorization presentation.
- Reading presentation.
- Catalogue.

Avoid external services, authentication, unnecessary dependencies and network requests.

Keep the implementation extensible so that I can subsequently provide additional photographs of contemplations and have you incorporate them into the existing catalogue.

9. Artifact publishing and browser accessibility

The intended publication and sharing setting for this Artifact is Public, allowing anyone with its published URL to access it.

If your native Artifact tools allow you to publish it and configure its visibility programmatically, do so.

Otherwise, investigate the available publishing workflow and have me perform any indispensable manual publishing or permission-setting action.

Public accessibility is important not only because I want to be able to revisit and share the application easily, but also because it may enable you to access the running application through your own browser automation and testing tools.

For example, explore whether you can open the published Artifact URL using Playwright, Playwright CLI, Chromium or other available browser automation capabilities within your execution environment.

If possible, use a persistent browser session throughout development so that you can repeatedly navigate to the application, interact with it, capture screenshots, inspect its appearance and validate subsequent refinements.

If publishing is not immediately available, explore alternative approaches, such as rendering the application locally within your sandbox, using a local development server or opening a standalone equivalent of the Artifact in a headless browser.

Be resourceful. Do not allow the absence of one particular tool or capability to prematurely terminate your visual validation workflow. Investigate alternative paths to achieve the intended result.

10. Mandatory build → view → refine loop

Do not treat your first implementation as the finished product.

I want you to independently perform several iterations of:

Build → Render → Inspect → Interact → Evaluate → Refine

Act as both the developer and the UX reviewer of your own work.

Use whatever artifact preview, browser automation, sandbox execution, screenshot capture, visual inspection and interaction-testing capabilities are available to you.

Explore your available tools and execution environment proactively. Combine them creatively where necessary to establish a genuine visual feedback loop.

Taking screenshots alone is not sufficient: actually inspect those screenshots visually, evaluate the rendered application against the requirements and the attached mockup, identify shortcomings and refine the implementation accordingly.

In particular, verify:

- Mobile layouts at widths of 360, 390 and 430 pixels.
- Both portrait and landscape orientations.
- Maximum practical legibility, including when briefly glancing at the screen with partially closed eyes.
- Typography, spacing and visual balance.
- Swipe responsiveness and navigation accuracy.
- Whether unrevealed words are genuinely concealed.
- Whether the fading and snapping animations feel natural.
- Whether intelligent grouping preserves every original word.
- Forward and backward navigation.
- Switching between reading and memorization modes.
- Beginning and end-of-contemplation behaviour.
- Restarting and restoring the memorization position.
- Light and dark appearances.
- Exact transcription against the original photographs.

After every meaningful refinement, render and inspect the application again.

The objective is to establish an autonomous feedback loop that allows you to discover and resolve problems before I encounter them myself.

Approach obstacles with a problem-solving mindset. If one method of rendering, inspecting or testing the application is unavailable, actively investigate another.

Apply your own design judgment to resolve minor details without asking me unnecessary questions.

I want the first version I experience to already be the product of several thoughtful design, implementation and validation iterations.

11. Final deliverable

Deliver the finished, working Artifact directly, ready for me to use, publish publicly and regularly revisit through the native Claude mobile app.

I do not want an explanation of how I could build this, nor a preliminary prototype. I want to experience the actual application.

Prioritize exceptional execution of the core memorization interaction over adding more features.

Remember that simplicity is a fundamental requirement. Every interface element should justify its presence.

The ultimate measure of success is whether this application feels more natural, convenient and effective than progressively uncovering words with my hand while reading from a physical book — and whether it becomes an unobtrusive companion to my daily meditation practice.

---

**Follow-up (same day):** the owner was happy with v1 and asked for this repository, `contemplations`, to hold the page
code, the tooling, the method and the skills, so a later session can pick the work up.
