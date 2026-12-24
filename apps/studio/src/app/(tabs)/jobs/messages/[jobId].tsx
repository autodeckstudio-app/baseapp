// Floor chat with the customer of one car. Staff read the thread and send a short note; the customer gets a push.
// Quick replies fill the box so staff can edit them first. A customer who is not on the app gets a Call link instead.
import { useCallback, useRef, useState } from "react";
import { Linking, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { Button } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { Choice } from "../../../../components/NewCarFields";
import { Dock, FloorPage, Hall, HallWords, ListRow, Panel, Quiet, Section, TopBar, WIDE, field } from "../../../../components/floor-kit";
import { QUICK_REPLIES, chatErrorText, chatTime, getFloorThread, messageCustomerFromFloor, type JobThread } from "../../../../lib/job-messages";

export default function JobMessagesScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const wide = useWindowDimensions().width >= WIDE;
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

  const name = thread?.customerFirstName ?? "";
  const writer = thread?.onApp ? (
    <View style={{ gap: 8 }}>
      {error ? <Text accessibilityRole="alert" style={{ fontSize: 13, fontWeight: "600", color: floor.late }}>{error}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
        <TextInput accessibilityLabel="Message" value={text} onChangeText={setText} maxLength={500} multiline numberOfLines={text.length > 34 ? 3 : 1} placeholder={`Write to ${name}`} placeholderTextColor={floor.soft}
          style={{ ...field, flex: 1, minWidth: 0, ...({ outlineStyle: "none", resize: "none" } as object) }} />
        <Button label="Send" loading={sending} disabled={sending || text.trim().length < 2} onPress={() => void send()} />
      </View>
    </View>
  ) : null;

  return (
    <View style={{ flex: 1 }}>
      <FloorPage label="Messages" docked hall={(
        <Hall low>
          <TopBar onBack={() => (router.canGoBack() ? router.back() : router.replace(`/(tabs)/jobs/${jobId}`))} />
          <HallWords title={name || "Messages"} sub={thread ? thread.onApp ? "Reads this in the AutoDeck app" : "Not on the app yet" : undefined} />
        </Hall>
      )}>
        {!thread && !error ? <Quiet>Loading</Quiet> : null}
        {!thread && error ? <Panel><ListRow title="Messages did not load" sub={error} end="Try again" onPress={() => void load()} /></Panel> : null}
        {thread?.messages.length ? (
          <View style={{ gap: 12 }}>
            {thread.messages.map((m) => {
              const mine = m.from === "office";
              return (
                <View key={m.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "84%", gap: 3 }}>
                  <View style={{ backgroundColor: mine ? floor.ink : floor.card, borderRadius: 18, ...(mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 }), paddingVertical: 10, paddingHorizontal: 14, borderWidth: mine ? 0 : 1, borderColor: floor.panelEdge }}>
                    <Text style={{ fontSize: 14, lineHeight: 21, color: mine ? floor.onInk : floor.ink }}>{m.text}</Text>
                  </View>
                  <Text style={{ fontSize: 12, color: floor.soft, textAlign: mine ? "right" : "left" }}>{chatTime(m.createdAt)}</Text>
                </View>
              );
            })}
          </View>
        ) : thread?.onApp ? <Quiet>{`Nothing yet. What you write reaches ${name} in the app.`}</Quiet> : null}
        {thread?.onApp ? (
          <Section title="Quick replies">
            <View style={{ gap: 8 }}>{QUICK_REPLIES.map((q) => <Choice key={q} label={q.split(".")[0]!} spoken={`Use: ${q}`} on={text === q} onPress={() => setText(q)} />)}</View>
          </Section>
        ) : null}
        {thread && !thread.onApp ? <Quiet>{`${name} is not on the app yet, so a message will not reach them.`}</Quiet> : null}
        {call ? <Panel><ListRow title={`Call ${name}`} label={`Call ${name}`} end="Call" onPress={call} /></Panel> : null}
        {wide ? writer : null}
      </FloorPage>
      {!wide && writer ? <Dock>{writer}</Dock> : null}
    </View>
  );
}
