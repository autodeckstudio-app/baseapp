import {useState} from "react";
import {View,Pressable} from "react-native";
import {useExperienceTheme} from "@autodeck/ui/native";
import {Pane,T} from "./kit";
// Customer wording only: no internal words such as slot or bay (UI audit item 16).
export function QuoteInboxIntro(){const[open,setOpen]=useState(false);const{colors}=useExperienceTheme();return <Pane pad="inset"><View style={{gap:10}}>
 <T role="caption" tone="secondary">Inspections are free and do not hold a time for you.</T>
 <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><T role="caption">{open?'Hide quote guide':'How quotes work'}</T><View style={{width:8,height:8,borderRightWidth:2,borderBottomWidth:2,borderColor:colors.textPrimary,transform:[{rotate:open?'-135deg':'45deg'}],marginTop:open?4:-4}}/></Pressable>
 {open?<View style={{gap:8}}><T role="caption" tone="secondary">The studio confirms product availability, work and price.</T><T role="caption" tone="secondary">You approve before service starts. A pending price is awaiting the studio.</T></View>:null}
 </View></Pane>}
