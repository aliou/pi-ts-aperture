import { aperturePlugin } from "./plugin.ts";

export const messages = aperturePlugin.messages({
  en: {
    kindTitle: "Aperture",
    configure: "Configure",
    gateway: "Gateway",
    gatewayHint: "The base URL of your Tailscale Aperture gateway.",
    gatewayMissing: "Enter a valid HTTP(S) gateway URL.",
    saveGateway: "Save gateway",
    gatewayEditHint:
      "The new gateway must answer with a valid model catalog before it replaces this one.",
    mcp: "MCP",
    mcpHint:
      "Discover and use the MCP tools your Aperture grants allow, authenticated with your Tailscale identity. To change the MCP endpoint, change the gateway URL in this provider’s settings.",
    enableMcp: "Enable Aperture MCP",
    openMcp: "Open Aperture MCP",
    providerAccess: "Provider access",
    attribution: "Attribution",
    refererHint:
      "Save an HTTP(S) URL below to enable sending it as the Referer header with model requests.",
    sendReferer: "Send Referer",
    refererValue: "Referer value",
    saveWithEnter: "Press Enter to save.",
    sessionHint:
      "Lets Aperture group model requests from the same Roam conversation.",
    sendSessionId: "Send session ID",
    sessionHeaders: "Add session header",
    removeSessionHeader: (name: string) => `Remove ${name}`,
    selectedProviders: "Selected providers",
    allProviders: "All callable providers",
    modelUnavailable:
      "This model isn't available. Refresh the models and try again.",
    apiRoutes: "API routes",
    advanced: "Advanced",
    connection: "Connection",
    includeProvider: "Include provider",
    toggleModel: (name: string) => `Enable ${name}`,
    toggleProvider: (name: string) => `Enable ${name}`,
    api: "API",
    automaticApi: (api: string) => `Automatic (${api})`,
    apiIgnored: (api: string) =>
      `${api} is not served by the gateway for this provider; the automatic choice is used.`,
    piProviderId: "Pi provider",
    piProviderHint:
      "Use this provider's model definitions, including prompt cache lifetimes and compatibility.",
    automaticPiProvider: (name: string) => `Automatic (${name})`,
    noPiProviderMatch: "Automatic (no match)",
    headers: "Headers",
    headersHint:
      "Sent with every request to this provider. Values are visible to anyone who can view these settings.",
    providerHeaders: (name: string) => `${name} headers`,
    noHeaders: "No headers.",
    headerName: "Name",
    headerValue: "Value",
    saveHeader: "Save",
    removeHeader: "Remove",
    removeHeaderHint: (name: string) =>
      `Requests to this provider will no longer include the ${name} header.`,
    catalogFailed: "The Aperture model catalog could not be refreshed.",
    noSignIn:
      "Aperture uses ambient Tailscale authentication; there is nothing to sign in to.",
    hiddenLine: "Aperture is disabled here.",
  },
});
