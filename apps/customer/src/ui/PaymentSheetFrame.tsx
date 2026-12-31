import type { ReactNode } from 'react';
import { Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import { glassPane, useExperienceTheme } from '@autodeck/ui/native';
import { layout } from '@autodeck/ui/theme';
import { metrics } from '../lib/metrics';
/** Geometry only. Explicit panel and inner wrapper keep mobile scroll content inset. */
export function PaymentSheetFrame({children}:{children:ReactNode}) {
 const {width}=useWindowDimensions(),{name}=useExperienceTheme();
 const gutter=layout.screenInset;
 return <View testID="payment-sheet-panel" style={{alignSelf:'center',width:width-gutter*2,maxWidth:layout.readingMeasure-gutter*2,maxHeight:'90%',marginBottom:gutter,borderRadius:metrics.cardRadius,...glassPane(name!=='light'),overflow:'hidden'}}><ScrollView accessibilityViewIsModal style={{flexGrow:0}} contentContainerStyle={{flexGrow:1}}><View testID="payment-sheet-content" style={{paddingHorizontal:metrics.cardPad,paddingTop:32,paddingBottom:(Platform.OS==='web'?'calc(24px + env(safe-area-inset-bottom))':32) as unknown as number,gap:24}}>{children}</View></ScrollView></View>;
}
