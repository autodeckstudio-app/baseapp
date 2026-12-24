import { ObjectHeader } from "../../ui/ObjectHeader";
// Settings: your name and licence, which alerts to send, sign out. The in-app list
// under Notifications always keeps every message; these switches only decide
// which ones also arrive as a phone alert.
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useAuth } from "../../hooks/useAuth";
import { enablePush, pushPermission } from "../../lib/push";
import { loadNotificationPrefs, saveNotificationPrefs, TOPIC_ROWS, type NotificationPrefs } from "../../lib/notification-prefs";
import { LANGS, useLang, setLang } from "../../lib/i18n";
import { ChoicePill } from "../../ui/store-bits";
import { AccountSection } from "../../ui/AccountSection";
import { OnOff } from "../../ui/choices";
import { Panel, PanelRow, Section } from "../../ui/floor";
import { Loading, Notice, Screen, T, SectionTitle } from "../../ui/kit";

export default function SettingsScreen() {
  const { open } = useLocalSearchParams<{ open?: string }>();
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

  const header = <ObjectHeader object="tools" title="Settings" />;
  if (auth.status !== "ready") return <Loading />;
  const toggle = (value: boolean, label: string, onChange: (v: boolean) => void, disabled = false) => <OnOff value={value} label={label} onChange={onChange} disabled={disabled} />;
  const blocked = permission === "denied" || permission === "unavailable";

  return (
    <Screen appBar="Settings" header={header}>
      <AccountSection open={open}>
        {!customerId ? <Notice title="Your profile is still linking" body="Your alerts show here in a moment." />
          : failed === "load" ? <Notice title="Alerts could not load" body="Check your connection and open this page again." />
            : prefs ? <Section name="Tell me about">
              {failed === "save" ? <Notice title="Not saved" body="Your change did not save. Check your connection and try again." /> : null}
              <Panel>
                {TOPIC_ROWS.map((row) => <PanelRow key={row.key} title={row.title} sub={row.detail} trailing={toggle(prefs.topics[row.key], row.title, (v) => void change({ ...prefs, topics: { ...prefs.topics, [row.key]: v } }))} />)}
              </Panel>
              <Panel><PanelRow title="Alerts on this phone" sub={permission === "denied" ? "Blocked in your browser settings" : permission === "unavailable" ? "Not available on this browser" : "Everything also stays under the bell"} trailing={toggle(prefs.push && !blocked, "Alerts on this phone", (v) => void setPush(v), blocked)} /></Panel>
            </Section> : null}
      </AccountSection>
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
