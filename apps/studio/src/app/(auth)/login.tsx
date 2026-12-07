import { useEffect, useState } from "react";
import { Alert, Platform, Text } from "react-native";
import { useRouter } from "expo-router";
import { GoogleAuthProvider, getRedirectResult, signInWithEmailAndPassword, signInWithPopup, signInWithRedirect } from "firebase/auth";
import type { FirebaseError } from "firebase/app";
import { auth } from "../../lib/firebase";
import { TextInput } from "@autodeck/ui";
import { AuthButton, AuthCard } from "@autodeck/ui/native";
import { LoginIntro, LoginShowcase } from "@autodeck/ui/web";

export default function StudioLoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Coming back from a full-page Google redirect (used on iPhone Safari): pick up the result or show why it failed.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    getRedirectResult(auth).then((r) => { if (r) router.replace("/(tabs)"); }).catch((e) => setProblem(`Sign in did not finish (${(e as FirebaseError).code ?? "unknown"}).`));
  }, [router]);

  async function handleGoogle() {
    setLoading(true);
    setProblem(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithPopup(auth, provider);
      router.replace("/(tabs)");
      // Stay busy until this screen is replaced so login does not flash back;
      // the timer releases the button if navigation never happens.
      setTimeout(() => setLoading(false), 10000);
      return;
    } catch (e) {
      const code = (e as FirebaseError).code ?? "";
      if (/popup-closed|cancelled-popup/.test(code)) {
        // Person closed the window: nothing to report.
      } else if (/popup-blocked|operation-not-supported|web-storage-unsupported|internal-error|argument-error/.test(code)) {
        // Popups are blocked on some phones and in-app browsers: use a full-page redirect.
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (e2) {
          setProblem(`Could not open Google sign in (${(e2 as FirebaseError).code ?? "unknown"}). Try Chrome, or open the link in your browser app.`);
        }
      } else {
        setProblem(`Could not sign in with Google (${code || "unknown"}).`);
      }
    }
    setLoading(false);
  }

  async function handleLogin() {
    if (!email.trim() || !password) return;
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      router.replace("/(tabs)");
    } catch (err) {
      const firebaseErr = err as FirebaseError;
      Alert.alert("Sign in failed", firebaseErr.message ?? "Unknown error.");
    } finally {
      setLoading(false);
    }
  }

  if (Platform.OS === "web") {
    return (
      <LoginShowcase topRight={<Text style={{ color: "#625D70", fontSize: 14, fontWeight: "700" }}>Staff</Text>} title="Bring the shine">
        <LoginIntro />
        <AuthButton surface="light" accent label="Continue with Google" onPress={() => void handleGoogle()} busy={loading} />
        {problem ? <Text accessibilityRole="alert" style={{ color: "#B3261E", fontSize: 13, textAlign: "center" }}>{problem}</Text> : null}
        <Text style={{ color: "#4A4655", fontSize: 14, fontWeight: "700", textAlign: "center" }}>Google sign-in only</Text>
      </LoginShowcase>
    );
  }
  return (
    <AuthCard tone="light" car role="Staff" title="Bring the shine" copy="Today's cars, walk-ins and bays, for the studio team." error={problem}>
      {(
        <>
          <TextInput placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} editable={!loading} />
          <TextInput placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry editable={!loading} />
          <AuthButton surface="light" label="Sign In" onPress={() => void handleLogin()} busy={loading} />
        </>
      )}
    </AuthCard>
  );
}
