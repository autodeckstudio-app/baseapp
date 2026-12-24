import { cardBox, listBox } from "../../lib/metrics";
import { IconMark, TabHead } from "../../ui/TabHead";
import {useAuth} from '../../hooks/useAuth';
import {useForegroundRefresh,useForegroundNow} from '../../hooks/useForegroundRefresh';
// Help: reach the studio in one tap, go straight to the task, a few quick answers, then where the studio is.
import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Linking, Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { NavIcon, type NavIconName } from "../../ui/NavIcon";
import { useLang } from "../../lib/i18n";
import { FAQ, GOOGLE_REVIEW_URL, INSTAGRAM_URL, PRIVACY_POLICY_URL, STUDIO_INFO, TERMS_URL, formatHours, isOpenNow, type LiveStudioInfo } from "../../lib/studio-info";
import { getStudioInfo } from "../../lib/booking-service";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { Notice, Screen, SectionTitle, T } from "../../ui/kit";
import { StudioContactDetails } from "../../ui/StudioContactDetails";
import { searchFaq } from "../../lib/faq-search";

export default function HelpScreen() {
  const { colors, name } = useExperienceTheme();
  const router = useRouter();
  const cut = name === "light" ? "#FFFFFF" : "#18181C";
  const { t } = useLang();
  const [open, setOpen] = useState<number | null>(null);
  const { q: initialQuery, service: serviceName } = useLocalSearchParams<{ q?: string; service?: string }>();
  // Opened from search with a question: matching answers first, else the whole short list.
  const found = typeof initialQuery === "string" && initialQuery ? searchFaq(FAQ, initialQuery.slice(0, 160)) : FAQ;
  const shown = found.length ? found : FAQ;
  const auth=useAuth();
  const owner=auth.status==="ready"?`${auth.claims.tenantId}:${auth.user.uid}`:null;
  const now=useForegroundNow(owner);
  const [refreshTick,setRefreshTick]=useState(0);
  const firstFocus=useRef<string|null>(null);
  useForegroundRefresh(()=>{if(firstFocus.current!==owner){firstFocus.current=owner;return;}setRefreshTick(value=>value+1)},owner);
  const [liveSource,setLiveSource]=useState<{owner:string|null;info:LiveStudioInfo|null}>({owner:null,info:null});
  const liveInfo=liveSource.owner===owner?liveSource.info:null;
  useEffect(()=>{
    if(!owner)return;
    let active=true;
    void getStudioInfo(FIRST_STUDIO_ID).then(info=>{if(active)setLiveSource({owner,info})}).catch(()=>{if(active)setLiveSource({owner,info:null})});
    return()=>{active=false};
  },[owner,refreshTick]);
  const s={...STUDIO_INFO,hours:liveInfo?.operatingHours?.length?formatHours(liveInfo.operatingHours):"Opening hours unavailable"};
  const openNow=isOpenNow(liveInfo?.operatingHours,new Date(now),liveInfo?.timezone,liveInfo?.holidays??[]);
  const hasContact = Boolean(s.phone || s.whatsapp);
  const link = (url: string) => () => void Linking.openURL(url);
  const asked = typeof serviceName === "string" ? serviceName.trim().slice(0, 160) : "";
  const contacts: { label: string; say: string; icon: NavIconName; press: () => void }[] = [
    ...(s.phone ? [{ label: "Call", say: "Call the studio", icon: "call" as const, press: link(`tel:${s.phone}`) }] : []),
    ...(s.whatsapp ? [{ label: "WhatsApp", say: "WhatsApp the studio", icon: "whatsapp" as const, press: link(`https://wa.me/${s.whatsapp}${asked ? `?text=${encodeURIComponent(`Hi AutoDeck, I have a question about ${asked}.`)}` : ""}`) }] : []),
    { label: "Message", say: "Message the office", icon: "chat", press: () => router.navigate("/(tabs)/messages") },
    ...(s.mapsUrl ? [{ label: "Directions", say: "Directions to AutoDeck Studio", icon: "directions" as const, press: link(s.mapsUrl) }] : []),
  ];
  // The things people open Help for, each one tap from the page that does it.
  const tasks: { title: string; icon: NavIconName; press: () => void }[] = [
    { title: "Track, change or cancel a visit", icon: "bookings", press: () => router.navigate("/(tabs)/bookings") },
    { title: "Get a repair checked", icon: "tools", press: () => router.navigate("/(tabs)/repairs") },
    { title: "Car papers and warranty", icon: "garage", press: () => router.navigate("/(tabs)/garage") },
    { title: "Report a problem", icon: "chat", press: () => router.navigate({ pathname: "/(tabs)/messages", params: { about: "My visit" } }) },
  ];
  const more = [
    ...(GOOGLE_REVIEW_URL ? [{ label: "Review us", url: GOOGLE_REVIEW_URL }] : []),
    ...(INSTAGRAM_URL ? [{ label: "Instagram", url: INSTAGRAM_URL }] : []),
    ...(PRIVACY_POLICY_URL ? [{ label: "Privacy", url: PRIVACY_POLICY_URL }] : []),
    ...(TERMS_URL ? [{ label: "Terms", url: TERMS_URL }] : []),
  ];
  const line = (last: boolean) => ({ minHeight: 48, flexDirection: "row" as const, alignItems: "center" as const, gap: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.borderSubtle });
  return (
    <Screen appBar="Help & contact" header={<TabHead mark={<IconMark icon="call" />} title="Help & contact" sub={openNow === null ? "Call, message or find an answer" : openNow ? "The studio is open now" : "Closed now. Message us any time."} live={openNow ? "open" : false} />}>
      {asked ? <T tone="secondary">{`Ask us about ${asked}. Call or message below.`}</T> : null}
      <View testID="help-contacts" style={{ ...cardBox(colors), paddingVertical: 12, flexDirection: "row", justifyContent: "space-between" }}>
        {contacts.map((c) => <Pressable key={c.label} accessibilityRole="button" accessibilityLabel={c.say} onPress={c.press} style={({ pressed }) => ({ flex: 1, minHeight: 44, alignItems: "center", gap: 4, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.borderSubtle }}><NavIcon name={c.icon} color={colors.textPrimary} size={19} cut={colors.borderSubtle} /></View>
          <T role="caption" numberOfLines={1}>{c.label}</T>
        </Pressable>)}
      </View>
      {hasContact ? null : <Notice title="Studio contact unavailable" body="Contact details could not load. Your requests and bookings have not changed." />}
      <View testID="help-tasks" style={{ gap: 8 }}>
        <SectionTitle>What do you need?</SectionTitle>
        <View style={listBox(colors)}>
          {tasks.map((x, i) => <Pressable key={x.title} accessibilityRole="button" accessibilityLabel={x.title} onPress={x.press} style={({ pressed }) => ({ ...line(i === tasks.length - 1), opacity: pressed ? 0.7 : 1 })}>
            <NavIcon name={x.icon} size={18} color={colors.textSecondary} cut={cut} />
            <T numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{x.title}</T>
            <NavIcon name="proceed" size={14} color={colors.textTertiary} cut={cut} />
          </Pressable>)}
        </View>
      </View>
      {shown.length ? <View style={{ gap: 8 }}>
        <SectionTitle>Quick answers</SectionTitle>
        <View style={listBox(colors)}>
          {shown.map((f, i) => (
            <View key={f.q}>
              <Pressable accessibilityRole="button" accessibilityLabel={f.q} accessibilityState={{expanded:open===i}} onPress={() => setOpen(open === i ? null : i)} style={line(open === i || i === shown.length - 1)}><T {...(open===i?{}:{numberOfLines:1})} style={{flex:1,minWidth:0}}>{f.q}</T><View style={{transform:[{rotate:open===i?'270deg':'180deg'}]}}><NavIcon name="back" size={14} color={colors.textTertiary} cut={cut}/></View></Pressable>
              {open === i ? <View style={{ paddingBottom: 12, gap: 6, borderBottomWidth: i === shown.length - 1 ? 0 : 1, borderBottomColor: colors.borderSubtle }}>{f.facts.map((fact) => <View key={fact.label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}><T role="caption" tone="secondary" style={{ flexShrink: 0 }}>{fact.label}</T><T role="caption" style={{ flex: 1, textAlign: "right" }}>{fact.detail}</T></View>)}</View> : null}
            </View>
          ))}
        </View>
      </View> : null}
      {s.address ? <View style={{ gap: 10 }}>
        <SectionTitle>Visit us</SectionTitle>
        <StudioContactDetails address={s.address} hours={s.hours} onDirections={s.mapsUrl ? link(s.mapsUrl) : undefined} />
      </View> : null}
      <View testID="help-more" style={{ ...cardBox(colors), flexDirection: "row" }}>
        {more.map((m, i) => <Pressable key={m.label} accessibilityRole="link" accessibilityLabel={m.label} onPress={link(m.url)} style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.borderSubtle }}><T role="caption" tone="secondary">{m.label}</T></Pressable>)}
      </View>
    </Screen>
  );
}
