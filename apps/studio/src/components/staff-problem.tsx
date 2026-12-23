// Me: tell the office about a problem (a machine, a shortage, this app) and see their answer. Uses the same
// requests the office already works through, so nothing new has to be watched.
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { STAFF_PROBLEM_PREFIX, staffProblemText } from "@autodeck/core";
import { Button, TextInput, colors, typography } from "@autodeck/ui";
import { listenToAdminRequests, requestAdminApproval } from "../lib/admin-approval";
import { myProblems, type AdminRequestDoc } from "../lib/admin-approval-rules";
import { useLang } from "../lib/language";

export function StaffProblem({ uid, tenantId, studioId }: { uid: string; tenantId: string; studioId: string | null }) {
  const { t } = useLang();
  const [all, setAll] = useState<AdminRequestDoc[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!studioId) return undefined;
    return listenToAdminRequests(tenantId, studioId, setAll, () => setAll([]));
  }, [tenantId, studioId]);

  async function send() {
    if (busy) return;
    if (text.trim().length < 5) { setNote("Write what is wrong in a few words."); return; }
    setBusy(true); setNote(null);
    try {
      await requestAdminApproval({ targetType: "none", reason: `${STAFF_PROBLEM_PREFIX}${text.trim()}` });
      setText(""); setNote("Sent to the office.");
    } catch { setNote("That did not send. Try again."); }
    finally { setBusy(false); }
  }

  return (
    <View style={{ padding: 18, gap: 12 }}>
      <TextInput label="What is wrong?" value={text} onChangeText={setText} multiline maxLength={900} editable={!busy} />
      <Button label="Send to office" variant="secondary" loading={busy} onPress={() => void send()} />
      {note ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.textMuted }}>{t(note)}</Text> : null}
      {myProblems(all, uid).map((r) => (
        <View key={r.id} style={{ gap: 2 }}>
          <Text style={{ fontSize: 15, color: colors.textPrimary }}>{staffProblemText(r.reason)}</Text>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>{r.status === "pending" ? t("Waiting for the office") : r.responseNote?.trim() ? `Office: ${r.responseNote.trim()}` : t("Seen by the office")}</Text>
        </View>
      ))}
    </View>
  );
}
