import type {
  Api,
  AssistantMessageEventStream,
  createAssistantMessageEventStream,
  Model,
  ProviderStreams,
  SimpleStreamOptions,
  StreamOptions,
  TranscriptContext,
} from "@earendil-works/pi-ai";
import { embedsModelIdInPath } from "./base-url-routing";
import { withModelId, withRequestModelId } from "./model-id";

export type ApiUpstreams = (api: Api) => ProviderStreams | undefined;

function upstreamFor(upstreams: ApiUpstreams, model: Model<Api>) {
  const upstream = upstreams(model.api);
  if (!upstream) {
    throw new Error(`Unsupported Aperture provider API: ${model.api}`);
  }
  return upstream;
}

/**
 * Strip the `provider/` catalog prefix for path-embedding APIs. The gateway
 * forwards Gemini/Vertex/Bedrock URL paths verbatim upstream, so the
 * qualified id the model picker shows would 404; the bare id still routes
 * because the gateway resolves it provider-side. Only the first path segment
 * is stripped: upstream ids may themselves contain slashes
 * (e.g. `acme/hf:org/some-model`).
 */
function requestModel(model: Model<Api>): Model<Api> {
  if (!embedsModelIdInPath(model.api)) return model;
  const slash = model.id.indexOf("/");
  if (slash === -1) return model;
  return { ...model, id: model.id.slice(slash + 1) };
}

/** Stream by dispatching to the upstream Pi API the model routes through. */
export function buildStreamSimple(
  upstreams: ApiUpstreams,
  createStream: typeof createAssistantMessageEventStream,
) {
  return (
    model: Model<Api>,
    context: TranscriptContext,
    options?: SimpleStreamOptions,
  ): AssistantMessageEventStream => {
    const req = requestModel(model);
    const upstream = upstreamFor(upstreams, model);
    if (req.id === model.id) {
      return upstream.streamSimple(req, context, options);
    }
    const stream = upstream.streamSimple(
      req,
      withRequestModelId(context, model, req),
      options,
    );
    return withModelId(stream, model.id, createStream);
  };
}

/** Full-stream counterpart of buildStreamSimple. */
export function buildStream(
  upstreams: ApiUpstreams,
  createStream: typeof createAssistantMessageEventStream,
) {
  return (
    model: Model<Api>,
    context: TranscriptContext,
    options?: StreamOptions,
  ): AssistantMessageEventStream => {
    const req = requestModel(model);
    const upstream = upstreamFor(upstreams, model);
    if (req.id === model.id) {
      return upstream.stream(req, context, options);
    }
    const stream = upstream.stream(
      req,
      withRequestModelId(context, model, req),
      options,
    );
    return withModelId(stream, model.id, createStream);
  };
}
