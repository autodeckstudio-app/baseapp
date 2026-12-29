// One definition of the local emulator project and the env every surface needs
// to reach it. Used by scripts/qa.mjs and scripts/local-stack.mjs.
//
// The project id must start with "demo-": the Firebase CLI and SDKs never send
// a demo project's traffic to Google, so a local run cannot touch live data.

export const LOCAL_PROJECT_ID = process.env.LOCAL_PROJECT_ID ?? "demo-autodeck-qa";

export const EMULATOR_PORTS = { auth: 9099, firestore: 8099, functions: 5001, storage: 9199, ui: 4000 };

/** Signs the pretend payment window's answer in the browser tests. Made up; opens nothing. */
export const PAY_WINDOW_SECRET = "zz-qa-pretend-payment-window";

export function assertLocalProject(projectId = LOCAL_PROJECT_ID) {
  if (!/^demo-[a-z0-9-]+$/.test(projectId)) {
    throw new Error(`LOCAL_PROJECT_ID must start with "demo-" (got "${projectId}"). Local runs never use a real Firebase project.`);
  }
  return projectId;
}

// Env for server-side code (Admin SDK, seed scripts, the admin Next server).
export function serverEmulatorEnv(projectId = LOCAL_PROJECT_ID) {
  assertLocalProject(projectId);
  return {
    GCLOUD_PROJECT: projectId,
    FIRESTORE_EMULATOR_HOST: `127.0.0.1:${EMULATOR_PORTS.firestore}`,
    FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${EMULATOR_PORTS.auth}`,
    FIREBASE_STORAGE_EMULATOR_HOST: `127.0.0.1:${EMULATOR_PORTS.storage}`,
  };
}

// Env baked into the customer, studio and admin web bundles. browserHost is the
// name the browser uses to reach the emulators.
export function appEmulatorEnv(browserHost = "127.0.0.1", projectId = LOCAL_PROJECT_ID) {
  assertLocalProject(projectId);
  return {
    EXPO_PUBLIC_USE_FIREBASE_EMULATOR: "true",
    EXPO_PUBLIC_FIREBASE_EMULATOR_HOST: browserHost,
    EXPO_PUBLIC_FIRESTORE_EMULATOR_PORT: String(EMULATOR_PORTS.firestore),
    EXPO_PUBLIC_FUNCTIONS_EMULATOR_PORT: String(EMULATOR_PORTS.functions),
    EXPO_PUBLIC_AUTH_EMULATOR_PORT: String(EMULATOR_PORTS.auth),
    EXPO_PUBLIC_STORAGE_EMULATOR_PORT: String(EMULATOR_PORTS.storage),
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: projectId,
    EXPO_PUBLIC_FIREBASE_API_KEY: "demo-key",
    NEXT_PUBLIC_USE_FIREBASE_EMULATOR: "true",
    NEXT_PUBLIC_FIREBASE_EMULATOR_HOST: browserHost,
    NEXT_PUBLIC_FIRESTORE_EMULATOR_PORT: String(EMULATOR_PORTS.firestore),
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: projectId,
    NEXT_PUBLIC_FIREBASE_API_KEY: "demo-key",
    PUBLIC_FUNCTIONS_ORIGIN: `http://${browserHost}:${EMULATOR_PORTS.functions}/${projectId}/asia-south1`,
  };
}

// The functions emulator asks for every defineString param and secret on start
// and waits forever without them. Inert, clearly fake values for demo projects.
export function inertFunctionsEnvFiles(projectId = LOCAL_PROJECT_ID) {
  assertLocalProject(projectId);
  const inert = "https://zz-qa-disabled.invalid";
  return {
    [`functions/.env.${projectId}`]: [
      "# Generated for the demo emulator project. Inert values, not secrets.",
      `CATALOGUE_PRICE_WORKER_ORIGIN=${inert}`,
      `CATALOGUE_WORKER_ORIGIN=${inert}`,
      `CATALOGUE_DESCRIPTION_RESOLVER_ORIGIN=${inert}`,
      `CATALOGUE_DESCRIPTION_SOURCE_ORIGIN=${inert}`,
      `CATALOGUE_DESCRIPTION_RUNTIME_DIGEST=${"0".repeat(64)}`,
      "",
    ].join("\n"),
    // The Razorpay pair is read only by scripts/lib/razorpay-stand-in.cjs and the browser tests' payment window.
    "functions/.secret.local": `GOOGLE_ROUTES_API_KEY=zz-qa-not-a-key\nRAZORPAY_KEY_ID=zz-qa-not-a-key\nRAZORPAY_KEY_SECRET=${PAY_WINDOW_SECRET}\n`,
  };
}
