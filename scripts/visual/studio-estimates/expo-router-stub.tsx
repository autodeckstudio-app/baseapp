import React from 'react';
export const useRouter = () => ({ back() {}, replace() {}, push() {}, navigate() {} });
export const useSegments = () => [];
export const useFocusEffect = (cb: any) => { React.useEffect(() => { const clean = cb(); return typeof clean === 'function' ? clean : undefined; }, [cb]); };
export const Link = ({ children }: any) => children ?? null;
export const useLocalSearchParams = <T,>() => ({} as T);
export const useNavigation = () => ({ getState: () => ({}), dispatch: () => {} });
