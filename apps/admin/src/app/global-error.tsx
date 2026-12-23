"use client";

import { CrashScreen } from "../components/CrashScreen";
import { ThemeStyle } from "../experience/ThemeStyle";

// Catches a failure in the root layout itself (for example the sign-in provider), so Admin never shows a blank page.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en" data-theme="light">
      <head>
        <ThemeStyle />
      </head>
      <body style={{ margin: 0 }}>
        <CrashScreen error={error} />
      </body>
    </html>
  );
}
