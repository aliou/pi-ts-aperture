import { KeyIcon } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType } from "react";
import { PROVIDER_LOGOS } from "./provider-logos.ts";

type LogoId = keyof typeof PROVIDER_LOGOS;

function logoIcon(id: LogoId): ComponentType {
  const logo = PROVIDER_LOGOS[id];
  return function ProviderLogo() {
    return (
      <svg aria-hidden="true" fill="currentColor" viewBox={logo.viewBox}>
        {logo.paths.map((path) => (
          <path
            d={path.d}
            key={path.d}
            opacity={
              "opacity" in path && typeof path.opacity === "string"
                ? path.opacity
                : undefined
            }
          />
        ))}
      </svg>
    );
  };
}

const ICONS = {
  anthropic: logoIcon("anthropic"),
  openai: logoIcon("openai"),
  google: logoIcon("google"),
  mistral: logoIcon("mistral"),
  xai: logoIcon("xai"),
  cloudflare: logoIcon("cloudflare-ai-gateway"),
  bedrock: logoIcon("amazon-bedrock"),
  openrouter: logoIcon("openrouter"),
  vercel: logoIcon("vercel"),
};

export function providerIcon(name: string): ComponentType {
  const normalized = name.toLowerCase();
  if (normalized.includes("anthropic")) return ICONS.anthropic;
  if (normalized.includes("openrouter")) return ICONS.openrouter;
  if (normalized.includes("openai") || normalized.includes("codex"))
    return ICONS.openai;
  if (normalized.includes("google") || normalized.includes("gemini"))
    return ICONS.google;
  if (normalized.includes("mistral")) return ICONS.mistral;
  if (
    normalized.includes("x.ai") ||
    normalized.includes("xai") ||
    normalized.includes("spacex")
  )
    return ICONS.xai;
  if (normalized.includes("cloudflare")) return ICONS.cloudflare;
  if (
    normalized.includes("amazon") ||
    normalized.includes("aws") ||
    normalized.includes("bedrock")
  ) {
    return ICONS.bedrock;
  }
  if (normalized.includes("vercel")) return ICONS.vercel;
  return KeyIcon;
}
