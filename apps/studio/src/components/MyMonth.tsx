// Me: my pay this month, extra time and days off. Only this person and the office can see it.
import { createElement, useState, type ReactNode } from "react";
import { Platform, Text, TextInput, View } from "react-native";
import { httpsCallable } from "firebase/functions";
import { LEAVE_WORD, OVERTIME_CHOICES, OVERTIME_DAYS_BACK, daysText, payDue, timeText, type MyMonth as MyMonthData } from "@autodeck/core";
import { Button } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { functions } from "../lib/firebase";
import { dayErrorNote } from "../lib/my-day";
import { formatPaise } from "@autodeck/ui";
import { useMyMonth } from "../hooks/useMyMonth";
import { Chips, ListRow, Note, Panel, Quiet, Section, Segment, field } from "./floor-kit";
import { Sheet } from "./Sheet";

const day = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...o });
const short = (d: string) => day(d, { day: "numeric", month: "short" });
const monthBefore = (m: string) => { const d = new Date(`${m}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
const daysBack = (from: string, d: string) => Math.round((Date.parse(`${from}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86_400_000);

export function MyMonth({ who, today }: { who: string; today: string }) {
  const now = today.slice(0, 7), before = monthBefore(now);
  const [month, setMonth] = useState(now);
  const { data, failed, reload } = useMyMonth(who, month);
  const [ask, setAsk] = useState<"extra" | "leave" | null>(null);
  const done = async () => { await reload(); setAsk(null); };
  return (
    <>
      <Section title="My pay">
        <Segment label="Which month" value={month} options={[{ id: before, label: day(`${before}-01`, { month: "long" }) }, { id: now, label: day(`${now}-01`, { month: "long" }) }]} onChange={setMonth} />
        {data ? <Panel><PayRows data={data} month={month} /></Panel> : failed ? <Panel><ListRow title="Your pay did not load" sub="Check your internet" end="Try again" onPress={() => void reload()} /></Panel> : <Quiet>Loading</Quiet>}
      </Section>
      <Panel>
        <ListRow title="Worked extra time?" sub="Time before opening or after closing" end="Add" onPress={() => { void reload(); setAsk("extra"); }} />
        <ListRow title="Need time off?" sub="The office answers here" end="Ask" onPress={() => setAsk("leave")} />
        {(data?.leave ?? []).map((l) => <ListRow key={l.id} title={l.from === l.to ? `Off on ${short(l.from)}` : `Off ${short(l.from)} to ${short(l.to)}`} sub={LEAVE_WORD[l.status]} />)}
      </Panel>
      <Sheet open={ask === "extra"} title="Extra time" onClose={() => setAsk(null)}>{ask === "extra" ? <ExtraForm data={data} today={today} onDone={done} /> : null}</Sheet>
      <Sheet open={ask === "leave"} title="Time off" onClose={() => setAsk(null)}>{ask === "leave" ? <LeaveForm today={today} onDone={done} /> : null}</Sheet>
    </>
  );
}

function PayRows({ data, month }: { data: MyMonthData; month: string }) {
  const { mine } = data, { pay, paid, terms } = mine;
  const asked = pay.days.filter((d) => d.record?.overtime?.status === "asked");
  const waiting = asked.map((d) => <ListRow key={d.date} title={`${timeText(d.record!.overtime!.minutes)} extra on ${short(d.date)}`} sub="Waiting for the office" />);
  const cars = <ListRow title="Cars finished" end={String(mine.cars)} tone="ink" />;
  if (paid) return (
    <>
      {cars}
      <ListRow title={`Paid on ${short(paid.paidOn)}`} sub={`${daysText(paid.halves)} of ${paid.workingDays} days`} end={formatPaise(paid.paidPaise)} tone="ink" />
      {paid.overtimePaise ? <ListRow title="Extra time in it" sub={timeText(paid.overtimeMinutes)} end={formatPaise(paid.overtimePaise)} tone="ink" /> : null}
      {paid.advancePaise ? <ListRow title="Taken early" end={`- ${formatPaise(paid.advancePaise)}`} tone="ink" /> : null}
      {paid.extraPaise ? <ListRow title={paid.extraNote ?? "Extra"} end={`${paid.extraPaise < 0 ? "- " : ""}${formatPaise(Math.abs(paid.extraPaise))}`} tone="ink" /> : null}
    </>
  );
  if (!terms) return <>{cars}<ListRow title="No salary set yet" sub="Ask the office to add it" />{waiting}</>;
  const { duePaise } = payDue({ earnedPaise: pay.earnedPaise, overtimePaise: pay.overtimePaise, advancePaise: mine.advancePaise, extraPaise: 0 });
  return (
    <>
      {cars}
      <ListRow title="Monthly salary" end={formatPaise(terms.monthlyPaise)} tone="ink" />
      <ListRow title={`${daysText(pay.halves)} of ${pay.workingDays} days`} end={formatPaise(pay.earnedPaise)} tone="ink" />
      {pay.overtimePaise ? <ListRow title={`Extra time, ${timeText(pay.overtimeMinutes)}`} end={formatPaise(pay.overtimePaise)} tone="ink" /> : null}
      {mine.advancePaise ? <ListRow title="Taken early" end={`- ${formatPaise(mine.advancePaise)}`} tone="ink" /> : null}
      <ListRow title={month < data.today.slice(0, 7) ? "To come" : "So far"} sub={month < data.today.slice(0, 7) ? "Not paid yet" : "Paid after the month ends"} end={formatPaise(duePaise)} tone="ink" />
      {waiting}
    </>
  );
}

const send = async (name: string, body: object) => { await httpsCallable(functions, name)(body); };
/** One send at a time, with the server's plain words when it says no. */
function useSend(onDone: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const run = async (name: string, body: object) => {
    if (busy) return;
    setBusy(true); setNote(null);
    try { await send(name, body); await onDone(); }
    catch (e) { setNote((e as { code?: string }).code?.endsWith("invalid-argument") && e instanceof Error ? e.message : dayErrorNote(e)); }
    finally { setBusy(false); }
  };
  return { busy, note, run };
}

function ExtraForm({ data, today, onDone }: { data: MyMonthData | null; today: string; onDone: () => Promise<void> }) {
  const days = (data?.mine.pay.days ?? []).filter((d) => d.record?.checkInAt && d.record.overtime?.status !== "approved" && daysBack(today, d.date) <= OVERTIME_DAYS_BACK).map((d) => d.date).reverse();
  const [picked, setDate] = useState("");
  const date = days.includes(picked) ? picked : days[0] ?? "";
  const [minutes, setMinutes] = useState("60");
  const [why, setWhy] = useState("");
  const { busy, note, run } = useSend(onDone);
  if (!days.length) return <Quiet>Extra time goes on a day you were checked in, up to a week back.</Quiet>;
  return (
    <View style={{ gap: 14 }}>
      <Chips label="Which day" value={date} options={days.map((d) => ({ id: d, label: d === today ? "Today" : day(d, { weekday: "short", day: "numeric" }) }))} onChange={setDate} />
      <Chips label="How long" value={minutes} options={OVERTIME_CHOICES.map((m) => ({ id: String(m), label: timeText(m) }))} onChange={setMinutes} />
      <TextInput accessibilityLabel="What for" placeholder="What for? Like finishing the Creta film" placeholderTextColor={floor.soft} value={why} onChangeText={setWhy} maxLength={200} editable={!busy} style={field} />
      {note ? <Note bad>{note}</Note> : null}
      <Button label="Send to office" loading={busy} disabled={why.trim().length < 3} onPress={() => void run("askOvertime", { date, minutes: Number(minutes), note: why.trim() })} />
      <Text style={{ fontSize: 12, lineHeight: 18, color: floor.soft }}>It is added to your pay when the office says yes.</Text>
    </View>
  );
}

function LeaveForm({ today, onDone }: { today: string; onDone: () => Promise<void> }) {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [why, setWhy] = useState("");
  const { busy, note, run } = useSend(onDone);
  const last = to < from ? from : to;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Labelled name="First day"><DayInput label="First day" value={from} min={today} onChange={setFrom} /></Labelled>
        <Labelled name="Last day"><DayInput label="Last day" value={last} min={from} onChange={setTo} /></Labelled>
      </View>
      <TextInput accessibilityLabel="Reason, if you want" placeholder="Reason, if you want" placeholderTextColor={floor.soft} value={why} onChangeText={setWhy} maxLength={200} editable={!busy} style={field} />
      {note ? <Note bad>{note}</Note> : null}
      <Button label="Send to office" loading={busy} disabled={!from} onPress={() => void run("askLeave", { from, to: last, ...(why.trim() ? { note: why.trim() } : {}) })} />
    </View>
  );
}

const Labelled = ({ name, children }: { name: string; children: ReactNode }) => <View style={{ flex: 1, minWidth: 0, gap: 6 }}><Text style={{ fontSize: 12, color: floor.soft }}>{name}</Text>{children}</View>;
/** The phone's own calendar. The app runs in a browser, so this is a plain date box there. */
const DayInput = ({ label, value, min, onChange }: { label: string; value: string; min: string; onChange: (d: string) => void }) => Platform.OS === "web"
  ? createElement("input", { type: "date", "aria-label": label, value, min, onChange: (e: { target: { value: string } }) => onChange(e.target.value || min), style: { boxSizing: "border-box", width: "100%", minHeight: 46, padding: "11px 12px", borderRadius: 14, border: `1.5px solid ${floor.fieldEdge}`, background: floor.onInk, font: "inherit", fontSize: 16, color: floor.ink } })
  : <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} style={field} />;
