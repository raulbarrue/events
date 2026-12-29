import path from "node:path";
import { fileURLToPath } from "node:url";

// Types and the venue list live in ../scrapers, so the workspace root is one level up.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** @type {import('next').NextConfig} */
// BASE_PATH="/events" when hosted as a GitHub Pages project site (https://<user>.github.io/events/).
const basePath = process.env.BASE_PATH || "";

const nextConfig = {
  output: "export",
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: root,
  turbopack: { root },
  devIndicators: false,
};

export default nextConfig;
