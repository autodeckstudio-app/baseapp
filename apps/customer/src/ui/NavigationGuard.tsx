import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useRouter, useSegments } from "expo-router";
import { useAuth } from "../hooks/useAuth";
import { mobileMissing } from "../lib/auth-service";
import { captureAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { withoutCar } from "../lib/car-from-site";
import { homeOrGiftRedeem } from "../lib/gift-link";
import { isGuestBrowsing } from "../lib/guest-browse";
import { Loading } from "./kit";
import { MobileStep } from "./MobileStep";
// Any signed-in account may use the customer app. Staff access stays additive.
export function NavigationGuard({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const segments = useSegments();
  // Where a fresh sign-in is going. The remembered page can be read only once, and this effect runs again while
  // the router is still on its way out of (auth): without this the second run sent everyone to Home instead.
  const going = useRef<string | null>(null);
  const [mobileAsked, setMobileAsked] = useState<string | null>(null);

  useEffect(() => {
    if (auth.status === "loading") return;
    const segs = segments as string[];
    const group = segs[0];
    const inAuth = group === "(auth)";
    if (!inAuth || auth.status !== "ready") going.current = null;
    // A shared car history report opens for anyone with the link, signed in or not.
    if (group === "report") return;

    if (auth.status === "unauthenticated") {
      // Owner decision (7 Dec 2026): a signed-out visitor opens on login. Browsing is
      // only allowed after they pick "Back to browsing" (remembered for this tab).
      const guest = isGuestBrowsing();
      const browsingCars =
        guest &&
        ((group === "(tabs)" && segs[1] === "cars" && segs[2] !== "sell") ||
          group === "shop");
      // Owner decision (30 Nov 2026): services and prices are public. Guests
      // browse the catalogue and service detail; sign-in is asked for when they
      // book or send an enquiry (those routes still land on login, with return).
      const browsingServices =
        guest &&
        ((group === "(tabs)" && segs[1] === "catalogue" && segs[2] !== "enquiry") ||
          group === "services");
      // Dev preview only: ?mock=1 renders the GARAGE sample screens without a session
      // (__DEV__ stripped in prod). The bypass is deliberately narrow: navigating away
      // (Book a service, history, tabs) hits the normal signed-out gate, so a sample
      // preview can never escape into a live booking or other real screen.
      const devMockPreview =
        __DEV__ &&
        (segs[1] === "garage" || segs[1] === "bookings") &&
        /[?&]mock=/.test(
          (globalThis as { window?: { location?: { search?: string } } }).window
            ?.location?.search ?? "",
        );
      if (
        !devMockPreview &&
        !browsingCars &&
        !browsingServices &&
        (!inAuth || (segs[1] !== "login" && segs[1] !== "welcome"))
      ) {
        // Remember where this signed-out visitor was heading (web deep link,
        // e.g. a website service CTA) so sign-in can return them there.
        const loc = (
          globalThis as {
            window?: { location?: { pathname: string; search: string } };
          }
        ).window?.location;
        if (loc) captureAuthReturn(loc.pathname + withoutCar(loc.search));
        router.replace("/(auth)/login");
      }
    } else if (auth.status === "authenticated_no_claims") {
      if (!inAuth || segs[1] !== "setup") router.replace("/(auth)/setup");
    } else if (inAuth) {
      going.current ??= consumeAuthReturn() ?? homeOrGiftRedeem("/(tabs)");
      router.replace(going.current as never);
    }
  }, [auth, segments, router]);

  // Signed in but still inside (auth): the guard is about to replace this route.
  // Cover the screen meanwhile so no (auth) or (tabs) screen can flash for a frame.
  // The navigator stays mounted underneath so router.replace keeps working.
  const leavingAuth = auth.status === "ready" && (segments as string[])[0] === "(auth)";
  const who = auth.status === "ready" && auth.claims?.role === "customer" && (segments as string[])[0] !== "report" ? auth.customerDocId : null;
  const askMobile = who && who !== mobileAsked && !leavingAuth && mobileMissing(who) ? who : null;
  return (
    <>
      {children}
      {leavingAuth ? (
        <View testID="auth-handoff-cover" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 }}>
          <Loading label="Loading your session" />
        </View>
      ) : null}
      {askMobile && auth.status === "ready" ? (
        <View testID="mobile-step" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 }}>
          <MobileStep customerDocId={askMobile} email={auth.user.email} onDone={() => setMobileAsked(askMobile)} />
        </View>
      ) : null}
    </>
  );
}
