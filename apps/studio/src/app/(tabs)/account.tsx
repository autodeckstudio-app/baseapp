import{useBreakCheckoutConfirmation}from "../../hooks/useBreakCheckoutConfirmation";
import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform } from "react-native";
import { nightGroundStyle, floatCard } from "@autodeck/ui/theme";
import { CanvasBackdrop, CanvasTitle } from "../../components/CanvasTitle";
import { useEffect, useState,useRef } from "react";
import { View, Text, Alert, Platform, Pressable, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { httpsCallable } from "firebase/functions";
import { signOut } from "firebase/auth";
import { useCheckUps } from "../../hooks/useCheckUps";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import type { AttendanceRecord, Employee } from "@autodeck/core";
import { auth, db, functions } from "../../lib/firebase";
import { useAuth } from "../../hooks/useAuth";
import { colors, floor, isNightPalette, spacing, typography, Button, LoadingState } from "@autodeck/ui";
import { STAFF_TEAM_LABEL } from "@autodeck/core";
import { Icon } from "@autodeck/ui/native";
import { SIGN_IN_CAR_CREDIT } from "@autodeck/ui/web";
import { dayActions } from "../../lib/my-day";
import { ADMIN_APPROVAL_ENABLED } from "../../lib/backend-features";
import { StaffProblem } from "../../components/staff-problem";
import { Segmented } from "../../components/Segmented";
import { LANGS, setLang, useLang } from "../../lib/language";

type IconName = "home" | "wrench" | "calendar" | "search" | "profile" | "plus" | "check" | "pin" | "close" | "bell" | "users" | "bookings";

// Studio board: plain section titles, white rounded cards on the grey ground.
const card = () => ({ backgroundColor: isNightPalette ? colors.surface : floor.card, ...(NightPlatform.OS === "web" ? floatCard(nightMaterial) : {}), borderRadius: 22, overflow: "hidden" as const });
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { t } = useLang();
  return (
    <View style={{ marginBottom: spacing.xl, gap: 12 }}>
      <Text style={{ fontSize: 17, fontWeight: "600", color: colors.textPrimary }}>{t(title)}</Text>
      <View style={card()}>{children}</View>
    </View>
  );
}

function Line({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const { t } = useLang();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 16, paddingHorizontal: 18, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.divider }}>
      <Text style={{ fontSize: 15, color: colors.textMuted }}>{t(label)}</Text>
      <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "600", color: colors.textPrimary, flexShrink: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}

function Row({ icon, label, hint, onPress, disabled, last }: { icon: IconName; label: string; hint?: string; onPress: () => void; disabled?: boolean; last?: boolean }) {
  const { t } = useLang();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={t(label)} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.lg, minHeight: 56, opacity: disabled ? 0.5 : 1, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: floor.track }}>
        <Icon name={icon} color={colors.textPrimary} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ ...typography.body, color: colors.textPrimary, fontWeight: "600" }}>{t(label)}</Text>
        {hint ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{t(hint)}</Text> : null}
      </View>
    </Pressable>
  );
}


export default function AccountScreen() {
  const authState = useAuth();
  const checkUps = useCheckUps();
  const checkoutConfirmation=useBreakCheckoutConfirmation(authState.status==="ready"?authState.user.uid:null),runLock=useRef(false);
  const router = useRouter();
  const { lang, t } = useLang();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [me, setMe] = useState<Employee | null>(null);
  const [today, setToday] = useState<AttendanceRecord | null>(null);
  const uid = authState.status === "ready" ? authState.user.uid : null;
  const tenantId = authState.status === "ready" ? authState.claims.tenantId : null;
  useEffect(() => {
    if (!uid || !tenantId) return;
    return onSnapshot(query(collection(db, COLLECTIONS.employees()), where("tenantId", "==", tenantId), where("authUid", "==", uid)), (snap) => setMe((snap.docs[0]?.data() as Employee | undefined) ?? null), () => setMe(null));
  }, [uid, tenantId]);
  useEffect(() => {
    if (!me || !tenantId) return;
    const date = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    return onSnapshot(doc(db, COLLECTIONS.attendance(), `${tenantId}__${me.id}__${date}`), (snap) => setToday(snap.exists() ? (snap.data() as AttendanceRecord) : null), () => setToday(null));
  }, [me, tenantId]);
  const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "-");
  const onBreak = !!today?.breaks.some((b) => !b.endedAt);
  const dayState = !today?.checkInAt ? "Not checked in yet" : today.checkOutAt ? `Checked out ${hhmm(today.checkOutAt)} · ${Math.floor(today.workedMinutes / 60)}h ${today.workedMinutes % 60}m worked` : onBreak ? `On break · in since ${hhmm(today.checkInAt)}` : `Working · in since ${hhmm(today.checkInAt)}`;

  const acts = me ? dayActions(today) : { in: false, bs: false, be: false, out: false };

  async function run(label: string, fn: string, done: string) {
    if(busy||runLock.current) return;
    runLock.current=true;
    setBusy(label);
    setNote(null);
    try {
      if(label==="out"&&onBreak&&!await checkoutConfirmation.confirm())return;
      await httpsCallable(functions, fn)(label==="out"&&onBreak?{endOpenBreak:true}:{});
      setNote(done);
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setNote(/already/i.test(m) ? m : "That did not go through. Try again.");
    } finally {
      runLock.current=false;
      setBusy(null);
    }
  }

  function handleSignOut() {
    // Alert.alert with buttons is a no-op on react-native-web, so confirm natively there.
    const w = globalThis as { confirm?: (m: string) => boolean };
    const unsent = checkUps?.list().filter((c) => c.waiting).length ?? 0;
    const ask = `Sign out of AutoDeck Studio?${unsent ? ` ${unsent === 1 ? "1 check-up has" : `${unsent} check-ups have`} not been sent yet. Sign in again on this phone to send ${unsent === 1 ? "it" : "them"}.` : ""}`;
    if (Platform.OS === "web") {
      if (typeof w.confirm !== "function" || w.confirm(ask)) {
        void signOut(auth);
      }
      return;
    }
    Alert.alert("Sign Out", ask, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign Out", style: "destructive", onPress: () => void signOut(auth) },
    ]);
  }

  if (authState.status !== "ready") return <LoadingState />;

  const email = authState.user.email ?? "Studio staff";

  return (
    <View style={{ flex: 1 }}>
    {checkoutConfirmation.dialog}
    <CanvasBackdrop />
    <ScrollView style={{ flex: 1, backgroundColor: "transparent" }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, width: "100%", maxWidth: 1040, alignSelf: "center" }}>
      <CanvasTitle eyebrow={me?.team ? `${STAFF_TEAM_LABEL[me.team]} team` : authState.claims.role === "admin" ? "Office" : "Studio"} title={me?.name ?? "Me"} />

      <View accessibilityLabel="My day" style={{ ...card(), padding: 20, gap: 14, marginTop: spacing.lg, marginBottom: spacing.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: today?.checkInAt && !today.checkOutAt ? (onBreak ? colors.warning : colors.success) : colors.textMuted }} />
          <Text style={{ fontSize: 16, fontWeight: "600", color: colors.textPrimary, flexShrink: 1 }}>{t(dayState)}</Text>
        </View>
        {acts.in ? <Button label="Check in" fullWidth loading={busy === "in"} disabled={busy !== null} onPress={() => void run("in", "checkInAttendance", "Checked in for today.")} /> : null}
        {acts.out ? <Button label={onBreak ? "End break & check out" : "Check out"} variant="secondary" fullWidth loading={busy === "out"} disabled={busy !== null} onPress={() => void run("out", "checkOutAttendance", "Checked out. See you tomorrow.")} /> : null}
        {!me ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Your admin has not linked your profile yet, so check in is off.</Text> : null}
        {note ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{note}</Text> : null}
      </View>

      <Section title="My details">
        <Line label="Name" value={me?.name ?? email} />
        <Line label="Team" value={me?.team ? STAFF_TEAM_LABEL[me.team] : authState.claims.role === "admin" ? "Office" : "Studio"} />
        {me?.email ? <><Line label="Phone" value={me?.phone ?? "-"} /><Line label="Email" value={me.email} last /></> : <Line label="Phone" value={me?.phone ?? "-"} last />}
      </Section>


      <Section title="Other screens">
        <Row icon="calendar" label="Coming in" hint="Booked visits today and later days" onPress={() => router.push("/(tabs)/expected")} />
        <Row icon="wrench" label="Quotes" hint="Cars waiting for a price, and estimates sent" onPress={() => router.push("/(tabs)/service-quotes")} />
        <Row icon="pin" label="Pickup and drop" hint="Customers asking for pickup or drop" onPress={() => router.push("/(tabs)/pickups")} />
        <Row icon="check" label="Memberships" hint="Approve payments and sell plans" onPress={() => router.push("/(tabs)/memberships")} />
        <Row icon="bookings" label="Counter" hint="Store orders and gift checks" onPress={() => router.push("/(tabs)/store-orders")} last />
      </Section>
      {LANGS.length > 1 ? <Section title="Language">
        <View style={{ padding: 14 }}>
          <Segmented label="Language" value={lang} options={LANGS.map((l) => ({ id: l.code, label: l.label }))} onChange={setLang} />
        </View>
      </Section> : null}
      {ADMIN_APPROVAL_ENABLED ? (
        <Section title="Report a problem">
          <StaffProblem uid={authState.user.uid} tenantId={authState.claims.tenantId} studioId={authState.claims.studioId ?? null} />
        </Section>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={handleSignOut} style={{ minHeight: 44, alignSelf: "center", justifyContent: "center", paddingHorizontal: 16 }}>
        <Text style={{ fontSize: 15, color: colors.textMuted, textDecorationLine: "underline" } as never}>{t("Sign out")}</Text>
      </Pressable>
      <Text style={{ ...typography.caption, color: colors.textMuted, textAlign: "center", paddingVertical: spacing.md }}>{SIGN_IN_CAR_CREDIT}</Text>
    </ScrollView>
    </View>
  );
}
