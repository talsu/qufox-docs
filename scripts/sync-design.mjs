#!/usr/bin/env node
/** Refresh the local snapshot. A moving /next/ URL never reaches a reader. */
import { mkdir, readFile, writeFile } from "node:fs/promises";

const origin = "https://design.qufox.com";
const assets = new URL("../src/assets/", import.meta.url);
async function get(path) {
  const response = await fetch(`${origin}/${path}`, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}
const { version } = JSON.parse(await get("next/version.json"));
if (
  !/^1\.\d+\.\d+(?:-beta\.\d+)?$/.test(version) ||
  (process.argv[2] && process.argv[2] !== version)
) {
  throw new Error(`Expected a matching 1.x snapshot, found ${version}`);
}
const files = new Map();
for (const name of [
  "core.css",
  "content.css",
  "icons.svg",
  "components.json",
  "js/overlays.js",
  "js/shared.js",
]) {
  const bytes = await get(`next/${name}`);
  const valid = name.endsWith(".json")
    ? JSON.parse(bytes).version === version
    : name.endsWith(".svg")
      ? bytes.toString().startsWith("<svg ")
      : bytes.toString().startsWith(`/*! qufox-design ${version} `);
  if (!valid) throw new Error(`Unexpected ${name} for ${version}`);
  files.set(`design/${name}`, bytes);
}
// Flatten the two font families for the engine's single-segment font route.
const fonts = (await get("fonts/brand-fonts.css")).toString();
const sources = new Map();
const reference = /url\(\.\/((?:pretendard\/woff2-dynamic-subset|geist-mono)\/([\w.-]+\.woff2))\)/g;
const flat = fonts.replace(reference, (_, path, name) => {
  sources.set(name, path);
  return `url(./${name})`;
});
// Never install downloaded font CSS. Only refresh the binaries if the entire
// flattened sheet matches the local, code-reviewed copy, including comments.
const reviewed = await readFile(new URL("fonts/fonts.css", assets), "utf8");
if (!sources.size || flat !== reviewed) {
  throw new Error("Unexpected font paths or stylesheet change. Review fonts.css before syncing.");
}
for (const family of ["pretendard", "geist-mono"]) {
  const license = (await get(`fonts/${family}/LICENSE`)).toString();
  files.set(`fonts/${family}-LICENSE`, license.replace(/[ \t]+$/gm, ""));
}
const queue = [...sources];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const [name, path] = queue.pop();
      const font = await get(`fonts/${path}`);
      if (font.toString("ascii", 0, 4) !== "wOF2") throw new Error(`Invalid font: ${name}`);
      files.set(`fonts/${name}`, font);
    }
  }),
);
if (JSON.parse(await get("next/version.json")).version !== version)
  throw new Error("Design changed during download");
await mkdir(new URL("design/js/", assets), { recursive: true });
await mkdir(new URL("fonts/", assets), { recursive: true });
files.set("design/VERSION", `${version}\n`);
for (const [name, bytes] of files) await writeFile(new URL(name, assets), bytes);
console.log(`Pinned Qufox Design ${version} with ${sources.size} local font subsets.`);
