import { afterEach, describe, expect, it } from "vitest";
import { API_VERSION, MIN_CLIENT_API_VERSION } from "@autodeck/core";
import { getBackendInfo } from "../../functions/system/getBackendInfo.js";

describe("getBackendInfo", () => {
  const saved = { store: process.env["STORE_RELEASE_ENABLED"], docs: process.env["STAFF_DOCUMENTS_ENABLED"] };
  afterEach(() => {
    for (const [k, v] of [["STORE_RELEASE_ENABLED", saved.store], ["STAFF_DOCUMENTS_ENABLED", saved.docs]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  it("answers anyone with the contract version and the launch switches, and nothing else", async () => {
    delete process.env["STORE_RELEASE_ENABLED"];
    delete process.env["STAFF_DOCUMENTS_ENABLED"];
    const r = await getBackendInfo.run({ data: {} } as never);
    expect(r).toEqual({ apiVersion: API_VERSION, minClientApiVersion: MIN_CLIENT_API_VERSION, features: { store: false, staffDocuments: false } });
  });
  it("reports a switch as on only when it is turned on", async () => {
    process.env["STORE_RELEASE_ENABLED"] = "true";
    process.env["STAFF_DOCUMENTS_ENABLED"] = "true";
    const r = await getBackendInfo.run({ data: {} } as never);
    expect(r.features).toEqual({ store: true, staffDocuments: true });
  });
  it("refuses unexpected input", async () => {
    await expect(getBackendInfo.run({ data: { extra: 1 } } as never)).rejects.toThrow();
  });
});
