"use client";

// Services and prices. Save makes a change live at once, everywhere; there is no draft and no publish step.
import { useCallback, useEffect, useMemo, useState } from "react";
import { FIRST_TENANT_ID, type Service } from "@autodeck/core";
import { OldChanges } from "../../../experience/OldChanges";
import { ServicesView } from "../../../experience/ServicesView";
import { preserveUneditedServiceFields } from "../../../experience/service-edit-preservation";
import { draftFromService, toServicePayload, type ServicePayload } from "../../../experience/services-draft";
import { useAdminAuth } from "../../../lib/auth-context";
import { bayHoursChanges } from "../../../lib/bay-hours";
import { getServicesIncludingHidden } from "../../../lib/catalogue-service";
import { getOldChanges, saveServices, type OldChange, type ServiceSave } from "../../../lib/service-save";

const why = (e: unknown): string => (e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : "That was not saved. Try again.");

export default function ServicesPage() {
  const { claims } = useAdminAuth();
  if (claims?.tenantId !== FIRST_TENANT_ID || claims.role !== "admin") return <p className="of-soft">Sign in with the owner account to see services.</p>;
  return <Services />;
}

function Services() {
  const [services, setServices] = useState<Service[] | null>(null);
  const [old, setOld] = useState<OldChange[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await getServicesIncludingHidden();
      setServices(list.sort((a, b) => a.displayOrder - b.displayOrder));
    } catch { setError("Services could not load. Refresh to try again."); }
    // Changes that waited from the old Publish button. The menu works without them.
    await getOldChanges().then(setOld, () => undefined);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function save(items: ServiceSave[], removeDrafts: string[], done: string): Promise<boolean> {
    setBusy(true); setError(null); setStatus(null);
    try {
      await saveServices({ items, removeDrafts });
      setStatus(done);
      await load();
      return true;
    } catch (e) { setError(why(e)); return false; }
    finally { setBusy(false); }
  }

  const onSave = (serviceId: string | null, payload: ServicePayload) => {
    const source = serviceId ? services?.find((s) => s.id === serviceId) : undefined;
    return save([{ serviceId, expectedUpdatedAt: source?.updatedAt ?? null, payload: source ? preserveUneditedServiceFields(payload, source) : payload }], [], `${payload.name} is saved and live.`);
  };
  const onToggle = (s: Service) => {
    const made = toServicePayload(draftFromService(s));
    if (!made.ok) { setError(made.problem); return; }
    void save([{ serviceId: s.id, expectedUpdatedAt: s.updatedAt, payload: { ...preserveUneditedServiceFields(made.payload, s), active: !s.active } }], [], s.active ? `${s.name} is off the menu.` : `${s.name} is back on the menu.`);
  };

  const hours = useMemo(() => bayHoursChanges(services ?? []), [services]);
  return (
    <ServicesView services={services ?? []} loading={!services && !error} error={error} message={status} busy={busy} onSave={onSave} onToggle={onToggle} notices={<>
      {hours.length ? (
        <section className="of-card of-strip"><div><b>{`Bay and hours, ${hours.length} services`}</b><p className="of-soft">Film 8 hours, ceramic 6. Coatings, wraps and films go to the studio team. No price changes.</p></div>
          <button type="button" className="of-btn" disabled={busy} onClick={() => void save(hours, [], "Bay and hours are set.")}>Set them</button></section>
      ) : null}
      {old.length ? <OldChanges changes={old} services={services ?? []} busy={busy} onUse={save} onRemove={(ids) => save([], ids, ids.length === 1 ? "Removed. The menu stays as it is." : "All removed. The menu stays as it is.")} /> : null}
    </>} />
  );
}
