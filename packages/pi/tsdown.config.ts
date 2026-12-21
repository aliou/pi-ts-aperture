import { defineConfig, type UserConfig } from "tsdown";

const extension = (name: string): UserConfig => ({
  entry: { [`${name}/index`]: `extensions/${name}/index.ts` },
  format: "esm",
  dts: false,
  clean: false,
  tsconfig: "../../tsconfig.json",
  deps: { neverBundle: [/^typebox/] },
  outExtensions: () => ({ js: ".js" }),
});

export default defineConfig([
  extension("aperture"),
  extension("mcp"),
  {
    entry: { "provider/index": "provider/index.ts" },
    format: "esm",
    dts: { eager: true },
    clean: false,
    tsconfig: "../../tsconfig.json",
    outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
  },
]);
