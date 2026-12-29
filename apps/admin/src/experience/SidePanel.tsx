"use client";

// The one place details open: a panel from the right on a computer, from the bottom on a phone.
// It stays in the page and only slides, so opening and closing never rebuilds what is behind it.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { dragDown } from "@autodeck/ui/web";

const SLIDE_MS = 300;

export function SidePanel({ open, title, sub, onClose, foot, children }: { open: boolean; title: string; sub?: string; onClose: () => void; foot?: ReactNode; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // `kept` holds the panel in the page until it has slid away; `on` starts the slide once it is there.
  const [kept, setKept] = useState(open);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (open) { setKept(true); return undefined; }
    setOn(false);
    const t = window.setTimeout(() => setKept(false), SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [open]);
  useEffect(() => {
    if (!open || !kept) return undefined;
    const back = document.activeElement as HTMLElement | null;
    dragDown(box.current);
    const frame = window.requestAnimationFrame(() => { setOn(true); (box.current?.querySelector<HTMLElement>("[data-first]") ?? box.current)?.focus({ preventScroll: true }); });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { close.current(); return; }
      if (e.key !== "Tab") return;
      const all = Array.from(box.current?.querySelectorAll<HTMLElement>("a[href],button:not(:disabled),input,select,textarea") ?? []);
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { window.cancelAnimationFrame(frame); document.removeEventListener("keydown", key); back?.focus?.({ preventScroll: true }); };
  }, [open, kept]);
  if (!kept || typeof document === "undefined") return null;
  return createPortal(
    <div className="of-layer" data-on={on ? "1" : undefined}>
      <div className="of-veil" onClick={() => close.current()} />
      <section ref={box} className="of-panel" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header className="of-panel-top">
          <div><h2>{title}</h2>{sub ? <p>{sub}</p> : null}</div>
          <button type="button" data-close className="of-text" onClick={() => close.current()}>Close</button>
        </header>
        <div className="of-panel-in">{children}</div>
        {foot ? <footer className="of-panel-foot">{foot}</footer> : null}
      </section>
    </div>,
    document.body,
  );
}
