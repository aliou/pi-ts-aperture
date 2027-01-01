import type { ModelsDevCatalog } from "@aliou/pi-ts-aperture-core/model-metadata";
import { DEDICATED_PROVIDER_ID } from "@aliou/pi-ts-aperture-core/provider/dedicated";
import type { ApertureProvider } from "@aliou/ts-aperture-client";
import type {
  AnyModel,
  Api,
  ModelsStoreEntry,
  Provider,
  ProviderHeaders,
  ProviderModelsStore,
  ProviderStreams,
  RefreshModelsContext,
  TranscriptContext,
} from "@earendil-works/pi-ai";
import { getModelType, isModelType } from "@earendil-works/pi-ai";
import { builtinProviders } from "@earendil-works/pi-ai/providers/all";
import { assert, beforeEach, describe, expect, test, vi } from "vitest";
import type { ProvenanceOptions } from "./headers";
import createApertureProvider, {
  DEFAULT_ATTRIBUTION_URL,
  provenanceRequestHeaders,
  SESSION_ID_HEADER,
  withProvenanceHeaders,
} from "./index";

const mocks = vi.hoisted(() => ({
  client: vi.fn(),
  providers: vi.fn<(signal?: AbortSignal) => Promise<ApertureProvider[]>>(),
  fetchModelsDevCatalog: vi.fn<() => Promise<ModelsDevCatalog | null>>(
    async () => null,
  ),
}));

vi.mock("@aliou/ts-aperture-client", () => ({
  ApertureClient: mocks.client,
}));

vi.mock("@aliou/pi-ts-aperture-core/model-metadata", async (importOriginal) => {
  const original =
    await importOriginal<
      typeof import("@aliou/pi-ts-aperture-core/model-metadata")
    >();
  return {
    ...original,
    fetchModelsDevCatalog: mocks.fetchModelsDevCatalog,
  };
});

const clientMock = vi.mocked(mocks.client);
const providersMock = vi.mocked(mocks.providers);
const fetchModelsDevCatalogMock = vi.mocked(mocks.fetchModelsDevCatalog);

const GATEWAY = "https://ai.pango-lin.ts.net";

const UNCOPIED_MODEL_FIELDS = [
  "id",
  "provider",
  "api",
  "baseUrl",
  "headers",
  "type",
  "rank",
  "label",
  "lab",
  "enabled",
  "providers",
  "free",
];

function chatModel(
  id: string,
  api: Api,
  baseUrl: string,
  name = id,
  compat: AnyModel["compat"] | null = { supportsDeveloperRole: false },
): AnyModel {
  return {
    provider: DEDICATED_PROVIDER_ID,
    id,
    api,
    baseUrl,
    name,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128_000,
    maxTokens: 8_192,
    ...(compat ? { compat } : {}),
  };
}

function gatewayProvider(
  id: string,
  models: string[],
  compatibility: ApertureProvider["compatibility"] = { openai_chat: true },
): ApertureProvider {
  return { id, name: id, models, compatibility, modelInfoById: {} };
}

async function refreshWithStore(
  provider: Provider,
  store: ProviderModelsStore & { entry?: ModelsStoreEntry },
  allowNetwork: boolean,
): Promise<readonly AnyModel[]> {
  if (!provider.refreshModels) throw new Error("no refreshModels");
  const context: RefreshModelsContext = {
    allowNetwork,
    signal: new AbortController().signal,
    get stored() {
      return store.entry;
    },
    publish: async (publication) => {
      if (publication.persist) await store.write(publication.persist);
      publication.update?.();
      return true;
    },
  };
  await provider.refreshModels(context);
  return provider.getAllModels?.() ?? provider.getModels();
}

beforeEach(() => {
  // biome-ignore lint/complexity/useArrowFunction: must be constructible (new ApertureClient)
  clientMock.mockImplementation(function () {
    return { providers: providersMock };
  });
  providersMock.mockReset();
  fetchModelsDevCatalogMock.mockReset();
  fetchModelsDevCatalogMock.mockResolvedValue(null);
});

describe("createApertureProvider", () => {
  test("builds the aperture provider against the normalized gateway URL", () => {
    const provider = createApertureProvider({ baseUrl: "ai.pango-lin.ts.net" });
    expect(provider.id).toBe("aperture");
    expect(provider.name).toBe("Aperture");
    expect(provider.baseUrl).toBe("http://ai.pango-lin.ts.net/v1");
  });

  test("keeps explicit https URLs without rewriting", () => {
    const provider = createApertureProvider({ baseUrl: `${GATEWAY}/v1` });
    expect(provider.baseUrl).toBe(`${GATEWAY}/v1`);
  });

  test.each(["", "   "])("rejects empty baseUrl %j", (baseUrl) => {
    expect(() => createApertureProvider({ baseUrl })).toThrow(
      "Aperture provider requires a gateway baseUrl",
    );
  });

  test("owns gateway auth: always configured, placeholder api key", async () => {
    const provider = createApertureProvider({ baseUrl: GATEWAY });
    const check = await provider.auth.apiKey.check({
      credential: undefined,
    } as never);
    expect(check).toEqual({ type: "api_key", source: "aperture gateway" });
    const resolved = await provider.auth.apiKey.resolve({} as never);
    expect(resolved).toEqual({
      auth: { apiKey: "-" },
      source: "aperture gateway",
    });
  });

  test("stamps Referer provenance on the provider by default", () => {
    const provider = createApertureProvider({ baseUrl: GATEWAY });
    expect(provider.headers).toEqual({ Referer: DEFAULT_ATTRIBUTION_URL });
  });

  test("drops provenance headers when disabled and honors a referer override", () => {
    const disabled = createApertureProvider({
      baseUrl: GATEWAY,
      provenance: { enabled: false },
    });
    expect(disabled.headers).toBeUndefined();

    const override = createApertureProvider({
      baseUrl: GATEWAY,
      provenance: { referer: "https://host.example/app" },
    });
    expect(override.headers).toEqual({ Referer: "https://host.example/app" });
  });

  test("throws for a model api the entry does not dispatch", () => {
    const provider = createApertureProvider({ baseUrl: GATEWAY });
    const model = chatModel(
      "prov/model",
      "mistral-conversations" as Api,
      `${GATEWAY}/v1`,
    ) as never as Parameters<Provider["stream"]>[0];
    const context = { messages: [] } as unknown as TranscriptContext;
    expect(() => provider.stream(model, context)).toThrow(
      "Unsupported Aperture provider API",
    );
  });

  test("fetches and adopts the gateway catalog, persisting the catalog key", async () => {
    providersMock.mockResolvedValue([gatewayProvider("prov", ["model"])]);
    const provider = createApertureProvider({ baseUrl: GATEWAY });
    const store: ProviderModelsStore & { entry?: ModelsStoreEntry } = {
      read: async () => store.entry,
      write: async (entry) => {
        store.entry = entry;
      },
      delete: async () => {
        store.entry = undefined;
      },
    };

    const models = await refreshWithStore(provider, store, true);

    expect(models).toEqual([
      chatModel("prov/model", "openai-completions", `${GATEWAY}/v1`, "model"),
    ]);
    expect(store.entry?.catalogKey).toBe(`${GATEWAY} * v3`);
    expect(store.entry?.models).toEqual(models);
  });

  test("restores a cache-only refresh from a stored catalog", async () => {
    const provider = createApertureProvider({ baseUrl: GATEWAY });
    const stored: ModelsStoreEntry = {
      checkedAt: Date.now(),
      catalogKey: `${GATEWAY} * v3`,
      models: [chatModel("prov/model", "openai-completions", `${GATEWAY}/v1`)],
    };

    const models = await refreshWithStore(
      provider,
      {
        read: async () => stored,
        write: async () => undefined,
        delete: async () => undefined,
        entry: stored,
      },
      false,
    );

    expect(models).toEqual([
      chatModel("prov/model", "openai-completions", `${GATEWAY}/v1`),
    ]);
  });

  test("merges a host catalog so gateway models inherit its metadata", async () => {
    providersMock.mockResolvedValue([gatewayProvider("prov", ["model"])]);
    const provider = createApertureProvider({
      baseUrl: GATEWAY,
      registryModels: () => [
        {
          provider: "prov",
          id: "model",
          name: "Registry Name",
          api: "openai-completions",
          baseUrl: "https://api.openai.com/v1",
          reasoning: true,
          input: ["text", "image"],
          cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
          contextWindow: 999_000,
          maxTokens: 4_096,
        },
      ],
    });

    const models = await refreshWithStore(
      provider,
      {
        read: async () => undefined,
        write: async () => undefined,
        delete: async () => undefined,
      },
      true,
    );

    expect(models).toHaveLength(1);
    expect(models[0]).toMatchObject({
      id: "prov/model",
      name: "Registry Name",
      reasoning: true,
      input: ["text", "image"],
      contextWindow: 999_000,
      maxTokens: 4_096,
      baseUrl: `${GATEWAY}/v1`,
    });
  });

  test.each(builtinProviders().map((native) => [native.id, native] as const))(
    "a gateway provider mapped to %s keeps every native model field",
    async (piProviderId, native) => {
      const nativeModels = native
        .getModels()
        .filter((model) => isModelType(model, "chat"));
      providersMock.mockResolvedValue([
        gatewayProvider(
          "renamed",
          nativeModels.map(({ id }) => id),
        ),
      ]);
      const provider = createApertureProvider({
        baseUrl: GATEWAY,
        registryModels: () => nativeModels,
        providers: [{ id: "renamed", enabled: true, piProviderId }],
      });

      const models = await refreshWithStore(
        provider,
        {
          read: async () => undefined,
          write: async () => undefined,
          delete: async () => undefined,
        },
        true,
      );

      expect(models).toHaveLength(nativeModels.length);
      for (const [index, model] of nativeModels.entries()) {
        const expected = Object.fromEntries(
          Object.entries(model).filter(
            ([field]) => !UNCOPIED_MODEL_FIELDS.includes(field),
          ),
        );
        expect(models[index], model.id).toMatchObject(expected);
      }
    },
  );

  test("filters gateway providers and applies api overrides via providers", async () => {
    providersMock.mockResolvedValue([
      {
        ...gatewayProvider("prov", ["model"]),
        compatibility: { openai_chat: true, openai_responses: true },
      },
      gatewayProvider("other", ["model2"]),
    ]);
    const provider = createApertureProvider({
      baseUrl: GATEWAY,
      providers: [{ id: "prov", enabled: true, api: "openai-responses" }],
    });

    const models = await refreshWithStore(
      provider,
      {
        read: async () => undefined,
        write: async () => undefined,
        delete: async () => undefined,
      },
      true,
    );

    expect(models).toEqual([
      chatModel(
        "prov/model",
        "openai-responses",
        `${GATEWAY}/v1`,
        "model",
        null,
      ),
    ]);
  });

  test("keeps classifiers out of getModels but in getAllModels", async () => {
    providersMock.mockResolvedValue([
      {
        ...gatewayProvider("prov", ["text-model", "score-model"]),
        modelInfoById: {
          "score-model": { id: "score-model", system_one: true },
        },
      },
    ]);
    const provider = createApertureProvider({ baseUrl: GATEWAY });
    await refreshWithStore(
      provider,
      {
        read: async () => undefined,
        write: async () => undefined,
        delete: async () => undefined,
      },
      true,
    );

    const all = provider.getAllModels?.() ?? [];
    expect(all.map((m) => getModelType(m))).toEqual(["chat", "classifier"]);
    expect(provider.getModels().map((m) => m.id)).toEqual(["prov/text-model"]);
    expect(provider.classify).toBeDefined();
    expect(() =>
      provider.classify?.({ api: "openai-completions" } as never, {} as never),
    ).toThrow("no classifier implementation");
  });

  test("adds a decisions classifier alongside the chat entry of a decision model", async () => {
    providersMock.mockResolvedValue([
      {
        ...gatewayProvider("openai-api", ["gpt-luna"]),
        modelInfoById: {
          "gpt-luna": {
            id: "gpt-luna",
            decisions: true,
            context_window_tokens: 922_000,
          },
        },
      },
    ]);
    const provider = createApertureProvider({ baseUrl: GATEWAY });
    await refreshWithStore(
      provider,
      {
        read: async () => undefined,
        write: async () => undefined,
        delete: async () => undefined,
      },
      true,
    );

    const all = provider.getAllModels?.() ?? [];
    expect(all.map((m) => getModelType(m))).toEqual(["chat", "classifier"]);
    const decisions = all.find((m) => getModelType(m) === "classifier");
    expect(decisions).toMatchObject({
      id: "openai-api/gpt-luna",
      api: "openai-decisions",
      baseUrl: `${GATEWAY}/v1`,
      contextWindow: 922_000,
    });
  });

  test("classifies through the decisions api", async () => {
    providersMock.mockResolvedValue([
      {
        ...gatewayProvider("openai-api", ["gpt-luna"]),
        modelInfoById: {
          "gpt-luna": { id: "gpt-luna", decisions: true },
        },
      },
    ]);
    const provider = createApertureProvider({ baseUrl: GATEWAY });
    await refreshWithStore(
      provider,
      {
        read: async () => undefined,
        write: async () => undefined,
        delete: async () => undefined,
      },
      true,
    );

    const classifier = provider
      .getAllModels?.()
      ?.find((m) => m.api === "openai-decisions");
    expect(classifier).toBeDefined();
    if (!classifier) return;

    const fetchMock = vi.fn(async () =>
      Response.json({
        answers: [
          {
            type: "choice",
            name: "topic",
            choice: "billing",
            probabilities: [{ value: "billing", probability: 0.9 }],
            confidence: 0.8,
          },
        ],
      }),
    );
    const result = await provider.classify?.(
      classifier,
      {
        state: {},
        questions: {
          topic: {
            type: "choice",
            instructions: "Classify.",
            criteria: { billing: "x", other: "y" },
          },
        },
      },
      { apiKey: "-", fetch: fetchMock as unknown as typeof fetch },
    );

    expect(result?.stopReason).toBe("stop");
    expect(result?.answers.topic).toMatchObject({
      type: "choice",
      choice: "billing",
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      `${GATEWAY}/v1/decisions`,
    );
  });
});

describe("provider headers", () => {
  const memoryStore = {
    read: async () => undefined,
    write: async () => undefined,
    delete: async () => undefined,
  };

  async function sentHeaders(
    modelId: string,
    compatibility: ApertureProvider["compatibility"],
    headers?: ProviderHeaders,
  ): Promise<Headers> {
    providersMock.mockResolvedValue([
      gatewayProvider("acme", ["org/model"], compatibility),
      gatewayProvider("northwind", ["model"], compatibility),
    ]);
    const provider = createApertureProvider({
      baseUrl: GATEWAY,
      providers: [
        {
          id: "acme",
          enabled: true,
          piProviderId: "anthropic",
          headers: { "x-tools": "off" },
        },
        { id: "northwind", enabled: true },
      ],
    });
    await refreshWithStore(provider, memoryStore, true);
    const model = provider.getModels().find(({ id }) => id === modelId);
    assert(model, "model should be in the catalog");
    const requests: Request[] = [];
    await provider
      .streamSimple(
        model,
        { messages: [{ role: "user", content: "Hi", timestamp: 0 }] },
        {
          apiKey: "-",
          maxRetries: 0,
          headers,
          fetch: async (input, init) => {
            requests.push(new Request(input, init));
            return new Response("{}", { status: 400 });
          },
        },
      )
      .result();
    expect(requests).toHaveLength(1);
    return requests[0].headers;
  }

  test.each([
    ["openai-completions", { openai_chat: true }],
    ["anthropic-messages", { anthropic_messages: true }],
    ["google-generative-ai", { gemini_generate_content: true }],
  ])("sends a provider's headers over %s", async (_api, compatibility) => {
    const headers = await sentHeaders("acme/org/model", compatibility);
    expect(headers.get("x-tools")).toBe("off");
    expect(headers.get("referer")).toBe(DEFAULT_ATTRIBUTION_URL);
  });

  test("keeps headers from other providers' models", async () => {
    const headers = await sentHeaders("northwind/model", { openai_chat: true });
    expect(headers.has("x-tools")).toBe(false);
  });

  test("lets request headers win", async () => {
    const headers = await sentHeaders(
      "acme/org/model",
      { openai_chat: true },
      { "x-tools": "on" },
    );
    expect(headers.get("x-tools")).toBe("on");
  });
});

describe("provenanceRequestHeaders", () => {
  test.each([
    [undefined, { Referer: DEFAULT_ATTRIBUTION_URL }],
    [{}, { Referer: DEFAULT_ATTRIBUTION_URL }],
    [
      { referer: "https://host.example/app" },
      { Referer: "https://host.example/app" },
    ],
    [{ enabled: false }, undefined],
  ] as const)("provenanceRequestHeaders(%j)", (options, expected) => {
    expect(provenanceRequestHeaders(options as ProvenanceOptions)).toEqual(
      expected,
    );
  });
});

describe("withProvenanceHeaders", () => {
  function fakeStreams() {
    const calls: Array<ProviderHeaders | undefined> = [];
    const streams: ProviderStreams = {
      stream: (_model, _context, options) => {
        calls.push(options?.headers);
        return undefined as never;
      },
      streamSimple: (_model, _context, options) => {
        calls.push(options?.headers);
        return undefined as never;
      },
    };
    return { streams, calls };
  }

  test("passes streams through when headers are undefined", () => {
    const { streams } = fakeStreams();
    expect(withProvenanceHeaders(streams, undefined)).toBe(streams);
  });

  test("injects the session id per request and lets caller headers win", () => {
    const { streams, calls } = fakeStreams();
    const wrapped = withProvenanceHeaders(streams, {
      Referer: DEFAULT_ATTRIBUTION_URL,
    });
    const context = { messages: [] } as unknown as TranscriptContext;

    wrapped.stream({} as never, context, { sessionId: "s-1" });
    expect(calls[0]).toEqual({
      Referer: DEFAULT_ATTRIBUTION_URL,
      [SESSION_ID_HEADER]: "s-1",
    });

    wrapped.streamSimple({} as never, context, {
      sessionId: "s-2",
      headers: { Referer: "https://host.example/app" },
    });
    expect(calls[1]).toEqual({
      Referer: "https://host.example/app",
      [SESSION_ID_HEADER]: "s-2",
    });

    wrapped.stream({} as never, context);
    expect(calls[2]).toEqual({ Referer: DEFAULT_ATTRIBUTION_URL });
  });
});
