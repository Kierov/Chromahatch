# Chromahatch

A browser tool that turns a colour image into pen-plotter drawings using the real colours of the pens you own.
You set the paper and pens, it works out how densely each pen should ink each area so that overlapping inks mix
to the image's colours, previews the result and exports layered SVG and per-pen G-code (GRBL).

**Version: v32**

**Try it in your browser:** https://kierov.github.io/Chromahatch/ (the same single page as `dist/index.html`; nothing is uploaded, everything runs locally in the browser)

## Features
- Colour solver for any set of pens on any paper colour; pen calibration (width, opacity, colour) from a photo of a test strip
- Hatch styles built in four stages: Regions (none, edge patches) → Direction (fixed angle per pen, follow edges per region, smooth edge flow) → Fill (parallel rows, streamlines, one-line TSP tour) → Line style (dashes, waves); 9 built-in presets
- TSP styles: classic TSP art, TSP following edge flow, TSP on flow rows
- Hand-drawn direction guides (following / crossing), editable Bézier curves; double-click to add or remove points
- Path optimisation (nearest-first with line flipping, 2-opt, gap merging, pen-down connectors), pen culling
- Plot progress slider: replay the plot in time and export G-code to resume a stopped plot from any point
- Refill pauses: metres of line per refill per pen; the G-code pauses (M0) before a refill runs out
- Registration marks, colour bars, G-code with a reference of GRBL commands
- Projects, pen sets and style presets; export / import of pens with their calibration; pens can be switched off without removing them
- Colour mix option to skip ink that wouldn't visibly change the colour

## Use
Open `dist/index.html` in a browser. Everything runs locally in the page (a Web Worker does the heavy work).

## Build
The page is assembled from the sources in `src/` by a small script (Python 3, no dependencies):

```
python3 build.py dist/index.html
```

- `shell_head.html` / `shell_tail.html`: the page around the scripts (markup and CSS)
- `src/*.js`: source sections, concatenated in the order listed in `order.json` into one script for the page;
  `core`, `field`, `bezier`, `stream`, `tour`, `compose`, `pipeline` and `worker` are also bundled into the Web Worker
- The sources share one scope (no modules); `build.py` wraps them in an IIFE

## Notes
- Interface fonts (Inter, Space Grotesk, SIL Open Font Licence) are built into the page from `assets/fonts/ui`;
  nothing is loaded from Google or any other server.

## Licence
MIT, see `LICENSE`.
