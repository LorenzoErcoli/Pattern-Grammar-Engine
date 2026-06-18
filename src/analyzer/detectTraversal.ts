import type { Point, SvgGeometry } from "../grammar/types.ts";

function token(a: Point, b: Point): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ay > ax * 2) return dy > 0 ? "V+" : "V-";
  if (ax > ay * 2) return dx > 0 ? "H+" : "H-";
  return `${dx >= 0 ? "R" : "L"}${dy >= 0 ? "D" : "U"}`;
}

export function detectTraversal(geometries: SvgGeometry[], points: Point[]) {
  const tokens = points.slice(1).map((point, index) => token(points[index], point));
  const classes = new Map<string, number>();
  for (const item of tokens) classes.set(item, (classes.get(item) ?? 0) + 1);

  const sequences = new Map<string, number>();
  for (let index = 0; index <= tokens.length - 8; index++) {
    const sequence = tokens.slice(index, index + 8).join(" ");
    sequences.set(sequence, (sequences.get(sequence) ?? 0) + 1);
  }
  return {
    continuous: geometries.length === 1 && geometries[0].type === "polyline",
    segmentClasses: Object.fromEntries([...classes.entries()].sort((a, b) => b[1] - a[1])),
    recurringSequences: [...sequences.entries()]
      .map(([sequence, count]) => ({ sequence, count }))
      .filter((item) => item.count > 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
  };
}
