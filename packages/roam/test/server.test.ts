import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BACKGROUND_CONTEXT as context,
  defineFacet,
  type SessionId,
  until,
} from "@earendil-works/pi-roam/v1";
import { loadProvider } from "@earendil-works/pi-roam/v1/server";
import { ModelDefinitions } from "@earendil-works/pi-roam/v1/server/providers";
import {
  type KindServer,
  kindServer,
  modelProviderCases,
  within,
} from "@earendil-works/pi-roam/v1/testing";
import { ApertureProviderKind, SESSION_ID_PLACEHOLDER } from "../contract.ts";
import { aperturePlugin } from "../plugin.ts";
import apertureServer from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const GATEWAY = "https://ai.example.ts.net";
let fetchMock: ReturnType<typeof mock.method<typeof globalThis, "fetch">>;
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
  fetchMock = mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request) => {
      const url = String(input);
      if (
        url === `${GATEWAY}/v1/models` ||
        url === "https://ai-qa.example.ts.net/v1/models"
      )
        return new Response(JSON.stringify(catalogResponse()));
      if (url === "https://models.dev/api.json")
        return new Response(JSON.stringify({}));
      throw new Error(`Unexpected fetch: ${url}`);
    },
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
  mock.restoreAll();
});

modelProviderCases("Aperture", async () => {
  const session = randomUUID() as SessionId;
  const workspace = await server.workspace(session);
  const maker = await server.person("Maker", workspace);
  const reader = await server.person("Reader", workspace);
  const outsiderWorkspace = await server.workspace(randomUUID() as SessionId);
  const outsider = await server.person("Outsider", outsiderWorkspace);
  const provider = await server.thingIn(workspace, "Aperture", {
    baseUrl: GATEWAY,
  });
  const agent = { kind: "worker", session } as const;
  await server.role(
    workspace,
    provider,
    { kind: "person", person: maker.person },
    "admin",
  );
  await server.role(
    workspace,
    provider,
    { kind: "person", person: reader.person },
    "viewer",
  );
  return {
    host: server.host,
    Kind: ApertureProviderKind,
    workspace,
    provider,
    maker: { kind: "person", person: maker.person, name: "Maker" },
    reader: { kind: "person", person: reader.person, name: "Reader" },
    outsider: { kind: "person", person: outsider.person, name: "Outsider" },
    agent,
  };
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
    assert.partialDeepStrictEqual(ref.models!.value.rows[0], {
      model: "anthropic/claude-test",
      name: "claude-test · Anthropic",
    });
    assert.equal(ref.baseUrl!.value, GATEWAY);
    assert.equal(ref.info!.value.status, "signedIn");
  });

  await server.holding({ kind: "server" }, server.pi, provider, async (ref) => {
    assert.deepEqual(await ref.authorize!({}, context), {
      auth: {
        apiKey: "-",
        headers: { "x-session-id": SESSION_ID_PLACEHOLDER },
      },
      source: "aperture gateway",
    });
    assert.partialDeepStrictEqual(
      await ref.authorize!({ model: "anthropic/claude-test" }, context),
      {
        auth: { baseUrl: GATEWAY },
      },
    );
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
    assert.deepEqual(ref.providers.value[0]?.models, []);
    assert.partialDeepStrictEqual(ref.catalogProviders.value[0]?.models, [
      { id: "anthropic/claude-test" },
    ]);
    assert.deepEqual(ref.catalogProviders.value[0]?.compatibility, {
      anthropic_messages: true,
    });
    assert.deepEqual(ref.routes.value, []);
    assert.equal(ref.routes.value.length, 0);
    await ref.setModelEnabled!(
      { provider: "anthropic", model: "anthropic/claude-test", enabled: true },
      ctx,
    );
    assert.deepEqual(ref.providers.value[0]?.models, ["anthropic/claude-test"]);
    assert.equal(ref.catalogProviders.value[0]?.models.length, 1);
    assert.equal(ref.routes.value.length, 1);
    await ref.setProviderEnabled!(
      { provider: "anthropic", enabled: false },
      ctx,
    );
    assert.equal(ref.routes.value.length, 0);
  });
});

test("resets a provider's API override to automatic", async () => {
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
    await ref.setProviderApi!(
      { provider: "anthropic", api: "anthropic-messages" },
      ctx,
    );
    assert.equal(ref.providers.value[0]?.api, "anthropic-messages");
    await ref.setProviderApi!({ provider: "anthropic", api: null }, ctx);
    assert.deepEqual(ref.providers.value, [{ id: "anthropic", enabled: true }]);
  });
});

test("maps a renamed gateway provider to a Pi provider's definitions", async () => {
  const [native] = (await loadProvider("anthropic"))!.getModels();
  assert.ok(native?.promptCache);
  fetchMock.mock.mockImplementation(
    async (input: string | URL | Request) =>
      new Response(
        JSON.stringify(
          String(input) === `${GATEWAY}/v1/models`
            ? {
                data: [
                  {
                    id: native.id,
                    supported_endpoints: ["/v1/messages"],
                    metadata: { provider: { id: "renamed", name: "Renamed" } },
                  },
                ],
              }
            : {},
        ),
      ),
  );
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
  const registry = await server.host.registry(ModelDefinitions, context);
  const definition = () =>
    server.host.root(
      (ctx) =>
        registry.value
          .get(ApertureProviderKind.name)
          ?.value.definition(provider, `renamed/${native.id}`, ctx),
      context,
    );
  await server.holding(person, server.pi, provider, async (ref, ctx) => {
    await ref.setPiProviderId!(
      { provider: "renamed", piProviderId: "anthropic" },
      ctx,
    );
    assert.equal(ref.providers.value[0]?.piProviderId, "anthropic");
    assert.partialDeepStrictEqual(await definition(), {
      promptCache: native.promptCache,
      compat: native.compat,
    });
    await ref.setPiProviderId!(
      { provider: "renamed", piProviderId: null },
      ctx,
    );
    assert.equal(ref.providers.value[0]?.piProviderId, undefined);
    assert.equal(
      Object.hasOwn((await definition()) as object, "promptCache"),
      false,
    );
  });
});

test("provides model definitions without a local catalog call", async () => {
  const provider = await server.thingIn(server.pi, "Aperture", {
    baseUrl: GATEWAY,
  });
  const registry = await server.host.registry(ModelDefinitions, context);
  const definitions = registry.value.get(ApertureProviderKind.name)?.value;
  assert.partialDeepStrictEqual(
    await server.host.root(
      (ctx) => definitions?.definition(provider, "anthropic/claude-test", ctx),
      context,
    ),
    { id: "anthropic/claude-test" },
  );

  const session = randomUUID() as SessionId;
  await server.workspace(session);
  assert.partialDeepStrictEqual(
    await server.host.root(
      (ctx) => definitions?.definition(provider, "anthropic/claude-test", ctx),
      context,
      { principal: { kind: "worker", session } },
    ),
    { id: "anthropic/claude-test" },
  );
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
    assert.deepEqual(ref.attribution.value, {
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
    assert.deepEqual(ref.attribution.value.session.headers, [
      "session-id",
      "x-session-id",
    ]);
  });
  await server.holding({ kind: "server" }, server.pi, provider, async (ref) => {
    assert.partialDeepStrictEqual(await ref.authorize!({}, context), {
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
    assert.equal(ref.baseUrl.value, "https://ai-qa.example.ts.net");
    fetchMock.mock.mockImplementation(
      async () => new Response("unavailable", { status: 503 }),
    );
    await assert.rejects(ref.setBaseUrl!({ baseUrl: GATEWAY }, ctx));
    assert.equal(ref.baseUrl.value, "https://ai-qa.example.ts.net");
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
  fetchMock.mock.mockImplementation(
    async () => new Response("unavailable", { status: 503 }),
  );
  await server.holding(person, server.pi, provider, async (ref, ctx) => {
    await assert.rejects(ref.refreshModels!({}, ctx));
    await until(
      ref.info!,
      (info) => info.catalog.kind === "failed",
      within("the catalog failure", ctx),
    );
    assert.equal(ref.models!.value.rows.length, 1);
  });
});
