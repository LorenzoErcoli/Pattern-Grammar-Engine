# Pattern Grammar Engine

TypeScript prototype that separates SVG evidence from procedural pattern rules.

```powershell
npm test
npm run analyze
npm run generate
```

`analyzeSvg(path)` parses supported SVG geometry, extracts points, estimates grid
periods, detects recurring oriented traversal sequences, and reports a local
module signature.

`generatePattern(config)` creates one new continuous SVG polyline. It does not
replay the original SVG point stream.

## Current grammar

```txt
MODULE: one narrow vertical micro-zigzag per cell + horizontal return passes
GRID: stepX, stepY
OFFSET: adjacent columns alternate between 0 and offsetY
TRAVERSAL: descend column N, rise into N+1, descend again from N+1
CONNECTOR: continuous turn between adjacent columns
BOUNDARY: optional circle/diamond/imported clipping with boundary reconnection
```

## Parametric controls

```ts
generatePattern({
  columns: 5,
  rows: 5,

  horizontalZigzagWidth: 5.5,
  horizontalZigzagHeight: 4.3,
  horizontalZigzagPasses: 4,
  horizontalZigzagOffsetX: 0,
  horizontalZigzagSpacing: 12, // center-to-center
  verticalZigzagWidth: 1.2,
  verticalZigzagPasses: 2,
  verticalConnectorDiagonalOffsetY: 0,
  strokeWidth: 0.3
})
```

The horizontal and vertical zig-zags always share the same center. The
center-to-center horizontal zig-zag spacing determines vertical zig-zag length.
Vertical density is the integer number of passes inside `verticalZigzagWidth`.
Horizontal density is the integer number of passes distributed inside the exact
`horizontalZigzagHeight`.

## Creative controls and post-processing

```ts
generatePattern({
  columns: 5,
  rows: 5,
  minPointDistance: 0.1,
  horizontalAngleDeg: 8,
  alternateHorizontalAngle: true,
  columnWaveAmplitude: 1.5,
  columnWaveFrequency: 0.15,
  columnWavePhase: 0,
  shapeType: "circle"
})
```

`cleanupPolyline()` removes short intermediate segments after full generation
while preserving structural points. `minSegmentLength` remains available as a
compatibility alias for `minPointDistance`. Horizontal bundles can be inclined around
their local centers, and the complete column traversal can receive a smooth
sinusoidal X displacement.

`circle`, `diamond` and imported polygon boundaries use path-order preserving segment clipping.
When the path exits and re-enters the shape, the outside segment is replaced by
visible `boundaryConnector` points routed along the boundary, so the exported
result remains one continuous path. A final conservative cleanup can adjust
short boundary artifacts before deleting points:

```ts
generatePattern({
  shapeType: "diamond",
  minPointDistance: 0.25,
  boundaryCleanupMode: "adjust-then-delete",
  maxBoundaryAdjustment: 0.25
})
```

`repeatBack: true` enables boustrophedon traversal. Odd traversal columns are
visited bottom-to-top by reversing block order and each block's point order.
Coordinates are never mirrored or changed; only polyline traversal order
changes.

`generateFinalPatternPoints(config)` is the single final-point pipeline used by
SVG export. In repeat-back mode it avoids curved connector midpoints because
adjacent traversal endpoints are already close. The browser injects the same
exported SVG directly and implements zoom/pan by changing only the DOM
`viewBox`, keeping the preview vectorial without changing the downloaded SVG.

`totalWidth` and `totalHeight` define the physical canvas in millimeters without
rescaling geometric parameters. The preview may visually fit the panel, but the
export keeps `1 unit = 1 mm`. Consecutive duplicate points are removed at the
end of the pipeline. With `useConnectors: false`, anomalously long machine
travel moves are represented as breaks between visual polylines instead of
visible segments.

## Web interface

```powershell
npm run web
```

Open `http://127.0.0.1:4173`. The interface previews the pattern live and
exports an SVG with exact physical `width`, `height`, and `viewBox` dimensions
in millimeters. It provides shared server-side presets, with browser-local
storage retained only as fallback/cache, and preview-only zoom and pan controls.

Shared presets are stored in:

```txt
data/pattern-presets.json
```

The file is created automatically by the server. If it is not writable, the UI
shows an error and falls back to local browser storage.

The boundary import control accepts SVG or DXF. SVG import extracts
`path`, `polyline`, `polygon` and `rect` elements, groups them by stroke/fill
color, and converts physical SVG sizes to millimeters when possible. The import
scale selector avoids treating every `viewBox` unit as millimeters: `Auto` uses
declared physical units when present, including `px` converted with the SVG/CSS
convention `96 px = 25.4 mm`; if no physical size exists, Auto uses
`ViewBox = mm`. `Illustrator 72 dpi` can be forced for legacy files;
`custom-size` maps the imported viewBox to a declared real width and height.
DXF import supports `LINE`, `LWPOLYLINE` and `POLYLINE/VERTEX`, grouped by
layer/color.
Choose `shapeType: "imported"` in the UI, then select the detected color/layer
to use that contour as the clipping boundary.

`horizontalZigzagOffsetX` moves only the horizontal bundle origin to the left.
`verticalConnectorDiagonalOffsetY` offsets the shared endpoints between
consecutive vertical blocks to create a slightly longer diagonal connector.
Both default to zero and preserve the previous geometry.

The web preview always fits the complete panel on render/reset, while visual
zoom remains independent from physical SVG dimensions. Preview requests use a
250 ms debounce, abort stale requests, ignore stale responses, and cache recent
configurations.

## LAN server

For access from other computers on the local network, double-click:

```txt
start-lan.bat
```

or run:

```powershell
npm run web:lan
```

The LAN server binds to `0.0.0.0` on port `4173`. Windows Firewall may ask for
permission the first time. The BAT prints the local URLs, for example:

```txt
http://127.0.0.1:4173
http://<IP_DEL_PC>:4173
```

## GitHub Pages

The local app uses the Node API in `src/webServer.ts`. GitHub Pages is static,
so the Pages workflow bundles `src/browser.ts` into `engine.js`; if `/api/generate`
is unavailable, `web/app.js` falls back to the browser engine and generates SVG
client-side.

Deploy is handled by `.github/workflows/pages.yml` on pushes to `main`.
