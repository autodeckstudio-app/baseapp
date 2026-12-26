// The end of Settings: sign out and delete.
// A late answer from before an account switch touches nothing.
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { useLang } from "../lib/i18n";
import { cancelAccountDeletion, requestAccountDeletion } from "../lib/pickup-service";
import { signOut } from "../lib/auth-service";
import { useAuth } from "../hooks/useAuth";
import { Panel, PanelRow } from "./floor";
import { Button, Loading, Notice, T } from "./kit";

export function AccountSection() {
  const auth = useAuth();
  const { t } = useLang();
  const [actionMessage,setActionMessage] = useState<string|null>(null);
  function showActionMessage(title:string,body:string){setActionMessage(`${title}: ${body}`);}
  const [confirm, setConfirm] = useState(false);
  const [delStep, setDelStep] = useState<"idle" | "ask" | "sent">("idle");
  const [delBusy, setDelBusy] = useState(false);
  const scopeKey=JSON.stringify([auth.status,auth.status==='ready'?auth.user.uid:null,auth.status==='ready'?auth.customerDocId:null,auth.status==='ready'?auth.claims.tenantId:null]);const scopeRef=useRef(scopeKey);scopeRef.current=scopeKey;const generation=useRef(0),saveLock=useRef(false);
  useEffect(()=>{generation.current++;saveLock.current=false;setConfirm(false);setDelStep('idle');setDelBusy(false);setActionMessage(null);return()=>{generation.current++}},[scopeKey]);
  async function changeDeletion(cancel:boolean){if(saveLock.current)return;const scope=scopeKey,gen=generation.current;const current=()=>scopeRef.current===scope&&generation.current===gen;saveLock.current=true;setDelBusy(true);try{if(cancel)await cancelAccountDeletion();else await requestAccountDeletion();if(current())setDelStep(cancel?'idle':'sent')}catch(e){const owed=(e as{details?:{reason?:string};message?:string}|null);if(current())owed?.details?.reason==='MONEY_OWED'?showActionMessage('Please pay first',owed.message??''):showActionMessage(cancel?'Could not cancel':'Request not confirmed',cancel?'The 7 day window may have passed. Contact the studio.':'Check your account status before trying again.')}finally{if(current()){saveLock.current=false;setDelBusy(false)}}}
  if (auth.status !== "ready") return <Loading />;

  return (
    <>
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
