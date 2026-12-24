// Signed in but not (or no longer) on the staff list. Staff sign in with a mobile
// number and PIN that the office sets, so there is nothing to request here: the
// office adds people on the Admin Team page. This screen only lets them sign out.
import { Platform } from "react-native";
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import { AuthButton, AuthCard } from "@autodeck/ui/native";
import { PlateScene, SignInButton } from "@autodeck/ui/web";
import { auth } from "../../lib/firebase";

const TITLE = "Access turned off";
const COPY = "Ask the office to add you on the Team page or reset your PIN.";
export default function AccessScreen() {
  const router = useRouter();
  const leave = () => void signOut(auth).then(() => router.replace("/(auth)/login"));
  if (Platform.OS === "web") return <PlateScene><h1>{TITLE}</h1><div className="si-line" style={{ margin: "4px 0 16px" }}>{COPY}</div><SignInButton dark google={false} label="Sign out" onGo={leave} /></PlateScene>;
  return <AuthCard role="Staff" title={TITLE} copy={COPY}><AuthButton surface="light" label="Sign out" onPress={leave} /></AuthCard>;
}
