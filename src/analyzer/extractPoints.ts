import type { Point, SvgGeometry } from "../grammar/types.ts";

const NUMBER = /[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi;

export function parseNumberList(value: string): number[] {
  return (value.match(NUMBER) ?? []).map(Number);
}

export function pointsFromPairs(value: string): Point[] {
  const numbers = parseNumberList(value);
  const points: Point[] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) points.push({ x: numbers[i], y: numbers[i + 1] });
  return points;
}

export function pointsFromPathData(data: string): Point[] {
  const tokens = data.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) ?? [];
  const points: Point[] = [];
  let i = 0, x = 0, y = 0, startX = 0, startY = 0, command = "";
  const parameterCount: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) command = tokens[i++];
    const upper = command.toUpperCase();
    if (upper === "Z") { x = startX; y = startY; points.push({ x, y }); command = ""; continue; }
    const count = parameterCount[upper];
    if (!count || i + count > tokens.length) break;
    const values = tokens.slice(i, i + count).map(Number);
    i += count;
    const relative = command === command.toLowerCase();
    if (upper === "H") x = relative ? x + values[0] : values[0];
    else if (upper === "V") y = relative ? y + values[0] : values[0];
    else {
      const endX = values[count - 2], endY = values[count - 1];
      x = relative ? x + endX : endX;
      y = relative ? y + endY : endY;
    }
    if (upper === "M") { startX = x; startY = y; command = relative ? "l" : "L"; }
    points.push({ x, y });
  }
  return points;
}

export function flattenPoints(geometries: SvgGeometry[]): Point[] {
  return geometries.flatMap((geometry) => geometry.points);
}
