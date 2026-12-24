import {choiceMedia} from '../lib/choice-media';
import {Image,Text,View} from 'react-native';
import {Icon,useExperienceTheme} from '@autodeck/ui/native';
import type {Service} from '@autodeck/core';
import {spotlightProductPhoto} from '../lib/catalogue-assets';
import {BRAND_LOGOS} from '../lib/brand-logos';
import {serviceTypeImage} from '../lib/service-type-images';
type Identity=Pick<Service,'id'|'name'|'brand'|'category'> & {customerMenu?:Pick<NonNullable<Service['customerMenu']>,'home'|'family'>};
const isPaint=(s:Identity)=>s.customerMenu?.home==='paint'||['ceramic','ppf'].includes(s.category);
/** The illustration for a service with no product or brand picture of its own. */
export const serviceArt=(s:Identity)=>!choiceMedia(s.id)&&!isPaint(s)&&!spotlightProductPhoto(s)&&s.customerMenu?serviceTypeImage(s.customerMenu.home,s.customerMenu.family):undefined;
/** Shared media geometry. Exact products retain their photos; missing paint-product photos use their brand, never application art. */
export function ServiceIdentityMedia({service,compact=false,hero=false}:{compact?:boolean;hero?:boolean;service:Identity}){
 const {colors}=useExperienceTheme();
 const exact=choiceMedia(service.id);const product=exact?exact.product:spotlightProductPhoto(service),logo=exact?.logo?{src:exact.logo,background:exact.background}:exact?undefined:service.brand?BRAND_LOGOS[service.brand]:undefined;
 const art=serviceArt(service);
 if(exact&&!product&&!logo)return null;
 return <View style={{gap:7}}><View testID="service-identity-media" style={{aspectRatio:compact?3.3:hero?1.45:1.7,maxHeight:compact?110:undefined,borderRadius:hero?0:24,overflow:'hidden',minWidth:0,backgroundColor:logo&&!product?logo.background:colors.accentHaze,alignItems:'center',justifyContent:'center'}}>
  {product?<Image accessibilityLabel={`${service.name} product`} source={product} resizeMode="contain" style={{width:'78%',height:'84%'}}/>:art?<Image accessibilityLabel={`${service.customerMenu?.family} service illustration`} source={art} resizeMode="cover" style={{width:'100%',height:'100%'}}/>:logo?<Image accessibilityLabel={`${service.brand} brand logo, product photo unavailable`} source={logo.src} resizeMode="contain" style={{width:'58%',height:'45%'}}/>:<View style={{alignItems:'center',gap:10}}><Icon mono name="shield" size={42} color={colors.textSecondary}/>{service.brand&&service.brand!=='Standard'?<Text style={{color:colors.textPrimary,fontSize:15,fontWeight:'600'}}>{service.brand}</Text>:null}</View>}
 </View>{!product?<Text style={{fontSize:10,lineHeight:14,color:hero?'rgba(255,255,255,0.6)':colors.textSecondary,...(hero?{paddingHorizontal:20}:{})}}>{art?'Illustrative service image, not studio work.':logo?'Brand logo shown. Exact product photo unavailable.':'Service symbol shown. Product image not supplied.'}</Text>:null}</View>;
}
