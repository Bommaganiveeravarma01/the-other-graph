import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const bundle = await build({
  entryPoints: ["src/main.tsx"],
  format: "iife",
  bundle: true,
  jsx: "automatic",
  target: "es2022",
  minify: true,
  write: false,
  legalComments: "inline",
  define: { "process.env.NODE_ENV": '"production"' },
});
const js = bundle.outputFiles[0].text;
const font = (
  await readFile("node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2")
).toString("base64");
const styles = (await readFile("src/styles.css", "utf8")).replace("FONT_DATA", font);
const additions =
  (await readFile("src/lab.css", "utf8")) +
  (await readFile("src/agent.css", "utf8")) +
  (await readFile("src/access.css", "utf8"));
const icon =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#141f43"/><path d="M8 31 22 8M8 31 32 18" stroke="white" stroke-width="4"/><circle cx="22" cy="8" r="4" fill="#ffd598"/><circle cx="8" cy="31" r="4" fill="white"/></svg>';
const template =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#080e25"><title>The Other Graph · A puzzle in two lines</title><meta name="description" content="Can a learner find the slope from the description alone? Test a puzzle, see two possible lines, and repair a missing clue."><link rel="icon" href="data:image/svg+xml,' +
  encodeURIComponent(icon) +
  '"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><noscript>Please enable JavaScript to try the graph.</noscript><script src="/app.js" defer></script></body></html>';
const credits = await readFile("THIRD-PARTY.txt", "utf8");
const assets = {
  "/licenses.txt": ["text/plain; charset=utf-8", credits],
  "/": ["text/html; charset=utf-8", template],
  "/app.js": ["text/javascript; charset=utf-8", js],
  "/style.css": ["text/css; charset=utf-8", styles + additions],
  "/favicon.ico": ["image/svg+xml", icon],
};
await mkdir("dist/server", { recursive: true });
await build({
  entryPoints: ["server/worker.ts"],
  bundle: true,
  format: "esm",
  target: "es2022",
  outfile: "dist/server/index.js",
  minify: true,
  define: { ASSETS: JSON.stringify(assets) },
});
if (process.argv.includes("--preview")) {
  const packed = await build({
    entryPoints: ["server/agent.ts"],
    globalName: "OfflineService",
    format: "iife",
    target: "es2022",
    bundle: true,
    write: false,
    minify: true,
  });
  const standaloneJS = packed.outputFiles[0].text + "\n" + js;
  const offline = template
    .replace(
      '<link rel="stylesheet" href="/style.css">',
      () => "<style>" + styles + additions + "</style>",
    )
    .replace(
      '<script src="/app.js" defer></script>',
      () => "<script>" + standaloneJS.replace(/<\/script/gi, "<\\/script") + "</script>",
    );
  await writeFile("standalone.html", offline + "\n<!--\n" + credits + "\n-->");
}
console.log("React client and server built.");
