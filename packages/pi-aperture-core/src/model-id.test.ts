import { describe, expect, test } from "vitest";
import { splitModelId } from "./model-id";

describe("splitModelId", () => {
  test.each([
    ["acme/model", { providerId: "acme", modelId: "model" }],
    ["acme/hf:org/model", { providerId: "acme", modelId: "hf:org/model" }],
    ["model", { providerId: "", modelId: "model" }],
    ["/model", { providerId: "", modelId: "model" }],
    ["acme/", { providerId: "acme", modelId: "" }],
    ["", { providerId: "", modelId: "" }],
  ])("splits %j", (id, expected) => {
    expect(splitModelId(id)).toEqual(expected);
  });
});
