import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

// The bucket CORS allowlist is load-bearing for the signed-URL photo upload
// flows. 2026-10-26 live fixture: browser PUTs failed until
// x-goog-meta-customerId and x-goog-if-generation-match were allowed. A
// deploy script that re-applies the old 3-header config would silently
// re-break uploads, so the required headers are pinned here and in
// scripts/cors.json, and cs-deploy.sh must stay in sync.
// 2026-12-08 live fixture: inspection photo PUTs failed because
// x-goog-meta-vehicleId (required by issueInspectionPhotoUploadUrl) was never
// allowed; staff document uploads miss x-goog-meta-employeeid and
// x-goog-meta-owneruid the same way. The live bucket already carries
// x-goog-meta-studioid and Content-MD5, so they are pinned too: a re-apply
// must never drop a header a deployed flow needs.
const REQUIRED = [
  "x-goog-meta-customerId",
  "x-goog-meta-vehicleId",
  "x-goog-meta-employeeid",
  "x-goog-meta-owneruid",
  "x-goog-meta-studioid",
  "x-goog-if-generation-match",
  "Content-MD5",
];
const root = join(__dirname, "../../../..");

describe("bucket CORS guardrail", () => {
  it("scripts/cors.json allows every header the signed-URL flows require", () => {
    const cors = JSON.parse(readFileSync(join(root, "scripts/cors.json"), "utf8"));
    const headers: string[] = cors[0].responseHeader;
    for (const h of REQUIRED) expect(headers).toContain(h);
    expect(cors[0].method).toEqual(expect.arrayContaining(["PUT", "GET", "HEAD"]));
  });

  it("cs-deploy.sh reapplies the same config (cannot silently revert)", () => {
    const script = readFileSync(join(root, "scripts/cs-deploy.sh"), "utf8");
    for (const h of REQUIRED) expect(script).toContain(h);
  });
});
