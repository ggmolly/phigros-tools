import { fileURLToPath } from "node:url";
import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
// Phigros++'s sources, beside this repository unless MOD says where
const mod = process.env.MOD ?? at("../../../../mod");

export default defineConfig({
  root: at("."),
  cacheDir: at("../node_modules/.vite"), // not the site's, whose dev server may run too
  publicDir: at("../../../data/game"), // the site's covers and avatars
  plugins: [react(), tailwind()],
  resolve: {
    alias: [
      { find: "@kit", replacement: `${mod}/phigrospp/lua` },
      { find: /^(@tanstack\/react-start(\/server)?|nitro\/app)$/, replacement: at("server.ts") },
    ],
  },
  server: { port: 5180, fs: { allow: [at("../../.."), mod] } },
});
