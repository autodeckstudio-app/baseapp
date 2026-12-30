// Garage inspection on the job page (plan step 5, 11 Dec 2026): the car's quote lives on its quote record.
// Staff write it here, the office sends it, and once the customer has answered staff mark the car collected.
// The customer books the work as a new slot from Quotes, so this inspection visit closes with no charge.
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { httpsCallable } from "firebase/functions";
import { Button, colors, spacing, typography } from "@autodeck/ui";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { closedByOffice, type QuoteCommand } from "@autodeck/core";
import { functions } from "../lib/firebase";
import { cancelWalkinJob } from "../lib/studio-service";
import { QuoteJourneyPanel, type StudioQuoteRow } from "./QuoteJourneyPanel";

/** The customer has answered (or booked the work), so the inspected car can leave. */
export const INSPECTION_DONE_PHASES = new Set(["accepted", "declined", "visit_booked"]);
export const INSPECTION_COLLECTED_REASON = "Inspection done. Car collected.";

const operationId = () => `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export function InspectionQuote({ quoteId, jobId, onCollected }: { quoteId: string; jobId: string; onCollected?: () => void }) {
  const [quote, setQuote] = useState<StudioQuoteRow | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  const load = useCallback(async () => {
    try {
      const r = await httpsCallable<{ id: string }, StudioQuoteRow>(functions, "getServiceQuote")({ id: quoteId });
      if (live.current) { setQuote(r.data); setError(""); }
    } catch (e) {
      if (live.current) setError((readableErrorMessage(e instanceof Error ? e.message : undefined, "Could not load this car's quote. Open the job again to retry.") ?? "Could not load this car's quote. Open the job again to retry."));
    }
  }, [quoteId]);
  useEffect(() => { void load(); }, [load]);

  async function command(c: QuoteCommand) {
    if (!quote || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await httpsCallable<unknown, StudioQuoteRow>(functions, "updateServiceQuote")({ id: quote.id, operationId: operationId(), expectedVersion: quote.version, command: c });
      if (live.current) setQuote(r.data);
    } catch (e) {
      if (live.current) { setError((readableErrorMessage(e instanceof Error ? e.message : undefined, "That did not save. Refresh and try again.") ?? "That did not save. Refresh and try again.")); void load(); }
    } finally {
      if (live.current) setBusy(false);
    }
  }

  async function collected() {
    setBusy(true);
    setError("");
    try {
      await cancelWalkinJob(jobId, INSPECTION_COLLECTED_REASON);
      setConfirm(false);
      onCollected?.();
    } catch (e) {
      if (live.current) setError((readableErrorMessage(e instanceof Error ? e.message : undefined, "Could not close the inspection. Try again.") ?? "Could not close the inspection. Try again."));
    } finally {
      if (live.current) setBusy(false);
    }
  }

  if (!quote) return error ? <Text style={{ ...typography.body, color: colors.error }}>{error}</Text> : <Text style={{ ...typography.body, color: colors.textMuted }}>Loading the quote</Text>;
  const done = INSPECTION_DONE_PHASES.has(quote.phase);
  return (
    <View style={{ gap: spacing.lg }}>
      <QuoteJourneyPanel quote={quote} busy={busy} onCommand={(c) => void command(c)} />
      {error ? <Text style={{ ...typography.body, color: colors.error }}>{error}</Text> : null}
      {done ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={{ ...typography.body, color: colors.textSecondary }}>
            {closedByOffice(quote) ? "We said no to this one, and the customer is told. There is no charge." : quote.phase === "declined" ? "The customer said no. No work was done, so there is no charge." : "The customer said yes and books the work as a new visit."} Mark the car collected when it leaves.
          </Text>
          {confirm ? (
            <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
              <Button label="Yes, car collected" loading={busy} onPress={() => void collected()} />
              <Button variant="secondary" label="Not yet" disabled={busy} onPress={() => setConfirm(false)} />
            </View>
          ) : (
            <Button variant="secondary" label="Car collected" disabled={busy} onPress={() => setConfirm(true)} />
          )}
        </View>
      ) : null}
    </View>
  );
}
