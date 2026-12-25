// A page opened from another one: Back, a short title, then its lists.
import type { ReactNode } from "react";
import { useRouter, useSegments } from "expo-router";
import { studioBackFallback } from "../lib/back-nav";
import { FloorPage, Hall, HallWords, ListRow, Panel, Quiet, TopBar } from "./floor-kit";

export function DeskPage({ title, sub, back, top, right, docked, children }: { title: string; sub?: string | undefined; /** Where Back goes when there is no page before this one. */ back?: string; top?: ReactNode; /** A quiet action at the top right. */ right?: ReactNode; docked?: boolean; children?: ReactNode }) {
  const router = useRouter();
  const fallback = back ?? studioBackFallback(useSegments() as string[]) ?? "/(tabs)";
  return (
    <FloorPage label={title} {...(docked ? { docked } : {})} hall={<Hall low><TopBar onBack={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))} right={right} /><HallWords title={title} sub={sub}>{top}</HallWords></Hall>}>
      {children}
    </FloorPage>
  );
}

/** Loading, or what went wrong with a way to try again. */
export function NotReady({ error, onRetry }: { error?: string | null | undefined; onRetry: () => void }) {
  return error ? <Panel><ListRow title="This did not load" sub={error} long end="Try again" onPress={onRetry} /></Panel> : <Quiet>Loading</Quiet>;
}
