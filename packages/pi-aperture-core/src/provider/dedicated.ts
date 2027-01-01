import type {
  AnyModel,
  Api,
  createAssistantMessageEventStream,
  isModelType,
  Model,
  Provider,
  ProviderClassifier,
  ProviderHeaders,
  RefreshModelsContext,
} from "@earendil-works/pi-ai";
import {
  type ApiUpstreams,
  buildStream,
  buildStreamSimple,
} from "../api-routing";
import { requestHeaders } from "../request-headers";
import type { DedicatedProviderSelection } from "./catalog";

export type ClassifierApis = Readonly<Record<string, ProviderClassifier>>;

export const DEDICATED_PROVIDER_ID = "aperture";

/**
 * Fetch/build the dedicated catalog. Returns the models to adopt, or
 * undefined when nothing should change (network refresh failures propagate so
 * the host reports them; cache-only restore returns [] for an unusable
 * snapshot).
 */
export type RefreshDedicatedCatalog = (
  context: RefreshModelsContext,
) => Promise<AnyModel[] | undefined>;

/**
 * Assemble the dedicated `aperture` provider as a native pi-ai Provider.
 *
 * Native registration (`pi.registerProvider(provider)`) replaces the former
 * name-plus-config form: the Provider owns its auth (gateway-authenticated,
 * resolve never throws and returns a placeholder apiKey the gateway ignores),
 * a live model list adopted through context.publish, and stream delegation
 * that routes each model through the upstream Pi API stamped on it.
 */
export function createDedicatedProvider(
  baseUrl: string,
  refresh: RefreshDedicatedCatalog,
  upstreams: ApiUpstreams,
  classifierApis: ClassifierApis,
  runtime: {
    createAssistantMessageEventStream: typeof createAssistantMessageEventStream;
    isModelType: typeof isModelType;
  },
  providers: readonly DedicatedProviderSelection[],
  headers?: ProviderHeaders,
): Provider {
  let liveModels: AnyModel[] = [];
  const headersByProvider = Object.fromEntries(
    providers.map((provider) => [provider.id, provider.headers]),
  );

  const stream = buildStream(
    upstreams,
    runtime.createAssistantMessageEventStream,
  );
  const streamSimple = buildStreamSimple(
    upstreams,
    runtime.createAssistantMessageEventStream,
  );

  return {
    id: DEDICATED_PROVIDER_ID,
    name: "Aperture",
    baseUrl,
    headers,
    auth: {
      apiKey: {
        name: "Aperture",
        // The gateway injects the real credential; there is no user key to
        // check for, so the provider always counts as configured.
        check: async () => ({ type: "api_key", source: "aperture gateway" }),
        resolve: async () => ({
          auth: { apiKey: "-" },
          source: "aperture gateway",
        }),
      },
    },
    getModels: () =>
      liveModels.filter(
        (model): model is Model<Api> =>
          !runtime.isModelType(model, "classifier"),
      ),
    getAllModels: () => liveModels,
    classify: (model, context, options) => {
      const upstream = classifierApis[model.api];
      if (!upstream) {
        throw new Error(
          `Aperture provider has no classifier implementation for "${model.api}"`,
        );
      }
      return upstream.classify(model, context, {
        ...options,
        headers: requestHeaders(headersByProvider, model.id, options?.headers),
      });
    },
    refreshModels: async (context) => {
      const models = await refresh(context);
      if (models === undefined) return;
      await context.publish({
        update: () => {
          liveModels = models;
        },
      });
    },
    stream: (model, context, options) =>
      stream(model, context, {
        ...options,
        headers: requestHeaders(headersByProvider, model.id, options?.headers),
      }),
    streamSimple: (model, context, options) =>
      streamSimple(model, context, {
        ...options,
        headers: requestHeaders(headersByProvider, model.id, options?.headers),
      }),
  };
}
