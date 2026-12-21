import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  BACKGROUND_CONTEXT as context,
  defineFacet,
  type SessionId,
  until,
} from "@earendil-works/p4/v1";
import { ModelDefinitions } from "@earendil-works/p4/v1/server/providers";
import {
  type KindServer,
  kindServer,
  within,
} from "@earendil-works/p4/v1/testing";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApertureProviderKind, SESSION_ID_PLACEHOLDER } from "../contract.ts";
import { aperturePlugin } from "../plugin.ts";
import apertureServer from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const GATEWAY = "https://ai.example.ts.net";
let server: KindServer<typeof ApertureProviderKind>;

const providersRegistry = defineFacet((host) => {
  host.serve(ModelDefinitions, {
    compose: (table) =>
      new Map(
        table.flatMap(({ value, plugin }) =>
          value.map((entry) => [entry.kind, { value: entry, plugin }]),
        ),
      ),
  });
});

function catalogResponse() {
  return {
    data: [
      {
        id: "claude-test",
        object: "model",
        supported_endpoints: ["/v1/messages"],
        metadata: {
          provider: { id: "anthropic", name: "Anthropic" },
        },
      },
    ],
  };
}

beforeEach(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (
        url === `${GATEWAY}/v1/models` ||
        url === "https://ai-qa.example.ts.net/v1/models"
      )
        return new Response(JSON.stringify(catalogResponse()));
      if (url === "https://models.dev/api.json")
        return new Response(JSON.stringify({}));
      throw new Error(`Unexpected fetch: ${url}`);
    }),
  );
  server = await kindServer(
    { name: aperturePlugin.name, root: ROOT, server: apertureServer },
    ApertureProviderKind,
    context,
    [{ name: "pi.providers", facet: providersRegistry }],
  );
});

afterEach(async () => {
  await server.close();
  vi.unstubAllGlobals();
});

test("lists catalog models and authorizes ambient requests", async () => {
  const person = await server.person("Ann");
  const provider = await server.thingIn(server.pi, "Aperture", {
    baseUrl: GATEWAY,
  });
  await server.holding(person, server.pi, provider, async (ref, ctx) => {
    await until(
      ref.models!,
      ({ rows }) => rows.length === 1,
      within("the model catalog", ctx),
    );
    expect(ref.models!.value.rows[0]).toMatchObject({
      model: "anthropic/claude-test",
      name: "claude-test · Anthropic",
    });
    expect(ref.baseUrl!.value).toBe(GATEWAY);
    expect(ref.info!.value.status).toBe("signedIn");
  });

  await server.holding({ kind: "server" }, server.pi, provider, async (ref) => {
    await expect(ref.authorize!({}, context)).resolves.toEqual({
      auth: {
        apiKey: "-",
        headers: { "x-session-id": SESSION_ID_PLACEHOLDER },
      },
      source: "aperture gateway",
    });
    await expect(
      ref.authorize!({ model: "anthropic/claude-test" }, context),
    ).resolves.toMatchObject({
      auth: { baseUrl: GATEWAY },
    });
  });
});

test("filters models and providers through configuration methods", async () => {
  const person = await server.person("Ann");
  const provider = await server.thingIn(server.pi, "Aperture", {
    baseUrl: GATEWAY,
  });
  await server.role(
    server.pi,
    provider,
    { kind: "person", person: person.person },
    "admin",
  );
  await server.holding(person, server.pi, provider, async (ref, ctx) => {
    await ref.setModelEnabled!(
      { provider: "anthropic", model: "anthropic/claude-test", enabled: false },
      ctx,
    );
    expect(ref.providers.value[0]?.models).toEqual([]);
    expect(ref.catalogProviders.value[0]?.models).toMatchObject([
      { id: "anthropic/claude-test" },
    ]);
    expect(ref.routes.value).toEqual([]);
    expect(ref.routes.value).toHaveLength(0);
    await ref.setModelEnabled!(
      { provider: "anthropic", model: "anthropic/claude-test", enabled: true },
      ctx,
    );
    expect(ref.providers.value[0]?.models).toEqual(["anthropic/claude-test"]);
    expect(ref.catalogProviders.value[0]?.models).toHaveLength(1);
    expect(ref.routes.value).toHaveLength(1);
    await ref.setProviderEnabled!(
      { provider: "anthropic", enabled: false },
      ctx,
    );
    expect(ref.routes.value).toHaveLength(0);
  });
});

test("provides model definitions without a local catalog call", async () => {
  const provider = await server.thingIn(server.pi, "Aperture", {
    baseUrl: GATEWAY,
  });
  const registry = await server.host.registry(ModelDefinitions, context);
  const definitions = registry.value.get(ApertureProviderKind.name)?.value;
  await expect(
    server.host.root(
      (ctx) => definitions?.definition(provider, "anthropic/claude-test", ctx),
      context,
    ),
  ).resolves.toMatchObject({ id: "anthropic/claude-test" });

  const session = randomUUID() as SessionId;
  await server.workspace(session);
  await expect(
    server.host.root(
      (ctx) => definitions?.definition(provider, "anthropic/claude-test", ctx),
      context,
      { principal: { kind: "agent", session } },
    ),
  ).resolves.toMatchObject({ id: "anthropic/claude-test" });
});

test("controls request attribution", async () => {
  const person = await server.person("Ann");
  const provider = await server.thingIn(server.pi, "Aperture", {
    baseUrl: GATEWAY,
  });
  await server.role(
    server.pi,
    provider,
    { kind: "person", person: person.person },
    "admin",
  );
  await server.holding(person, server.pi, provider, async (ref, ctx) => {
    expect(ref.attribution.value).toEqual({
      referer: { enabled: false, value: "" },
      session: { enabled: true, headers: ["x-session-id"] },
    });
    await ref.setAttribution!(
      {
        referer: { enabled: true, value: "https://client.example/app" },
        session: { enabled: true, headers: ["session-id", "x-session-id"] },
      },
      ctx,
    );
    expect(ref.attribution.value.session.headers).toEqual([
      "session-id",
      "x-session-id",
    ]);
  });
  await server.holding({ kind: "server" }, server.pi, provider, async (ref) => {
    await expect(ref.authorize!({}, context)).resolves.toMatchObject({
      auth: {
        apiKey: "-",
        headers: {
          Referer: "https://client.example/app",
          "session-id": SESSION_ID_PLACEHOLDER,
          "x-session-id": SESSION_ID_PLACEHOLDER,
        },
      },
    });
  });
});

test("changes the gateway only after validating its catalog", async () => {
  const person = await server.person("Ann");
  const provider = await server.thingIn(server.pi, "Aperture", {
    baseUrl: GATEWAY,
  });
  await server.role(
    server.pi,
    provider,
    { kind: "person", person: person.person },
    "admin",
  );
  await server.holding(person, server.pi, provider, async (ref, ctx) => {
    await ref.setBaseUrl!({ baseUrl: "https://ai-qa.example.ts.net" }, ctx);
    expect(ref.baseUrl.value).toBe("https://ai-qa.example.ts.net");
    vi.mocked(fetch).mockImplementation(
      async () => new Response("unavailable", { status: 503 }),
    );
    await expect(ref.setBaseUrl!({ baseUrl: GATEWAY }, ctx)).rejects.toThrow();
    expect(ref.baseUrl.value).toBe("https://ai-qa.example.ts.net");
  });
});

test("reports a failed refresh without discarding models", async () => {
  const person = await server.person("Ann");
  const provider = await server.thingIn(server.pi, "Aperture", {
    baseUrl: GATEWAY,
  });
  await server.role(
    server.pi,
    provider,
    { kind: "person", person: person.person },
    "admin",
  );
  vi.mocked(fetch).mockImplementation(
    async () => new Response("unavailable", { status: 503 }),
  );
  await server.holding(person, server.pi, provider, async (ref, ctx) => {
    await expect(ref.refreshModels!({}, ctx)).rejects.toThrow();
    await until(
      ref.info!,
      (info) => info.catalog.kind === "failed",
      within("the catalog failure", ctx),
    );
    expect(ref.models!.value.rows).toHaveLength(1);
  });
});
