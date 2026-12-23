import type { Service } from "@autodeck/core";
import { careTipsFor, nextStepFor } from "../lib/after-visit";
import { Pane, Row } from "./kit";
import { ServiceAfterCare } from "./service-detail-sections";

/** Shown when the car is ready: how to look after the work, and when to come back for it. */
export function AfterVisit({ service, doneAt }: { service: Service | null; doneAt: string | null }) {
  if (!service) return null;
  const done = doneAt ? Date.parse(doneAt) : NaN;
  const next = nextStepFor(service, Number.isFinite(done) ? done : Date.now());
  return (
    <>
      <ServiceAfterCare tips={careTipsFor(service)} />
      {next ? <Pane pad="gap"><Row title="Next step" detail={next} last /></Pane> : null}
    </>
  );
}
