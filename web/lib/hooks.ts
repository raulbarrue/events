"use client";
import { useEffect, useState } from "react";
import type { Dataset } from "./types";

/** Current time, refreshed each minute. Null during prerender and first paint. */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

let dataset: Dataset | null = null;
let request: Promise<Dataset> | null = null;

export function useDataset(): { data: Dataset | null; error: boolean } {
  const [data, setData] = useState<Dataset | null>(dataset);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (dataset) { setData(dataset); return; }
    request ??= fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/events.json`).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Dataset>;
    });
    request.then((d) => { dataset = d; setData(d); }).catch(() => { request = null; setError(true); });
  }, []);
  return { data, error };
}

const LAST = "cul.lastList";
/** Remembers the list page (with its filters) so "Back" can return to it. */
export function useRememberList(path: string) {
  useEffect(() => { try { sessionStorage.setItem(LAST, path); } catch {} }, [path]);
}
export function useLastList() {
  const [path, setPath] = useState("/");
  useEffect(() => { try { setPath(sessionStorage.getItem(LAST) || "/"); } catch {} }, []);
  return path;
}
