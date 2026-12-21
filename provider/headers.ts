import type { ProviderHeaders, ProviderStreams } from "@earendil-works/pi-ai";

export const DEFAULT_ATTRIBUTION_URL = "https://pi.dev";
export const SESSION_ID_HEADER = "x-session-id";
export const DEFAULT_SESSION_HEADERS = [SESSION_ID_HEADER] as const;

export interface ProvenanceOptions {
  enabled?: boolean;
  referer?: string;
  sessionHeaders?: readonly string[];
}

export function provenanceRequestHeaders(
  options: ProvenanceOptions | undefined,
): ProviderHeaders | undefined {
  if (options?.enabled === false || options?.referer === undefined)
    return undefined;
  return { Referer: options.referer };
}

export function withProvenanceHeaders(
  streams: ProviderStreams,
  headers: ProviderHeaders | undefined,
  sessionHeaders: readonly string[] = DEFAULT_SESSION_HEADERS,
): ProviderStreams {
  if (!headers && sessionHeaders.length === 0) return streams;

  const withHeaders =
    <O extends { headers?: ProviderHeaders; sessionId?: string }>(
      fn: (model: never, mid: never, options?: O) => unknown,
    ) =>
    (model: never, mid: never, options?: O): unknown => {
      const session = Object.fromEntries(
        sessionHeaders.map((header) => [header, options?.sessionId ?? ""]),
      );
      const provenance: ProviderHeaders = options?.sessionId
        ? { ...session, ...(headers ?? {}) }
        : (headers ?? {});
      return fn(model, mid, {
        ...options,
        headers: { ...provenance, ...options?.headers },
      } as O);
    };

  const next: ProviderStreams = {
    stream: withHeaders(streams.stream) as typeof streams.stream,
    streamSimple: withHeaders(
      streams.streamSimple,
    ) as typeof streams.streamSimple,
  };
  if (streams.fetchDeferred) {
    next.fetchDeferred = withHeaders(streams.fetchDeferred) as NonNullable<
      typeof streams.fetchDeferred
    >;
  }
  if (streams.cancelDeferred) {
    next.cancelDeferred = withHeaders(streams.cancelDeferred) as NonNullable<
      typeof streams.cancelDeferred
    >;
  }
  return next;
}
