import type { ReactNode } from "react";
import Link from "next/link";
import { carPaint } from "@autodeck/core";

export type CarView = "side" | "three" | "top";
/** The car picture in the paint closest to the car's own colour; silver while the colour is not known. */
export function CarPic({ color, view = "side" }: { color?: string | null; view?: CarView }) {
  return <img className={`of-car of-car--${view}`} src={`/cars/${carPaint(color) ?? "silver"}-${view}.webp`} alt="" loading="lazy" decoding="async" />;
}

export function Sec({ title, end, children }: { title: string; end?: ReactNode; children: ReactNode }) {
  return <section className="of-sec"><h2><span>{title}</span>{end}</h2>{children}</section>;
}

export function Rows({ children }: { children: ReactNode }) { return <div className="of-card of-rows">{children}</div>; }

type RowProps = { title: string; sub?: string; pic?: ReactNode; end?: ReactNode; tone?: "act" | "plain" | "late" | "ok" | "go" };
const inside = ({ title, sub, pic, end, tone = "act" }: RowProps) => (
  <>{pic ? <span className="of-row-pic">{pic}</span> : null}<span className="of-row-in"><b>{title}</b>{sub ? <small>{sub}</small> : null}</span>{end ? <em data-tone={tone}>{end}</em> : null}</>
);
/** One line of a card: picture, name, small line, and the last word says what a tap does ("go" draws it as a button). */
export function Row({ href, onPress, ...p }: RowProps & { href?: string; onPress?: () => void }) {
  if (href) return <Link className="of-row" href={href} {...(onPress ? { onClick: onPress } : {})}>{inside(p)}</Link>;
  if (onPress) return <button type="button" className="of-row" onClick={onPress}>{inside(p)}</button>;
  return <div className="of-row">{inside(p)}</div>;
}
export function Note({ title, children }: { title: string; children?: ReactNode }) { return <div className="of-card of-note"><b>{title}</b>{children ? <p>{children}</p> : null}</div>; }

/** Ways to reach a customer. `messages` opens the thread in our own app, for people who have it. */
export function Reach({ phone, name, messages, text }: { phone: string | null | undefined; name: string; messages?: string | undefined; /** Already written in WhatsApp. */ text?: string | undefined }) {
  if (!phone && !messages) return null;
  return (
    <div className="of-reach" role="group" aria-label={`Reach ${name}`}>
      {phone ? <><a href={`tel:${phone}`}>Call</a><a href={`https://wa.me/${phone.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`} target="_blank" rel="noreferrer">WhatsApp</a></> : null}
      {messages ? <Link href={messages}>Message</Link> : null}
    </div>
  );
}

/** A name and an amount over a thin bar, `part` of the longest one. */
export function Way({ name, end, part }: { name: string; end: string; part: number }) { return <span className="of-way"><b>{name}</b><b>{end}</b><u aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, part || 0))})` }} /></u></span>; }

/** A field with its name above it. */
export function Named({ name, hint, children }: { name: string; hint?: string; children: ReactNode }) { return <label className="of-named"><span>{name}</span>{children}{hint ? <small>{hint}</small> : null}</label>; }
export function Tick({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (v: boolean) => void }) { return <label className="of-tick"><input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>; }
/** Details rarely changed, one tap away. */
export function Fold({ title, children }: { title: string; children: ReactNode }) { return <details className="of-card of-fold"><summary>{title}</summary><div>{children}</div></details>; }
