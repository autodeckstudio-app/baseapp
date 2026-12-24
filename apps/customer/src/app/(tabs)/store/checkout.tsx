// Ordering now happens in the bag. Kept so an old link still lands in the right place.
import { Redirect } from "expo-router";

export default function CheckoutRedirect() {
  return <Redirect href="/(tabs)/store/bag" />;
}
