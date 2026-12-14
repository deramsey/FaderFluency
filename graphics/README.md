# Fader Fluency graphics and icons

Open [the preview](preview.html) in a browser to see the identity, illustrations, and full icon set. The package works offline.

The mark uses a three-by-three field that replaces filled cells with outlined cells from one row to the next. It echoes the default backward-fading ladder in the MVP, where worked steps turn into student steps from the end of the example.

## Files

| Location | Contents |
| --- | --- |
| `brand/` | App mark and outlined wordmark lockups for light, dark, and single-color use. App icons come in SVG and PNG, with a multi-size ICO favicon. |
| `illustrations/` | Fading ladder, new lesson, compare preview and target, and lesson completion. Each is a self-contained SVG. |
| `icons/` | Individual 24-unit SVGs, an SVG symbol sprite, and a JSON inventory. Icons use a 1.75-unit stroke and inherit the surrounding text color when inlined. |
| `palette.css` | Color variables for brand surfaces, illustration accents, and light and dark focus indicators. |

## App icon files

- Use `app-icon.svg` for the browser tab and `favicon.ico` for ICO fallback. The ICO contains 16, 32, and 48 px images.
- Use `app-icon-180.png` for the Apple touch icon. For a future PWA manifest, use the 192 and 512 px regular PNGs with `purpose: "any"` and `app-icon-maskable-512.png` with `purpose: "maskable"`.
- The lockups have outlined lettering and render without a font download. The monochrome mark and lockup take on `currentColor` when inlined.

## Use in the editor and player

Use a visible label for learner actions and export formats. Pair status icons with words such as **Correct** or **Try again**, and keep support-level labels alongside the control. Decorative icons next to labels can use `aria-hidden="true"`. Give an icon-only button an accessible button name. Use meaningful alt text for illustrations that carry information and empty alt text when the illustration repeats nearby copy.

For an exported HTML or SCORM player, inline only its SVG symbols. Place the selected `<symbol>` definitions inside a hidden SVG at the start of the document and reference the local IDs. This also lets the player inherit its control colors without making extra requests.

```html
<!-- Include this symbol once in the export template. -->
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true"
     style="position:absolute">
  <symbol id="ff-next" viewBox="0 0 24 24">
    <path d="M4 12h16m-6-6 6 6-6 6" fill="none" stroke="currentColor"
          stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
</svg>

<button type="button">
  Next
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <use href="#ff-next"></use>
  </svg>
</button>
```

Use spruce ink on paper, white, or lime, and use white or lime on spruce. Sage works for secondary text on spruce. The outline and accent colors are intended for shapes and illustration details. Use `--ff-focus-light` on light surfaces and `--ff-focus-dark` on dark surfaces. Give format names their full text labels alongside the HTML, SCORM, H5P, and print pictograms.
