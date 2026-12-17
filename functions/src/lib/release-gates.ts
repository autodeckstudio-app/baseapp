// These launch gates require an explicit opt-in. An existing tenant setting
// cannot turn on a feature that is held back at the server release level.
export function storeReleaseEnabled(): boolean {
  return process.env["STORE_RELEASE_ENABLED"] === "true";
}

export function carReportReleaseEnabled(): boolean {
  return process.env["CAR_REPORT_RELEASE_ENABLED"] === "true";
}
