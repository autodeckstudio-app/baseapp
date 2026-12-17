// Floor chat with the customer of one car. Staff read the thread and send a short note; the customer gets a push.
// Quick replies fill the box so staff can edit them first. A customer who is not on the app gets a Call link instead.
import { useCallback, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { Button, EmptyState, TextInput, colors, radius, spacing, typography } from "@autodeck/ui";
import { QUICK_REPLIES, chatErrorText, chatTime, getFloorThread, messageCustomerFromFloor, type JobThread } from "../../../../lib/job-messages";

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ minHeight: 44, minWidth: 44, justifyContent: "center" }}>
      <Text numberOfLines={1} style={{ ...typography.bodyMedium, color: colors.accent }}>{label}</Text>
    </Pressable>
  );
}

export default function JobMessagesScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const navigation = useNavigation();
  const [thread, setThread] = useState<JobThread | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  const load = useCallback(async () => {
    if (!jobId) return;
    try {
      const t = await getFloorThread(jobId);
      setThread(t);
      setError("");
      navigation.setOptions({ title: `Message ${t.customerFirstName}` });
    } catch (err) {
      setError(chatErrorText(err));
    }
  }, [jobId, navigation]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function send() {
    if (lock.current || !jobId || text.trim().length < 2) return;
    lock.current = true; setSending(true); setError("");
    try {
      await messageCustomerFromFloor(jobId, text);
      setText("");
      await load();
    } catch (err) {
      setError(chatErrorText(err));
    } finally {
      lock.current = false; setSending(false);
    }
  }

  const call = thread?.phone ? () => void Linking.openURL(`tel:${thread.phone}`) : null;

  return (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130, width: "100%", maxWidth: 720, alignSelf: "center", gap: spacing.md }}>
      {!thread && !error ? <Text style={{ ...typography.body, color: colors.textMuted }}>Loading messages…</Text> : null}
      {thread && thread.messages.length === 0 ? <EmptyState title="No messages yet" message={`Anything you send here reaches ${thread.customerFirstName} on the AutoDeck app.`} /> : null}
      {thread?.messages.map((m) => {
        const mine = m.from === "office";
        return (
          <View key={m.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "85%" }}>
            <View style={{ backgroundColor: mine ? colors.textPrimary : colors.surface, borderRadius: radius.lg, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderWidth: mine ? 0 : 1, borderColor: colors.border }}>
              <Text style={{ ...typography.body, color: mine ? colors.background : colors.textPrimary }}>{m.text}</Text>
            </View>
            <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: 2, textAlign: mine ? "right" : "left" }}>
              {mine ? "AutoDeck" : thread.customerFirstName} · {chatTime(m.createdAt)}
            </Text>
          </View>
        );
      })}

      {error ? <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.error }}>{error}</Text> : null}

      {thread && !thread.onApp ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ ...typography.body, color: colors.textPrimary }}>{thread.customerFirstName} is not on the app yet, so a message will not reach them.</Text>
          {call ? <TextLink label={`Call ${thread.customerFirstName}`} onPress={call} /> : null}
        </View>
      ) : thread ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            {QUICK_REPLIES.map((q) => (
              <Pressable key={q} accessibilityRole="button" accessibilityLabel={`Use: ${q}`} onPress={() => setText(q)}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
                <Text numberOfLines={1} style={{ ...typography.caption, color: colors.textPrimary }}>{q.split(".")[0]}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput label="Message" value={text} onChangeText={setText} maxLength={500} multiline placeholder={`Write to ${thread.customerFirstName}`} />
          <Button label={sending ? "Sending…" : "Send"} loading={sending} disabled={sending || text.trim().length < 2} onPress={() => void send()} />
          {call ? <TextLink label={`Call ${thread.customerFirstName} instead`} onPress={call} /> : null}
        </View>
      ) : null}
    </ScrollView>
  );
}
