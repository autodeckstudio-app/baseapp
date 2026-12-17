import {useEffect,useState} from 'react';
import {Pressable,ScrollView,View} from 'react-native';
import type {AvailableSlot} from '../lib/booking-service';
import {T} from './kit';
import {useExperienceTheme} from '@autodeck/ui/native';
export function slotDaypart(time:string){const hour=Number(time.split(':')[0]);return hour<12?'Morning':hour<17?'Afternoon':'Evening'}
const istDate=(offsetDays:number)=>new Date(Date.now()+offsetDays*86_400_000).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
function dayName(date:string){if(date===istDate(0))return 'Today';if(date===istDate(1))return 'Tomorrow';return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',weekday:'short'})}
/** Dates and times come only from returned availability. Dayparts organize, never create slots. */
export function ServiceTimePicker({slots,picked,onPick,initialDate,onDayChange,titled=false}:{titled?:boolean;slots:AvailableSlot[];picked:AvailableSlot|null;onPick:(slot:AvailableSlot)=>void;initialDate?:string|null|undefined;onDayChange?:((date:string)=>void)|undefined}){
 const{colors}=useExperienceTheme();
 const dates=[...new Set(slots.map(s=>s.date))].sort();const[day,setDay]=useState<string|null>(initialDate??null);
 useEffect(()=>{setDay(old=>old&&dates.includes(old)?old:dates[0]??null)},[dates.join('|')]);
 const active=day&&dates.includes(day)?day:dates[0];
 // One selected look for day and time: ink fill, white text. Unselected chips are hairline outlines.
 const chip=(on:boolean)=>({minHeight:48,justifyContent:'center' as const,alignItems:'center' as const,borderRadius:14,borderWidth:1,borderColor:on?colors.textPrimary:colors.borderSubtle,backgroundColor:on?colors.textPrimary:'transparent'});
 const onText=(on:boolean)=>on?{color:colors.surface}:null;
 const title=(t:string)=>titled?<T role="heading" style={{fontWeight:'700'}}>{t}</T>:null;
 return <View style={{gap:16}}>
  {title('Day')}
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{dates.map(date=>{const on=active===date;return <Pressable key={date} accessibilityRole="button" accessibilityLabel={`Choose ${date}`} accessibilityState={{selected:on}} onPress={()=>{setDay(date);onDayChange?.(date)}} style={{...chip(on),minWidth:76,paddingHorizontal:12,paddingVertical:6}}><T role="caption" tone={on?'primary':'secondary'} style={onText(on)}>{dayName(date)}</T><T role="bodyStrong" style={onText(on)}>{new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short'})}</T></Pressable>})}</ScrollView>
  {title('Drop-off time')}
  {['Morning','Afternoon','Evening'].map(part=>{const times=slots.filter(s=>s.date===active&&slotDaypart(s.startTime)===part);return times.length?<View key={part} style={{gap:8}}><T role="label" tone="tertiary">{part}</T><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{times.map(s=>{const on=picked?.startAt===s.startAt;return <Pressable key={s.startAt} accessibilityRole="button" accessibilityLabel={`Time ${s.startTime}`} accessibilityState={{selected:on}} onPress={()=>onPick(s)} style={{...chip(on),width:'31%'}}><T role="bodyStrong" style={on?{color:colors.surface,fontWeight:'700'}:null}>{s.startTime}</T></Pressable>})}</View></View>:null})}
 </View>
}
