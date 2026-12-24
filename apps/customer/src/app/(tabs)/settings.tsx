import { ObjectHeader } from "../../ui/PageScene";
// Settings (phase 3 design): which alerts to send, and where. The in-app list
// under Notifications always keeps every message; these switches only decide
// which ones also arrive as a phone alert.
import { useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { useAuth } from "../../hooks/useAuth";
import { enablePush, pushPermission } from "../../lib/push";
import { loadNotificationPrefs, saveNotificationPrefs, TOPIC_ROWS, type NotificationPrefs } from "../../lib/notification-prefs";
import { LANGS, useLang, setLang } from "../../lib/i18n";
import { ChoicePill } from "../../ui/store-bits";
import { Loading, Notice, Pane, Row, Screen, T, SectionTitle } from "../../ui/kit";

export default function SettingsScreen() {
  const { colors } = useExperienceTheme();
  const auth = useAuth();
  const { lang } = useLang();
  const customerId = auth.status === "ready" ? auth.customerDocId : null;
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [failed, setFailed] = useState<"load" | "save" | null>(null);
  const [permission, setPermission] = useState(() => pushPermission());

  useEffect(() => {
    if (!customerId) return;
    let active = true;
    setPrefs(null);
    setFailed(null);
    loadNotificationPrefs(customerId).then((p) => { if (active) setPrefs(p); }).catch(() => { if (active) setFailed("load"); });
    return () => { active = false; };
  }, [customerId]);

  async function change(next: NotificationPrefs) {
    if (!customerId || !prefs) return;
    const before = prefs;
    setPrefs(next);
    setFailed(null);
    try { await saveNotificationPrefs(customerId, next); } catch { setPrefs(before); setFailed("save"); }
  }

  async function setPush(on: boolean) {
    if (!prefs) return;
    if (on && pushPermission() === "prompt") {
      const result = await enablePush().catch(() => pushPermission());
      setPermission(result);
      if (result !== "on") return;
    }
    await change({ ...prefs, push: on });
  }

  const header = <ObjectHeader object="tools" title="Settings" sub="Choose what we tell you about." />;
  if (auth.status !== "ready") return <Loading />;
  if (!customerId) return <Screen appBar="Settings" header={header}><Notice title="Your profile is still linking" body="Try again in a moment." /></Screen>;
  if (failed === "load") return <Screen appBar="Settings" header={header}><Notice title="Settings could not load" body="Check your connection and open this page again." /></Screen>;
  if (!prefs) return <Loading />;

  const toggle = (value: boolean, label: string, onChange: (v: boolean) => void, disabled = false) => (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      accessibilityLabel={label}
      trackColor={{ false: colors.borderStrong, true: colors.accent }}
      thumbColor={colors.surfaceElevated}
      {...({ activeThumbColor: colors.surfaceElevated } as object)}
    />
  );
  const blocked = permission === "denied" || permission === "unavailable";

  return (
    <Screen appBar="Settings" header={header}>
      {failed === "save" ? <Notice title="Not saved" body="Your change did not save. Check your connection and try again." /> : null}
      <View style={{ gap: 12 }}>
        <SectionTitle>Tell me about</SectionTitle>
        <Pane pad="gap">
          {TOPIC_ROWS.map((row, i) => (
            <Row
              key={row.key}
              title={row.title}
              detail={row.detail}
              last={i === TOPIC_ROWS.length - 1}
              trailing={toggle(prefs.topics[row.key], row.title, (v) => void change({ ...prefs, topics: { ...prefs.topics, [row.key]: v } }))}
            />
          ))}
        </Pane>
      </View>
      <View style={{ gap: 12 }}>
        <SectionTitle>Where</SectionTitle>
        <Pane pad="gap">
          <Row
            title="App notifications"
            detail={blocked ? (permission === "denied" ? "Blocked in your browser settings" : "Not available on this browser") : "Alerts on this phone"}
            last
            trailing={toggle(prefs.push && !blocked, "App notifications", (v) => void setPush(v), blocked)}
          />
        </Pane>
        <T role="caption" tone="tertiary">Every message also stays under Notifications in the app.</T>
      </View>
      {LANGS.length > 1 ? <View style={{ gap: 12 }}>
        <SectionTitle>Language</SectionTitle>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {LANGS.map((l) => <ChoicePill key={l.code} label={l.label} on={lang === l.code} onPress={() => setLang(l.code)} />)}
        </View>
        <T role="caption" tone="tertiary">{lang === "en" ? "Prices, dates and bills stay the same in every language." : "Preview: some words are translated so far. Prices, dates and bills stay the same."}</T>
      </View> : null}
    </Screen>
  );
}
