// Render-harness stand-in for expo-router: tests that do not mock it still need the hooks a screen title calls.
export const useSegments = () => ["(tabs)"];
export const useRouter = () => ({ push: () => {}, back: () => {}, replace: () => {}, canGoBack: () => false });
export const useLocalSearchParams = () => ({});
export const useFocusEffect = () => {};
