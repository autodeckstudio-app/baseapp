import { useCarsEntry } from "../../../hooks/useCarsEntry";
// One car: photos, plain facts, "I'm interested" (goes to the studio, never to the seller) and "Report this listing".
import { StatePanel } from "../../../ui/StatePanel";
import { STUDIO_INFO } from "../../../lib/studio-info";
import { listOwnerKey } from "../../../lib/owner-key";
import { useEffect, useState, useRef } from "react";
import { Image, Linking, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { CarListingView } from "@autodeck/core";
import { space } from "@autodeck/ui/theme";
import { Button, Field, Kicker, Notice, Pane, Screen, Skeleton, T } from "../../../ui/kit";
import { getCarListings, inr, kmLabel, markListingSold, removeListingPhoto, replaceListingPhoto, sendCarLead } from "../../../lib/carsale-service";
import { LISTING_PHOTO_EDIT_ENABLED } from "../../../lib/backend-features";
import { carPriceText, hasCarPrice } from "../../../lib/cars-home";
import { requireSignIn } from "../../../lib/require-sign-in";
import { FileUploader } from "../../../ui/inputs";
import { IconAction } from "../../../ui/IconAction";
import { useAuth } from "../../../hooks/useAuth";
import {customerErrorCopy} from '../../../lib/server-error';

export default function CarDetail() {
  const originBack = useCarsEntry("[id]");
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const authState = useAuth();
  const {width} = useWindowDimensions();
  const photoWidth = Math.min(width,560)-48;
  const [photoIndex,setPhotoIndex] = useState(0);
  const [loadError,setLoadError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const [showEnquiry,setShowEnquiry] = useState(false);
  const [confirmSold,setConfirmSold] = useState(false);
  const [confirmPhoto,setConfirmPhoto] = useState(false);
  const [photoBusy,setPhotoBusy] = useState(false);
  const [photoAction,setPhotoAction]=useState<"remove"|"replace"|null>(null);
  const [replacing,setReplacing] = useState(false);
  const [replacement,setReplacement] = useState<{ blob: Blob | Uint8Array; type: string; previewUri?:string } | null>(null);
  const [photoError,setPhotoError] = useState<string | null>(null);
  const [car, setCar] = useState<CarListingView | null | undefined>(undefined);
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<null | "interest" | "report">(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyAction,setBusyAction]=useState<"sold"|"interest"|"report"|null>(null);
  const [showReport, setShowReport] = useState(false);

  const scopeKey=JSON.stringify([id,authState.status,authState.status==='ready'?listOwnerKey(authState)?.key??null:null]);const scopeRef=useRef(scopeKey);scopeRef.current=scopeKey;const operation=useRef(0),busyRef=useRef(false);
  useEffect(()=>{operation.current++;busyRef.current=false;setBusy(false);setBusyAction(null);setPhotoBusy(false);setPhotoAction(null);setReplacing(false);setSent(null);setPhone('');setNote('');setPhoneError(undefined);return()=>{operation.current++}},[scopeKey]);
  useEffect(() => {
    let alive=true;setCar(undefined);setPhotoIndex(0);setShowEnquiry(false);setShowReport(false);setConfirmSold(false);setConfirmPhoto(false);setError(null);setReplacement(null);setPhotoError(null);setLoadError(false);
    Promise.all([getCarListings(false), getCarListings(true)])
      .then(([a, b]) => {if(alive)setCar([...a, ...b].find((x) => x.id === id) ?? null)})
      .catch(() => {if(alive)setLoadError(true)});return()=>{alive=false};
  }, [scopeKey,attempt]);

  async function markSold() {
    if (!car||busyRef.current) return;
    const scope=scopeKey,gen=operation.current;const current=()=>scopeRef.current===scope&&operation.current===gen;busyRef.current=true;
    setBusyAction("sold");setBusy(true); setError(null);
    try {
      await markListingSold(car.id);
      if(current())setCar({ ...car, status: "sold" });
    } catch (e) {
      if(current())setError(customerErrorCopy(e instanceof Error ? e.message : "", "That did not go through. Try again."));
    } finally { if(current()){busyRef.current=false;setBusy(false);setBusyAction(null);} }
  }

  async function send(kind: "interest" | "report") {
    if (!car || busyRef.current) return;
    const digits = phone.replace(/[\s()-]/g, "").replace(/^\+91/, "").replace(/^91(?=\d{10}$)/, "");
    if (kind === "interest" && !/^[6-9]\d{9}$/.test(digits)) {
      setPhoneError(phone.trim() ? "Enter a valid 10-digit mobile number." : "Enter your phone number so the studio can call you.");
      return;
    }
    const scope=scopeKey,gen=operation.current;const current=()=>scopeRef.current===scope&&operation.current===gen;busyRef.current=true;
    setPhoneError(undefined);
    setBusyAction(kind);setBusy(true); setError(null);
    try {
      await sendCarLead(car.id, kind, (kind === "interest" ? digits : phone.trim()) || undefined, note.trim() || undefined);
      if(!current())return;setSent(kind);
      if (kind === "interest") setAttempt((n) => n + 1);
    } catch (e) {
      if(current())setError(customerErrorCopy(e instanceof Error ? e.message : "", "That did not go through. Try again."));
    } finally { if(current()){busyRef.current=false;setBusy(false);setBusyAction(null);} }
  }

  async function editPhoto(mode:'remove'|'replace'){
    if(!car||busyRef.current||(mode==='replace'&&!replacement))return;
    const scope=scopeKey,gen=operation.current;const current=()=>scopeRef.current===scope&&operation.current===gen;busyRef.current=true;setPhotoAction(mode);setPhotoBusy(true);setPhotoError(null);
    try{if(mode==='replace'&&replacement)await replaceListingPhoto(car.id,photoIndex,car.photoUrls.length,replacement.blob,replacement.type);else await removeListingPhoto(car.id,photoIndex,car.photoUrls.length);if(!current())return;setConfirmPhoto(false);setReplacing(false);setReplacement(null);setPhotoIndex(0);setAttempt(n=>n+1)}catch{if(current())setPhotoError('The photo change was not confirmed. Refresh this listing before trying again.')}finally{if(current()){busyRef.current=false;setPhotoBusy(false);setPhotoAction(null)}}
  }
  if (loadError) return <Screen onBack={originBack}><Notice title="Could not load this car" body="Check your connection and try again." action={<Button kind="quiet" label="Retry" onPress={() => setAttempt(n=>n+1)}/>}/></Screen>;
  if (car === undefined) return <Screen onBack={originBack}><Skeleton height={300} /><Skeleton height={120} /></Screen>;
  if (car === null) return <Screen onBack={originBack}><StatePanel icon="garage" title="Car not found" body="It may have been sold or taken down." action={<Button label="Back to cars" onPress={() => router.replace("/(tabs)/cars")} />} /></Screen>;

  const facts: Array<[string, string]> = [["Year", String(car.year)], ["Driven", kmLabel(car.kmDriven)], ["Fuel", car.fuel], ["Gearbox", car.gearbox], ...(car.bodyType ? [["Body", car.bodyType] as [string, string]] : []), ...(typeof car.owners === "number" ? [["Owners", String(car.owners)] as [string, string]] : []), ["Colour", car.colour], ...(car.area ? [["Area", car.area] as [string, string]] : []), ...(car.insuranceValidTill ? [["Insurance till", car.insuranceValidTill] as [string, string]] : [])];

  return (
    <Screen onBack={originBack}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={e => setPhotoIndex(Math.round(e.nativeEvent.contentOffset.x / photoWidth))} style={{ borderRadius: 24 }}>
        {car.photoUrls.map((u) => (
          <Image key={u} source={{ uri: u }} resizeMode="cover" style={{ width: photoWidth, aspectRatio: 3 / 2, borderRadius: 24 }} />
        ))}
      </ScrollView>
      <View style={{flexDirection:"row",justifyContent:"space-between"}}><T role="caption" tone="tertiary">{car.photoUrls.length ? `${photoIndex+1} / ${car.photoUrls.length} photos · swipe to explore` : "No photos available"}</T><T role="caption" tone="tertiary">{car.area ?? ""}</T></View>
      {LISTING_PHOTO_EDIT_ENABLED && car.mine && car.status !== "sold" && car.photoUrls.length > 1 ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <IconAction kind="delete" label="Remove this photo" onPress={() => { setPhotoError(null); setConfirmPhoto(true); }} />
          <IconAction kind="edit" label="Replace this photo" onPress={() => { setPhotoError(null); setReplacement(null); setReplacing(true); }} />
          <T role="caption" tone="tertiary">Photo {photoIndex + 1}: remove or replace</T>
        </View>
      ) : null}
      {replacing && !replacement ? (
        <View style={{ gap: space.hair }}>
          <FileUploader label="Choose a replacement photo" files={[]} nativeEnabled nativeFileCount={replacement?1:0} onNativeChange={fs=>{const f=fs[0];if(f)setReplacement({blob:f.bytes,type:f.type,previewUri:f.previewUri});}} onChange={(fs) => { const f = fs[0]; if (f) setReplacement({ blob: f.blob, type: f.type }); }} />
          <Button label="Cancel" kind="quiet" onPress={() => setReplacing(false)} />
        </View>
      ) : null}
      {replacing && replacement ? (
        <>{replacement.previewUri?<Image source={{uri:replacement.previewUri}} accessibilityLabel="Replacement photo preview" style={{width:"100%",height:180,borderRadius:12}}/>:null}<Notice title="Replace this image?" body={car.status==="live"||car.status==="reserved"?"The new photo takes this spot and the old one is removed. The studio checks it before buyers see your car again.":"The new photo takes this spot. The old one is removed. Your listing and its other photos stay."} action={<View style={{ gap: space.breath }}><Button label="Replace" busy={photoBusy&&photoAction==="replace"} disabled={busy||photoBusy} onPress={() => void editPhoto('replace')} /><Button label="Keep the old one" kind="quiet" onPress={() => { setReplacing(false); setReplacement(null); }} /></View>} /></>
      ) : null}
      {confirmPhoto ? (
        <Notice title="Remove this image?" body="Only this photo is removed. Your listing and its other photos stay." action={<View style={{ gap: space.breath }}><Button label="Remove" busy={photoBusy&&photoAction==="remove"} disabled={busy||photoBusy} onPress={() => void editPhoto('remove')} /><Button label="Keep it" kind="quiet" onPress={() => setConfirmPhoto(false)} /></View>} />
      ) : null}
      {photoError ? <Notice title="Could not complete that" body={photoError} /> : null}
      <View style={{ gap: 8 }}>
        <Kicker tone="accent">{car.status === "reserved" ? "Reserved" : car.status === "live" ? "For sale" : car.status}</Kicker>
        <T role="title" numberOfLines={2}>{car.year} {car.make} {car.model}{car.variant ? ` ${car.variant}` : ""}</T>
        <T role="display" tone="accent">{carPriceText(car, authState.status !== "unauthenticated", inr)}</T>{!hasCarPrice(car) ? <T role="caption" tone="secondary">{authState.status === "unauthenticated" ? "Asking prices are shown to signed-in AutoDeck members." : "Ask the studio and the price is shown here once you have requested it."}</T> : null}
      </View>
      <Pane pad="inset">
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 22 }}>
          {facts.map(([k, v]) => (
            <View key={k} style={{ width: "50%", paddingRight:12,gap: 7 }}>
              <T role="caption" tone="tertiary">{k}</T>
              <T role="bodyStrong" style={{ textTransform: "capitalize" }}>{v}</T>
            </View>
          ))}
        </View>
      </Pane>
      {car.description ? <View style={{gap:12}}><Kicker>About this car</Kicker><T tone="secondary">{car.description}</T></View> : null}

      {car.mine && (car.status === "live" || car.status === "reserved" || car.status === "pending") ? (
        <View style={{ gap: space.line }}>
          {error ? <Notice title="Not done" body={error} /> : null}
          {confirmSold ? <Notice title="Mark this car sold?" body="The listing will stop showing to other buyers." action={<View style={{gap:12}}><Button label="Confirm sold" busy={busy&&busyAction==="sold"} disabled={busy||photoBusy} onPress={() => void markSold()}/><Button kind="quiet" label="Keep listing" onPress={() => setConfirmSold(false)}/></View>}/> : <Button kind="quiet" label="Mark as sold" busy={busy&&busyAction==="sold"} disabled={busy||photoBusy} onPress={() => setConfirmSold(true)} />}
        </View>
      ) : null}
      {car.mine ? (
        <Notice title={car.status === "pending" ? "Waiting for review" : car.status === "rejected" ? "Not approved" : "Your listing"} body={car.status === "pending" ? "The studio checks every car before it shows to others." : car.status === "sold" ? "Marked as sold. It is no longer shown to other customers." : car.status === "live" ? "Visible to buyers." : car.status === "reserved" ? "Reserved." : car.status === "expired" ? "This listing has expired." : car.status === "draft" ? "Not published." : car.rejectionReason ?? "Contact the studio about your listing."} />
      ) : sent === "interest" ? (
        <Notice title="Sent to the studio" facts={[{"label": "Next step", "text": "The studio will call you, and the price shows on this car now."}, {"label": "Privacy", "text": "Your number is not shared with the seller."}]} />
      ) : sent === "report" ? (
        <Notice title="Thanks, we will look at it" />
      ) : (
        <Pane pad="inset"><View style={{ gap: 20 }}>
          <View style={{gap:8}}><Kicker>Interested?</Kicker><T role="heading">See if this is your next car</T><T tone="secondary">Ask the studio about this car. Your number is not shown to the seller.</T></View>
          {authState.status === "unauthenticated" ? <Button label="Sign in to see the price" onPress={() => requireSignIn(router)}/> : !showEnquiry ? <Button label={!hasCarPrice(car) ? "Request the price" : "I am interested"} onPress={() => setShowEnquiry(true)}/> : <View style={{gap:12}}><Field label="Your phone number (required for enquiries)" value={phone} error={phoneError} onChangeText={(v) => { setPhone(v); setPhoneError(undefined); }} keyboardType="phone-pad" placeholder="So the studio can reach you" maxLength={15} />
          <Field label="Message (optional)" value={note} onChangeText={setNote} maxLength={300} />
          {error ? <Notice title="Not sent" body={error} /> : null}
          <Button label="Send enquiry to the studio" busy={busy&&busyAction==="interest"} disabled={busy||photoBusy} onPress={() => void send("interest")} /></View>}
          {STUDIO_INFO.phone ? <Button kind="quiet" label="Call studio" onPress={() => void Linking.openURL(`tel:${STUDIO_INFO.phone}`)} /> : null}
          {showReport ? (
            <Button kind="quiet" label="Send report" busy={busy&&busyAction==="report"} disabled={busy||photoBusy} onPress={() => void send("report")} />
          ) : (
            <Pressable accessibilityRole="button" onPress={() => {setShowReport(true);setShowEnquiry(true);}} style={{minHeight:44,justifyContent:"center"}}><T role="caption" tone="tertiary">Report this listing</T></Pressable>
          )}
        </View></Pane>
      )}
      <T role="caption" tone="tertiary">AutoDeck lists cars to help buyers and sellers meet. Check papers, loans and ownership before you pay anyone. We are not a party to the sale.</T>
    </Screen>
  );
}
