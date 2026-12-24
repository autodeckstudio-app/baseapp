// How far the car is: the stage in words over one thin bar.
import { statusLabel } from "../lib/status-label";

const STAGES = ["PENDING_VEHICLE", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED"];

export function StageTrack({ current, scope }: { current: string; scope?: "visit" }) {
  const at = STAGES.indexOf(current), next = STAGES[at + 1];
  if (at < 0) return <p className="of-soft">{statusLabel(current)}</p>;
  return (
    <div className="of-card of-step" role="group" aria-label={scope === "visit" ? "Visit progress" : "Progress"}>
      <span className="of-way"><b>{`${scope === "visit" ? "Visit stage" : "Stage"} ${at + 1} of ${STAGES.length}`}</b><b>{next ? `Next: ${statusLabel(next)}` : statusLabel(current)}</b><u aria-hidden="true"><i style={{ transform: `scaleX(${(at + 1) / STAGES.length})` }} /></u></span>
    </div>
  );
}
