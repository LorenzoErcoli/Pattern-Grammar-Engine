import type { Point } from "../grammar/types.ts";

const round = (value: number, precision = 1) => Number(value.toFixed(precision));

function recurringAxisDifferences(points: Point[], axis: "x" | "y"): Array<{ value: number; count: number }> {
  const values = [...new Set(points.map((point) => round(point[axis], 1)))].sort((a, b) => a - b);
  const counts = new Map<number, number>();
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < Math.min(values.length, i + 40); j++) {
      const delta = round(values[j] - values[i], 1);
      if (delta >= 1) counts.set(delta, (counts.get(delta) ?? 0) + 1);
    }
  }
  return [...counts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
}

function chooseStep(candidates: Array<{ value: number; count: number }>, expectedMin: number): number {
  const best = candidates.filter((item) => item.value >= expectedMin && item.value <= 20)
    .sort((a, b) => b.count - a.count || a.value - b.value)[0];
  return best?.value ?? expectedMin;
}

export function detectGrid(points: Point[]): { stepX: number; stepY: number; offsetY: number; confidence: number } {
  const xCandidates = recurringAxisDifferences(points, "x");
  const yCandidates = recurringAxisDifferences(points, "y");
  // Cannage exports contain dense construction lines; prefer the repeated cell-scale periods.
  const stepX = chooseStep(xCandidates, 4);
  const stepY = chooseStep(yCandidates, 8);
  const confidence = Math.min(0.98, 0.45 + Math.log10((xCandidates[0]?.count ?? 1) + (yCandidates[0]?.count ?? 1)) / 5);
  return { stepX, stepY, offsetY: round(stepY / 2, 2), confidence: round(confidence, 2) };
}
