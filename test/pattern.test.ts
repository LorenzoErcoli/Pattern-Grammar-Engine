import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { adjustVerticalConnectorDiagonals, analyzeSvg, cleanupBoundaryConnectedPath, cleanupPolyline, clipPathToBoundaryChunks, columnDirection, connectClippedChunksAlongBoundary, generateFinalPatternPoints, generateHorizontalZigzag, generateModule, generatePattern, generateVerticalMicroZigzag, generateVerticalZigzag, isInsideBoundary, orderColumnBlocks, orientPolylinesFromTopLeft, parseImportedBoundarySource, parseSvgText, pointBounds, pointsFromPathData, removeConsecutiveDuplicatePoints, selectBoundaryChoice, splitLongPolylines, splitTravelJumps, subdivideLongSegments } from "../src/index.ts";

const generatedPoints = (svg: string) => {
  const polylinePoints = [...svg.matchAll(/<polyline[^>]+points="([^"]+)"/g)].flatMap((match) =>
    match[1].split(/\s+/).filter(Boolean).map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return { x, y };
    })
  );
  return [
    ...polylinePoints,
    ...generatedPathPoints(svg).flat()
  ];
};
const generatedPathPoints = (svg: string) =>
  [...svg.matchAll(/<path[^>]+d="([^"]+)"/g)].map((match) =>
    [...match[1].matchAll(/[ML]([\d.-]+)\s+([\d.-]+)/g)].map((pointMatch) => ({
      x: Number(pointMatch[1]),
      y: Number(pointMatch[2])
    }))
  );
const metadata = (svg: string) => JSON.parse(svg.match(/<metadata>(.*?)<\/metadata>/s)![1]
  .replaceAll("&quot;", "\"")
  .replaceAll("&amp;", "&")
  .replaceAll("&lt;", "<")
  .replaceAll("&gt;", ">"));

const segmentLength = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(b.x - a.x, b.y - a.y);

const maxSegmentLength = (polylines: Array<Array<{ x: number; y: number }>>) =>
  Math.max(0, ...polylines.flatMap((polyline) =>
    polyline.slice(1).map((point, index) => segmentLength(polyline[index], point))
  ));

test("reads viewBox and polyline geometry", () => {
  const parsed = parseSvgText('<svg viewBox="0 0 10 20"><polyline points="0,0 5,5 10,0"/></svg>');
  assert.deepEqual(parsed.viewBox, { x: 0, y: 0, width: 10, height: 20 });
  assert.equal(parsed.geometries[0].points.length, 3);
});

test("extracts path endpoints including relative commands", () => {
  assert.deepEqual(pointsFromPathData("M 1 2 l 3 4 H 10 v 2"), [
    { x: 1, y: 2 }, { x: 4, y: 6 }, { x: 10, y: 6 }, { x: 10, y: 8 }
  ]);
});

test("analyzes source SVG", () => {
  const analysis = analyzeSvg(resolve("input/CANNAGE-GRANDE-MOD1.svg"));
  assert.equal(analysis.viewBox.width, 188.4);
  assert.ok(analysis.points.length > 1000);
  assert.equal(analysis.estimatedGrid.stepX, 5.2);
  assert.equal(analysis.estimatedGrid.stepY, 12);
});

test("generates one continuous procedural 5x5 polyline", () => {
  const svg = generatePattern({ columns: 5, rows: 5, stepX: 5.2, stepY: 12, offsetY: 6, useConnectors: true });
  assert.match(svg, /^<\?xml/);
  assert.match(svg, /<svg[^>]+viewBox=/);
  assert.equal((svg.match(/<polyline/g) ?? []).length, 1);
  assert.match(svg, /single-continuous-polyline/);
  assert.match(svg, /vertical-down-horizontal-up/);
});

test("vertical density two restores vertical full-height passes", () => {
  const points = generateVerticalMicroZigzag(5.2, 12);
  const xs = [...new Set(points.map((point) => Number(point.x.toFixed(3))))];
  assert.equal(points.length, 4);
  assert.equal(xs.length, 2);
  assert.ok(xs[1] - xs[0] < 1.3);
  assert.equal(points[0].y, 0);
  assert.equal(points.at(-1)!.y, 12);
  for (let index = 1; index < points.length; index++) {
    const dx = Math.abs(points[index].x - points[index - 1].x);
    const dy = Math.abs(points[index].y - points[index - 1].y);
    assert.ok(dy > dx);
  }
});

test("keeps adjacent columns close and alternately staggered", () => {
  const close = generatePattern({ columns: 3, rows: 2, stepX: 5.2, stepY: 12, offsetY: 6 });
  const wide = generatePattern({ columns: 3, rows: 2, stepX: 10.4, stepY: 12, offsetY: 6 });
  const width = (svg: string) => Number(svg.match(/viewBox="0 0 ([\d.]+)/)?.[1]);
  assert.ok(width(close) < width(wide));
  assert.match(close, /"stepX":5.2/);
  assert.match(close, /"offsetY":6/);
  assert.match(close, /vertical-down-horizontal-up/);
});

test("uses horizontal center-to-center spacing as vertical length", () => {
  const compact = generatePattern({ columns: 2, rows: 2, horizontalZigzagSpacing: 8 });
  const airy = generatePattern({ columns: 2, rows: 2, horizontalZigzagSpacing: 16 });
  assert.match(compact, /"moduleHeight":8/);
  assert.match(airy, /"moduleHeight":16/);
  assert.match(airy, /"horizontalZigzagSpacing":16/);
});

test("horizontal density one is exactly column-left-column", () => {
  assert.deepEqual(generateHorizontalZigzag(0, 0, 8, 12, 1).map(({ x, y }) => ({ x, y })), [
    { x: 0, y: 0 },
    { x: -8, y: 6 },
    { x: 0, y: 12 }
  ]);
});

test("horizontal density is the real number of complete movements", () => {
  assert.equal(generateHorizontalZigzag(0, 0, 8, 12, 1).length, 3);
  assert.equal(generateHorizontalZigzag(0, 0, 8, 12, 2).length, 5);
  assert.equal(generateHorizontalZigzag(0, 0, 8, 12, 3).length, 7);
});

test("parameterizes horizontal dimensions and vertical pass density", () => {
  const svg = generatePattern({
    columns: 3,
    rows: 3,
    horizontalZigzagWidth: 9,
    horizontalZigzagHeight: 5,
    horizontalZigzagPasses: 7,
    horizontalZigzagSpacing: 14,
    verticalZigzagWidth: 0.8,
    verticalZigzagPasses: 5
  });
  assert.match(svg, /"horizontalZigzagWidth":9/);
  assert.match(svg, /"horizontalZigzagHeight":5/);
  assert.match(svg, /"horizontalZigzagPasses":7/);
  assert.match(svg, /"verticalZigzagWidth":0.8/);
  assert.match(svg, /"verticalZigzagPasses":5/);
  assert.equal(generateVerticalMicroZigzag(5.2, 12, 1.2, 5).length, 10);
});

test("interline controls derive pass counts from real millimeter spacing", () => {
  const svg = generatePattern({
    columns: 2,
    rows: 2,
    horizontalZigzagHeight: 1,
    horizontalZigzagInterline: 0.25,
    verticalZigzagWidth: 1,
    verticalZigzagInterline: 0.25
  });
  const grammar = metadata(svg).grammar;
  assert.equal(grammar.horizontalZigzagInterline, 0.25);
  assert.equal(grammar.horizontalZigzagPasses, 4);
  assert.equal(grammar.verticalZigzagInterline, 0.25);
  assert.equal(grammar.verticalZigzagPasses, 5);
});

test("parameter scale enlarges active geometry but not total size or interline", () => {
  const svg = generatePattern({
    totalWidth: 500,
    totalHeight: 500,
    parameterScalePercent: 200,
    horizontalZigzagWidth: 5,
    horizontalZigzagHeight: 1,
    horizontalZigzagInterline: 0.25,
    horizontalZigzagSpacing: 12,
    verticalZigzagWidth: 1,
    verticalZigzagInterline: 0.25,
    stepX: 5,
    offsetY: 6,
    strokeWidth: 0.3
  });
  const grammar = metadata(svg).grammar;
  assert.equal(grammar.parameterScalePercent, 200);
  assert.equal(grammar.horizontalZigzagWidth, 10);
  assert.equal(grammar.horizontalZigzagHeight, 2);
  assert.equal(grammar.horizontalZigzagInterline, 0.25);
  assert.equal(grammar.horizontalZigzagPasses, 8);
  assert.equal(grammar.verticalZigzagWidth, 2);
  assert.equal(grammar.verticalZigzagInterline, 0.25);
  assert.equal(grammar.verticalZigzagPasses, 9);
  assert.equal(grammar.stepX, 10);
  assert.equal(grammar.offsetY, 12);
  assert.equal(grammar.strokeWidth, 0.6);
  assert.equal(grammar.totalWidth, 500);
  assert.equal(grammar.totalHeight, 500);
  assert.equal(metadata(svg).sourceConfig.totalWidth, 500);
  assert.equal(metadata(svg).sourceConfig.totalHeight, 500);
});

test("keeps the horizontal bundle at the exact declared height", () => {
  const height = 1.3;
  const width = 5.5;
  const points = generateHorizontalZigzag(0, 0, width, height, 6);
  assert.equal(Number((points.at(-1)!.y - points[0].y).toFixed(3)), height);
  assert.equal(points.length, 13);
});

test("vertical density one is a regular column with no lateral zig-zag", () => {
  assert.deepEqual(generateVerticalZigzag(0, 0, 48, 12, 8, 1).map(({ x, y }) => ({ x, y })), [
    { x: 0, y: 0 },
    { x: 0, y: 12 },
    { x: 0, y: 24 },
    { x: 0, y: 36 },
    { x: 0, y: 48 }
  ]);
});

test("vertical density above one creates vertical-oriented passes, never horizontal segments", () => {
  const points = generateVerticalZigzag(0, 0, 48, 12, 8, 4);
  assert.ok(new Set(points.map((point) => point.x)).size > 1);
  for (let index = 1; index < points.length; index++) {
    const dx = Math.abs(points[index].x - points[index - 1].x);
    const dy = Math.abs(points[index].y - points[index - 1].y);
    assert.ok(dy > 0);
    assert.ok(dy > dx);
  }
});

test("generic density one resolves both phases to their minimum form", () => {
  const svg = generatePattern({ columns: 2, rows: 2, density: 1 });
  assert.match(svg, /"horizontalZigzagPasses":1/);
  assert.match(svg, /"verticalZigzagPasses":1/);
  assert.equal((svg.match(/<polyline/g) ?? []).length, 1);
});

test("exports an exact total size in millimeters and derives the grid", () => {
  const svg = generatePattern({ totalWidth: 120, totalHeight: 160, cellWidth: 5.2, cellHeight: 12 });
  assert.match(svg, /width="[\d.]+mm"/);
  assert.match(svg, /height="[\d.]+mm"/);
  assert.match(svg, /"columns":26/);
  assert.match(svg, /"rows":16/);
  assert.match(svg, /"layoutMode":"real-size-no-fit-scaling"/);
  assert.match(svg, /"units":"mm"/);
});

test("new creative defaults preserve the existing generated geometry", () => {
  const base = generatePattern({ columns: 3, rows: 3 });
  const explicitDefaults = generatePattern({
    columns: 3,
    rows: 3,
    minSegmentLength: 0,
    maxStitchLength: 0,
    horizontalAngleDeg: 0,
    alternateHorizontalAngle: false,
    columnWaveAmplitude: 0,
    horizontalZigzagOffsetX: 0,
    verticalConnectorDiagonalOffsetY: 0,
    shapeType: "none"
  });
  assert.deepEqual(generatedPoints(explicitDefaults), generatedPoints(base));
});

test("cleanup removes tiny collinear segments but preserves endpoints and sharp corners", () => {
  const points = [
    { x: 0, y: 0 }, { x: 0.01, y: 0 }, { x: 1, y: 0 },
    { x: 1, y: 0.01 }, { x: 1, y: 1 }
  ];
  const cleaned = cleanupPolyline(points, { minSegmentLength: 0.1, preserveSharpAngles: true });
  assert.deepEqual(cleaned[0], points[0]);
  assert.deepEqual(cleaned.at(-1), points.at(-1));
  assert.ok(cleaned.length < points.length);
  assert.ok(cleaned.some((point) => point.x === 1 && point.y === 0));
});

test("role-aware cleanup removes close intermediate points but never structural points", () => {
  const points = [
    { x: 0, y: 0, role: "structural" as const },
    { x: 0.01, y: 0.01, role: "intermediate" as const },
    { x: 0.02, y: 0, role: "structural" as const },
    { x: 1, y: 0, role: "structural" as const }
  ];
  const cleaned = cleanupPolyline(points, { minSegmentLength: 0.1 });
  assert.equal(cleaned.length, 3);
  assert.ok(cleaned.every((point) => point.role === "structural"));
  assert.ok(cleaned.some((point) => point.x === 0.02));
});

test("minPointDistance is applied after full generation and predictably removes intermediates", () => {
  const unfiltered = generatePattern({ columns: 3, rows: 3, minPointDistance: 0 });
  const filtered = generatePattern({ columns: 3, rows: 3, minPointDistance: 100 });
  assert.ok(generatedPoints(filtered).length < generatedPoints(unfiltered).length);
  assert.match(filtered, /"minPointDistance":100/);
  assert.equal((filtered.match(/<polyline/g) ?? []).length, 1);
});

test("subdivision leaves short segments unchanged", () => {
  const points = [
    { x: 0, y: 0, role: "structural" as const },
    { x: 2, y: 0, role: "structural" as const }
  ];
  assert.deepEqual(subdivideLongSegments(points, 3), points);
});

test("subdivision splits long segments without exceeding the maximum stitch length", () => {
  const points = [
    { x: 0, y: 0, role: "structural" as const },
    { x: 10, y: 0, role: "structural" as const }
  ];
  const subdivided = subdivideLongSegments(points, 3);
  assert.deepEqual(subdivided.map(({ x, y }) => ({ x, y })), [
    { x: 0, y: 0 },
    { x: 2.5, y: 0 },
    { x: 5, y: 0 },
    { x: 7.5, y: 0 },
    { x: 10, y: 0 }
  ]);
  assert.equal(subdivided.filter((point) => point.role === "subdivision").length, 3);
  assert.ok(maxSegmentLength([subdivided]) <= 3);
});

test("subdivision interpolates diagonal segments on the original line", () => {
  const subdivided = subdivideLongSegments([
    { x: 0, y: 0, role: "structural" as const },
    { x: 6, y: 8, role: "structural" as const }
  ], 3);
  assert.equal(subdivided.length, 5);
  assert.deepEqual(subdivided.map(({ x, y }) => ({ x, y })), [
    { x: 0, y: 0 },
    { x: 1.5, y: 2 },
    { x: 3, y: 4 },
    { x: 4.5, y: 6 },
    { x: 6, y: 8 }
  ]);
  assert.ok(maxSegmentLength([subdivided]) <= 3);
});

test("subdivision preserves corner vertices exactly", () => {
  const points = [
    { x: 0, y: 0, role: "structural" as const },
    { x: 10, y: 0, role: "structural" as const },
    { x: 10, y: 10, role: "structural" as const }
  ];
  const subdivided = subdivideLongSegments(points, 3);
  assert.ok(subdivided.some((point) => point.x === 10 && point.y === 0 && point.role === "structural"));
  assert.deepEqual(subdivided[0], points[0]);
  assert.deepEqual(subdivided.at(-1), points.at(-1));
});

test("maxStitchLength subdivides every visible final pattern segment", () => {
  const final = generateFinalPatternPoints({
    columns: 3,
    rows: 3,
    horizontalZigzagWidth: 30,
    horizontalZigzagHeight: 12,
    horizontalZigzagInterline: 12,
    verticalZigzagPasses: 1,
    maxStitchLength: 3,
    useConnectors: true
  });
  assert.ok(final.points.some((point) => point.role === "subdivision"));
  assert.ok(maxSegmentLength(final.visualPolylines) <= 3.0001);
});

test("top-left start orientation reverses only when the endpoint is closer", () => {
  const points = [
    { x: 10, y: 10, role: "structural" as const },
    { x: 0, y: 0, role: "structural" as const }
  ];
  const oriented = orientPolylinesFromTopLeft([points]);
  assert.deepEqual(oriented.polylines[0].map(({ x, y }) => ({ x, y })), [
    { x: 0, y: 0 },
    { x: 10, y: 10 }
  ]);
  assert.equal(oriented.orientation?.reversed, true);
});

test("final pattern starts from the visible endpoint nearest to the top-left bounding target", () => {
  const final = generateFinalPatternPoints({ columns: 5, rows: 5, maxStitchLength: 3 });
  const allPoints = final.visualPolylines.flat();
  const target = {
    x: Math.min(...allPoints.map((point) => point.x)),
    y: Math.min(...allPoints.map((point) => point.y))
  };
  const endpoints = final.visualPolylines.flatMap((polyline) => [polyline[0], polyline.at(-1)!]);
  const bestDistance = Math.min(...endpoints.map((point) => segmentLength(point, target)));
  assert.equal(segmentLength(final.points[0], target), bestDistance);
  assert.deepEqual(final.points[0], final.visualPolylines[0][0]);
});

test("horizontal angle and column wave change geometry while retaining one polyline", () => {
  const base = generatePattern({ columns: 3, rows: 3 });
  const angled = generatePattern({ columns: 3, rows: 3, horizontalAngleDeg: 12 });
  const waved = generatePattern({ columns: 3, rows: 3, columnWaveAmplitude: 2, columnWaveFrequency: 0.2 });
  assert.notDeepEqual(generatedPoints(angled), generatedPoints(base));
  assert.notDeepEqual(generatedPoints(waved), generatedPoints(base));
  assert.equal((angled.match(/<polyline/g) ?? []).length, 1);
  assert.equal((waved.match(/<polyline/g) ?? []).length, 1);
});

test("creative config is included in metadata and cleanup reduces generated points", () => {
  const svg = generatePattern({
    columns: 3,
    rows: 3,
    minSegmentLength: 1,
    horizontalAngleDeg: 8,
    alternateHorizontalAngle: true,
    columnWaveAmplitude: 1.5,
    columnWaveFrequency: 0.15,
    columnWavePhase: 0.5,
    shapeType: "none"
  });
  assert.match(svg, /"minSegmentLength":1/);
  assert.match(svg, /"horizontalAngleDeg":8/);
  assert.match(svg, /"alternateHorizontalAngle":true/);
  assert.match(svg, /"columnWaveAmplitude":1.5/);
  assert.match(svg, /"shapeType":"none"/);
  const counts = svg.match(/"pointCount":\{"generated":(\d+),"exported":(\d+)\}/);
  assert.ok(counts);
  assert.ok(Number(counts[2]) <= Number(counts[1]));
  assert.equal((svg.match(/<polyline/g) ?? []).length, 1);
});

test("maxStitchLength is included in SVG metadata", () => {
  const svg = generatePattern({ columns: 2, rows: 2, maxStitchLength: 3 });
  assert.match(svg, /"maxStitchLength":3/);
  assert.equal(metadata(svg).grammar.maxStitchLength, 3);
  assert.equal(metadata(svg).sourceConfig.maxStitchLength, 3);
});

test("circle boundary keeps exported vertices inside the declared shape", () => {
  const svg = generatePattern({ totalWidth: 80, totalHeight: 80, shapeType: "circle" });
  const width = Number(svg.match(/viewBox="0 0 ([\d.]+)/)?.[1]);
  const height = Number(svg.match(/viewBox="0 0 [\d.]+ ([\d.]+)"/)?.[1]);
  for (const point of generatedPoints(svg)) {
    const normalized = Math.hypot((point.x - width / 2) / (width / 2), (point.y - height / 2) / (height / 2));
    assert.ok(normalized <= 1.01);
  }
  assert.ok((svg.match(/<path/g) ?? []).length >= 1);
  assert.equal(metadata(svg).boundaryMethod, "path-order-preserving-boundary-reconnected-clipping");
  assert.equal(metadata(svg).startRule.mode, "path-order-preserved-after-clipping");
});

test("imports SVG boundaries grouped by color in real millimeters", () => {
  const model = parseImportedBoundarySource(`
    <svg width="20mm" height="10mm" viewBox="0 0 200 100">
      <polygon stroke="#ff0000" fill="none" points="0,0 200,0 200,100 0,100"/>
      <rect stroke="blue" fill="none" x="50" y="25" width="50" height="50"/>
    </svg>
  `, "multi-color.svg");
  assert.equal(model.sourceType, "svg");
  assert.equal(model.choices.length, 2);
  const red = model.choices.find((choice) => choice.color === "#ff0000");
  assert.ok(red);
  assert.equal(red.bounds.maxX, 20);
  assert.equal(red.bounds.maxY, 10);
});

test("SVG boundary import converts px to millimeters using 96 dpi", () => {
  const model = parseImportedBoundarySource(`
    <svg width="200px" height="100px" viewBox="0 0 200 100">
      <polygon stroke="#ff0000" fill="none" points="0,0 200,0 200,100 0,100"/>
    </svg>
  `, "illustrator-px.svg");
  const red = model.choices[0];
  assert.equal(model.source?.effectiveScaleMode, "explicit-units");
  assert.equal(Number(red.bounds.maxX.toFixed(3)), Number((200 * 25.4 / 96).toFixed(3)));
  assert.equal(Number(red.bounds.maxY.toFixed(3)), Number((100 * 25.4 / 96).toFixed(3)));
});

test("SVG boundary import uses width and height as physical size when viewBox differs", () => {
  const model = parseImportedBoundarySource(`
    <svg width="100mm" height="60mm" viewBox="0 0 1000 600">
      <polygon stroke="#ff0000" fill="none" points="0,0 500,300 1000,600"/>
    </svg>
  `, "scaled-viewbox.svg");
  const points = model.choices[0].boundary.paths[0].points;
  assert.equal(model.source?.widthMm, 100);
  assert.equal(model.source?.heightMm, 60);
  assert.equal(model.source?.scaleX, 0.1);
  assert.equal(model.source?.scaleY, 0.1);
  assert.deepEqual(points[1], { x: 50, y: 30 });
});

test("SVG boundary import can force viewBox units to millimeters", () => {
  const model = parseImportedBoundarySource(`
    <svg width="200px" height="100px" viewBox="0 0 200 100">
      <polygon stroke="#ff0000" fill="none" points="0,0 200,0 200,100 0,100"/>
    </svg>
  `, "viewbox-mm.svg", { scaleMode: "viewbox-mm" });
  assert.equal(model.source?.effectiveScaleMode, "viewbox-mm");
  assert.equal(model.choices[0].bounds.maxX, 200);
  assert.equal(model.choices[0].bounds.maxY, 100);
});

test("imported SVG boundary size is not fit-scaled down to the requested canvas", () => {
  const model = parseImportedBoundarySource(`
    <svg width="120mm" height="80mm" viewBox="0 0 120 80">
      <polygon stroke="#ff0000" fill="none" points="0,0 120,0 120,80 0,80"/>
    </svg>
  `, "large-boundary.svg");
  const importedBoundary = selectBoundaryChoice(model)!;
  const final = generateFinalPatternPoints({
    totalWidth: 50,
    totalHeight: 50,
    shapeType: "imported",
    importedBoundary
  });
  assert.equal(final.width, 120);
  assert.equal(final.height, 80);
});

test("imports DXF boundaries grouped by layer and color", () => {
  const dxf = [
    "0", "SECTION", "2", "ENTITIES",
    "0", "LWPOLYLINE", "8", "CUT", "62", "1", "70", "1",
    "10", "0", "20", "0",
    "10", "10", "20", "0",
    "10", "10", "20", "10",
    "10", "0", "20", "10",
    "0", "ENDSEC", "0", "EOF"
  ].join("\n");
  const model = parseImportedBoundarySource(dxf, "shape.dxf");
  assert.equal(model.sourceType, "dxf");
  assert.equal(model.choices.length, 1);
  assert.equal(model.choices[0].layer, "CUT");
  assert.equal(model.choices[0].color, "#ff0000");
  assert.equal(model.choices[0].boundary.paths[0].closed, true);
});

test("imported boundary clips final pattern and exports one continuous path", () => {
  const model = parseImportedBoundarySource(`
    <svg width="60mm" height="60mm" viewBox="0 0 60 60">
      <polygon stroke="#00ff00" fill="none" points="10,10 50,10 50,50 10,50"/>
    </svg>
  `, "clip.svg");
  const importedBoundary = selectBoundaryChoice(model)!;
  const final = generateFinalPatternPoints({
    totalWidth: 60,
    totalHeight: 60,
    shapeType: "imported",
    importedBoundary,
    minPointDistance: 0.2
  });
  const options = { width: final.width, height: final.height, inset: final.strokeWidth, shapeType: "imported" as const, importedBoundary };
  assert.equal(final.visualPolylines.length, 1);
  assert.ok(final.points.every((point) => isInsideBoundary(point, options, 0.01)));
  assert.ok(final.points.some((point) => point.role === "boundaryConnector"));
  const svg = generatePattern({ totalWidth: 60, totalHeight: 60, shapeType: "imported", importedBoundary });
  assert.equal((svg.match(/<path/g) ?? []).length, 1);
  assert.equal(metadata(svg).grammar.shapeType, "imported");
});

test("boundary clipping preserves source order across chunks", () => {
  const options = { width: 10, height: 10, shapeType: "diamond" as const };
  const result = clipPathToBoundaryChunks([
    { x: 5, y: 5, role: "structural" as const },
    { x: 10, y: 5, role: "structural" as const },
    { x: 12, y: 5, role: "structural" as const },
    { x: 12, y: 6, role: "structural" as const },
    { x: 5, y: 6, role: "structural" as const },
    { x: 4, y: 6, role: "structural" as const }
  ], options);
  assert.equal(result.chunks.length, 2);
  assert.ok(result.chunks[0].sourceStartIndex < result.chunks[1].sourceStartIndex);
  assert.deepEqual(result.chunks[0].points[0], { x: 5, y: 5, role: "structural" });
  assert.deepEqual(result.chunks[1].points.at(-1), { x: 4, y: 6, role: "structural" });
});

test("boundary clipping does not spatially reconnect separate re-entry chunks", () => {
  const options = { width: 10, height: 10, shapeType: "diamond" as const };
  const result = clipPathToBoundaryChunks([
    { x: 5, y: 1, role: "structural" as const },
    { x: 5, y: -2, role: "structural" as const },
    { x: 5.1, y: -2, role: "structural" as const },
    { x: 5.1, y: 1, role: "structural" as const }
  ], options);
  assert.equal(result.chunks.length, 2);
  assert.equal(result.travelMoves.length, 1);
  assert.notDeepEqual(result.chunks[0].points.at(-1), result.chunks[1].points[0]);
});

test("boundary clipping splits exit and re-entry into ordered visible chunks", () => {
  const options = { width: 10, height: 10, shapeType: "circle" as const };
  const result = clipPathToBoundaryChunks([
    { x: 5, y: 5, role: "structural" as const },
    { x: 11, y: 5, role: "structural" as const },
    { x: 11, y: 6, role: "structural" as const },
    { x: 5, y: 6, role: "structural" as const }
  ], options);
  assert.equal(result.chunks.length, 2);
  assert.ok(result.chunks[0].sourceEndIndex < result.chunks[1].sourceEndIndex);
  assert.ok(result.chunks[0].points.every((point) => isInsideBoundary(point, options)));
  assert.ok(result.chunks[1].points.every((point) => isInsideBoundary(point, options)));
});

test("boundary intersections are structural and preserved near the edge", () => {
  const options = { width: 10, height: 10, shapeType: "circle" as const };
  const result = clipPathToBoundaryChunks([
    { x: 5, y: 5, role: "structural" as const },
    { x: 11, y: 5, role: "structural" as const }
  ], options);
  const edgePoint = result.chunks[0].points.at(-1)!;
  assert.equal(edgePoint.role, "boundary");
  assert.equal(Number(edgePoint.x.toFixed(3)), 10);
  assert.equal(Number(edgePoint.y.toFixed(3)), 5);
});

test("boundary reconnection turns clipped chunks into one continuous path", () => {
  const options = { width: 10, height: 10, shapeType: "diamond" as const };
  const clipped = clipPathToBoundaryChunks([
    { x: 5, y: 1, role: "structural" as const },
    { x: 5, y: -2, role: "structural" as const },
    { x: 6, y: -2, role: "structural" as const },
    { x: 5, y: 5, role: "structural" as const }
  ], options);
  const connected = connectClippedChunksAlongBoundary(clipped.chunks, options);
  assert.equal(clipped.chunks.length, 2);
  assert.equal(connected.filter((point) => point.role === "boundaryConnector").length > 0, true);
  assert.ok(connected.every((point) => isInsideBoundary(point, options)));
});

test("final boundary cleanup merges near-duplicate boundary points", () => {
  const options = { width: 10, height: 10, shapeType: "circle" as const, minPointDistance: 0.5 };
  const cleaned = cleanupBoundaryConnectedPath([
    { x: 10, y: 5, role: "boundary" as const },
    { x: 9.98, y: 5.01, role: "boundaryConnector" as const },
    { x: 9.5, y: 5, role: "boundaryConnector" as const },
    { x: 5, y: 5, role: "structural" as const }
  ], options);
  assert.equal(cleaned.length, 3);
  assert.ok(cleaned.every((point) => isInsideBoundary(point, options)));
});

test("final boundary cleanup adjusts a close boundary point before deleting it", () => {
  const options = {
    width: 10,
    height: 10,
    shapeType: "circle" as const,
    minPointDistance: 1,
    maxBoundaryAdjustment: 2,
    boundaryCleanupMode: "adjust-then-delete" as const
  };
  const cleaned = cleanupBoundaryConnectedPath([
    { x: 9.8, y: 5, role: "structural" as const },
    { x: 10, y: 5, role: "boundary" as const },
    { x: 5, y: 5, role: "structural" as const }
  ], options);
  assert.equal(cleaned.length, 3);
  assert.equal(cleaned[1].role, "boundary");
  assert.ok(segmentLength(cleaned[0], cleaned[1]) >= 1);
  assert.ok(segmentLength({ x: 10, y: 5 }, cleaned[1]) <= 2);
  assert.ok(cleaned.every((point) => isInsideBoundary(point, options)));
});

test("final boundary cleanup can project a near-edge internal point to the boundary", () => {
  const options = {
    width: 10,
    height: 10,
    shapeType: "circle" as const,
    minPointDistance: 1,
    maxBoundaryAdjustment: 0.5,
    boundaryCleanupMode: "adjust-then-delete" as const
  };
  const cleaned = cleanupBoundaryConnectedPath([
    { x: 9, y: 5, role: "structural" as const },
    { x: 9.7, y: 5, role: "intermediate" as const },
    { x: 5, y: 5, role: "structural" as const }
  ], options);
  assert.equal(cleaned.length, 3);
  assert.equal(cleaned[1].role, "boundary");
  assert.equal(Number(cleaned[1].x.toFixed(3)), 10);
  assert.ok(cleaned.every((point) => isInsideBoundary(point, options)));
});

test("final boundary cleanup falls back to delete when adjustment is disabled", () => {
  const options = {
    width: 10,
    height: 10,
    shapeType: "circle" as const,
    minPointDistance: 1,
    boundaryCleanupMode: "delete" as const
  };
  const cleaned = cleanupBoundaryConnectedPath([
    { x: 5, y: 5, role: "structural" as const },
    { x: 5.1, y: 5, role: "intermediate" as const },
    { x: 7, y: 5, role: "structural" as const }
  ], options);
  assert.deepEqual(cleaned.map(({ x, y }) => ({ x, y })), [
    { x: 5, y: 5 },
    { x: 7, y: 5 }
  ]);
});

test("final boundary cleanup keeps connector points on the boundary and preserves one path", () => {
  const final = generateFinalPatternPoints({
    columns: 8,
    rows: 8,
    totalWidth: 80,
    totalHeight: 80,
    shapeType: "circle",
    minPointDistance: 0.4
  });
  const options = { width: final.width, height: final.height, inset: final.strokeWidth, shapeType: "circle" as const };
  assert.equal(final.visualPolylines.length, 1);
  assert.ok(final.points.every((point) => isInsideBoundary(point, options)));
  assert.ok(final.points.filter((point) => point.role === "boundaryConnector").every((point) => {
    const normalized = Math.hypot((point.x - final.width / 2) / (final.width / 2 - final.strokeWidth), (point.y - final.height / 2) / (final.height / 2 - final.strokeWidth));
    return Math.abs(normalized - 1) < 0.02;
  }));
});

test("clipped final pattern has one continuous visible path inside the requested shape", () => {
  const final = generateFinalPatternPoints({ totalWidth: 80, totalHeight: 80, shapeType: "diamond" });
  const options = { width: final.width, height: final.height, inset: final.strokeWidth, shapeType: "diamond" as const };
  assert.equal(final.visualPolylines.length, 1);
  assert.equal(final.visualPathGroups.length, 1);
  assert.ok(final.visualPolylines.flat().every((point) => isInsideBoundary(point, options)));
  assert.ok(final.points.some((point) => point.role === "boundaryConnector"));
});

test("boundary-reconnected clipping keeps original sequence order for structural points", () => {
  const final = generateFinalPatternPoints({ columns: 8, rows: 8, totalWidth: 80, totalHeight: 80, shapeType: "circle" });
  const sequenceIndexes = final.points
    .filter((point) => point.role !== "boundaryConnector")
    .map((point) => point.sequenceIndex)
    .filter((value): value is number => value !== undefined);
  const sorted = sequenceIndexes.slice().sort((a, b) => a - b);
  assert.deepEqual(sequenceIndexes, sorted);
});

test("clipped SVG exports one continuous path instead of separate column paths", () => {
  const svg = generatePattern({ columns: 10, rows: 10, totalWidth: 100, totalHeight: 100, shapeType: "diamond" });
  const paths = svg.match(/<path/g) ?? [];
  assert.equal(paths.length, 1);
  assert.equal(metadata(svg).exportReport.pathCount, 1);
  assert.ok(metadata(svg).boundaryConnectorCount > 0);
});

test("repeatBack false keeps every traversal column top to bottom", () => {
  assert.deepEqual(Array.from({ length: 5 }, (_, index) => columnDirection(index, false)), [
    "topToBottom", "topToBottom", "topToBottom", "topToBottom", "topToBottom"
  ]);
});

test("repeatBack true alternates traversal column direction", () => {
  assert.deepEqual(Array.from({ length: 5 }, (_, index) => columnDirection(index, true)), [
    "topToBottom", "bottomToTop", "topToBottom", "bottomToTop", "topToBottom"
  ]);
});

test("reversing a column changes only point order, never coordinates", () => {
  const blocks = [
    [{ x: 0, y: 0, role: "structural" as const }, { x: -1, y: 1, role: "structural" as const }, { x: 0, y: 2, role: "structural" as const }],
    [{ x: 0, y: 3, role: "structural" as const }, { x: -1, y: 4, role: "structural" as const }, { x: 0, y: 5, role: "structural" as const }]
  ];
  const normal = orderColumnBlocks(blocks, "topToBottom");
  const reversed = orderColumnBlocks(blocks, "bottomToTop");
  const coordinates = (points: typeof normal) => points.map(({ x, y }) => `${x},${y}`).sort();
  assert.deepEqual(coordinates(reversed), coordinates(normal));
  assert.deepEqual(reversed.map(({ x, y }) => ({ x, y })), normal.slice().reverse().map(({ x, y }) => ({ x, y })));
});

test("repeatBack true generates only horizontal zig-zag columns", () => {
  const final = generateFinalPatternPoints({ columns: 4, rows: 5, repeatBack: true, verticalZigzagPasses: 9 });
  assert.ok(final.points.every((point) => point.source !== "verticalZigzag"));
  assert.ok(final.points.some((point) => point.source === "horizontalZigzag"));
  assert.ok(final.points.every((point) => point.source === "horizontalZigzag" || point.source === "connector"));
  assert.ok(final.points.every((point) => point.role !== "travel"));
  assert.equal(final.visualPolylines.length, 1);
});

test("repeatBack true ignores vertical zig-zag parameters", () => {
  const baseConfig = { columns: 4, rows: 5, repeatBack: true };
  const low = generateFinalPatternPoints({ ...baseConfig, verticalZigzagWidth: 0.4, verticalZigzagPasses: 1, verticalConnectorDiagonalOffsetY: 0 });
  const high = generateFinalPatternPoints({ ...baseConfig, verticalZigzagWidth: 9, verticalZigzagPasses: 12, verticalConnectorDiagonalOffsetY: 20 });
  const coordinates = (points: typeof low.points) => points.map(({ x, y }) => ({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) }));
  assert.deepEqual(coordinates(high.points), coordinates(low.points));
});

function repeatBackColumnSegments(points: ReturnType<typeof generateFinalPatternPoints>["points"]) {
  const segments: typeof points[] = [];
  let current: typeof points = [];
  for (const point of points) {
    if (point.source === "connector") {
      if (current.length) segments.push(current);
      current = [];
      continue;
    }
    if (point.source === "horizontalZigzag") current.push(point);
  }
  if (current.length) segments.push(current);
  return segments;
}

test("repeatBack true alternates actual horizontal column construction direction", () => {
  const final = generateFinalPatternPoints({ columns: 4, rows: 5, repeatBack: true });
  const segments = repeatBackColumnSegments(final.points);
  assert.equal(segments.length, 4);
  segments.forEach((segment, index) => {
    const firstY = segment[0].y;
    const lastY = segment.at(-1)!.y;
    if (index % 2 === 0) assert.ok(firstY < lastY);
    else assert.ok(firstY > lastY);
  });
});

test("repeatBack true has no long vertical travel outside horizontal columns", () => {
  const final = generateFinalPatternPoints({ columns: 5, rows: 8, repeatBack: true, offsetY: 6 });
  for (let index = 1; index < final.points.length; index++) {
    const point = final.points[index];
    if (point.source !== "connector") continue;
    const previous = final.points[index - 1];
    assert.ok(Math.abs(point.y - previous.y) <= final.grammar.stepY);
  }
});

test("repeatBack export uses the exact final ordered point list", () => {
  const config = { columns: 3, rows: 5, repeatBack: true, verticalZigzagPasses: 1 };
  const final = generateFinalPatternPoints(config);
  const exported = generatedPoints(generatePattern(config));
  const roundedFinal = final.visualPolylines.flat().map(({ x, y }) => ({
    x: Number(x.toFixed(3)),
    y: Number(y.toFixed(3))
  }));
  assert.deepEqual(exported, roundedFinal);
  assert.equal((generatePattern(config).match(/<polyline/g) ?? []).length, final.visualPolylines.length);
});

test("web preview injects the exported SVG directly and uses no raster surface", () => {
  const html = readFileSync(resolve("web/index.html"), "utf8");
  const app = readFileSync(resolve("web/app.js"), "utf8");
  const css = readFileSync(resolve("web/style.css"), "utf8");
  assert.doesNotMatch(html, /<canvas|<img/i);
  assert.match(app, /preview\.innerHTML = `<div class="preview-layer">/);
  assert.match(app, /\$\{makeGridSvg\(gridWidth, gridHeight\)\}\$\{currentSvg\}/);
  assert.match(app, /new Blob\(\[currentSvg\]/);
  assert.match(app, /svg\.setAttribute\("viewBox"/);
  assert.match(app, /Math\.max\(0\.2, Math\.min\(8/);
  assert.match(app, /preview\.innerHTML = `<div class="preview-layer">[\s\S]*resetView\(\)/);
  assert.match(app, /setTimeout\(update, 250\)/);
  assert.match(app, /activeRequest\?\.abort\(\)/);
  assert.match(app, /version !== requestVersion/);
  assert.match(app, /const svgCache = new Map\(\)/);
  assert.match(html, /name="exportCompatibilityMode"/);
  assert.match(html, /name="parameterScalePercent"/);
  assert.match(html, /id="load-svg"/);
  assert.match(html, /name="horizontalZigzagInterline"/);
  assert.match(html, /name="verticalZigzagInterline"/);
  assert.match(html, /name="maxStitchLength"/);
  assert.match(html, /name="boundaryCleanupMode"/);
  assert.match(html, /name="maxBoundaryAdjustment"/);
  assert.match(html, /id="boundary-file"/);
  assert.match(html, /id="boundary-choice"/);
  assert.match(html, /id="boundary-scale-mode"/);
  assert.match(html, /id="boundary-custom-width"/);
  assert.match(html, /id="boundary-custom-height"/);
  assert.match(html, /value="imported"/);
  assert.match(html, /Preset condivisi/);
  assert.doesNotMatch(html, /name="horizontalZigzagPasses"/);
  assert.doesNotMatch(html, /name="verticalZigzagPasses"/);
  assert.match(app, /metadata\.exportReport/);
  assert.match(app, /loadParametersFromSvgText/);
  assert.match(app, /metadata\.sourceConfig/);
  assert.match(app, /makeGridSvg/);
  assert.match(app, /gridMinorStepMm/);
  assert.match(app, /gridMajorStepMm/);
  assert.match(app, /fallbackExportReport/);
  assert.match(app, /renderExportReport/);
  assert.match(app, /\/api\/presets/);
  assert.match(app, /\/api\/import-boundary/);
  assert.match(app, /selectedImportedBoundary/);
  assert.match(app, /importBoundaryOptions/);
  assert.match(app, /effectiveScaleMode/);
  assert.match(html, /rg\/tokens\.css/);
  assert.match(html, /rg\/styles\/rg-components\.css/);
  assert.match(html, /class="report-panel"/);
  assert.match(css, /\.report-panel\s*\{/);
  assert.match(css, /\.grid-svg/);
  assert.match(css, /\.grid-major/);
  assert.match(css, /\.grid-minor/);
  assert.match(css, /\.canvas\s*\{[^}]*overflow:\s*hidden/);
  assert.doesNotMatch(css, /background-image:linear-gradient/);
  assert.doesNotMatch(css, /drop-shadow|filter\s*:|will-change/);
});

test("web server disables caching for UI and generated SVG", () => {
  const server = readFileSync(resolve("src/webServer.ts"), "utf8");
  assert.match(server, /cache-control/);
  assert.match(server, /no-store/);
  assert.match(server, /image\/svg\+xml[^}]+noStore/s);
  assert.match(server, /\/api\/presets/);
  assert.match(server, /\/api\/import-boundary/);
  assert.match(server, /pattern-presets\.json/);
  assert.match(server, /--host/);
});

test("small panel dimensions do not rescale real millimeter geometry", () => {
  const natural = generatedPoints(generatePattern({ columns: 5, rows: 5, stepX: 5, stepY: 12 }));
  const requestedSmall = generatedPoints(generatePattern({ columns: 5, rows: 5, stepX: 5, stepY: 12, totalWidth: 50, totalHeight: 50 }));
  assert.deepEqual(requestedSmall, natural);
  const svg = generatePattern({ columns: 5, rows: 5, stepX: 5, stepY: 12, totalWidth: 50, totalHeight: 50 });
  const width = Number(svg.match(/viewBox="0 0 ([\d.]+)/)?.[1]);
  const height = Number(svg.match(/viewBox="0 0 [\d.]+ ([\d.]+)"/)?.[1]);
  const bounds = pointBounds(requestedSmall);
  assert.ok(width >= bounds.maxX);
  assert.ok(height >= bounds.maxY);
});

test("horizontal block always starts and ends on its declared column x", () => {
  const points = generateHorizontalZigzag(10, 0, 8, 12, 1);
  assert.equal(points[0].x, 10);
  assert.equal(points.at(-1)!.x, 10);
  assert.equal(points[1].x, 2);
});

test("horizontal zig-zag offset moves only its declared origin to the left", () => {
  const base = generateModule(10, 12, "horizontal", 1, {
    horizontalZigzagWidth: 8,
    horizontalZigzagHeight: 12,
    horizontalZigzagPasses: 1,
    horizontalZigzagOffsetX: 0
  }).points;
  const offset = generateModule(10, 12, "horizontal", 1, {
    horizontalZigzagWidth: 8,
    horizontalZigzagHeight: 12,
    horizontalZigzagPasses: 1,
    horizontalZigzagOffsetX: 2
  }).points;
  assert.deepEqual(base.map(({ x, y }) => ({ x, y })), [
    { x: 5, y: 0 }, { x: -3, y: 6 }, { x: 5, y: 12 }
  ]);
  assert.deepEqual(offset.map(({ x, y }) => ({ x, y })), [
    { x: 3, y: 0 }, { x: -5, y: 6 }, { x: 3, y: 12 }
  ]);
});

test("vertical connector diagonal offset changes only shared block endpoints", () => {
  const blocks = [
    [{ x: 0, y: 0, role: "structural" as const }, { x: 1, y: 12, role: "structural" as const }],
    [{ x: 0, y: 12, role: "structural" as const }, { x: 1, y: 24, role: "structural" as const }]
  ];
  assert.deepEqual(adjustVerticalConnectorDiagonals(blocks, 0), blocks);
  const diagonal = adjustVerticalConnectorDiagonals(blocks, 4);
  assert.equal(diagonal[0].at(-1)!.y, 10);
  assert.equal(diagonal[1][0].y, 14);
  assert.notEqual(diagonal[0].at(-1)!.y, diagonal[1][0].y);
  assert.deepEqual(blocks[0].at(-1), { x: 1, y: 12, role: "structural" });
});

test("normal horizontal phase starts its rising traversal from the bottom on the column x", () => {
  const module = generateModule(5.2, 12, "horizontal", 1, {
    horizontalZigzagWidth: 5.5,
    horizontalZigzagHeight: 4.3,
    horizontalZigzagPasses: 1
  }).points;
  const rising = orderColumnBlocks([module], "bottomToTop");
  assert.equal(rising[0].x, 2.6);
  assert.equal(rising[0].y, 12);
  assert.equal(rising.at(-1)!.x, 2.6);
  assert.equal(rising.at(-1)!.y, 0);
});

test("final generated and exported points contain no consecutive duplicates", () => {
  const config = { columns: 5, rows: 5, repeatBack: false };
  const final = generateFinalPatternPoints(config).points;
  assert.equal(removeConsecutiveDuplicatePoints(final).length, final.length);
  const exported = generatedPoints(generatePattern(config));
  for (let index = 1; index < exported.length; index++) {
    assert.notDeepEqual(exported[index], exported[index - 1]);
  }
});

test("SVG exports preserveAspectRatio and does not rely on viewBox cropping", () => {
  const svg = generatePattern({ totalWidth: 50, totalHeight: 50 });
  assert.match(svg, /preserveAspectRatio="xMidYMid meet"/);
  const width = Number(svg.match(/viewBox="0 0 ([\d.]+)/)?.[1]);
  const height = Number(svg.match(/viewBox="0 0 [\d.]+ ([\d.]+)"/)?.[1]);
  assert.ok(generatedPoints(svg).every(({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height));
});

test("UI geometric parameters remain exact real millimeters in final points", () => {
  const final = generateFinalPatternPoints({
    columns: 2,
    rows: 2,
    stepX: 5,
    stepY: 12,
    horizontalZigzagWidth: 8,
    horizontalZigzagHeight: 12,
    horizontalZigzagPasses: 1,
    horizontalZigzagOffsetX: 2,
    verticalZigzagPasses: 1,
    totalWidth: 200,
    totalHeight: 200
  });
  assert.equal(Number((final.points.at(-1)!.x - final.points[0].x).toFixed(3)), 5);

  const firstHorizontal = generateHorizontalZigzag(10 - 2, 0, 8, 12, 1);
  assert.equal(firstHorizontal[0].x, 8);
  assert.equal(firstHorizontal[1].x, 0);
  assert.equal(firstHorizontal[2].x, 8);
  assert.equal(firstHorizontal.at(-1)!.y - firstHorizontal[0].y, 12);
  assert.equal(firstHorizontal[0].x - firstHorizontal[1].x, 8);
});

test("unintentional long travel jumps are split from visual polylines", () => {
  const segments = splitTravelJumps([
    { x: 0, y: 0 }, { x: 0, y: 10 }, { x: 0, y: 20 },
    { x: 100, y: 100 },
    { x: 100, y: 110 }, { x: 100, y: 120 }
  ]);
  assert.equal(segments.length, 2);
});

test("export report describes point count, bounds, file size and viewBox safety", () => {
  const svg = generatePattern({ columns: 4, rows: 4, stepX: 5, stepY: 12 });
  const report = metadata(svg).exportReport;
  assert.equal(report.compatibilityMode, "normal");
  assert.equal(report.totalPoints, generatedPoints(svg).length);
  assert.equal(report.polylineCount, 1);
  assert.equal(report.pathCount, 0);
  assert.ok(report.boundingBox.width > 0);
  assert.ok(report.boundingBox.height > 0);
  assert.ok(report.svgSizeMm.width >= report.boundingBox.maxX);
  assert.ok(report.svgSizeMm.height >= report.boundingBox.maxY);
  assert.ok(report.estimatedFileBytes > 0);
  assert.equal(report.outsideViewBox.count, 0);
  assert.ok(metadata(svg).parameters);
  assert.ok(metadata(svg).sourceConfig);
  assert.equal(metadata(svg).startRule.mode, "top-left-nearest-visible-endpoint");
  assert.ok(metadata(svg).startRule.startPoint);
});

test("illustrator-safe export uses path elements without changing real SVG size", () => {
  const normal = generatePattern({ columns: 4, rows: 4, stepX: 5, stepY: 12 });
  const safe = generatePattern({ columns: 4, rows: 4, stepX: 5, stepY: 12, exportCompatibilityMode: "illustrator-safe" });
  assert.equal((normal.match(/<polyline/g) ?? []).length, 1);
  assert.equal((safe.match(/<polyline/g) ?? []).length, 0);
  assert.equal((safe.match(/<path/g) ?? []).length, 1);
  assert.match(safe, / d="M/);
  assert.match(safe, /<path[^>]+stroke="#005f27"/);
  assert.match(safe, /<path[^>]+fill="none"/);
  assert.equal(metadata(safe).exportReport.compatibilityMode, "illustrator-safe");
  assert.equal(metadata(safe).exportReport.pathCount, 1);
  assert.equal(normal.match(/viewBox="([^"]+)"/)![1], safe.match(/viewBox="([^"]+)"/)![1]);
});

test("long polylines are split with overlap and never exceed the point limit", () => {
  const points = Array.from({ length: 12 }, (_, index) => ({ x: index, y: 0 }));
  const chunks = splitLongPolylines([points], 5);
  assert.deepEqual(chunks.map((chunk) => chunk.length), [5, 5, 4]);
  assert.deepEqual(chunks[1][0], chunks[0].at(-1));
  assert.deepEqual(chunks[2][0], chunks[1].at(-1));
  assert.ok(chunks.every((chunk) => chunk.length <= 5));
});

test("illustrator-safe export splits large patterns every 5000 points", () => {
  const svg = generatePattern({
    columns: 20,
    rows: 900,
    horizontalZigzagPasses: 1,
    verticalZigzagPasses: 1,
    exportCompatibilityMode: "illustrator-safe"
  });
  const paths = generatedPathPoints(svg);
  const report = metadata(svg).exportReport;
  assert.ok(paths.length > 1);
  assert.ok(paths.every((points) => points.length <= 5000));
  assert.equal(report.pathCount, paths.length);
  assert.equal(report.maxPointsPerPath, 5000);
  assert.ok(report.maxPointsInSinglePath <= 5000);
});
