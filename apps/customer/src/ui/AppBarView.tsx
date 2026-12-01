import { FloatingObject } from "./FloatingObject";
import logoDay from '../../assets/brand/wordmark-light.png';
import logoNight from '../../assets/brand/wordmark-dark.png';
// One header for every tab (Home, Services, Bookings, Garage, You) and every inner screen:
// wordmark with the screen name centred, Back on the left, Help and notifications on the right.
import type { ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";

/** Layout only. Home passes its own unread count and bell handler; every other screen uses AppBar. */
export function AppBarView({ title, onBack, onHelp, onBell, unread = 0, trailing }: { title: string; onBack?: (() => void) | undefined; onHelp: () => void; onBell?: (() => void) | undefined; unread?: number; trailing?: ReactNode }) {
  const { colors, name } = useExperienceTheme();
  return (
    <View testID="app-bar" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ width: 46, height: 46, alignItems: "center", justifyContent: "center", backgroundColor:"transparent" }}>
          <Text style={{color:colors.textPrimary,fontSize:13,fontWeight:"500"}}>Back</Text>
        </Pressable>
      ) : (
        <View style={{width:46,height:46}} />
      )}
      <View style={{flex:1,minWidth:0,alignItems:"center",gap:6}}><Image testID="app-bar-wordmark" accessibilityLabel="AutoDeck" source={name==="light"?logoDay:logoNight} resizeMode="contain" style={{width:130,maxWidth:"100%",height:19}}/><Text accessibilityRole="header" numberOfLines={1} style={{color:colors.textSecondary,fontSize:12,fontWeight:"500"}}>{title}</Text></View>
      <View style={{flexDirection:"row",alignItems:"center",gap:8}}><Pressable accessibilityRole="button" accessibilityLabel="Help & contact" onPress={onHelp} style={{minWidth:44,height:46,alignItems:"center",justifyContent:"center"}}><Text style={{color:colors.textPrimary,fontSize:13,fontWeight:"500"}}>Help</Text></Pressable>
      {onBell ? <Pressable accessibilityRole="button" accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"} onPress={onBell} style={{ width: 46, height: 46, alignItems: "center", justifyContent: "center" }}>
        <FloatingObject name="bell" size={20} />
        {unread > 0 ? <View style={{ position: "absolute", top: 11, right: 12, width: 9, height: 9, borderRadius: 5, backgroundColor: "#EC8638" }} /> : null}
      </Pressable> : null}{trailing}</View>
    </View>
  );
}
