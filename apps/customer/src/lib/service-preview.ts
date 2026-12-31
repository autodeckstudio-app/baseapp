type Client = {
  document?: { visibilityState: string };
  navigator?: { onLine?: boolean; connection?: { effectiveType?: string; saveData?: boolean } };
  requestIdleCallback?: (cb: () => void) => number;
  cancelIdleCallback?: (id: number) => void;
};
let started = false;
export function scheduleServicePreview(load: () => Promise<unknown>, client = globalThis as unknown as Client) {
  const allowed = () => {
    const connection = client.navigator?.connection;
    return !started && client.document?.visibilityState === "visible" && client.navigator?.onLine !== false &&
      !connection?.saveData && (!connection?.effectiveType || connection.effectiveType === "4g");
  };
  if (!allowed() || !client.requestIdleCallback) return;
  let cancelled = false;
  const id = client.requestIdleCallback(() => {
    if (cancelled || !allowed()) return;
    started = true;
    void load().catch(() => { started = false; });
  });
  return () => { cancelled = true; client.cancelIdleCallback?.(id); };
}
