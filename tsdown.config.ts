import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["provider/index.ts"],
  outDir: "dist/provider",
  format: "esm",
  dts: { eager: true },
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
});
