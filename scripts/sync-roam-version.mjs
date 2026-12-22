import { readFileSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../packages/roam/package.json", import.meta.url), "utf8"));
const manifestPath = new URL("../packages/roam/plugin.json", import.meta.url);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

if (manifest.version !== pkg.version) {
  if (process.argv.includes("--check")) {
    throw new Error("Roam plugin and package versions must match");
  }
  writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, version: pkg.version }, null, 2)}\n`);
}
