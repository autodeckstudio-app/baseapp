"use client";

// Studio floor board: one column per stage the car moves through. Pure view;
// the Jobs page supplies rows and handles navigation.
import { JOB_STATUS_LABEL } from "@autodeck/core";
import { bayChip } from "../lib/bay-label";
import { StatusBadge } from "../components/StatusBadge";

export interface BoardJob {
  id: string;
  status: string;
  plate: string;
  customer: string;
  service: string;
  bay?: string | undefined;
  when: string;
  timing?: { label: string; tone: string; attention: boolean } | undefined;
  walkIn: boolean;
  payment: string;
  /** Garage work (grey dot); studio work is orange. */
  garage?: boolean;
}

export const BOARD_COLUMNS: { status: string; title: string; tone: "wait" | "active" | "done" }[] = [
  { status: "STANDBY", title: JOB_STATUS_LABEL.STANDBY, tone: "wait" },
  { status: "PENDING_VEHICLE", title: JOB_STATUS_LABEL.PENDING_VEHICLE, tone: "wait" },
  { status: "VEHICLE_RECEIVED", title: JOB_STATUS_LABEL.VEHICLE_RECEIVED, tone: "active" },
  { status: "IN_PROGRESS", title: JOB_STATUS_LABEL.IN_PROGRESS, tone: "active" },
  { status: "QUALITY_CHECK", title: JOB_STATUS_LABEL.QUALITY_CHECK, tone: "active" },
  { status: "READY_FOR_DELIVERY", title: JOB_STATUS_LABEL.READY_FOR_DELIVERY, tone: "done" },
  { status: "DELIVERED", title: "Handed over today", tone: "done" },
];

/** Columns the floor board shows: from the car being here to handed over. Cars still to arrive live on Coming in. */
const SHOWN = new Set(["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED"]);

export function JobBoard({ jobs, loading, onOpen }: { jobs: BoardJob[]; loading?: boolean; onOpen: (id: string) => void }) {
  return (
    <div className="ax-board" aria-busy={loading || undefined}>
      {BOARD_COLUMNS.filter(c => SHOWN.has(c.status)).map((c) => {
        const items = jobs.filter((j) => j.status === c.status);
        return (
          <section key={c.status} className={`ax-col ax-col--${c.tone}`} aria-label={c.title}>
            <header className="ax-col-head">
              <span className="ax-label">{c.title}</span>
              {!loading && <span className="ax-col-n">{items.length}</span>}
            </header>
            {loading ? (
              <>
                <div className="ax-skel" />
                <div className="ax-skel" />
              </>
            ) : items.length === 0 ? (
              <p className="ax-col-empty">Nothing here</p>
            ) : (
              items.map((j) => (
                <button key={j.id} type="button" className="ax-jc" onClick={() => onOpen(j.id)}>
                  <span className="ax-jc-top">
                    <span className="ax-jc-plate">{j.plate}<i className={`ax-jc-team${j.garage ? " ax-jc-team--garage" : ""}`} aria-label={j.garage ? "Garage" : "Studio"} /></span>
                    <StatusBadge label={j.payment} />
                  </span>
                  <span className="ax-jc-svc">{j.service}</span>
                  <span className="ax-jc-who">{j.customer}</span>
                  <span className="ax-jc-meta">
                    {j.bay ? <span className="ax-jc-chip">{bayChip(j.bay)}</span> : null}
                    {j.walkIn ? <span className="ax-jc-chip ax-jc-chip--walk">Walk-in</span> : null}
                    <span className="ax-jc-time">{j.when}</span>
                  </span>
                  {j.timing ? <span className={`ax-jc-timing ax-jc-timing--${j.timing.tone}`} data-attention={j.timing.attention ? "true" : "false"}>{j.timing.label}</span> : null}
                </button>
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
