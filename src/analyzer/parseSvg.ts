import { readFileSync } from "node:fs";
import type { ParsedSvg, SvgGeometry, ViewBox } from "../grammar/types.ts";
import { parseNumberList, pointsFromPairs, pointsFromPathData } from "./extractPoints.ts";

function attribute(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"))?.[1];
}

export function parseSvgText(source: string): ParsedSvg {
  const svgTag = source.match(/<svg\b[^>]*>/i)?.[0];
  if (!svgTag) throw new Error("Invalid SVG: missing <svg> element");
  const viewBoxValues = parseNumberList(attribute(svgTag, "viewBox") ?? "");
  const viewBox: ViewBox = viewBoxValues.length === 4
    ? { x: viewBoxValues[0], y: viewBoxValues[1], width: viewBoxValues[2], height: viewBoxValues[3] }
    : { x: 0, y: 0, width: Number(attribute(svgTag, "width") ?? 0), height: Number(attribute(svgTag, "height") ?? 0) };
  const geometries: SvgGeometry[] = [];
  for (const match of source.matchAll(/<(polyline|polygon|line|path)\b[^>]*>/gi)) {
    const type = match[1].toLowerCase() as SvgGeometry["type"];
    const tag = match[0];
    let points = type === "path" ? pointsFromPathData(attribute(tag, "d") ?? "") : pointsFromPairs(attribute(tag, "points") ?? "");
    if (type === "line") points = [
      { x: Number(attribute(tag, "x1") ?? 0), y: Number(attribute(tag, "y1") ?? 0) },
      { x: Number(attribute(tag, "x2") ?? 0), y: Number(attribute(tag, "y2") ?? 0) }
    ];
    geometries.push({ type, points, closed: type === "polygon" || /[zZ]\s*$/.test(attribute(tag, "d") ?? "") });
  }
  return { viewBox, geometries, source };
}

export function parseSvg(svgFilePath: string): ParsedSvg {
  return parseSvgText(readFileSync(svgFilePath, "utf8"));
}
