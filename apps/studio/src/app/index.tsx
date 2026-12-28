import { Redirect } from "expo-router";
import { Image, View } from "react-native";
import { useAuth } from "../hooks/useAuth";

// The same quiet wordmark the page itself opens with (public/index.html), so nothing jumps before sign-in or Today.
export default function Index() {
  const auth = useAuth();

  if (auth.status === "loading") {
    return (
      <View accessibilityRole="progressbar" accessibilityLabel="Opening AutoDeck Team" style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <Image source={{ uri: "/sign-in/wordmark.svg" }} resizeMode="contain" style={{ width: 150, height: 13 }} />
      </View>
    );
  }

  if (auth.status === "ready") return <Redirect href="/(tabs)" />;
  return <Redirect href="/(auth)/login" />;
}
