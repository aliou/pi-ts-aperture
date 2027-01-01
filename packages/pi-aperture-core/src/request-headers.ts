import type { ProviderHeaders } from "@earendil-works/pi-ai";
import { splitModelId } from "./model-id";

export type HeadersByProvider = Readonly<
  Record<string, ProviderHeaders | undefined>
>;

export function requestHeaders(
  headersByProvider: HeadersByProvider,
  modelId: string,
  headers: ProviderHeaders | undefined,
): ProviderHeaders {
  return {
    ...headersByProvider[splitModelId(modelId).providerId],
    ...headers,
  };
}
