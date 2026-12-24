// An old or mistyped link lands here, never on a blank or English-only browser page.
import { useRouter } from "expo-router";
import { Button, Notice, PageHeader, Screen } from "../ui/kit";

export default function NotFoundPage() {
  const router = useRouter();
  return (
    <Screen header={<PageHeader title="Page not found" />}>
      <Notice title="This link has moved or never existed" body="Your bookings and cars are safe." action={<Button label="Go to Home" onPress={() => router.replace("/")} />} />
    </Screen>
  );
}
