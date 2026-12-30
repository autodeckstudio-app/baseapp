/** Calls back when the customer returns to the page after looking away. Gives back the function that stops it. */
export function onCameBack(read: () => void): () => void {
  const page = typeof document === "undefined" || !document.addEventListener ? null : document;
  const seen = () => { if (document.visibilityState === "visible") read(); };
  page?.addEventListener("visibilitychange", seen);
  return () => page?.removeEventListener("visibilitychange", seen);
}
