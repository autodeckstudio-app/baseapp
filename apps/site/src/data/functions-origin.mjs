// One origin for every Cloud Function the site calls. Live by default; the local
// stack sets PUBLIC_FUNCTIONS_ORIGIN to the functions emulator so a local run
// never calls the live project.
export const FUNCTIONS_ORIGIN = (import.meta.env && import.meta.env.PUBLIC_FUNCTIONS_ORIGIN) || 'https://asia-south1-autodeck-studio.cloudfunctions.net';
