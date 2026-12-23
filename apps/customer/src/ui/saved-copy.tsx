// What this phone last loaded, shown when there is no internet. Read only, and always says when it was saved.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { formatDateShort } from "@autodeck/ui";
import { useAuth } from "../hooks/useAuth";
import { useOnline } from "../lib/online";
import { readSavedCopy, type SavedBooking, type SavedCopy } from "../lib/saved-copy";
import { STUDIO_INFO } from "../lib/studio-info";
import { Kicker, Pane, Row, Screen, T } from "./kit";

const STATUS: Record<SavedBooking["status"], string> = { PENDING: "Pending", CONFIRMED: "Confirmed", ACTIVE: "In the studio", COMPLETED: "Done", CANCELLED: "Cancelled", EXPIRED: "Expired" };
const when = (ms: number): string => new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function SavedLists({ copy, papers = true }: { copy: SavedCopy; papers?: boolean }) {
  const cars = papers ? Object.entries(copy.papers) : [];
  return (
    <View testID="saved-copy" style={{ gap: 20 }}>
      {copy.bookings.length ? (
        <View style={{ gap: 8 }}>
          <Kicker>Bookings</Kicker>
          {copy.bookingsAt ? <T role="caption" tone="tertiary">{`Saved copy from ${when(copy.bookingsAt)}`}</T> : null}
          <Pane pad="gap">
            {copy.bookings.map((b, i) => <Row key={b.id} title={b.service} detail={[`${formatDateShort(b.date)}, ${b.time}`, b.car, STATUS[b.status], `Code ${b.code}`].join(" \u00b7 ")} last={i === copy.bookings.length - 1} />)}
          </Pane>
        </View>
      ) : null}
      {cars.map(([id, car]) => (
        <View key={id} style={{ gap: 8 }}>
          <Kicker>{`Papers for ${car.car}`}</Kicker>
          <T role="caption" tone="tertiary">{`Saved copy from ${when(car.at)}`}</T>
          <Pane pad="gap">
            {car.rows.map((p, i) => <Row key={p.id} title={p.name} detail={p.expiresOn ? `Valid until ${formatDateShort(p.expiresOn)}` : "No expiry date"} last={i === car.rows.length - 1} />)}
          </Pane>
        </View>
      ))}
    </View>
  );
}

/** Inside a screen that could not load: this customer's own saved bookings, or nothing. */
export function SavedCopyPanel({ owner }: { owner: string }) {
  const [copy, setCopy] = useState<SavedCopy | null>(null);
  useEffect(() => {
    let alive = true;
    setCopy(null);
    void readSavedCopy().then((c) => { if (alive && c?.owner === owner && c.bookings.length) setCopy(c); });
    return () => { alive = false; };
  }, [owner]);
  return copy ? <SavedLists copy={copy} papers={false} /> : null;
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
    <Screen appBar="Saved on this phone">
      <T tone="secondary">{`No internet, so this is the last copy this phone kept. It updates by itself when you are back online. To reach us, call ${STUDIO_INFO.phone}.`}</T>
      <SavedLists copy={copy} />
    </Screen>
  );
}
