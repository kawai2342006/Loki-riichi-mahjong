import { bake } from "./choreography.mjs";
import { costume } from "./couture.mjs";
// Run npm run model:robin. The embedded paint is the supplied woven belt art,
// transcoded losslessly for glTF. The game never needs an image decoder plugin.
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { writeFile } from "node:fs/promises";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { joint, finalize } from "./sculpt.mjs";
import { portrait } from "./portrait.mjs";

const base = new URL("../../../assets/studio/", import.meta.url);
const art = await sharp(fileURLToPath(new URL("live2d/tsukiyo/base.webp", base)))
  .png()
  .toBuffer();
const model = joint(null, "Songbird", [0, 1630, 0]);
model.position.set(0, 0, 0);
const hips = joint(model, "Hips", [0, 813, 0]);
const torso = joint(hips, "Spine", [0, 755, 0]);
portrait(torso);
costume(hips, torso);
finalize(model);
for (const part of ["LidR", "LidL", "Sing"]) model.getObjectByName(part).scale.setScalar(0.0001);

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const exporter = new GLTFExporter().register((writer) => ({
  async writeMaterialAsync(mat, def) {
    if (mat.name !== "Illustration") return;
    const bufferView = await writer.processBufferViewImage(new Blob([art]));
    writer.json.images = [{ name: "Pigments", bufferView, mimeType: "image/png" }];
    writer.json.textures = [{ source: 0 }];
    def.pbrMetallicRoughness.baseColorTexture = { index: 0 };
  },
}));
const animations = bake(model);
const file = await exporter.parseAsync(model, { binary: true, trs: true, animations });
const path = new URL("models/parlor/robin.glb", base);
await writeFile(path, new Uint8Array(file));
let triangles = 0;
model.traverse((m) => {
  if (m.isMesh) triangles += m.geometry.index.count / 3;
});
console.log(path.pathname, triangles, "triangles,", file.byteLength, "bytes");
