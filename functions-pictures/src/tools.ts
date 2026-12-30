// Runs the two tools. Each is loaded when needed and let go after, because the cut-out alone takes about 6 GB.
import ort from "onnxruntime-node";
import { modelBytes, type ModelName } from "./models.js";
import { MASK, PLATE, type Tools } from "./car-picture.js";

async function run(name: ModelName, input: Float32Array, size: number): Promise<Float32Array> {
  const session = await ort.InferenceSession.create(await modelBytes(name), { enableCpuMemArena: false, enableMemPattern: false });
  try {
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, size, size]) });
    return out[session.outputNames[session.outputNames.length - 1]].data as Float32Array;
  } finally { await session.release(); }
}

export const tools: Tools = {
  async mask(input) { return (await run("car", input, MASK)).map((v) => 1 / (1 + Math.exp(-v))); },
  plates: (input) => run("plate", input, PLATE),
};
