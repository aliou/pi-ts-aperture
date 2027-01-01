import { normalizeInputUrl } from "@aliou/pi-ts-aperture-core/url";
import {
  registerSettingsCommand,
  type SettingsCommandOptions,
} from "@aliou/pi-utils-settings";
import type { AnyModel } from "@earendil-works/pi-ai";
import type {
  ExtensionAPI,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import type {
  ApertureConfig,
  ResolvedConfig,
} from "../../shared/config/loader";
import { configLoader } from "../../shared/config/loader";
import { buildDedicatedTab } from "./dedicated-tab";
import { buildGlobalSections } from "./global-tab";
import { buildMcpTab } from "./mcp-tab";
import { buildProxyTab } from "./proxy-tab";
import { SETTINGS_CONTENT_HEIGHT } from "./shared";

export const APERTURE_SETTINGS_COMMAND = "aperture:settings" as const;

/**
 * Register the `/aperture:settings` command.
 *
 * The settings UI is split into one Global scope tab (Connection + Setup)
 * plus one extra tab per capability (Proxy, Dedicated, MCP), built
 * in `settings/<tab>-tab.ts` and assembled here into a single
 * {@link SettingsCommandOptions} handed to {@link registerSettingsCommand}.
 *
 * Tab shortcut aliases (`/aperture:proxy`, `/aperture:dedicated`,
 * `/aperture:mcp`) open the same UI on a preselected tab; tab ids are
 * validated by `registerSettingsCommand` at registration time.
 */
export function registerApertureSettings(
  pi: ExtensionAPI,
  onSync: (ctx: ExtensionContext) => void,
  getKnownModels: () => AnyModel[],
): void {
  registerSettingsCommand<ApertureConfig, ResolvedConfig>(pi, {
    commandName: APERTURE_SETTINGS_COMMAND,
    title: "Aperture Settings",
    configStore: configLoader,
    aliases: [
      {
        commandName: "aperture:proxy",
        tabId: "proxy",
        description: "Edit Aperture proxy routing",
      },
      {
        commandName: "aperture:dedicated",
        tabId: "dedicated",
        description: "Edit Aperture dedicated providers",
      },
      {
        commandName: "aperture:mcp",
        tabId: "mcp",
        description: "Edit Aperture MCP settings",
      },
    ],
    // Fixed body height; editors built by the tabs use the same budget
    // (SETTINGS_CONTENT_HEIGHT) so submenus share the panel's flex layout.
    contentHeight: SETTINGS_CONTENT_HEIGHT,

    buildSections: buildGlobalSections,

    extraTabs: [
      buildProxyTab(getKnownModels),
      buildDedicatedTab(getKnownModels),
      buildMcpTab(),
    ],

    onSettingChange: (id, newValue, config) => {
      const updated = structuredClone(config);
      if (id === "baseUrl") updated.baseUrl = normalizeInputUrl(newValue);
      if (id === "shouldSendProvenanceHeaders")
        updated.shouldSendProvenanceHeaders = newValue === "enabled";
      if (id === "proxy.enabled")
        updated.proxy = { ...updated.proxy, enabled: newValue === "enabled" };
      if (id === "dedicated.enabled")
        updated.dedicated = {
          ...updated.dedicated,
          enabled: newValue === "enabled",
        };
      if (id === "mcp.enabled")
        updated.mcp = {
          ...updated.mcp,
          enabled: newValue === "enabled",
        };
      if (id === "onboardingDone") {
        updated.onboardingDone = newValue === "completed";
        updated.onboarding = {
          ...updated.onboarding,
          enabled: !updated.onboardingDone,
        };
      }
      if (id === "onboardingEnabled")
        updated.onboarding = {
          ...updated.onboarding,
          enabled: newValue === "enabled",
        };
      return updated;
    },
    onSave: (ctx) => onSync(ctx),
  });
}
