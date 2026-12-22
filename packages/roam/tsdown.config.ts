import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { core: "build-core.ts" },
  format: "esm",
  dts: { eager: true },
  tsconfig: "../../tsconfig.json",
  deps: {
    alwaysBundle: [
      /^@aliou\/pi-ts-aperture-core\//,
      /^@aliou\/ts-aperture-client$/,
    ],
    neverBundle: [/^@earendil-works\/pi-ai(?:\/|$)/],
  },
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
});
