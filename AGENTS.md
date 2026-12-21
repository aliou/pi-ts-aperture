# pi-ts-aperture

Pi extension that routes LLM traffic and MCP tools through Tailscale Aperture, a managed AI gateway. It carries paid traffic and must work against any Aperture instance with any providers.

## Commands

- Use pnpm. The pre-commit hook runs `typecheck`, `lint`, and `gen:schema`, and fails if `packages/pi/schema.json` is stale. When config types change, stage it. Never edit it by hand.
- `@aliou/pi-ts-aperture-core` is private and bundled by tsdown into the provider and Pi packages. Keep it in `devDependencies` only. A change to it needs a changeset on a public package.
- Pack with `pnpm pack`, never `npm pack`: `.pnpmfile.mjs` drops `devDependencies` and applies `publishConfig.pi`, which points the published `pi.extensions` at `dist/`.
- Integration tests (`*.integration.test.ts`) hit a live Aperture instance and are skipped without credentials.

## Invariants

- Never hardcode provider IDs, URLs, or keys. `apiKey` is `"-"` because the gateway injects credentials server-side.
- Extensions don't share module state: pi loads each file through a fresh jiti instance. Communicate through the `pi.events` sync bus (`packages/pi/extensions/shared/sync-bus.ts`).
- Deferred async work must be safe after session replacement. Set an `invalidated` flag in `session_shutdown`, bail out on it after awaits, and swallow the guard error with `isStaleCtxError`. An escaping rejection crashes pi.
- pi-ai import rules: `packages/pi/extensions/` may only import `pi-ai/compat`, because static `pi-ai/api/*.lazy` imports fail under jiti aliases. `packages/provider/` uses the lazy constructors and never imports the extensions. `packages/pi-aperture-core/` takes upstream streams as an injection and imports no pi-ai implementation. `packages/ts-aperture-client/` imports nothing from Pi.
- Gateway catalog fetches fail open: on error, behavior stays unchanged.
- A config format change requires a migration in `packages/pi/extensions/shared/config/migration/`.
- Inject `Referer` and `x-session-id` per request in `before_provider_headers`, gated on `shouldSendProvenanceHeaders` and Pi's telemetry setting. Never bake headers into provider registration.
- Pi's retry classifier is hardcoded. To make a transient Aperture error retryable, add its pattern to `TRANSIENT_APERTURE_ERROR_PATTERNS`.
- Use `ai.pango-lin.ts.net` or another clearly fake host in tests. Never use a real tailnet URL.

## Pointers

- Before changing proxy mode or the dedicated provider (model ids, base URLs, auth, shutdown, classifiers), read `docs/proxy-routing.md`.

## Documentation triggers

Update `AGENTS.md`, `README.md`, or `docs/proxy-routing.md` when any of these change: config shape or defaults, `/aperture:*` commands, tool names, or provider routing and credential behavior.
