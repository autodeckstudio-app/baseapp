import{useState}from'react';
import{bookingTerms,type BookingRuleSet}from'@autodeck/core';
import{Modal,Pressable,ScrollView,View}from'react-native';
import{Icon,useExperienceTheme}from'@autodeck/ui/native';
import{space}from'@autodeck/ui/theme';
import{Row,T}from'./kit';
/** What the customer agrees to, behind one compact link. The words come from the rules (core rule-words.ts); nothing is written here twice. */
export function BookingTerms({rules,visit,combinedMode,onHelp,paymentLine}:{rules:BookingRuleSet;visit:{freeHours:number;chargePaise:number};combinedMode:boolean;onHelp:()=>void;paymentLine?:string|undefined}){
 const[showTerms,setShowTerms]=useState(false);const{colors}=useExperienceTheme();
 return <View style={{gap:space.line}}>
  <Pressable accessibilityRole="button" accessibilityLabel="Booking terms" aria-expanded={showTerms} accessibilityState={{expanded:showTerms}} onPress={()=>setShowTerms(!showTerms)} style={{minHeight:48,justifyContent:'center',alignSelf:'flex-start'}}><T role="caption" tone="secondary" style={{textDecorationLine:'underline'}}>View full terms</T></Pressable>
  <Modal visible={showTerms} transparent animationType="fade" onRequestClose={()=>setShowTerms(false)}><View style={{flex:1,backgroundColor:colors.scrim,justifyContent:'center',padding:20}}><View accessibilityViewIsModal style={{width:'100%',maxWidth:560,maxHeight:'85%',alignSelf:'center',backgroundColor:colors.surfaceElevated,borderRadius:24,overflow:'hidden'}}><View style={{paddingLeft:20,paddingRight:8,paddingVertical:8,flexDirection:'row',alignItems:'center',gap:12}}><T role="heading" style={{flex:1}}>Booking terms</T><Pressable accessibilityRole="button" accessibilityLabel="Close booking terms" onPress={()=>setShowTerms(false)} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><Icon name="close" size={20} color={colors.textPrimary}/></Pressable></View><ScrollView contentContainerStyle={{paddingHorizontal:20,paddingBottom:24,gap:space.line}}>
   {paymentLine?<Row title="Paying" detail={paymentLine}/>:null}
   {bookingTerms(rules,visit).map(t=><Row key={t.title} title={t.title} detail={t.detail}/>)}
   <Row title="Pickup and drop" detail={combinedMode?'Included in this total, and never part of a cancellation charge. The studio confirms the time with you.':'A separate request. The studio confirms the time with you.'}/>
   <Pressable accessibilityRole="button" onPress={()=>{setShowTerms(false);onHelp()}}><T role="caption" tone="secondary">Questions before booking? <T role="caption" tone="accent">Open Help & contact.</T></T></Pressable>
  </ScrollView></View></View></Modal>
 </View>;
}
