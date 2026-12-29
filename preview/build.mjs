// Assembles preview/dist: a single-page, relative-path-only copy of the site.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const web = path.join(root, "web");
const dist = path.join(here, "dist");
const cssDir = path.join(web, "out/_next/static/css");
const chunkDir = path.join(web, "out/_next/static/chunks");
const mediaDir = path.join(web, "out/_next/static/media");

if (!existsSync(path.join(web, "out"))) execSync("npm run build", { cwd: web, stdio: "inherit" });

rmSync(dist, { recursive: true, force: true });
mkdirSync(path.join(dist, "fonts"), { recursive: true });
mkdirSync(path.join(dist, "covers"), { recursive: true });
for (const f of ["index.html", "app.js"]) copyFileSync(path.join(here, f), path.join(dist, f));

// Compiled CSS (Next puts it in static/css or static/chunks depending on the bundler).
let css = [cssDir, chunkDir]
  .filter(existsSync)
  .flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".css")).map((f) => readFileSync(path.join(d, f), "utf8")))
  .join("\n");
if (!css) throw new Error("No compiled CSS in web/out; run `cd web && npm run build`.");
css = css.replace(/url\(\s*["']?(?:\/[^)"']*?_next\/static\/|\.\.\/)media\/([^)"'?#]+)["']?\s*\)/g, (_, file) => {
  copyFileSync(path.join(mediaDir, file), path.join(dist, "fonts", file));
  return `url(fonts/${file})`;
});

// The host can force a theme with <html data-theme>. Repeat the site's dark palette for that,
// and stop the media query applying when light is forced.
const scoped = (rules, scope) =>
  [...rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(([, sel, body]) => `${sel.split(",").map((s) => (s.trim() === ":root" ? scope : `${scope} ${s.trim()}`)).join(",")}{${body}}`)
    .join("");
css = css.replace(/@media \(prefers-color-scheme:\s*dark\)\s*\{((?:[^{}]*\{[^{}]*\})*)\}/g, (_, rules) =>
  `@media (prefers-color-scheme:dark){${scoped(rules, ":root:not([data-theme=light])")}}${scoped(rules, ":root[data-theme=dark]")}`);
css += "\n:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}\n";
writeFileSync(path.join(dist, "app.css"), css);

const data = JSON.parse(readFileSync(path.join(web, "public/data/events.json"), "utf8"));
const events = data.events.map((e) => {
  if (!e.image) return e;
  const name = path.basename(e.image);
  const src = path.join(web, "public/covers", name);
  if (!e.image.startsWith("/covers/") || !existsSync(src)) return { ...e, image: undefined };
  copyFileSync(src, path.join(dist, "covers", name));
  return { ...e, image: `covers/${name}` };
});
const { VENUES } = await tsImport("../scrapers/venues.ts", import.meta.url);
writeFileSync(path.join(dist, "data.json"), JSON.stringify({ generatedAt: data.generatedAt, sample: data.sample || undefined, events, venues: VENUES }));

const files = readdirSync(dist, { recursive: true }).map((f) => path.join(dist, f)).filter((f) => statSync(f).isFile());
const bytes = files.reduce((n, f) => n + statSync(f).size, 0);
console.log(`preview/dist: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(2)} MB`);
