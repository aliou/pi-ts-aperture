# Aperture

Route Pi Roam models and MCP tools through a Tailscale Aperture gateway using ambient Tailscale authentication.

Create an Aperture provider and enter the gateway URL. Its name includes the gateway host so production and QA gateways remain distinguishable.

Settings provide:

- Searchable model sheets with upstream provider names and icons, plus provider/API controls.
- Gateway editing with catalog validation before saving.
- Prompt-cache retention and warming controls.
- Independent Referer and per-conversation session ID settings. Save an HTTP(S) Referer URL before turning it on. Session attribution uses `x-session-id` by default; add or remove header names one at a time.
- A separate native MCP server thing for `/v1/mcp`, managed through Roam's MCP Settings.

Proxy mode is not included.
