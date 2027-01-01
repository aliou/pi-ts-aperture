# @aliou/pi-ts-aperture-provider

## 0.25.0

### Minor Changes

- 3195ba6: - Add a Pi provider setting (`piProviderId`) for gateway providers whose id differs from Pi's.
  - Keep Pi's prompt cache lifetimes, input limits, and sampling defaults on models matched to a Pi provider.
- 9b762e9: Add `headers` to `providers` entries to send custom HTTP headers to a gateway provider.

### Patch Changes

- @aliou/ts-aperture-client@0.25.0

## 0.24.0

### Patch Changes

- @aliou/ts-aperture-client@0.24.0

## 0.23.0

### Patch Changes

- @aliou/ts-aperture-client@0.23.0

## 0.22.0

### Minor Changes

- 91a3a0b: Publish the gateway client as `@aliou/ts-aperture-client` and the standalone provider as `@aliou/pi-ts-aperture-provider`. `@aliou/pi-ts-aperture/provider` re-exports the standalone provider and is deprecated.

### Patch Changes

- Updated dependencies [91a3a0b]
  - @aliou/ts-aperture-client@0.22.0
