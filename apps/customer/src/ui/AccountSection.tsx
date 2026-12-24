// Your account inside Settings: name and licence first, whatever the page puts between, then sign out and delete.
// One lock covers every save here, and a late answer from before an account switch touches nothing.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { updateProfile } from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { db } from "../lib/firebase";
import { useLang } from "../lib/i18n";
import { cancelAccountDeletion, requestAccountDeletion } from "../lib/pickup-service";
import { uploadLicensePhoto } from "../lib/vehicle-service";
import { signOut } from "../lib/auth-service";
import { useAuth } from "../hooks/useAuth";
import { LicenceSection } from "./LicenceSection";
import { Panel, PanelRow, Section } from "./floor";
import { Button, Field, Loading, Notice, T } from "./kit";

export function AccountSection({ children, open }: { children?: ReactNode; /** "name-..." or "licence-...": the form another page asked for. */ open?: string | undefined }) {
  const auth = useAuth();
  const { t } = useLang();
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
  async function changeDeletion(cancel:boolean){if(saveLock.current)return;const scope=scopeKey,gen=generation.current;const current=()=>scopeRef.current===scope&&generation.current===gen;saveLock.current=true;setDelBusy(true);try{if(cancel)await cancelAccountDeletion();else await requestAccountDeletion();if(current())setDelStep(cancel?'idle':'sent')}catch(e){const owed=(e as{details?:{reason?:string};message?:string}|null);if(current())owed?.details?.reason==='MONEY_OWED'?showActionMessage('Please pay first',owed.message??''):showActionMessage(cancel?'Could not cancel':'Request not confirmed',cancel?'The 7 day window may have passed. Contact the studio.':'Check your account status before trying again.')}finally{if(current()){saveLock.current=false;setDelBusy(false)}}}
  const ready = auth.status === "ready";
  useEffect(() => { if (ready && open?.startsWith("name")) { setDraft(savedName ?? auth.user.displayName ?? ""); setSaveError(null); setEditing(true); } }, [open, ready]);
  if (auth.status !== "ready") return <Loading />;
  const name = savedName ?? auth.user.displayName ?? "";

  return (
    <>
      <Section name="You">
        <Panel>
          {editing ? (
            <View style={{ gap: space.breath, paddingVertical: 12 }}>
              <Field label="Your name" value={draft} onChangeText={setDraft} autoCapitalize="words" maxLength={100} />
              {saveError ? <T tone="danger">{saveError}</T> : null}
              <View style={{ flexDirection: "row", gap: space.breath }}>
                <Button label={t("Save")} busy={saving} onPress={() => void saveName()} style={{ flex: 1 }} />
                <Button kind="quiet" label={t("Cancel")} onPress={() => setEditing(false)} style={{ flex: 1 }} />
              </View>
            </View>
          ) : <PanelRow title={name || "Your name"} sub={auth.user.email} word="Edit" label="Edit name" onPress={() => { setDraft(name); setSaveError(null); setEditing(true); }} />}
          <LicenceSection customerId={auth.customerDocId} scope={scopeKey} upload={uploadLicensePhoto} lock={saveLock} epoch={generation} openAt={open?.startsWith("licence") ? open : null} />
        </Panel>
      </Section>
      {children}
      {actionMessage ? <Notice title="Account update" body={actionMessage} /> : null}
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
            <T role="heading">Delete your account?</T><View style={{gap:space.line}}>{[["Personal data","Removed after 30 days."],["Bills and warranties","Kept for 8 years."],["Retained records","Your name and phone removed."],["Cancel this request","Within 7 days."],["Money still to pay","Pay it first, then you can delete."]].map(([label,detail])=><View key={label} style={{gap:4}}><T role="caption" tone="tertiary">{label}</T><T tone="secondary">{detail}</T></View>)}</View>
            <View style={{ gap: space.breath }}>
              <Button hold kind="danger" label="Hold to delete account" busy={delBusy} onPress={() => void changeDeletion(false)} />
              <Button kind="quiet" label="Keep my account" onPress={() => setDelStep("idle")} style={{ alignSelf: "stretch" }} />
            </View>
          </View>
        ) : (
          <>
            <Panel><PanelRow title="This phone" sub="You are signed in" word="Sign out" label="Sign out" onPress={() => setConfirm(true)} /></Panel>
            <Pressable accessibilityRole="button" accessibilityLabel="Delete my account" onPress={() => setDelStep("ask")} style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}><T role="caption" tone="secondary">Delete my account</T></Pressable>
          </>
        )}
      </View>
    </>
  );
}
