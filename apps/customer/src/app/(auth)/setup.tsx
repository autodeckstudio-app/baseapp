import { LegalLinks } from "../../ui/LegalLinks";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import {useExperienceTheme} from "@autodeck/ui/native";
import { space } from "@autodeck/ui/theme";
import { setupCustomerProfile, setupCustomerId, refreshAuthToken, auth, rememberMyCustomerDocId, type SetupResult } from "../../lib/auth-service";
import { Ambient, Button, Kicker, Loading, Pane, T } from "../../ui/kit";
import { homeOrGiftRedeem } from "../../lib/gift-link";
import { consumeAuthReturn } from "../../lib/auth-return";

const FAILED = "We couldn't finish setting up your account. Please try again in a moment.";
/** What the server wrote for the customer, such as an account under another Google email. */
const reasonOf = (e: unknown): string => {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  return code === "functions/failed-precondition" && message ? message : FAILED;
};

export default function SetupScreen() {
  // Google gives us a name; the customer can correct it.
  const [name, setName] = useState(auth.currentUser?.displayName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // First we look for the record the team made at the counter. Only someone new is asked for a name.
  const [step, setStep] = useState<"looking" | "back" | "name">("looking");
  const [known, setKnown] = useState("");
  const looked = useRef(false);
  const router = useRouter();
  const {colors,name:appearance}=useExperienceTheme();

  async function enter() {
    // Force-refresh token to receive custom claims (role, tenantId)
    await refreshAuthToken();
    // A first-time customer who came from a link (an invoice, a booking) goes back to it after setup.
    router.replace(consumeAuthReturn() ?? homeOrGiftRedeem("/(tabs)"));
  }
  async function remember(res: SetupResult) {
    const id = setupCustomerId(res);
    if (id) await rememberMyCustomerDocId(id);
    return id;
  }

  useEffect(() => {
    if (looked.current) return;
    looked.current = true;
    void (async () => {
      try {
        const res = await setupCustomerProfile({ onlyKnown: true });
        if (!(await remember(res))) return setStep("name");
        if (!res.welcomeBack) return await enter();
        setKnown(typeof res.customer?.["name"] === "string" ? res.customer["name"].trim().split(/\s+/)[0] ?? "" : "");
        setStep("back");
      } catch (e) {
        const reason = reasonOf(e);
        if (reason !== FAILED) setError(reason);
        setStep("name");
      }
    })();
  }, []);

  async function handle(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await work(); } catch (e) { setError(reasonOf(e)); } finally { setBusy(false); }
  }
  async function handleSetup() {
    if (name.trim().length < 2) {
      setError("Enter your name (at least 2 characters).");
      return;
    }
    await handle(async () => { await remember(await setupCustomerProfile({ name: name.trim() })); await enter(); });
  }

  if (step === "looking") return <Loading label="Finding your account" />;
  return (
    <Ambient>
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: "center", width: "100%", maxWidth: 480, alignSelf: "center", padding: space.inset, gap: space.inset }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView style={{width:"100%"}} contentContainerStyle={{flexGrow:1,justifyContent:"center",gap:24,paddingVertical:24}} keyboardShouldPersistTaps="handled"><Pane pad="inset"><View style={{gap:24}}><View style={{ gap: space.line }}>
          <Kicker tone="accent">{step === "back" ? "Your account already exists" : "One step"}</Kicker>
          <T role="title" style={{fontSize:22,lineHeight:28}}>{step === "back" ? `Welcome back${known ? `, ${known}` : ""}` : "What should we call you?"}</T>
          <T tone="secondary">{step === "back" ? "The studio saved your details on your visit. Your cars and past visits are here." : "The studio team sees this name on your bookings."}</T>
        </View>
        {step === "back" ? null : <TextInput
          accessibilityLabel="Your name"
          placeholderTextColor={colors.textTertiary}
          style={{minHeight:52,paddingHorizontal:16,paddingVertical:14,borderRadius:18,borderWidth:1,borderColor:colors.borderSubtle,color:colors.textPrimary,fontSize:14,backgroundColor:appearance==="light"?"#F5F8FC":"#233246"}}
          placeholder="Your name"
          autoCapitalize="words"
          maxLength={100}
          value={name}
          onChangeText={setName}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => void handleSetup()}
        />}
        {error ? <T role="caption" tone="danger">{error}</T> : null}
        <Button label="Continue" onPress={() => void (step === "back" ? handle(enter) : handleSetup())} busy={busy} testID="setup-continue" />
        </View></Pane><LegalLinks /></ScrollView>
      </KeyboardAvoidingView>
    </Ambient>
  );
}
