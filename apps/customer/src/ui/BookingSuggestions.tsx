import { useExperienceTheme } from "@autodeck/ui/native";
import { cardBox } from "../lib/metrics";
import { View } from "react-native";
import type { Service, Vehicle } from "@autodeck/core";
import { ServicePhoto } from "./ServicePhoto";
import { Button, SectionTitle, T } from "./kit";
export type BookingSuggestion = { service: Service; reason: string };
/** One vehicle identity owns every suggestion and its booking destination. */
export function BookingSuggestions({ vehicle, suggestions, onChooseTime }: { vehicle: Pick<Vehicle,"id"|"make"|"model">; suggestions: BookingSuggestion[]; onChooseTime: (serviceId:string,vehicleId:string)=>void }) {
  const { colors } = useExperienceTheme();
  if (!suggestions.length) return null;
  return <View style={{gap:12}}>
    <SectionTitle>For your {vehicle.make} {vehicle.model}</SectionTitle>
    {suggestions.map(({service,reason})=><View key={service.id} style={{...cardBox(colors),padding:8,paddingRight:12,flexDirection:"row",alignItems:"center",gap:12}}>
      <View style={{flex:1,minWidth:0,flexDirection:"row",gap:12,alignItems:"center"}}>
        <View style={{width:52,height:52,borderRadius:12,overflow:"hidden"}}><ServicePhoto service={service} height={52}/></View>
        <View style={{flex:1,minWidth:0,gap:2}}><T role="bodyStrong" numberOfLines={1}>{service.name.replace(/^Kovalent\s+/i,"")}</T><T role="caption" tone="secondary" numberOfLines={1}>{reason}</T></View>
      </View>
      <Button kind="quiet" label="Choose time" onPress={()=>onChooseTime(service.id,vehicle.id)}/>
    </View>)}
  </View>;
}
