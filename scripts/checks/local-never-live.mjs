// Local runs and tester builds never point at the live Firebase project.
import { read } from "./lib.mjs";
const LIVE = "autodeck-studio";
export default {
  name: "local-never-live",
  rule: "The .firebaserc default, the local stack project and the EAS development and preview profiles must be demo- projects.",
  run() {
    const out = [];
    const rc = JSON.parse(read(".firebaserc"));
    if (!/^demo-/.test(rc.projects?.default ?? "")) out.push(`.firebaserc default is ${rc.projects?.default}`);
    const envLib = read("scripts/lib/local-emulator-env.mjs");
    if (!/\?\? "demo-[a-z0-9-]+"/.test(envLib)) out.push("scripts/lib/local-emulator-env.mjs default project is not demo-");
    const eas = JSON.parse(read("apps/customer/eas.json.example") || "{}");
    for (const [profile, cfg] of Object.entries(eas.build ?? {})) {
      if (profile === "production") continue;
      if (cfg.env?.EXPO_PUBLIC_FIREBASE_PROJECT_ID === LIVE) out.push(`eas.json.example profile ${profile} uses ${LIVE}`);
    }
    if (!read("apps/customer/app.config.ts").includes("EAS_BUILD_PROFILE")) out.push("apps/customer/app.config.ts lost the tester-build guard");
    return out;
  },
};
