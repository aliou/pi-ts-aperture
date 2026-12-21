import type {
  AnyModel,
  Api,
  Provider,
  ProviderStreams,
} from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { bedrockConverseStreamApi } from "@earendil-works/pi-ai/api/bedrock-converse-stream.lazy";
import { googleGenerativeAIApi } from "@earendil-works/pi-ai/api/google-generative-ai.lazy";
import { googleVertexApi } from "@earendil-works/pi-ai/api/google-vertex.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import type { ApiUpstreams } from "../src/api-routing";
import {
  APERTURE_OPENAI_DECISIONS_API,
  classify as classifyOpenAIDecisions,
} from "../src/openai-decisions";
import type { DedicatedProviderSelection } from "../src/provider/catalog";
import { refreshDedicatedCatalog } from "../src/provider/catalog";
import {
  type ClassifierApis,
  createDedicatedProvider,
} from "../src/provider/dedicated";
import {
  APERTURE_SYSTEM_ONE_API,
  classify as classifySystemOne,
} from "../src/system-one";
import { providerBaseUrl, toGatewayUrl } from "../src/url";
import type { ProvenanceOptions } from "./headers";
import { provenanceRequestHeaders, withProvenanceHeaders } from "./headers";

export type { DedicatedProviderSelection } from "../src/provider/catalog";
export { DEDICATED_PROVIDER_ID } from "../src/provider/dedicated";
export {
  DEFAULT_ATTRIBUTION_URL,
  type ProvenanceOptions,
  provenanceRequestHeaders,
  SESSION_ID_HEADER,
  withProvenanceHeaders,
} from "./headers";

export interface ApertureProviderOptions {
  /** Aperture gateway URL, e.g. `https://ai.<tailnet>.ts.net`. */
  baseUrl: string;
  /**
   * Host model catalog; matching entries supply metadata and native upstream
   * base URLs for the gateway's models.
   */
  registryModels?: () => readonly AnyModel[];
  /** Gateway providers to include and their api overrides. Empty = all callable providers. */
  providers?: readonly DedicatedProviderSelection[];
  /** Optional Referer and session-id provenance headers. Session attribution is on by default. */
  provenance?: ProvenanceOptions;
}

const lazyUpstreams: ApiUpstreams = (api: Api): ProviderStreams | undefined => {
  switch (api) {
    case "openai-completions":
      return openAICompletionsApi();
    case "openai-responses":
      return openAIResponsesApi();
    case "anthropic-messages":
      return anthropicMessagesApi();
    case "google-generative-ai":
      return googleGenerativeAIApi();
    case "google-vertex":
      return googleVertexApi();
    case "bedrock-converse-stream":
      return bedrockConverseStreamApi();
    default:
      return undefined;
  }
};

const classifierApis: ClassifierApis = {
  [APERTURE_SYSTEM_ONE_API]: { classify: classifySystemOne },
  [APERTURE_OPENAI_DECISIONS_API]: { classify: classifyOpenAIDecisions },
};

/**
 * Build the standalone `aperture` provider: a pi-ai Provider whose catalog is
 * fetched from the gateway's `/v1` surface. The host drives refreshes through
 * pi-ai's `Models.refresh()` (or a direct `provider.refreshModels(context)`).
 * Streams dispatch through pi-ai's lazy API implementations, so the bundle
 * loads no API modules until a request needs one.
 */
export default function createApertureProvider(
  options: ApertureProviderOptions,
): Provider {
  const gatewayUrl = toGatewayUrl(options.baseUrl);
  if (!gatewayUrl) {
    throw new Error("Aperture provider requires a gateway baseUrl");
  }
  const baseUrl = providerBaseUrl(gatewayUrl);
  const provenanceHeaders = provenanceRequestHeaders(options.provenance);
  const sessionHeaders =
    options.provenance?.enabled === false
      ? []
      : options.provenance?.sessionHeaders;
  const upstreams: ApiUpstreams = (api) => {
    const upstream = lazyUpstreams(api);
    if (!upstream) return undefined;
    return withProvenanceHeaders(upstream, provenanceHeaders, sessionHeaders);
  };

  return createDedicatedProvider(
    baseUrl,
    (context) =>
      refreshDedicatedCatalog(context, {
        gatewayUrl,
        baseUrl,
        providers: options.providers ?? [],
        getRegistryModels: options.registryModels ?? (() => []),
        classifierApis,
      }),
    upstreams,
    classifierApis,
    provenanceHeaders,
  );
}
