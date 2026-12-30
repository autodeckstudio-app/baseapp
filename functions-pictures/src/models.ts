// The two free tools that read a photo: one cuts out the car, one finds the number plate. Both are public files with a
// fixed fingerprint. The build fetches them once into the function; if they are missing, the function fetches them itself.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const MODELS = {
  // BiRefNet lite, MIT licence.
  car: { url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx", sha256: "5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333" },
  // open-image-models plate finder, MIT licence.
  plate: { url: "https://github.com/ankandrew/open-image-models/releases/download/assets/yolo-v9-t-384-license-plates-end2end.onnx", sha256: "888397b96d761c89db40bc9c305838e8652660f5e282c2cadebbe8d2951a77a8" },
} as const;
export type ModelName = keyof typeof MODELS;

async function fetchModel(name: ModelName, folder: string): Promise<string> {
  const file = join(folder, `${name}.onnx`);
  if (existsSync(file)) return file;
  const { url, sha256 } = MODELS[name];
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`The ${name} tool could not be fetched: ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) throw new Error(`The ${name} tool is not the file we expect`);
  await mkdir(folder, { recursive: true });
  // Written under another name first, so a half-written file is never read as a whole one.
  await writeFile(`${file}.part`, bytes);
  await rename(`${file}.part`, file);
  return file;
}

export async function fetchModels(folder: string): Promise<void> {
  for (const name of Object.keys(MODELS) as ModelName[]) await fetchModel(name, folder);
}

export async function modelBytes(name: ModelName): Promise<Uint8Array> {
  const built = join(process.cwd(), "models", `${name}.onnx`);
  return readFile(existsSync(built) ? built : await fetchModel(name, join(tmpdir(), "car-models")));
}
