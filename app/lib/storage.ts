"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// Small localStorage-backed state hook. Reads through useSyncExternalStore so the
// server render (no localStorage) and the first client render agree.
const EVENT = "local-storage-change";

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: unknown | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function useStored<T>(key: string, fallback: T): [T, (v: T | null) => void, boolean] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => undefined as unknown as string | null // server snapshot: "not loaded yet"
  );
  const loaded = raw !== undefined;
  const value = useMemo(() => {
    if (raw == null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
    // fallback is a constant default; re-parse only when the stored text changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);
  const set = useCallback((v: T | null) => writeStored(key, v), [key]);
  return [value, set, loaded];
}
