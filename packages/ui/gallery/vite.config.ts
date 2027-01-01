import { fileURLToPath } from "node:url";
import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { llms } from "./llms-plugin";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: at("."),
  cacheDir: at("../node_modules/.vite-gallery"),
  publicDir: at("../../../data/game"), // the site's covers and avatars
  plugins: [react(), tailwind(), llms()],
  // the songs of the site are there too: a build takes the few pictures it shows (llms-plugin.ts)
  build: { copyPublicDir: false, emptyOutDir: true },
  server: { port: 5181, fs: { allow: [at("../../..")] } },
});
