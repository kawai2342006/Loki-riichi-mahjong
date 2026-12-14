// Optional offline exhibit. The deployed game uses the normal build, never this data bundle.
import { build } from "esbuild";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
const root = new URL("../../../", import.meta.url);
const read = (p) => readFile(new URL(p, root), "utf8");
const paths = [
  "studio/models/parlor/robin.glb",
  "studio/models/parlor/kohaku-blender.glb",
  "studio/images/miyabi-frost-felt-3d.webp",
  "studio/images/table-tile-atlas.png",
  "themes/miyabi-frost/stick-h.webp",
  "themes/miyabi-frost/bg.webp",
];
for (const id of ["tsukiyo", "kohaku", "cissnei"]) {
  const dir = "studio/live2d/" + id + "/";
  for (const f of await readdir(new URL("assets/" + dir, root))) {
    if (f.endsWith(".webp") || f === "meta.json") paths.push(dir + f);
  }
}
const assets = {};
for (const p of paths) {
  const type = {
    ".webp": "image/webp",
    ".json": "application/json",
    ".png": "image/png",
    ".glb": "model/gltf-binary",
  }[extname(p)];
  assets["./assets/" + p] = [type, (await readFile(new URL("assets/" + p, root))).toString("base64")];
}
const app = await build({
  bundle: true,
  format: "iife",
  target: "es2022",
  minify: true,
  write: false,
  legalComments: "inline",
  entryPoints: [fileURLToPath(new URL("showcase.mjs", import.meta.url))],
  plugins: [
    {
      name: "pack-local-artwork",
      setup(b) {
        // Only two URLs in the board bypass Three's DefaultLoadingManager.
        b.onLoad({ filter: /[/\\](table-3d|live2d-puppet)\.mjs$/ }, async ({ path }) => {
          const src = await readFile(path, "utf8");
          const contents = src
            .replace(/studioAtlas\.src = ("[^"]+");/, "studioAtlas.src = window.riichiAsset($1);")
            .replace(
              'fetch(cfg.basePath + "meta.json" + query)',
              'fetch(window.riichiAsset(cfg.basePath + "meta.json" + query))',
            );
          if (contents === src) throw Error("Check offline asset resolver in " + path);
          return { contents, loader: "js" };
        });
      },
    },
  ],
});
const css = await read("assets/studio/css/studio.css"),
  controls = await read("assets/studio/css/test-mode.css");
const part = (s, a, b) => {
  const i = s.indexOf(a),
    j = s.indexOf(b, i);
  if (i < 0 || j < 0) throw Error("CSS changed");
  return s.slice(i, j);
};
const readLicense = await read("tools/studio/node_modules/three/LICENSE");
const template = await read("tools/studio/robin/showcase.html");
const html = template
  .replace("/*DIAL*/", () => part(css, ".moon-dial {", ".moon-dora {"))
  .replace("/*CONTROLS*/", () => part(controls, ".character-stage:has(.inspect-robin) {", "/* One PC toolbar"))
  .replace("/*BUNDLE*/", () => app.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"))
  .replace("/*ASSETS*/", () => JSON.stringify(assets))
  .replace("__THREE_NOTICE__", () => readLicense);
async function save(source) {
  const path = process.argv[2] ?? "Riichi-Duet.html";
  await writeFile(path, source);
  console.log("Created", path, Math.round(source.length / 1024), "KB");
}
await save(html);
