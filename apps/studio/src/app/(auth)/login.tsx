import { useCallback, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { useRouter } from "expo-router";
import { signInWithCustomToken } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import type { FirebaseError } from "firebase/app";
import { auth, functions } from "../../lib/firebase";
import { TextInput } from "@autodeck/ui";
import { AuthButton, AuthCard } from "@autodeck/ui/native";
import { KeyPad, PlateScene, reducedMotion } from "@autodeck/ui/web";
import { forgetPerson, lastPerson, rememberPhone } from "../../lib/last-person";
import { pinSignInProblem, readMobile } from "../../lib/pin-sign-in";

const LIGHTS_MS = 420;
const ASK_OFFICE = "Ask the office for a new PIN";

// Staff sign in with the mobile number and 4-digit PIN the owner set on the
// Admin Team page. The server checks the PIN and returns a sign-in token.
async function checkPin(phone: string, pin: string): Promise<string> {
  const r = await httpsCallable<{ phone: string; pin: string }, { token: string }>(functions, "staffPinSignIn")({ phone, pin });
  return r.data.token;
}

/** Web: the PIN fills a number plate, and the headlights come on when the server says it is right.
 * The phone remembers who used it last, so most days it is four taps. */
function PlateLogin() {
  const router = useRouter();
  const [person, setPerson] = useState(lastPerson);
  const [mobile, setMobile] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [lit, setLit] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const sending = useRef(false);
  const typed = useRef("");
  const digits = useRef("");

  const takeMobile = useCallback((raw: string) => {
    const v = raw.replace(/[^\d+]/g, "").slice(0, 14);
    digits.current = v;
    setMobile(v);
    const phone = readMobile(v);
    const full = v.replace(/\D/g, "").length >= 10;
    setProblem(full && !phone && !/^(\+?91|0)/.test(v) ? "Enter your 10-digit mobile number." : null);
    if (phone) { typed.current = ""; setPin(""); setPerson({ phone, name: "" }); }
  }, []);

  const send = useCallback(async (phone: string, code: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setNote("Checking");
    const again = (e: unknown) => {
      setProblem(pinSignInProblem(e as FirebaseError));
      setNote(null); setLit(false); setWrong(true);
      typed.current = ""; setPin("");
      sending.current = false; setBusy(false);
    };
    try {
      const token = await checkPin(phone, code);
      rememberPhone(phone);
      setNote("Welcome in");
      setLit(true);
      if (!reducedMotion()) await new Promise((ok) => setTimeout(ok, LIGHTS_MS));
      await signInWithCustomToken(auth, token);
      router.replace("/(tabs)");
      // Stay busy until this screen is replaced so login does not flash back.
      setTimeout(() => { sending.current = false; setBusy(false); }, 10000);
    } catch (e) { again(e); }
  }, [router]);

  const onDigit = useCallback((d: string) => {
    if (!person) { takeMobile(digits.current + d); return; }
    if (typed.current.length >= 4) return;
    typed.current += d;
    setPin(typed.current); setProblem(null); setNote(null); setWrong(false);
    if (typed.current.length === 4) void send(person.phone, typed.current);
  }, [person, send, takeMobile]);
  const onBack = useCallback(() => {
    if (!person) { takeMobile(digits.current.slice(0, -1)); return; }
    typed.current = typed.current.slice(0, -1); setPin(typed.current);
  }, [person, takeMobile]);
  const onClear = useCallback(() => {
    if (!person) { takeMobile(""); return; }
    typed.current = ""; setPin(""); setProblem(null); setNote(null);
  }, [person, takeMobile]);
  const notMe = () => { forgetPerson(); setPerson(null); takeMobile(""); typed.current = ""; setPin(""); setNote(null); setProblem(null); };

  return (
    <PlateScene filled={pin.length} lit={lit} wrong={wrong}>
      <h1>{person ? (person.name ? `Hello, ${person.name}` : "Hello") : "Your mobile number"}</h1>
      {person ? (
        <div className={"si-line" + (problem ? " si-bad" : "")}>
          <span role={problem ? "alert" : "status"} data-testid="studio-pin">{problem ?? note ?? (person.name ? "Your 4-digit PIN" : `PIN for ${person.phone}`)}</span>
          {busy || problem ? null : <button type="button" className="si-link" onClick={notMe}>Not me</button>}
        </div>
      ) : (
        <>
          <input className="si-mobile" data-testid="studio-mobile" aria-label="Mobile number" placeholder="10 digits" type="tel" inputMode="none" autoComplete="tel" value={mobile} onChange={(e) => takeMobile((e.target as unknown as { value: string }).value)} />
          {problem ? <div className="si-line si-bad" role="alert">{problem}</div> : null}
        </>
      )}
      <KeyPad onDigit={onDigit} onBack={onBack} onClear={onClear} disabled={busy} {...(person ? { onForgot: () => { setProblem(null); setNote(ASK_OFFICE); } } : {})} />
    </PlateScene>
  );
}

/** Native builds (not released yet) use the plain card. */
function CardLogin() {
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
      await signInWithCustomToken(auth, await checkPin(phone, pin));
      router.replace("/(tabs)");
    } catch (e) {
      setProblem(pinSignInProblem(e as FirebaseError));
      setPin("");
    } finally { setLoading(false); }
  }
  return (
    <AuthCard role="Staff" title="Bring the shine" copy="Sign in with the mobile number and PIN the office gave you." error={problem}>
      <View style={{ gap: 10 }}>
        <TextInput placeholder="Mobile number" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={16} editable={!loading} accessibilityLabel="Mobile number" />
        <TextInput placeholder="4-digit PIN" value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 4))} keyboardType="number-pad" secureTextEntry maxLength={4} editable={!loading} accessibilityLabel="4-digit PIN" onSubmitEditing={() => void handleSignIn()} />
        <AuthButton surface="light" label="Sign in" onPress={() => void handleSignIn()} busy={loading} />
      </View>
    </AuthCard>
  );
}

export default function StudioLoginScreen() {
  return Platform.OS === "web" ? <PlateLogin /> : <CardLogin />;
}
