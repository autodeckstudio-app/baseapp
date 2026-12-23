// The shared language layer, kept on this phone. The words live in packages/ui/src/language/words.ts.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadLang } from "@autodeck/ui/language";

loadLang(AsyncStorage);
export { L, LANGS, setLang, translate, useLang, type Lang } from "@autodeck/ui/language";
