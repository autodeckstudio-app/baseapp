import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { isPayLaterRequest, jobDuePaise, mayGoHomeUnpaid, PAY_LATER_PREFIX, type ServiceJob } from "@autodeck/core";
import { colors, spacing, radius, typography, Button, formatPaise } from "@autodeck/ui";
import { requestsForTarget, type AdminRequestDoc } from "../lib/admin-approval-rules";
import { listenToAdminRequests, requestAdminApproval } from "../lib/admin-approval";

/** The car is ready but not paid for. Staff collect the money, or ask the office to let the customer pay later. */
export function PayLaterAsk({ job }: { job: ServiceJob }) {
  const [all, setAll] = useState<AdminRequestDoc[]>([]);
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => listenToAdminRequests(job.tenantId, job.studioId, setAll, () => setAll([])), [job.tenantId, job.studioId]);
  const last = requestsForTarget(all, "job", job.id).find(isPayLaterRequest);
  const due = jobDuePaise(job);
  const amount = job.visitId || !due ? "the money" : formatPaise(due);
  const line = { ...typography.body, color: colors.textPrimary };
  if (mayGoHomeUnpaid(job)) return <Text style={{ ...line, marginBottom: spacing.md }}>{`The customer pays later. Hand over the car. The office will collect ${amount}.`}</Text>;
  async function send() {
    if (busy) return;
    setBusy(true); setFailed(false);
    try { await requestAdminApproval({ targetType: "job", targetId: job.id, reason: PAY_LATER_PREFIX + why.trim() }); setOpen(false); setWhy(""); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return (
    <View style={{ gap: spacing.sm, marginBottom: spacing.md }}>
      <Text style={line}>{`Collect ${amount} before you hand over the car.`}</Text>
      {last?.status === "pending" ? <Text style={{ ...typography.body, color: colors.textSecondary }}>You asked the office if the customer can pay later. Wait for their answer.</Text> : (
        <>
          {last?.status === "rejected" ? <Text style={{ ...typography.body, color: colors.textSecondary }}>{`The office said no to paying later.${last.responseNote?.trim() ? ` ${last.responseNote.trim()}` : ""}`}</Text> : null}
          {open ? (
            <>
              <TextInput value={why} onChangeText={setWhy} editable={!busy} maxLength={200} accessibilityLabel="When will the customer pay?" placeholder="When will the customer pay?" placeholderTextColor={colors.textMuted} style={{ ...typography.body, color: colors.textPrimary, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, minHeight: 48 }} />
              {failed ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.error }}>That did not send. Try again.</Text> : null}
              <Button label="Ask the office" size="md" loading={busy} disabled={busy || why.trim().length < 3} onPress={() => void send()} />
              <Button label="Go back" size="md" variant="secondary" disabled={busy} onPress={() => setOpen(false)} />
            </>
          ) : <Button label="Customer pays later" size="md" variant="secondary" onPress={() => setOpen(true)} />}
        </>
      )}
    </View>
  );
}
