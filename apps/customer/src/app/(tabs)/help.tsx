import {useAuth} from '../../hooks/useAuth';
import {useForegroundRefresh,useForegroundNow} from '../../hooks/useForegroundRefresh';
// Help: call, WhatsApp, location, hours and a short FAQ.
import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Linking, Pressable, View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { useExperienceTheme } from "@autodeck/ui/native";
import { NavIcon, type NavIconName } from "../../ui/NavIcon";
import { useLang } from "../../lib/i18n";
import { FAQ, STUDIO_INFO, formatHours, isOpenNow, type LiveStudioInfo } from "../../lib/studio-info";
import { getStudioInfo } from "../../lib/booking-service";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { Field, Notice, PageHeader, Pane, Row, Screen, SectionTitle, T } from "../../ui/kit";
import { StudioContactDetails } from "../../ui/StudioContactDetails";
import { glassPane } from "../../lib/glass-pane";
import { searchFaq } from "../../lib/faq-search";

export default function HelpScreen() {
  const { colors, name } = useExperienceTheme();
  const router = useRouter();
  const cut = name === "light" ? "#FFFFFF" : "#18181C";
  const { t } = useLang();
  const [open, setOpen] = useState<number | null>(null);
  const { q: initialQuery, service: serviceName } = useLocalSearchParams<{ q?: string; service?: string }>();
  const [query, setQuery] = useState(typeof initialQuery === "string" ? initialQuery.slice(0,160) : "");
  const shown = searchFaq(FAQ, query);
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
  return (
    <Screen appBar="Help & contact" header={<PageHeader title="Help & contact" sub="Contact the studio or find an answer." />}>
      {typeof serviceName === "string" && serviceName.trim() ? <Notice title={`Ask about ${serviceName.slice(0, 160)}`} body="Call or message to check this service." /> : null}
      {s.address ? (
        <StudioContactDetails address={s.address} hours={s.hours} openNow={openNow} onDirections={s.mapsUrl?()=>void Linking.openURL(s.mapsUrl):undefined}/>
      ) : null}
      <View testID="help-contacts" style={{ flexDirection: "row", gap: 10 }}>
        {[{ label: "Message", icon: "chat", press: () => router.navigate("/(tabs)/messages") },
          ...(s.phone ? [{ label: "Call", icon: "call", press: () => void Linking.openURL(`tel:${s.phone}`) }] : []),
          ...(s.whatsapp ? [{ label: "WhatsApp", icon: "whatsapp", press: () => void Linking.openURL(`https://wa.me/${s.whatsapp}`) }] : []),
        ].map((c) => <Pressable key={c.label} accessibilityRole="button" accessibilityLabel={c.label === "Message" ? "Message the office" : c.label === "Call" ? "Call the studio" : "WhatsApp the studio"} onPress={c.press} style={({ pressed }) => ({ flex: 1, minHeight: 76, alignItems: "center", justifyContent: "center", gap: 6, ...glassPane(name === "light"), opacity: pressed ? 0.7 : 1 })}>
          <NavIcon name={c.icon as NavIconName} color={colors.textPrimary} size={22} cut={cut} /><T role="caption" style={{ fontWeight: "600" }}>{c.label}</T>
        </Pressable>)}
      </View>
      {hasContact ? null : <Notice title="Studio contact unavailable" body="Contact details could not load. Your requests and bookings have not changed." />}
      <SectionTitle>Questions</SectionTitle>
      <Field label="Search questions" value={query} onChangeText={(v: string) => { setQuery(v); setOpen(null); }} placeholder="Type a few words" />
      {query.trim() ? <T role="caption" tone="secondary">Please do not type phone numbers or car plates here.</T> : null}
      {shown.length ? (
        <Pane pad="gap">
          {shown.map((f, i) => (
            <View key={f.q} style={{paddingHorizontal:4}}>
              <Pressable accessibilityRole="button" accessibilityLabel={f.q} accessibilityState={{expanded:open===i}} onPress={() => setOpen(open === i ? null : i)} style={{minHeight:48,paddingVertical:10,paddingHorizontal:8,flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:open===i||i<shown.length-1?1:0,borderBottomColor:colors.borderSubtle}}><T {...(open===i?{}:{numberOfLines:1})} style={{flex:1,minWidth:0,fontSize:14,lineHeight:20}}>{f.q}</T><View style={{transform:[{rotate:open===i?'270deg':'180deg'}]}}><NavIcon name="back" size={18} color={colors.textSecondary} cut={cut}/></View></Pressable>
              {open === i ? <View style={{ paddingHorizontal: space.line, paddingBottom: space.line }}><View style={{gap:space.line}}>{f.facts.map((fact,index)=><View key={fact.label} style={{gap:6,paddingVertical:12,borderBottomWidth:index<f.facts.length-1?1:0,borderBottomColor:colors.borderSubtle}}><T role="caption" tone="tertiary">{fact.label}</T><T tone="secondary">{fact.detail}</T></View>)}</View></View> : null}
            </View>
          ))}
        </Pane>
      ) : (
        <Pane pad="gap">
          <Row title="No answer found" detail={`Please call the studio. ${s.hours || ""}`.trim()} onPress={s.phone ? () => void Linking.openURL(`tel:${s.phone}`) : undefined} last />
        </Pane>
      )}
    </Screen>
  );
}
