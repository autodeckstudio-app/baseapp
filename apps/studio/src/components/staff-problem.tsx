// Me: tell the office about a problem (a machine, a shortage, this app) and see their answer. Uses the same
// requests the office already works through, so nothing new has to be watched.
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { STAFF_PROBLEM_PREFIX, staffProblemText } from "@autodeck/core";
import { Button, TextInput, colors, typography } from "@autodeck/ui";
import { listenToAdminRequests, requestAdminApproval } from "../lib/admin-approval";
import { myProblems, type AdminRequestDoc } from "../lib/admin-approval-rules";
import { useLang } from "../lib/language";
import { ListRow, Panel } from "./floor-kit";

export function StaffProblem({ uid, tenantId, studioId, start = "" }: { uid: string; tenantId: string; studioId: string | null; start?: string }) {
  const { t } = useLang();
  const [all, setAll] = useState<AdminRequestDoc[]>([]);
  const [text, setText] = useState(start);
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

  const mine = myProblems(all, uid);
  return (
    <View style={{ gap: 14 }}>
      <TextInput label="What is wrong?" value={text} onChangeText={setText} multiline maxLength={900} editable={!busy} />
      <Button label="Send to office" loading={busy} onPress={() => void send()} />
      {note ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.textMuted }}>{t(note)}</Text> : null}
      {mine.length ? <Panel>{mine.map((r) => <ListRow key={r.id} title={staffProblemText(r.reason)} sub={r.status === "pending" ? t("Waiting for the office") : r.responseNote?.trim() ? `Office: ${r.responseNote.trim()}` : t("Seen by the office")} />)}</Panel> : null}
    </View>
  );
}
