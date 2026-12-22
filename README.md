![banner](https://assets.aliou.me/github/aliou/pi-ts-aperture/banner.png)

# pi-ts-aperture

Route [Pi](https://pi.dev) LLM providers and MCP tools through [Tailscale Aperture](https://tailscale.com/docs/features/aperture), a managed AI gateway on your tailnet.

| Package | Use it for |
| --- | --- |
| [`@aliou/pi-ts-aperture`](packages/pi/README.md) | The Pi extension: dedicated provider, proxy mode, MCP tools, and `/aperture:*` commands. |
| [`@aliou/pi-ts-aperture-provider`](packages/provider/README.md) | The `aperture` pi-ai provider for hosts other than the coding agent. |
| [`@aliou/ts-aperture-client`](packages/ts-aperture-client/README.md) | A typed HTTP client for the gateway API, with no Pi dependency. |
| [`@aliou/pi-roam-ts-aperture`](packages/roam/README.md) | The Aperture model provider and MCP integration for Pi Roam. |

## Install

```bash
pi install npm:@aliou/pi-ts-aperture
```

Then run `/aperture:setup`. See the [extension README](packages/pi/README.md) for capabilities, commands, and configuration.

For Pi Roam, use **Plugins → Add plugin** with `npm:@aliou/pi-roam-ts-aperture`, or run `pi-roam plugin install npm:@aliou/pi-roam-ts-aperture`. Create an Aperture provider and enter your gateway URL.

## Development

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

The public packages share one version. Add a changeset with `pnpm changeset`; a bump to any of them releases all three.
