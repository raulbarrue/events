"use client";
import { useSyncExternalStore } from "react";

const KEY = "cul.saved";
const EMPTY: string[] = [];
let cached: string[] | null = null;
const listeners = new Set<() => void>();

function read(): string[] {
  if (cached) return cached;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cached = Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    cached = [];
  }
  return cached!;
}

function write(ids: string[]) {
  cached = ids;
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* private mode: keep in memory */ }
  listeners.forEach((l) => l());
}

export function toggleSaved(id: string) {
  const ids = read();
  write(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
}

export const removeSaved = (drop: string[]) => write(read().filter((x) => !drop.includes(x)));

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cached = null; l(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
}

export const useSaved = () => useSyncExternalStore(subscribe, read, () => EMPTY);
