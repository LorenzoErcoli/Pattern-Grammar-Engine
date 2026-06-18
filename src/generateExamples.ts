import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { generatePattern } from "./index.ts";

const output = resolve("output/variants");
mkdirSync(output, { recursive: true });

const variants = {
  base: {
    columns: 5, rows: 5
  },
  airy: {
    columns: 5, rows: 5,
    horizontalZigzagSpacing: 2,
    horizontalCordWidth: 8.5,
    verticalZigzagWidth: 1.2,
    density: 0.9
  },
  dense: {
    columns: 7, rows: 7,
    cellWidth: 4.8,
    horizontalZigzagCount: 5,
    horizontalZigzagSpacing: 1.1,
    horizontalCordWidth: 6.4,
    verticalZigzagWidth: 0.9,
    density: 1.2,
    strokeWidth: 0.25
  }
};

for (const [name, config] of Object.entries(variants)) {
  writeFileSync(resolve(output, `${name}.svg`), generatePattern(config));
}
