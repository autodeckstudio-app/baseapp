// The old shop address. The store lives inside the app now and says itself when it is not open yet.
import { Redirect } from "expo-router";

export default function Shop() {
  return <Redirect href={"/(tabs)/store" as never} />;
}
