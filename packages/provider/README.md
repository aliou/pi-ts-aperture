# @aliou/pi-ts-aperture-provider

A pi-ai provider that routes models through [Tailscale Aperture](https://tailscale.com/docs/features/aperture). It fetches the model catalog from the gateway, routes each model through the pi-ai API matching its Aperture compatibility, and leaves credentials to the gateway.

```bash
pnpm add @aliou/pi-ts-aperture-provider @earendil-works/pi-ai
```

```ts
import { createModels } from "@earendil-works/pi-ai/models";
import createApertureProvider from "@aliou/pi-ts-aperture-provider";

const models = createModels();
models.setProvider(
  createApertureProvider({ baseUrl: "https://ai.<tailnet>.ts.net" }),
);
await models.refresh();
```

Options, provenance headers, and registry merging are described in the [extension README](../pi/README.md#library-use).
