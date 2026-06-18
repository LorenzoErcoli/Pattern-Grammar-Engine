import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { analyzeSvg, generatePattern } from "./index.ts";

const [command, input, output] = process.argv.slice(2);
if (!command || !input || !output) throw new Error("Usage: cli.ts <analyze|generate> <input.svg> <output>");
const inputPath = resolve(input), outputPath = resolve(output);
mkdirSync(dirname(outputPath), { recursive: true });
const analysis = analyzeSvg(inputPath);

if (command === "analyze") writeFileSync(outputPath, JSON.stringify(analysis, null, 2));
else if (command === "generate") writeFileSync(outputPath, generatePattern({ columns: 5, rows: 5, sourceAnalysis: analysis, useConnectors: true }));
else throw new Error(`Unknown command: ${command}`);
console.log(`${command}: ${outputPath}`);
