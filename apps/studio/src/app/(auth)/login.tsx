import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { signInWithCustomToken } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import type { FirebaseError } from "firebase/app";
import { auth, functions } from "../../lib/firebase";
import { TextInput } from "@autodeck/ui";
import { AuthButton, AuthCard } from "@autodeck/ui/native";
import { LoginLive, SlideToSignIn } from "@autodeck/ui/web";
import { pinSignInProblem, readMobile } from "../../lib/pin-sign-in";

// Staff sign in with the mobile number and 4-digit PIN the owner set on the
// Admin Team page. The server checks the PIN and returns a sign-in token.
export default function StudioLoginScreen() {
  const router = useRouter();
  const [mobile, setMobile] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function handleSignIn() {
    const phone = readMobile(mobile);
    if (!phone) { setProblem("Enter your 10-digit mobile number."); return; }
    if (!/^\d{4}$/.test(pin)) { setProblem("Enter your 4-digit PIN."); return; }
    setLoading(true);
    setProblem(null);
    try {
      const r = await httpsCallable<{ phone: string; pin: string }, { token: string }>(functions, "staffPinSignIn")({ phone, pin });
      await signInWithCustomToken(auth, r.data.token);
      router.replace("/(tabs)");
      // Stay busy until this screen is replaced so login does not flash back.
      setTimeout(() => setLoading(false), 10000);
    } catch (e) {
      setProblem(pinSignInProblem(e as FirebaseError));
      setPin("");
      setLoading(false);
    }
  }

  const fields = (
    <View style={{ gap: 10 }}>
      <TextInput testID="studio-mobile" placeholder="Mobile number" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={16} editable={!loading} accessibilityLabel="Mobile number" />
      <TextInput testID="studio-pin" placeholder="4-digit PIN" value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 4))} keyboardType="number-pad" secureTextEntry maxLength={4} editable={!loading} accessibilityLabel="4-digit PIN" onSubmitEditing={() => void handleSignIn()} />
    </View>
  );

  if (Platform.OS === "web") {
    return (
      <LoginLive kicker="Floor team" line1="Ready for" line2="the floor" note="Use the mobile number and PIN the office gave you. Forgot your PIN? Ask the office to reset it."
        action={<>{problem ? <Text accessibilityRole="alert" style={{ color: "#B3261E", fontSize: 13, textAlign: "center", backgroundColor: "#FFFFFF", borderRadius: 12, padding: 10 }}>{problem}</Text> : null}{fields}<SlideToSignIn testID="studio-pin-sign-in" label="Slide to sign in" icon="arrow" busyLabel="Signing in" busy={loading} onGo={() => void handleSignIn()} /></>} />
    );
  }
  return (
    <AuthCard tone="light" car role="Staff" title="Bring the shine" copy="Sign in with the mobile number and PIN the office gave you." error={problem}>
      <>
        {fields}
        <AuthButton surface="light" label="Sign in" onPress={() => void handleSignIn()} busy={loading} />
      </>
    </AuthCard>
  );
}
