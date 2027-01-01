import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Plugin, runnerImport } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const TYPES = at("../node_modules/.vite-gallery/types/");

const load = async () =>
  (await runnerImport<typeof import("./llms")>(at("llms.ts"), { configFile: false, root: at(".") }))
    .module;

async function write() {
  execFileSync("tsc", ["-p", at(".."), "--emitDeclarationOnly", "--outDir", TYPES]);
  // a module that's gone may have left its types
  const modules = readdirSync(at("../src"))
    .filter((file) => /^(?!index|css\.d).*\.tsx?$/.test(file))
    .map((file) => readFileSync(TYPES + file.replace(/tsx?$/, "d.ts"), "utf8"));
  return (await load()).filesOf(modules);
}

/** Writes the docs as Markdown with their llms.txt (llmstxt.org) at each build, and serves them while developing. */
export function llms(): Plugin {
  let pictures = "";
  return {
    name: "llms",
    configResolved(config) {
      pictures = config.publicDir;
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const name = (request.url ?? "").slice(1).replace(/\?.*/, "");
        if (!/^(llms(-full)?\.txt|[\w-]+\.md)$/.test(name)) return next();
        try {
          const text = (await write())[name];
          if (!text) return next();
          const type = name.endsWith(".md") ? "markdown" : "plain";
          response.setHeader("content-type", `text/${type}; charset=utf-8`);
          response.end(text);
        } catch (error) {
          next(error);
        }
      });
    },
    async transformIndexHtml() {
      return [{ tag: "noscript", children: (await load()).noscript, injectTo: "body" }];
    },
    async generateBundle() {
      for (const [fileName, source] of Object.entries(await write()))
        this.emitFile({ type: "asset", fileName, source });
      for (const path of (await load()).pictures)
        this.emitFile({
          type: "asset",
          fileName: path.slice(1),
          source: readFileSync(pictures + path),
        });
    },
  };
}
