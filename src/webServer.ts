import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { generatePattern } from "./index.ts";
import type { PatternConfig } from "./grammar/types.ts";
import { parseImportedBoundarySource } from "./importer/importBoundary.ts";

const port = Number(process.env.PORT ?? 4173);
const hostArgIndex = process.argv.indexOf("--host");
const host = process.env.HOST ?? (hostArgIndex >= 0 ? process.argv[hostArgIndex + 1] : "127.0.0.1");
const webRoot = resolve("web");
const presetFile = resolve("data", "pattern-presets.json");
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8"
};
const noStore = { "cache-control": "no-store, max-age=0" };

type PatternPreset = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  config: PatternConfig;
};

type PresetStore = {
  version: 1;
  presets: PatternPreset[];
};

function sendJson(response: ServerResponse, status: number, payload: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", ...noStore });
  response.end(JSON.stringify(payload));
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 20_000_000) {
        reject(new Error("Payload troppo grande."));
        request.destroy();
      }
    });
    request.on("end", () => resolveBody(body));
    request.on("error", reject);
  });
}

function ensurePresetStore(): PresetStore {
  mkdirSync(resolve("data"), { recursive: true });
  if (!existsSync(presetFile)) {
    const initial: PresetStore = { version: 1, presets: [] };
    writeFileSync(presetFile, `${JSON.stringify(initial, null, 2)}\n`, "utf8");
    return initial;
  }
  const parsed = JSON.parse(readFileSync(presetFile, "utf8")) as Partial<PresetStore>;
  return { version: 1, presets: Array.isArray(parsed.presets) ? parsed.presets : [] };
}

function writePresetStore(store: PresetStore): void {
  mkdirSync(resolve("data"), { recursive: true });
  const tempFile = `${presetFile}.${process.pid}.tmp`;
  writeFileSync(tempFile, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  renameSync(tempFile, presetFile);
}

function validatePresetPayload(payload: unknown): { name: string; config: PatternConfig } {
  if (!payload || typeof payload !== "object") throw new Error("Preset non valido.");
  const value = payload as { name?: unknown; config?: unknown };
  const name = String(value.name ?? "").trim();
  if (!name) throw new Error("Nome preset obbligatorio.");
  if (!value.config || typeof value.config !== "object" || Array.isArray(value.config)) throw new Error("Config preset mancante o non valida.");
  return { name, config: value.config as PatternConfig };
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "127.0.0.1"}`);
  if (request.method === "POST" && request.url === "/api/generate") {
    try {
      const config = JSON.parse(await readBody(request)) as PatternConfig;
      const svg = generatePattern(config);
      response.writeHead(200, { "content-type": "image/svg+xml; charset=utf-8", ...noStore });
      response.end(svg);
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (url.pathname === "/api/presets" && request.method === "GET") {
    try {
      sendJson(response, 200, ensurePresetStore());
    } catch (error) {
      sendJson(response, 500, { error: `Preset non leggibili: ${error instanceof Error ? error.message : String(error)}` });
    }
    return;
  }

  if (url.pathname === "/api/presets" && request.method === "POST") {
    try {
      const payload = validatePresetPayload(JSON.parse(await readBody(request)));
      const store = ensurePresetStore();
      const now = new Date().toISOString();
      const preset: PatternPreset = { id: randomUUID(), name: payload.name, createdAt: now, updatedAt: now, config: payload.config };
      store.presets = [...store.presets.filter((item) => item.name !== payload.name), preset];
      writePresetStore(store);
      sendJson(response, 201, preset);
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  const presetMatch = url.pathname.match(/^\/api\/presets\/([^/]+)$/);
  if (presetMatch && request.method === "PUT") {
    try {
      const id = decodeURIComponent(presetMatch[1]);
      const payload = validatePresetPayload(JSON.parse(await readBody(request)));
      const store = ensurePresetStore();
      const index = store.presets.findIndex((item) => item.id === id);
      if (index < 0) {
        sendJson(response, 404, { error: "Preset non trovato." });
        return;
      }
      store.presets[index] = { ...store.presets[index], name: payload.name, config: payload.config, updatedAt: new Date().toISOString() };
      writePresetStore(store);
      sendJson(response, 200, store.presets[index]);
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (presetMatch && request.method === "DELETE") {
    try {
      const id = decodeURIComponent(presetMatch[1]);
      const store = ensurePresetStore();
      const before = store.presets.length;
      store.presets = store.presets.filter((item) => item.id !== id);
      writePresetStore(store);
      sendJson(response, before === store.presets.length ? 404 : 200, { ok: before !== store.presets.length });
    } catch (error) {
      sendJson(response, 500, { error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  if (url.pathname === "/api/import-boundary" && request.method === "POST") {
    try {
      const payload = JSON.parse(await readBody(request)) as {
        fileName?: string;
        text?: string;
        scaleMode?: "auto" | "explicit-units" | "illustrator-72dpi" | "viewbox-mm" | "custom-size";
        customWidthMm?: number;
        customHeightMm?: number;
      };
      if (!payload.fileName || !payload.text) throw new Error("fileName e text sono obbligatori.");
      sendJson(response, 200, parseImportedBoundarySource(payload.text, payload.fileName, {
        scaleMode: payload.scaleMode,
        customWidthMm: payload.customWidthMm,
        customHeightMm: payload.customHeightMm
      }));
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }

  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const file = resolve(webRoot, `.${pathname}`);
  if (!file.startsWith(webRoot)) {
    response.writeHead(403).end();
    return;
  }
  let content: Buffer;
  try {
    content = readFileSync(file);
  } catch {
    response.writeHead(404).end("Not found");
    return;
  }
  response.writeHead(200, { "content-type": mime[extname(file)] ?? "application/octet-stream", ...noStore });
  response.end(request.method === "HEAD" ? undefined : content);
}).listen(port, host, () => {
  console.log(`Pattern UI: http://127.0.0.1:${port}`);
  if (host === "0.0.0.0") console.log(`LAN host attivo su 0.0.0.0:${port}`);
});
