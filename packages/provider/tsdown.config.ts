import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  dts: { eager: true },
  tsconfig: "../../tsconfig.json",
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
});
