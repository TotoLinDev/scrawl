/**
 * Packs the app into one HTML file that needs no server, to try it before the site is online.
 * Without a server there are no try-ons, so the tee goes on the photo as a sticker. Usage: npm run preview-page -- out.html
 */
import { readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const [out = "preview.html"] = process.argv.slice(2);
const BAGEL = "@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff2";
const ONEST = "@fontsource-variable/onest/files/onest-latin-wght-normal.woff2";

const { outputFiles } = await build({
  stdin: {
    resolveDir: "src",
    loader: "tsx",
    contents: `
      import { createRoot } from "react-dom/client";
      import "./app/globals.css";
      import { Flow } from "./screens/flow";
      createRoot(document.getElementById("root")!).render(<Flow />);
    `,
  },
  outdir: "unused",
  write: false,
  bundle: true,
  minify: true,
  jsx: "automatic",
  target: "safari16.4",
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".module.css": "local-css" },
  plugins: [
    {
      // Next.js gives an imported picture as an object with its address in src.
      name: "pictures",
      setup: ({ onLoad }) =>
        onLoad({ filter: /\.avif$/ }, async ({ path }) => ({
          contents: `export default { src: "data:image/avif;base64,${await readFile(path, "base64")}" }`,
        })),
    },
  ],
});

const text = (extension) => outputFiles.find(({ path }) => path.endsWith(extension)).text;
const [bagel, onest] = await Promise.all(
  [BAGEL, ONEST].map((path) => readFile(`node_modules/${path}`, "base64")),
);

await writeFile(
  out,
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>SCRAWL</title>
<meta name="claude:search" content="A drawing toy for a phone: draw with a finger on a blank white tee, in six colours and three pen sizes, with an eraser, undo and redo, then put the tee on a photo of yourself. Bright yellow and orange, chunky lettering. Also known as a t-shirt designer or doodle tee maker.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#ffd21f">
<style>@font-face{font-family:Bagel;src:url(data:font/woff2;base64,${bagel}) format("woff2")}@font-face{font-family:Onest;font-weight:100 900;src:url(data:font/woff2;base64,${onest}) format("woff2")}:root{color-scheme:light;--font-bagel:Bagel;--font-onest:Onest}
${text(".css")}</style>
</head>
<body>
<div id="root"></div>
<script>${text(".js").replaceAll("</script", "<\\/script")}</script>
</body>
</html>
`,
);
