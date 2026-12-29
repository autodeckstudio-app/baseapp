// Asked once, before anything else, of a customer we have no mobile for (owner, 29 Dec 2026): without it nobody can call
// or WhatsApp them. If saving fails they may go on, so a weak network never keeps anyone from their car.
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { mobileNumber } from "@autodeck/core";
import { space } from "@autodeck/ui/theme";
import { saveMyMobile, signOut } from "../lib/auth-service";
import { Ambient, Button, Field, Kicker, Pane, T } from "./kit";

export const MOBILE_WHY = "We call or WhatsApp you here about your car.";
export const MOBILE_WRONG = "Enter a 10 digit mobile number.";

export function MobileStep({ customerDocId, email, onDone }: { customerDocId: string; email: string | null; onDone: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [failed, setFailed] = useState(false);
  async function save() {
    const phone = mobileNumber(typed);
    setWrong(!phone);
    if (!phone || busy) return;
    setBusy(true);
    setFailed(false);
    try { await saveMyMobile(customerDocId, phone); onDone(); } catch { setFailed(true); setBusy(false); }
  }
  return (
    <Ambient>
      <KeyboardAvoidingView style={{ flex: 1, width: "100%", maxWidth: 480, alignSelf: "center", padding: space.inset }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 24 }} keyboardShouldPersistTaps="handled">
          <Pane pad="inset"><View style={{ gap: 24 }}>
            <View style={{ gap: space.line }}>
              <Kicker tone="accent">One step</Kicker>
              <T role="title" style={{ fontSize: 22, lineHeight: 28 }}>Your mobile number</T>
              <T tone="secondary">{MOBILE_WHY}</T>
            </View>
            <Field label="Mobile number" value={typed} onChangeText={(v) => { setTyped(v); setWrong(false); }} keyboardType="phone-pad" maxLength={20} autoFocus error={wrong ? MOBILE_WRONG : undefined} />
            {failed ? <T role="caption" tone="danger">We could not save it. Check your internet and try again.</T> : null}
            <View style={{ gap: space.breath }}>
              <Button label="Save" busy={busy} onPress={() => void save()} testID="mobile-save" />
              {failed ? <Button kind="quiet" label="Continue for now" onPress={onDone} /> : null}
            </View>
            {email ? <View style={{ gap: space.line }}>
              <T role="caption" tone="secondary">{`Signed in as ${email}`}</T>
              <Button kind="quiet" label="Use another account" onPress={() => void signOut()} />
            </View> : null}
          </View></Pane>
        </ScrollView>
      </KeyboardAvoidingView>
    </Ambient>
  );
}
