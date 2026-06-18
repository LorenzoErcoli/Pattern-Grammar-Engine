import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { generatePattern } from "./index.ts";
import type { PatternConfig } from "./grammar/types.ts";

const port = Number(process.env.PORT ?? 4173);
const webRoot = resolve("web");
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};
const noStore = { "cache-control": "no-store, max-age=0" };

createServer((request, response) => {
  if (request.method === "POST" && request.url === "/api/generate") {
    let body = "";
    request.on("data", (chunk) => body += chunk);
    request.on("end", () => {
      try {
        const config = JSON.parse(body) as PatternConfig;
        const svg = generatePattern(config);
        response.writeHead(200, { "content-type": "image/svg+xml; charset=utf-8", ...noStore });
        response.end(svg);
      } catch (error) {
        response.writeHead(400, { "content-type": "application/json", ...noStore });
        response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
      }
    });
    return;
  }

  const pathname = request.url === "/" ? "/index.html" : request.url?.split("?")[0] ?? "/index.html";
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
}).listen(port, "127.0.0.1", () => console.log(`Pattern UI: http://127.0.0.1:${port}`));
