import type { Point } from "../grammar/types.ts";

const round = (value: number) => Number(value.toFixed(3));

export function detectModule(points: Point[], stepX: number, stepY: number): { width: number; height: number; localPoints: Point[]; confidence: number } {
  const buckets = new Map<string, { point: Point; count: number }>();
  for (const point of points) {
    const local = { x: round(((point.x % stepX) + stepX) % stepX), y: round(((point.y % stepY) + stepY) % stepY) };
    const key = `${local.x.toFixed(1)},${local.y.toFixed(1)}`;
    const entry = buckets.get(key);
    if (entry) entry.count++;
    else buckets.set(key, { point: local, count: 1 });
  }
  const frequent = [...buckets.values()].sort((a, b) => b.count - a.count);
  const threshold = Math.max(2, frequent[Math.min(20, frequent.length - 1)]?.count ?? 2);
  const localPoints = frequent.filter((entry) => entry.count >= threshold).slice(0, 80).map((entry) => entry.point)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  return { width: stepX, height: stepY, localPoints, confidence: Number(Math.min(0.95, localPoints.length / 40).toFixed(2)) };
}
