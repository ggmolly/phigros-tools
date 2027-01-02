import babel from "@rolldown/plugin-babel";
import tailwind from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // a font inlined in the render-blocking CSS would be downloaded by pages that never show it
  build: { assetsInlineLimit: 0 },
  plugins: [
    tailwind(),
    tanstackStart(),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    nitro({
      // the server runs on Bun (deploy.sh), whose own WebSocket server carries the pages' live events (server/live.ts)
      preset: "bun",
      features: { websocket: true },
      serverDir: "server",
      // drizzle talks to PostgreSQL through Bun's own client, which it imports by this name
      builtinModules: ["bun"],
      // Nitro picks brotli, then gzip, then zstd for a browser taking them all: a zstd copy would never be sent
      compressPublicAssets: { gzip: true, brotli: true },
      routeRules: {
        // what an admin sees is kept by no cache, the browser's included
        "/api/admin/**": { headers: { "cache-control": "private, no-store" } },
        // named by their content (server/media.ts). only the media: the notes' pages are under /releases/ too
        "/releases/*.jpg": { headers: { "cache-control": "public, max-age=31536000, immutable" } },
        "/releases/*.mp4": { headers: { "cache-control": "public, max-age=31536000, immutable" } },
        "/**": {
          headers: {
            "strict-transport-security": "max-age=31536000",
            "x-content-type-options": "nosniff",
            "referrer-policy": "strict-origin-when-cross-origin",
            "content-security-policy": "frame-ancestors 'none'",
            "x-frame-options": "DENY",
          },
        },
      },
    }),
  ],
});
