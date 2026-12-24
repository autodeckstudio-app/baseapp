"use client";

// Home and Club: what customers see on their Home (stories and offers), and the Club behind it. Everything opens in the side panel.
import { useState } from "react";
import { STORY_HIGHLIGHTS, storyHighlightCategory, type Membership, type MembershipPlan, type OfferView, type StoryHighlight, type StoryView } from "@autodeck/core";
import type { PendingMembershipRow } from "../lib/membership-service";
import { formatPaise } from "../lib/format";
import { TIERS, memberEnds } from "./club-panels";
import { endingThisWeek, membersByPlan } from "./club";
import { Chips } from "./floor-view";
import { offerState, offerWhen } from "./offer-panels";
import { Note, Row, Rows, Sec } from "./office-kit";
import { StoryMedia, storyLeft } from "./story-panels";

export type HomeClubPart = "home" | "club";
export type HomeClubOpen = { kind: "story" | "offer" | "plan" | "member" | "payment"; id: string } | { kind: "new-story" | "new-offer" | "new-plan" | "sell-plan" | "gift" };
type StoryShelf = "Today" | StoryHighlight;
type MemberShow = "active" | "ending" | "past";

export function HomeClubView(p: {
  part: HomeClubPart; onPart: (p: HomeClubPart) => void; onOpen: (o: HomeClubOpen) => void; error: string | null;
  stories: StoryView[] | null; offers: OfferView[] | null; plans: MembershipPlan[] | null; members: Membership[] | null; pending: PendingMembershipRow[] | null;
  names: Record<string, string>; today: string; weekEnd: string;
}) {
  const [shelf, setShelf] = useState<StoryShelf>("Today");
  const [past, setPast] = useState(false);
  const [show, setShow] = useState<MemberShow>("active");
  const wait = <p className="of-soft" role="status">Loading</p>;
  const add = (label: string, kind: "new-story" | "new-offer" | "new-plan" | "sell-plan", word = "Add") => <button type="button" className="of-link" aria-label={label} onClick={() => p.onOpen({ kind })}>{word}</button>;

  const stories = [...(p.stories ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const onShelf = (s: StoryShelf) => stories.filter((x) => (s === "Today" ? Date.parse(x.expiresAt) > Date.now() : x.pinned && storyHighlightCategory(x.highlightTitle) === s));
  const tiles = onShelf(shelf);
  const offers = [...(p.offers ?? [])].sort((a, b) => b.startsAt.localeCompare(a.startsAt)).filter((o) => past || ["On", "Waiting"].includes(offerState(o)));

  const members = p.members ?? [], counts = membersByPlan(members), ending = endingThisWeek(members, p.today, p.weekEnd);
  const plans = [...(p.plans ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || a.priceInPaise - b.priceInPaise);
  const planName = (m: Membership) => p.plans?.find((x) => x.id === m.planId)?.name ?? "Club";
  const shown = show === "ending" ? ending : members.filter((m) => (m.status === "active") === (show === "active") && m.status !== "pending").sort((a, b) => (a.endDate ?? "").localeCompare(b.endDate ?? "") * (show === "active" ? 1 : -1));

  return (
    <div className="of-page">
      <h1 className="of-only-read">Home and Club</h1>
      <div className="of-tools-row"><Chips label="Show" value={p.part} options={[["home", "Customer Home"], ["club", "Club"]]} onPick={p.onPart} /></div>
      {p.error ? <p className="of-error" role="alert">{p.error}</p> : null}
      {p.part === "home" ? (
        <div className="of-pages of-pages--two">
          <Sec title="Stories" end={add("Add a story", "new-story")}>
            <div className="of-picks" role="group" aria-label="Which stories">{(["Today", ...STORY_HIGHLIGHTS] as StoryShelf[]).map((s) => <button key={s} type="button" className="of-chip" aria-pressed={shelf === s} onClick={() => setShelf(s)}>{s}</button>)}</div>
            <div className="of-under">
              {!p.stories ? wait : tiles.length ? <div className="of-tiles">{tiles.map((s) => (
                <button key={s.id} type="button" className="of-shot" data-off={s.hidden || undefined} aria-label={`${s.caption || (s.mediaType === "video" ? "Video" : "Photo")}, ${s.hidden ? "hidden" : storyLeft(s)}`} onClick={() => p.onOpen({ kind: "story", id: s.id })}>
                  <StoryMedia s={s} /><b>{s.caption || (s.mediaType === "video" ? "Video" : "Photo")}</b><small>{s.hidden ? "Hidden" : shelf === "Today" ? storyLeft(s) : "Kept"}</small>
                </button>
              ))}</div> : <Note title={shelf === "Today" ? "Nothing up today" : `Nothing kept under ${shelf}`}>{shelf === "Today" ? "Post a photo of today's work." : "Open a story and keep it here."}</Note>}
            </div>
          </Sec>
          <Sec title="Offers" end={<span className="of-ends"><button type="button" className="of-link" aria-pressed={past} onClick={() => setPast(!past)}>{past ? "Only now" : "Past"}</button>{add("Add an offer", "new-offer")}</span>}>
            {!p.offers ? wait : offers.length ? <Rows>{offers.map((o) => { const s = offerState(o); return <Row key={o.id} onPress={() => p.onOpen({ kind: "offer", id: o.id })} pic={<img className="of-thumb" src={o.url} alt="" loading="lazy" decoding="async" />} title={o.headline} sub={offerWhen(o)} end={s} tone={s === "On" ? "ok" : "plain"} />; })}</Rows>
              : <Note title={past ? "No offers yet" : "No offer is on"}>{past ? "" : "The newest one leads the customer Home."}</Note>}
          </Sec>
        </div>
      ) : (
        <div className="of-pages of-pages--two">
          <div className="of-stack">
            {p.pending?.length ? <Sec title="Waiting for payment"><Rows>{p.pending.map((r) => <Row key={r.membership.id} onPress={() => p.onOpen({ kind: "payment", id: r.membership.id })} title={r.customerName} sub={r.planName} end={r.payment ? `Take ${formatPaise(r.payment.amount)}` : "Check"} tone="go" />)}</Rows></Sec> : null}
            <Sec title="Plans" end={add("Add a plan", "new-plan")}>
              {!p.plans ? wait : plans.length ? <Rows>{plans.map((x) => <Row key={x.id} onPress={() => p.onOpen({ kind: "plan", id: x.id })} title={x.name} sub={`${formatPaise(x.priceInPaise)} a month${x.active ? "" : ", not on sale"}`} end={`${counts[x.id] ?? 0} ${counts[x.id] === 1 ? "member" : "members"}`} tone="plain" />)}</Rows> : <Note title="No plans yet">Add one so customers can join from the app.</Note>}
            </Sec>
            <Rows><Row onPress={() => p.onOpen({ kind: "gift" })} title="Check a gift" sub="Its value, or stop it" end="Open" /></Rows>
          </div>
          <Sec title="Members" end={add("Sell a plan", "sell-plan", "Sell a plan")}>
            <div className="of-picks" role="group" aria-label="Which members">{([["active", "Now"], ["ending", "Ending this week"], ["past", "Before"]] as const).map(([v, l]) => <button key={v} type="button" className="of-chip" aria-pressed={show === v} onClick={() => setShow(v)}>{l}</button>)}</div>
            <div className="of-under">
              {!p.members ? wait : shown.length ? <Rows>{shown.map((m) => <Row key={m.id} onPress={() => p.onOpen({ kind: "member", id: m.id })} title={p.names[m.customerId] ?? "Member"} sub={`${planName(m)}, ${m.washesUsed} of ${m.washesTotal} washes used`} end={memberEnds(m)} tone="plain" />)}</Rows>
                : <Note title={show === "active" ? "No members yet" : show === "ending" ? "Nobody's plan ends this week" : "Nobody has left"} />}
            </div>
          </Sec>
        </div>
      )}
    </div>
  );
}
