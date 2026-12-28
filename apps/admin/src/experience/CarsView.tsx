"use client";

// Cars for sale: what is on sale, what waits for a yes, and who asked. Every car opens in the side panel.
// A seller's number and the lowest price stay here and never reach buyers.
import { useEffect, useMemo, useState } from "react";
import type { CarLead } from "@autodeck/core";
import { CarFields } from "../components/car-fields";
import type { AdminListing, ListingInput } from "../lib/carsale-service";
import { formatDate, formatDateTime, formatPaise, formatPlate } from "../lib/format";
import { Chips } from "./floor-view";
import { Fold, Named, Note, Reach, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

const STATUS: Record<AdminListing["status"], string> = { draft: "Hidden", pending: "Waiting for your yes", live: "On sale", reserved: "Kept for a buyer", sold: "Sold", rejected: "Not taken", expired: "Time over" };
const MAX_PHOTOS = 12;
const thumb = (u: string): string => (/^https:\/\/(firebasestorage|storage)\.googleapis\.com\//.test(u) ? `/_next/image?url=${encodeURIComponent(u)}&w=640&q=70` : u);
export const saleName = (l: Pick<AdminListing, "year" | "make" | "model">) => `${l.year} ${l.make} ${l.model}`;
const asked = (leads: CarLead[], id: string) => leads.filter((x) => x.listingId === id && x.kind === "interest" && x.status !== "closed").length;

type Show = "sale" | "past";
/** How long buyers see a car. The studio's own cars stay until they are sold, a customer's car 60 days. */
type Long = "sold" | "30" | "60";
const LONG = [["sold", "Until sold"], ["30", "30 days"], ["60", "60 days"]] as const;
const daysOf = (l: Long) => (l === "sold" ? null : (Number(l) as 30 | 60));
export type CarSaleOpen = { kind: "car" | "lead"; id: string } | { kind: "new" };

export function CarsView(p: { listings: AdminListing[] | null; leads: CarLead[] | null; error: string | null; onOpen: (o: CarSaleOpen) => void }) {
  const [show, setShow] = useState<Show>("sale");
  const [oldLeads, setOldLeads] = useState(false);
  const all = p.listings ?? [], leads = p.leads ?? [];
  const waiting = all.filter((l) => l.status === "pending");
  const over = all.filter((l) => l.status === "expired");
  const on = (l: AdminListing) => l.status === "live" || l.status === "reserved";
  const cars = all.filter((l) => l.status !== "pending" && l.status !== "expired" && on(l) === (show === "sale"));
  const people = leads.filter((l) => oldLeads || l.status !== "closed").sort((a, b) => Number(b.status === "new") - Number(a.status === "new") || b.createdAt.localeCompare(a.createdAt));
  const wait = <p className="of-soft" role="status">Loading</p>;
  return (
    <div className="of-page">
      <h1 className="of-only-read">Cars for sale</h1>
      <div className="of-tools-row"><Chips label="Show" value={show} options={[["sale", "On sale"], ["past", "Hidden and sold"]]} onPick={setShow} /></div>
      {p.error ? <p className="of-error" role="alert">{p.error}</p> : null}
      {waiting.length ? <Sec title="Waiting for your yes"><Rows>{waiting.map((l) => <Row key={l.id} onPress={() => p.onOpen({ kind: "car", id: l.id })} {...(l.photoUrls[0] ? { pic: <img className="of-thumb" src={thumb(l.photoUrls[0])} alt="" loading="lazy" decoding="async" /> } : {})} title={saleName(l)} sub={`${formatPaise(l.askingPrice)}, from ${l.sellerName ?? "a customer"}`} end="Check" tone="go" />)}</Rows></Sec> : null}
      {over.length ? <Sec title="Time over"><p className="of-soft">Buyers no longer see these. Open one to put it back or remove it.</p><Rows>{over.map((l) => <Row key={l.id} onPress={() => p.onOpen({ kind: "car", id: l.id })} {...(l.photoUrls[0] ? { pic: <img className="of-thumb" src={thumb(l.photoUrls[0])} alt="" loading="lazy" decoding="async" /> } : {})} title={saleName(l)} sub={[formatPaise(l.askingPrice), l.expiresAt ? `ended ${formatDate(l.expiresAt)}` : ""].filter(Boolean).join(", ")} end="Open" />)}</Rows></Sec> : null}
      <div className="of-pages of-pages--two">
        <Sec title={show === "sale" ? "On sale now" : "Hidden and sold"} end={<button type="button" className="of-link" aria-label="Add a car" onClick={() => p.onOpen({ kind: "new" })}>Add</button>}>
          {!p.listings ? (p.error ? null : wait) : cars.length ? <div className="of-tiles of-tiles--wide">{cars.map((l) => {
            const n = asked(leads, l.id);
            return (
              <button key={l.id} type="button" className="of-shot" onClick={() => p.onOpen({ kind: "car", id: l.id })}>
                {l.photoUrls[0] ? <img className="of-photo" src={thumb(l.photoUrls[0])} alt="" loading="lazy" decoding="async" /> : <span className="of-photo of-photo--none">No photo yet</span>}
                <b>{saleName(l)}</b><small>{formatPaise(l.askingPrice)}{show === "past" || l.status === "reserved" ? `, ${STATUS[l.status].toLowerCase()}` : n ? `, ${n} asked` : l.expiresAt ? `, until ${formatDate(l.expiresAt)}` : ""}</small>
              </button>
            );
          })}</div> : <Note title={show === "sale" ? "No cars on sale" : "Nothing here"}>{show === "sale" ? "Add the first one." : ""}</Note>}
        </Sec>
        <Sec title="People who asked" end={<button type="button" className="of-link" aria-pressed={oldLeads} onClick={() => setOldLeads(!oldLeads)}>{oldLeads ? "Only open" : "Show closed"}</button>}>
          {!p.leads ? (p.error ? null : wait) : people.length ? <Rows>{people.map((d) => { const l = all.find((x) => x.id === d.listingId); return <Row key={d.id} onPress={() => p.onOpen({ kind: "lead", id: d.id })} title={d.buyerName} sub={`${d.kind === "report" ? "Reported " : ""}${l ? saleName(l) : "a car no longer listed"}`} end={d.status === "new" ? "Call" : d.status === "contacted" ? "Called" : "Closed"} tone={d.status === "new" ? "go" : "plain"} />; })}</Rows> : <Note title="Nobody waiting" />}
        </Sec>
      </div>
    </div>
  );
}

export function LeadPanel(p: { lead: CarLead | null; car: AdminListing | null; open: boolean; onClose: () => void; onCar: (id: string) => void; mark: (l: CarLead, s: CarLead["status"]) => Promise<unknown> }) {
  const { busy, said, run } = useSaving();
  const d = p.lead, car = p.car;
  if (!d) return null;
  return (
    <SidePanel open={p.open} title={d.buyerName} sub={d.kind === "report" ? "Reported a car" : "Wants to buy"} onClose={p.onClose}
      foot={d.status === "new" ? <button type="button" className="of-go" disabled={busy} onClick={() => void run(() => p.mark(d, "contacted"), "Marked as called.")}>{busy ? "Saving" : "I called them"}</button> : null}>
      <Reach phone={d.buyerPhone} name={d.buyerName} />
      {d.note ? <Note title="They wrote">{d.note}</Note> : null}
      <Said said={said} />
      <Rows>
        {car ? <Row onPress={() => p.onCar(car.id)} title={saleName(car)} sub={formatPaise(car.askingPrice)} end="Open" /> : null}
        <Row title="Asked" end={formatDateTime(d.createdAt)} tone="plain" />
        {d.status === "closed" ? <Row title="Closed" tone="plain" end="Done" /> : <Row onPress={() => { if (!busy) void run(() => p.mark(d, "closed"), "Closed."); }} title="Nothing more to do" end="Close it" />}
      </Rows>
    </SidePanel>
  );
}

type Form = { make: string; model: string; variant: string; year: string; km: string; fuel: ListingInput["fuel"]; gearbox: ListingInput["gearbox"]; body: string; owners: string; colour: string; area: string; price: string; description: string; insurance: string; sellerName: string; sellerPhone: string; reg: string; reserve: string; notes: string };
const blank = (): Form => ({ make: "", model: "", variant: "", year: String(new Date().getFullYear() - 3), km: "", fuel: "petrol", gearbox: "manual", body: "", owners: "1", colour: "", area: "", price: "", description: "", insurance: "", sellerName: "", sellerPhone: "", reg: "", reserve: "", notes: "" });
const formOf = (l: AdminListing): Form => ({ make: l.make, model: l.model, variant: l.variant ?? "", year: String(l.year), km: String(l.kmDriven), fuel: l.fuel, gearbox: l.gearbox, body: l.bodyType ?? "", owners: String(l.owners), colour: l.colour, area: l.area, price: String(l.askingPrice / 100), description: l.description ?? "", insurance: l.insuranceValidTill ?? "", sellerName: l.sellerName ?? "", sellerPhone: l.sellerPhone ?? "", reg: l.registrationNumber ?? "", reserve: l.reservePrice ? String(l.reservePrice / 100) : "", notes: l.adminNotes ?? "" });
const num = (s: string) => Number(s.replace(/,/g, "") || NaN);

/** The car as the server expects it, or the first thing to fix. */
export function saleInput(f: Form, status: ListingInput["status"] | null, photoPaths: string[], newPhotos = 0, listingId?: string): { input: ListingInput } | { error: string } {
  if (!f.make.trim() || !f.model.trim()) return { error: "Choose the brand and model." };
  if (!f.colour.trim()) return { error: "Choose the colour." };
  if (!(num(f.price) >= 1000)) return { error: "Type the asking price." };
  if (!Number.isInteger(num(f.year)) || !(num(f.km) >= 0) || !(num(f.owners) >= 1)) return { error: "Check the year, kilometres and owners." };
  if (!f.area.trim()) return { error: "Say which area it is in." };
  if (f.reserve.trim() && !(num(f.reserve) > 0)) return { error: "Check the lowest price." };
  if (photoPaths.length + newPhotos === 0) return { error: "Add a photo." };
  return { input: {
    ...(listingId ? { listingId } : {}), ...(status ? { status } : {}), make: f.make.trim(), model: f.model.trim(), variant: f.variant.trim() || null, year: num(f.year), kmDriven: num(f.km), fuel: f.fuel, gearbox: f.gearbox,
    bodyType: (f.body || null) as NonNullable<ListingInput["bodyType"]> | null, owners: num(f.owners), colour: f.colour.trim(), area: f.area.trim(), askingPrice: Math.round(num(f.price) * 100), description: f.description.trim() || null,
    insuranceValidTill: f.insurance || null, photoPaths, sellerName: f.sellerName.trim() || null, sellerPhone: f.sellerPhone.trim() || null, registrationNumber: f.reg.trim() || null,
    reservePrice: f.reserve.trim() ? Math.round(num(f.reserve) * 100) : null, adminNotes: f.notes.trim() || null,
  } };
}

/** Pictures of files just chosen. */
function useShots(files: File[]): string[] {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

export interface CarSaleActions {
  save: (input: ListingInput, files: File[]) => Promise<unknown>;
  review: (l: AdminListing, yes: boolean, reason?: string) => Promise<unknown>;
  /** Buyers see it, for this many days or until it is sold (null). */
  sell: (l: AdminListing, days: 30 | 60 | null) => Promise<unknown>;
  website: (l: AdminListing, photoPath: string) => Promise<unknown>;
  /** A copy is kept: Customers, All records brings it back. */
  remove: (l: AdminListing) => Promise<unknown>;
}

/** One car: add it, check it, change it or mark it sold. Mount with a new key for each. */
export function CarSalePanel(p: { car: AdminListing | null; leads: CarLead[]; open: boolean; onClose: () => void; onLead: (id: string) => void; act: CarSaleActions; /** The photo approved for the website on this visit. */ onSite: string | undefined }) {
  const car = p.car;
  const [editing, setEditing] = useState(!car);
  const [form, setForm] = useState<Form>(() => (car ? formOf(car) : blank()));
  const [files, setFiles] = useState<File[]>([]);
  const [long, setLong] = useState<Long>(car?.source === "customer" ? "60" : "sold");
  const [timing, setTiming] = useState(false);
  const [no, setNo] = useState(false);
  const [reason, setReason] = useState("");
  const [sure, setSure] = useState(false);
  const [gone, setGone] = useState(false);
  const [site, setSite] = useState(false);
  const { busy, said, run } = useSaving();
  const shots = useShots(files);
  const saved = car?.photoPaths ?? [];
  // Changing details never moves a car on or off sale. Only its own buttons do.
  const checked = saleInput(form, car ? null : "live", saved, files.length, car?.id);
  const keep = (hidden: boolean) => { if (!busy && "input" in checked) void run(() => p.act.save(hidden ? { ...checked.input, status: "draft" } : checked.input, files), "Saved.").then((ok) => { if (ok) { setFiles([]); if (car) setEditing(false); else p.onClose(); } }); };
  const field = (key: Exclude<keyof Form, "fuel" | "gearbox">, name: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => <Named name={name}><input className="of-field" disabled={busy} {...more} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></Named>;

  if (editing) {
    return (
      <SidePanel open={p.open} title={car ? saleName(car) : "Add a car"} sub={car ? "Change its details" : "For sale"} onClose={p.onClose}
        foot={<>{car ? null : <button type="button" className="of-btn" disabled={busy || "error" in checked} onClick={() => keep(true)}>Save hidden</button>}<button type="submit" form="car-sale" className="of-go" disabled={busy || "error" in checked}>{busy ? "Saving" : car ? "Save changes" : "Put it on sale"}</button></>}>
        <form id="car-sale" className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); keep(false); }}>
          <div className="of-photo-pick">
            {shots.length || car?.photoUrls.length ? <div className="of-shots">{[...(car?.photoUrls ?? []).map(thumb), ...shots].map((u, i) => <img key={u} src={u} alt={i === 0 ? "Cover photo" : `Photo ${i + 1}`} />)}</div> : null}
            {saved.length < MAX_PHOTOS ? <label className="of-btn of-file">{files.length ? `${files.length} new, choose again` : saved.length ? "Add photos" : "Choose photos"}<input type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Photos" disabled={busy} onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS - saved.length))} /></label> : null}
          </div>
          <CarFields sizes={false} car={{ make: form.make, model: form.model, color: form.colour, category: "" }} onChange={({ make, model, color }) => setForm((f) => ({ ...f, ...(make !== undefined ? { make } : {}), ...(model !== undefined ? { model } : {}), ...(color !== undefined ? { colour: color.slice(0, 40) } : {}) }))} />
          <div className="of-pair">{field("price", "Asking price, ₹", { inputMode: "numeric" })}{field("reserve", "Lowest you take, ₹", { inputMode: "numeric" })}</div>
          <div className="of-pair">{field("year", "Year", { inputMode: "numeric" })}{field("km", "Kilometres", { inputMode: "numeric" })}</div>
          <div className="of-pair">
            <Named name="Fuel"><select className="of-field" disabled={busy} value={form.fuel} onChange={(e) => setForm({ ...form, fuel: e.target.value as Form["fuel"] })}>{([["petrol", "Petrol"], ["diesel", "Diesel"], ["cng", "CNG"], ["electric", "Electric"], ["hybrid", "Hybrid"]] as const).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Named>
            <Named name="Gears"><select className="of-field" disabled={busy} value={form.gearbox} onChange={(e) => setForm({ ...form, gearbox: e.target.value as Form["gearbox"] })}><option value="manual">Manual</option><option value="automatic">Automatic</option></select></Named>
          </div>
          <div className="of-pair">{field("owners", "Owners so far", { inputMode: "numeric" })}{field("area", "Area", { placeholder: "Bopal" })}</div>
          <Named name="About it"><textarea className="of-field" rows={3} maxLength={1000} disabled={busy} value={form.description} placeholder="No phone numbers or links" onChange={(e) => setForm({ ...form, description: e.target.value })} /></Named>
          <Fold title="More about the car">
            {field("variant", "Variant")}
            <Named name="Shape"><select className="of-field" disabled={busy} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })}><option value="">Not said</option>{([["hatchback", "Hatchback"], ["sedan", "Sedan"], ["suv", "SUV"], ["muv", "Family van"], ["coupe", "Coupe"], ["other", "Other"]] as const).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Named>
            {field("insurance", "Insurance until", { type: "date" })}
          </Fold>
          <Fold title="Only you see this">
            {field("sellerName", "Seller")}{field("sellerPhone", "Seller's number", { inputMode: "tel" })}{field("reg", "Number plate")}
            <Named name="Notes"><textarea className="of-field" rows={2} maxLength={500} disabled={busy} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Named>
          </Fold>
          {"error" in checked && (form.make || files.length) ? <p className="of-soft" role="status">{checked.error}</p> : null}
          <Said said={said} />
        </form>
      </SidePanel>
    );
  }
  if (!car) return null;
  const review = car.status === "pending", selling = car.status === "live" || car.status === "reserved";
  const people = p.leads.filter((d) => d.listingId === car.id && d.status !== "closed");
  const sell = () => { if (!busy) void run(() => p.act.sell(car, daysOf(long)), "Buyers see it now.").then((ok) => { if (ok) setTiming(false); }); };
  const move = (to: NonNullable<ListingInput["status"]>, done: string) => { const c = saleInput(formOf(car), to, saved, 0, car.id); if (!busy) void run(() => ("input" in c ? p.act.save(c.input, []) : Promise.reject(new Error(`${c.error} Then try again.`))), done).then((ok) => { if (ok) setSure(false); }); };
  const facts = [car.variant, `${car.kmDriven.toLocaleString("en-IN")} km`, car.fuel === "cng" ? "CNG" : car.fuel, car.gearbox, `${car.owners} ${car.owners === 1 ? "owner" : "owners"}`, car.colour, car.area].filter(Boolean).join(", ");
  return (
    <SidePanel open={p.open} title={saleName(car)} sub={STATUS[car.status]} onClose={p.onClose}
      foot={review && !no ? <button type="button" className="of-go" disabled={busy} onClick={() => void run(() => p.act.review(car, true), "It is on sale for 60 days.")}>{busy ? "Saving" : "Put it on sale"}</button> : review || selling ? null : <button type="button" className="of-go" disabled={busy} onClick={sell}>{busy ? "Saving" : "Put it on sale"}</button>}>
      {car.photoUrls.length ? <div className="of-shots">{car.photoUrls.map((u, i) => <img key={u} src={thumb(u)} alt={`Photo ${i + 1}`} loading="lazy" decoding="async" />)}</div> : <Note title="No photo yet" />}
      <Said said={said} />
      {review ? <Note title="Before you say yes">Check the RC and any open loan.</Note> : null}
      {car.status === "rejected" && car.rejectionReason ? <Note title="Why it was not taken">{car.rejectionReason}</Note> : null}
      {review || selling ? null : <Sec title="Buyers do not see it"><p className="of-soft">{car.status === "expired" && car.expiresAt ? `Its time ended on ${formatDate(car.expiresAt)}. ` : ""}Put it back for how long?</p><Chips label="On sale for" value={long} options={LONG} onPick={setLong} /></Sec>}
      {selling ? <Rows>
        <Row onPress={() => setTiming(!timing)} title="Buyers see it" sub={car.expiresAt ? `Until ${formatDate(car.expiresAt)}` : "Until it is sold"} end={timing ? "Close" : "Change"} />
        <Row onPress={() => move("draft", "Hidden. Buyers do not see it.")} title="Stop showing it" sub="It stays under Hidden and sold" end="Hide" />
      </Rows> : null}
      {selling && timing ? <Sec title="Show it for how long, from today?"><Chips label="On sale for" value={long} options={LONG} onPick={setLong} /><div className="of-under"><button type="button" className="of-btn" disabled={busy} onClick={sell}>{busy ? "Saving" : "Save"}</button></div></Sec> : null}
      <div className="of-card of-sum"><div><span>{facts}</span></div><div className="of-sum-all"><span>Asking price</span><b>{formatPaise(car.askingPrice)}</b></div>{car.reservePrice ? <div><span>Lowest you take</span><span>{formatPaise(car.reservePrice)}</span></div> : null}</div>
      {people.length ? <Sec title="People who asked"><Rows>{people.map((d) => <Row key={d.id} onPress={() => p.onLead(d.id)} title={d.buyerName} sub={d.kind === "report" ? "Reported it" : formatDate(d.createdAt)} end={d.status === "new" ? "Call" : "Called"} tone={d.status === "new" ? "go" : "plain"} />)}</Rows></Sec> : null}
      {car.sellerName || car.sellerPhone || car.registrationNumber || car.adminNotes ? <Sec title="Only you see this"><Rows>{car.sellerName || car.sellerPhone ? <Row title={car.sellerName ?? "Seller"} sub={car.sellerPhone ?? "No number"} /> : null}{car.registrationNumber ? <Row title="Number plate" end={formatPlate(car.registrationNumber)} tone="plain" /> : null}{car.adminNotes ? <Row title="Notes" sub={car.adminNotes} /> : null}</Rows>{car.sellerPhone ? <div className="of-under"><Reach phone={car.sellerPhone} name={car.sellerName ?? "the seller"} /></div> : null}</Sec> : null}
      {review ? (no ? (
        <Sec title="Not this one">
          <div className="of-write">
            <input className="of-field" aria-label="Why, for the seller" placeholder="Why? The seller reads this" maxLength={300} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="of-pair"><button type="button" className="of-btn" disabled={busy} onClick={() => setNo(false)}>Go back</button><button type="button" className="of-go" disabled={busy || !reason.trim()} onClick={() => void run(() => p.act.review(car, false, reason.trim()), "The seller can see why.").then((ok) => { if (ok) setNo(false); })}>Tell the seller</button></div>
          </div>
        </Sec>
      ) : <Rows><Row onPress={() => setNo(true)} title="Not this one" sub="The seller is told why" end="Say no" /></Rows>) : (
        <Rows>
          <Row onPress={() => { setForm(formOf(car)); setEditing(true); }} title="Change the details" end="Edit" />
          {saved.length ? <Row onPress={() => setSite(!site)} title="Photo on the website" sub={p.onSite ? "Chosen" : "One photo, never the price"} end={site ? "Close" : "Choose"} /> : null}
          {selling ? <Row onPress={() => move(car.status === "reserved" ? "live" : "reserved", car.status === "reserved" ? "Open to buyers again." : "Kept for a buyer.")} title={car.status === "reserved" ? "Kept for a buyer" : "Keep it for a buyer"} end={car.status === "reserved" ? "Open again" : "Keep"} /> : null}
          {selling ? (sure ? <Row onPress={() => move("sold", "Sold.")} title="Mark it sold?" sub="Buyers stop seeing it" end="Yes, sold" tone="late" /> : <Row onPress={() => setSure(true)} title="It is sold" end="Mark sold" />) : null}
        </Rows>
      )}
      {no ? null : <Rows>{gone
        ? <Row onPress={() => { if (!busy) void run(() => p.act.remove(car), "Removed.").then((ok) => { if (ok) p.onClose(); }); }} title="Remove this car?" sub="Customers, All records brings it back" end="Yes, remove" tone="late" />
        : <Row onPress={() => setGone(true)} title="A test or a mistake" end="Remove" />}</Rows>}
      {site && !review ? (
        <Sec title="Which photo?">
          <p className="of-soft">No plate, people or papers in it.</p>
          <div className="of-tiles">{saved.map((path, i) => <button key={path} type="button" className="of-shot" disabled={busy || p.onSite === path} aria-label={`Use photo ${i + 1} on the website`} onClick={() => void run(() => p.act.website(car, path), "On the website.")}><img className="of-photo" src={thumb(car.photoUrls[i] ?? "")} alt="" loading="lazy" decoding="async" /><small>{p.onSite === path ? "On the website" : "Use this"}</small></button>)}</div>
        </Sec>
      ) : null}
    </SidePanel>
  );
}
