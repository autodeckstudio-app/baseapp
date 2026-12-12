// Branch names say what the branch is for.
import { execFileSync } from "node:child_process";
export default {
  name: "branch-name",
  rule: "Work branches are <type>/<kebab-description> with type feat, fix, chore, docs, refactor, test or claude.",
  run() {
    let branch = process.env.GITHUB_HEAD_REF || "";
    if (!branch && !process.env.GITHUB_ACTIONS) {
      try { branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim(); } catch {}
    }
    if (!branch || branch === "main") return [];
    return /^(feat|fix|chore|docs|refactor|test|claude)\/[a-z0-9]+(-[a-z0-9]+)*$/.test(branch) ? [] : [`branch ${branch}`];
  },
};
