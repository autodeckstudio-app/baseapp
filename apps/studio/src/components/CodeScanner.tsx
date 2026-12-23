// Reads a check-in square with the phone's camera. Chrome on Android can do this by itself; where it cannot,
// nothing is shown and staff type the code instead, so no scanning library is shipped to every phone.
import { createElement, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Button, colors, radius, spacing, typography } from "@autodeck/ui";

type Detector = { detect: (video: unknown) => Promise<{ rawValue: string }[]> };
type Stream = { getTracks: () => { stop: () => void }[] };
type Video = { srcObject: Stream | null; play: () => Promise<void>; readyState: number };
const web = () => globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector; navigator?: { mediaDevices?: { getUserMedia: (o: object) => Promise<Stream> } } };

export const canScan = (): boolean => typeof web().BarcodeDetector === "function" && Boolean(web().navigator?.mediaDevices);

export function CodeScanner({ onCode }: { onCode: (text: string) => void }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const video = useRef<Video | null>(null);
  const found = useRef(onCode);
  found.current = onCode;
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    let stream: Stream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => { live = false; if (timer) clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    void (async () => {
      try {
        const detector = new (web().BarcodeDetector!)({ formats: ["qr_code"] });
        stream = await web().navigator!.mediaDevices!.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!live || !video.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        const look = async () => {
          if (!live || !video.current) return;
          // One look every 300ms is quick enough at a desk and keeps a mid-range phone cool.
          const hit = video.current.readyState >= 2 ? (await detector.detect(video.current).catch(() => []))[0] : undefined;
          if (!live) return;
          if (hit?.rawValue) { stop(); setOn(false); found.current(hit.rawValue); return; }
          timer = setTimeout(() => void look(), 300);
        };
        await look();
      } catch {
        if (!live) return;
        stop();
        setOn(false);
        setError("The camera did not open. Allow the camera in the browser, or type the code.");
      }
    })();
    return stop;
  }, [on]);
  if (!canScan()) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      {on ? createElement("video", { ref: (el: Video | null) => { video.current = el; }, muted: true, playsInline: true, "aria-label": "Camera", style: { width: "100%", height: 280, objectFit: "cover", borderRadius: radius.lg, backgroundColor: colors.border } }) : null}
      <Button label={on ? "Stop camera" : "Scan code"} variant={on ? "secondary" : "primary"} onPress={() => { setError(null); setOn((v) => !v); }} />
      {error ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.error }}>{error}</Text> : null}
    </View>
  );
}
