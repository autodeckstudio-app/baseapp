// Expo inlines direct EXPO_PUBLIC_* references. These are UI gates only;
// the corresponding server gate must also be enabled to use the feature.
export const STORE_RELEASE_ENABLED = process.env.EXPO_PUBLIC_STORE_RELEASE_ENABLED === "true";
export const CAR_REPORT_RELEASE_ENABLED = process.env.EXPO_PUBLIC_CAR_REPORT_RELEASE_ENABLED === "true";
