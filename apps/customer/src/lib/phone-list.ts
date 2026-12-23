// A small list kept on this phone across restarts: the store bag, and the store items last opened.
import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export function phoneList<T>(key: string, isItem: (x: unknown) => x is T, max: number) {
  let list: T[] = [];
  let loading: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((fn) => fn());
  const load = () => (loading ??= (async () => {
    try {
      const saved: unknown = JSON.parse((await AsyncStorage.getItem(key)) ?? "[]");
      if (Array.isArray(saved) && saved.every(isItem) && !list.length) { list = saved.slice(0, max); emit(); }
    } catch { /* start empty */ }
  })());
  const update = (next: (l: T[]) => T[]) => {
    list = next(list).slice(0, max);
    emit();
    AsyncStorage.setItem(key, JSON.stringify(list)).catch(() => undefined);
  };
  const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
  const useList = (): T[] => {
    useEffect(() => { void load(); }, []);
    return useSyncExternalStore(subscribe, () => list, () => list);
  };
  return { load, update, useList };
}
