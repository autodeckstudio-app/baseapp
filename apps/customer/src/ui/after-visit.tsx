import { View } from "react-native";
import type { Service } from "@autodeck/core";
import { openWaits, visitNextStep, visitTips } from "../lib/after-visit";
import { Panel, PanelRow, Section } from "./floor";
import { Ticks } from "./services/service-pieces";

/** Shown when the car is ready: what must wait and until when, how to look after all the work, and when to come back. */
export function AfterVisit({ services, doneAt, now }: { services: readonly Service[]; doneAt: string | null; now?: number }) {
  const at = doneAt ? Date.parse(doneAt) : NaN, known = Number.isFinite(at);
  const waits = known ? openWaits(services, at, now) : [], tips = visitTips(services), next = visitNextStep(services, known ? at : Date.now());
  if (!waits.length && !tips.length && !next) return null;
  return <Section name="Looking after it" testID="service-after-care"><View style={{ gap: 9 }}>
    {waits.length || next ? <Panel>
      {waits.map((w) => <PanelRow key={w.kind} object={w.kind === "wash" ? "wash" : "surface"} title={w.title} sub={w.sub} />)}
      {next ? <PanelRow object="bookings" title={next} /> : null}
    </Panel> : null}
    {tips.length ? <Ticks items={tips} /> : null}
  </View></Section>;
}
