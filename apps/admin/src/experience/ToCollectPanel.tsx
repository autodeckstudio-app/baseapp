"use client";
import Link from "next/link";
import { daysSince, type ServiceJob, type ToCollectEntry } from "@autodeck/core";
import type { ToCollect } from "../lib/to-collect";
import { formatPaise } from "../lib/format";

type Person = { name: string; phone: string };

/** "Today", "1 day", "12 days". */
export const waitingWords = (since: string | null, nowMs: number): string => {
  if (!since) return "";
  const d = daysSince(since, nowMs);
  return d === 0 ? "Went home today" : `Waiting ${d} ${d === 1 ? "day" : "days"}`;
};

export function collectMessage(name: string, duePaise: number, car: string): string {
  return `Hi ${name.trim().split(/\s+/)[0] || "there"}, ${formatPaise(duePaise)} is still to be paid for your ${car || "car"} at AutoDeck. Please pay when you can. Thank you.`;
}

export function ToCollectPanel({ list, failed, people, cars, nowMs }: { list: ToCollect | null; failed: boolean; people: Record<string, Person | undefined>; cars: Record<string, string>; nowMs: number }) {
  if (failed) return <div className="ax-panel" role="alert"><strong>Can't load money to collect</strong><p>Refresh to try again.</p></div>;
  if (!list?.count) return null;
  const carOf = (j: ServiceJob): string => [j.vehicleSnapshot?.make, j.vehicleSnapshot?.model].filter(Boolean).join(" ") || cars[j.vehicleId] || "";
  const row = (e: ToCollectEntry<ServiceJob>) => {
    const who = people[e.job.customerId];
    const digits = (who?.phone ?? "").replace(/\D/g, "");
    return (
      <div key={e.key} className="ax-rw-row">
        <div>
          <strong>{formatPaise(e.duePaise)}</strong> {who?.name || "Customer"}
          <div className="ax-muted">{[carOf(e.job), waitingWords(e.since, nowMs), e.job.payLater?.note].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="ax-row-actions">
          {digits ? <a className="ax-button" href={`tel:${who?.phone}`}>Call</a> : null}
          {digits ? <a className="ax-button" href={`https://wa.me/${digits}?text=${encodeURIComponent(collectMessage(who?.name ?? "", e.duePaise, carOf(e.job)))}`} target="_blank" rel="noreferrer">WhatsApp</a> : null}
          <Link className="ax-button" href={`/jobs/${e.job.id}`}>Take payment</Link>
        </div>
      </div>
    );
  };
  return (
    <section id="to-collect" className="ax-panel ax-rw ax-rw-simple" aria-label="Money to collect">
      <header className="ax-rw-simple-head">
        <strong>{`${formatPaise(list.totalPaise)} to collect`}</strong>
        <span className="ax-muted">{list.count === 1 ? "1 car went home without paying" : `${list.count} cars went home without paying`}</span>
      </header>
      {list.entries.map(row)}
    </section>
  );
}
