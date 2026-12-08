import { build } from "vite";
import { readFile, readdir, mkdir, cp, rm } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const output = path.resolve(root, "dist");
if (path.dirname(output) !== root || path.basename(output) !== "dist") throw new Error("Build output must remain inside this project.");
await rm(output, { recursive: true, force: true });
process.env.VITE_AUTH_PROVIDER = "sites";
await build({ build: { outDir: "dist/client", emptyOutDir: true } });
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};
const assets = {};
async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(absolute);
    else {
      const url =
        "/" +
        path
          .relative(path.join(root, "dist/client"), absolute)
          .split(path.sep)
          .join("/");
      assets[url] = {
        body: (await readFile(absolute)).toString("base64"),
        mime: mimeTypes[path.extname(entry.name)] || "application/octet-stream",
      };
    }
  }
}
await collect(path.join(root, "dist/client"));
await build({
  build: {
    ssr: "worker/index.ts",
    outDir: "dist/server",
    emptyOutDir: true,
    minify: true,
  },
  define: { __COUNTERLANE_ASSETS__: JSON.stringify(assets) },
});
await mkdir("dist/.openai", { recursive: true });
await cp(".openai/hosting.json", "dist/.openai/hosting.json");
await cp("drizzle", "dist/.openai/drizzle", { recursive: true });
console.log(
  "Private Worker, bundled assets, and database migrations are ready.",
);
