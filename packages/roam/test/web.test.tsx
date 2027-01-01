import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
  type PageStandIns,
  pageStandIns,
} from "@earendil-works/pi-roam/v1/testing/page";
import { useState } from "react";
import { afterEach, assert, beforeEach, expect, test, vi } from "vitest";
import { AttributionSettings } from "../attribution-settings.tsx";
import { ModelList } from "../model-list.tsx";
import { ProviderSettings } from "../provider-settings.tsx";
import type { ApertureConfigure, ApertureHeld } from "../settings-types.ts";
import { ApertureSettings } from "../web.tsx";

const gateway = "https://ai.example.ts.net";
const model = {
  model: "anthropic/claude-test",
  name: "Claude Test",
  reasoning: false,
  contextWindow: 200000,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};
let page: PageStandIns;

beforeEach(async () => {
  page = await pageStandIns(
    {
      builtIns: [
        "things",
        "mentions",
        "transcript",
        "preferences",
        "providers",
      ],
    },
    context,
  );
  page.render(
    <ApertureSettings
      thing={"provider-1" as never}
      held={
        {
          data: {
            baseUrl: gateway,
            providers: [],
            catalogProviders: [
              {
                id: "anthropic",
                name: "Anthropic",
                description: "Anthropic models",
                compatibility: { anthropic_messages: true },
                models: [
                  {
                    id: model.model,
                    name: model.name,
                    api: "anthropic-messages",
                    baseUrl: gateway,
                    kind: "chat",
                  },
                ],
              },
            ],
            models: { rows: [model] },
            modelsRefreshedAt: { kind: "never" },
            promptCache: { retention: "short", warm: true },
            attribution: {
              referer: { enabled: false, value: "" },
              session: { enabled: true, headers: ["x-session-id"] },
            },
            mcpServer: null,
          },
          can: {},
        } as never
      }
    />,
  );
});

afterEach(() => page.close(context));

test("lists models by gateway provider on the settings page", async () => {
  await page.screen.findByText(gateway);
  expect(page.screen.queryByText("Send session ID")).toBeNull();
  await page.user.click(
    await page.screen.findByRole("button", { name: "Advanced" }),
  );
  await page.screen.findByText("Send session ID");
  await page.screen.findByText("Enable Aperture MCP");
  expect(page.screen.queryByText("Claude Test")).toBeNull();
  await page.user.click(await page.screen.findByText("Models"));
  await page.screen.findByText("Claude Test");
  await page.user.click(await page.screen.findByText("Hide models"));
  expect(page.screen.queryByText("Claude Test")).toBeNull();
  expect(page.errors).toEqual([]);
});

function modelsHeld(data: object) {
  return {
    data: {
      providers: [],
      catalogProviders: [
        {
          id: "anthropic",
          name: "Anthropic",
          description: "",
          compatibility: {},
          models: [
            {
              id: model.model,
              name: model.name,
              api: "anthropic-messages",
              baseUrl: gateway,
              kind: "chat",
            },
          ],
        },
      ],
      ...data,
    },
    can: {},
  } as unknown as ApertureHeld;
}

test("turns a model off from its row without opening it", async () => {
  const setModelEnabled = vi.fn().mockResolvedValue(null);
  const read = vi.fn();
  page.render(
    <ModelList
      configure={
        { setModelEnabled, model: read } as unknown as ApertureConfigure
      }
      held={modelsHeld({})}
    />,
  );
  await page.user.click(await page.screen.findByText("Models"));
  await page.user.click(
    await page.screen.findByRole("switch", { name: "Enable Claude Test" }),
  );
  expect(setModelEnabled).toHaveBeenCalledWith(
    { provider: "anthropic", model: model.model, enabled: false },
    expect.any(Object),
  );
  expect(read).not.toHaveBeenCalled();
});

test("keeps turned off models listed and leaves out disabled providers", async () => {
  page.render(
    <ModelList
      configure={undefined}
      held={modelsHeld({
        providers: [
          { id: "anthropic", enabled: true, disabledModels: [model.model] },
        ],
      })}
    />,
  );
  await page.user.click(await page.screen.findByText("Models"));
  const toggle = await page.screen.findByRole("switch", {
    name: "Enable Claude Test",
  });
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  page.render(
    <ModelList
      configure={undefined}
      held={modelsHeld({ providers: [{ id: "anthropic", enabled: false }] })}
    />,
  );
  await vi.waitFor(() =>
    expect(page.screen.queryByText("Claude Test")).toBeNull(),
  );
});

test("edits and resets a model's context window", async () => {
  const catalog = {
    name: "Claude Test",
    api: "anthropic-messages",
    reasoning: true,
    input: ["text", "image"],
    contextWindow: 200_000,
    maxTokens: 64_000,
    cost: {},
  };
  let effective = catalog;
  const setOverride = vi.fn(
    async ({ patch }: { patch: { contextWindow: number | null } }) => {
      effective = {
        ...catalog,
        contextWindow: patch.contextWindow ?? catalog.contextWindow,
      };
      return null;
    },
  );
  const configure = {
    setOverride,
    model: async () => ({ effective, catalog, custom: false }),
  } as unknown as ApertureConfigure;
  page.render(<ModelList configure={configure} held={modelsHeld({})} />);
  await page.user.click(await page.screen.findByText("Models"));
  await page.user.click(await page.screen.findByText("Claude Test"));
  const field = await page.screen.findByLabelText(/Context window/);
  await page.user.clear(field);
  await page.user.type(field, "0");
  await page.screen.findByText("Enter a whole number above 0.");
  await page.user.clear(field);
  await page.user.type(field, "100000");
  await page.user.click(
    await page.screen.findByRole("button", { name: "Save" }),
  );
  await page.screen.findByText("Default: 200000");
  expect(setOverride).toHaveBeenLastCalledWith(
    { model: model.model, patch: { contextWindow: 100_000 } },
    expect.any(Object),
  );
  await page.user.click(
    await page.screen.findByRole("button", { name: "Reset" }),
  );
  expect(setOverride).toHaveBeenLastCalledWith(
    { model: model.model, patch: { contextWindow: null } },
    expect.any(Object),
  );
  await page.screen.findByDisplayValue("200000");
  expect(page.errors).toEqual([]);
});

test("keeps expansion separate from enablement", async () => {
  function ProviderFixture() {
    const [enabled, setEnabled] = useState(true);
    const configure = {
      setProviderEnabled: async (change) => {
        setEnabled(change.enabled);
        return null;
      },
    } satisfies Pick<ApertureConfigure, "setProviderEnabled">;
    return (
      <ProviderSettings
        held={{} as ApertureHeld}
        configure={configure as ApertureConfigure}
        selection={{ id: "anthropic", enabled }}
        provider={{
          id: "anthropic",
          name: "Anthropic",
          description: "",
          compatibility: { anthropic_messages: true },
          models: [
            {
              id: model.model,
              name: model.name,
              api: "anthropic-messages",
              baseUrl: gateway,
              kind: "chat",
            },
          ],
        }}
      />
    );
  }
  page.render(<ProviderFixture />);
  const toggle = await page.screen.findByRole("switch", {
    name: "Enable Anthropic",
  });
  await page.user.click(toggle);
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  expect(page.screen.queryByText("Pi provider")).toBeNull();
  await page.user.click(await page.screen.findByText("Anthropic"));
  await page.screen.findByText("Pi provider");
});

test("offers only the APIs the gateway reports compatible", async () => {
  function ApiFixture({
    compatibility,
    api,
  }: {
    readonly compatibility: Record<string, boolean>;
    readonly api?: string;
  }) {
    return (
      <ProviderSettings
        held={{} as ApertureHeld}
        configure={undefined}
        selection={{ id: "anthropic", enabled: true, api: api as never }}
        provider={{
          id: "anthropic",
          name: "Anthropic",
          description: "",
          compatibility: compatibility as never,
          models: [],
        }}
      />
    );
  }
  page.render(<ApiFixture compatibility={{ anthropic_messages: true }} />);
  await page.user.click(await page.screen.findByText("Anthropic"));
  await page.screen.findByText("Automatic (anthropic-messages)");
  expect(page.screen.queryByText("openai-completions")).toBeNull();
  page.render(
    <ApiFixture
      compatibility={{ anthropic_messages: true }}
      api="openai-completions"
    />,
  );
  await page.screen.findByText("Automatic (anthropic-messages)");
  await page.screen.findByText(
    "openai-completions is not served by the gateway for this provider; the automatic choice is used.",
  );
});

test("maps a gateway provider to a Pi provider", async () => {
  const setPiProviderId = vi.fn().mockResolvedValue(null);
  page.render(
    <ProviderSettings
      held={{} as ApertureHeld}
      configure={{ setPiProviderId } as unknown as ApertureConfigure}
      selection={{ id: "renamed", enabled: true }}
      provider={{
        id: "renamed",
        name: "Renamed",
        description: "",
        compatibility: { anthropic_messages: true },
        models: [],
      }}
    />,
  );
  await page.user.click(await page.screen.findByText("Renamed"));
  await page.user.click(await page.screen.findByText("Automatic (no match)"));
  await page.user.click(
    await page.screen.findByRole("option", { name: "Anthropic" }),
  );
  expect(setPiProviderId).toHaveBeenCalledWith(
    { provider: "renamed", piProviderId: "anthropic" },
    expect.any(Object),
  );
});

test("adds, edits and removes a provider's headers in a sheet", async () => {
  function HeadersFixture() {
    const [headers, setHeaders] = useState<Record<string, string>>({});
    const configure = {
      setProviderHeaders: async (change) => {
        setHeaders(change.headers);
        return null;
      },
    } satisfies Pick<ApertureConfigure, "setProviderHeaders">;
    return (
      <ProviderSettings
        held={{} as ApertureHeld}
        configure={configure as ApertureConfigure}
        selection={{ id: "acme", enabled: true, headers }}
        provider={{
          id: "acme",
          name: "Acme",
          description: "",
          compatibility: { openai_chat: true },
          models: [],
        }}
      />
    );
  }
  page.render(<HeadersFixture />);
  await page.user.click(await page.screen.findByText("Acme"));
  await page.user.click(await page.screen.findByText("Headers"));
  await page.screen.findByText("No headers.");
  const name = await page.screen.findByRole("textbox", { name: "Name" });
  const value = await page.screen.findByRole("textbox", { name: "Value" });
  const save = await page.screen.findByRole("button", { name: "Save" });

  await page.user.type(name, "X-Tools");
  await page.user.type(value, "off");
  await page.user.click(save);
  await page.user.click(await page.screen.findByText("x-tools"));
  expect((value as HTMLInputElement).value).toBe("off");

  await page.user.clear(value);
  await page.user.type(value, "on{Enter}");
  await page.screen.findByText("on");
  expect(page.screen.queryByText("off")).toBeNull();

  await page.user.click(await page.screen.findByText("x-tools"));
  await page.user.clear(name);
  await page.user.type(name, "X-Auth");
  await page.user.click(save);
  await page.screen.findByText("x-auth");
  expect(page.screen.queryByText("x-tools")).toBeNull();

  await page.user.click(await page.screen.findByText("x-auth"));
  await page.user.click(
    await page.screen.findByRole("button", { name: "Remove" }),
  );
  await page.screen.findByText(
    "Requests to this provider will no longer include the x-auth header.",
  );
  const confirm = page.screen.getAllByRole("button", { name: "Remove" }).at(-1);
  assert(confirm, "the removal should ask for confirmation");
  await page.user.click(confirm);
  await page.screen.findByText("No headers.");
  expect(page.errors).toEqual([]);
});

test("enables MCP through the provider configuration", async () => {
  const setMcpEnabled = vi.fn().mockResolvedValue(null);
  page.render(
    <ApertureSettings
      thing={"provider-1" as never}
      held={
        {
          data: {
            baseUrl: gateway,
            providers: [],
            catalogProviders: [],
            models: { rows: [] },
            modelsRefreshedAt: { kind: "never" },
            promptCache: { retention: "short", warm: true },
            attribution: {
              referer: { enabled: false, value: "" },
              session: { enabled: true, headers: ["x-session-id"] },
            },
            mcpServer: null,
          },
          can: { configure: { setMcpEnabled } },
        } as never
      }
    />,
  );
  await page.user.click(await page.screen.findByText("Enable Aperture MCP"));
  expect(setMcpEnabled).toHaveBeenCalledWith(
    { enabled: true },
    expect.any(Object),
  );
});

test("saves a Referer before enabling it and edits session headers individually", async () => {
  function AttributionFixture() {
    const [attribution, setAttribution] = useState({
      referer: { enabled: false, value: "" },
      session: { enabled: true, headers: ["x-session-id"] },
    });
    const configure = {
      setAttribution: async (change) => {
        setAttribution(change);
        return null;
      },
    } satisfies Pick<ApertureConfigure, "setAttribution">;
    return (
      <AttributionSettings
        attribution={attribution}
        configure={configure as ApertureConfigure}
        held={{} as ApertureHeld}
      />
    );
  }
  page.render(<AttributionFixture />);
  const referer = await page.screen.findByRole("switch", {
    name: /Send Referer/,
  });
  expect(referer.hasAttribute("data-disabled")).toBe(true);
  await page.user.type(
    await page.screen.findByLabelText(/Referer value/),
    "https://client.example/app{Enter}",
  );
  await page.user.click(referer);
  expect(referer.getAttribute("aria-checked")).toBe("true");

  await page.user.type(
    await page.screen.findByRole("textbox", { name: /Add session header/ }),
    "x-conversation-id{Enter}",
  );
  await page.screen.findByRole("button", { name: "Remove x-conversation-id" });
  await page.user.click(
    await page.screen.findByRole("button", { name: "Remove x-session-id" }),
  );
  expect(
    page.screen.queryByRole("button", { name: "Remove x-session-id" }),
  ).toBeNull();
  expect(page.errors).toEqual([]);
});
