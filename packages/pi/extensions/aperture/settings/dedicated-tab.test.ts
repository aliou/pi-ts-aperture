import type { SettingsTheme } from "@aliou/pi-utils-settings";
import { ApertureClient } from "@aliou/ts-aperture-client";
import type { AnyModel } from "@earendil-works/pi-ai";
import { describe, expect, test, vi } from "vitest";
import { DEFAULT_CONFIG } from "../../shared/config/defaults";
import type {
  ApertureConfig,
  ResolvedConfig,
} from "../../shared/config/loader";
import { buildDedicatedTab } from "./dedicated-tab";

const theme = {
  label: (text: string) => text,
  value: (text: string) => text,
  description: (text: string) => text,
  hint: (text: string) => text,
  cursor: "> ",
} as SettingsTheme;

const gateway = (id: string, name: string, models: string[]) => ({
  id,
  name,
  description: "",
  models,
  compatibility: { openai_chat: true },
  modelInfoById: Object.fromEntries(
    models.map((m) => [m, { id: m, system_one: true, chat: true }]),
  ),
});

function setup(existing: ApertureConfig["dedicated"] = { providers: [] }) {
  const providers = vi
    .spyOn(ApertureClient.prototype, "providers")
    .mockResolvedValue([
      gateway("neuralwatt", "Neuralwatt", ["clef-flash", "kimi-k3"]),
      gateway("typesafe", "TypeSafe", ["jev-latest"]),
    ]);
  let draft: ApertureConfig = { dedicated: existing };
  const tab = buildDedicatedTab(() => [
    { provider: "anthropic" } as AnyModel,
    { provider: "aperture" } as AnyModel,
    { provider: "openai" } as AnyModel,
  ]);
  const sections = tab.buildSections({
    resolved: DEFAULT_CONFIG as ResolvedConfig,
    setDraftForScope: (_scope, value) => {
      draft = value;
    },
    getDraftForScope: () => draft,
    getRawForScope: () => null,
    enabledScopes: ["global"],
    theme,
  });
  const item = sections[0]?.items[1];
  if (!item?.submenu) throw new Error("Missing providers submenu");
  const editor = item.submenu("", () => {}, {
    requestRender: () => {},
    hideHint: true,
  });
  return { editor, getDraft: () => draft, providers };
}

describe("Dedicated provider settings", () => {
  test("provider rows open the include toggle and api override", async () => {
    const { editor, providers } = setup();
    try {
      await vi.waitFor(() =>
        expect(editor.render(80).join("\n")).toContain("Neuralwatt"),
      );
      // Open the first provider's settings.
      editor.handleInput?.("\r");
      const rendered = editor.render(80).join("\n");
      expect(rendered).toContain("Include provider");
      expect(rendered).not.toContain("Classifier models");
    } finally {
      providers.mockRestore();
    }
  });

  test("maps a gateway provider to a Pi provider and back to auto", async () => {
    const { editor, getDraft, providers } = setup();
    const down = "\u001b[B";
    const up = "\u001b[A";
    const piProviderId = () =>
      getDraft().dedicated?.providers?.[0]?.piProviderId;
    try {
      await vi.waitFor(() =>
        expect(editor.render(80).join("\n")).toContain("Neuralwatt"),
      );
      editor.handleInput?.("\r");
      expect(editor.render(80).join("\n")).toContain("auto (no match)");
      editor.handleInput?.(down);
      editor.handleInput?.(down);
      editor.handleInput?.("\r");
      expect(editor.render(80).join("\n")).not.toContain("aperture");
      editor.handleInput?.(down);
      editor.handleInput?.("\r");
      expect(piProviderId()).toBe("anthropic");
      editor.handleInput?.("\r");
      editor.handleInput?.(up);
      editor.handleInput?.("\r");
      expect(piProviderId()).toBeUndefined();
    } finally {
      providers.mockRestore();
    }
  });

  test("adds, edits and removes a provider's headers", async () => {
    const { editor, getDraft, providers } = setup();
    const press = (...keys: string[]) => {
      for (const key of keys) editor.handleInput?.(key);
    };
    const up = "\x1b[A";
    const enter = "\r";
    const clearLine = "\x15";
    const savedHeaders = () =>
      getDraft().dedicated?.providers?.find(({ id }) => id === "neuralwatt")
        ?.headers;
    try {
      await vi.waitFor(() =>
        expect(editor.render(80).join("\n")).toContain("Neuralwatt"),
      );
      press(enter, up, enter);
      expect(editor.render(80).join("\n")).toContain("Add header");

      press(enter, ..."not a header", enter);
      expect(editor.render(80).join("\n")).toContain(
        "Enter a header as Name: value",
      );
      expect(savedHeaders()).toBeUndefined();

      press(clearLine, ..."X-Url: https://acme.test", enter);
      expect(savedHeaders()).toEqual({ "x-url": "https://acme.test" });

      press(enter, clearLine, ..."off", enter);
      expect(savedHeaders()).toEqual({ "x-url": "off" });

      press(enter, clearLine, enter);
      expect(savedHeaders()).toEqual({});
    } finally {
      providers.mockRestore();
    }
  });
});
