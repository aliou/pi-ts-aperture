import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  dts: true,
  tsconfig: "../../tsconfig.json",
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
});
