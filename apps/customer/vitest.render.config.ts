import { defineConfig } from "vitest/config";
import path from "node:path";

// Isolated render harness: renders real kit components (Notice/Button/T) with
// react-native-web standing in for react-native. Proves JSX wiring + copy reach
// the rendered tree. Does NOT prove on-device behavior, navigation, or styling.
export default defineConfig({
  esbuild: { jsx: "automatic" },
  // Production render state. Dev-only CommonJS fixtures cannot be loaded by the ESM harness.
  // Both default and payment render entries exercise the same production branch.
  define: { __DEV__: "false" },
  resolve: {
    alias: [
      { find: /^react-native-safe-area-context$/, replacement: path.resolve(__dirname, "test/stubs/safe-area.ts") },
      { find: /^react-native$/, replacement: "react-native-web" },
      { find: /^expo-router$/, replacement: path.resolve(__dirname, "test/stubs/expo-router.ts") },
      { find: /^expo-crypto$/, replacement: path.resolve(__dirname, "test/stubs/expo-crypto.ts") },
      { find: /^@autodeck\/ui\/native$/, replacement: path.resolve(__dirname, "test/stubs/ui-native.ts") },
      { find: /^\.\/AppBar$/, replacement: path.resolve(__dirname, "test/stubs/app-bar.tsx") },
      { find: /^\.\.\/AppBar$/, replacement: path.resolve(__dirname, "test/stubs/app-bar.tsx") },
      { find: /^\.\.\/\.\.\/\.\.\/ui\/AppBar$/, replacement: path.resolve(__dirname, "test/stubs/app-bar.tsx") },
    ],
  },
  test: { setupFiles: ["./test/render-setup.ts"], include: ["src/**/*.render.test.tsx"], exclude: ["src/app/(tabs)/bookings/booking-payment.render.test.tsx"] },
});
