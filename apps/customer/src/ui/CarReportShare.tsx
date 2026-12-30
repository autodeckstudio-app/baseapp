// Share this car's history (design "History"). One live link per car; sharing again keeps the same link.
import { useEffect, useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import type { CarReportLinkState } from "@autodeck/core";
import { Button, LinkAction, Pane, T } from "./kit";
import { carReportUrl, getMyCarReportLink, setCarReportLink } from "../lib/car-report-service";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

async function shareOrCopy(message: string, url: string): Promise<"shared" | "copied" | "failed"> {
  // Phones always get the share sheet. On the web, use it where the browser has one, else copy the link.
  const nav = (globalThis as { navigator?: { share?: unknown; clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator;
  const sheet = Platform.OS !== "web" || typeof nav?.share === "function";
  if (sheet) {
    try { await Share.share({ message }); return "shared"; } catch { if (Platform.OS !== "web") return "failed"; }
  }
  const write = nav?.clipboard?.writeText;
  if (!write) return "failed";
  try { await write.call(nav.clipboard, url); return "copied"; } catch { return "failed"; }
}

function CheckRow({ label, on, disabled, onPress }: { label: string; on: boolean; disabled: boolean; onPress: () => void }) {
  const { colors } = useExperienceTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} aria-checked={on} accessibilityState={{ checked: on, disabled }} disabled={disabled} onPress={onPress}
      style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, alignSelf: "flex-start", opacity: disabled ? 0.5 : 1 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? colors.textPrimary : colors.borderSubtle, alignItems: "center", justifyContent: "center" }}>
        {on ? <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors.textPrimary }} /> : null}
      </View>
      <T role="bodyStrong">{label}</T>
    </Pressable>
  );
}

export function CarReportShare({ vehicleId, carName }: { vehicleId: string; carName: string }) {
  const [link, setLink] = useState<CarReportLinkState | null>(null);
  const [showPrices, setShowPrices] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getMyCarReportLink(vehicleId).then((s) => { if (alive) { setLink(s); setShowPrices(s.showPrices); } }, () => { if (alive) setLink({ token: null, showPrices: false, expiresAt: null }); });
    return () => { alive = false; };
  }, [vehicleId]);

  const run = async (share: boolean, prices: boolean, thenShare: boolean) => {
    setBusy(true); setNote(null);
    try {
      const s = await setCarReportLink(vehicleId, share, prices);
      setLink(s); setShowPrices(s.showPrices || prices);
      if (thenShare && s.token) {
        const url = carReportUrl(s.token);
        const r = await shareOrCopy(`${carName} service history from AutoDeck: ${url}`, url);
        setNote(r === "copied" ? "Link copied. Paste it in a chat with the buyer." : r === "failed" ? url : null);
      }
      if (!share) setNote("Sharing stopped. The old link no longer opens.");
    } catch {
      setNote("Could not update sharing. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!link) return null;
  return (
    <Pane pad="inset">
      <View style={{ gap: 12 }}>
        <T role="heading">Share this car's history</T>
        <T role="caption" tone="secondary">Anyone with the link sees this page. Handy when you sell the car.</T>
        <CheckRow label="Show prices" on={showPrices} disabled={busy}
          onPress={() => { const next = !showPrices; setShowPrices(next); if (link.token) void run(true, next, false); }} />
        <Button label="Share report" busy={busy} onPress={() => void run(true, showPrices, true)} testID="car-report-share" />
        {link.token && link.expiresAt ? <T role="caption" tone="secondary">{`Sharing is on. The link works until ${day(link.expiresAt)}.`}</T> : null}
        {note ? <T role="caption" tone="secondary" >{note}</T> : null}
        {link.token ? <LinkAction label="Stop sharing" onPress={() => void run(false, false, false)} testID="car-report-stop" /> : null}
      </View>
    </Pane>
  );
}
