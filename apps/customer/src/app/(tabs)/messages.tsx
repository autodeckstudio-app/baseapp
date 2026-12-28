// Write to the studio office in the app. Replies come back here and as an alert.
import { useCallback, useEffect, useState } from "react";
import { Platform, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { stage } from "@autodeck/ui/tokens";
import { useAuth } from "../../hooks/useAuth";
import { useForegroundRefresh } from "../../hooks/useForegroundRefresh";
import { PROBLEM_KINDS, problemRoom, problemText, type ProblemKind } from "../../lib/problem-report";
import { getMyMessages, messageReady, sendOfficeMessage, type ThreadMessage } from "../../lib/message-service";
import { TickBox } from "../../ui/choices";
import { DockBar, DockButton, DOCK_ROOM } from "../../ui/Dock";
import { panelBox, Section } from "../../ui/floor";
import { ObjectHeader } from "../../ui/ObjectHeader";
import { Loading, Notice, Screen, T } from "../../ui/kit";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default function MessagesScreen() {
  const auth = useAuth();
  const router = useRouter();
  const owner = auth.status === "ready" ? auth.user.uid : null;
  const [thread, setThread] = useState<ThreadMessage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Opened from a visit or a bill with "Report a problem": what it is about goes along with the message.
  const { about } = useLocalSearchParams<{ about?: string }>();
  const [kind, setKind] = useState<ProblemKind>(PROBLEM_KINDS[0]);
  useEffect(() => { setKind(PROBLEM_KINDS[0]); setNote(null); }, [about]);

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
    try { await sendOfficeMessage(about ? problemText(about, kind, text) : text); setText(""); if (about) router.setParams({ about: "" }); setNote("Sent. The office will reply here."); load(); }
    catch { setNote("Not sent. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  const label = about ? "What happened?" : "Your message";
  const compose = <DockBar testID="message-box">
    <T role="caption" tone="secondary">{note ?? "Please do not send card or bank details here."}</T>
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
      <TextInput accessibilityLabel={label} value={text} onChangeText={setText} multiline numberOfLines={1} maxLength={about ? problemRoom(about, kind) : 500} placeholder={about ? "There is a mark on the bonnet" : "Write a message"} placeholderTextColor={stage.soft}
        style={{ flex: 1, minWidth: 0, minHeight: 44, maxHeight: 120, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 16, borderWidth: 1, borderColor: stage.fieldEdge, backgroundColor: stage.field, color: stage.ink, fontSize: 16, lineHeight: 21, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) }} />
      <DockButton label="Send" busy={busy} disabled={!messageReady(text)} onPress={() => void send()} />
    </View>
  </DockBar>;

  return (
    <Screen header={<ObjectHeader object="bell" title={about ? "Report a problem" : "Messages"} sub={about ? `About ${about}` : "The office replies here"} />} bottomClearance={DOCK_ROOM + 40} dock={compose}>
      {about ? <Section name="What is wrong?">
        <View accessibilityRole="radiogroup" accessibilityLabel="What is wrong" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {PROBLEM_KINDS.map((k) => <TickBox key={k} one label={k} on={kind === k} onPress={() => setKind(k)}><Text style={{ fontSize: 14, lineHeight: 19, fontWeight: "500", color: stage.ink }}>{k}</Text></TickBox>)}
        </View>
      </Section> : null}
      {failed ? <Notice title="Messages could not load" body="Your messages are safe. Come back to try again." /> : null}
      {thread === null ? <Loading inside label="Loading messages" /> : thread.length === 0 && !failed && !about ? <T tone="secondary">No messages yet. Ask anything about your car or visit.</T> : (
        <View style={{ gap: 8 }}>
          {thread.map((m, i) => {
            const mine = m.from === "customer", d = day(m.createdAt), first = i === 0 || day(thread[i - 1]?.createdAt ?? "") !== d;
            return <View key={m.id} style={{ gap: 8 }}>
              {first ? <Text style={{ textAlign: "center", fontSize: 12, lineHeight: 16, color: stage.soft }}>{d}</Text> : null}
              <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%", gap: 3 }}>
                <View style={{ ...panelBox, paddingVertical: 9, paddingHorizontal: 13, borderRadius: 18, ...(mine ? { backgroundColor: stage.ink } : {}) }}>
                  <Text selectable style={{ fontSize: 14, lineHeight: 20, color: mine ? stage.onNight : stage.ink }}>{m.text}</Text>
                </View>
                <Text style={{ fontSize: 11, lineHeight: 14, color: stage.soft, textAlign: mine ? "right" : "left", paddingHorizontal: 6 }}>{`${mine ? "You" : "AutoDeck"}, ${time(m.createdAt)}`}</Text>
              </View>
            </View>;
          })}
        </View>
      )}
    </Screen>
  );
}
