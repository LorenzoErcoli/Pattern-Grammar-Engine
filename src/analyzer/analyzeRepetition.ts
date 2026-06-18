import type { Point } from "../grammar/types.ts";

const rounded = (value: number, precision = 1) => Number(value.toFixed(precision));

export function analyzeSegments(points: Point[]) {
  const distances = new Map<number, number>();
  const angles = new Map<number, number>();
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    const distance = rounded(Math.hypot(dx, dy));
    const angle = rounded(((Math.atan2(dy, dx) * 180 / Math.PI) + 180) % 180, 0);
    if (distance > 0) distances.set(distance, (distances.get(distance) ?? 0) + 1);
    angles.set(angle, (angles.get(angle) ?? 0) + 1);
  }
  const top = (map: Map<number, number>, limit: number) => [...map.entries()]
    .map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count).slice(0, limit);
  const recurringDistances = top(distances, 15);
  const recurringAngles = top(angles, 12);
  const dominant = recurringDistances.slice(0, 5).reduce((sum, item) => sum + item.count, 0);
  return { recurringDistances, recurringAngles, confidence: rounded(Math.min(0.99, dominant / Math.max(1, points.length) + 0.45), 2) };
}
