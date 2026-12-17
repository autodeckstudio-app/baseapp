import { STORE_RELEASE_ENABLED } from "../../lib/release-gates";
import { LicenceSection } from "../../ui/LicenceSection";
import { YouGroups, type YouGroup } from "../../ui/YouGroups";
import { YouCounts } from "../../ui/YouCounts";
import { youCounts, type YouCounts as Counts } from "../../lib/you-counts";
import { getMyBookings } from "../../lib/booking-service";
import { listOwnerKey } from "../../lib/owner-key";
// You (phase 3 design): who you are, then three groups (your details; bills, orders and gifts; app), then sign out.
import { LegalLinks } from "../../ui/LegalLinks";
import { useState, useEffect, useRef } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { useRouter } from "expo-router";
import { space } from "@autodeck/ui/theme";
import { updateProfile } from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { db } from "../../lib/firebase";
import { useLang } from "../../lib/i18n";
import { cancelAccountDeletion, requestAccountDeletion } from "../../lib/pickup-service";
import { uploadLicensePhoto } from "../../lib/vehicle-service";
import { signOut } from "../../lib/auth-service";
import { useAuth } from "../../hooks/useAuth";
import { ProfileHero } from "../../ui/ProfileHero";
import { NavIcon } from "../../ui/NavIcon";
import { glassPane } from "../../lib/glass-pane";
import { metrics } from "../../lib/metrics";
import { InstallPrompt } from "../../ui/InstallPrompt";
import { Button, Field, Kicker, Loading, Notice, PageHeader, Pane, Screen, T } from "../../ui/kit";

const THEME_FONT = "Inter, system-ui, sans-serif";

export default function YouScreen() {
  const { colors, name: themeName } = useExperienceTheme();
  const auth = useAuth();
  const { lang, t } = useLang();
  const router = useRouter();
  const [actionMessage,setActionMessage] = useState<string|null>(null);
  function showActionMessage(title:string,body:string){setActionMessage(`${title}: ${body}`);}
  const [confirm, setConfirm] = useState(false);
  const [delStep, setDelStep] = useState<"idle" | "ask" | "sent">("idle");
  const [delBusy, setDelBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const scopeKey=JSON.stringify([auth.status,auth.status==='ready'?auth.user.uid:null,auth.status==='ready'?auth.customerDocId:null,auth.status==='ready'?auth.claims.tenantId:null]);const scopeRef=useRef(scopeKey);scopeRef.current=scopeKey;const generation=useRef(0),saveLock=useRef(false);
  useEffect(()=>{generation.current++;saveLock.current=false;setEditing(false);setDraft('');setSaving(false);setSaveError(null);setSavedName(null);setConfirm(false);setDelStep('idle');setDelBusy(false);setActionMessage(null);return()=>{generation.current++}},[scopeKey]);
  const [savedName, setSavedName] = useState<string | null>(null);
  // Counts strip: hidden until it loads, and stays hidden if it cannot (offline).
  const owner = listOwnerKey(auth);
  const ownerId = auth.status === "ready" && owner ? owner.key : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const [counts, setCounts] = useState<{ key: string; counts: Counts } | null>(null);
  useEffect(() => {
    if (!ownerId || !tenantId) return;
    const key = `${tenantId}:${ownerId}`;
    let active = true;
    getMyBookings(ownerId, tenantId).then((b) => { if (active) setCounts({ key, counts: youCounts(b) }); }).catch(() => {});
    return () => { active = false; };
  }, [ownerId, tenantId]);

  async function saveName() {
    if (auth.status !== "ready" || saving||saveLock.current) return;
    if (!auth.customerDocId) { setSaveError("Your profile is still linking. Try again once it is ready."); return; }
    const next = draft.trim();
    if (next.length < 2 || next.length > 100) {
      setSaveError("Enter your name, 2 to 100 characters.");
      return;
    }
    const scope=scopeKey,gen=generation.current;const current=()=>scopeRef.current===scope&&generation.current===gen;saveLock.current=true;
    setSaving(true);
    setSaveError(null);
    try {
      await updateDoc(doc(db, COLLECTIONS.customers(), auth.customerDocId), { name: next, updatedAt: new Date().toISOString() });
      if(!current())return;await updateProfile(auth.user, { displayName: next });
      if(!current())return;
      setSavedName(next);
      setEditing(false);
    } catch {
      if(current())setSaveError("We could not save your name. Try again.");
    } finally {
      if(current()){saveLock.current=false;setSaving(false);}
    }
  }
  async function changeDeletion(cancel:boolean){if(saveLock.current)return;const scope=scopeKey,gen=generation.current;const current=()=>scopeRef.current===scope&&generation.current===gen;saveLock.current=true;setDelBusy(true);try{if(cancel)await cancelAccountDeletion();else await requestAccountDeletion();if(current())setDelStep(cancel?'idle':'sent')}catch{if(current())showActionMessage(cancel?'Could not cancel':'Request not confirmed',cancel?'The 7 day window may have passed. Contact the studio.':'Check your account status before trying again.')}finally{if(current()){saveLock.current=false;setDelBusy(false)}}}
  if (auth.status !== "ready") return <Loading />;
  const name = savedName ?? auth.user.displayName ?? "AutoDeck member";

  const light = themeName === "light";
  const go = (path: string) => router.navigate(path as never);
  const groups: YouGroup[] = [
    { title: "Bills, orders and gifts", rows: [
      { key: "bills", title: "Bills and visits", icon: "bookings", onPress: () => go("/(tabs)/bookings") },
      { key: "quotes", title: "Your quotes", icon: "chat", onPress: () => go("/(tabs)/quotes") },
      { key: "club", title: "Club", icon: "club", onPress: () => go("/(tabs)/membership") },
      { key: "gifts", title: "Gifts", icon: "gift", onPress: () => go("/(tabs)/gifts") },
      ...(STORE_RELEASE_ENABLED ? ([{ key: "store", title: "Store", value: "Scents, tees, mods", icon: "grid", onPress: () => go("/(tabs)/store") },
      { key: "store-orders", title: "Store orders", icon: "history", onPress: () => go("/(tabs)/store/orders") }] satisfies YouGroup["rows"]) : []),
      { key: "offers", title: "Offers", icon: "gift", onPress: () => go("/(tabs)/offers") },
      { key: "cars", title: "Buy and sell cars", icon: "garage", onPress: () => go("/(tabs)/cars") },
    ] },
    { title: "App", rows: [
      { key: "search", title: "Search", value: STORE_RELEASE_ENABLED ? "Services, store, pages" : "Services and pages", icon: "search", onPress: () => go("/(tabs)/search") },
      { key: "notifications", title: "Notifications", icon: "bell", onPress: () => go("/(tabs)/notifications") },
      { key: "settings", title: "Settings", value: "Alerts", icon: "edit", onPress: () => go("/(tabs)/settings") },
      { key: "help", title: "Help and the studio", icon: "call", onPress: () => go("/(tabs)/help") },
    ] },
  ];
  return (
    <Screen appBar="You" header={<PageHeader title="You" sub="Your details, bills and app settings." />}>
      <ProfileHero
        photoScope={scopeKey}
        name={name}
        photoUrl={auth.user.photoURL ?? auth.user.providerData?.find(p=>p.providerId==='google.com')?.photoURL ?? null}
        email={auth.user.email}
        onEdit={() => { setDraft(name === "AutoDeck member" ? "" : name); setSaveError(null); setEditing(true); }}
      />
      {editing ? (
        <View style={{ gap: space.breath }}>
          <Field label="Your name" value={draft} onChangeText={setDraft} autoCapitalize="words" maxLength={100} />
          {saveError ? <T tone="danger">{saveError}</T> : null}
          <View style={{ flexDirection: "row", gap: space.breath }}>
            <Button label={t("Save")} busy={saving} onPress={() => void saveName()} style={{ flex: 1 }} />
            <Button kind="quiet" label={t("Cancel")} onPress={() => setEditing(false)} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}
      {counts && counts.key === `${tenantId}:${ownerId}` ? <YouCounts counts={counts.counts} onPress={() => go("/(tabs)/bookings")} /> : null}
      {actionMessage ? <Notice title="Account update" body={actionMessage} /> : null}
      <InstallPrompt />
      <View style={{ gap: 8 }}>
        <Kicker>Your details</Kicker>
        <View style={{ ...glassPane(light), paddingHorizontal: 16 }}>
          <LicenceSection customerId={auth.status==="ready"?auth.customerDocId:null} scope={scopeKey} upload={uploadLicensePhoto} lock={saveLock} epoch={generation} />
        </View>
      </View>
      <YouGroups groups={groups} />

      <View style={{ gap: space.breath }}>
        {confirm ? (
          <View style={{ gap: space.breath }}>
            <T tone="secondary">Sign out of AutoDeck on this device?</T>
            <View style={{ flexDirection: "row", gap: space.breath }}>
              <Button kind="danger" label={t("Sign out")} onPress={() => void signOut()} style={{ flex: 1 }} />
              <Button kind="quiet" label={t("Cancel")} onPress={() => setConfirm(false)} style={{ flex: 1 }} />
            </View>
          </View>
        ) : delStep === "sent" ? (
          <View style={{ gap: space.breath }}>
            <T role="heading">Deletion requested</T><View style={{gap:space.line}}>{[["Personal data","Removed after 30 days."],["Bills and warranties","Kept for 8 years."],["Retained records","Your name and phone removed."],["Cancel this request","Within 7 days."]].map(([label,detail])=><View key={label} style={{gap:4}}><T role="caption" tone="tertiary">{label}</T><T tone="secondary">{detail}</T></View>)}</View>
            <Button kind="quiet" label="Cancel deletion" busy={delBusy} onPress={() => void changeDeletion(true)} />
          </View>
        ) : delStep === "ask" ? (
          <View style={{ gap: space.breath }}>
            <T role="heading">Delete your account?</T><View style={{gap:space.line}}>{[["Personal data","Removed after 30 days."],["Bills and warranties","Kept for 8 years."],["Retained records","Your name and phone removed."],["Cancel this request","Within 7 days."]].map(([label,detail])=><View key={label} style={{gap:4}}><T role="caption" tone="tertiary">{label}</T><T tone="secondary">{detail}</T></View>)}</View>
            <View style={{ flexDirection: "row", gap: space.breath }}>
              <Button kind="danger" label="Send request" busy={delBusy} style={{ flex: 1 }} onPress={() => void changeDeletion(false)} />
              <Button kind="quiet" label="Cancel" onPress={() => setDelStep("idle")} style={{ flex: 1 }} />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 6 }}>
            <Pressable accessibilityRole="button" onPress={() => setConfirm(true)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ fontFamily: THEME_FONT, color: colors.textPrimary, fontSize: 15, lineHeight: 22, fontWeight: "500" }}>{t("Sign out")}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => setDelStep("ask")} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ fontFamily: THEME_FONT, color: colors.textSecondary, fontSize: 12, lineHeight: 16 }}>Delete my account</Text></Pressable>
          </View>
        )}
      </View>
      <LegalLinks />
    </Screen>
  );
}

