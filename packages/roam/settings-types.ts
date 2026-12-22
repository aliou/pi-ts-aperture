import type { ThingSettingsProps } from "@earendil-works/pi-roam/v1/web";
import type { ApertureProviderKind } from "./contract.ts";

export const SETTINGS_READ = [
  "baseUrl",
  "providers",
  "catalogProviders",
  "models",
  "modelsRefreshedAt",
  "promptCache",
  "attribution",
  "mcpServer",
] as const;

export type ApertureHeld = ThingSettingsProps<
  typeof ApertureProviderKind,
  typeof SETTINGS_READ
>["held"];
export type ApertureConfigure = ApertureHeld["can"]["configure"];
