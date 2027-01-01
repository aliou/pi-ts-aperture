# @aliou/pi-roam-ts-aperture

## 0.25.0

### Minor Changes

- 3195ba6: - Add a Pi provider setting (`piProviderId`) for gateway providers whose id differs from Pi's.
  - Keep Pi's prompt cache lifetimes, input limits, and sampling defaults on models matched to a Pi provider.
- 0f10825: - Show all models in one searchable list on the settings page, with a switch to turn each one on or off.
  - Add a sheet to change a model's context window, max output, and reasoning.
- f3b2992: Add custom HTTP headers for each gateway provider in the settings.

### Patch Changes

- 0f10825: Show models the gateway adds after you turn another model off.
- f28d928: Show the OpenRouter icon in the provider list.
- 66b844e: Fix the error when switching a provider's API back to Automatic.

## 0.24.0

### Minor Changes

- 3d8400d: Show a note under a provider's API picker when a stored API override is not served by the gateway and the automatic choice is used instead.

### Patch Changes

- a104e9e: Filter the per-provider API picker to the APIs the gateway reports the provider compatible with, and label the automatic choice with the API it resolves to.

## 0.23.0

### Minor Changes

- 26d1538: Add a Pi Roam plugin for Aperture gateways, with model discovery, provider access controls, request attribution, and native MCP integration.
