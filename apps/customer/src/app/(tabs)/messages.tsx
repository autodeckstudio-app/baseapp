import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { useAuth } from "../../hooks/useAuth";
import { useForegroundRefresh } from "../../hooks/useForegroundRefresh";
import { Button, Field, Loading, Notice, PageHeader, Pane, Screen, T } from "../../ui/kit";
import { getMyMessages, messageReady, sendOfficeMessage, type ThreadMessage } from "../../lib/message-service";

// Write to the studio office in the app. Replies come back here and as an alert.
export default function MessagesScreen() {
  const auth = useAuth();
  const { colors } = useExperienceTheme();
  const owner = auth.status === "ready" ? auth.user.uid : null;
  const [thread, setThread] = useState<ThreadMessage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!owner) return;
    setFailed(false);
    void getMyMessages().then(setThread).catch(() => { setFailed(true); setThread((t) => t ?? []); });
  }, [owner]);
  useEffect(() => { load(); }, [load]);
  useForegroundRefresh(load, owner);

  async function send() {
    if (!messageReady(text) || busy) return;
    setBusy(true); setNote(null);
    try { await sendOfficeMessage(text); setText(""); setNote("Sent. The office will reply here."); load(); }
    catch { setNote("Not sent. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <Screen appBar="Messages" header={<PageHeader title="Messages" sub="Write to the studio office. They reply here." />}>
      {failed ? <Notice title="Messages could not load" body="Your messages are safe. Pull down or come back to try again." /> : null}
      {thread === null ? <Loading label="Loading messages" /> : thread.length === 0 && !failed ? <T role="caption" tone="secondary">No messages yet. Ask anything about your car or visit.</T> : (
        <View style={{ gap: 8 }}>
          {thread.map((m) => (
            <View key={m.id} style={{ alignSelf: m.from === "customer" ? "flex-end" : "flex-start", maxWidth: "85%", paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: m.from === "customer" ? "rgba(236,134,56,0.18)" : colors.surface }}>
              <T>{m.text}</T>
              <T role="caption" tone="tertiary">{m.from === "office" ? "AutoDeck" : "You"} · {when(m.createdAt)}</T>
            </View>
          ))}
        </View>
      )}
      <Pane pad="gap">
        <Field label="Your message" value={text} onChangeText={setText} multiline maxLength={500} placeholder="For example: Can I collect the car at 6 pm?" />
        <T role="caption" tone="secondary">Please do not send card or bank details here.</T>
        {note ? <T role="caption" tone="secondary">{note}</T> : null}
        <Button label="Send" busy={busy} disabled={busy || !messageReady(text)} onPress={() => void send()} />
      </Pane>
    </Screen>
  );
}
