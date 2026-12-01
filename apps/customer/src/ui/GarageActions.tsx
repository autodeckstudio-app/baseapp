import {View} from 'react-native';
import {Button} from './kit';
/** The two destinations share a row when room permits; neither disappears at larger text sizes. */
export function GarageActions({onBook,onHistory}:{onBook:()=>void;onHistory:()=>void}){
 return <View testID="garage-actions" style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',columnGap:12,rowGap:4}}>
 <Button label="Book a service" style={{marginTop:0,marginBottom:0,paddingHorizontal:14}} onPress={onBook}/>
 {/* Same button shape as Book a service, quiet so there is one primary action. */}
 <Button kind="quiet" label="Service history" style={{marginTop:0,marginBottom:0,minHeight:48,paddingHorizontal:14}} onPress={onHistory}/>
 </View>;
}
