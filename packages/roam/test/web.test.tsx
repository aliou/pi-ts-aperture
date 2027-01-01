import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
  type PageStandIns,
  pageStandIns,
} from "@earendil-works/pi-roam/v1/testing/page";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AttributionSettings } from "../attribution-settings.tsx";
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

test("opens provider models in a searchable sheet", async () => {
  await page.screen.findByText(gateway);
  expect(page.screen.queryByText("Send session ID")).toBeNull();
  await page.user.click(
    await page.screen.findByRole("button", { name: "Advanced" }),
  );
  await page.screen.findByText("Send session ID");
  await page.screen.findByText("Enable Aperture MCP");
  await page.user.click(await page.screen.findByText("Anthropic"));
  const modelRows = await page.screen.findAllByText("Models");
  expect(modelRows).toHaveLength(2);
  await page.user.click(modelRows[1]!);
  await page.screen.findByText("Claude Test");
  expect(page.errors).toEqual([]);
});

test("keeps expansion separate from enablement and lets a disabled provider's models be edited", async () => {
  const setModelEnabled = vi.fn().mockResolvedValue(null);
  function ProviderFixture() {
    const [enabled, setEnabled] = useState(true);
    const configure = {
      setModelEnabled,
      setProviderEnabled: async (change) => {
        setEnabled(change.enabled);
        return null;
      },
    } satisfies Pick<
      ApertureConfigure,
      "setModelEnabled" | "setProviderEnabled"
    >;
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
  expect(page.screen.queryByText("Models")).toBeNull();
  await page.user.click(await page.screen.findByText("Anthropic"));
  await page.user.click(await page.screen.findByText("Models"));
  await page.user.click(
    await page.screen.findByRole("switch", { name: /Claude Test/ }),
  );
  expect(setModelEnabled).toHaveBeenCalledWith(
    { provider: "anthropic", model: model.model, enabled: false },
    expect.any(Object),
  );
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
