import { Text, View } from 'react-native';
import { useExperienceTheme } from '@autodeck/ui/native';
import { finalChecksForServices } from '@autodeck/core';
import { metrics } from '../lib/metrics';
import { raised } from '../lib/raised';
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
/** What the studio checks before handover, from the same catalogue list staff use. Ticks appear as staff make them. */
export function FinalChecksPane({ services, ticks }: { services: Array<{ name: string; category: string }>; ticks: Record<string, { at: string }> | undefined }) {
  const { name, colors } = useExperienceTheme();
  const checks = services.length ? finalChecksForServices(services) : [];
  if (checks.length === 0) return null;
  const done = checks.filter((c) => ticks?.[c.id]).length;
  return (
    <View accessibilityLabel="What we check before handover" style={{ borderRadius: metrics.cardRadius, padding: metrics.cardPad, gap: 12, ...raised(name).card }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <Text style={{ flexShrink: 1, color: colors.textPrimary, fontSize: 15, fontWeight: '700' }}>What we check before handover</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{done} of {checks.length}</Text>
      </View>
      {checks.map((c) => {
        const t = ticks?.[c.id];
        return (
          <View key={c.id} accessibilityLabel={`${c.label}, ${t ? 'checked' : 'not yet'}`} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: t ? colors.textPrimary : colors.borderSubtle, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              {t ? <Text style={{ color: colors.textPrimary, fontSize: 12, fontWeight: '800' }}>✓</Text> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: t ? colors.textPrimary : colors.textSecondary, fontSize: 14, lineHeight: 19 }}>{c.label}</Text>
              {t ? <Text style={{ color: colors.textTertiary, fontSize: 11, lineHeight: 15 }}>{clock(t.at)}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
