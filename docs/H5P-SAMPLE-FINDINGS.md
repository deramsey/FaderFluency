# H5P findings from the college's sample packages

Inspected 2026-12-14 from `Sample H5Ps/` (8 `.h5p` files, each with a "conversion report" text file). These findings **supersede the "template approach" and several gaps in `H5P-NOTES.md`**. Read that file for the spec background; read this one for what the real host accepts.

The packages look machine-generated (the reports say "Source: ...pptx / ...docx / ..._sco.zip"). The reports' next steps say to upload to **H5P.com** and add the item to Canvas through its LTI integration.

## 1. The packages carry no libraries

Every package contains only `h5p.json` and `content/` (`content.json`, plus media). There are **no library folders**, and the zip has no directory entries. The host already has the libraries and accepts these packages. This closes the biggest gap in `H5P-NOTES.md` and removes the need to bundle library files, worry about their licences, or ship a template package.

Consequences:
- The exporter writes `h5p.json` and `content/content.json`, and nothing else for text-only lessons. No `library.json`, no `semantics.json`.
- Compatibility depends on the **host's installed library versions** (table in section 3). Re-check them if the host is upgraded.
- This only works on hosts that already have these libraries. H5P.com does. The success criterion "H5P imports without errors on the pilot host" tests exactly this.

## 2. `h5p.json` as the host accepts it (copy this shape)

```json
{
 "title": "...",
 "language": "en",
 "mainLibrary": "H5P.CoursePresentation",
 "embedTypes": ["iframe"],
 "license": "U",
 "defaultLanguage": "en",
 "preloadedDependencies": [
  { "machineName": "H5P.CoursePresentation", "majorVersion": 1, "minorVersion": 27 }
 ]
}
```

- Version numbers are **integers**. `embedTypes` is `["iframe"]`. `license` is `"U"`. `defaultLanguage` is present. There is no `authors`, `changes` or `editorDependencies`.
- `preloadedDependencies` lists the main library **and every library named anywhere in `content.json`**, including nested content. The Course Presentation sample lists CoursePresentation, AdvancedText, MultiChoice and TrueFalse, which is exactly what its content uses.

## 3. Library versions on the host (from the samples)

| Library | Version | Seen in |
| --- | --- | --- |
| H5P.CoursePresentation | 1.27 | PowerPoint template |
| H5P.InteractiveBook | 1.15 | most samples |
| H5P.Column | 1.22 | books |
| H5P.AdvancedText | 1.1 | all |
| H5P.Text | 1.1 | Dental Radiology |
| H5P.MultiChoice | 1.16 | several |
| H5P.TrueFalse | 1.8 | several |
| H5P.Blanks | 1.14 | Word template |
| H5P.DragText | 1.10 | Word template |
| H5P.QuestionSet | 1.21 | Word template, succedingonline |
| H5P.DragQuestion | 1.15 | skull |
| H5P.Table | 1.2 | Word template |
| H5P.Image, H5P.Video | 1.1, 1.6 | books |
| H5P.ImageHotspots, ImageSlider, ImageSlide | 1.11, 1.1, 1.1 | Dental Radiology |

These are the versions the converter targeted, so they are known to import. Other versions may or may not be installed.

## 4. `content.json` shapes seen

**Every nested content item uses the same wrapper:**

```json
{
  "library": "H5P.AdvancedText 1.1",
  "params": { "text": "<h2>...</h2>" },
  "subContentId": "<uuid>",
  "metadata": { "contentType": "Text", "license": "U", "title": "Title", "authors": [], "changes": [] }
}
```

Each item needs a fresh UUID (`crypto.randomUUID()`). `metadata.contentType` is the human name ("Text", "Multiple Choice", "True/False Question").

**Course Presentation** (`H5P.CoursePresentation 1.27`):
- Top level keys: `presentation`, `override`, `l10n`.
- `presentation.slides[]`, each `{ elements: [...], keywords: [{ "main": "<slide title>" }], slideBackgroundSelector: {} }`.
- Each element: `{ x, y, width, height, action: <wrapper>, alwaysDisplayComments: false, backgroundOpacity: 0, displayAsButton: false, buttonSize: "big", goToSlideType: "specified", invisible: false, solution: "" }`. Positions are percentages of the slide.
- Layout the converter used: title at `x 3.75, y 4, w 67.5, h 16.67`; body at `x 3.75, y 23.33, w 67.5, h 66`; a question at `x 5, y 18, w 90, h 78`.
- `presentation` also holds `keywordListEnabled`, `keywordListAlwaysShow`, `keywordListAutoHide`, `keywordListOpacity`, `globalBackgroundSelector`.
- A note is a small element with `displayAsButton: true`, `buttonSize: "small"` and a `title`.
- `override` and `l10n` are filled with full default text. **Copy these blocks verbatim from a sample** rather than writing them.

**Fill in the Blanks** (`H5P.Blanks 1.14`):
- Params: `text` (instruction), `questions` (array of HTML strings), `overallFeedback`, `behaviour`, many label strings, `confirmCheck`, `confirmRetry`, `media`.
- A blank is marked with asterisks and alternatives are separated by `/`: `<p>The *cell membrane/plasma membrane/membrane* controls...</p>`. This matches our `@check answer a || b` model directly.
- `behaviour` includes `caseSensitive`, `acceptSpellingErrors`, `autoCheck`, `enableRetry`, `enableSolutionsButton`, `showSolutionsRequiresInput`. Our `@case` maps to `caseSensitive`.
- One sample has no space after the closing asterisk (`...membrane*controls`). It is probably a source quirk, and our output must add the space.

**Multiple Choice** (`1.16`): `question`, `answers[{ text, correct, tipsAndFeedback }]`, `behaviour` (`type` single or multi, `randomAnswers`, and more), `UI`.
**True/False** (`1.8`): `question`, `correct` (the string `"true"` or `"false"`), `behaviour`, `l10n`.
**Drag the Words** (`H5P.DragText 1.10`): `taskDescription`, `textField` (text with `*answer*` markers), `behaviour`.
**Question Set** (`1.21`): `introPage`, `progressType`, `passPercentage`, `questions[]` (each a wrapper), `texts`.
**Interactive Book** (`1.15`) and **Column** (`1.22`): books made of Column pages. Used heavily in the samples.

All `l10n`, `UI` and label strings are defaults. **Capture one default block per library into a fixtures file** and generate from that. Do not type them by hand.

## 5. Still missing from the samples

| Needed for Fader Fluency | In the samples? | Next step |
| --- | --- | --- |
| Sort the Paragraphs (put steps in order) | **No** | Need a sample export, or read the `h5p-sort-paragraphs` `semantics.json` |
| Mark the Words (find the mistake) | **No** | Need a sample export, or read `h5p-mark-the-words` `semantics.json` |
| Essay (self-explanation) | **No** | Need a sample export, or read `h5p-essay` `semantics.json` |
| Fill in the Blanks **inside Course Presentation** | Only inside Interactive Book and Question Set | Same wrapper; confirm by importing one |
| Code in steps (monospace) | No | Use `<pre><code>` inside AdvancedText HTML; confirm it renders |

Drag the Words and Drag Question are present but are **not** the types the MVP document chose. The converter itself swapped "Ordering" for Drag the Words and flagged it as a compromise. Sort the Paragraphs is the better fit for our put-in-order rung, and we need to confirm the host has it.

## 6. Scoring and Canvas

From the conversion reports (these matter for the SCORM versus H5P decision):
- H5P.com sends Canvas a **percentage**, which Canvas scales to the assignment's points. Per-question weights are not kept.
- The LTI setting "Send scores to the LMS" **may default to off** and must be switched on per item.
- Scores reach the gradebook only when the item is added as an **Assignment with submission type External Tool**, not through the editor's Apps button.
- An Interactive Book sends its grade when the student opens "Summary & submit" and clicks Submit Report. A Course Presentation or Question Set sends it when the student reaches the summary page.
- Content with no scored questions sends nothing and should be added as an ungraded item.

If the pilot uses H5P.com with Canvas, then **H5P delivers gradebook scores through LTI**, and the export screen must show these setup steps. This challenges the earlier assumption that SCORM is the grade route, so it needs a decision (question 2 below).

## 7. Updated plan for the exporter

- `buildH5pPackage(lesson, rung)` writes `h5p.json` (section 2) and `content/content.json`. Media only if lessons contain images, which the MVP does not.
- Keep the pure mapping function `mapRungToContent` separate and golden-tested. Add a **captured defaults file** per library (MultiChoice, Blanks, and so on) so labels match the host.
- Validate before download: `preloadedDependencies` equals the set of libraries found by walking `content.json` for `library` strings; every `subContentId` is unique; no `.html` files; all JSON parses.
- **Reuse the converter if we may.** Whatever produced these files already solves the wrapper, the defaults and the `h5p.json` shape. That is the biggest time saver available.

## 8. The converter is H5P Studio (your own tool), and it has a real host export

The sample packages came from **H5P Studio v1.1.0**, a Python tool in `D:\OneDrive\OneDrive - Cleveland Community College\Claude Cowork\Outputs\General\H5PStudio` (source in `h5pstudio/`, notes in `SESSION-CONTEXT.md` and `README.txt`). It converts SoftChalk, Word and PowerPoint to `.h5p` for CCC's H5P.com. It is Python, so we cannot import it into the browser app, but its **data and logic are reusable by porting**.

Its folder also holds `library_cache/educational-pedagogy-....h5p`, **a full export from CCC's H5P.com with 1,004 files and the real library folders**. Findings from it:

- **Library folders are named `machineName-major.minor`**, for example `H5P.Blanks-1.14`. This settles the naming question from `H5P-NOTES.md`. A host export includes libraries; the converter's content-only packages leave them out and H5P.com accepts both.
- `library.json` examples: Blanks 1.14 patch 37, Column 1.22 patch 0, InteractiveBook 1.15 patch 1, all with `coreApi` 1.28. Content pins major.minor, so patch drift is fine.
- The host's own `h5p.json` has the same keys as the converter output, but `embedTypes` is `["div"]` there, and `["iframe"]` in the converter's output. Both are accepted.
- This export does **not** contain Course Presentation, Essay, Mark the Words or Sort the Paragraphs.

### Which content types CCC's H5P.com offers

The Column library's semantics list the content versions the host supports. From the reference export:

| Needed for Fader Fluency | On the host? | Version |
| --- | --- | --- |
| Course Presentation (container) | Yes | 1.27 |
| Fill in the Blanks | Yes | 1.14 |
| Mark the Words (find the mistake) | Yes | 1.11 |
| Essay (self-explanation) | Yes | 1.5 |
| Drag the Words | Yes | 1.10 |
| Summary, Single Choice Set, Dialog Cards, Accordion | Yes | 1.10, 1.11, 1.9, 1.0 |
| **Sort the Paragraphs (put in order)** | **Not in the list** | unknown |

So Sort the Paragraphs may not be installed at CCC. The converter used Drag the Words for ordering and flagged it as a compromise. Decide the order-rung type after confirming this in H5P.com's "Add content" list.

### What we can reuse from H5P Studio

- **`h5pstudio/semantics_defaults.json`**: a snapshot of default parameter blocks for 27 libraries, including CoursePresentation, Essay, MarkTheWords, Blanks, MultiChoice, DragText, Summary. This is the "captured defaults" file we planned. Caveat: some of these came from older mirror copies of the libraries (Course Presentation from mirror 1.22, not host 1.27).
- **`h5p_writer.py`**: how the wrapper, `subContentId` (`uuid4`) and `metadata` are built, and `course()` builds a Course Presentation with element positions. Its `CP_OK` list names the libraries a Course Presentation may hold.
- **`libcache.py`**: reads library versions from any `.h5p` in `library_cache/`. The same idea suits our exporter: ship the version table as data and let an uploaded reference export override it.
- **Question markup** (`[MC]`, `[FILL]`, `[BLANK]`, `[ORDER]`...): shows the conventions you already teach. Our `@check answer a || b` mirrors its `BLANK: nucleus | Nucleus`.

### Cautions from H5P Studio's own notes

- **Course Presentation output has not been uploaded to H5P.com.** `SESSION-CONTEXT.md` says it was tested in a standalone renderer against mirror 1.22 libraries, not the host's 1.27. Our Course Presentation export carries the same risk, and an upload test is the first thing to do.
- **Essay adds to the maximum score**, and H5P cannot hand-grade it. H5P Studio therefore turns essays into plain text prompts. For our self-explanation prompts, use a text prompt with a model answer, not Essay, so the lesson's score is not distorted.
- **Practice questions still count toward the grade** in H5P. Our fading rungs are practice, so decide whether any H5P score should be sent to Canvas at all.
- **H5P has no per-question weights.** H5P.com sends Canvas a percentage.
- **AdvancedText keeps only** `strong, em, del, a, ul, ol, h2, h3, hr, pre, code` (plus `p, br, li`). Use `pre` and `code` for step code, and expect other tags to be stripped.
- A reference export is needed for any library whose version or semantics changes. The converter's recovery path is "export an item from H5P.com, add it as a reference, convert again".

## 9. Decisions and answers (from Derek, 2026-12-14)

| Question | Answer | Effect on the plan |
| --- | --- | --- |
| SCORM or H5P for Canvas? | **Canvas plays SCORM natively.** (My earlier doubt was wrong and is withdrawn.) | **Keep both.** Phase 6 (SCORM 1.2) stays as in the MVP document. H5P (through H5P.com and LTI) is the second route, not a replacement. |
| Is Sort the Paragraphs on the host? | **Yes.** It did not appear in the Column library's allowed list, so that list is **not** a complete inventory of installed types. | Use Sort the Paragraphs for the put-in-order rung, as the MVP document says. Still capture its real version and semantics from an export before writing code (see below). |
| Does Course Presentation work on H5P.com? | **Yes, it has been tested before.** This overrides the caution in `SESSION-CONTEXT.md`, which said it had not been uploaded. | Course Presentation is the container, as the MVP document says. No separate upload spike needed for the container. |
| Reference export with the missing types | Agreed ("sounds good"). | See "Next step" below. |

### What this changes in the earlier sections

- Section 8's caution "Course Presentation output has not been uploaded" is **resolved** by the answer above. Our export should still follow H5P Studio's Course Presentation layout, since that is the output known to work.
- Section 8's table row for Sort the Paragraphs now reads: **present on host, version unknown**.
- Section 6 (scoring) still applies: H5P.com sends Canvas a percentage through LTI, and practice questions still count. SCORM remains the route when a lesson wants completion and score reported by Fader Fluency's own rules (score from auto-checked steps only, completion by visiting every step).

### Next step: one reference export

A single export from H5P.com, from one Course Presentation that contains **a Sort the Paragraphs slide, a Mark the Words slide, a Fill in the Blanks slide and an Essay slide** (and, if convenient, a Drag and Drop and an Image Hotspots for H5P Studio). It will give us:

- the exact version and `library.json` of Sort the Paragraphs, Mark the Words, Essay and Course Presentation 1.27,
- each library's real `semantics.json` and the real `content.json` shape for each,
- confirmation that Fill in the Blanks nests inside Course Presentation.

Then the exporter's captured-defaults file can be built from real host data instead of older mirror copies. Until that arrives, Phase 7 stays blocked on these three types only; Phases 2 to 6 do not depend on it.

### Later answers (Derek, 2026-12-14)

| Question | Answer | Effect on the plan |
| --- | --- | --- |
| Should H5P send scores to Canvas? | **Yes, but only when the instructor chooses graded.** | The H5P export gets an instructor setting `graded` (default **off**). See below. |
| Essay for self-explanation? | **Plain text prompt with a model answer is acceptable.** | Do not use H5P Essay. Self-explanation becomes a text prompt plus a revealed model answer inside AdvancedText, as H5P Studio does for essays. |

### Design: the `graded` export setting

- **Off (default):** the export report says to add the item to Canvas as an **ungraded** H5P item. Auto-checked steps still work as practice, but nothing reaches the gradebook.
- **On:** the report gives the grade route from H5P Studio's reports: in H5P.com set "Send scores to the LMS" (first, last or best attempt), then in Canvas add it as an **Assignment with submission type External Tool**, not through the editor's Apps button. A Course Presentation sends its grade when the student reaches the summary slide.
- **What counts toward the score:** only auto-checked steps (Fill in the Blanks, and the order and mistake rungs). Self-explanation prompts and unchecked steps contribute no points. This matches the SCORM rule in the MVP document.
- **Per-rung files:** H5P has no support-level control, so each rung is its own `.h5p`. The instructor decides per file whether it is graded. The export screen should say that H5P.com sends Canvas a percentage per item, and that point weights are not kept.
- **Report text:** reuse H5P Studio's "Next steps" wording (`h5pstudio/convert.py`), changed to match our lesson names and the `graded` choice.

No open questions remain on this topic. Phase 7 stays blocked only on the reference export described above.
