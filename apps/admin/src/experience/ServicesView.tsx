"use client";

// Services: the menu customers book from, one card for each part of it. A tap opens the service in the side panel.
// What is saved here waits as a change until it is checked and published (CatalogueReview).
import { Fragment, useEffect, useState, type ReactNode } from "react";
import type { BayType, Service, ServiceCategory, VehicleCategory, WarrantyDurationUnit } from "@autodeck/core";
import { formatDuration, PROTECTION_LEVELS, brandsOf, levelOfService, sameBrand, serviceBrand, alignedCustomerPriceLabel, alignedCustomerWarranty, SERVICE_HOMES, alignedCustomerServices, isOnCustomerMenu, servicePlacement, referencePlacement, referenceChoices } from "@autodeck/core";
import type { IconName } from "@autodeck/ui/theme";
import { formatPaise } from "../lib/format";
import { uploadServiceImage } from "../lib/service-image";
import { Chips } from "./floor-view";
import { Icon } from "./Icon";
import { Fold, Named, Note, Row, Rows, Sec, Tick } from "./office-kit";
import { EMPTY_SERVICE, draftFromService, toServicePayload, promoteEnquiryDraft, type ServiceDraft, type ServicePayload } from "./services-draft";
import { CATEGORY_NAME } from "./service-kind-names";
import { isShelfProduct } from "./OrdersView";
import { SidePanel } from "./SidePanel";

// Same order the customer app shows.
const CATEGORIES: ServiceCategory[] = ["washing", "ceramic", "coating", "ppf", "garage", "modifications", "pickup", "tinting", "inspection", "other"];
const SIZE_NAME: Record<VehicleCategory, string> = { hatchback: "Hatchback", sedan: "Sedan", suv: "SUV", luxury: "SUV (old)", commercial: "Commercial", van: "MUV / XUV" };
const SIZES = Object.keys(SIZE_NAME) as VehicleCategory[];
const BAY_NAME: Record<BayType, string> = { wash: "Wash bay", protection: "Protection bay", general: "Garage bay" };
const UNIT_NAME: Record<WarrantyDurationUnit, string> = { days: "Days", months: "Months", years: "Years", lifetime: "Lifetime" };
const HOME_ICON: Record<string, IconName> = { paint: "ceramic", detailing: "coating", washing: "wash", garage: "inspect" };

type Menu = NonNullable<ServiceDraft["customerMenu"]>;
const NO_MENU: Menu = { home: "washing", family: "", priceMode: "fixed", priceNote: "", priceCondition: "" };

function warranty(s: Service): string | null { return isOnCustomerMenu(s) ? alignedCustomerWarranty(s).warrantyLabel : s.warrantyLabel; }

export function ServicesView(p: {
  services: Service[];
  onOpenLive?:(service?:Service)=>boolean|void;
  onCloseDraft?:()=>void;
  incomingDraft?: {key:string;value:ServiceDraft}|null;
  loading: boolean;
  error: string | null;
  message: string | null;
  busy: boolean;
  onSave: (serviceId: string | null, payload: ServicePayload) => void | Promise<boolean>;
  onToggle: (s: Service) => void;
  /** What waits to be published, above the menu. */
  notices?: ReactNode;
}) {
  const [cat, setCat] = useState<string>("");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<ServiceDraft | null>(null);
  useEffect(()=>{if(p.incomingDraft)setDraft(p.incomingDraft.value)},[p.incomingDraft?.key]);
  const [sure, setSure] = useState(false);
  const q = search.trim().toLowerCase();
  const menu=alignedCustomerServices(p.services);
  const references=referenceChoices(p.services);
  const storedCount=p.services.filter(s=>s.catalogueEntryKind==='enquiry'?!references.some(r=>r.key===s.referenceKey):!isOnCustomerMenu(s)).length;
  const displayHome=(s:Service)=>isOnCustomerMenu(s)?servicePlacement(s)!.home:'stored';
  const rows=p.services.filter(s=>s.catalogueEntryKind!=='enquiry'&&(cat==='stored'?displayHome(s)==='stored':isOnCustomerMenu(s)&&(!cat||displayHome(s)===cat))&&(!q||`${s.name} ${s.brand??''} ${servicePlacement(s)?.family??''}`.toLowerCase().includes(q)));
  const storedReferences=cat==='stored'?p.services.filter(s=>s.catalogueEntryKind==='enquiry'&&!references.some(r=>r.key===s.referenceKey)&&(!q||`${s.name} ${s.brand??''}`.toLowerCase().includes(q))):[];
  const refRows=(cat==='stored'?[]:references).filter(r=>(!cat||referencePlacement(r).home===cat)&&(!q||`${r.name} ${r.brand??''} ${referencePlacement(r).family}`.toLowerCase().includes(q)));
  const present=[...SERVICE_HOMES.map(h=>h.key)].filter(key=>p.services.some(s=>displayHome(s)===key)||references.some(r=>referencePlacement(r).home===key));
  // Protection is four kinds of work, so it is four short lists, lightest to strongest.
  const levelOf=(s:Service)=>levelOfService(s)?.name??'Other protection';
  const refLevel=(r:Parameters<typeof referencePlacement>[0])=>PROTECTION_LEVELS.find(l=>l.name===referencePlacement(r).family)?.name??'Other protection';
  const homes=(cat==='stored'?['stored']:present).filter(key=>storedReferences.length>0||rows.some(s=>displayHome(s)===key)||refRows.some(r=>referencePlacement(r).home===key));
  const sections=homes.flatMap((home)=>home!=='paint'?[{key:home,home,title:'',level:null as string|null}]:[...PROTECTION_LEVELS.map(l=>l.name),'Other protection'].filter(level=>rows.some(s=>displayHome(s)==='paint'&&levelOf(s)===level)||refRows.some(r=>referencePlacement(r).home==='paint'&&refLevel(r)===level)).map(level=>({key:level,home,title:level,level:level as string|null})));
  // Under each protection comes the brand, and under the brand its products. One brand needs no second heading.
  const brandsIn=(home:string,level:string|null):{name:string|null;only:((brand:string|null)=>boolean)|null}[]=>{
    if(!level||level==='Other protection')return[{name:null,only:null}];
    const own=rows.filter(s=>displayHome(s)===home&&levelOf(s)===level),asked=refRows.filter(r=>referencePlacement(r).home===home&&refLevel(r)===level);
    const names=[...brandsOf(own).map(b=>b.name),...asked.map(r=>r.brand??null)].filter((n,i,all)=>all.findIndex(x=>sameBrand(x,n))===i);
    return names.map(n=>({name:n??'No brand set',only:(brand:string|null)=>sameBrand(brand,n)}));
  };
  const brandNames=[...new Set(p.services.flatMap(s=>serviceBrand(s)??[]))].sort((a,b)=>a.localeCompare(b));
  const groupLabel=(key:string)=>SERVICE_HOMES.find(h=>h.key===key)?.label??'Not on the menu';
  const result = draft ? toServicePayload(draft) : null;
  const set = (patch: Partial<ServiceDraft>) => draft && setDraft({ ...draft, ...patch });
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try { const url = await uploadServiceImage(file); setDraft((d) => (d ? { ...d, imageUrl: url, imageChanged: true } : d)); }
    catch (e) { setPhotoError(e instanceof Error ? e.message : "Upload failed. Try again."); }
    finally { setPhotoBusy(false); }
  };

  const open = (s?: Service) => { setSure(false); setPhotoError(null); if (!s) { p.onOpenLive?.(); setDraft(EMPTY_SERVICE); } else if (!p.onOpenLive?.(s)) setDraft(draftFromService(s)); };
  const shut = () => { setDraft(null); p.onCloseDraft?.(); };
  const live = draft?.serviceId ? p.services.find((s) => s.id === draft.serviceId) : undefined;
  const enquiry = draft?.catalogueEntryKind === "enquiry";
  const looked = draft?.priceMode === "inspection";
  const setMenu = (patch: Partial<Menu>) => draft && set({ customerMenu: { ...NO_MENU, ...draft.customerMenu, ...patch } });
  const setTip = (tips: string[]) => set({ careTips: tips });
  const swapTips = (a: number, b: number) => { const n = [...(draft?.careTips ?? [])], x = n[a], y = n[b]; if (x === undefined || y === undefined) return; n[a] = y; n[b] = x; setTip(n); };
  const pic = (s: Service) => s.imageUrl ? <img className="of-thumb" src={s.imageUrl} alt="" loading="lazy" decoding="async" /> : <span className="of-glyph" aria-hidden="true"><Icon name={HOME_ICON[displayHome(s)] ?? "tools"} size={24} /></span>;
  const price = (s: Service) => isOnCustomerMenu(s) ? alignedCustomerPriceLabel(s) : s.priceOnRequest ? "Quote" : `${s.priceFrom || s.vehicleCategoryPricing.length > 0 ? "From " : ""}${formatPaise(s.basePrice)}`;
  const line = (s: Service) => [s.brand && !s.name.toLowerCase().startsWith(s.brand.toLowerCase()) ? s.brand : "", s.estimatedDurationMinutes ? formatDuration(s.estimatedDurationMinutes) : "", warranty(s) ?? "", s.internalRating ? `Staff rating ${s.internalRating}` : "", !s.active ? "Hidden" : isOnCustomerMenu(s) ? "" : "Not on the menu"].filter(Boolean).join(", ");
  const refName = (r: { brand?: string | null; name: string }) => (r.brand && !r.name.toLowerCase().startsWith(r.brand.toLowerCase()) ? `${r.brand} ${r.name}` : r.name);
  const shown = rows.length + refRows.length + storedReferences.length;

  return (
    <div className="of-page">
      <h1 className="of-only-read">Services and prices</h1>
      <div className="of-tools-row">
        <Chips label="Show" value={cat} options={[["", "All"], ...present.map((c): [string, string] => [c, groupLabel(c)]), ...(storedCount ? [["stored", "Not on the menu"] as [string, string]] : [])]} onPick={setCat} />
        <input className="of-field" type="search" aria-label="Search services" placeholder="Service or brand" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type="button" className="of-go of-go--small" onClick={() => open()}>Add a service</button>
      </div>
      {p.error ? <p className="of-error" role="alert">{p.error}</p> : null}
      {p.message ? <p className="of-soft" role="status">{p.message}</p> : null}
      {p.notices}
      {p.loading ? <p className="of-soft" role="status">Loading</p> : shown === 0 ? (
        <Note title={p.services.length ? "Nothing matches" : "Your menu is empty"}>{p.services.length ? "Try another part or fewer letters." : "Add your first service so customers can book it."}</Note>
      ) : (
        <div className="of-pages">
          {sections.map(({ key, home: g, title, level }) => (
            <Sec key={key} title={title || groupLabel(g)}>
              {brandsIn(g, level).map(({ name, only }) => <Fragment key={name ?? "all"}>
              {name ? <h3 className="of-brand">{name}</h3> : null}
              <Rows>
                {rows.filter((s) => displayHome(s) === g && (!level || levelOf(s) === level) && (!only || only(serviceBrand(s)))).map((s) => <Row key={s.id} onPress={() => open(s)} pic={pic(s)} title={s.name} sub={line(s)} end={price(s)} tone="plain" />)}
                {refRows.filter((r) => referencePlacement(r).home === g && (!level || refLevel(r) === level) && (!only || only(r.brand ?? null))).map((r) => {
                  const record = p.services.find((s) => s.catalogueEntryKind === "enquiry" && s.referenceKey === r.key);
                  return <Row key={`reference:${r.key}`} {...(record ? { onPress: () => open(record) } : {})} pic={<span className="of-glyph" aria-hidden="true"><Icon name={HOME_ICON[g] ?? "tools"} size={24} /></span>} title={refName(r)} sub="Customers ask, you quote" end="Quote" tone="plain" />;
                })}
                {g === "stored" ? storedReferences.map((s) => <Row key={s.id} onPress={() => open(s)} title={s.name} sub="Quote only, removed. Old quotes are kept." end="Open" />) : null}
              </Rows>
              </Fragment>)}
            </Sec>
          ))}
        </div>
      )}

      <SidePanel open={!!draft} title={draft ? draft.name || "New service" : ""} sub="Customers see this after you publish" onClose={shut}
        foot={draft ? <button type="submit" form="service-editor" className="of-go" disabled={p.busy || !result?.ok}>{p.busy ? "Saving" : "Save changes"}</button> : null}>
        {draft ? (
          <form id="service-editor" className="of-write of-write--wide" onSubmit={async (e) => { e.preventDefault(); if (result?.ok && !p.busy) { const saved = await p.onSave(draft.serviceId, result.payload); if (saved !== false) setDraft(null); } }}>
            {p.error ? <p className="of-error" role="alert">{p.error}</p> : null}
            {enquiry ? <div className="of-card of-answer"><b>Quote only</b><p className="of-soft">Customers ask for this one. It has no price or time to book.</p><button type="button" className="of-btn" onClick={() => setDraft(promoteEnquiryDraft(draft))}>Give it a price</button></div> : null}
            <div className="of-photo-pick">
              {draft.imageUrl ? <img className="of-photo" src={draft.imageUrl} alt="Service photo" /> : <p className="of-none">No photo yet. The standard picture shows.</p>}
              <div className="of-btns">
                <label className="of-btn of-file">{photoBusy ? "Uploading" : draft.imageUrl ? "Change photo" : "Add a photo"}<input type="file" accept="image/*" disabled={photoBusy} onChange={(e) => void pickPhoto(e.target.files?.[0])} aria-label="Upload service photo" /></label>
                {draft.imageUrl ? <button type="button" className="of-link" onClick={() => set({ imageUrl: "", imageChanged: true })}>Remove photo</button> : null}
              </div>
              {photoError ? <p className="of-error" role="alert">{photoError}</p> : null}
            </div>
            <Named name="Name"><input className="of-field" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ceramic coat" /></Named>
            <Named name="How the price shows">
              <select className="of-field" disabled={enquiry} value={draft.priceMode} onChange={(e) => { const mode = e.target.value as ServiceDraft["priceMode"]; set({ priceMode: mode, ...(mode === "inspection" ? { priceRupees: "0", minutes: "0", sizes: [], washEligible: false, priceEstimate: false } : looked ? { priceRupees: "", minutes: "60" } : {}) }); }}>
                <option value="fixed">Exact price</option><option value="from">From this price</option><option value="consult">No price, we quote</option><option value="inspection">Bring the car, we look first</option>
              </select>
            </Named>
            {looked ? <p className="of-soft">Customers bring the car to the studio. No online booking, price or time.</p> : (
              <div className="of-pair">
                <Named name={draft.priceMode === "consult" ? "Your own guide, ₹" : "Price, ₹"}><input className="of-field" disabled={enquiry} inputMode="decimal" value={draft.priceRupees} onChange={(e) => set({ priceRupees: e.target.value })} placeholder="1299" /></Named>
                <Named name="Takes, minutes"><input className="of-field" disabled={enquiry} inputMode="numeric" value={draft.minutes} onChange={(e) => set({ minutes: e.target.value })} /></Named>
              </div>
            )}
            <Named name="What is included" hint="One line about it, then each thing you do on its own line."><textarea className="of-field" rows={5} value={draft.description} onChange={(e) => set({ description: e.target.value })} /></Named>
            {draft.category === "ppf" ? (
              <Sec title="Bigger cars">
                <div className="of-card of-answer">
                  <p className="of-soft">Add extra price and time by car size.</p>
                  {draft.sizes.map((r, i) => {
                    const change = (patch: Partial<typeof r>) => set({ sizes: draft.sizes.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                    return (
                      <div key={i} className="of-size">
                        <select className="of-field" value={r.vehicleCategory} aria-label="Car size" onChange={(e) => change({ vehicleCategory: e.target.value as VehicleCategory })}>{SIZES.filter((z) => z !== "luxury" || r.vehicleCategory === "luxury").map((z) => <option key={z} value={z}>{SIZE_NAME[z]}</option>)}</select>
                        <button type="button" className="of-link" aria-label={`Remove ${SIZE_NAME[r.vehicleCategory]}`} onClick={() => set({ sizes: draft.sizes.filter((_, j) => j !== i) })}>Remove</button>
                        <input className="of-field" inputMode="decimal" aria-label="Extra price in rupees" placeholder="Extra ₹" value={r.extraRupees} onChange={(e) => change({ extraRupees: e.target.value })} />
                        <input className="of-field" inputMode="numeric" aria-label="Extra minutes" placeholder="Extra minutes" value={r.extraMinutes} onChange={(e) => change({ extraMinutes: e.target.value })} />
                      </div>
                    );
                  })}
                  <button type="button" className="of-btn" onClick={() => set({ sizes: [...draft.sizes, { vehicleCategory: SIZES.find((z) => !draft.sizes.some((x) => x.vehicleCategory === z)) ?? "suv", extraRupees: "", extraMinutes: "" }] })}>Add a size rule</button>
                </div>
              </Sec>
            ) : (
              <p className="of-soft">One price for every car; size rules apply only to PPF.{draft.sizes.length > 0 ? " Size rules saved earlier on this service are kept, not shown, and not used for pricing." : ""}</p>
            )}

            <Fold title="Where it shows">
              <Named name="Part of the menu"><select className="of-field" value={draft.customerMenu?.home ?? ""} onChange={(e) => setMenu({ home: e.target.value as Menu["home"] })}><option value="">Choose</option>{SERVICE_HOMES.map((h) => <option key={h.key} value={h.key}>{h.label}</option>)}</select></Named>
              <Named name="Group"><input className="of-field" value={draft.customerMenu?.family ?? ""} onChange={(e) => setMenu({ family: e.target.value })} placeholder="Exterior wash" /></Named>
              <div className="of-pair">
                <Named name="Kind"><select className="of-field" value={draft.category} onChange={(e) => set({ category: e.target.value as ServiceCategory })}>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_NAME[c]}</option>)}</select></Named>
                <Named name="Brand"><input className="of-field" list="service-brands" value={draft.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="Garware" /><datalist id="service-brands">{brandNames.map((b) => <option key={b} value={b} />)}</datalist></Named>
              </div>
              <div className="of-pair">
                <Named name="Place in the list"><input className="of-field" inputMode="numeric" value={draft.displayOrder} onChange={(e) => set({ displayOrder: e.target.value })} /></Named>
                <Named name="Film covers"><select className="of-field" value={draft.coverageLevel} onChange={(e) => set({ coverageLevel: e.target.value as ServiceDraft["coverageLevel"] })}><option value="">Not a film</option><option value="high_impact">High-impact kit</option><option value="full_front">Full front</option><option value="full_body">Full body</option></select></Named>
              </div>
            </Fold>
            {draft.priceMode !== "fixed" && !enquiry ? (
              <Fold title="Words beside the price">
                {draft.customerMenu ? <>
                  <Named name="Price note customers see"><textarea className="of-field" rows={3} value={draft.customerMenu.priceNote} onChange={(e) => setMenu({ priceNote: e.target.value })} maxLength={700} /></Named>
                  <Named name="Price depends on"><input className="of-field" value={draft.customerMenu.priceCondition} onChange={(e) => setMenu({ priceCondition: e.target.value })} maxLength={200} /></Named>
                </> : null}
                {!looked ? <Tick on={draft.priceEstimate === true} label="Only an estimate, the studio confirms the final price" onChange={(v) => set({ priceEstimate: v })} /> : null}
              </Fold>
            ) : null}
            <Fold title="Bay and washes">
              <Named name="Needs"><select className="of-field" value={draft.bay} onChange={(e) => set({ bay: e.target.value as BayType })}>{(Object.keys(BAY_NAME) as BayType[]).map((b) => <option key={b} value={b}>{BAY_NAME[b]}</option>)}</select></Named>
              <Tick on={draft.washEligible} label="Club members can use a free wash on it" onChange={(v) => set({ washEligible: v })} />
              <Tick on={draft.standaloneExteriorWash} label="This is the exterior wash on its own" onChange={(v) => set({ standaloneExteriorWash: v })} />
              <Tick on={draft.includesExteriorWash} label="An exterior wash is already included" onChange={(v) => set({ includesExteriorWash: v })} />
              <p className="of-soft">A wash is never charged next to a service that includes one. Ceramic, PPF and wraps always do.</p>
            </Fold>
            <Fold title="Warranty">
              <Named name="What it is called"><input className="of-field" value={draft.warrantyLabel} onChange={(e) => set({ warrantyLabel: e.target.value })} placeholder="5-year film warranty" /></Named>
              <div className="of-pair">
                <Named name="Counted in"><select className="of-field" value={draft.warrantyUnit} onChange={(e) => { const u = e.target.value as WarrantyDurationUnit | ""; set({ warrantyUnit: u, warrantyValue: u === "lifetime" || u === "" ? "" : draft.warrantyValue }); }}><option value="">No warranty</option>{(Object.keys(UNIT_NAME) as WarrantyDurationUnit[]).map((u) => <option key={u} value={u}>{UNIT_NAME[u]}</option>)}</select></Named>
                <Named name="How many"><input className="of-field" inputMode="numeric" value={draft.warrantyValue} disabled={!draft.warrantyUnit || draft.warrantyUnit === "lifetime"} onChange={(e) => set({ warrantyValue: e.target.value })} placeholder="5" /></Named>
              </div>
            </Fold>
            <Fold title="Care tips after the visit">
              {draft.careTips.map((tip, i) => (
                <div key={i} className="of-answer">
                  <input className="of-field" aria-label={`Tip ${i + 1}`} value={tip} maxLength={200} onChange={(e) => setTip(draft.careTips.map((t, j) => (j === i ? e.target.value : t)))} placeholder="Wipe bird droppings off early" />
                  <div className="of-btns">
                    <button type="button" className="of-link" disabled={i === 0} aria-label={`Move tip ${i + 1} up`} onClick={() => swapTips(i - 1, i)}>Up</button>
                    <button type="button" className="of-link" disabled={i === draft.careTips.length - 1} aria-label={`Move tip ${i + 1} down`} onClick={() => swapTips(i + 1, i)}>Down</button>
                    <button type="button" className="of-link" aria-label={`Remove tip ${i + 1}`} onClick={() => setTip(draft.careTips.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                </div>
              ))}
              {draft.careTips.length < 12 ? <button type="button" className="of-btn" onClick={() => setTip([...draft.careTips, ""])}>Add a tip</button> : null}
            </Fold>
            <Fold title="For staff only">
              <Named name="Staff rating"><select className="of-field" value={draft.internalRating ?? ""} onChange={(e) => set({ ratingChanged: true, internalRating: e.target.value ? (e.target.value as "A" | "B" | "C" | "D") : null })}><option value="">Not rated</option>{["A", "B", "C", "D"].map((r) => <option key={r} value={r}>{r}</option>)}</select></Named>
              {draft.internalNotes ? <Named name="Notes"><textarea className="of-field" rows={3} value={draft.internalNotes} readOnly /></Named> : null}
            </Fold>
            {result && !result.ok && draft.name ? <p className="of-error">{result.problem}</p> : null}
            {live && isShelfProduct(live) ? <Rows><Row href={`/orders?product=${encodeURIComponent(live.id)}`} title="Stock and vendor" sub="On the shelf, tell me at, what it costs us" end="Open" /></Rows> : null}
            {live ? <Rows>{sure
              ? <Row onPress={() => { if (!p.busy) { p.onToggle(live); shut(); } }} title={live.active ? "Take it off the menu?" : "Put it back on the menu?"} sub="Live after you publish. Past bookings and bills stay." end={live.active ? "Yes, take off" : "Yes, put back"} tone={live.active ? "late" : "act"} />
              : <Row onPress={() => setSure(true)} title={live.active ? "On the menu" : "Not on the menu"} end={live.active ? "Take off" : "Put back"} />}</Rows> : null}
          </form>
        ) : null}
      </SidePanel>
    </div>
  );
}
