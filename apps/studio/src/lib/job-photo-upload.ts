import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

type UploadUrl = { uploadUrl: string; path: string; requiredHeaders?: Record<string, string> };

/** Asks for a short-lived upload link and sends the file with exactly the headers the server named. Returns the stored path. */
export async function uploadJobPhoto(link: "issueInspectionPhotoUploadUrl" | "issueCarPhotoUploadUrl", jobId: string, file: Blob, fetchImpl: typeof fetch = fetch): Promise<string> {
  const contentType = file.type;
  const { data } = await httpsCallable<{ jobId: string; contentType: string }, UploadUrl>(functions, link)({ jobId, contentType });
  const res = await fetchImpl(data.uploadUrl, { method: "PUT", headers: data.requiredHeaders ?? { "Content-Type": contentType }, body: file });
  if (!res.ok) throw new Error("The photo did not upload. Try again.");
  return data.path;
}

/** Puts an uploaded photo on the inspection. Safe to repeat: the server keeps each path once. */
export async function attachInspectionPhoto(jobId: string, path: string): Promise<void> {
  await httpsCallable(functions, "updateInspection")({ jobId, addPhotos: [path] });
}
