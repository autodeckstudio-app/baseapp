// Signed in but not (or no longer) on the staff list. Staff sign in with a mobile
// number and PIN that the office sets, so there is nothing to request here: the
// office adds people on the Admin Team page. This screen only lets them sign out.
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import { AuthButton, AuthCard } from "@autodeck/ui/native";
import { auth } from "../../lib/firebase";

export default function AccessScreen() {
  const router = useRouter();
  const leave = () => void signOut(auth).then(() => router.replace("/(auth)/login"));
  return (
    <AuthCard tone="light" role="Staff" title="Access turned off" copy="This account cannot open the studio app. Ask the office to add you on the Team page or reset your PIN.">
      <AuthButton surface="light" label="Sign out" onPress={leave} />
    </AuthCard>
  );
}
