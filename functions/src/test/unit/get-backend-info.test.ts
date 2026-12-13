import { describe, expect, it } from "vitest";
import { API_VERSION, MIN_CLIENT_API_VERSION } from "@autodeck/core";
import { getBackendInfo } from "../../functions/system/getBackendInfo.js";

describe("getBackendInfo", () => {
  it("answers anyone with the contract version and nothing else", async () => {
    const r = await getBackendInfo.run({ data: {} } as never);
    expect(r).toEqual({ apiVersion: API_VERSION, minClientApiVersion: MIN_CLIENT_API_VERSION });
  });
  it("refuses unexpected input", async () => {
    await expect(getBackendInfo.run({ data: { extra: 1 } } as never)).rejects.toThrow();
  });
});
