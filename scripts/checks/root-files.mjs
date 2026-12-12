// Nothing at the root that the product does not use.
import { trackedFiles } from "./lib.mjs";
const ALLOWED = new Set([
  ".dockerignore", ".easignore", ".env.example", ".firebaserc", ".gitignore", ".npmrc",
  "CLAUDE.md", "LOCAL-DEV.md", "README.md", "compose.yaml", "firebase.json",
  "firestore.indexes.json", "firestore.rules", "package.json", "pnpm-lock.yaml",
  "pnpm-workspace.yaml", "storage.rules", "turbo.json",
]);
export default {
  name: "root-files",
  rule: "Root files must be in the allowlist in scripts/checks/root-files.mjs. Move tooling under scripts/ and remove unused files.",
  run() {
    return trackedFiles().filter((p) => !p.includes("/") && !ALLOWED.has(p));
  },
};
