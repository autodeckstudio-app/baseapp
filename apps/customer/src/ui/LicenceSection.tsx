// The driving licence page's content: the saved photo, or the way to add one.
// One upload at a time, and a late result from before an account switch touches nothing.
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { SavedLicensePhotoView, useSavedLicensePhoto } from "./SavedLicensePhoto";
import { FileUploader } from "./inputs";
import { Button, T } from "./kit";
import type { VehiclePhotoBody } from "../lib/vehicle-service";
import {customerErrorCopy} from '../lib/server-error';

export function LicenceSection({ customerId, scope, upload }: { customerId: string | null; scope: string; upload: (blob: VehiclePhotoBody, contentType: string) => Promise<unknown> }) {
  const saveLock = useRef(false), generation = useRef(0);
  const [lic, setLic] = useState<{ blob: VehiclePhotoBody; contentType: string } | null>(null);
  const [licBusy, setLicBusy] = useState(false);
  const [licReplace, setLicReplace] = useState(false);
  const [licRefresh, setLicRefresh] = useState(0);
  const [licMsg, setLicMsg] = useState<string | null>(null);
  const licPhoto = useSavedLicensePhoto(customerId, scope, licRefresh);
  useEffect(() => { generation.current++; saveLock.current = false; setLic(null); setLicBusy(false); setLicReplace(false); setLicMsg(null); return () => { generation.current++; }; }, [scope]);
  async function saveLicense() {
    if (!lic || licBusy || saveLock.current) return;
    const gen = generation.current; saveLock.current = true;
    setLicBusy(true); setLicMsg(null);
    try { await upload(lic.blob, lic.contentType); if (generation.current !== gen) return; setLic(null); setLicReplace(false); setLicRefresh(n => n + 1); setLicMsg("Licence saved."); }
    catch (e) { if (generation.current === gen) setLicMsg(customerErrorCopy(e instanceof Error ? e.message : "", "Could not save your licence. Try again.")); }
    finally { if (generation.current === gen) { saveLock.current = false; setLicBusy(false); } }
  }
  return (
    <View testID="licence" style={{ gap: space.breath }}>
      {customerId ? <SavedLicensePhotoView r={licPhoto} /> : <T role="caption">Customer profile could not be verified. Your licence has not been changed.</T>}
      {licPhoto.state === "ready" && !licReplace ? <Button kind="quiet" label="Replace licence photo" onPress={() => setLicReplace(true)} /> : null}
      {licPhoto.state === "ready" && !licReplace ? null : <FileUploader label={licPhoto.state === "ready" ? "Choose a new licence photo" : "Choose licence photo"} files={lic && !(lic.blob instanceof Uint8Array) ? [{ blob: lic.blob, type: lic.contentType }] : []} nativeEnabled nativeFileCount={lic ? 1 : 0} onNativeChange={fs => { const f = fs[0]; setLic(f ? { blob: f.bytes, contentType: f.type } : null); setLicMsg(null); }} onChange={(fs) => { const f = fs[0]; setLic(f ? { blob: f.blob, contentType: f.type } : null); setLicMsg(null); }} />}
      {lic ? <Button label="Save licence photo" busy={licBusy} onPress={() => void saveLicense()} /> : null}
      {licReplace && licPhoto.state === "ready" ? <Button kind="quiet" label="Keep current photo" onPress={() => { setLicReplace(false); setLic(null); }} /> : null}
      {licMsg ? <T role="caption" tone={licMsg.startsWith("Licence saved.") ? "tertiary" : "danger"}>{licMsg}</T> : null}
    </View>
  );
}
