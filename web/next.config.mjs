import path from "node:path";
import { fileURLToPath } from "node:url";

// Types and the venue list live in ../scrapers, so the workspace root is one level up.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: root,
  turbopack: { root },
  devIndicators: false,
};

export default nextConfig;
