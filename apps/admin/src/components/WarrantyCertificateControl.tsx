"use client";
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import type { Warranty } from "@autodeck/core";
import { functions } from "../lib/firebase";

const TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX = 10 * 1024 * 1024;
type Issued = { uploadUrl: string; path: string; requiredHeaders: Record<string, string> };

/** Attach the brand's e-warranty card (PDF/JPG/PNG) to a sealed warranty. The customer sees it on the car's e-warranty card. */
export function WarrantyCertificateControl({ warranty, onAttached }: { warranty: Warranty; onAttached: (path: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (warranty.revokedAt) return null;
  async function attach() {
    if (!file) return;
    if (!TYPES.includes(file.type)) { setMessage("Use a PDF, JPG or PNG."); return; }
    if (file.size > MAX) { setMessage("The file must be under 10 MB."); return; }
    setBusy(true); setMessage(null);
    try {
      const { data } = await httpsCallable<{ warrantyId: string; contentType: string }, Issued>(functions, "issueWarrantyCertificateUploadUrl")({ warrantyId: warranty.id, contentType: file.type });
      const res = await fetch(data.uploadUrl, { method: "PUT", headers: data.requiredHeaders, body: file });
      if (!res.ok) throw new Error("upload");
      await httpsCallable(functions, "attachWarrantyCertificate")({ warrantyId: warranty.id, path: data.path });
      onAttached(data.path); setFile(null); setMessage("Attached. The customer can open it from their car.");
    } catch {
      setMessage("Couldn't attach the card. Nothing changed on the warranty. Try again.");
    } finally { setBusy(false); }
  }
  async function view() {
    try { const { data } = await httpsCallable<{ warrantyId: string }, { url: string }>(functions, "getWarrantyCertificateUrl")({ warrantyId: warranty.id }); window.open(data.url, "_blank", "noopener"); }
    catch { setMessage("Couldn't open the card. Try again."); }
  }
  return (
    <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <div className="kv"><span>Brand e-warranty</span><span>{warranty.certificatePath ? "Attached" : "Not attached"}</span></div>
      {warranty.certificatePath ? <button type="button" className="ax-button" onClick={() => void view()}>View card</button> : null}
      <input type="file" aria-label="Brand e-warranty card" accept={TYPES.join(",")} disabled={busy} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <button type="button" className="ax-button" disabled={!file || busy} onClick={() => void attach()}>{busy ? "Attaching..." : warranty.certificatePath ? "Replace card" : "Attach card"}</button>
      {message ? <p role="status" className="ax-sub">{message}</p> : null}
    </div>
  );
}
