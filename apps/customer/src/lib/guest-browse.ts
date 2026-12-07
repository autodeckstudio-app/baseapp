/**
 * Signed-out visitors open on the login screen. Browsing the public catalogue
 * is an explicit choice ("Back to browsing"), remembered for this tab only
 * (sessionStorage), so a refresh keeps the choice and a fresh open asks again.
 * Cleared on sign-out.
 */
const KEY = "autodeck.guestBrowse.v1";
let memory = false;

function store(): Storage | null {
  try {
    const w = (globalThis as { window?: { sessionStorage?: Storage } }).window;
    return w && w.sessionStorage ? w.sessionStorage : null;
  } catch {
    return null;
  }
}

export function startGuestBrowsing(): void {
  memory = true;
  try {
    store()?.setItem(KEY, "1");
  } catch {
    /* best effort */
  }
}

export function stopGuestBrowsing(): void {
  memory = false;
  try {
    store()?.removeItem(KEY);
  } catch {
    /* best effort */
  }
}

export function isGuestBrowsing(): boolean {
  if (memory) return true;
  try {
    return store()?.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
