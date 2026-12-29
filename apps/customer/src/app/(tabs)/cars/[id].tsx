import { useCarsEntry } from "../../../hooks/useCarsEntry";
// One car: photos, plain facts, "I'm interested" (goes to the studio, never to the seller) and "Report this listing".
import { StatePanel } from "../../../ui/StatePanel";
import { STUDIO_INFO } from "../../../lib/studio-info";
import { listOwnerKey } from "../../../lib/owner-key";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { Image, Linking, Pressable, ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { CarListingView } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { Button, ButtonRow, Field, Notice, Screen, Skeleton, T } from "../../../ui/kit";
import { Facts } from "../../../ui/choices";
import { Dock, DOCK_ROOM } from "../../../ui/Dock";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { Scene, ScenePhoto, StageWords } from "../../../ui/stage";
import { getCarListings, inr, kmLabel, markListingSold, removeListingPhoto, replaceListingPhoto, sendCarLead } from "../../../lib/carsale-service";
import { LISTING_PHOTO_EDIT_ENABLED } from "../../../lib/backend-features";
import { carPriceText, hasCarPrice } from "../../../lib/cars-home";
import { requireSignIn } from "../../../lib/require-sign-in";
import { FileUploader } from "../../../ui/inputs";
import { useAuth } from "../../../hooks/useAuth";
import {customerErrorCopy} from '../../../lib/server-error';

export default function CarDetail() {
  const originBack = useCarsEntry("[id]");
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const authState = useAuth();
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
  const plain = <ObjectHeader object="garage" title="Car for sale" />;
  if (loadError) return <Screen onBack={originBack} header={plain}><Notice title="Could not load this car" body="Check your connection and try again." action={<Button kind="quiet" label="Retry" onPress={() => setAttempt(n=>n+1)}/>}/></Screen>;
  if (car === undefined) return <Screen onBack={originBack} header={plain}><Skeleton height={64} /><Skeleton height={180} /></Screen>;
  if (car === null) return <Screen onBack={originBack} header={plain}><StatePanel compact icon="garage" title="Car not found" body="It may be sold or taken down." action={<Button kind="quiet" label="All cars" onPress={() => router.replace("/(tabs)/cars")} />} /></Screen>;

  const guest = authState.status === "unauthenticated", priced = hasCarPrice(car);
  const word = (x: string) => (/^(suv|muv|cng)$/.test(x) ? x.toUpperCase() : x.charAt(0).toUpperCase() + x.slice(1));
  const facts = [
    { label: "Driven", value: kmLabel(car.kmDriven) }, { label: "Fuel", value: word(car.fuel) }, { label: "Gearbox", value: word(car.gearbox) },
    car.bodyType ? { label: "Body", value: word(car.bodyType) } : null, typeof car.owners === "number" ? { label: "Owners so far", value: String(car.owners) } : null,
    { label: "Colour", value: word(car.colour) }, car.insuranceValidTill ? { label: "Insured until", value: new Date(`${car.insuranceValidTill}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) } : null, car.area ? { label: "Area", value: car.area } : null,
  ];
  const photo = car.photoUrls[photoIndex] ?? car.photoUrls[0];
  const words = <StageWords title={`${car.make} ${car.model}`} sub={[String(car.year), car.variant, car.status === "live" ? null : car.status === "reserved" ? "Reserved" : null].filter(Boolean).join(", ")} />;
  const canEditPhotos = LISTING_PHOTO_EDIT_ENABLED && car.mine && car.status !== "sold" && car.photoUrls.length > 1;
  const own = car.status === "pending" ? ["Waiting for review", "The studio checks every car before buyers see it."] : car.status === "rejected" ? ["Not approved", car.rejectionReason ?? "Contact the studio about your listing."] : car.status === "sold" ? ["Sold", "Buyers no longer see it."]
    : car.status === "live" ? ["On sale", "Buyers can see it."] : car.status === "reserved" ? ["Reserved", "A buyer has it on hold."] : car.status === "expired" ? ["Time over", "Buyers no longer see it. Ask the studio to put it back."] : ["Draft", "Not shown to buyers."];
  const canSell = car.mine && ["live", "reserved", "pending"].includes(car.status);
  const enquiring = !car.mine && !sent;
  const main = guest ? { label: "Sign in for the price", onPress: () => requireSignIn(router) }
    : showEnquiry ? { label: "Send to the studio", busy: busy && busyAction === "interest", disabled: busy || photoBusy, onPress: () => void send("interest") }
    : { label: priced ? "I am interested" : "Ask the price", onPress: () => { setShowReport(false); setShowEnquiry(true); } };

  return (
    <Screen onBack={originBack} bottomClearance={enquiring ? DOCK_ROOM : 96}
      {...(photo ? { scene: ({ bar, gutter }: { bar: ReactNode; gutter: number }) => <Scene kind="low" testID="scene-car-for-sale" gutter={gutter} bar={bar} onSide={car.photoUrls.length > 1 ? (step) => { setPhotoIndex((i) => (i + step + car.photoUrls.length) % car.photoUrls.length); setConfirmPhoto(false); } : undefined} back={<ScenePhoto key={photo} src={photo} whole position="50% 38%" fade={false} />}>{words}</Scene> } : { header: <ObjectHeader object="garage" title={`${car.make} ${car.model}`} sub={String(car.year)} /> })}
      dock={enquiring ? <Dock price={priced ? carPriceText(car, !guest, inr) : null} sub={priced ? "Asking price" : guest ? "Prices are for signed-in members" : "The studio sends it to you"} main={main} {...(showEnquiry && !guest ? { other: { label: "Cancel", onPress: () => setShowEnquiry(false), disabled: busy } } : {})} /> : null}>
      {car.photoUrls.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
        {car.photoUrls.map((u, i) => <Pressable key={u} accessibilityRole="button" accessibilityLabel={`Photo ${i + 1} of ${car.photoUrls.length}`} accessibilityState={{ selected: i === photoIndex }} onPress={() => { setPhotoIndex(i); setConfirmPhoto(false); }} style={{ borderRadius: 12, borderWidth: 2, borderColor: i === photoIndex ? stage.ink : "transparent" }}><Image source={{ uri: u }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: 76, height: 52, borderRadius: 10 }} /></Pressable>)}
      </ScrollView> : null}
      {sent === "interest" ? <Notice title="Sent to the studio" body="We call you. The seller does not get your number." /> : null}
      {sent === "report" ? <Notice title="Thanks, we will look at it" /> : null}
      {enquiring && showEnquiry && !guest ? <View style={{ gap: 14 }}>
        <Field autoFocus label="Your phone number" value={phone} error={phoneError} onChangeText={(v) => { setPhone(v); setPhoneError(undefined); }} keyboardType="phone-pad" placeholder="So the studio can call you" maxLength={15} />
        <Field label="Message (optional)" value={note} onChangeText={setNote} maxLength={300} />
        <T role="caption" tone="secondary">The seller does not get your number.</T>
        {error ? <Notice title="Not sent" body={error} /> : null}
      </View> : null}
      {car.mine ? <Section name="Your listing">
        <Panel>
          <PanelRow object="garage" title={own[0]!} sub={own[1]} value={priced ? carPriceText(car, true, inr) : null} />
          {canSell ? <PanelRow object="document" title="Sold it?" sub="It stops showing to buyers" word="Mark as sold" onPress={() => setConfirmSold(true)} /> : null}
          {canEditPhotos ? <PanelRow object="layers" title={`Photo ${photoIndex + 1}`} sub="Swap it for a better one" word="Replace" onPress={() => { setPhotoError(null); setReplacement(null); setConfirmPhoto(false); setReplacing(true); }} /> : null}
          {canEditPhotos ? <PanelRow object="document" title={`Take out photo ${photoIndex + 1}`} word="Remove" onPress={() => { setPhotoError(null); setReplacing(false); setConfirmPhoto(true); }} /> : null}
        </Panel>
        {confirmSold ? <Notice title="Mark this car sold?" body="Buyers will not see it any more." action={<ButtonRow><Button label="Yes, sold" busy={busy&&busyAction==="sold"} disabled={busy||photoBusy} onPress={() => void markSold()}/><Button kind="quiet" label="Keep it" onPress={() => setConfirmSold(false)}/></ButtonRow>}/> : null}
        {error ? <Notice title="Not done" body={error} /> : null}
        {replacing && !replacement ? <View style={{ gap: 10 }}>
          <FileUploader label="Choose a new photo" files={[]} nativeEnabled nativeFileCount={0} onNativeChange={fs=>{const f=fs[0];if(f)setReplacement({blob:f.bytes,type:f.type,previewUri:f.previewUri});}} onChange={(fs) => { const f = fs[0]; if (f) setReplacement({ blob: f.blob, type: f.type }); }} />
          <Button label="Cancel" kind="quiet" onPress={() => setReplacing(false)} />
        </View> : null}
        {replacing && replacement ? <>{replacement.previewUri?<Image source={{uri:replacement.previewUri}} accessibilityLabel="Replacement photo preview" style={{width:"100%",height:180,borderRadius:12}}/>:null}<Notice title={`Replace photo ${photoIndex + 1}?`} body={car.status==="live"||car.status==="reserved"?"The old one is removed. The studio checks the new photo before buyers see your car again.":"The old one is removed. The rest of your listing stays."} action={<ButtonRow><Button label="Replace" busy={photoBusy&&photoAction==="replace"} disabled={busy||photoBusy} onPress={() => void editPhoto('replace')} /><Button label="Keep the old one" kind="quiet" onPress={() => { setReplacing(false); setReplacement(null); }} /></ButtonRow>} /></> : null}
        {confirmPhoto ? <Notice title={`Remove photo ${photoIndex + 1}?`} body="Only this photo goes. The rest of your listing stays." action={<ButtonRow><Button label="Remove" busy={photoBusy&&photoAction==="remove"} disabled={busy||photoBusy} onPress={() => void editPhoto('remove')} /><Button label="Keep it" kind="quiet" onPress={() => setConfirmPhoto(false)} /></ButtonRow>} /> : null}
        {photoError ? <Notice title="Not done" body={photoError} /> : null}
      </Section> : null}
      <Section name="The car"><Facts rows={facts} /></Section>
      {car.description ? <Section name="From the seller"><T>{car.description}</T></Section> : null}
      {car.mine ? null : <Panel>
        {STUDIO_INFO.phone ? <PanelRow object="bell" title="Ask about this car" sub="Call the studio" word="Call" onPress={() => void Linking.openURL(`tel:${STUDIO_INFO.phone}`)} /> : null}
        {!sent && !guest ? <PanelRow object="document" title="Something wrong with this listing?" sub="Tell us and we check it" word={showReport ? null : "Report"} onPress={showReport ? undefined : () => { setShowEnquiry(false); setShowReport(true); }} /> : null}
      </Panel>}
      {showReport && !sent && !car.mine ? <View style={{ gap: 14 }}>
        <Field label="What is wrong? (optional)" value={note} onChangeText={setNote} maxLength={300} multiline />
        {error ? <Notice title="Not sent" body={error} /> : null}
        <Button kind="quiet" label="Send report" busy={busy&&busyAction==="report"} disabled={busy||photoBusy} onPress={() => void send("report")} />
      </View> : null}
      <T role="caption" tone="secondary">Check papers, loans and ownership before you pay anyone. AutoDeck is not part of the sale.</T>
    </Screen>
  );
}
