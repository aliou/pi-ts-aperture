// CI uses the MagicDNS short name; locally, override with the FQDN:
//   APERTURE_E2E_GATEWAY=http://aperture-qa.tetra-albacore.ts.net \
//     pnpm exec vitest run --config vitest.e2e.config.ts
export const GATEWAY = process.env.APERTURE_E2E_GATEWAY ?? "http://aperture-qa";

// One hardcoded model per enabled gateway provider.
export const DEDICATED_MODELS: Readonly<Record<string, string>> = {
  neuralwatt: "nw-small",
  gemini: "gemini-3.1-flash-lite",
  "openai-api": "gpt-6-luna",
  openrouter: "anthropic/claude-sonnet-5.6",
};

// Gateway model aliases (qa instance). Aliases resolve only in request bodies
// on /v1/chat/completions, never in URL paths, and never appear in /v1/models.
export const ALIAS_MODELS: Readonly<Record<string, string>> = {
  chat: "evals-chat",
};

export const DEDICATED_CLASSIFIER_MODELS: Readonly<
  Record<string, { id: string; api: string; replacesChat: boolean }>
> = {
  "typesafe/jev-latest": {
    id: "typesafe/jev-latest",
    api: "typesafe-system-one",
    replacesChat: true,
  },
  "openai-api/gpt-6-luna": {
    id: "openai-api/gpt-6-luna",
    api: "openai-decisions",
    replacesChat: false,
  },
};

// Proxy mode wraps local Pi providers by id; only these have one.
export const PROXY_MODELS: Readonly<Record<string, string>> = {
  synthetic: "syn:small:text",
  neuralwatt: "nw-flash",
};

export async function isAccessible(target: string): Promise<boolean> {
  try {
    const res = await fetch(`${target}/api/providers`, {
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
