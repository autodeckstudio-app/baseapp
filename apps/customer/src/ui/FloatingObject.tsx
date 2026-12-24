import { Image, Platform, View } from "react-native";
import wash from '../../assets/floating/wash.webp';
import protect from '../../assets/floating/protect.webp';
import pad from '../../assets/floating/pad.webp';
import garage from '../../assets/floating/garage.webp';
import layers from '../../assets/floating/layers.webp';
import club from '../../assets/floating/club.webp';
import gift from '../../assets/floating/gift.webp';
import bell from '../../assets/floating/bell.webp';
import document from '../../assets/floating/document.webp';
import calendar from '../../assets/floating/calendar.webp';
import tools from '../../assets/floating/tools.webp';
const art={wash,ceramic:protect,surface:pad,garage,layers,club,gift,bell,document,bookings:calendar,services:tools,tools};
export type FloatingObjectName=keyof typeof art;
/** Decorative entry illustration only. Meaning and hit target belong to the parent control. */
export function FloatingObject({name,size=38,width=size,height=size}:{name:FloatingObjectName;size?:number;width?:number;height?:number}){
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{width,height,alignItems:'center',justifyContent:'center',...(Platform.OS==='web'?{filter:'drop-shadow(0 3px 2px rgba(0,0,0,.16))'}:{shadowColor:'#000',shadowOpacity:.16,shadowRadius:2,shadowOffset:{width:0,height:3}})}}><Image source={art[name]} resizeMode="contain" style={{width,height}} accessibilityIgnoresInvertColors /></View>;
}
