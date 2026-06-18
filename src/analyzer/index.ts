import type { PatternAnalysis, Point } from "../grammar/types.ts";
import { flattenPoints } from "./extractPoints.ts";
import { parseSvg } from "./parseSvg.ts";
import { detectGrid } from "./detectGrid.ts";
import { detectModule } from "./detectModule.ts";
import { analyzeSegments } from "./analyzeRepetition.ts";
import { detectTraversal } from "./detectTraversal.ts";

function boundingBox(points: Point[]) {
  const xs = points.map((point) => point.x), ys = points.map((point) => point.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function analyzeSvg(svgFilePath: string): PatternAnalysis {
  const parsed = parseSvg(svgFilePath);
  const points = flattenPoints(parsed.geometries);
  if (!points.length) throw new Error("SVG contains no supported geometry points");
  const grid = detectGrid(points);
  const module = detectModule(points, grid.stepX, grid.stepY);
  const repetition = analyzeSegments(points);
  const traversal = detectTraversal(parsed.geometries, points);
  return {
    viewBox: parsed.viewBox,
    points,
    boundingBox: boundingBox(points),
    estimatedGrid: { stepX: grid.stepX, stepY: grid.stepY, offsetY: grid.offsetY },
    estimatedModule: { width: module.width, height: module.height, localPoints: module.localPoints },
    connectors: { localPoints: [{ x: 0, y: grid.stepY / 2 }, { x: grid.stepX, y: grid.stepY / 2 }] },
    confidence: { grid: grid.confidence, module: module.confidence, repetition: repetition.confidence },
    metrics: { pointCount: points.length, elementCount: parsed.geometries.length, recurringDistances: repetition.recurringDistances, recurringAngles: repetition.recurringAngles },
    traversal,
    notes: [
      "The source geometry is analyzed as evidence; generation does not replay its point stream.",
      "Grid periods are inferred from recurring coordinate differences.",
      "The local module is represented by frequent modulo-grid point positions.",
      "Connector geometry is synthesized as a grammar rule and can be disabled.",
      "The source is one continuous traversal; recurring oriented segment sequences are analyzed as temporal grammar."
    ]
  };
}
