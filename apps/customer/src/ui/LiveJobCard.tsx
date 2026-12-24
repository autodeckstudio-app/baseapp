import type React from 'react';
import{approvalFacts}from "../lib/approval-facts";
import{FactHighlights}from "./FactHighlights";
import { View } from "react-native";
import type { ApprovalRequest } from "@autodeck/core";
import { space } from "@autodeck/ui/theme";
import { metrics } from "../lib/metrics";
import { Button, Kicker, Pane, T, rupees } from "./kit";
import { jobStage } from "./job-stage";

/** What sits under the scene of a car in the studio: each service of a shared visit, and anything waiting on the customer.
 *  A single service is already told by the scene, so it draws no second card. */
export function LiveJobCard({ status, visit, progress, slotStarted = false, approvals, busyId, error, onDecide }: {
  status: string;
  visit?:React.ReactNode;
  progress?:{headline:string;line:string;services:{id:string;name:string;status:string}[]}|undefined;
  slotStarted?: boolean;
  approvals: ApprovalRequest[];
  busyId: string | null;
  error: string | null;
  onDecide: (id: string, decision: "approved" | "rejected") => void;
}) {
  const stage = jobStage(status, slotStarted);
  if (!stage || !(visit || progress || approvals.length || error)) return null;
  return (
    <View style={{ gap: metrics.sectionGap }}>
      {visit ?? (progress ? <Pane pad="inset">
        <View style={{ gap: metrics.innerGap }}>
          <T role="heading">{progress.headline}</T>
          <T role="body" tone="secondary">{progress.line}</T>
          {progress.services.map(s=><View key={s.id} style={{gap:3}}><T role="body">{s.name}</T><T role="caption" tone="secondary">{s.status}</T></View>)}
        </View>
      </Pane> : null)}
      {approvals.map((a) => {const facts=approvalFacts(a);return (
        <Pane key={a.id} pad="inset">
          <View style={{ gap: metrics.innerGap }}>
            <Kicker tone="accent">{facts.label}</Kicker>
            <T role="heading">{a.serviceName}</T>
            {a.reason ? <T role="body" tone="secondary">{a.reason}</T> : null}
            <FactHighlights facts={[{value:rupees(a.priceImpact),label:"Additional work"},...(facts.total!==null?[{value:rupees(facts.total),label:facts.totalLabel!}]:[])]}/>
            {facts.actionable?<View style={{ gap: space.breath }}>
              <Button label={`Approve +${rupees(a.priceImpact)}`} busy={busyId === a.id} onPress={() => onDecide(a.id, "approved")} />
              <Button label="No thanks" kind="quiet" disabled={busyId === a.id} onPress={() => onDecide(a.id, "rejected")} />
            </View>:null}
          </View>
        </Pane>
      )})}
      {error ? <T role="caption" tone="danger">{error}</T> : null}
    </View>
  );
}
