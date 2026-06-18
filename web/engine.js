// src/grammar/patternGrammar.ts
function passesFromLinearInterline(span, interline) {
  if (interline <= 0 || span <= interline) return 1;
  return Math.max(1, Math.round(span / interline));
}
function verticalPassesFromInterline(width, interline) {
  if (interline <= 0 || width <= interline) return 1;
  return Math.max(2, Math.round(width / interline) + 1);
}
function resolvePatternGrammar(config) {
  const analysis = config.sourceAnalysis;
  const parameterScalePercent = config.parameterScalePercent ?? 100;
  const parameterScale = Math.max(1e-3, parameterScalePercent / 100);
  const scaled = (value) => value * parameterScale;
  const horizontalZigzagWidth = scaled(config.horizontalZigzagWidth ?? config.horizontalCordWidth ?? 5.5);
  const horizontalZigzagHeight = scaled(config.horizontalZigzagHeight ?? 4.3);
  const horizontalZigzagPasses = config.horizontalZigzagInterline !== void 0 ? passesFromLinearInterline(horizontalZigzagHeight, config.horizontalZigzagInterline) : Math.max(1, Math.floor(config.horizontalZigzagPasses ?? config.horizontalZigzagCount ?? config.density ?? 4));
  const horizontalZigzagInterline = config.horizontalZigzagInterline ?? (horizontalZigzagPasses > 0 ? horizontalZigzagHeight / horizontalZigzagPasses : horizontalZigzagHeight);
  const horizontalZigzagSpacing = scaled(config.horizontalZigzagSpacing ?? config.cellHeight ?? config.moduleHeight ?? analysis?.estimatedGrid.stepY ?? 12);
  const verticalZigzagWidth = scaled(config.verticalZigzagWidth ?? 1.2);
  const verticalZigzagPasses = config.verticalZigzagInterline !== void 0 ? verticalPassesFromInterline(verticalZigzagWidth, config.verticalZigzagInterline) : Math.max(1, Math.floor(config.verticalZigzagPasses ?? config.density ?? 2));
  const verticalZigzagInterline = config.verticalZigzagInterline ?? (verticalZigzagPasses > 1 ? verticalZigzagWidth / (verticalZigzagPasses - 1) : verticalZigzagWidth);
  const minPointDistance = scaled(Math.max(0, config.minPointDistance ?? config.minSegmentLength ?? 0));
  const maxStitchLength = Math.max(0, config.maxStitchLength ?? 0);
  const moduleWidth = scaled(config.cellWidth ?? config.moduleWidth ?? analysis?.estimatedGrid.stepX ?? 5.2);
  const moduleHeight = horizontalZigzagSpacing;
  const stepX = config.stepX !== void 0 ? scaled(config.stepX) : moduleWidth;
  const stepY = config.stepY !== void 0 ? scaled(config.stepY) : horizontalZigzagSpacing;
  const changesGeometry = config.cellWidth !== void 0 || config.cellHeight !== void 0 || config.moduleWidth !== void 0 || config.moduleHeight !== void 0 || config.horizontalZigzagSpacing !== void 0 || config.horizontalZigzagWidth !== void 0 || config.horizontalZigzagHeight !== void 0 || config.horizontalZigzagInterline !== void 0 || config.parameterScalePercent !== void 0 || config.verticalZigzagPasses !== void 0 || config.verticalZigzagInterline !== void 0;
  return {
    columns: Math.max(1, Math.floor(config.columns ?? (config.totalWidth ? Math.ceil(config.totalWidth / stepX) + 2 : 5))),
    rows: Math.max(1, Math.floor(config.rows ?? (config.totalHeight ? Math.ceil(config.totalHeight / stepY) + 2 : 5))),
    totalWidth: config.totalWidth,
    totalHeight: config.totalHeight,
    parameterScalePercent,
    stepX,
    stepY,
    offsetY: config.offsetY !== void 0 ? scaled(config.offsetY) : !changesGeometry && analysis?.estimatedGrid.offsetY !== void 0 ? scaled(analysis.estimatedGrid.offsetY) : stepY / 2,
    moduleWidth,
    moduleHeight,
    horizontalZigzagWidth,
    horizontalZigzagHeight,
    horizontalZigzagInterline,
    horizontalZigzagPasses,
    horizontalZigzagOffsetX: scaled(config.horizontalZigzagOffsetX ?? 0),
    horizontalZigzagSpacing,
    verticalZigzagWidth,
    verticalZigzagInterline,
    verticalZigzagPasses,
    verticalConnectorDiagonalOffsetY: scaled(config.verticalConnectorDiagonalOffsetY ?? 0),
    scale: config.scale ?? 1,
    strokeWidth: scaled(config.strokeWidth ?? 0.3),
    useConnectors: config.useConnectors ?? true,
    repeatBack: config.repeatBack ?? false,
    minSegmentLength: minPointDistance,
    minPointDistance,
    maxStitchLength,
    preserveSharpAngles: config.preserveSharpAngles ?? true,
    angleThresholdDeg: config.angleThresholdDeg ?? 35,
    horizontalAngleDeg: config.horizontalAngleDeg ?? 0,
    alternateHorizontalAngle: config.alternateHorizontalAngle ?? false,
    columnWaveAmplitude: scaled(config.columnWaveAmplitude ?? 0),
    columnWaveFrequency: config.columnWaveFrequency ?? 0.1,
    columnWavePhase: config.columnWavePhase ?? 0,
    shapeType: config.shapeType ?? "none",
    boundaryCleanupMode: config.boundaryCleanupMode ?? "adjust-then-delete",
    maxBoundaryAdjustment: config.maxBoundaryAdjustment !== void 0 && config.maxBoundaryAdjustment > 0 ? Math.max(0, config.maxBoundaryAdjustment) : minPointDistance,
    exportCompatibilityMode: config.exportCompatibilityMode ?? "normal"
  };
}

// src/exporter/svgExporter.ts
var number = (value) => Number(value.toFixed(3));
var points = (value) => value.map((point) => `${number(point.x)},${number(point.y)}`).join(" ");
var pathData = (value) => value.map((point, index) => `${index === 0 ? "M" : "L"}${number(point.x)} ${number(point.y)}`).join(" ");
var subpathData = (value) => value.map(pathData).join(" ");
var dataAttributes = (value = {}) => Object.entries(value).filter((entry) => entry[1] !== void 0).map(([key, attributeValue]) => ` data-${key}="${escapeXml(String(attributeValue))}"`).join("");
function exportSvg(options) {
  const metadata = options.metadata ? `
  <metadata>${escapeXml(JSON.stringify(options.metadata))}</metadata>` : "";
  const elementType = options.elementType ?? "polyline";
  const inlineStyle = options.inlineStyles ? ` fill="none" stroke="#005f27" stroke-width="${number(options.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"` : "";
  const lines = options.polylines.map((line) => {
    const className = line.className ? ` class="${line.className}"` : "";
    const data = dataAttributes(line.dataAttributes);
    const subpaths = line.subpaths ?? (line.points ? [line.points] : []);
    return elementType === "path" || line.subpaths ? `  <path${className}${data}${inlineStyle} d="${subpathData(subpaths)}"/>` : `  <polyline${className}${data}${inlineStyle} points="${points(subpaths[0] ?? [])}"/>`;
  }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${number(options.width)}mm" height="${number(options.height)}mm" viewBox="0 0 ${number(options.width)} ${number(options.height)}" preserveAspectRatio="xMidYMid meet">${metadata}
  <style>polyline,path{fill:none;stroke:#005f27;stroke-width:${number(options.strokeWidth)};stroke-linecap:round;stroke-linejoin:round}</style>
${lines}
</svg>
`;
}
function escapeXml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// src/generator/applyBoundary.ts
var EPSILON = 1e-9;
var samePoint = (a, b, tolerance = 1e-4) => Math.hypot(b.x - a.x, b.y - a.y) <= tolerance;
function metrics(options) {
  const inset = Math.max(0, options.inset ?? 0);
  const cx = options.width / 2;
  const cy = options.height / 2;
  return {
    cx,
    cy,
    rx: Math.max(1e-3, cx - inset),
    ry: Math.max(1e-3, cy - inset)
  };
}
function isInsideBoundary(point, options, tolerance = 1e-7) {
  if (options.shapeType === "none" || options.shapeType === "rectangle") return true;
  const { cx, cy, rx, ry } = metrics(options);
  const nx = (point.x - cx) / rx;
  const ny = (point.y - cy) / ry;
  return options.shapeType === "circle" ? nx * nx + ny * ny <= 1 + tolerance : Math.abs(nx) + Math.abs(ny) <= 1 + tolerance;
}
function circleSegmentInterval(a, b, options) {
  const { cx, cy, rx, ry } = metrics(options);
  const x0 = (a.x - cx) / rx;
  const y0 = (a.y - cy) / ry;
  const dx = (b.x - a.x) / rx;
  const dy = (b.y - a.y) / ry;
  const qa = dx * dx + dy * dy;
  const qb = 2 * (x0 * dx + y0 * dy);
  const qc = x0 * x0 + y0 * y0 - 1;
  if (Math.abs(qa) <= EPSILON) return qc <= 0 ? [0, 1] : void 0;
  const discriminant = qb * qb - 4 * qa * qc;
  if (discriminant < -EPSILON) return qc <= 0 ? [0, 1] : void 0;
  const root = Math.sqrt(Math.max(0, discriminant));
  const t1 = (-qb - root) / (2 * qa);
  const t2 = (-qb + root) / (2 * qa);
  const start = Math.max(0, Math.min(t1, t2));
  const end = Math.min(1, Math.max(t1, t2));
  return start <= end + EPSILON ? [Math.max(0, start), Math.min(1, end)] : void 0;
}
function diamondSegmentInterval(a, b, options) {
  const { cx, cy, rx, ry } = metrics(options);
  const x0 = (a.x - cx) / rx;
  const y0 = (a.y - cy) / ry;
  const dx = (b.x - a.x) / rx;
  const dy = (b.y - a.y) / ry;
  const planes = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
  ];
  let enter = 0;
  let exit = 1;
  for (const [nx, ny] of planes) {
    const value = nx * x0 + ny * y0 - 1;
    const delta = nx * dx + ny * dy;
    if (Math.abs(delta) <= EPSILON) {
      if (value > EPSILON) return void 0;
      continue;
    }
    const t = -value / delta;
    if (delta > 0) exit = Math.min(exit, t);
    else enter = Math.max(enter, t);
    if (enter > exit + EPSILON) return void 0;
  }
  return [Math.max(0, enter), Math.min(1, exit)];
}
function segmentInterval(a, b, options) {
  if (options.shapeType === "none" || options.shapeType === "rectangle") return [0, 1];
  return options.shapeType === "circle" ? circleSegmentInterval(a, b, options) : diamondSegmentInterval(a, b, options);
}
function pointAt(a, b, t) {
  if (t <= EPSILON) return a;
  if (t >= 1 - EPSILON) return b;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    role: "boundary",
    source: b.source ?? a.source,
    columnIndex: b.columnIndex ?? a.columnIndex,
    blockIndex: b.blockIndex ?? a.blockIndex,
    sequenceIndex: b.sequenceIndex ?? a.sequenceIndex
  };
}
function appendUnique(points2, point) {
  if (!points2.length || !samePoint(points2.at(-1), point)) points2.push(point);
}
function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
function turnAngleDeg(previous, current, next) {
  const ax = current.x - previous.x;
  const ay = current.y - previous.y;
  const bx = next.x - current.x;
  const by = next.y - current.y;
  const length = Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (!length) return 0;
  const cosine = Math.max(-1, Math.min(1, (ax * bx + ay * by) / length));
  return Math.acos(cosine) * 180 / Math.PI;
}
function segmentStaysInside(a, b, options) {
  const samples = 6;
  for (let index = 0; index <= samples; index++) {
    const t = index / samples;
    if (!isInsideBoundary({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t
    }, options, 1e-5)) return false;
  }
  return true;
}
function boundaryLike(point) {
  return point.role === "boundary" || point.role === "boundaryConnector";
}
function removableBoundaryPoint(previous, current, next, options) {
  if (!boundaryLike(current)) return false;
  if (!segmentStaysInside(previous, next, options)) return false;
  if (current.role === "boundaryConnector" && turnAngleDeg(previous, current, next) >= 35) return false;
  return true;
}
function validAdjustedPoint(previous, candidate, next, options, minPointDistance) {
  return distance(previous, candidate) >= minPointDistance && distance(candidate, next) >= minPointDistance && isInsideBoundary(candidate, options, 1e-5) && segmentStaysInside(previous, candidate, options) && segmentStaysInside(candidate, next, options);
}
function circlePointAtAngle(angle, options) {
  const { cx, cy, rx, ry } = metrics(options);
  return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
}
function circleAngle(point, options) {
  const { cx, cy, rx, ry } = metrics(options);
  return Math.atan2((point.y - cy) / ry, (point.x - cx) / rx);
}
function diamondPointAtPerimeter(perimeter, vertices, total) {
  let remaining = (perimeter % total + total) % total;
  for (let index = 0; index < vertices.length; index++) {
    const a = vertices[index];
    const b = vertices[(index + 1) % vertices.length];
    const length = edgeLength(a, b);
    if (remaining <= length) {
      const t = length === 0 ? 0 : remaining / length;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    remaining -= length;
  }
  return vertices[0];
}
function rectangleVertices(options) {
  const inset = Math.max(0, options.inset ?? 0);
  return [
    { x: inset, y: inset },
    { x: options.width - inset, y: inset },
    { x: options.width - inset, y: options.height - inset },
    { x: inset, y: options.height - inset }
  ];
}
function polygonPerimeterPosition(point, vertices) {
  const lengths = vertices.map((vertex, index) => edgeLength(vertex, vertices[(index + 1) % vertices.length]));
  let cumulative = 0;
  let best = {
    edgeIndex: 0,
    t: 0,
    perimeter: 0,
    distance: Number.POSITIVE_INFINITY
  };
  for (let index = 0; index < vertices.length; index++) {
    const edge = closestPointOnSegment(point, vertices[index], vertices[(index + 1) % vertices.length]);
    if (edge.distance < best.distance) {
      best = {
        edgeIndex: index,
        t: edge.t,
        perimeter: cumulative + lengths[index] * edge.t,
        distance: edge.distance
      };
    }
    cumulative += lengths[index];
  }
  return { ...best, lengths, total: cumulative };
}
function boundaryCandidate(point, template, role = template.role === "boundaryConnector" ? "boundaryConnector" : "boundary") {
  return {
    ...template,
    x: point.x,
    y: point.y,
    role
  };
}
function tryMoveAlongBoundary(previous, current, next, options, minPointDistance, maxAdjustment) {
  if (!boundaryLike(current) || maxAdjustment <= 0) return void 0;
  const sampleCount = 24;
  const candidates = [];
  if (options.shapeType === "circle") {
    const { rx, ry } = metrics(options);
    const radius = (rx + ry) / 2;
    const baseAngle = circleAngle(current, options);
    const maxAngle = maxAdjustment / Math.max(1e-3, radius);
    for (let index = 1; index <= sampleCount; index++) {
      const delta = maxAngle * index / sampleCount;
      candidates.push(
        boundaryCandidate(circlePointAtAngle(baseAngle + delta, options), current),
        boundaryCandidate(circlePointAtAngle(baseAngle - delta, options), current)
      );
    }
  } else if (options.shapeType === "diamond" || options.shapeType === "rectangle") {
    const vertices = options.shapeType === "diamond" ? diamondVertices(options) : rectangleVertices(options);
    const position = polygonPerimeterPosition(current, vertices);
    for (let index = 1; index <= sampleCount; index++) {
      const delta = maxAdjustment * index / sampleCount;
      candidates.push(
        boundaryCandidate(diamondPointAtPerimeter(position.perimeter + delta, vertices, position.total), current),
        boundaryCandidate(diamondPointAtPerimeter(position.perimeter - delta, vertices, position.total), current)
      );
    }
  }
  return candidates.filter((candidate) => distance(current, candidate) <= maxAdjustment + 1e-4).filter((candidate) => validAdjustedPoint(previous, candidate, next, options, minPointDistance)).sort((a, b) => distance(current, a) - distance(current, b))[0];
}
function projectToBoundary(point, options) {
  if (options.shapeType === "circle") {
    const { cx, cy, rx, ry } = metrics(options);
    const angle = circleAngle(point, options);
    return boundaryCandidate({ x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry }, point, "boundary");
  }
  if (options.shapeType === "diamond" || options.shapeType === "rectangle") {
    const vertices = options.shapeType === "diamond" ? diamondVertices(options) : rectangleVertices(options);
    const position = polygonPerimeterPosition(point, vertices);
    return boundaryCandidate(diamondPointAtPerimeter(position.perimeter, vertices, position.total), point, "boundary");
  }
  return void 0;
}
function tryProjectNearBoundary(previous, current, next, options, minPointDistance, maxAdjustment) {
  if (boundaryLike(current) || maxAdjustment <= 0) return void 0;
  const projected = projectToBoundary(current, options);
  if (!projected) return void 0;
  if (distance(current, projected) > maxAdjustment) return void 0;
  return validAdjustedPoint(previous, projected, next, options, minPointDistance) ? projected : void 0;
}
function cleanupBoundaryConnectedPath(points2, options) {
  const minPointDistance = Math.max(0, options.minPointDistance ?? 0);
  const mode = options.boundaryCleanupMode ?? "adjust-then-delete";
  const maxAdjustment = Math.max(0, options.maxBoundaryAdjustment ?? minPointDistance);
  const deduped = removeNearDuplicateBoundaryPoints(points2, Math.max(1e-4, minPointDistance || 1e-4));
  if (minPointDistance === 0 || deduped.length <= 2) return deduped;
  const cleaned = [deduped[0]];
  for (let index = 1; index < deduped.length - 1; index++) {
    const current = deduped[index];
    const previous = cleaned.at(-1);
    const next = deduped[index + 1];
    const tooClose = distance(previous, current) < minPointDistance;
    const removable = current.role === "intermediate" || current.role === "subdivision" || removableBoundaryPoint(previous, current, next, options);
    if (tooClose && mode === "adjust-then-delete") {
      const adjusted = tryMoveAlongBoundary(previous, current, next, options, minPointDistance, maxAdjustment) ?? tryProjectNearBoundary(previous, current, next, options, minPointDistance, maxAdjustment);
      if (adjusted) {
        cleaned.push(adjusted);
        continue;
      }
    }
    if (tooClose && removable) continue;
    cleaned.push(current);
  }
  const last = deduped.at(-1);
  if (!samePoint(cleaned.at(-1), last)) cleaned.push(last);
  return cleaned;
}
function removeNearDuplicateBoundaryPoints(points2, tolerance) {
  if (points2.length <= 1) return points2.slice();
  const result = [points2[0]];
  for (const point of points2.slice(1)) {
    const previous = result.at(-1);
    if (distance(previous, point) < tolerance && boundaryLike(previous) && boundaryLike(point)) {
      continue;
    }
    result.push(point);
  }
  return result;
}
function connectorPoint(point, template) {
  return {
    x: point.x,
    y: point.y,
    role: "boundaryConnector",
    source: "connector",
    columnIndex: template?.columnIndex,
    blockIndex: template?.blockIndex,
    sequenceIndex: template?.sequenceIndex
  };
}
var normalizeAngle = (angle) => {
  let value = angle;
  while (value <= -Math.PI) value += Math.PI * 2;
  while (value > Math.PI) value -= Math.PI * 2;
  return value;
};
function circleBoundaryConnector(from, to, options) {
  const { cx, cy, rx, ry } = metrics(options);
  const a0 = Math.atan2((from.y - cy) / ry, (from.x - cx) / rx);
  const a1 = Math.atan2((to.y - cy) / ry, (to.x - cx) / rx);
  const delta = normalizeAngle(a1 - a0);
  const radius = (rx + ry) / 2;
  const step = Math.max(0.5, options.connectorStep ?? 2);
  const parts = Math.max(1, Math.ceil(Math.abs(delta) * radius / step));
  const points2 = [];
  for (let index = 1; index < parts; index++) {
    const angle = a0 + delta * index / parts;
    points2.push(connectorPoint({
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry
    }, to));
  }
  points2.push(connectorPoint(to, to));
  return points2;
}
function diamondVertices(options) {
  const { cx, cy, rx, ry } = metrics(options);
  return [
    { x: cx, y: cy - ry },
    { x: cx + rx, y: cy },
    { x: cx, y: cy + ry },
    { x: cx - rx, y: cy }
  ];
}
function edgeLength(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
function closestPointOnSegment(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const rawT = lengthSq === 0 ? 0 : ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq;
  const t = Math.max(0, Math.min(1, rawT));
  const x = a.x + dx * t;
  const y = a.y + dy * t;
  return { t, distance: Math.hypot(point.x - x, point.y - y) };
}
function diamondPerimeterPosition(point, vertices) {
  const lengths = vertices.map((vertex, index) => edgeLength(vertex, vertices[(index + 1) % vertices.length]));
  let cumulative = 0;
  let best = {
    edgeIndex: 0,
    t: 0,
    perimeter: 0,
    distance: Number.POSITIVE_INFINITY
  };
  for (let index = 0; index < vertices.length; index++) {
    const edge = closestPointOnSegment(point, vertices[index], vertices[(index + 1) % vertices.length]);
    if (edge.distance < best.distance) {
      best = {
        edgeIndex: index,
        t: edge.t,
        perimeter: cumulative + lengths[index] * edge.t,
        distance: edge.distance
      };
    }
    cumulative += lengths[index];
  }
  return { ...best, lengths, total: cumulative };
}
function diamondBoundaryConnector(from, to, options) {
  const vertices = diamondVertices(options);
  const start = diamondPerimeterPosition(from, vertices);
  const end = diamondPerimeterPosition(to, vertices);
  const clockwise = (end.perimeter - start.perimeter + start.total) % start.total;
  const counterClockwise = (start.perimeter - end.perimeter + start.total) % start.total;
  const direction = clockwise <= counterClockwise ? 1 : -1;
  const points2 = [];
  let edge = start.edgeIndex;
  while (edge !== end.edgeIndex) {
    const nextVertexIndex = direction === 1 ? (edge + 1) % vertices.length : edge;
    points2.push(connectorPoint(vertices[nextVertexIndex], to));
    edge = direction === 1 ? (edge + 1) % vertices.length : (edge - 1 + vertices.length) % vertices.length;
  }
  points2.push(connectorPoint(to, to));
  return points2;
}
function boundaryConnector(from, to, options) {
  if (samePoint(from, to)) return [connectorPoint(to, to)];
  if (options.shapeType === "circle") return circleBoundaryConnector(from, to, options);
  if (options.shapeType === "diamond") return diamondBoundaryConnector(from, to, options);
  return [connectorPoint(to, to)];
}
function connectClippedChunksAlongBoundary(chunks, options) {
  if (chunks.length === 0) return [];
  const connected = [];
  for (const chunk of chunks) {
    if (!chunk.points.length) continue;
    if (!connected.length) {
      connected.push(...chunk.points);
      continue;
    }
    const from = connected.at(-1);
    const to = chunk.points[0];
    for (const point of boundaryConnector(from, to, options)) appendUnique(connected, point);
    for (const point of chunk.points.slice(1)) appendUnique(connected, point);
  }
  return connected;
}
function clipPathToBoundaryChunks(points2, options) {
  if (points2.length === 0) return { chunks: [], travelMoves: [] };
  if (options.shapeType === "none" || options.shapeType === "rectangle") {
    return { chunks: [{ points: points2.slice(), sourceStartIndex: 0, sourceEndIndex: points2.length - 1 }], travelMoves: [] };
  }
  const chunks = [];
  const travelMoves = [];
  let current;
  let previousEndedAtSegmentEnd = false;
  let lastClosedPoint;
  const closeCurrent = () => {
    if (!current) return;
    if (current.points.length > 1) {
      chunks.push(current);
      lastClosedPoint = current.points.at(-1);
    }
    current = void 0;
    previousEndedAtSegmentEnd = false;
  };
  const openCurrent = (startPoint, sourceIndex) => {
    if (lastClosedPoint && !samePoint(lastClosedPoint, startPoint)) {
      travelMoves.push({ from: lastClosedPoint, to: startPoint, draw: false });
    }
    current = { points: [startPoint], sourceStartIndex: sourceIndex, sourceEndIndex: sourceIndex };
  };
  for (let index = 0; index < points2.length - 1; index++) {
    const a = points2[index];
    const b = points2[index + 1];
    const interval = segmentInterval(a, b, options);
    if (!interval) {
      closeCurrent();
      continue;
    }
    const [rawStart, rawEnd] = interval;
    const start = Math.max(0, Math.min(1, rawStart));
    const end = Math.max(0, Math.min(1, rawEnd));
    if (end < start || end - start <= EPSILON) {
      closeCurrent();
      continue;
    }
    const startPoint = pointAt(a, b, start);
    const endPoint = pointAt(a, b, end);
    const continuesPrevious = current && previousEndedAtSegmentEnd && start <= EPSILON;
    if (!continuesPrevious) {
      closeCurrent();
      openCurrent(startPoint, index);
    }
    appendUnique(current.points, endPoint);
    current.sourceEndIndex = index + 1;
    previousEndedAtSegmentEnd = end >= 1 - EPSILON;
    if (!previousEndedAtSegmentEnd) closeCurrent();
  }
  closeCurrent();
  return { chunks, travelMoves };
}

// src/generator/cleanupPolyline.ts
function removeConsecutiveDuplicatePoints(points2, tolerance = 1e-4) {
  if (points2.length <= 1) return points2.slice();
  return points2.filter((point, index) => index === 0 || distance2(points2[index - 1], point) > tolerance);
}
var distance2 = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
function turnAngleDeg2(previous, current, next) {
  const ax = current.x - previous.x;
  const ay = current.y - previous.y;
  const bx = next.x - current.x;
  const by = next.y - current.y;
  const length = Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (!length) return 0;
  const cosine = Math.max(-1, Math.min(1, (ax * bx + ay * by) / length));
  return Math.acos(cosine) * 180 / Math.PI;
}
function cleanupPolyline(points2, options = {}) {
  if (points2.length <= 2) return points2.slice();
  const minSegmentLength = Math.max(0, options.minSegmentLength ?? 0);
  if (minSegmentLength === 0) return points2.slice();
  const preserveSharpAngles = options.preserveSharpAngles ?? true;
  const angleThresholdDeg = options.angleThresholdDeg ?? 35;
  const accepted = [points2[0]];
  for (let index = 1; index < points2.length - 1; index++) {
    const point = points2[index];
    const longEnough = distance2(accepted.at(-1), point) >= minSegmentLength;
    const role = point.role;
    const structural2 = role === "structural" || role === "subdivision" || role === "boundary" || role === "boundaryConnector" || role === "travel";
    const meaningfulCorner = role === void 0 && preserveSharpAngles && turnAngleDeg2(points2[index - 1], point, points2[index + 1]) >= angleThresholdDeg;
    if (structural2 || longEnough || meaningfulCorner) accepted.push(point);
  }
  const last = points2.at(-1);
  if (accepted.at(-1).x === last.x && accepted.at(-1).y === last.y) return accepted;
  accepted.push(last);
  return accepted;
}

// src/generator/generateConnector.ts
function generateConnector(start, end, amplitude) {
  const direction = end.y >= start.y ? 1 : -1;
  return [
    { x: (start.x + end.x) / 2, y: start.y + amplitude * direction, role: "intermediate", source: "connector" },
    { x: end.x, y: end.y, role: "structural", source: "connector" }
  ];
}

// src/generator/generateModule.ts
var structural = (x, y, source) => ({ x, y, role: "structural", source });
function generateHorizontalZigzag(x0, y0, width, blockHeight, density = 1) {
  const movements = Math.max(1, Math.floor(density));
  const movementHeight = blockHeight / movements;
  const points2 = [structural(x0, y0, "horizontalZigzag")];
  for (let movement = 0; movement < movements; movement++) {
    points2.push(
      structural(x0 - width, y0 + (movement + 0.5) * movementHeight, "horizontalZigzag"),
      structural(x0, y0 + (movement + 1) * movementHeight, "horizontalZigzag")
    );
  }
  return points2;
}
function generateVerticalZigzag(x, y, height, step, zigzagWidth = 1.2, density = 1) {
  const safeStep = step > 0 ? step : height;
  const intervals = Math.max(1, Math.round(height / safeStep));
  const passes = Math.max(1, Math.floor(density));
  if (passes === 1) {
    return Array.from(
      { length: intervals + 1 },
      (_, index) => structural(x, y + height * index / intervals, "verticalZigzag")
    );
  }
  const halfWidth = zigzagWidth / 2;
  const xs = Array.from(
    { length: passes },
    (_, index) => passes === 1 ? x : x - halfWidth + zigzagWidth * index / (passes - 1)
  );
  const points2 = [structural(xs[0], y, "verticalZigzag")];
  for (let pass = 0; pass < passes; pass++) {
    points2.push(structural(xs[pass], y + height, "verticalZigzag"));
    if (pass < passes - 1) {
      points2.push(structural(xs[pass + 1], y, "verticalZigzag"));
    }
  }
  return points2;
}
function generateVerticalMicroZigzag(width, height, zigzagWidth = 1.2, passes = 2) {
  return generateVerticalZigzag(width / 2, 0, height, height, zigzagWidth, passes);
}
function horizontalPhase(width, height, shape) {
  const cx = width / 2;
  const zigzagWidth = shape.horizontalZigzagWidth ?? 5.5;
  const zigzagHeight = Math.min(height, shape.horizontalZigzagHeight ?? 4.3);
  const top = (height - zigzagHeight) / 2;
  const bottom = top + zigzagHeight;
  const density = Math.max(1, Math.floor(shape.horizontalZigzagPasses ?? 4));
  const xOrigin = cx - (shape.horizontalZigzagOffsetX ?? 0);
  const bundle = generateHorizontalZigzag(xOrigin, top, zigzagWidth, zigzagHeight, density);
  const points2 = [
    ...top > 0 ? [structural(cx, 0, "horizontalZigzag")] : [],
    ...bundle,
    ...bottom < height ? [structural(cx, height, "horizontalZigzag")] : []
  ];
  const angle = (shape.horizontalAngleDeg ?? 0) * Math.PI / 180;
  if (angle === 0) return points2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const center = { x: cx - zigzagWidth / 2, y: top + zigzagHeight / 2 };
  return points2.map((point) => {
    if (point.x === cx) return point;
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    return {
      ...point,
      x: center.x + dx * cos - dy * sin,
      y: center.y + dx * sin + dy * cos
    };
  });
}
function generateModule(width, height, phase = "vertical", direction = 1, shape = {}) {
  const points2 = phase === "vertical" ? generateVerticalMicroZigzag(width, height, shape.verticalZigzagWidth, shape.verticalZigzagPasses) : horizontalPhase(width, height, shape);
  return {
    phase,
    points: direction === 1 ? points2 : points2.map((point) => ({ ...point, y: height - point.y }))
  };
}

// src/generator/orderColumn.ts
function orderColumnBlocks(blocks, direction) {
  const orderedBlocks = direction === "topToBottom" ? blocks : blocks.slice().reverse();
  return orderedBlocks.flatMap(
    (block) => direction === "topToBottom" ? block : block.slice().reverse()
  );
}
function columnDirection(columnIndex, repeatBack = false) {
  return repeatBack && columnIndex % 2 === 1 ? "bottomToTop" : "topToBottom";
}

// src/generator/layoutPoints.ts
function pointBounds(points2) {
  const xs = points2.map((point) => point.x);
  const ys = points2.map((point) => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

// src/generator/splitTravelJumps.ts
var distance3 = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
function splitTravelJumps(points2, multiplier = 2.5) {
  if (points2.length < 2) return [points2.slice()];
  const lengths = points2.slice(1).map((point, index) => distance3(points2[index], point)).filter((value) => value > 0);
  const sorted = lengths.slice().sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const threshold = median * multiplier;
  const segments = [[points2[0]]];
  for (let index = 1; index < points2.length; index++) {
    if (threshold > 0 && distance3(points2[index - 1], points2[index]) > threshold) segments.push([]);
    segments.at(-1).push(points2[index]);
  }
  return segments.filter((segment) => segment.length > 1);
}

// src/generator/adjustVerticalConnectors.ts
function adjustVerticalConnectorDiagonals(blocks, offsetY = 0) {
  const adjusted = blocks.map((block) => block.map((point) => ({ ...point })));
  if (offsetY === 0) return adjusted;
  for (let index = 0; index < adjusted.length - 1; index++) {
    const current = adjusted[index];
    const next = adjusted[index + 1];
    current[current.length - 1].y -= offsetY / 2;
    next[0].y += offsetY / 2;
  }
  return adjusted;
}

// src/generator/subdivideLongSegments.ts
var distance4 = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
function subdivideLongSegments(points2, maxStitchLength = 0) {
  const limit = Math.max(0, maxStitchLength);
  if (limit === 0 || points2.length <= 1) return points2.slice();
  const subdivided = [points2[0]];
  for (let index = 1; index < points2.length; index++) {
    const previous = points2[index - 1];
    const current = points2[index];
    const length = distance4(previous, current);
    const parts = length > limit ? Math.ceil(length / limit) : 1;
    for (let part = 1; part < parts; part++) {
      const t = part / parts;
      subdivided.push({
        x: previous.x + (current.x - previous.x) * t,
        y: previous.y + (current.y - previous.y) * t,
        role: "subdivision",
        source: current.source ?? previous.source,
        columnIndex: current.columnIndex ?? previous.columnIndex,
        blockIndex: current.blockIndex ?? previous.blockIndex,
        sequenceIndex: current.sequenceIndex ?? previous.sequenceIndex
      });
    }
    subdivided.push(current);
  }
  return subdivided;
}

// src/generator/orientStartPoint.ts
var distanceSq = (a, b) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
};
function targetPoint(polylines) {
  const points2 = polylines.flat();
  return {
    x: Math.min(...points2.map((point) => point.x)),
    y: Math.min(...points2.map((point) => point.y))
  };
}
function orientPolylinesFromTopLeft(polylines) {
  const visible = polylines.filter((polyline) => polyline.length > 0);
  if (!visible.length) return { polylines: [] };
  const target = targetPoint(visible);
  let best = {
    polylineIndex: 0,
    reversed: false,
    point: visible[0][0],
    distance: distanceSq(visible[0][0], target)
  };
  visible.forEach((polyline, polylineIndex) => {
    const first = polyline[0];
    const last = polyline.at(-1);
    const candidates = [
      { point: first, reversed: false, distance: distanceSq(first, target) },
      { point: last, reversed: true, distance: distanceSq(last, target) }
    ];
    for (const candidate of candidates) {
      if (candidate.distance < best.distance) {
        best = { polylineIndex, ...candidate };
      }
    }
  });
  const oriented = visible.map(
    (polyline, index) => index === best.polylineIndex && best.reversed ? polyline.slice().reverse() : polyline.slice()
  );
  const selected = oriented.splice(best.polylineIndex, 1)[0];
  oriented.unshift(selected);
  return {
    polylines: oriented,
    orientation: {
      target,
      startPoint: selected[0],
      polylineIndex: best.polylineIndex,
      reversed: best.reversed
    }
  };
}

// src/generator/generatePattern.ts
var translate = (points2, x, y) => points2.map((point) => ({ ...point, x: point.x + x, y: point.y + y }));
var ILLUSTRATOR_SAFE_MAX_POINTS_PER_PATH = 5e3;
function generateFinalPatternPoints(config) {
  const grammar = resolvePatternGrammar(config);
  const marginX = grammar.moduleWidth * 1.6;
  const marginY = grammar.strokeWidth * 3;
  const path = [];
  const baseShape = {
    horizontalZigzagWidth: grammar.horizontalZigzagWidth,
    horizontalZigzagHeight: grammar.horizontalZigzagHeight,
    horizontalZigzagPasses: grammar.horizontalZigzagPasses,
    horizontalZigzagOffsetX: grammar.horizontalZigzagOffsetX,
    columnSpacing: grammar.stepX,
    verticalZigzagWidth: grammar.verticalZigzagWidth,
    verticalZigzagPasses: grammar.verticalZigzagPasses
  };
  const shapeForColumn = (column) => ({
    ...baseShape,
    horizontalAngleDeg: grammar.horizontalAngleDeg * (grammar.alternateHorizontalAngle && column % 2 === 0 ? -1 : 1)
  });
  const appendOrderedPoints = (points2) => {
    const ordered = points2.slice();
    if (path.length && ordered.length && path.at(-1).x === ordered[0].x && path.at(-1).y === ordered[0].y) ordered.shift();
    path.push(...ordered);
  };
  const phaseBlocks = (column, phase) => {
    const x = marginX + column * grammar.stepX;
    const offset = column % 2 === 0 ? 0 : grammar.offsetY;
    const blocks = Array.from(
      { length: grammar.rows },
      (_, row) => translate(
        generateModule(grammar.moduleWidth, grammar.moduleHeight, phase, 1, shapeForColumn(column)).points,
        x,
        marginY + row * grammar.stepY + offset
      ).map((point) => ({ ...point, columnIndex: column, blockIndex: row }))
    );
    return phase === "vertical" ? adjustVerticalConnectorDiagonals(blocks, grammar.verticalConnectorDiagonalOffsetY) : blocks;
  };
  const orderedPhase = (column, phase, direction) => orderColumnBlocks(phaseBlocks(column, phase), direction);
  const phaseDirection = (phase, traversalIndex) => {
    if (!grammar.repeatBack) return phase === "horizontal" ? "bottomToTop" : "topToBottom";
    return columnDirection(traversalIndex, true);
  };
  const appendPhase = (column, phase, traversalIndex) => {
    const direction = phaseDirection(phase, traversalIndex);
    appendOrderedPoints(orderedPhase(column, phase, direction));
  };
  const phaseStart = (column, phase, traversalIndex) => orderedPhase(column, phase, phaseDirection(phase, traversalIndex))[0];
  const connectTo = (target) => {
    const targetPoint2 = target;
    const connectorPoints = grammar.useConnectors && !grammar.repeatBack ? generateConnector(path.at(-1), target, grammar.stepY * 0.08) : [{ ...target, role: grammar.repeatBack ? "travel" : "structural", source: "connector" }];
    path.push(...connectorPoints.map((point) => ({
      ...point,
      columnIndex: targetPoint2.columnIndex,
      blockIndex: targetPoint2.blockIndex
    })));
  };
  const generateNormalTraversal = () => {
    let traversalIndex = 0;
    appendPhase(0, "vertical", traversalIndex);
    for (let column = 0; column < grammar.columns - 1; column++) {
      traversalIndex++;
      connectTo(phaseStart(column + 1, "horizontal", traversalIndex));
      appendPhase(column + 1, "horizontal", traversalIndex);
      traversalIndex++;
      connectTo(phaseStart(column + 1, "vertical", traversalIndex));
      appendPhase(column + 1, "vertical", traversalIndex);
    }
  };
  const generateBoustrophedonHorizontalColumns = () => {
    for (let column = 0; column < grammar.columns; column++) {
      const direction = columnDirection(column, true);
      const ordered = orderedPhase(column, "horizontal", direction);
      if (path.length && ordered.length) {
        const target = ordered[0];
        if (path.at(-1).x !== target.x || path.at(-1).y !== target.y) {
          path.push({ x: target.x, y: target.y, role: "structural", source: "connector" });
        }
      }
      appendOrderedPoints(ordered);
    }
  };
  if (grammar.repeatBack) generateBoustrophedonHorizontalColumns();
  else generateNormalTraversal();
  const sequencedPath = path.map((point, sequenceIndex) => ({ ...point, sequenceIndex }));
  const deformed = grammar.columnWaveAmplitude === 0 ? sequencedPath : sequencedPath.map((point) => ({
    ...point,
    x: point.x + Math.sin(point.y * grammar.columnWaveFrequency + grammar.columnWavePhase) * grammar.columnWaveAmplitude,
    y: point.y
  }));
  const rawScaled = deformed.map((point) => ({ ...point, x: point.x * grammar.scale, y: point.y * grammar.scale }));
  const rawBounds = pointBounds(rawScaled);
  const inset = grammar.strokeWidth * grammar.scale;
  const scaled = rawScaled.map((point) => ({
    ...point,
    x: point.x - rawBounds.minX + inset,
    y: point.y - rawBounds.minY + inset
  }));
  const naturalWidth = rawBounds.width + inset * 2;
  const naturalHeight = rawBounds.height + inset * 2;
  const width = Math.max(grammar.totalWidth ?? naturalWidth, naturalWidth);
  const height = Math.max(grammar.totalHeight ?? naturalHeight, naturalHeight);
  const layoutPoints = scaled;
  const clipResult = clipPathToBoundaryChunks(layoutPoints, {
    width,
    height,
    inset,
    shapeType: grammar.shapeType
  });
  const cleanedChunks = clipResult.chunks.map((chunk) => removeConsecutiveDuplicatePoints(cleanupPolyline(chunk.points, {
    minSegmentLength: grammar.minPointDistance,
    preserveSharpAngles: grammar.preserveSharpAngles,
    angleThresholdDeg: grammar.angleThresholdDeg
  }))).filter((chunk) => chunk.length > 1);
  const clippedToShape = grammar.shapeType === "circle" || grammar.shapeType === "diamond";
  const cleanedPoints = cleanedChunks.flat();
  const baseVisualPolylines = grammar.repeatBack ? [cleanedPoints] : grammar.useConnectors ? [cleanedPoints] : splitTravelJumps(cleanedPoints);
  const stitchedPolylines = (clippedToShape ? cleanedChunks : baseVisualPolylines).map((polyline) => removeConsecutiveDuplicatePoints(subdivideLongSegments(polyline, grammar.maxStitchLength))).filter((polyline) => polyline.length > 1);
  const connectedBoundaryPath = clippedToShape ? removeConsecutiveDuplicatePoints(cleanupBoundaryConnectedPath(
    connectClippedChunksAlongBoundary(
      stitchedPolylines.map((points2, index) => ({ points: points2, sourceStartIndex: index, sourceEndIndex: index })),
      { width, height, inset, shapeType: grammar.shapeType, connectorStep: Math.max(1, grammar.maxStitchLength || grammar.strokeWidth * 4) }
    ),
    {
      width,
      height,
      inset,
      shapeType: grammar.shapeType,
      minPointDistance: grammar.minPointDistance,
      boundaryCleanupMode: grammar.boundaryCleanupMode,
      maxBoundaryAdjustment: grammar.maxBoundaryAdjustment
    }
  )) : [];
  const oriented = clippedToShape ? { polylines: connectedBoundaryPath.length > 1 ? [connectedBoundaryPath] : [], orientation: void 0 } : orientPolylinesFromTopLeft(stitchedPolylines);
  const visualPolylines = oriented.polylines;
  const visualPathGroups = clippedToShape ? [{ subpaths: visualPolylines }] : visualPolylines.map((polyline) => ({
    subpaths: [polyline],
    columnIndex: polyline[0]?.columnIndex
  }));
  const finalPoints = visualPolylines.flat();
  return {
    points: finalPoints,
    visualPolylines,
    visualPathGroups,
    width,
    height,
    strokeWidth: grammar.strokeWidth * grammar.scale,
    grammar,
    generatedPointCount: scaled.length,
    startOrientation: oriented.orientation,
    boundaryTravelMoves: clipResult.travelMoves
  };
}
function countConsecutiveDuplicates(points2, tolerance = 5e-4) {
  let count = 0;
  for (let index = 1; index < points2.length; index++) {
    if (Math.hypot(points2[index].x - points2[index - 1].x, points2[index].y - points2[index - 1].y) <= tolerance) {
      count++;
    }
  }
  return count;
}
function countMicroSegments(points2, thresholdMm) {
  let count = 0;
  for (let index = 1; index < points2.length; index++) {
    const distance5 = Math.hypot(points2[index].x - points2[index - 1].x, points2[index].y - points2[index - 1].y);
    if (distance5 > 0 && distance5 < thresholdMm) count++;
  }
  return count;
}
function findOutsideViewBox(points2, width, height) {
  let first;
  let count = 0;
  for (const point of points2) {
    if (point.x < 0 || point.y < 0 || point.x > width || point.y > height) {
      first ??= point;
      count++;
    }
  }
  return { count, first };
}
function splitLongPolylines(polylines, maxPointsPerPath) {
  if (maxPointsPerPath < 2) return polylines;
  const chunks = [];
  for (const polyline of polylines) {
    if (polyline.length <= maxPointsPerPath) {
      chunks.push(polyline);
      continue;
    }
    let start = 0;
    while (start < polyline.length) {
      const capacity = start === 0 ? maxPointsPerPath : maxPointsPerPath - 1;
      const end = Math.min(polyline.length, start + capacity);
      const chunk = polyline.slice(start, end);
      if (start > 0) chunk.unshift(polyline[start - 1]);
      chunks.push(chunk);
      start = end;
    }
  }
  return chunks;
}
var groupPointCount = (group) => group.subpaths.reduce((sum, subpath) => sum + subpath.length, 0);
function splitPathGroupByPointLimit(group, maxPointsPerPath) {
  const splitSubpaths = splitLongPolylines(group.subpaths, maxPointsPerPath);
  const groups = [];
  let current = { columnIndex: group.columnIndex, subpaths: [] };
  let currentCount = 0;
  for (const subpath of splitSubpaths) {
    if (current.subpaths.length && currentCount + subpath.length > maxPointsPerPath) {
      groups.push(current);
      current = { columnIndex: group.columnIndex, subpaths: [] };
      currentCount = 0;
    }
    current.subpaths.push(subpath);
    currentCount += subpath.length;
  }
  if (current.subpaths.length) groups.push(current);
  return groups;
}
function exportPathGroupsForCompatibility(final) {
  return final.grammar.exportCompatibilityMode === "illustrator-safe" ? final.visualPathGroups.flatMap((group) => splitPathGroupByPointLimit(group, ILLUSTRATOR_SAFE_MAX_POINTS_PER_PATH)) : final.visualPathGroups;
}
function createExportReport(final, estimatedFileBytes = 0, exportedGroups = exportPathGroupsForCompatibility(final)) {
  const exportedPolylines = exportedGroups.flatMap((group) => group.subpaths);
  const exportedPoints = exportedPolylines.flat();
  const bounds = pointBounds(exportedPoints);
  const compatibilityMode = final.grammar.exportCompatibilityMode;
  const usesPathElements = compatibilityMode === "illustrator-safe" || final.grammar.shapeType === "circle" || final.grammar.shapeType === "diamond" || exportedGroups.some((group) => group.subpaths.length > 1);
  const outsideViewBox = findOutsideViewBox(exportedPoints, final.width, final.height);
  const microThreshold = Math.max(1e-3, final.grammar.minPointDistance || 0.01);
  const microSegments = countMicroSegments(exportedPoints, microThreshold);
  const duplicateConsecutivePoints = countConsecutiveDuplicates(exportedPoints);
  const warnings = [];
  if (final.width > 5e3 || final.height > 5e3) warnings.push("SVG fisicamente molto grande: Illustrator puo aprirlo fuori area visibile o molto zoomato.");
  if (compatibilityMode === "normal" && exportedPoints.length > 5e3) warnings.push("Numero punti alto per un singolo tracciato: usare illustrator-safe per dividerlo in chunk.");
  if (exportedPoints.length > 5e4) warnings.push("Numero punti totale alto: Illustrator puo rallentare anche con chunk multipli.");
  if (estimatedFileBytes > 5e6) warnings.push("File SVG pesante: valutare minPointDistance o illustrator-safe.");
  if (outsideViewBox.count > 0) warnings.push("Sono presenti coordinate fuori dal viewBox.");
  if (duplicateConsecutivePoints > 0) warnings.push("Sono presenti punti consecutivi duplicati.");
  if (microSegments > 0) warnings.push("Sono presenti micro-segmenti sotto la soglia diagnostica.");
  if (compatibilityMode === "illustrator-safe") warnings.push("Illustrator-safe esporta path con stile inline e divide i tracciati oltre 5000 punti.");
  return {
    totalPoints: exportedPoints.length,
    polylineCount: usesPathElements ? 0 : exportedGroups.length,
    pathCount: usesPathElements ? exportedGroups.length : 0,
    chunkCount: exportedGroups.length,
    maxPointsPerPath: compatibilityMode === "illustrator-safe" ? ILLUSTRATOR_SAFE_MAX_POINTS_PER_PATH : 0,
    maxPointsInSinglePath: Math.max(0, ...exportedGroups.map(groupPointCount)),
    boundingBox: bounds,
    svgSizeMm: { width: final.width, height: final.height },
    estimatedFileBytes,
    outsideViewBox,
    duplicateConsecutivePoints,
    microSegments: { thresholdMm: microThreshold, count: microSegments },
    compatibilityMode,
    warnings
  };
}
function generatePattern(config) {
  const final = generateFinalPatternPoints(config);
  const exportGroups = exportPathGroupsForCompatibility(final);
  const hasSubpaths = exportGroups.some((group) => group.subpaths.length > 1);
  const elementType = final.grammar.exportCompatibilityMode === "illustrator-safe" || hasSubpaths || final.grammar.shapeType === "circle" || final.grammar.shapeType === "diamond" ? "path" : "polyline";
  const exportLines = exportGroups.map((group) => ({
    ...elementType === "path" ? { subpaths: group.subpaths } : { points: group.subpaths[0] },
    className: "continuous-pattern",
    dataAttributes: { column: group.columnIndex }
  }));
  const { sourceAnalysis, ...sourceConfig } = config;
  const metadataBase = {
    grammar: final.grammar,
    parameters: final.grammar,
    sourceConfig,
    topology: final.visualPolylines.length === 1 ? "single-continuous-polyline" : "ordered-visual-polylines",
    traversal: final.grammar.repeatBack ? "alternating-column-boustrophedon" : "vertical-down-horizontal-up",
    boundaryMethod: final.grammar.shapeType === "circle" || final.grammar.shapeType === "diamond" ? "path-order-preserving-boundary-reconnected-clipping" : "none",
    boundaryTravelMoves: final.boundaryTravelMoves.length,
    boundaryConnectorCount: final.points.filter((point) => point.role === "boundaryConnector").length,
    pointCount: { generated: final.generatedPointCount, exported: final.points.length },
    startRule: {
      mode: final.grammar.shapeType === "circle" || final.grammar.shapeType === "diamond" ? "path-order-preserved-after-clipping" : "top-left-nearest-visible-endpoint",
      target: final.startOrientation?.target,
      startPoint: final.startOrientation?.startPoint,
      reversed: final.startOrientation?.reversed ?? false
    },
    units: "mm",
    layoutMode: "real-size-no-fit-scaling",
    generatedBy: "pattern-grammar-engine"
  };
  const draft = exportSvg({
    width: final.width,
    height: final.height,
    strokeWidth: final.strokeWidth,
    elementType,
    inlineStyles: final.grammar.exportCompatibilityMode === "illustrator-safe",
    polylines: exportLines,
    metadata: { ...metadataBase, exportReport: createExportReport(final, 0, exportGroups) }
  });
  return exportSvg({
    width: final.width,
    height: final.height,
    strokeWidth: final.strokeWidth,
    elementType,
    inlineStyles: final.grammar.exportCompatibilityMode === "illustrator-safe",
    polylines: exportLines,
    metadata: { ...metadataBase, exportReport: createExportReport(final, new TextEncoder().encode(draft).length, exportGroups) }
  });
}
export {
  generatePattern
};
