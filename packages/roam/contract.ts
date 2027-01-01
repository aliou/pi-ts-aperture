import {
  arr,
  bool,
  editor,
  int,
  type JsonValue,
  map,
  method,
  nul,
  obj,
  oneOf,
  opt,
  type Schema,
  str,
  union,
  unknown,
} from "@earendil-works/pi-roam/v1";
import { McpServerId } from "@earendil-works/pi-roam/v1/mcp";
import { ModelProvider, ModelView } from "@earendil-works/pi-roam/v1/providers";
import { messages } from "./messages.ts";
import { aperturePlugin } from "./plugin.ts";

export const APERTURE_APIS = [
  "openai-completions",
  "anthropic-messages",
  "openai-responses",
  "google-generative-ai",
  "google-vertex",
  "bedrock-converse-stream",
] as const;
export const ApertureApi = oneOf(...APERTURE_APIS);

const ApertureProviderSelectionV1 = obj({
  id: str({ min: 1 }),
  enabled: bool(),
  api: opt(ApertureApi),
});

const ApertureProviderSelectionV2 = obj({
  id: str({ min: 1 }),
  enabled: bool(),
  api: opt(ApertureApi),
  models: opt(arr(str())),
});

const ApertureProviderSelectionV3 = obj({
  id: str({ min: 1 }),
  enabled: bool(),
  api: opt(ApertureApi),
  piProviderId: opt(str({ min: 1 })),
  models: opt(arr(str())),
});

const ApertureProviderSelectionV4 = obj({
  id: str({ min: 1 }),
  enabled: bool(),
  api: opt(ApertureApi),
  piProviderId: opt(str({ min: 1 })),
  models: opt(arr(str())),
  disabledModels: opt(arr(str())),
});

export const ApertureProviderSelection = obj({
  id: str({ min: 1 }),
  enabled: bool(),
  api: opt(ApertureApi),
  piProviderId: opt(str({ min: 1 })),
  models: opt(arr(str())),
  disabledModels: opt(arr(str())),
  headers: opt(map(str())),
});

const TokenLimit = int({ min: 1 });
export const ApertureModelOverride = obj({
  contextWindow: opt(TokenLimit),
  maxTokens: opt(TokenLimit),
  reasoning: opt(bool()),
});
export const ApertureModelOverrides = map(ApertureModelOverride);
export const ApertureModelOverridePatch = obj({
  contextWindow: opt(union([TokenLimit, nul()])),
  maxTokens: opt(union([TokenLimit, nul()])),
  reasoning: opt(union([bool(), nul()])),
});

const CatalogModel = obj({
  id: str(),
  name: str(),
  api: str(),
  baseUrl: str(),
  kind: oneOf("chat", "classifier"),
});

export const ApertureProviderCompatibility = obj({
  openai_chat: opt(bool()),
  openai_responses: opt(bool()),
  anthropic_messages: opt(bool()),
  gemini_generate_content: opt(bool()),
  google_generate_content: opt(bool()),
  google_raw_predict: opt(bool()),
  bedrock_model_invoke: opt(bool()),
  bedrock_converse: opt(bool()),
  experimental_gemini_cli_vertex_compat: opt(bool()),
});

export const ApertureCatalogProvider = obj({
  id: str(),
  name: str(),
  description: str(),
  models: arr(CatalogModel),
  compatibility: ApertureProviderCompatibility,
});

export const ApertureAttribution = obj({
  referer: obj({ enabled: bool(), value: str() }),
  session: obj({ enabled: bool(), headers: arr(str()) }),
});

export const SESSION_ID_PLACEHOLDER = "$aperture-session-id";
export const PROVIDER_HEADERS_ENV = "APERTURE_PROVIDER_HEADERS";

export const ApertureProviderKind = aperturePlugin
  .thing("provider", {
    implements: ModelProvider,
    version: 1,
    make: { atLeast: editor, for: "people" },
    state: {
      baseUrl: str(),
      providers: arr(ApertureProviderSelectionV1),
      routes: arr(obj({ model: str(), api: str(), baseUrl: str() })),
    },
    ticks: {},
    input: obj({
      baseUrl: str({ min: 1 }),
      providers: opt(arr(ApertureProviderSelectionV1)),
    }),
  })
  .evolve(
    (e) =>
      e
        .state("providers", arr(ApertureProviderSelectionV2))
        .addState("catalogProviders", arr(ApertureCatalogProvider))
        .addMethod(
          "setProviderEnabled",
          obj({ provider: str(), enabled: bool() }),
          nul(),
        )
        .addMethod(
          "setProviderApi",
          obj({ provider: str(), api: union([ApertureApi, nul()]) }),
          nul(),
        )
        .addMethod(
          "setModelEnabled",
          obj({ provider: str(), model: str(), enabled: bool() }),
          nul(),
        )
        .addTick("configure", {
          label: messages.message("configure"),
          gives: ["setProviderEnabled", "setProviderApi", "setModelEnabled"],
        }),
    {
      input: obj({
        baseUrl: str({ min: 1 }),
        providers: opt(arr(ApertureProviderSelectionV2)),
      }),
      for: { configure: "people" },
    },
  )
  .evolve((e) =>
    e
      .addState("attribution", bool())
      .addState("mcpServer", union([McpServerId, nul()]))
      .addMethod("setBaseUrl", obj({ baseUrl: str({ min: 1 }) }), nul())
      .addMethod("setAttribution", obj({ enabled: bool() }), nul())
      .addMethod("setMcpEnabled", obj({ enabled: bool() }), nul())
      .changeTick("configure", {
        gives: [
          "setBaseUrl",
          "setProviderEnabled",
          "setProviderApi",
          "setModelEnabled",
          "setAttribution",
          "setMcpEnabled",
        ],
      }),
  )
  .evolve((e) =>
    e
      .state("attribution", ApertureAttribution)
      .addState("definitions", arr(unknown() as Schema<JsonValue>))
      .args("setAttribution", ApertureAttribution),
  )
  .evolve((e) => e.removeState("definitions"))
  .evolve(
    (e) =>
      e
        .state("providers", arr(ApertureProviderSelectionV3))
        .addMethod(
          "setPiProviderId",
          obj({
            provider: str(),
            piProviderId: union([str({ min: 1 }), nul()]),
          }),
          nul(),
        )
        .changeTick("configure", {
          gives: [
            "setBaseUrl",
            "setProviderEnabled",
            "setProviderApi",
            "setPiProviderId",
            "setModelEnabled",
            "setAttribution",
            "setMcpEnabled",
          ],
        }),
    {
      input: obj({
        baseUrl: str({ min: 1 }),
        providers: opt(arr(ApertureProviderSelectionV3)),
      }),
    },
  )
  .evolve(
    (e) =>
      e
        .state("providers", arr(ApertureProviderSelectionV4))
        .addMethod("model", obj({ model: str() }), ModelView)
        .addMethod(
          "setOverride",
          obj({ model: str(), patch: ApertureModelOverridePatch }),
          nul(),
        )
        .changeTick("configure", {
          gives: [
            "setBaseUrl",
            "setProviderEnabled",
            "setProviderApi",
            "setPiProviderId",
            "setModelEnabled",
            "setAttribution",
            "setMcpEnabled",
            "model",
            "setOverride",
          ],
        }),
    {
      input: obj({
        baseUrl: str({ min: 1 }),
        providers: opt(arr(ApertureProviderSelectionV4)),
      }),
    },
  )
  .evolve(
    (e) =>
      e
        .state("providers", arr(ApertureProviderSelection))
        .addMethod(
          "setProviderHeaders",
          obj({ provider: str(), headers: map(str()) }),
          nul(),
        )
        .changeTick("configure", {
          gives: [
            "setBaseUrl",
            "setProviderEnabled",
            "setProviderApi",
            "setPiProviderId",
            "setProviderHeaders",
            "setModelEnabled",
            "setAttribution",
            "setMcpEnabled",
            "model",
            "setOverride",
          ],
        }),
    {
      input: obj({
        baseUrl: str({ min: 1 }),
        providers: opt(arr(ApertureProviderSelection)),
      }),
    },
  );
