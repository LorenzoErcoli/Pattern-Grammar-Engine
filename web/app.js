const defaults = {
  totalWidth: 120, totalHeight: 160,
  parameterScalePercent: 100,
  horizontalZigzagWidth: 5.5, horizontalZigzagHeight: 4.3,
  horizontalZigzagInterline: 0.25, horizontalZigzagOffsetX: 0, horizontalZigzagSpacing: 12, verticalZigzagWidth: 1.2,
  verticalZigzagInterline: 0.25, verticalConnectorDiagonalOffsetY: 0, stepX: 5.2, offsetY: 6,
  strokeWidth: 0.3, minPointDistance: 0, maxStitchLength: 0,
  boundaryCleanupMode: "adjust-then-delete", maxBoundaryAdjustment: 0, repeatBack: false,
  horizontalAngleDeg: 0, alternateHorizontalAngle: false,
  columnWaveAmplitude: 0, columnWaveFrequency: 0.1, columnWavePhase: 0,
  shapeType: "none", exportCompatibilityMode: "illustrator-safe", useConnectors: true
};
const presetKey = "pattern-grammar-engine-presets";
const controls = [...document.querySelectorAll("aside input[name], aside select[name]")];
const preview = document.querySelector("#preview");
const canvas = document.querySelector(".canvas");
const status = document.querySelector("#status");
const exportReport = document.querySelector("#export-report");
const presetList = document.querySelector("#preset-list");
const boundaryFile = document.querySelector("#boundary-file");
const boundaryChoice = document.querySelector("#boundary-choice");
const boundaryStatus = document.querySelector("#boundary-status");
const boundaryScaleMode = document.querySelector("#boundary-scale-mode");
const boundaryCustomWidth = document.querySelector("#boundary-custom-width");
const boundaryCustomHeight = document.querySelector("#boundary-custom-height");
let currentSvg = "";
let timer;
let activeRequest;
let requestVersion = 0;
const svgCache = new Map();
let zoom = 1;
let panX = 0;
let panY = 0;
let baseViewBox;
let dragging = false;
let dragStart = { x: 0, y: 0 };
const gridMinorStepMm = 1;
const gridMajorStepMm = 10;
let browserEnginePromise;
let serverPresets = [];
let usingServerPresets = false;
let importedBoundaryModel;
let selectedImportedBoundary;
let currentBoundaryFile;

async function generateSvgInBrowser(requestConfig) {
  browserEnginePromise ??= import("./engine.js");
  const engine = await browserEnginePromise;
  return engine.generatePattern(requestConfig);
}

async function generateSvg(requestConfig, cacheKey, signal) {
  try {
    const response = await fetch("/api/generate", {
      method: "POST", headers: { "content-type": "application/json" },
      body: cacheKey, signal
    });
    if (!response.ok) throw new Error(await response.text());
    return await response.text();
  } catch (error) {
    if (error.name === "AbortError") throw error;
    return generateSvgInBrowser(requestConfig);
  }
}

async function apiJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Errore HTTP ${response.status}`);
  return payload;
}

function importBoundaryOptions() {
  return {
    scaleMode: boundaryScaleMode?.value ?? "auto",
    customWidthMm: Number(boundaryCustomWidth?.value || 0) || undefined,
    customHeightMm: Number(boundaryCustomHeight?.value || 0) || undefined
  };
}

async function importBoundary(fileName, text) {
  const options = importBoundaryOptions();
  try {
    return await apiJson("/api/import-boundary", {
      method: "POST",
      body: JSON.stringify({ fileName, text, ...options })
    });
  } catch (error) {
    browserEnginePromise ??= import("./engine.js");
    const engine = await browserEnginePromise;
    if (!engine.parseImportedBoundarySource) throw error;
    return engine.parseImportedBoundarySource(text, fileName, options);
  }
}

function config() {
  return Object.fromEntries(controls.map((control) => {
    if (control.type === "checkbox") return [control.name, control.checked];
    if (control.tagName === "SELECT") return [control.name, control.value];
    return [control.name, Number(control.value)];
  }));
}

function setControls(values) {
  controls.forEach((control) => {
    if (!(control.name in values)) return;
    if (control.type === "checkbox") control.checked = Boolean(values[control.name]);
    else control.value = values[control.name];
  });
}

function normalizeLoadedParameters(values) {
  const loaded = { ...values };
  if (loaded.horizontalZigzagInterline === undefined && loaded.horizontalZigzagPasses && loaded.horizontalZigzagHeight) {
    loaded.horizontalZigzagInterline = loaded.horizontalZigzagHeight / loaded.horizontalZigzagPasses;
  }
  if (loaded.verticalZigzagInterline === undefined && loaded.verticalZigzagPasses && loaded.verticalZigzagWidth) {
    loaded.verticalZigzagInterline = loaded.verticalZigzagPasses > 1
      ? loaded.verticalZigzagWidth / (loaded.verticalZigzagPasses - 1)
      : loaded.verticalZigzagWidth;
  }
  if (loaded.parameterScalePercent === undefined) loaded.parameterScalePercent = 100;
  return loaded;
}

function loadParametersFromSvgText(svgText) {
  const documentSvg = new DOMParser().parseFromString(svgText, "image/svg+xml");
  const metadataNode = documentSvg.querySelector("metadata");
  if (!metadataNode?.textContent) throw new Error("SVG senza metadata parametrici leggibili.");
  const metadata = JSON.parse(metadataNode.textContent);
  const parameters = metadata.sourceConfig ?? metadata.parameters ?? metadata.grammar;
  if (!parameters) throw new Error("Metadata presenti, ma nessun parametro pattern trovato.");
  return normalizeLoadedParameters(parameters);
}

function applyView() {
  const layer = preview.querySelector(".preview-layer");
  const svgs = preview.querySelectorAll(".preview-layer svg");
  if (!layer || !baseViewBox) return;
  svgs.forEach((svg) => svg.setAttribute("viewBox", `${baseViewBox.x} ${baseViewBox.y} ${baseViewBox.width} ${baseViewBox.height}`));
  layer.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
}

function resetView() {
  zoom = 1;
  panX = 0;
  panY = 0;
  applyView();
}

function readSvgPoints(svg) {
  const polylinePoints = [...svg.querySelectorAll("polyline")].flatMap((line) =>
    (line.getAttribute("points") ?? "").trim().split(/\s+/).filter(Boolean).map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return { x, y };
    })
  );
  const pathPoints = [...svg.querySelectorAll("path")].flatMap((path) =>
    [...(path.getAttribute("d") ?? "").matchAll(/[ML]([\d.-]+)\s+([\d.-]+)/g)].map((match) => ({
      x: Number(match[1]),
      y: Number(match[2])
    }))
  );
  return [...polylinePoints, ...pathPoints];
}

function fallbackExportReport(svg, metadata) {
  const points = readSvgPoints(svg);
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const viewBox = svg.viewBox.baseVal;
  const bounds = points.length
    ? {
      minX: Math.min(...xs), minY: Math.min(...ys),
      maxX: Math.max(...xs), maxY: Math.max(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys)
    }
    : { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  return {
    compatibilityMode: metadata?.grammar?.exportCompatibilityMode ?? "normal",
    totalPoints: points.length,
    polylineCount: svg.querySelectorAll("polyline").length,
    pathCount: svg.querySelectorAll("path").length,
    boundingBox: bounds,
    svgSizeMm: { width: viewBox.width, height: viewBox.height },
    estimatedFileBytes: new Blob([currentSvg]).size,
    outsideViewBox: {
      count: points.filter((point) => point.x < 0 || point.y < 0 || point.x > viewBox.width || point.y > viewBox.height).length
    },
    microSegments: { thresholdMm: 0.01, count: 0 },
    warnings: ["Report export ricostruito lato browser: aggiorna la pagina se continua a comparire."]
  };
}

function renderExportReport(report) {
    exportReport.textContent = [
      `Export: ${report.compatibilityMode}`,
      `Punti: ${report.totalPoints} | polyline: ${report.polylineCount} | path: ${report.pathCount}`,
      `Chunk: ${report.chunkCount ?? report.polylineCount + report.pathCount} | max punti/path: ${report.maxPointsInSinglePath ?? "n/d"}`,
      `BBox: ${report.boundingBox.width.toFixed(2)} x ${report.boundingBox.height.toFixed(2)} mm`,
    `SVG: ${report.svgSizeMm.width.toFixed(2)} x ${report.svgSizeMm.height.toFixed(2)} mm`,
    `Peso stimato: ${(report.estimatedFileBytes / 1024).toFixed(1)} KB`,
    `Fuori viewBox: ${report.outsideViewBox.count}`,
    `Micro-segmenti: ${report.microSegments.count}`,
    report.warnings.length ? `Warning: ${report.warnings.join(" | ")}` : "Warning: nessuno"
  ].join("\n");
}

function makeGridSvg(width, height) {
  const line = (x1, y1, x2, y2, className) =>
    `<line class="${className}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const lines = [];
  for (let x = 0; x <= width; x += gridMinorStepMm) {
    const rounded = Number(x.toFixed(3));
    lines.push(line(rounded, 0, rounded, height, rounded % gridMajorStepMm === 0 ? "grid-major" : "grid-minor"));
  }
  for (let y = 0; y <= height; y += gridMinorStepMm) {
    const rounded = Number(y.toFixed(3));
    lines.push(line(0, rounded, width, rounded, rounded % gridMajorStepMm === 0 ? "grid-major" : "grid-minor"));
  }
  return `<svg class="grid-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <rect class="grid-background" x="0" y="0" width="${width}" height="${height}"/>
    ${lines.join("\n")}
  </svg>`;
}

async function update() {
  const values = config();
  const requestConfig = { ...values, useConnectors: true };
  if (values.shapeType === "imported" && selectedImportedBoundary) requestConfig.importedBoundary = selectedImportedBoundary;
  const cacheKey = JSON.stringify(requestConfig);
  const version = ++requestVersion;
  status.textContent = "Generazione...";
  document.querySelector("#size").textContent = `${values.totalWidth} x ${values.totalHeight} mm`;
  try {
    activeRequest?.abort();
    activeRequest = new AbortController();
    let svgText = svgCache.get(cacheKey);
    if (!svgText) {
      svgText = await generateSvg(requestConfig, cacheKey, activeRequest.signal);
      svgCache.set(cacheKey, svgText);
      if (svgCache.size > 20) svgCache.delete(svgCache.keys().next().value);
    }
    if (version !== requestVersion) return;
    currentSvg = svgText;
    const metadataMatch = currentSvg.match(/<metadata>(.*?)<\/metadata>/s);
    const metadata = metadataMatch ? JSON.parse(metadataMatch[1]
      .replaceAll("&quot;", "\"")
      .replaceAll("&amp;", "&")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")) : {};
    const report = metadata.exportReport;
    const gridWidth = report?.svgSizeMm?.width ?? values.totalWidth;
    const gridHeight = report?.svgSizeMm?.height ?? values.totalHeight;
    preview.innerHTML = `<div class="preview-layer">${makeGridSvg(gridWidth, gridHeight)}${currentSvg}</div>`;
    const svg = preview.querySelector(".preview-layer svg:not(.grid-svg)");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    const svgViewBox = svg.viewBox.baseVal;
    baseViewBox = { x: svgViewBox.x, y: svgViewBox.y, width: svgViewBox.width, height: svgViewBox.height };
    document.querySelector("#grid-info").textContent =
      metadata.grammar
        ? `${metadata.grammar.columns} colonne | ${metadata.grammar.rows} righe | ${metadata.pointCount.exported} punti`
        : "Metadata non disponibili";
    renderExportReport(report ?? fallbackExportReport(svg, metadata));
    resetView();
    status.textContent = "Anteprima aggiornata";
  } catch (error) {
    if (error.name === "AbortError") return;
    status.textContent = "Errore";
    exportReport.textContent = "Report export non disponibile: errore durante la generazione.";
    preview.textContent = String(error);
  }
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(update, 250);
}

function readPresets() {
  try { return JSON.parse(localStorage.getItem(presetKey) ?? "{}"); }
  catch { return {}; }
}

function writeLocalPreset(name, values) {
  const presets = readPresets();
  presets[name] = values;
  localStorage.setItem(presetKey, JSON.stringify(presets));
}

async function loadServerPresets() {
  const store = await apiJson("/api/presets");
  serverPresets = Array.isArray(store.presets) ? store.presets : [];
  usingServerPresets = true;
  return serverPresets;
}

async function refreshPresets(selected = "") {
  let presets = readPresets();
  try {
    await loadServerPresets();
    presets = Object.fromEntries(serverPresets.map((preset) => [preset.id, preset]));
  } catch (error) {
    usingServerPresets = false;
    status.textContent = `Preset server non disponibili, uso cache locale: ${error.message}`;
  }
  presetList.innerHTML = '<option value="">Seleziona preset</option>';
  Object.entries(presets).sort((a, b) => {
    const nameA = usingServerPresets ? a[1].name : a[0];
    const nameB = usingServerPresets ? b[1].name : b[0];
    return nameA.localeCompare(nameB);
  }).forEach(([key, value]) => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = usingServerPresets ? value.name : key;
    presetList.append(option);
  });
  presetList.value = selected;
}

function currentPresetConfig() {
  if (usingServerPresets) return serverPresets.find((preset) => preset.id === presetList.value)?.config;
  return readPresets()[presetList.value];
}

function selectedPresetName() {
  if (usingServerPresets) return serverPresets.find((preset) => preset.id === presetList.value)?.name || "";
  return presetList.value;
}

controls.forEach((control) => control.addEventListener("input", schedule));
document.querySelector("#reset").addEventListener("click", () => {
  setControls(defaults);
  update();
});
document.querySelector("#load-svg").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const loaded = loadParametersFromSvgText(await file.text());
    setControls({ ...defaults, ...loaded });
    update();
    status.textContent = `Parametri caricati da ${file.name}`;
  } catch (error) {
    status.textContent = "Errore caricamento SVG";
    exportReport.textContent = error instanceof Error ? error.message : String(error);
  } finally {
    event.target.value = "";
  }
});
boundaryFile?.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    currentBoundaryFile = { name: file.name, text: await file.text() };
    boundaryStatus.textContent = `Import ${file.name}...`;
    importedBoundaryModel = await importBoundary(currentBoundaryFile.name, currentBoundaryFile.text);
    boundaryChoice.innerHTML = '<option value="">Seleziona contorno</option>';
    importedBoundaryModel.choices.forEach((choice) => {
      const option = document.createElement("option");
      option.value = choice.id;
      option.textContent = `${choice.label} - ${choice.pathCount} path`;
      boundaryChoice.append(option);
    });
    const first = importedBoundaryModel.choices[0];
    if (first) {
      boundaryChoice.value = first.id;
      selectedImportedBoundary = first.boundary;
      setControls({ shapeType: "imported" });
      boundaryStatus.textContent = boundaryImportStatus(file.name, importedBoundaryModel);
      update();
    } else {
      selectedImportedBoundary = undefined;
      boundaryStatus.textContent = importedBoundaryModel.warning || "Nessun contorno utilizzabile.";
    }
  } catch (error) {
    selectedImportedBoundary = undefined;
    boundaryStatus.textContent = error instanceof Error ? error.message : String(error);
  } finally {
    event.target.value = "";
  }
});
async function reimportCurrentBoundary() {
  if (!currentBoundaryFile) return;
  const previousChoice = boundaryChoice.value;
  boundaryStatus.textContent = `Ricalcolo scala ${currentBoundaryFile.name}...`;
  importedBoundaryModel = await importBoundary(currentBoundaryFile.name, currentBoundaryFile.text);
  boundaryChoice.innerHTML = '<option value="">Seleziona contorno</option>';
  importedBoundaryModel.choices.forEach((choice) => {
    const option = document.createElement("option");
    option.value = choice.id;
    option.textContent = `${choice.label} - ${choice.pathCount} path`;
    boundaryChoice.append(option);
  });
  const choice = importedBoundaryModel.choices.find((item) => item.id === previousChoice) ?? importedBoundaryModel.choices[0];
  selectedImportedBoundary = choice?.boundary;
  if (choice) {
    boundaryChoice.value = choice.id;
    setControls({ shapeType: "imported" });
    boundaryStatus.textContent = boundaryImportStatus(currentBoundaryFile.name, importedBoundaryModel);
    update();
  }
}
function boundaryImportStatus(fileName, model) {
  const source = model.source;
  const size = source?.widthMm && source?.heightMm ? ` | ${source.widthMm.toFixed(2)} x ${source.heightMm.toFixed(2)} mm` : "";
  const scale = source?.effectiveScaleMode ? ` | scala: ${source.effectiveScaleMode}` : "";
  const bounds = source?.finalBoundsMm
    ? ` | bounds: ${(source.finalBoundsMm.maxX - source.finalBoundsMm.minX).toFixed(2)} x ${(source.finalBoundsMm.maxY - source.finalBoundsMm.minY).toFixed(2)} mm`
    : "";
  const warnings = source?.warnings?.length ? ` | ${source.warnings.join(" ")}` : "";
  return `${fileName}: ${model.choices.length} contorni/layer rilevati${size}${bounds}${scale}${warnings}`;
}
boundaryChoice?.addEventListener("change", () => {
  const choice = importedBoundaryModel?.choices?.find((item) => item.id === boundaryChoice.value);
  selectedImportedBoundary = choice?.boundary;
  if (choice) {
    setControls({ shapeType: "imported" });
    boundaryStatus.textContent = `Boundary attiva: ${choice.label}`;
    update();
  }
});
[boundaryScaleMode, boundaryCustomWidth, boundaryCustomHeight].forEach((control) => {
  control?.addEventListener("change", () => reimportCurrentBoundary().catch((error) => {
    boundaryStatus.textContent = error instanceof Error ? error.message : String(error);
  }));
});
document.querySelector("#reset-view").addEventListener("click", resetView);
document.querySelector("#download").addEventListener("click", () => {
  const blob = new Blob([currentSvg], { type: "image/svg+xml" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `Pattern-${config().totalWidth}x${config().totalHeight}mm.svg`;
  link.click();
  URL.revokeObjectURL(link.href);
});

document.querySelector("#save-preset").addEventListener("click", async () => {
  const name = document.querySelector("#preset-name").value.trim();
  if (!name) return status.textContent = "Inserisci un nome preset";
  const values = config();
  try {
    const selectedId = usingServerPresets ? presetList.value : "";
    const existing = selectedId ? serverPresets.find((preset) => preset.id === selectedId) : undefined;
    const saved = existing
      ? await apiJson(`/api/presets/${encodeURIComponent(existing.id)}`, { method: "PUT", body: JSON.stringify({ name, config: values }) })
      : await apiJson("/api/presets", { method: "POST", body: JSON.stringify({ name, config: values }) });
    writeLocalPreset(name, values);
    await refreshPresets(saved.id);
    status.textContent = `Preset condiviso "${name}" salvato`;
  } catch (error) {
    writeLocalPreset(name, values);
    await refreshPresets(name);
    status.textContent = `Preset salvato solo in locale: ${error.message}`;
  }
});
document.querySelector("#load-preset").addEventListener("click", () => {
  const preset = currentPresetConfig();
  if (!preset) return status.textContent = "Seleziona un preset";
  setControls({ ...defaults, ...preset });
  document.querySelector("#preset-name").value = selectedPresetName();
  update();
});
document.querySelector("#delete-preset").addEventListener("click", async () => {
  const selected = presetList.value;
  if (!selected) return status.textContent = "Seleziona un preset";
  const name = selectedPresetName();
  try {
    if (usingServerPresets) await apiJson(`/api/presets/${encodeURIComponent(selected)}`, { method: "DELETE" });
    else {
      const presets = readPresets();
      delete presets[selected];
      localStorage.setItem(presetKey, JSON.stringify(presets));
    }
    await refreshPresets();
    status.textContent = `Preset "${name || selected}" eliminato`;
  } catch (error) {
    status.textContent = `Errore eliminazione preset: ${error.message}`;
  }
});

canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  zoom = Math.max(0.2, Math.min(8, zoom * (event.deltaY < 0 ? 1.12 : 0.89)));
  applyView();
}, { passive: false });
canvas.addEventListener("pointerdown", (event) => {
  dragging = true;
  dragStart = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add("dragging");
});
canvas.addEventListener("pointermove", (event) => {
  if (!dragging || !baseViewBox) return;
  const dx = event.clientX - dragStart.x;
  const dy = event.clientY - dragStart.y;
  panX += dx;
  panY += dy;
  dragStart = { x: event.clientX, y: event.clientY };
  applyView();
});
canvas.addEventListener("pointerup", () => {
  dragging = false;
  canvas.classList.remove("dragging");
});

refreshPresets();
update();
