# @aliou/ts-aperture-client

A typed HTTP client for the [Tailscale Aperture](https://tailscale.com/docs/features/aperture) gateway API. Responses are validated against the exported schemas. It has no Pi dependency.

```bash
pnpm add @aliou/ts-aperture-client
```

```ts
import { ApertureClient, ApertureHttpError } from "@aliou/ts-aperture-client";

const client = new ApertureClient("https://ai.<tailnet>.ts.net");
await client.health();
const providers = await client.providers();
const connectors = await client.connectors();
```

Requests time out after five seconds; pass an `AbortSignal` to cancel earlier. Non-2xx responses throw `ApertureHttpError`.
