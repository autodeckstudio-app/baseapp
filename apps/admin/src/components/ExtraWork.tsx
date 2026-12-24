import type { ApprovalRequest } from "@autodeck/core";
import { Row, Rows, Sec } from "../experience/office-kit";
import { formatDateTime, formatPaise } from "../lib/format";
import { statusLabel } from "../lib/status-label";

/** Work the customer was asked about during the visit, and what they said. */
export function ExtraWork({ approvals }: { approvals: ApprovalRequest[] }) {
  return <Sec title="Extra work asked"><Rows>{approvals.map((a) => <Row key={a.id} title={a.serviceName} sub={`${statusLabel(a.status)}, asked ${formatDateTime(a.createdAt)}`} end={formatPaise(a.priceImpact)} tone="plain" />)}</Rows></Sec>;
}
