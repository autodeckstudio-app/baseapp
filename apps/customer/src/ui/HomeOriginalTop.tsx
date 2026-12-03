import { AppBarView } from "./AppBarView";
import hero from '../../assets/imagery/hero-home.jpg';
import {Image,Platform,Pressable,Text,View} from 'react-native';
import {useExperienceTheme} from '@autodeck/ui/native';
import {useRouter} from 'expo-router';
import {HomeOwnedCars} from './HomeOwnedCars';
import {raised} from '../lib/raised';
import type {HomeViewProps} from './HomeView';
/** Connected Home identity, stories, service hero and canonical owned-car selector. */
export function HomeOriginalTop({p}:{p:HomeViewProps}){
 const router=useRouter();
 const{name,colors}=useExperienceTheme(),r=raised(name);
 return <View testID="home-original-top" style={{gap:18}}>
  {/* Same static header as every other screen; the greeting is Home's page heading. */}
  <AppBarView title="Home" onHelp={()=>router.push("/(tabs)/help" as never)} onBell={p.onBell} unread={p.unread}/>
  <Text testID="home-greeting" accessibilityRole="header" style={{fontSize:22,lineHeight:28,fontWeight:'700',color:colors.textPrimary}}>{p.greeting}</Text>
  {p.stories}
  <Pressable accessibilityRole="button" accessibilityLabel="Explore services" onPress={p.onAllServices} style={{height:170,borderRadius:28,overflow:'hidden',backgroundColor:'#19232d'}}>
   <Image source={hero} accessibilityLabel="Illustrative car photography" resizeMode="cover" style={{position:'absolute',width:'100%',height:'100%'}}/>
   <View pointerEvents="none" style={{position:'absolute',inset:0,backgroundColor:'#08121a25',...(Platform.OS==='web'?{backgroundImage:'linear-gradient(180deg,transparent,#0c1722bb)'} as object:{})}}/>
   <View style={{padding:16,flex:1,justifyContent:'space-between',alignItems:'flex-start'}}><Text style={{fontSize:12,letterSpacing:0.8,backgroundColor:'#eef3f5de',color:'#252c32',paddingHorizontal:12,paddingVertical:7,borderRadius:20}}>DETAILING & CAR CARE</Text><View style={{flexDirection:'row',alignItems:'flex-end',justifyContent:'space-between',gap:12,width:'100%'}}><Text style={{flexShrink:1,fontSize:23,lineHeight:26,fontWeight:'500',letterSpacing:-.8,color:'#fff'}}>{'Car care &\ndetailing'}</Text><View style={{backgroundColor:'#f7f9fb',paddingHorizontal:16,paddingVertical:10,borderRadius:12}}><Text style={{fontSize:13,fontWeight:'600',color:'#252c32'}}>Explore services</Text></View></View></View>
  </Pressable>
  <HomeOwnedCars p={p}/>
 </View>;
}
