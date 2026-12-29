import { ObjectHeader } from "../../../ui/ObjectHeader";
import { useCarsEntry } from "../../../hooks/useCarsEntry";
import { Dock, STEP_ROOM } from "../../../ui/Dock";
import { Choice, Choices, Facts } from "../../../ui/choices";
import { Section } from "../../../ui/floor";
import { readPendingListing, writePendingListing, clearPendingListing } from "../../../lib/cars-pending";
import { randomUUID } from "expo-crypto";
import { FileUploader, SelectField } from "../../../ui/inputs";
// Sell your car: a short form plus photos. It goes to the studio for review first, then shows to other customers.
import { useEffect, useState, useRef } from "react";
import { View } from "react-native";
import type { Vehicle } from "@autodeck/core";
import { useAuth } from "../../../hooks/useAuth";
import { listenToMyVehicles } from "../../../lib/vehicle-service";
import { listOwnerKey } from "../../../lib/owner-key";
import { sellCarLabel, sellPrefillFromVehicle } from "../../../lib/sell-prefill";
import { useRouter } from "expo-router";
import { Button, Field, Notice, Screen, T, formatPlate } from "../../../ui/kit";
import { CarColourField, CarNameFields } from "../../../ui/CarNameFields";
import { getCarListings, getMyListingSubmission, submitMyListing, uploadListingPhoto, type SellInput } from "../../../lib/carsale-service";

import { validateSellStep, sellNumber, type SellForm as F, type SellErrors } from "../../../lib/sell-validation";

const FUELS = ["petrol", "diesel", "cng", "electric", "hybrid"];

export default function SellScreen() {
  const originBack = useCarsEntry("sell");
  const router = useRouter();
  const auth = useAuth();
  const [garage, setGarage] = useState<Vehicle[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const uid = listOwnerKey(auth)?.key ?? null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  useEffect(() => {
    setGarage([]);if (!uid || !tenantId) return;let alive=true;
    const stop=listenToMyVehicles(uid, tenantId, rows=>{if(alive)setGarage(rows)}, () => undefined);return()=>{alive=false;stop()};
  }, [uid, tenantId]);
  const [f, setF] = useState<F>({ make: "", model: "", variant: "", year: "", km: "", fuel: "petrol", gearbox: "manual", body: "", owners: "1", colour: "", area: "", price: "", description: "", name: "", phone: "", reg: "" });
  const [photos, setPhotos] = useState<Array<{ blob: Blob | Uint8Array; type: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [busyAction,setBusyAction]=useState<"submit"|"check"|"retry"|null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<SellErrors>({});
  const [restoring, setRestoring] = useState(true);
  const [phase, setPhase] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState<SellInput | null>(null);
  const [done, setDone] = useState(false);
  const [step,setStep] = useState(0);
  function next() {
    setError(null);
    const errors = validateSellStep(f, step, photos.length);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setStep(step+1);
  }
  const up = (k: keyof F, v: string) => { setF((p) => ({ ...p, [k]: v })); setFieldErrors((p) => ({ ...p, [k]: undefined })); };
  const n = sellNumber;

  const owner=JSON.stringify([uid,tenantId,auth.status==='ready'?auth.user.uid:null]);const ownerRef=useRef(owner);ownerRef.current=owner;const generation=useRef(0),submitLock=useRef(false);
  useEffect(()=>{generation.current++;submitLock.current=false;setBusy(false);setBusyAction(null);setDone(false);setError(null);setPicked(null);setPhotos([]);setPhase(null);setUncertain(null);setStep(0);setF({make:'',model:'',variant:'',year:'',km:'',fuel:'petrol',gearbox:'manual',body:'',owners:'1',colour:'',area:'',price:'',description:'',name:'',phone:'',reg:''});return()=>{generation.current++}},[owner]);
  useEffect(()=>{
    let active=true;setRestoring(true);
    if(!uid||!tenantId){setRestoring(false);return;}
    readPendingListing(owner).then(payload=>{
      if(!active||ownerRef.current!==owner)return;
      if(payload){setUncertain(payload);setStep(2);setF({make:payload.make,model:payload.model,variant:payload.variant??'',year:String(payload.year),km:String(payload.kmDriven),fuel:payload.fuel,gearbox:payload.gearbox,body:payload.bodyType??'',owners:String(payload.owners),colour:payload.colour,area:payload.area,price:String(payload.askingPrice/100),description:payload.description??'',name:payload.sellerName,phone:payload.sellerPhone,reg:payload.registrationNumber??''});}
      setRestoring(false);
    }).catch(()=>{if(active){setError('Saved submission could not be checked. Do not send again yet.');setRestoring(true);}});
    return()=>{active=false;};
  },[owner,uid,tenantId]);
  async function submit() {
    if (busy) return;
    if (uncertain || restoring) return;
    if(submitLock.current)return;
    const digits=f.phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
    const errors = validateSellStep(f, 2, photos.length);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    const scope=owner,gen=generation.current;const current=()=>ownerRef.current===scope&&generation.current===gen;submitLock.current=true;setBusyAction("submit");setBusy(true); setError(null);
    let uploadComplete=false,submissionStarted=false;
    try {
      setPhase(`Sending photos, 0 of ${photos.length}`);
      let uploaded = 0;
      const paths = await Promise.all(photos.map(async (p) => {
        const path = await uploadListingPhoto(p.blob, p.type);
        if (current()) setPhase(`Sending photos, ${++uploaded} of ${photos.length}`);
        return path;
      }));
      if(!current())return;
      uploadComplete=true;
      const payload: SellInput = {
        operationId: randomUUID(),
        make: f.make.trim(), model: f.model.trim(), variant: f.variant.trim() || null, year: n(f.year), kmDriven: n(f.km), fuel: f.fuel as never, gearbox: f.gearbox as never, bodyType: (f.body || null) as never,
        owners: Math.max(1, n(f.owners)), colour: f.colour.trim(), area: f.area.trim(), askingPrice: n(f.price) * 100, description: f.description.trim() || null, insuranceValidTill: null,
        photoPaths: paths, sellerName: f.name.trim(), sellerPhone: digits, registrationNumber: f.reg.trim().toUpperCase() || null,
      };
      setPhase("Sending to the studio");
      // If durable storage fails, never start an untracked create.
      await writePendingListing(scope,payload);
      if(!current())return;
      setUncertain(payload);
      submissionStarted=true;
      await submitMyListing(payload);
      if(current()){await clearPendingListing(scope);if(current()){setUncertain(null);setDone(true);}}
    } catch (e) {
      if(current())setError(submissionStarted ? "Submission not confirmed. Check your saved submission before sending again." : uploadComplete ? "Your draft could not be saved on this device. Nothing was sent. Try again." : "Photos could not finish uploading. Try again.");
    } finally { if(current()){submitLock.current=false;setBusy(false);setBusyAction(null);setPhase(null);} }
  }

  async function checkSaved() {
    if (!uncertain || submitLock.current) return;
    const scope=owner,gen=generation.current;const current=()=>ownerRef.current===scope&&generation.current===gen;
    submitLock.current=true;setBusyAction("check");setBusy(true);setError(null);
    try {
      if(uncertain.operationId){
        const outcome=await getMyListingSubmission(uncertain.operationId);
        if(!current())return;
        if(outcome.status==='committed'){
          await clearPendingListing(scope);
          if(current()){setUncertain(null);setDone(true);}
        }else setError('Not confirmed yet. Send it again safely; your photos do not upload twice.');
      }else{
        // Legacy unknown outcomes have no server retry key. Never infer a match
        // from list contents or assign a new key to the old operation.
        await getCarListings(true);
        if(current())router.replace("/(tabs)/cars");
      }
    } catch {if(current())setError("Saved listings could not be checked. Do not send again yet.");}
    finally {if(current()){submitLock.current=false;setBusy(false);setBusyAction(null);}}
  }
  async function retrySaved(){
    if(!uncertain?.operationId||submitLock.current||busy)return;
    const payload=uncertain,scope=owner,gen=generation.current;
    const current=()=>ownerRef.current===scope&&generation.current===gen;
    submitLock.current=true;setBusyAction("retry");setBusy(true);setError(null);setPhase('Sending it again');
    try{await submitMyListing(payload);if(!current())return;await clearPendingListing(scope);if(current()){setUncertain(null);setDone(true);}}
    catch{if(current())setError('Still not confirmed. Your saved submission is kept. Check again, or send it again.');}
    finally{if(current()){submitLock.current=false;setBusy(false);setBusyAction(null);setPhase(null);}}
  }
  const header = <ObjectHeader object="garage" title="Sell your car" sub="We check it before anyone sees it" />;
  if (done) {
    return (
      <Screen onBack={originBack} header={header}>
        <Notice title="Listing saved" body="Follow it under Your cars for sale." action={<Button label="Done" onPress={() => router.replace("/(tabs)/cars")} />} />
      </Screen>
    );
  }
  const open = !busy && !uncertain && !restoring;
  // Each box says what is wrong when you leave it, and stops saying it when you type.
  const box = (k: keyof F, label: string, more: Partial<Parameters<typeof Field>[0]> = {}) => (
    <Field editable={open} label={label} value={f[k]} error={fieldErrors[k]} onBlur={() => setFieldErrors((p) => ({ ...p, [k]: validateSellStep(f, step, photos.length)[k] }))} onChangeText={(v) => up(k, v)} {...more} />
  );
  const select = (k: "fuel" | "gearbox" | "body", label: string, values: string[], none?: string) => (
    <View style={{ gap: 8 }}><T role="caption" style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{label}</T>
      <SelectField label={label} value={f[k]} onChange={(v) => up(k, v)} options={[...(none ? [{ value: "", label: none }] : []), ...values.map((x) => ({ value: x, label: /^.uv$/.test(x) ? x.toUpperCase() : x === "cng" ? "CNG" : x.charAt(0).toUpperCase() + x.slice(1) }))]} /></View>
  );
  const back = step > 0 && !uncertain ? { label: "Back", onPress: () => { setError(null); setFieldErrors({}); setStep(step - 1); }, disabled: busy } : null;
  const dock = uncertain
    ? <Dock step price={null} sub={`${uncertain.photoPaths.length} photos sent, not confirmed`} main={uncertain.operationId ? { label: "Send it again", busy: busy && busyAction === "retry", disabled: busy, onPress: () => void retrySaved() } : { label: "Check saved listings", busy: busy && busyAction === "check", disabled: busy, onPress: () => void checkSaved() }} />
    : <Dock step price={null} sub={phase ?? `Step ${step + 1} of 3`} other={back} main={step === 2 ? { label: "Send to the studio", busy, disabled: restoring, onPress: () => void submit() } : { label: "Continue", onPress: next }} />;
  return (
    <Screen onBack={originBack} header={header} bottomClearance={STEP_ROOM} scrollIdentity={`step-${step}`} dock={dock}>
      {step===0 && garage.length > 0 && <Section name="Which car?">
        <Choices label="Which car?">
          {garage.map((v) => <Choice key={v.id} title={sellCarLabel(v)} sub={v.registrationNumber ? formatPlate(v.registrationNumber) : null} on={picked === v.id} onPress={() => { setPicked(v.id); setF((p) => ({ ...p, ...sellPrefillFromVehicle(v) })); setFieldErrors({}); }} />)}
          <Choice title="Another car" on={picked === null} onPress={() => setPicked(null)} />
        </Choices>
      </Section>}
      {step===0 && <View style={{ gap: 16 }}>
        <CarNameFields editable={open} make={f.make} model={f.model} makeError={fieldErrors.make} modelError={fieldErrors.model} onLeave={(k) => setFieldErrors((p) => ({ ...p, [k]: validateSellStep(f, step, photos.length)[k] }))} onMake={(v) => up("make", v)} onModel={(v) => up("model", v)} />
        {box("variant", "Variant (optional)", { maxLength: 80 })}
        {box("year", "Year", { keyboardType: "numeric", placeholder: "2021", maxLength: 4 })}
        {box("km", "Kilometres driven", { keyboardType: "numeric", maxLength: 7 })}
        {select("fuel", "Fuel", FUELS)}
        {select("gearbox", "Gearbox", ["manual", "automatic"])}
        {select("body", "Body type (optional)", ["hatchback", "sedan", "suv", "muv", "coupe", "other"], "Not sure")}
        {box("owners", "Owners so far", { keyboardType: "numeric", maxLength: 2 })}
        <CarColourField editable={open} make={f.make} model={f.model} value={f.colour} error={fieldErrors.colour} onBlur={() => setFieldErrors((p) => ({ ...p, colour: validateSellStep(f, step, photos.length).colour }))} onChange={(v) => up("colour", v.slice(0, 40))} />
        {box("area", "Area or city", { placeholder: "Satellite, Ahmedabad", autoCapitalize: "words", maxLength: 60 })}
      </View>}
      {step===1 && <>
        <Section name="Photos">
          <FileUploader files={photos.filter((p):p is {blob:Blob;type:string}=>!(p.blob instanceof Uint8Array))} nativeEnabled nativeFileCount={photos.length} onNativeChange={fs=>{setPhotos(fs.map(p=>({blob:p.bytes,type:p.type})));setFieldErrors(p=>({...p,photos:undefined}));}} multiple maxFiles={12} onChange={fs=>{setPhotos(fs);setFieldErrors(p=>({...p,photos:undefined}));}}/>
          {fieldErrors.photos ? <T role="caption" tone="danger">{fieldErrors.photos}</T> : null}
        </Section>
        {box("price", "Asking price (rupees)", { keyboardType: "numeric", maxLength: 9 })}
        {box("description", "About the car (optional)", { placeholder: "Service history, accidents, why you are selling. No phone numbers or links.", multiline: true, maxLength: 1000 })}
      </>}
      {step===2 && <>
        <Facts rows={[{ label: "Car", value: `${f.year} ${f.make} ${f.model}` }, { label: "Asking price", value: `₹${n(f.price).toLocaleString("en-IN")}`, strong: true }, { label: "Driven", value: `${n(f.km).toLocaleString("en-IN")} km` }, { label: "Photos", value: String(uncertain?.photoPaths.length ?? photos.length) }, { label: "Area", value: f.area }]} />
        <Section name="Only the studio sees these" gap={14}>
          {box("name", "Your name", { autoCapitalize: "words", maxLength: 80 })}
          {box("phone", "Your phone", { keyboardType: "phone-pad", maxLength: 15 })}
          {box("reg", "Registration number (optional)", { autoCapitalize: "characters", maxLength: 13 })}
        </Section>
      </>}
      {error ? <Notice title={uncertain ? "Not confirmed yet" : "Check these details"} body={error} action={uncertain?.operationId ? <Button kind="quiet" label="Check submission" busy={busy&&busyAction==="check"} disabled={busy} onPress={() => void checkSaved()} /> : undefined} />
        : uncertain ? <Notice title="Not confirmed yet" body="Your listing and photos are kept on this phone." action={uncertain.operationId ? <Button kind="quiet" label="Check submission" busy={busy&&busyAction==="check"} disabled={busy} onPress={() => void checkSaved()} /> : undefined} /> : null}
    </Screen>
  );
}
