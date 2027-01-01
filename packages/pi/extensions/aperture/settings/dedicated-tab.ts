import {
  type ExtraSettingsTab,
  FuzzySelector,
  SettingsDetailEditor,
  type SettingsDetailField,
  type SettingsSection,
  type SettingsSubmenuContext,
  type SettingsTheme,
} from "@aliou/pi-utils-settings";
import { ApertureClient } from "@aliou/ts-aperture-client";
import type { AnyModel } from "@earendil-works/pi-ai";
import type {
  ApertureConfig,
  DedicatedProviderConfig,
  ResolvedConfig,
} from "../../shared/config/loader";
import {
  localProviderIds,
  mapDedicatedProviders,
} from "../../shared/provider-mapping";
import { AsyncEditor } from "./async-editor";
import { providerHeadersField } from "./provider-headers";
import {
  apiSelectionField,
  boolLabel,
  GLOBAL_SCOPE,
  getTabConfig,
  providerSummary,
  SETTINGS_CONTENT_HEIGHT,
} from "./shared";

function piProviderField({
  provider,
  localIds,
  theme,
  onChange,
}: {
  provider: DedicatedProviderConfig;
  localIds: readonly string[];
  theme: SettingsTheme;
  onChange: () => void;
}): SettingsDetailField {
  const auto = `auto (${localIds.includes(provider.id) ? provider.id : "no match"})`;
  const getValue = () => provider.piProviderId ?? auto;
  return {
    type: "submenu",
    id: `dedicated.provider.${provider.id}.piProviderId`,
    label: "Pi provider",
    description:
      "Local Pi provider whose model definitions these models use, including prompt cache lifetimes and compatibility. Auto uses the one with the same id.",
    getValue,
    submenu: (done, ctx) =>
      new FuzzySelector({
        label: `Pi provider for ${provider.name ?? provider.id}`,
        items: [auto, ...localIds],
        currentValue: getValue(),
        theme,
        hideHint: ctx.hideHint,
        onSelect: (value) => {
          provider.piProviderId = value === auto ? undefined : value;
          onChange();
          done();
        },
        onDone: () => done(),
      }),
  };
}

export function buildDedicatedTab(
  getKnownModels: () => AnyModel[],
): ExtraSettingsTab<ApertureConfig, ResolvedConfig> {
  return {
    id: "dedicated",
    label: "Dedicated",
    buildSections: (ctx): SettingsSection[] => {
      const draft = getTabConfig(ctx);
      const { setDraftForScope, theme: settingsTheme } = ctx;
      const baseUrl = draft.baseUrl ?? ctx.resolved.baseUrl;
      const dedicatedEnabled =
        draft.dedicated?.enabled ?? ctx.resolved.dedicated.enabled;
      const dedicatedProviders =
        draft.dedicated?.providers ?? ctx.resolved.dedicated.providers;

      return [
        {
          label: "Dedicated",
          items: [
            {
              id: "dedicated.enabled",
              label: "Dedicated Aperture provider",
              description: "Register a standalone aperture provider",
              currentValue: boolLabel(dedicatedEnabled),
              values: ["enabled", "disabled"],
            },
            {
              id: "dedicated.providers",
              label: "Aperture providers",
              description:
                "Choose which gateway providers contribute to the aperture provider, with per-provider routing options",
              currentValue:
                dedicatedProviders.length > 0
                  ? `${dedicatedProviders.filter((p) => p.enabled).length}/${dedicatedProviders.length} enabled`
                  : "all (no filter)",
              submenu: (
                _val,
                submenuDone,
                submenuCtx: SettingsSubmenuContext,
              ) =>
                new AsyncEditor({
                  requestRender: submenuCtx.requestRender,
                  onCancel: () => submenuDone(undefined),
                  loadingDescription: "Fetching gateway providers",
                  hideHint: submenuCtx.hideHint,
                  loader: async (signal, loaderCtx) => {
                    const gatewayProviders = await new ApertureClient(
                      baseUrl,
                    ).providers(signal);
                    const compatibilityById = new Map(
                      gatewayProviders.map((gp) => [gp.id, gp.compatibility]),
                    );
                    const providers: DedicatedProviderConfig[] =
                      mapDedicatedProviders(
                        gatewayProviders,
                        dedicatedProviders,
                      );
                    const localIds = localProviderIds(getKnownModels());
                    const persistProviders = () => {
                      const updated = structuredClone(draft) as ApertureConfig;
                      updated.dedicated = {
                        ...updated.dedicated,
                        providers,
                      };
                      setDraftForScope(GLOBAL_SCOPE, updated);
                    };
                    persistProviders();
                    const fields: SettingsDetailField[] = providers.map(
                      (p: DedicatedProviderConfig) => {
                        const apiField = apiSelectionField({
                          id: `dedicated.provider.${p.id}.api`,
                          compatibility: compatibilityById.get(p.id),
                          getValue: () => p.api,
                          setValue: (value) => {
                            p.api = value;
                            persistProviders();
                          },
                        });
                        return {
                          type: "submenu" as const,
                          id: `dedicated.provider.${p.id}`,
                          label: p.name ?? p.id,
                          description: `Dedicated toggle and routing for ${p.name ?? p.id}`,
                          getValue: () => providerSummary(p.enabled, p.api),
                          submenu: (providerDone, providerCtx) =>
                            new SettingsDetailEditor({
                              title: () =>
                                `${p.name ?? p.id} (${p.enabled ? "enabled" : "disabled"})`,
                              fields: [
                                {
                                  type: "boolean" as const,
                                  id: `dedicated.provider.${p.id}.enabled`,
                                  label: "Include provider",
                                  description:
                                    "Include this provider's models in the aperture provider",
                                  getValue: () => p.enabled,
                                  setValue: (value: boolean) => {
                                    p.enabled = value;
                                    persistProviders();
                                  },
                                  trueLabel: "enabled",
                                  falseLabel: "disabled",
                                },
                                ...(apiField ? [apiField] : []),
                                piProviderField({
                                  provider: p,
                                  localIds,
                                  theme: settingsTheme,
                                  onChange: persistProviders,
                                }),
                                providerHeadersField({
                                  id: `dedicated.provider.${p.id}.headers`,
                                  title: `${p.name ?? p.id} headers`,
                                  theme: settingsTheme,
                                  getValue: () => p.headers ?? {},
                                  setValue: (headers) => {
                                    p.headers = headers;
                                    persistProviders();
                                  },
                                }),
                              ],
                              theme: settingsTheme,
                              requestRender: providerCtx.requestRender,
                              hideHint: providerCtx.hideHint,
                              contentHeight: SETTINGS_CONTENT_HEIGHT,
                              onDone: () => providerDone(),
                            }),
                        };
                      },
                    );
                    return new SettingsDetailEditor({
                      title: () =>
                        `Dedicated Providers (${providers.filter((p) => p.enabled).length}/${providers.length})`,
                      fields,
                      theme: settingsTheme,
                      requestRender: submenuCtx.requestRender,
                      hideHint: loaderCtx.hideHint,
                      contentHeight: SETTINGS_CONTENT_HEIGHT,
                      onDone: () =>
                        submenuDone(
                          providers.length > 0
                            ? `${providers.filter((p) => p.enabled).length}/${providers.length} enabled`
                            : "none",
                        ),
                      getDoneSummary: () =>
                        providers.length > 0
                          ? `${providers.filter((p) => p.enabled).length}/${providers.length} enabled`
                          : "none",
                      emptyStateText:
                        "No providers found on the Aperture gateway.",
                    });
                  },
                }),
            },
          ],
        },
      ];
    },
    onSettingChange: (id, newValue, ctx) => {
      ctx.applySettingChangeToScope(GLOBAL_SCOPE, id, newValue);
    },
  };
}
