// Change your name where it is shown: on the You page.
// One save at a time, and a late answer from before an account switch touches nothing.
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { updateProfile } from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { useAuth } from "../hooks/useAuth";
import { db } from "../lib/firebase";
import { useLang } from "../lib/i18n";
import { Button, Field, T } from "./kit";

export function NameForm({ onDone }: { onDone: () => void }) {
  const auth = useAuth();
  const { t } = useLang();
  const ready = auth.status === "ready" ? auth : null;
  const scope = JSON.stringify(ready ? [ready.user.uid, ready.customerDocId, ready.claims.tenantId] : [auth.status]);
  const scopeNow = useRef(scope), mounted = useRef(true), lock = useRef(false);
  scopeNow.current = scope;
  const [draft, setDraft] = useState(ready?.user.displayName ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function save() {
    if (!ready || lock.current) return;
    if (!ready.customerDocId) { setError("Your profile is still linking. Try again once it is ready."); return; }
    const next = draft.trim();
    if (next.length < 2 || next.length > 100) { setError("Enter your name, 2 to 100 characters."); return; }
    const from = scope, current = () => mounted.current && scopeNow.current === from;
    lock.current = true;
    setSaving(true);
    setError(null);
    try {
      await updateDoc(doc(db, COLLECTIONS.customers(), ready.customerDocId), { name: next, updatedAt: new Date().toISOString() });
      if (!current()) return;
      await updateProfile(ready.user, { displayName: next });
      if (current()) onDone();
    } catch {
      if (current()) setError("We could not save your name. Try again.");
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <View testID="name-form" style={{ gap: space.breath }}>
      <Field label="Your name" value={draft} onChangeText={setDraft} autoCapitalize="words" maxLength={100} />
      {error ? <T tone="danger">{error}</T> : null}
      <View style={{ flexDirection: "row", gap: space.breath }}>
        <Button label={t("Save")} busy={saving} onPress={() => void save()} style={{ flex: 1 }} />
        <Button kind="quiet" label={t("Cancel")} onPress={onDone} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
