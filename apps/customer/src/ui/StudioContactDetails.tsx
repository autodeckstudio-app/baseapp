import { Image, Pressable, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { cardBox } from "../lib/metrics";
import { T } from "./kit";
import {useStudioFrontage} from "./StudioFooterMockup";
import locationMap from "../../assets/studio/studio-location-map.jpg";
/** Where the studio is: the same promotional frontage as Home, then address, hours and the genuine map on one row. */
export function StudioContactDetails({address,hours,onDirections}:{address:string;hours:string;onDirections?:(()=>void)|undefined}){
 const {source,period}=useStudioFrontage(),{colors}=useExperienceTheme();
 const parts=address.split(",").map(s=>s.trim());
 return <View style={{...cardBox(colors),overflow:"hidden",paddingBottom:12,gap:8}}>
  <View style={{overflow:"hidden",width:"100%",aspectRatio:1155/438}}><Image source={source} accessibilityLabel={`AutoDeck studio frontage, ${period}, promotional reconstruction`} resizeMode="contain" style={{position:"absolute",top:0,left:0,width:"100%",height:"100%"}}/></View>
  <View style={{flexDirection:"row",alignItems:"center",gap:10,paddingHorizontal:14}}>
   <View style={{flex:1,minWidth:0,gap:1}}>
    <View accessible accessibilityLabel={address}><T role="caption">{parts.join(", ")}</T></View>
    {hours?<View accessibilityLabel="Opening hours">{hours.split(/\.\s+/).filter(Boolean).map((line,i)=><T key={i} role="caption" tone="secondary" numberOfLines={1}>{line}</T>)}</View>:null}
   </View>
   <Pressable accessibilityRole="button" accessibilityLabel="Directions to AutoDeck Studio" onPress={onDirections} style={{width:72,minHeight:44}}><Image source={locationMap} accessibilityLabel="Google map of AutoDeck near Netaji Road and Gujarat College Road" resizeMode="cover" style={{width:72,height:48,borderRadius:8}}/></Pressable>
  </View>
  <T role="caption" tone="tertiary" style={{paddingHorizontal:14}}>Studio promotional image</T>
 </View>;
}
