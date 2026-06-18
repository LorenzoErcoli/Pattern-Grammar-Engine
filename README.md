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
BOUNDARY: optional circle/diamond clipping with boundary reconnection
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

`circle` and `diamond` boundaries use path-order preserving segment clipping.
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
in millimeters. It also provides browser-local presets and preview-only zoom
and pan controls.

`horizontalZigzagOffsetX` moves only the horizontal bundle origin to the left.
`verticalConnectorDiagonalOffsetY` offsets the shared endpoints between
consecutive vertical blocks to create a slightly longer diagonal connector.
Both default to zero and preserve the previous geometry.

The web preview always fits the complete panel on render/reset, while visual
zoom remains independent from physical SVG dimensions. Preview requests use a
250 ms debounce, abort stale requests, ignore stale responses, and cache recent
configurations.

## GitHub Pages

The local app uses the Node API in `src/webServer.ts`. GitHub Pages is static,
so the Pages workflow bundles `src/browser.ts` into `engine.js`; if `/api/generate`
is unavailable, `web/app.js` falls back to the browser engine and generates SVG
client-side.

Deploy is handled by `.github/workflows/pages.yml` on pushes to `main`.
