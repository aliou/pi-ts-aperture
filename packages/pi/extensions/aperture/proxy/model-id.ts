import { embedsModelIdInPath } from "@aliou/pi-ts-aperture-core/base-url-routing";
import { withModelId as withModelIdFrom } from "@aliou/pi-ts-aperture-core/model-id";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/compat";
import type { AnyModel } from "../../shared/types";

export { withRequestModelId } from "@aliou/pi-ts-aperture-core/model-id";

export function withModelId(
  stream: Parameters<typeof withModelIdFrom>[0],
  id: string,
) {
  return withModelIdFrom(stream, id, createAssistantMessageEventStream);
}

export function qualifyModelId<T extends AnyModel>(
  providerName: string,
  model: T,
): T {
  // Path-embedding APIs (Gemini/Vertex/Bedrock) put the model id in the URL,
  // which the gateway forwards verbatim upstream; qualifying it 404s. Body
  // APIs keep the qualified id so the gateway can disambiguate duplicates.
  if (embedsModelIdInPath(model.api)) return model;
  // Skip re-prefixing an id a stale pre-reload wrapper already prefixed.
  const prefix = `${providerName}/`;
  if (model.id.startsWith(prefix)) return model;
  return { ...model, id: `${prefix}${model.id}` };
}
