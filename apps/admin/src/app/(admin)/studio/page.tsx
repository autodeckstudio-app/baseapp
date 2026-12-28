"use client";

import { useCallback, useEffect, useState } from "react";
import { carsBookedOn } from "../../../lib/bookings-service";
import { FIRST_STUDIO_ID, type StudioConfig } from "@autodeck/core";
import { BayPanel, DaysOffPanel, HoursPanel, StudioNamePanel, StudioView, type StudioOpen } from "../../../experience/StudioView";
import { BookingRulesPanel } from "../../../experience/BookingRulesPanel";
import { SidePanel } from "../../../experience/SidePanel";
import { addHoliday, getStudioConfig, removeHoliday, saveBookingRules, updateStudioSettings, upsertBay } from "../../../lib/studio-service";
import { useAudit } from "../../../lib/use-audit";
import { ComplaintLogPanel } from "../../../components/ComplaintLogPanel";
import { CustomerCopiesPanel } from "../../../components/CustomerCopiesPanel";
import { OldMessagesPanel } from "../../../components/OldMessagesPanel";
import { InvoiceIdentityPanel } from "../../../components/InvoiceIdentityPanel";

export default function StudioPage() {
  const studioId = FIRST_STUDIO_ID;
  const [config, setConfig] = useState<StudioConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<StudioOpen | null>(null);
  const [bayId, setBayId] = useState<string | null>(null);
  const { entries, who, labels } = useAudit(false);

  const load = useCallback(async () => {
    try { const c = await getStudioConfig(studioId); setConfig(c); setError(c ? null : "The studio is not set up yet."); }
    catch { setError("The studio could not load. Check your internet and refresh."); }
  }, [studioId]);
  useEffect(() => { void load(); }, [load]);
  const then = async (work: Promise<unknown>) => { await work; await load(); };
  const shut = () => setOpen(null);
  const bay = config?.bays.find((b) => b.id === bayId) ?? null;
  return (
    <>
      <StudioView config={config} error={error} changes={entries} who={who} labels={labels} onOpen={(o) => { setBayId(null); setOpen(o); }} onBay={(id) => { setBayId(id); setOpen("bay"); }} />
      {config ? (
        <>
          <HoursPanel config={config} open={open === "hours"} onClose={shut} save={(operatingHours) => then(updateStudioSettings({ studioId, operatingHours }))} />
          <DaysOffPanel booked={(d) => carsBookedOn(config.tenantId, d)} days={config.holidays} open={open === "off"} onClose={shut} add={(d) => then(addHoliday(studioId, d))} remove={(d) => then(removeHoliday(studioId, d))} />
          <BayPanel key={bay?.id ?? `new:${config.bays.length}`} bay={bay} open={open === "bay"} onClose={shut} save={(b) => then(upsertBay({ studioId, ...b }))} />
          <BookingRulesPanel config={config} open={open === "rules"} onClose={shut} save={(rules) => then(saveBookingRules(studioId, rules))} />
          <StudioNamePanel name={config.name} open={open === "name"} onClose={shut} save={(name) => then(updateStudioSettings({ studioId, name }))} />
          <SidePanel open={open === "bill"} title="On your bills" sub="New bills only" onClose={shut}><InvoiceIdentityPanel config={config} onSaved={() => void load()} /></SidePanel>
        </>
      ) : null}
      <SidePanel open={open === "office"} title="Office tools" onClose={shut}><ComplaintLogPanel /><OldMessagesPanel /><CustomerCopiesPanel /></SidePanel>
    </>
  );
}
