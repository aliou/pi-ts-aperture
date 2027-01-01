# Aperture

Route Pi Roam models and MCP tools through a Tailscale Aperture gateway using ambient Tailscale authentication.

Install from Roam’s **Plugins → Add plugin** with `npm:@aliou/pi-roam-ts-aperture`, or run `pi-roam plugin install npm:@aliou/pi-roam-ts-aperture`.

Create an Aperture provider and enter the gateway URL. Its name includes the gateway host so production and QA gateways remain distinguishable.

Settings provide:

- A searchable **Models** list grouped by gateway provider. Each row has a switch that offers or hides the model, and opens a sheet to change its context window, max output, and reasoning. Changes survive refreshes and can be reset one by one.
- Provider switches and API controls. Models of a disabled provider are not listed.
- Gateway editing with catalog validation before saving.
- A **Pi provider** choice for each gateway provider whose id differs from Pi's. It gives the models Pi's prompt cache lifetimes, input limits, and compatibility flags.
- Prompt-cache retention and warming controls, shown once a model has prompt cache lifetimes. Both apply to every model of the Aperture provider.
- Independent Referer and per-conversation session ID settings. Save an HTTP(S) Referer URL before turning it on. Session attribution uses `x-session-id` by default; add or remove header names one at a time.
- Custom HTTP headers per upstream provider, sent with every request to its models. Header values are visible to anyone who can view the provider's settings.
- A separate native MCP server thing for `/v1/mcp`, managed through Roam's MCP Settings.

## Development

From the workspace root, run `pnpm test:roam` to build the plugin’s shared code and run the contract and Settings tests. To test a checkout in Roam, build it first and add the workspace root as a folder source.
