import type {
  Api,
  ClassifierApi,
  ClassifierModel,
  Model,
} from "@earendil-works/pi-ai";
import {
  arr,
  type Ctx,
  defineFacet,
  type EpochMs,
  type IdOf,
  invalid,
  type JsonValue,
  method,
  nul,
  obj,
  type PiRoamPrincipal,
  type Schema,
  type Static,
  str,
  union,
  unknown,
} from "@earendil-works/pi-roam/v1";
import { McpServerId, McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import {
  BUILT_IN_PROVIDERS,
  DEFAULT_PROMPT_CACHE,
  type ModelCatalog,
  type ModelId,
  ModelsRefreshedAt,
  PromptCache,
  ProviderId,
  type ProviderTypeId,
  providerTypeOf,
} from "@earendil-works/pi-roam/v1/providers";
import {
  type AnyModel,
  calculateCost,
  getModelType,
  isModelType,
  loadProvider,
  makeThing,
  Things,
  thingServer,
} from "@earendil-works/pi-roam/v1/server";
import {
  ModelDefinitions,
  ModelRows,
  modelDefinition,
  modelInfo,
  modelRows,
  setPromptCache,
  typedModelInfo,
} from "@earendil-works/pi-roam/v1/server/providers";
import {
  ApertureAttribution,
  ApertureCatalogProvider,
  ApertureProviderKind,
  ApertureProviderSelection,
  SESSION_ID_PLACEHOLDER,
} from "./contract.ts";
import {
  APERTURE_OPENAI_DECISIONS_API,
  APERTURE_SYSTEM_ONE_API,
  type ApertureProvider,
  createOpenAIDecisionsClassifier,
  createSystemOneClassifier,
  DEDICATED_PROVIDER_ID,
  type DedicatedProviderSelection,
  fetchDedicatedCatalog,
  providerBaseUrl,
  toGatewayUrl,
} from "./dist/core.js";
import { messages } from "./messages.ts";
import { aperturePlugin } from "./plugin.ts";

const BaseUrl = aperturePlugin.thingValue(ApertureProviderKind, "base-url", {
  version: 1,
  schema: str(),
  empty: "",
});
const Providers = aperturePlugin.thingValue(ApertureProviderKind, "providers", {
  version: 3,
  schema: arr(ApertureProviderSelection),
  empty: [],
  migrate: (old) => old as Static<typeof ApertureProviderSelection>[],
});
const CatalogProviders = aperturePlugin.thingValue(
  ApertureProviderKind,
  "catalog-providers",
  {
    version: 2,
    schema: arr(ApertureCatalogProvider),
    empty: [],
    migrate: (old) =>
      (old as Static<typeof ApertureCatalogProvider>[]).map((provider) => ({
        ...provider,
        compatibility: {},
      })),
  },
);
const Models = aperturePlugin.thingValue(ApertureProviderKind, "catalog", {
  version: 1,
  schema: arr(unknown() as Schema<JsonValue>),
  empty: [],
});
const RefreshedAt = aperturePlugin.thingValue(
  ApertureProviderKind,
  "refreshed-at",
  {
    version: 1,
    schema: ModelsRefreshedAt,
    empty: { kind: "never" },
  },
);
const CatalogProblem = aperturePlugin.thingValue(
  ApertureProviderKind,
  "catalog-problem",
  {
    version: 1,
    schema: union([str(), nul()]),
    empty: null,
  },
);
const PromptCacheValue = aperturePlugin.thingValue(
  ApertureProviderKind,
  "prompt-cache",
  {
    version: 1,
    schema: PromptCache,
    empty: DEFAULT_PROMPT_CACHE,
  },
);
const DEFAULT_ATTRIBUTION = {
  referer: { enabled: false, value: "" },
  session: { enabled: true, headers: ["x-session-id"] },
};
const Attribution = aperturePlugin.thingValue(
  ApertureProviderKind,
  "attribution",
  {
    version: 2,
    schema: ApertureAttribution,
    empty: DEFAULT_ATTRIBUTION,
    migrate: (old) =>
      typeof old === "boolean"
        ? {
            referer: { enabled: old, value: old ? "https://pi.dev" : "" },
            session: { enabled: old, headers: ["x-session-id"] },
          }
        : DEFAULT_ATTRIBUTION,
  },
);
const McpServer = aperturePlugin.thingValue(
  ApertureProviderKind,
  "mcp-server",
  {
    version: 1,
    schema: union([McpServerId, nul()]),
    empty: null,
  },
);
const Rows = aperturePlugin.local("model-rows", {
  version: 1,
  params: { provider: ProviderId },
  members: { rows: ModelRows },
});
const Catalogs = aperturePlugin.local("catalogs", {
  version: 2,
  params: { provider: ProviderId },
  members: {
    models: method(obj({}), arr(unknown() as Schema<JsonValue>)),
  },
});
const classifierApis = {
  [APERTURE_SYSTEM_ONE_API]: {
    classify: createSystemOneClassifier(calculateCost),
  },
  [APERTURE_OPENAI_DECISIONS_API]: {
    classify: createOpenAIDecisionsClassifier(calculateCost),
  },
};

const HEADER_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

function asModels(value: JsonValue[]): AnyModel[] {
  return value as unknown as AnyModel[];
}

function catalogOf(problem: string | null): ModelCatalog {
  return problem === null
    ? { kind: "listed" }
    : {
        kind: "failed",
        message: messages.message("catalogFailed"),
        details: problem,
      };
}

export default defineFacet((host, self) => {
  host.serve(Rows, ({ provider }, object) => {
    const models = Models.at(
      object,
      provider as IdOf<typeof ApertureProviderKind>,
    );
    const providers = CatalogProviders.at(
      object,
      provider as IdOf<typeof ApertureProviderKind>,
    );
    const infos = object.derive(
      [models.value, providers.value],
      ([value, catalogProviders]) =>
        asModels(value)
          .filter((model): model is Model<Api> => isModelType(model, "chat"))
          .map((model) => {
            const upstream = catalogProviders.find((candidate) =>
              candidate.models.some(({ id }) => id === model.id),
            );
            return {
              ...modelInfo(model),
              name:
                upstream === undefined
                  ? model.name
                  : `${model.name} · ${upstream.name}`,
            };
          }),
    );
    return { rows: modelRows(object, infos) };
  });
  host.serve(Catalogs, ({ provider }, object) => {
    const models = Models.at(
      object,
      provider as IdOf<typeof ApertureProviderKind>,
    );
    return {
      models: async () => asModels(models.value.value).map(modelDefinition),
    };
  });
  async function registryModels() {
    const loaded = await Promise.all(
      BUILT_IN_PROVIDERS.map((provider) =>
        loadProvider(providerTypeOf(provider)),
      ),
    );
    return loaded.flatMap((provider) =>
      provider === undefined
        ? []
        : [...(provider.getAllModels?.() ?? provider.getModels())],
    );
  }

  async function fetchCatalog(
    baseUrl: string,
    providers: readonly DedicatedProviderSelection[],
    signal: AbortSignal | undefined,
  ) {
    const gatewayUrl = toGatewayUrl(baseUrl);
    if (gatewayUrl === null)
      throw invalid("args", "aliou.aperture: a gateway URL is required");
    const nativeModels = await registryModels();
    let views: ReturnType<typeof providerViews> = [];
    const models = await fetchDedicatedCatalog(signal, {
      gatewayUrl,
      baseUrl: providerBaseUrl(gatewayUrl),
      providers,
      getRegistryModels: () => nativeModels,
      classifierApis,
      getModelType,
      onCatalog: (available, found) => {
        views = providerViews(available, found);
      },
    });
    return { models, views };
  }

  function providerViews(models: AnyModel[], providers: ApertureProvider[]) {
    return providers.map((provider) => ({
      id: provider.id,
      name: provider.name,
      description: provider.description,
      compatibility: provider.compatibility,
      models: provider.models.flatMap((modelId) => {
        const id = `${provider.id}/${modelId}`;
        const model =
          models.find(
            (candidate) =>
              candidate.id === id && isModelType(candidate, "chat"),
          ) ?? models.find((candidate) => candidate.id === id);
        if (model === undefined || !("baseUrl" in model)) return [];
        return [
          {
            id: model.id,
            name: model.name,
            api: model.api,
            baseUrl: model.baseUrl,
            kind: isModelType(model, "chat")
              ? ("chat" as const)
              : ("classifier" as const),
          },
        ];
      }),
    }));
  }

  thingServer(host, ApertureProviderKind, {
    values: [
      BaseUrl,
      Providers,
      Models,
      RefreshedAt,
      CatalogProblem,
      CatalogProviders,
      PromptCacheValue,
      Attribution,
      McpServer,
    ],
    implement: ({ thing, self: object }) => {
      const things = object.get(Things, {});
      const baseUrl = BaseUrl.at(object, thing);
      const providers = Providers.at(object, thing);
      const models = Models.at(object, thing);
      const refreshedAt = RefreshedAt.at(object, thing);
      const problem = CatalogProblem.at(object, thing);
      const catalogProviders = CatalogProviders.at(object, thing);
      const promptCache = PromptCacheValue.at(object, thing);
      const attribution = Attribution.at(object, thing);
      const mcpServer = McpServer.at(object, thing);
      async function refresh(ctx: Ctx<PiRoamPrincipal>) {
        try {
          const catalog = await fetchCatalog(
            baseUrl.value.value,
            providers.value.value,
            ctx.abortSignal,
          );
          await models.update(() => catalog.models.map(modelDefinition), ctx);
          await catalogProviders.update(() => catalog.views, ctx);
          await problem.update(() => null, ctx);
          await refreshedAt.update(
            () => ({ kind: "refreshed", at: Date.now() as EpochMs }),
            ctx,
          );
        } catch (error) {
          const details =
            error instanceof Error ? error.message : String(error);
          await problem.update(() => details, ctx);
          throw error;
        }
      }

      async function updateSelection(
        change: (
          current: readonly Static<typeof ApertureProviderSelection>[],
        ) => Static<typeof ApertureProviderSelection>[],
        ctx: Ctx<PiRoamPrincipal>,
      ) {
        await providers.update((current) => {
          const selection =
            current.length === 0
              ? catalogProviders.value.value.map((provider) => ({
                  id: provider.id,
                  enabled: true,
                }))
              : current;
          return change(selection);
        }, ctx);
        await refresh(ctx);
        return null;
      }

      return {
        baseUrl: baseUrl.value,
        attribution: attribution.value,
        mcpServer: mcpServer.value,
        catalogProviders: catalogProviders.value,
        providers: providers.value,
        routes: object.derive([models.value], ([value]) =>
          asModels(value).flatMap((model) =>
            "baseUrl" in model
              ? [{ model: model.id, api: model.api, baseUrl: model.baseUrl }]
              : [],
          ),
        ),
        info: object.derive([problem.value], ([details]) => ({
          providerType: DEDICATED_PROVIDER_ID as ProviderTypeId,
          providerName: "Aperture",
          method: "api_key" as const,
          status: "signedIn" as const,
          catalog: catalogOf(details),
        })),
        models: object.list(
          "models",
          object.get(Rows, { provider: thing }).rows,
        ).value,
        authorize: async ({
          model,
        }: {
          model?: ModelId;
          revision?: string;
        }) => {
          const selected =
            model === undefined
              ? undefined
              : asModels(models.value.value).find(({ id }) => id === model);
          if (model !== undefined && selected === undefined) {
            throw invalid(
              "args",
              `aliou.aperture: model ${model} is not offered`,
            );
          }
          return {
            auth: {
              apiKey: "-",
              headers: {
                ...(attribution.value.value.referer.enabled &&
                attribution.value.value.referer.value !== ""
                  ? { Referer: attribution.value.value.referer.value }
                  : {}),
                ...(attribution.value.value.session.enabled
                  ? Object.fromEntries(
                      attribution.value.value.session.headers.map((header) => [
                        header,
                        SESSION_ID_PLACEHOLDER,
                      ]),
                    )
                  : {}),
              },
              ...(selected && "baseUrl" in selected
                ? { baseUrl: selected.baseUrl }
                : {}),
            },
            source: "aperture gateway",
          };
        },
        signInAgain: async () => {
          throw invalid(
            "args",
            "aliou.aperture: ambient Tailscale authentication has no sign-in flow",
            {
              message: messages.message("noSignIn"),
            },
          );
        },
        setBaseUrl: async ({ baseUrl: next }, ctx) => {
          const gatewayUrl = toGatewayUrl(next);
          if (gatewayUrl === null)
            throw invalid("args", "aliou.aperture: a gateway URL is required");
          const catalog = await fetchCatalog(
            gatewayUrl,
            providers.value.value,
            ctx.abortSignal,
          );
          await baseUrl.update(() => gatewayUrl, ctx);
          await models.update(() => catalog.models.map(modelDefinition), ctx);
          await catalogProviders.update(() => catalog.views, ctx);
          await problem.update(() => null, ctx);
          await refreshedAt.update(
            () => ({ kind: "refreshed", at: Date.now() as EpochMs }),
            ctx,
          );
          const server = mcpServer.value.value;
          if (server !== null) {
            const workspace = await things.pi({}, ctx);
            const mcp = await ctx.get(McpServerKind.contract, {
              workspace,
              thing: server,
            });
            if (mcp.setTransport === undefined) {
              throw invalid(
                "args",
                "aliou.aperture: MCP transport configuration is unavailable",
              );
            }
            await mcp.setTransport(
              { transport: { kind: "http", url: `${gatewayUrl}/v1/mcp` } },
              ctx,
            );
          }
          return null;
        },
        setAttribution: async (change, ctx) => {
          if (
            change.session.enabled &&
            change.session.headers.some((header) => !HEADER_NAME.test(header))
          ) {
            throw invalid(
              "args",
              "aliou.aperture: session header names must be valid HTTP header names",
            );
          }
          if (change.referer.enabled || change.referer.value !== "") {
            const url = URL.parse(change.referer.value);
            if (
              url === null ||
              (url.protocol !== "http:" && url.protocol !== "https:")
            ) {
              throw invalid(
                "args",
                "aliou.aperture: Referer must be a valid HTTP(S) URL",
              );
            }
          }
          await attribution.update(() => change, ctx);
          return null;
        },
        setMcpEnabled: async ({ enabled }, ctx) => {
          let current = mcpServer.value.value;
          if (
            current !== null &&
            (await things.nameOf({ thing: current }, ctx)) === null
          ) {
            await mcpServer.update(() => null, ctx);
            current = null;
          }
          if (enabled && current !== null) return null;
          if (!enabled) {
            if (current === null) return null;
            await things.remove({ thing: current }, ctx);
            await mcpServer.update(() => null, ctx);
            return null;
          }
          const workspace = await things.pi({}, ctx);
          const made = await makeThing(
            things,
            McpServerKind,
            {
              workspace,
              name: `Aperture MCP - ${new URL(baseUrl.value.value).host}`,
              input: {
                transport: {
                  kind: "http",
                  url: `${baseUrl.value.value}/v1/mcp`,
                },
              },
              by: { kind: "plugin", plugin: aperturePlugin.name },
              key: `aperture/${thing}`,
            },
            ctx,
          );
          await mcpServer.update(() => made.thing, ctx);
          return null;
        },
        setProviderEnabled: async ({ provider, enabled }, ctx) =>
          updateSelection(
            (current) =>
              current.map((entry) =>
                entry.id === provider ? { ...entry, enabled } : entry,
              ),
            ctx,
          ),
        setProviderApi: async ({ provider, api }, ctx) =>
          updateSelection(
            (current) =>
              current.map((entry) => {
                if (entry.id !== provider) return entry;
                const { api: _previous, ...rest } = entry;
                return api === null ? rest : { ...rest, api };
              }),
            ctx,
          ),
        setPiProviderId: async ({ provider, piProviderId }, ctx) =>
          updateSelection(
            (current) =>
              current.map((entry) => {
                if (entry.id !== provider) return entry;
                const { piProviderId: _previous, ...rest } = entry;
                return piProviderId === null ? rest : { ...rest, piProviderId };
              }),
            ctx,
          ),
        setModelEnabled: async ({ provider, model, enabled }, ctx) => {
          return updateSelection(
            (current) =>
              current.map((entry) => {
                if (entry.id !== provider) return entry;
                const providerModels =
                  catalogProviders.value.value.find(({ id }) => id === provider)
                    ?.models ?? [];
                const selected =
                  entry.models ?? providerModels.map(({ id }) => id);
                const models = enabled
                  ? [...new Set([...selected, model])]
                  : selected.filter((id) => id !== model);
                return { ...entry, models };
              }),
            ctx,
          );
        },
        modelsRefreshedAt: refreshedAt.value,
        refreshModels: async (_args, ctx) => {
          await refresh(ctx);
          return null;
        },
        promptCache: promptCache.value,
        setPromptCache: (change, ctx) =>
          setPromptCache(promptCache, change, ctx),
      };
    },
    making: async ({ thing, input }, ctx) => {
      const providers = input.providers ?? [];
      const catalog = await fetchCatalog(
        input.baseUrl,
        providers,
        ctx.abortSignal,
      );
      await BaseUrl.start(thing, toGatewayUrl(input.baseUrl)!, ctx);
      await Providers.start(thing, providers, ctx);
      await Models.start(thing, catalog.models.map(modelDefinition), ctx);
      await CatalogProviders.start(thing, catalog.views, ctx);
      await RefreshedAt.start(
        thing,
        { kind: "refreshed", at: Date.now() as EpochMs },
        ctx,
      );
    },
  });

  async function definitions(provider: ProviderId, ctx: Ctx<PiRoamPrincipal>) {
    const catalogs = await ctx.get(Catalogs, { provider });
    return asModels(await catalogs.models({}, ctx));
  }

  self.contribute(ModelDefinitions, [
    {
      kind: ApertureProviderKind.name,
      definition: async (provider: ProviderId, model: ModelId, ctx) => {
        const models = await definitions(provider, ctx);
        const found = models.find(({ id }) => id === model);
        return found === undefined ? undefined : modelDefinition(found);
      },
      typed: async (provider: ProviderId, ctx) => {
        const models = await definitions(provider, ctx);
        const chatIds = new Set(
          models
            .filter((model) => isModelType(model, "chat"))
            .map(({ id }) => id),
        );
        return models
          .filter(
            (model): model is ClassifierModel<ClassifierApi> =>
              isModelType(model, "classifier") && !chatIds.has(model.id),
          )
          .map(typedModelInfo);
      },
    },
  ]);
});
