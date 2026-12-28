"use client";

import { useCallback, useEffect, useState } from "react";
import type { CarLead } from "@autodeck/core";
import { approveListingPhoto, listAllListings, listLeads, reviewListing, saveListing, setLeadStatus, uploadListingPhoto, type AdminListing } from "../../../lib/carsale-service";
import { removeTestRecords } from "../../../lib/test-records-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { CarSalePanel, CarsView, LeadPanel, type CarSaleOpen } from "../../../experience/CarsView";

export default function CarsPage() {
  const { claims } = useAdminAuth();
  const [listings, setListings] = useState<AdminListing[] | null>(null);
  const [leads, setLeads] = useState<CarLead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onSite, setOnSite] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<CarSaleOpen | null>(null);
  // The last car opened stays drawn while its panel slides away.
  const [shown, setShown] = useState(false);

  const load = useCallback(async () => {
    try { const [a, b] = await Promise.all([listAllListings(), listLeads()]); setListings(a); setLeads(b); setError(null); }
    catch { setError("Cars could not load. Check your internet and refresh."); }
  }, []);
  useEffect(() => { if (claims) void load(); }, [claims, load]);
  const then = async (work: Promise<unknown>) => { await work; await load(); };
  const pick = (o: CarSaleOpen) => { setOpen(o); setShown(true); };
  const shut = () => setShown(false);

  const car = open?.kind === "car" ? listings?.find((l) => l.id === open.id) ?? null : null;
  const lead = open?.kind === "lead" ? leads?.find((l) => l.id === open.id) ?? null : null;
  return (
    <>
      <CarsView listings={listings} leads={leads} error={error} onOpen={pick} />
      <CarSalePanel key={car ? car.id : `new:${listings?.length ?? 0}`} car={car} leads={leads ?? []} open={shown && (open?.kind === "new" || !!car)} onClose={shut} onLead={(id) => pick({ kind: "lead", id })} onSite={car ? onSite[car.id] : undefined}
        act={{
          save: (input, files) => then((async () => { const added = await Promise.all(files.map(uploadListingPhoto)); await saveListing({ ...input, photoPaths: [...input.photoPaths, ...added] }); })()),
          review: (l, yes, reason) => then(reviewListing(l.id, yes ? "approve" : "reject", reason)),
          remove: (l) => then((async () => {
            const chosen = { customerIds: [], bookingIds: [], walkinIds: [], listingIds: [l.id] }, plan = await removeTestRecords(chosen);
            if (plan.stops[0]) throw new Error(plan.stops[0]);
            await removeTestRecords(chosen, plan.key);
          })()),
          website: async (l, path) => { await approveListingPhoto(l.id, path); setOnSite((s) => ({ ...s, [l.id]: path })); },
        }} />
      <LeadPanel key={`lead:${lead?.id ?? ""}`} lead={lead} car={listings?.find((l) => l.id === lead?.listingId) ?? null} open={shown && !!lead} onClose={shut} onCar={(id) => pick({ kind: "car", id })} mark={(l, s) => then(setLeadStatus(l.id, s))} />
    </>
  );
}
