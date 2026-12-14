# H5P package notes (for the Phase 7 exporter)

Source: the H5P specification pages on h5p.org, read on 2026-12-14:
`/documentation/developers/h5p-specification`, `/specification`, `/library-definition`, `/semantics`, `/documentation/developers/json-file-definitions`, `/allowed-file-extensions`.

Confidence labels: **Official** (stated on the spec pages), **Community** (a reader comment on those pages, unverified), **Gap** (the pages say nothing; must be learned from the real host or the library source).

> **Update:** the college's real sample packages (`Sample H5Ps/`) change several conclusions below. They carry **no library folders**, so the "template package" idea in section 7 and gaps 1, 3, 4 and 5 in section 6 are largely resolved. See `H5P-SAMPLE-FINDINGS.md`, which takes priority over this file where they differ.

## 1. Package layout

**Official.** An `.h5p` file is a standard zip with the extension `.h5p`. The content folder is optional, so a package can carry libraries only.

```
h5p.json                      package definition
content/
  content.json                parameters for the main library
  images/…                    media referenced by content.json
H5P.CoursePresentation/       one folder per library (main library and every dependency)
  library.json
  semantics.json              (runnable and editable libraries)
  …js, css, language files
FontAwesome/
  library.json
  …
```

- **Community:** library folders may be named `machineName` or `machineName-major.minor` (for example `H5P.Blanks-1.14`). The official pages show only bare names. Check the real export from the college host and copy whichever it uses.
- **Community:** zip with `zip -rDX` so no directory entries or extra attributes are stored. Directory entries and a wrapping top-level folder are plausible causes of "A valid content folder is missing". `h5p.json` must be at the zip root. We will use JSZip, so: write files only (no directory entries), forward-slash paths, `h5p.json` at the root.
- **Gap:** encoding, size limits and zip-root rules are not stated. Use UTF-8 without BOM for all JSON.

## 2. `h5p.json`

**Required:** `title`, `mainLibrary`, `language`, `preloadedDependencies`, `embedTypes`.
**Optional:** `authors`, `source`, `license`, `licenseVersion`, `licenseExtras`, `yearFrom`, `yearTo`, `changes`, `authorComments`.

| Field | Rule |
| --- | --- |
| `title` | Any string. |
| `mainLibrary` | Machine name of the library that is initialised with `content/content.json`. |
| `language` | ISO 639-1 code such as `en`, or `und` for language-neutral content. |
| `preloadedDependencies` | Array of `{machineName, majorVersion, minorVersion}`. Must at least contain the main library. In practice it must list every library the content uses, directly or through sub-content. |
| `embedTypes` | `["div"]`, `["iframe"]` or both. |
| `authors` | `[{name, role}]`; role is `Author`, `Editor`, `Licensee` or `Originator`. |
| `license` / `licenseVersion` | See the license table in the spec. For our output, `U` (undisclosed) or the instructor's choice. |

Open points:
- The page's example shows version numbers as integers in one place and strings in another. **Copy the types the real export uses.** Our parser of the college's file will settle this.
- `editorDependencies` and `dynamicDependencies` are **not** defined on the `h5p.json` page. Real exports often contain `editorDependencies`; they are for authoring, and a host that imports content may not need them. Check the real export.

## 3. `library.json`

We will almost never write one. We ship the library folders unchanged from an export or from the H5P Hub. This is what each contains, so we can read and validate them.

**Required:** `title`, `machineName`, `majorVersion`, `minorVersion`, `patchVersion`, `runnable` (1 or 0).
**Optional:** `coreApi` (`{majorVersion, minorVersion}`, 1.0 assumed if missing), `author`, `license`, `description`, `preloadedDependencies`, `dynamicDependencies`, `preloadedJs` and `preloadedCss` (`[{path}]`, relative to the library folder), `embedTypes`, `fullscreen`, `metadataSettings`.

**Official version rule:** the system updates to the latest installed `patchVersion` for any package that uses the same major and minor version. So content pins **major.minor**, not the patch. A newer patch on the host is fine. A different major or minor is a different library.

## 4. `content/content.json` and semantics

**Official.** `content.json` follows the structure that the main library's `semantics.json` defines. `semantics.json` is a list of fields (`name`, `type`, `label`, `optional`, `default`, `importance`, `widget`, `options`, and so on). Types: `text`, `number`, `boolean`, `group`, `list`, `select`, `library`, `image`, `video`, `audio`, `file`.

- A **`library`-typed field** holds a nested content item: `{"library": "H5P.Text 1.0", "params": {...}}`. The string is `machineName major.minor` (a space between). Every library named this way must also appear in `preloadedDependencies` and be shipped (or exist on the host).
- **File fields** (`image`, `video`, `audio`, `file`) hold `{"path": "images/name-id.png", "mime": "image/png", ...}`. The pages do not say the path is relative to `content/`, but the example layout (`content/images/explain.png`) and every real package I know of say it is. **Verify on the real export.**
- The spec pages contain **no full `content.json` example** for any content type.

**Consequence.** The exact `content.json` shape for each content type we need (Course Presentation, Fill in the Blanks, Sort the Paragraphs, Mark the Words, Essay) lives in each library's own `semantics.json` and is best learned from a real export. This is why the Phase 0 H5P spike asks for an export from the college host.

## 5. Allowed files

**Official default whitelist:** bmp, css, csv, diff, doc, docx, eot (the page says "eof", likely a typo), gif, jpeg, jpg, js, json, mp3, mp4, m4a, odp, ods, odt, ogg, otf, patch, pdf, png, ppt, pptx, rtf, svg, swf, textile, tif, tiff, ttf, txt, wav, webm, woff, xls, xlsx, xml, md, vtt. "HTML files should not be used." Administrators may allow more.

- **Community** reports a different list that includes `woff2` and `webvtt`.
- **Our rule:** write only files with these extensions, and no `.html` anywhere. Our exported H5P content has no need for any file type beyond JSON, text and images.

## 6. Gaps to close before writing the exporter

1. **Host behaviour for missing and mismatched libraries.** Not on the spec pages. Test on the college host: upload a package without its libraries, and one with an older minor version, and record what happens.
2. **Real `content.json` shapes** for each content type. Source: the Phase 0 export, and each library's `semantics.json` on GitHub under `h5p/<repo>` (for example `h5p-course-presentation`).
3. **Library folder naming** (`H5P.Blanks` vs `H5P.Blanks-1.14`) and `h5p.json` version types: read from the real export.
4. **Licensing of the libraries we redistribute.** Most are MIT or GPL, and the spec only says libraries carry a `license` field. Check each library's `library.json` and repository before bundling.
5. **How libraries reach our static assets.** Two options: bundle the exported library folders from the college host's own export (simplest, always compatible with that host), or fetch from the H5P Hub. Prefer the first for the MVP.
6. **The `H5P.Foo 1.2` string and `preloadedDependencies` version numbers.** Confirm that the host accepts our values by building one package by hand and importing it.

## 7. What this means for our exporter design

- **Template approach.** Treat the real export from the college host as a **template package**: copy its `h5p.json`, library folders and `content/` layout, and replace `content/content.json` plus any media. This avoids hand-writing `library.json` and guarantees the libraries match the host.
- **Core function.** `buildH5pPackage(template: JSZip, lesson, rung): Promise<Uint8Array>` that (1) writes a new `h5p.json` (title, language, same `preloadedDependencies` as the template), (2) writes `content/content.json` from our mapping, (3) copies library folders untouched, (4) zips with forward-slash file-only entries.
- **One package per rung.** Matches the MVP document: the support-level control does not exist in H5P, so each rung becomes its own `.h5p` file.
- **Mapping layer, separate from packaging.** `mapRungToContent(rung, lesson): ContentJson` is pure and golden-tested. It does not touch zip code, so it can be tested without any H5P host.
- **Validation before download.** Check: no `.html` file, every `library` string in `content.json` has a matching `preloadedDependencies` entry and a library folder (or is declared as expected on the host), all file paths in `content.json` exist, and all JSON parses.
- **Document the reduced behaviour** on the export screen (code tests become self-check steps, no adaptive pacing), as the MVP document already requires.

## 8. Pages not yet read

- ~~`https://h5p.org/documentation/api/H5P.html` (core JS API).~~ Read 2026-12-14: JSDoc for the browser-side `H5P` runtime namespace, generated 2017-02 (JSDoc 3.4.3). It does not cover packaging, `h5p.json`, `content.json` or `library.json`. Not useful for generating packages. Only worth revisiting for host-side behaviour (xAPI events, `H5P.XAPIEvent`, resizing), and signatures must be checked against current core source because the page is old and lists deprecated scoring hooks (`setFinished`).
- `https://h5p.org/library-development` (content type development).
- `https://h5p.org/developers` (developer index).
- `https://github.com/h5p/h5p-cli` (building library packages).
- The `semantics.json` and `content.json` examples inside each library repository on GitHub, once the content types are chosen.
