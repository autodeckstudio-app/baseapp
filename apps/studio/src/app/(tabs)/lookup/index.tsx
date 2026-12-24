// Find: one box for a plate, a phone or a name, and one button for any code a customer shows (Team design, Dec 2026).
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { Customer, ServiceJob, Vehicle } from "@autodeck/core";
import { Button, LoadingState, SearchInput, TextInput } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { CodeSheet } from "../../../components/CodeSheet";
import { FloorPage, Hall, HallWords, ListRow, Panel, Quiet, RoundAction, Section, TopBar } from "../../../components/floor-kit";
import { Sheet } from "../../../components/Sheet";
import { useAuth } from "../../../hooks/useAuth";
import { useJobPeople } from "../../../hooks/useJobPeople";
import { useStudioDay } from "../../../hooks/useStudioDay";
import { carFace } from "../../../lib/job-people";
import { registerWalkinCustomer } from "../../../lib/walkin-service";
import { listenToJobsByDate } from "../../../lib/studio-service";
import { searchCustomersAnyField, searchVehiclesByPlate, loadCustomerDirectory, filterDirectory, type CustomerDirectory } from "../../../lib/lookup-service";

const SHORT = 6;

export default function LookupScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newCust, setNewCust] = useState({ name: "", email: "", phone: "" });
  const [addMsg, setAddMsg] = useState<string | null>(null);
  const [directory, setDirectory] = useState<CustomerDirectory | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [scan, setScan] = useState(false);
  const seq = useRef(0);
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const studioId = auth.status === "ready" ? auth.claims.studioId : null;
  const today = useStudioDay();
  const [seen, setSeen] = useState<ServiceJob[]>([]);
  const people = useJobPeople(seen, auth.status === "ready" ? `${tenantId}:${auth.user.uid}` : null, tenantId);

  // The cars of the day, so the one in front of you is usually one tap away. If it cannot be read, searching still works.
  useEffect(() => {
    setSeen([]);
    if (!tenantId || !studioId) return undefined;
    return listenToJobsByDate(tenantId, studioId, today, (rows) => setSeen(rows.filter((j) => j.status !== "CANCELLED")), () => setSeen([]));
  }, [tenantId, studioId, today]);

  useEffect(() => { if (tenantId) void loadCustomerDirectory(tenantId).then(setDirectory).catch(() => setDirectory({ customers: [], plates: new Map() })); }, [tenantId, adding]);

  // One box, searches as you type. Customers and cars are looked up together, so staff never choose a mode.
  useEffect(() => {
    const q = query.trim();
    if (!tenantId || q.length < 2) { setCustomers([]); setVehicles([]); setSearched(false); setError(null); return; }
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      setSearching(true); setError(null);
      try {
        const looksLikePlate = /[a-z]/i.test(q) && /\d/.test(q) && !q.includes("@") && !q.includes(" ");
        const [c, v] = await Promise.all([
          searchCustomersAnyField(tenantId, q),
          looksLikePlate || /^[a-z0-9\s-]{3,}$/i.test(q) ? searchVehiclesByPlate(tenantId, q) : Promise.resolve([] as Vehicle[]),
        ]);
        if (mine !== seq.current) return;
        setCustomers(c); setVehicles(v); setSearched(true);
      } catch (err) {
        if (mine === seq.current) setError(err instanceof Error ? err.message : "Please try again.");
      } finally {
        if (mine === seq.current) setSearching(false);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [query, tenantId]);

  if (auth.status !== "ready") return <LoadingState />;

  const typed = query.trim().length >= 2;
  const none = searched && !error && customers.length === 0 && vehicles.length === 0;
  const person = (c: Customer) => <ListRow key={c.id} title={c.name} sub={c.phone || c.email || "No phone on file"} end="Open" onPress={() => router.push(`/(tabs)/lookup/customer/${c.id}`)} />;
  const everyone = directory ? filterDirectory(directory, "") : [];
  const openAdd = () => { const q = query.trim(); setAddMsg(null); setNewCust({ name: "", email: q.includes("@") ? q.toLowerCase() : "", phone: /^[\d\s+]+$/.test(q) ? q : "" }); setShowAdd(true); };
  function save() {
    const email = newCust.email.trim().toLowerCase();
    if (newCust.name.trim().length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setAddMsg("Write a name and a full email."); return; }
    setAdding(true); setAddMsg(null);
    registerWalkinCustomer({ name: newCust.name.trim(), email, ...(newCust.phone.trim() ? { phone: newCust.phone.trim() } : {}) })
      .then(({ customer: c }) => { setShowAdd(false); router.push(`/(tabs)/lookup/customer/${c.id}`); })
      .catch((err) => setAddMsg(err instanceof Error ? err.message : "Could not add the customer."))
      .finally(() => setAdding(false));
  }

  const hall = (
    <Hall low>
      <TopBar />
      <HallWords title="Find anything">
        <View style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}><SearchInput value={query} onChangeText={setQuery} placeholder="Plate, phone or name" /></View>
          <RoundAction icon="find" label="Scan a code" onPress={() => setScan(true)} />
        </View>
      </HallWords>
    </Hall>
  );

  return (
    <View style={{ flex: 1 }}>
      <FloorPage label="Find" hall={hall}>
        {typed ? (
          <>
            {error ? <Panel><ListRow title="Search did not work" sub="Check your internet" end="Try again" onPress={() => setQuery((q) => `${q} `)} /></Panel> : null}
            {searching && !customers.length && !vehicles.length ? <Quiet>Looking</Quiet> : null}
            {vehicles.length ? <Section title="Cars"><Panel>{vehicles.map((v) => { const f = carFace(v); return <ListRow key={v.id} look={f.look} title={f.name} sub={f.plate} end="Open" onPress={() => router.push(`/(tabs)/lookup/vehicle/${v.id}`)} />; })}</Panel></Section> : null}
            {customers.length ? <Section title="People"><Panel>{customers.map(person)}</Panel></Section> : null}
          </>
        ) : seen.length ? (
          <Section title="Seen today">
            <Panel>{seen.slice(0, SHORT).map((j) => { const f = people.face(j); return <ListRow key={j.id} look={f.look} title={f.name} sub={[f.plate, people.customer(j)].filter(Boolean).join(", ") || undefined} long end="Open" onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} />; })}</Panel>
          </Section>
        ) : null}

        <Panel>
          <ListRow title={none ? "Nobody found" : "Not in the list?"} sub="First time here" end="New car" onPress={() => router.push("/(tabs)/walkin")} />
          <ListRow title="Add a person" sub="Without a car" end="Add" onPress={openAdd} />
          <ListRow title="Club members" sub="Sell a plan or take a payment" end="Open" onPress={() => router.push("/(tabs)/memberships")} />
        </Panel>

        {typed ? null : (
          <Section title="All customers" {...(directory ? { note: String(directory.customers.length) } : {})}>
            {directory === null ? <Quiet>Loading</Quiet> : everyone.length === 0 ? <Quiet>No customers yet.</Quiet> : (
              <Panel>
                {everyone.slice(0, showAll ? 60 : SHORT).map(person)}
                {everyone.length > SHORT ? <ListRow title={showAll ? "Show fewer" : "Show more"} sub={showAll && everyone.length > 60 ? "First 60 shown. Search for the rest." : undefined} onPress={() => setShowAll((v) => !v)} /> : null}
              </Panel>
            )}
          </Section>
        )}
      </FloorPage>
      <CodeSheet open={scan} onClose={() => setScan(false)} />
      <Sheet open={showAdd} title="Add a person" onClose={() => { if (!adding) setShowAdd(false); }}>
        <TextInput label="Name" value={newCust.name} onChangeText={(v) => setNewCust((p) => ({ ...p, name: v }))} />
        <TextInput label="Email" keyboardType="email-address" autoCapitalize="none" value={newCust.email} onChangeText={(v) => setNewCust((p) => ({ ...p, email: v }))} />
        <TextInput label="Mobile, if you have it" keyboardType="phone-pad" value={newCust.phone} onChangeText={(v) => setNewCust((p) => ({ ...p, phone: v }))} />
        {addMsg ? <Text accessibilityRole="alert" style={{ fontSize: 13, fontWeight: "600", color: floor.late }}>{addMsg}</Text> : null}
        <Button label="Save" loading={adding} onPress={save} />
      </Sheet>
    </View>
  );
}
