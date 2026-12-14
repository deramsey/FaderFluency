# Fader Fluency: MVP

Dec 14, 2026 · @Derek Ramsey

## Overview

Fader Fluency turns one fully worked solution into a ladder of practice sheets, each handing more of the work to the student than the last. The instructor writes the solution once, split into steps, and the tool builds every rung.

**The problem.** Instructors know that moving from "watch me solve it" to "now solve one yourself" is a big jump for novices. Building the in-between versions by hand means copying the example four or five times and deleting different parts each time. Almost nobody does it, so students go straight from a finished example to a blank problem and stall.

**The MVP in one line.** A web app where an instructor builds a worked example in a form-based editor and exports an interactive step-through player that adapts to the student and checks their answers, delivered as a standalone page, a SCORM package or H5P content.

## Why it works

Novices learn faster from solved examples than from solving cold, and fading then moves them toward independent work one step at a time. Six findings from learning research shape the design:

- **Worked-example effect.** Studying a solved problem teaches a novice more than struggling through an equivalent one, because problem solving uses the working memory they need to build understanding (Sweller and Cooper, 1985).
- **Fading.** Gradually removing solution steps works better than jumping from a full example to a full problem (Renkl, Atkinson and colleagues, early 2000s). Backward fading, which blanks the last step first, is the usual starting point because the student always sees how the solution begins.
- **Expertise reversal.** Support that helps novices can slow down learners who already know the material (Kalyuga and colleagues, 2003). The player therefore lets students choose their own support level and offers to adjust it as they succeed or struggle.
- **Self-explanation.** Learners who explain why a step works learn more than those who only read it (Chi and colleagues, 1989). The player prompts for explanations on shown steps.
- **Learning from errors.** Finding and fixing mistakes in flawed worked examples helps learners who already have some skill (Große and Renkl, 2007). The tool adds an optional find-the-mistake rung.
- **Reordering problems.** Putting shuffled steps into the right order can bridge reading a solution and writing one (Parsons and Haden, 2006). It gives the ladder a gentler middle rung.

These references are from memory and have not been checked against the papers. Verify them before quoting them to colleagues.

## Target users and use cases

The primary user is an instructor who teaches step-by-step procedures and has no time to hand-build scaffolded practice. Students are the second audience: they receive the generated pages and never touch the tool. Instructional designers and support staff are a third, because they can build shared libraries of examples for many courses.

The method suits any subject where a solution is a sequence of steps a learner can get right or wrong:

| Subject | Example worked problem | Typical steps |
| --- | --- | --- |
| Web design | Build an accessible contact form | Choose fields, add labels, group with fieldset, add validation attributes, style it |
| JavaScript | Handle a form submit event | Select the form, add a listener, prevent default, read the values, show a message |
| Intro programming | Trace a loop by hand | Set up variables, run iteration 1, run iteration 2, record the final output |
| Accounting | Record a journal entry | Identify accounts, decide debit or credit, balance the entry, post it |
| Statistics | Compute a standard deviation | Find the mean, find deviations, square them, sum, divide, take the root |
| Allied health | Calculate a dosage | Convert units, set up the ratio, solve, check the range |

Open-ended work such as essays, design critiques and discussion prompts is out of scope, because there is no fixed step sequence to fade.

## MVP scope

The MVP covers the full loop from authoring to delivery: an instructor builds a worked example in a form-based editor, and the tool outputs an adaptive, self-checking player in three delivery formats. It runs entirely in the browser and needs no AI service and no LMS connection.

**In scope**

- A form-based editor, built as a web app that runs entirely in the browser, with a live preview of the player
- A plain-text lesson file that instructors download from the editor and open again later
- Five fading strategies: backward, forward, random, chunked and hardest-last
- Two extra rung types: find the mistake, and put the steps in order
- A step-through player with a support-level control and adaptive pacing offers
- Self-explanation prompts on shown steps
- Auto-checked blanks: short answers, patterns, and code or page tests that run in the browser
- A live preview for web design lessons, beside the target result
- Delivery as a standalone HTML player, a SCORM package and H5P content
- Static printable pages for each rung
- Accessible design throughout: keyboard, screen reader, contrast and reduced motion
- Sample lessons in accounting, statistics, equation solving and the scientific method, plus one web design lesson for the code checks

**Out of scope for the MVP**

- Answer-key handouts
- Publishing straight to an LMS through its API
- Instructor dashboards and analytics
- AI that splits a solution into steps or drafts hints
- Recording a solve, or importing steps from slides or textbooks
- DOCX export

This is a much larger scope than a typical first release, so the build is staged (see the build plan). Each stage produces something usable, so the project can stop at any gate with a working tool. The instructor still supplies the steps, because step boundaries are a teaching decision.

## Core user flow

An instructor goes from a finished solution to an exported lesson in one sitting. The ten-minute target applies to building a five-step example in the editor, not to adding checks and code tests.

**Instructor**

1. Open the web app in a browser. There is nothing to install and no account to make.
2. Enter the problem statement and add steps. Each step has a title and the work, plus an optional "why" line, hint and self-explanation prompt.
3. For steps that should be auto-checked, add accepted answers, an expression, keywords, a pattern, or a test for code or page output.
4. Optionally pin a step, rate its difficulty, group steps into chunks, or add a flawed version for the find-the-mistake rung.
5. Pick a fading strategy and the rungs to include, and try the lesson in the live preview.
6. Export a standalone player, a SCORM package or an H5P file, or print the static pages.

**Student**

1. Open the player, which starts at the instructor's chosen support level.
2. Press Next to move through the steps one at a time. Shown steps are read, and may ask the student to explain why the step works.
3. At a student step, type an answer, write code or reorder steps. Where the instructor set a check, the player says whether it is right. Otherwise Check my work reveals the original step.
4. Open the hint if stuck.
5. After two correct steps in a row the player offers less support, and after two misses it offers more. The student accepts or ignores the offer.
6. Move the support-level control at any time. The example re-fades on the spot and the student keeps their place.

## How fading works

At rung r, the tool blanks the first r steps in a blank order, so a solution with N steps yields N + 1 rungs, from fully worked to fully blank. Backward fading is the default, so the blank order runs from the last step to the first. A blank step still shows its title so the student knows what to do.

The editor saves each lesson as a downloadable file in a simple text format, and can open it again later. Instructors never have to see it, but it stays readable and easy to keep in version control. This sample has a self-explanation prompt, checks, a difficulty rating and a flawed version for the find-the-mistake rung:

```text
@title Handle a form submit
@subject JavaScript
@strategy backward
@problem
Show an error message when the email field is empty.

@step Select the form
@why The code needs a reference to the element before it can listen to it.
@explain Why select the form and not the submit button?
@work
const form = document.querySelector('#signup');

@step Listen for submit
@difficulty 2
@work
form.addEventListener('submit', (e) => {

@step Stop the default action
@hint What does the browser do with a form by default?
@check answer e.preventDefault()
@wrong e.stopPropagation();
@wrong-why stopPropagation does not stop the form from submitting.
@work
  e.preventDefault();

@step Check the field
@difficulty 3
@check test emailEmptyShowsError
@work
  if (form.email.value === '') { showError(); }
});
```

For that four-step example, the tool produces five rungs:

| Rung | Step 1 | Step 2 | Step 3 | Step 4 |
| --- | --- | --- | --- | --- |
| 0, fully worked | Shown | Shown | Shown | Shown |
| 1 | Shown | Shown | Shown | Student |
| 2 | Shown | Shown | Student | Student |
| 3 | Shown | Student | Student | Student |
| 4, problem only | Student | Student | Student | Student |

**Fading strategies.** Every strategy is only a blank order, the sequence in which steps go blank. Rung r blanks the first r steps in that order, so all five strategies run through one engine.

| Strategy | Blank order | Good for |
| --- | --- | --- |
| Backward (default) | Last step first | Keeping the start of the solution visible |
| Forward | First step first | Procedures where setup is the hard part |
| Random | A seeded shuffle | Review of familiar material |
| Chunked | Groups of related steps go together | Long examples with natural phases |
| Hardest last | Steps rated easiest go first | Examples where a few steps carry the difficulty |

**Rules for longer or messier examples**

- **Rung cap.** The instructor sets a maximum rung count. When there are more steps than rungs, the number of blanks at rung k is round(k × steps ÷ rungs), so the ladder stays evenly spaced. With chunked fading, each chunk counts as one step.
- **Pinned steps.** A step marked `@pin` is never blanked. This keeps boilerplate, such as an HTML skeleton, from becoming busywork.
- **Seeded randomness.** The random strategy saves its seed in the lesson file, so every export of the same lesson fades the same way.

**Extra rungs.** Two optional rungs can sit between the fully worked rung and the first blank rung.

- **Find the mistake.** Steps that have a flawed version are shown flawed, and the student says what is wrong. Checking reveals the corrected step and the note explaining the flaw.
- **Put the steps in order.** The steps appear shuffled and the student puts them in order using move up and move down buttons, with drag and drop as an extra. Checking reveals the correct order.

## Interactive step-through player

The player lets a student walk through one example a step at a time, choose how much support they get, and receive feedback as they go. It is the main way students use the tool, and the same code runs inside the SCORM package. The static pages remain for printing.

**How it behaves**

- **One step at a time.** The page shows the problem and a progress line such as "Step 2 of 4". Next and Back buttons move through the steps, and the left and right arrow keys do the same.
- **Shown steps** display the work and the "why" line. If the instructor wrote a self-explanation prompt, the student answers it in a text box and then sees a model answer.
- **Student steps** show the step title and a "Your turn" area that fits the step: a text box, a code editor or a reorder list. A Hint button and a Check button sit beside it.
- **Support-level control.** A labelled control runs from "Fully worked" to "Solve it yourself" and sets the rung. Changing it re-fades the example on the spot, so a struggling student can step back up for help without leaving the page.
- **Adaptive pacing.** Two correct steps in a row make the player offer a higher rung, and two misses make it offer a lower one. The offer is a calm, dismissible message with a button, never an automatic jump. A step counts as correct when its check passes or, for unchecked steps, when the student compares with the original and marks "I got it".
- **Place and attempts remembered.** The page keeps the student's position and typed attempts in the browser on that device, with a Start over button. Inside SCORM the LMS keeps the position instead. The player works normally if storage is unavailable, just without memory.
- **Instructor defaults.** The instructor sets the starting rung, whether hints and adaptive offers are on, and whether Check reveals the answer at once or only after the student has made an attempt.

**Checking answers**

| Check type | What the student does | How it is judged |
| --- | --- | --- |
| Short answer | Types text or a number | Matches any accepted answer after trimming spaces. Case sensitivity is a setting, and numbers can have a tolerance. |
| Math expression | Types an expression or an equation | Matches any equivalent form, such as 2(x + 1) and 2x + 2, by comparing values at test inputs. |
| Keywords | Writes a short free-text answer | Passes when the answer includes the words or phrases the instructor requires, such as both variables in a hypothesis. |
| Pattern | Types text or code | Matches a regular expression, for answers that can be written several ways. |
| Code or page test | Writes HTML, CSS or JavaScript | Runs in a sandboxed frame in the browser. A test inspects the page or the output. |
| No check | Writes freely | Compares with the original step and marks "I got it" or "Not yet". |

Every check runs in the student's browser, so no answer is sent to a server. HTML, CSS and JavaScript need nothing extra. Running student Python would need an in-browser Python runtime, which is a large download, so it is left out of the MVP.

**Live preview for web design.** In an HTML, CSS and JavaScript lesson, the page shows the student's code, a live preview of what it produces, and the target result beside it. Tests can also check accessibility basics, such as a label on every input. The preview runs in a sandboxed frame that cannot reach the rest of the page or the network.

**Accessibility rules**

- Every control is a real button or form field, reachable with Tab, with a visible focus outline.
- The code editor never traps focus, and a documented key leaves it.
- Reordering works with move up and move down buttons, not only drag and drop.
- When the step changes, focus moves to the new step's heading, and a polite live region announces "Step 3 of 4" and the result of every check.
- With JavaScript off, a fallback shows the fully worked example as a static page, so no student is locked out.
- Animation is limited to simple reveals and respects the reduce-motion setting.

**One source of truth.** The fade engine, written once in TypeScript, computes every rung, and the web app embeds the result in the exported page as data. The player script only displays what it is given, so the fading rules live in one place and the static pages, the player and the exports cannot disagree.

## Features and requirements

Everything below is in the MVP, grouped by area. Syntax highlighting and offline installation are the only should-haves.

**Authoring**

- **Form-based editor.** A web app that runs entirely in the browser, with no install, account or server. It has forms for the lesson details, a step list that can be added to, reordered and deleted, fields for checks, hints and prompts, and a live preview of the player. Its own controls are labelled and keyboard-friendly, because instructors may use assistive technology too.
- **Parser and validator.** Reads the lesson file and reports a plain-language fix for any mistake. The editor uses the same validator and shows problems next to the field.

**Fading and rungs**

- **Fade engine.** Five strategies (backward, forward, random, chunked, hardest-last), a rung cap and pinned steps.
- **Extra rungs.** A find-the-mistake rung and a put-the-steps-in-order rung.

**Player**

- **Step-through player.** Next and Back, a progress line, hints, a support-level control and remembered place, as described above.
- **Adaptive pacing.** Dismissible offers to move up or down a rung after two correct steps or two misses.
- **Self-explanation prompts.** An optional prompt and model answer on shown steps.

**Checking**

- **Short-answer and pattern checks** with trimming, optional case sensitivity and numeric tolerance.
- **Math expression checks** that accept equivalent forms, such as 2(x + 1) and 2x + 2, by comparing values at test inputs.
- **Keyword checks** for free-text steps, such as a hypothesis that must name both variables.
- **Browser-run code and page tests** for HTML, CSS and JavaScript, with a time limit and a reset button.
- **Live preview** beside the target result for web design lessons.

**Export**

- **Standalone HTML player.** One self-contained file with no external fonts, scripts or images.
- **SCORM package.** The player plus a manifest and a small adapter that reports completion, score and resume position to the LMS. SCORM 1.2, uploaded into Canvas. The score comes from auto-checked steps, and a student completes the lesson by visiting every step.
- **H5P file.** A downloadable .h5p file that the instructor uploads to their H5P platform, with each rung mapped to the closest H5P content types and the limits listed under output formats.
- **Static printable pages.** One page per rung, student copy only.

**Lesson files and samples**

- **Save and open.** Lessons autosave in the browser and download as a plain-text file that can be opened again later.
- **Start rung.** An export setting that skips earlier rungs for more advanced students.
- **Sample lessons.** Accounting, statistics, equation solving and a scientific method experiment, plus one web design lesson that exercises the code checks.

**Should have**

- Syntax highlighting for code steps, with accessible colours
- Installable offline use, so the web app also runs without a network connection

## Technical approach

The MVP is a single-page web app that runs entirely in the browser, with no server, account or install. One TypeScript codebase holds the fading logic, so the editor preview, the player and every export use the same rules.

- **Platform.** A static web app hosted on Cloudflare Pages and served as plain files. Nothing the instructor types leaves their computer. It can later be installed for offline use as a progressive web app.
- **Language and framework.** TypeScript with React and Vite. React is the chosen framework, and accessible component libraries such as React Aria and Radix are available for the editor's controls.
- **Lesson format.** A plain-text file in the `@` format, which the instructor downloads and can reopen. A parser and validator read it, and the editor uses the same validator to show problems next to each field.
- **Data model.** `Lesson`, `Step`, `Check` and `Rung` types. A step carries its work, hint, prompt, difficulty, chunk, pin flag, optional flawed version and optional check.
- **Fade engine.** A pure TypeScript module that turns a strategy into a blank order, then builds the rungs, including the two extra rung types. It has no user interface, so it can be tested on its own.
- **Editor.** React forms for the lesson and its steps, reordering by keyboard or drag, fields for checks, and a live preview of the player. It autosaves to browser storage and prompts the instructor to download the lesson file.
- **Player.** A separate, framework-free HTML file with its script and styles inlined, so it stays small and self-contained inside a SCORM package or on its own. The web app embeds every precomputed rung as JSON, and the script only displays them.
- **Check runner.** Short-answer, math expression, keyword and pattern checks are plain functions. Code and page tests run in an iframe with the `sandbox` attribute, no network, a time limit and a reset.
- **Exporters.** HTML, SCORM and H5P files are built and zipped in the browser with a zip library, and the instructor downloads the result. The SCORM exporter wraps the player in a manifest and a SCORM 1.2 adapter. The H5P exporter maps rungs onto content types and ships the library files it needs as static assets.
- **Tests.** Vitest for the engine, parser and checks, golden-file tests for each exporter, and Playwright browser tests for the editor and the player.

*Diagram: One pipeline in the browser feeds the player and every export (architecture · 1 pipeline, 4 exporters)*

The instructor's lesson file opens in the editor, the fade engine computes every rung, and each exporter only displays the rungs it is handed. Everything runs in the browser. The dashed box marks a format planned for later.

## Output formats and LMS delivery

The MVP exports the player three ways and prints static pages. The standalone player has every feature, SCORM wraps it for learning management systems that run packages, and H5P trades some features for native LMS content.

| Format | What it is | Notes |
| --- | --- | --- |
| Standalone HTML player | One file with every feature | Works offline. Host it, or upload it to a course and link to it. |
| SCORM package | A zip holding the player, a manifest and an LMS adapter | Reports completion, score and resume position. SCORM 1.2 is the target, and the college uploads SCORM packages into Canvas. |
| H5P package | A downloadable .h5p file that the instructor uploads to an H5P-capable platform | Uses built-in H5P content types, so some features are reduced, as the matrix below shows. |
| Static printable pages | One page per rung | Student copy only, with a print stylesheet for PDF. |

**Feature support by format**

| Feature | Standalone and SCORM | H5P |
| --- | --- | --- |
| Step-through | Yes | Yes, as a Course Presentation with one slide per step |
| Support-level control and adaptive pacing | Yes | No. One H5P file is exported per rung instead. |
| Short-answer and pattern checks | Yes | Yes, as Fill in the Blanks. A pattern reduces to a list of accepted answers. |
| Code and page tests, live preview | Yes | No. These steps become self-check steps. |
| Put the steps in order | Yes | Yes, as Sort the Paragraphs |
| Find the mistake | Yes | Yes, as Mark the Words where the flaw can be marked in text |
| Self-explanation prompts | Yes | Yes, as an Essay with a model answer shown after |

The H5P content type names are from memory, so confirm which ones the college's H5P host has installed.

**H5P packaging.** An .h5p file must carry the libraries for its content types, or the host must already have them, and a site may reject a package that lacks them. The first task is a small spike that confirms a generated file imports cleanly into the H5P host the college uses. In the web app, the library files the package needs ship as static assets and are zipped into the download in the browser. Packaging code from the H5P Studio project may be reusable, and the libraries' licences need checking.

## Success criteria and testing

The MVP succeeds if an instructor who has never seen the tool can build a lesson in the editor, export it in a format their LMS accepts, and have students use it. These targets are starting proposals to adjust once a first prototype exists.

| Measure | Target |
| --- | --- |
| Time to build a new 5-step example in the editor, without checks | Under 15 minutes |
| Instructor needs help using the editor | No, after one walkthrough |
| Editor and player pass an automated accessibility scan (axe or Pa11y) | Zero serious or critical issues |
| Editor and player usable with keyboard only and with a screen reader | Pass a manual check on both |
| SCORM package imports and reports completion in the pilot LMS | Yes |
| H5P package imports without errors on the pilot H5P host | Yes |
| Player works with no network connection | Yes |
| Pilot instructors who would use it again | At least 2 of 3 |

**Testing plan**

- **Engine unit tests.** Every strategy, one step, 20 steps, all steps pinned, rung cap smaller and larger than the step count, chunk groups, and repeatable seeded randomness.
- **Parser tests.** Missing fields, stray blank lines, code containing `@` characters, Windows line endings.
- **Check tests.** Short-answer trimming and numeric tolerance, regular expression edge cases, and sandboxed code tests, including a test that an infinite loop times out.
- **Golden-file tests.** A saved expected output for each exporter and each sample lesson, so unintended changes show up.
- **Player tests.** Browser-automated tests for a keyboard-only walkthrough, the no-JavaScript fallback, and a support-level change that keeps the student's place and attempts, plus a manual screen reader check of the step and check announcements.
- **Package import tests.** Import the SCORM package into a SCORM test environment and the pilot LMS, and the H5P file into the H5P host.
- **Pilot.** Three sample lessons built from real course material, tried by the instructor and two colleagues, with notes on where the editor or the format confused them.

## Risks and mitigations

The biggest risk is scope: the feature list is large, so the work is staged with gates. After that come the SCORM and H5P export details and running student code safely.

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Scope is large | Many features arrive before anyone uses the tool | Build in stages with a usable tool at each gate. Stop or reorder at any gate. |
| The editor takes longer than planned | It is the largest piece of new interface work | Build the engine, parser and exporters as plain TypeScript first, so the editor is a front end over a working core. Keep the first editor plain. |
| SCORM support differs between LMSs | A package that works in one may fail in another | Start with SCORM 1.2, test in the real LMS early, and keep the SCORM code thin. |
| Unsaved lessons can be lost | With no server, clearing browser data erases any lesson that was never downloaded | Autosave to browser storage, prompt the instructor to download the lesson file, and let them reopen it at any time. |
| H5P packages are fussy | Missing libraries or wrong settings can fail an import | Run an early spike on a small package and reuse packaging work from the H5P Studio project. |
| H5P cannot do everything | Code tests, live preview and the live support control have no equivalent | Show the reduced behaviour on the export screen, and turn those steps into self-check steps. |
| Running student code | Infinite loops, or code that tries to reach outside the page | Use a sandboxed frame with no network, a time limit and a reset button. Leave the Python runtime out of the MVP. |
| Adaptive offers annoy students | Pop-ups can feel intrusive or patronising | Offer, never force. Make the message calm and dismissible, and let the instructor switch it off. |
| Poor step boundaries | Steps that are too big or too small make fading feel arbitrary | Include guidance and two annotated samples in the template. Warn about very long or very short steps. |
| Fading too fast | Novices may hit blanks before they are ready | Default to a slow ladder, let the instructor set the starting rung, and let students raise their own support level. |
| Students click Check without trying | A self-check only helps if the student attempts first | Offer an instructor option that reveals the answer only after the attempt box has text. |
| Browser storage unavailable | The player cannot remember place or attempts | Treat memory as optional. The player works fully without it. |

## Build plan and milestones

The build is planned as seven phases over about seventeen weeks, and each phase ends at a gate that must pass before the next begins. The core and the player come first, because everything else builds on them, and the exports come last so they package a player that already works.

*Diagram: Seventeen weeks in seven phases, each ending at a test gate (build plan · 7 phases, 7 gates)*

The week counts are proposed estimates, not commitments. After any gate the project is a working tool, so it can pause there if priorities change.

## Open questions and future ideas

**Decisions**

- **Platform.** A web app built with React and TypeScript that runs entirely in the browser and is hosted on Cloudflare Pages. It needs no install, no account and no server of its own.
- **SCORM.** SCORM 1.2 packages, uploaded into Canvas.
- **H5P.** A downloadable .h5p file that the instructor uploads to their H5P platform.
- **Scoring and completion.** The SCORM score comes from auto-checked steps. A student completes the lesson by visiting every step.
- **Python runtime.** Left out of the MVP, since none of the sample subjects need it.
- **Sample lessons.** Accounting, statistics, basic equation solving and a scientific method experiment, plus one web design lesson to exercise the code checks.
- **Name.** The app is called Fader Fluency.

**Future ideas**

- AI that splits a pasted solution into steps and drafts hints, with the instructor approving every change
- Recording a solve and cutting it into steps automatically
- Importing steps from slide decks, handouts or textbook chapters
- An in-browser Python runtime for lessons that run student Python
- DOCX export for instructors who edit handouts in Word
