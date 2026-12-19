/** A web deploy renames every chunk, so a page left open across a deploy asks for a file the new build no longer has. */
const CHUNK_FAILURE =
  /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|chunkloaderror|loading chunk \d+ failed|unable to preload css/i;

/** Two reloads inside this window would be a loop, so a repeat inside it shows the message instead of reloading. */
const RECOVERY_WINDOW_MS = 10_000;
const RECOVERY_AT = "autodeck-chunk-recovery-at";

type WebWindow = {
  location?: { href: string; replace: (url: string) => void };
  sessionStorage?: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void };
};

function webWindow(): WebWindow | undefined {
  const g = globalThis as WebWindow;
  return g.location ? g : undefined;
}

/** True when a failed dynamic import is the reason a screen did not open. */
export function isChunkLoadFailure(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return CHUNK_FAILURE.test(message);
}

/**
 * Reload the page with a cache-busting query so the browser fetches the current build instead of the page it kept.
 * Returns true when it reloaded. A failure that repeats inside RECOVERY_WINDOW_MS does not reload again, so this never loops.
 */
export function reloadOnceAfterChunkFailure(): boolean {
  const w = webWindow();
  if (!w?.location) return false;
  const now = Date.now();
  try {
    const last = Number(w.sessionStorage?.getItem(RECOVERY_AT) ?? 0);
    if (Number.isFinite(last) && now - last < RECOVERY_WINDOW_MS) return false;
    w.sessionStorage?.setItem(RECOVERY_AT, String(now));
  } catch {
    return false;
  }
  const href = w.location.href.split("#")[0] ?? "";
  const separator = href.includes("?") ? "&" : "?";
  w.location.replace(`${href}${separator}reload=${now}`);
  return true;
}
