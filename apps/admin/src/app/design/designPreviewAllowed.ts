// Vercel sets VERCEL_ENV to "production" only for the live deployment.
export function designPreviewAllowed(env: Record<string, string | undefined>): boolean {
  return env.VERCEL_ENV !== "production";
}
