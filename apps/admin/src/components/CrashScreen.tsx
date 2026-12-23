"use client";

import { useEffect } from "react";

// Shown instead of a blank page when a screen fails in the browser.
// The short error line lets the owner send a screenshot that names the fault.
export function CrashScreen({ error, reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  useEffect(() => {
    console.error("[admin] screen failed", error);
  }, [error]);

  function startFresh() {
    try { window.localStorage.clear(); } catch { /* storage unavailable */ }
    try { window.sessionStorage.clear(); } catch { /* storage unavailable */ }
    window.location.assign("/");
  }

  const detail = [error?.name, error?.message].filter(Boolean).join(": ").slice(0, 200);
  return (
    <main role="alert" style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "var(--ad-canvas)", color: "var(--ad-text-primary)", fontFamily: "var(--ad-font-body)" }}>
      <div style={{ width: "100%", maxWidth: 360, display: "flex", flexDirection: "column", gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Something went wrong</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "var(--ad-text-secondary)" }}>This screen could not open. Reload to try again. If it keeps happening, tap Start fresh.</p>
        <button type="button" onClick={() => (reset ? reset() : window.location.reload())} style={{ height: 48, borderRadius: 24, border: 0, background: "var(--ad-ink)", color: "var(--ad-on-ink)", font: "inherit", fontSize: 16, fontWeight: 600, cursor: "pointer" }}>Reload</button>
        <button type="button" onClick={startFresh} style={{ height: 48, borderRadius: 24, border: "1px solid var(--ad-border-strong)", background: "var(--ad-surface-elevated)", color: "var(--ad-text-primary)", font: "inherit", fontSize: 16, fontWeight: 600, cursor: "pointer" }}>Start fresh</button>
        {detail || error?.digest ? (
          <p style={{ margin: 0, fontSize: 12, color: "var(--ad-text-tertiary)", wordBreak: "break-word" }}>
            {detail}{error?.digest ? ` (ref ${error.digest})` : ""}
          </p>
        ) : null}
      </div>
    </main>
  );
}
