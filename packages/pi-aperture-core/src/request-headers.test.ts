import { describe, expect, test } from "vitest";
import { requestHeaders } from "./request-headers";

const headersByProvider = {
  acme: { "x-tools": "off", "x-team": "docs" },
  northwind: undefined,
};

describe("requestHeaders", () => {
  test("adds the headers of the model's provider", () => {
    expect(requestHeaders(headersByProvider, "acme/model", undefined)).toEqual({
      "x-tools": "off",
      "x-team": "docs",
    });
  });

  test("lets the request's own headers win", () => {
    expect(
      requestHeaders(headersByProvider, "acme/model", { "x-tools": "on" }),
    ).toEqual({ "x-tools": "on", "x-team": "docs" });
  });

  test.each([
    ["without configured headers", "northwind/model"],
    ["that is not configured", "unknown/model"],
    ["missing from the model id", "model"],
  ])("keeps only the request's headers for a provider %s", (_case, modelId) => {
    expect(
      requestHeaders(headersByProvider, modelId, { "x-request": "1" }),
    ).toEqual({ "x-request": "1" });
  });
});
