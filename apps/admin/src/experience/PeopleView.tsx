"use client";

// People: every customer in one list, who needs something first. A tap opens the person in the side panel.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { carLook, isToCollect, jobDuePaise, type Membership, type ServiceJob } from "@autodeck/core";
import { carLabel, clubName, inFilter, lastVisitLabel, type PeopleFilter, type Person } from "../lib/office-people";
import { workName } from "../lib/office-board";
import { customerMatches, plateIndex } from "../lib/customer-search";
import { formatDate, formatPaise, formatPlate } from "../lib/format";
import { Chips } from "./floor-view";
import { CarPic, Note, Reach, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";

const PAGE = 40;
const FILTERS: readonly (readonly [PeopleFilter, string])[] = [["all", "All"], ["app", "On the app"], ["walkin", "Walk-ins"], ["owes", "Owes money"], ["club", "Club"], ["wrote", "Wrote to us"]];
const EMPTY: Record<PeopleFilter, [string, string]> = {
  all: ["No customers yet", "They appear here after their first booking or sign-in."],
  app: ["Nobody has signed in yet", "Customers show up here once they sign in to the app."],
  walkin: ["No walk-ins", "People the team adds at the studio show up here."],
  owes: ["Nobody owes money", "Unpaid bills show up here."],
  club: ["Nobody is in the Club yet", "Members show up here."],
  wrote: ["No new messages", "When a customer writes from the app, they show up here."],
};

export function PeopleView(p: { people: Person[] | null; notice?: ReactNode; plateMessage: string | null; onPlate: (plate: string) => void; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<PeopleFilter>("all");
  // The bell and old links open one filter with ?show=.
  useEffect(() => { const f = new URLSearchParams(window.location.search).get("show"); if (FILTERS.some(([v]) => v === f)) setFilter(f as PeopleFilter); }, []);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const q = search.trim();
  const plates = useMemo(() => plateIndex((p.people ?? []).flatMap((x) => x.cars)), [p.people]);
  const rows = useMemo(() => (p.people ?? []).filter((x) => inFilter(x, filter) && (!q || customerMatches(x, q, plates))), [p.people, filter, q, plates]);
  return (
    <div className="of-page">
      <h1 className="of-only-read">Customers</h1>
      <div className="of-tools-row">
        <Chips label="Show" value={filter} options={FILTERS} onPick={(f) => { setFilter(f); setLimit(PAGE); }} />
        <form className="of-find" role="search" onSubmit={(e) => { e.preventDefault(); if (q && !rows.length) p.onPlate(q); }}>
          <input className="of-field" type="search" aria-label="Find a customer by name, phone or plate" placeholder="Name, phone or plate" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} />
        </form>
        <Link className="of-text of-center" href="/customers/records">All records</Link>
      </div>
      {p.notice}
      {!p.people ? <p role="status" className="of-soft">Loading customers</p>
        : rows.length ? (
          <>
            <Rows>
              {rows.slice(0, limit).map((x) => (
                <button key={x.id} type="button" className="of-row of-person" onClick={() => p.onOpen(x.id)}>
                  <b>{x.name}</b><span>{x.phone}</span><span><i>{x.onApp ? "App customer" : "Walk-in"}{x.carLine ? ", " : ""}</i>{x.carLine}</span><span>{[x.onApp ? "App customer" : "Walk-in", x.club ? `${x.club} member` : ""].filter(Boolean).join(", ")}</span><em data-tone={x.tone}>{x.end}</em>
                </button>
              ))}
            </Rows>
            {rows.length > limit ? <button type="button" className="of-more" onClick={() => setLimit((n) => n + PAGE)}>{`Show ${Math.min(rows.length - limit, PAGE)} more`}</button> : null}
          </>
        ) : q ? <Note title={p.plateMessage ?? "Nobody found"}>{p.plateMessage ? "Check the letters and numbers." : "Press Enter to look for the plate in every record."}</Note>
        : <Note title={EMPTY[filter][0]}>{EMPTY[filter][1]}</Note>}
    </div>
  );
}

export function PersonPanel({ person, jobs, plan, open, onClose, onTwice, onRemove }: { person: Person | null; /** This person's visits, newest first; null while they load. */ jobs: ServiceJob[] | null; plan: Membership | null; open: boolean; onClose: () => void; /** Find the other record of this person. */ onTwice?: () => void; onRemove?: () => void }) {
  if (!person) return null;
  const all = `/customers/${person.id}`;
  const owed = (jobs ?? []).filter(isToCollect);
  const past = (jobs ?? []).filter((j) => j.status !== "CANCELLED" && !isToCollect(j)).slice(0, 4);
  return (
    <SidePanel open={open} title={person.name} sub={[person.phone, person.onApp ? "App customer" : "Walk-in, not on the app"].filter(Boolean).join(", ")} onClose={onClose} foot={<Link className="of-go" href={`${all}/book`}>Book a visit</Link>}>
      <Reach phone={person.phone} name={person.name} messages={person.onApp ? `${all}#messages` : undefined} />
      {person.unread ? <Rows><Row href={`${all}#messages`} title="Wrote to us" sub={person.unread === 1 ? "1 new message" : `${person.unread} new messages`} end="Reply" tone="go" /></Rows> : null}
      {owed.length ? <Sec title="To pay"><Rows>{owed.map((j) => <Row key={j.id} href={`/jobs/${j.id}`} title={workName(j) || "Visit"} sub={`Since ${formatDate(j.updatedAt)}`} end={formatPaise(jobDuePaise(j))} tone="late" />)}</Rows></Sec> : null}
      <Sec title={person.cars.length > 1 ? "Cars" : "Car"}>
        <Rows>{person.cars.length ? person.cars.map((v) => <Row key={v.id} href={all} pic={<CarPic look={carLook(v)} />} title={carLabel(v)} sub={v.registrationNumber ? formatPlate(v.registrationNumber) : ""} end="Open" />) : <Row href={all} title="No car yet" sub="Add the first one" end="Add" />}</Rows>
      </Sec>
      <Sec title="Club"><Rows>{plan ? <Row href={all} title={clubName(plan.tier)} sub={plan.endDate ? `Ends ${formatDate(plan.endDate)}` : ""} end="Open" /> : <Row href={all} title="No plan" end="Sell a plan" />}</Rows></Sec>
      {past.length ? <Sec title="Visits"><Rows>{past.map((j) => <Row key={j.id} href={`/jobs/${j.id}`} title={workName(j) || "Visit"} sub={lastVisitLabel(j.createdAt)} end={formatPaise(j.totalAmount)} tone="plain" />)}</Rows></Sec> : null}
      <Rows><Row href={all} title="Everything about them" sub="Details, papers, bills, gifts, changes" end="Open" />{onTwice ? <Row onPress={onTwice} title="Saved twice?" sub="Join this with their other record" end="Find" /> : null}{onRemove ? <Row onPress={onRemove} title="Remove this customer" sub="You can bring them back" end="Remove" /> : null}</Rows>
    </SidePanel>
  );
}
