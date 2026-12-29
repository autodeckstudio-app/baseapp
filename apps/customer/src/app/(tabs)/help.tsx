import {useAuth} from '../../hooks/useAuth';
import {useForegroundRefresh,useForegroundNow} from '../../hooks/useForegroundRefresh';
// Help: go straight to the task, reach a person in one tap, a few quick answers, then where the studio is.
import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Linking, Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { NavIcon } from "../../ui/NavIcon";
import { HeadRow } from "../../ui/stage";
import { Panel, PanelRow, Section, panelBox } from "../../ui/floor";
import { FAQ, GOOGLE_REVIEW_URL, INSTAGRAM_URL, PRIVACY_POLICY_URL, STUDIO_INFO, TERMS_URL, formatHours, isOpenNow, type LiveStudioInfo } from "../../lib/studio-info";
import { getStudioInfo } from "../../lib/booking-service";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { Notice, Screen, T } from "../../ui/kit";
import { StudioContactDetails } from "../../ui/StudioContactDetails";
import { searchFaq } from "../../lib/faq-search";

export default function HelpScreen() {
  const { colors, name } = useExperienceTheme();
  const router = useRouter();
  const cut = name === "light" ? "#FFFFFF" : "#18181C";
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
  const contacts: { label: string; say: string; press: () => void }[] = [
    ...(s.phone ? [{ label: "Call", say: "Call the studio", press: link(`tel:${s.phone}`) }] : []),
    ...(s.whatsapp ? [{ label: "WhatsApp", say: "WhatsApp the studio", press: link(`https://wa.me/${s.whatsapp}${asked ? `?text=${encodeURIComponent(`Hi AutoDeck, I have a question about ${asked}.`)}` : ""}`) }] : []),
    { label: "Message", say: "Message the office", press: () => router.navigate("/(tabs)/messages") },
  ];
  const more = [
    ...(GOOGLE_REVIEW_URL ? [{ label: "Review us", url: GOOGLE_REVIEW_URL }] : []),
    ...(INSTAGRAM_URL ? [{ label: "Instagram", url: INSTAGRAM_URL }] : []),
    ...(PRIVACY_POLICY_URL ? [{ label: "Privacy", url: PRIVACY_POLICY_URL }] : []),
    ...(TERMS_URL ? [{ label: "Terms", url: TERMS_URL }] : []),
  ];
  return (
    <Screen appBar="Help & contact" header={<HeadRow testID="tab-head" title="How can we help?" object="surface" live={!!openNow} sub={openNow === null ? "A person replies" : openNow ? "The studio is open now" : "Closed now, message us any time"} />}>
      <Panel testID="help-tasks">
        <PanelRow object="bookings" title="My visit" sub="Change, cancel, find out" word="Open" onPress={() => router.navigate("/(tabs)/bookings")} />
        <PanelRow object="tools" title="My car has a problem" sub="We check it, then send a price" word="Tell us" onPress={() => router.navigate("/(tabs)/repairs")} />
        <PanelRow object="ceramic" title="A problem after a visit" word="Tell us" onPress={() => router.navigate({ pathname: "/(tabs)/messages", params: { about: "My visit" } })} />
        <PanelRow object="document" title="Bills and past visits" word="Open" onPress={() => router.navigate("/(tabs)/garage/history")} />
      </Panel>
      <Section name="Talk to us">
        {asked ? <T tone="secondary">{`Ask us about ${asked}.`}</T> : null}
        <View testID="help-contacts" style={{ flexDirection: "row", gap: 8 }}>
          {contacts.map((c) => <Pressable key={c.label} accessibilityRole="button" accessibilityLabel={c.say} onPress={c.press} style={({ pressed }) => ({ ...panelBox, flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
            <T style={{ fontWeight: "500" }} numberOfLines={1}>{c.label}</T>
          </Pressable>)}
        </View>
        {hasContact ? null : <Notice title="Studio contact unavailable" body="Contact details could not load. Your requests and bookings have not changed." />}
      </Section>
      {shown.length ? <Section name="Quick answers">
        <Panel>
          {shown.map((f, i) => (
            <View key={f.q}>
              <Pressable accessibilityRole="button" accessibilityLabel={f.q} aria-expanded={open===i} accessibilityState={{expanded:open===i}} onPress={() => setOpen(open === i ? null : i)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 }}><T {...(open===i?{}:{numberOfLines:1})} style={{flex:1,minWidth:0}}>{f.q}</T><View style={{transform:[{rotate:open===i?'270deg':'180deg'}]}}><NavIcon name="back" size={14} color={colors.textTertiary} cut={cut}/></View></Pressable>
              {open === i ? <View style={{ paddingBottom: 12, gap: 6 }}>{f.facts.map((fact) => <View key={fact.label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}><T role="caption" tone="secondary" style={{ flexShrink: 0 }}>{fact.label}</T><T role="caption" style={{ flex: 1, textAlign: "right" }}>{fact.detail}</T></View>)}</View> : null}
            </View>
          ))}
        </Panel>
      </Section> : null}
      {s.address ? <Section name="Visit the studio">
        <StudioContactDetails address={s.address} hours={s.hours} onDirections={s.mapsUrl ? link(s.mapsUrl) : undefined} />
      </Section> : null}
      <View testID="help-more" style={{ ...panelBox, flexDirection: "row" }}>
        {more.map((m, i) => <Pressable key={m.label} accessibilityRole="link" accessibilityLabel={m.label} onPress={link(m.url)} style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.borderSubtle }}><T role="caption" tone="secondary">{m.label}</T></Pressable>)}
      </View>
    </Screen>
  );
}
