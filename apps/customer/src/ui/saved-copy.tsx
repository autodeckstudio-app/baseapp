// What this phone last loaded, shown when there is no internet. Read only, and always says when it was saved.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { formatDateShort } from "@autodeck/ui";
import { useAuth } from "../hooks/useAuth";
import { useOnline } from "../lib/online";
import { readSavedCopy, type SavedBooking, type SavedCopy } from "../lib/saved-copy";
import { STUDIO_INFO } from "../lib/studio-info";
import { clockTime } from "../lib/clock";
import { Panel, PanelRow, Section } from "./floor";
import { Screen, T } from "./kit";
import { ObjectHeader } from "./ObjectHeader";

const STATUS: Record<SavedBooking["status"], string> = { PENDING: "Pending", CONFIRMED: "Confirmed", ACTIVE: "In the studio", COMPLETED: "Done", CANCELLED: "Cancelled", EXPIRED: "Expired" };
const when = (ms: number): string => new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function SavedLists({ copy, papers = true }: { copy: SavedCopy; papers?: boolean }) {
  const cars = papers ? Object.entries(copy.papers) : [];
  const saved = (ms: number) => <T role="caption" tone="secondary">{`Saved ${when(ms)}`}</T>;
  return <View testID="saved-copy" style={{ gap: 24 }}>
    {copy.bookings.length ? <Section name="Bookings" side={copy.bookingsAt ? saved(copy.bookingsAt) : null}>
      <Panel>{copy.bookings.map((b) => <PanelRow key={b.id} object="bookings" title={b.service} sub={`${b.order ? b.order.sub : `${formatDateShort(b.date)}, ${clockTime(b.time)}`}. ${b.car}. Code ${b.code}`} value={b.order ? b.order.title : STATUS[b.status]} />)}</Panel>
    </Section> : null}
    {cars.map(([id, car]) => <Section key={id} name={`Papers for ${car.car}`} side={saved(car.at)}>
      <Panel>{car.rows.map((p) => <PanelRow key={p.id} object="document" title={p.name} sub={p.expiresOn ? `Valid until ${formatDateShort(p.expiresOn)}` : "No expiry date"} />)}</Panel>
    </Section>)}
  </View>;
}

/** Inside a screen that could not load: this customer's own saved bookings, or only the one they opened, or nothing. */
export function SavedCopyPanel({ owner, only }: { owner: string; only?: string | undefined }) {
  const [copy, setCopy] = useState<SavedCopy | null>(null);
  useEffect(() => {
    let alive = true;
    setCopy(null);
    void readSavedCopy().then((c) => { if (alive && c?.owner === owner && c.bookings.length) setCopy(c); });
    return () => { alive = false; };
  }, [owner]);
  const rows = copy?.bookings.filter((b) => !only || b.id === only) ?? [];
  return copy && rows.length ? <SavedLists copy={{ ...copy, bookings: rows }} papers={false} /> : null;
}

/**
 * Opening the app with no internet: the account cannot be checked, so instead of a
 * sign-in page that cannot work, show the saved copy. Signing out removes the copy,
 * so a signed-out phone has nothing to show here.
 */
export function OfflineSavedCopy({ children }: { children: ReactNode }) {
  const online = useOnline();
  const auth = useAuth();
  const [copy, setCopy] = useState<SavedCopy | null>(null);
  const showed = useRef(false);
  const blocked = !online && auth.status !== "loading" && !(auth.status === "ready" && auth.customerDocId);
  useEffect(() => {
    if (!blocked) { setCopy(null); return undefined; }
    let alive = true;
    void readSavedCopy().then((c) => { if (alive && c && (c.bookings.length || Object.keys(c.papers).length)) { showed.current = true; setCopy(c); } });
    return () => { alive = false; };
  }, [blocked]);
  // Back online: start again so the account is checked properly.
  useEffect(() => {
    if (online && showed.current) { showed.current = false; (globalThis as { location?: { reload?: () => void } }).location?.reload?.(); }
  }, [online]);
  if (!blocked || !copy) return <>{children}</>;
  return (
    <Screen header={<ObjectHeader object="document" title="No internet" sub="This is what your phone kept" />}>
      <T role="caption" tone="secondary">{`It updates by itself when you are back online. To reach us, call ${STUDIO_INFO.phone}.`}</T>
      <SavedLists copy={copy} />
    </Screen>
  );
}
