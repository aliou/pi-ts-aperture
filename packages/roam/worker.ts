import type {
  Api,
  ProviderHeaders,
  ProviderStreams,
} from "@earendil-works/pi-ai";
import { defineFacet, type Provider } from "@earendil-works/pi-roam/v1";
import {
  calculateCost,
  createAssistantMessageEventStream,
  isModelType,
  loadProvider,
} from "@earendil-works/pi-roam/v1/worker";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import {
  ApertureProviderKind,
  PROVIDER_HEADERS_ENV,
  SESSION_ID_PLACEHOLDER,
} from "./contract.ts";
import {
  APERTURE_OPENAI_DECISIONS_API,
  APERTURE_SYSTEM_ONE_API,
  type ApiUpstreams,
  createDedicatedProvider,
  createOpenAIDecisionsClassifier,
  createSystemOneClassifier,
  type HeadersByProvider,
  requestHeaders,
} from "./dist/core.js";

const classifierApis = {
  [APERTURE_SYSTEM_ONE_API]: {
    classify: createSystemOneClassifier(calculateCost),
  },
  [APERTURE_OPENAI_DECISIONS_API]: {
    classify: createOpenAIDecisionsClassifier(calculateCost),
  },
};

function withRoamSessionHeaders(streams: ProviderStreams): ProviderStreams {
  const wrap =
    <O extends { headers?: ProviderHeaders; sessionId?: string }>(
      fn: (model: never, mid: never, options?: O) => unknown,
    ) =>
    (model: never, mid: never, options?: O): unknown => {
      const headers = Object.fromEntries(
        Object.entries(options?.headers ?? {}).flatMap(([name, value]) => {
          if (value !== SESSION_ID_PLACEHOLDER) return [[name, value]];
          return options?.sessionId === undefined
            ? []
            : [[name, options.sessionId]];
        }),
      );
      return fn(model, mid, { ...options, headers } as O);
    };
  const next: ProviderStreams = {
    stream: wrap(streams.stream) as typeof streams.stream,
    streamSimple: wrap(streams.streamSimple) as typeof streams.streamSimple,
  };
  if (streams.fetchDeferred)
    next.fetchDeferred = wrap(streams.fetchDeferred) as NonNullable<
      typeof streams.fetchDeferred
    >;
  if (streams.cancelDeferred)
    next.cancelDeferred = wrap(streams.cancelDeferred) as NonNullable<
      typeof streams.cancelDeferred
    >;
  return next;
}

function configuredHeaders(
  env: Record<string, string> | undefined,
): HeadersByProvider {
  return JSON.parse(env?.[PROVIDER_HEADERS_ENV] ?? "{}");
}

export async function requestProvider(): Promise<Provider> {
  const [openai, anthropic, google, vertex, bedrock] = await Promise.all([
    loadProvider("openai"),
    loadProvider("anthropic"),
    loadProvider("google"),
    loadProvider("google-vertex"),
    loadProvider("amazon-bedrock"),
  ]);
  const byApi = new Map<Api, Provider | undefined>([
    ["openai-completions", openai],
    ["openai-responses", openai],
    ["anthropic-messages", anthropic],
    ["google-generative-ai", google],
    ["google-vertex", vertex],
    ["bedrock-converse-stream", bedrock],
  ]);
  const upstreams: ApiUpstreams = (api) => {
    const provider = byApi.get(api);
    return provider && withRoamSessionHeaders(provider);
  };
  const provider = createDedicatedProvider(
    "",
    async () => [],
    upstreams,
    classifierApis,
    { createAssistantMessageEventStream, isModelType },
    [],
  );
  const headersFor = (
    model: { id: string },
    options:
      | { headers?: ProviderHeaders; env?: Record<string, string> }
      | undefined,
  ) =>
    requestHeaders(configuredHeaders(options?.env), model.id, options?.headers);
  return {
    ...provider,
    stream: (model, context, options) =>
      provider.stream(model, context, {
        ...options,
        headers: headersFor(model, options),
      } as typeof options),
    streamSimple: (model, context, options) =>
      provider.streamSimple(model, context, {
        ...options,
        headers: headersFor(model, options),
      }),
    classify:
      provider.classify &&
      ((model, context, options) =>
        provider.classify!(model, context, {
          ...options,
          headers: headersFor(model, options),
        })),
  };
}

export default defineFacet((_host, self) => {
  thingHarness(self, ApertureProviderKind);
  self.contribute(ModelProviderCode, [
    { kind: ApertureProviderKind.name, load: requestProvider },
  ]);
});
