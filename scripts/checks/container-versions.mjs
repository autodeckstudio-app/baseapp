// Containers match what the deploy targets run.
import { read } from "./lib.mjs";
export default {
  name: "container-versions",
  rule: "docker/Dockerfile versions must match functions/package.json engines.node, package.json packageManager and the firebase-tools major and Node version in CI.",
  run() {
    const out = [];
    const docker = read("docker/Dockerfile");
    const arg = (n) => (docker.match(new RegExp(`ARG ${n}=([^\\s]+)`)) ?? [])[1];
    const node = arg("NODE_VERSION"), pnpm = arg("PNPM_VERSION"), fb = arg("FIREBASE_TOOLS_VERSION");
    const fnNode = JSON.parse(read("functions/package.json")).engines?.node;
    if (!node || node.split(".")[0] !== String(fnNode)) out.push(`Dockerfile NODE_VERSION ${node} vs functions engines.node ${fnNode}`);
    const pm = JSON.parse(read("package.json")).packageManager?.replace("pnpm@", "");
    if (pnpm !== pm) out.push(`Dockerfile PNPM_VERSION ${pnpm} vs packageManager ${pm}`);
    const ci = read(".github/workflows/ci.yml");
    for (const m of ci.matchAll(/firebase-tools@(\d+)/g)) if (m[1] !== fb) out.push(`Dockerfile FIREBASE_TOOLS_VERSION ${fb} vs CI firebase-tools@${m[1]}`);
    for (const m of ci.matchAll(/node-version:\s*(\d+)/g)) if (m[1] !== String(fnNode)) out.push(`CI node-version ${m[1]} vs functions engines.node ${fnNode}`);
    return out;
  },
};
