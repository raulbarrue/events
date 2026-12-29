import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "./types";

let cache: Dataset | null = null;

/** Build-time read of the file written by scripts/prepare-data.mjs. */
export function loadData(): Dataset {
  return (cache ??= JSON.parse(readFileSync(path.join(process.cwd(), "public/data/events.json"), "utf8")) as Dataset);
}
