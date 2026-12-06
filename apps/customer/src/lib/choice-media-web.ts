import type {ImageSourcePropType} from "react-native";
import {Asset} from "expo-asset";
import {choiceMedia} from "./choice-media";
const uri=(v:ImageSourcePropType):string=>typeof v==="string"?v:typeof v==="number"?Asset.fromModule(v).uri:Array.isArray(v)?v[0]?.uri??"":v.uri??"";
export function choiceMediaURLs(id:string){const m=choiceMedia(id);return m?{...m,product:m.product?uri(m.product):null,logo:m.logo?uri(m.logo):null}:null;}
import {BRAND_LOGOS} from "./brand-logos";
const logoURI=(v:ImageSourcePropType):string=>typeof v==="string"?v:typeof v==="number"?Asset.fromModule(v).uri:Array.isArray(v)?v[0]?.uri??"":v?.uri??"";
/** Brand mark for cards, tolerant of "Car Pro"/"CarPro" and "Koch Chemie"/"Koch-Chemie" spellings. */
export function brandLogoURL(brand:string|null|undefined){if(!brand||brand==="Standard")return null;const entry=BRAND_LOGOS[brand]??BRAND_LOGOS[brand.replace(/ /g,"-")]??BRAND_LOGOS[brand.replace(/ /g,"")];return entry?{logo:logoURI(entry.src as ImageSourcePropType),background:entry.background,brand}:null;}
