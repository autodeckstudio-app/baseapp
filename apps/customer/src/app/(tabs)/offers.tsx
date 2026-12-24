// Offers live on the gifts page. This address stays so older links and alerts still open the right place.
import { Redirect } from "expo-router";

export default function OffersScreen() {
  return <Redirect href="/(tabs)/gifts" />;
}
