// Details shared by the four rails and the central wind housing.
// Static pieces are batched by finish. No extra textures on custom play mats.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const glowMaterial = (color) => new MeshBasicMaterial({ color, toneMapped: false });
const lacquer = (color, roughness = 0.38, metalness = 0.29) =>
  new MeshStandardMaterial({ color, roughness, metalness });
function batch(root) {
  const groups = new Map(),
    up = new Vector3(0, 1, 0);
  const add = (geometry, material, x, y, z, width, height, depth, angle = 0) => {
    const g = geometry.clone();
    const q = new Quaternion().setFromAxisAngle(up, angle);
    g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(width, height, depth)));
    if (!groups.has(material)) groups.set(material, []);
    groups.get(material).push(g.index ? g.toNonIndexed() : g);
    if (g.index) g.dispose();
  };
  add.finish = () => {
    for (const [material, geos] of groups) {
      const mesh = new Mesh(mergeGeometries(geos), material);
      mesh.receiveShadow = true;
      root.add(mesh);
      for (const geo of geos) geo.dispose();
    }
  };
  return add;
}

export function inlay() {
  const root = new Group();
  root.name = "Frost • Four winds";
  const add = batch(root);
  const brass = glowMaterial(0xc59e66),
    light = glowMaterial(0xffdea6),
    ice = glowMaterial(0x8bddea);
  const steel = lacquer(0x597183, 0.33, 0.57),
    red = lacquer(0x9f2232),
    black = lacquer(0x061223);
  const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.1);
  const rect = new BoxGeometry(1, 1, 1);
  const stud = new CylinderGeometry(0.46, 0.5, 1, 8);
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2,
      c = Math.cos(a),
      s = Math.sin(a);
    function put(geo, mat, x, y, z, w, h, d, yaw = 0) {
      add(geo, mat, x * c + z * s, y, z * c - x * s, w, h, d, a + yaw);
    }
    // Recessed enamel handle and short, staggered metal strips.
    put(bevel, black, 0, -0.044, 7.59, 13.7, 0.108, 0.23);
    put(rect, steel, 0, 0.009, 7.62, 13.46, 0.011, 0.026);
    put(rect, brass, 0, 0.015, 7.51, 13.8, 0.012, 0.022);
    put(rect, ice, 0, 0.019, 7.32, 9.88, 0.011, 0.012);
    put(bevel, red, 0, -0.395, 7.688, 13.98, 0.063, 0.064);
    for (const side of [-1, 1]) {
      put(rect, light, side * 5.96, 0.018, 7.59, 1.43, 0.011, 0.019);
      put(bevel, brass, side * 6.99, 0.017, 7.55, 0.46, 0.058, 0.23);
      for (let i = 0; i < 5; i++)
        put(rect, black, side * (6.84 + 0.075 * i), 0.049, 7.55, 0.028, 0.009, 0.19, side * 0.12);
      put(stud, light, side * 6.63, 0.024, 7.57, 0.066, 0.03, 0.066);
      // Faceted corner mount for each side of the dial.
      put(bevel, steel, side * 1.463, 0.167, 1.275, 0.37, 0.135, 0.155, (-side * Math.PI) / 4);
      put(rect, light, side * 1.466, 0.238, 1.28, 0.255, 0.014, 0.028, (-side * Math.PI) / 4);
      put(stud, brass, side * 1.28, 0.254, 1.36, 0.062, 0.042, 0.062);
    }
    // Four-point mother-of-pearl mark with a garnet centre.
    put(bevel, steel, 7.3, 0.012, 7.3, 0.516, 0.058, 0.516, Math.PI / 4);
    put(rect, brass, 7.3, 0.042, 7.3, 0.391, 0.017, 0.391, Math.PI / 4);
    put(rect, black, 7.3, 0.053, 7.3, 0.33, 0.014, 0.33, Math.PI / 4);
    for (const yaw of [0, Math.PI / 2]) put(bevel, ice, 7.3, 0.066, 7.3, 0.365, 0.029, 0.059, yaw);
    put(stud, red, 7.3, 0.086, 7.3, 0.135, 0.035, 0.135);
    put(stud, light, 7.3, 0.106, 7.3, 0.052, 0.008, 0.052);
    // Four brackets around the console, just outside the UI readout.
    put(bevel, black, 0, 0.122, 1.476, 1.7, 0.136, 0.088);
    put(bevel, brass, 0, 0.193, 1.478, 1.52, 0.022, 0.043);
    for (const side of [-1, 1]) put(bevel, ice, 0.902 * side, 0.185, 1.46, 0.149, 0.039, 0.058);
  }
  add.finish();
  for (const g of [bevel, rect, stud]) g.dispose();
  return root;
}

// A closed, ring-lofted back with a narrow iridescent glaze line. One draw
// call per back so dora / selected tile materials remain interchangeable.
export function enamelBack() {
  const contour = [];
  for (let i = 0; i < 4; i++) {
    const a0 = (i * Math.PI) / 2;
    const cx = [1, -1, -1, 1][i],
      cz = [1, 1, -1, -1][i];
    for (let k = 0; k <= 6; k++) {
      const a = a0 + (k * Math.PI) / 12;
      contour.push([cx * 0.253, cz * 0.373, Math.cos(a), Math.sin(a)]);
    }
  }
  const levels = [
    [0.054, -0.013, 0x8aa1c3],
    [0.069, -0.009, 0xe4f3ff],
    [0.075, 0.002, 0xffffff],
    [0.075, 0.056, 0xcbddff],
    [0.075, 0.065, 0xffffff],
    [0.075, 0.071, 0x97c8eb],
    [0.075, 0.081, 0x92bddd],
    [0.074, 0.094, 0x556780],
  ];
  const p = [],
    cols = [],
    f = [];
  const n = contour.length;
  levels.forEach(([r, h, color], l) => {
    const c = new Color(color);
    for (let j = 0; j < n; j++) {
      const [x, z, dx, dz] = contour[j];
      p.push(x + r * dx, h, z + r * dz);
      cols.push(c.r, c.g, c.b);
      if (l) {
        const k = (j + 1) % n,
          a = (l - 1) * n + j,
          b = (l - 1) * n + k;
        f.push(a, a + n, b, b, a + n, b + n);
      }
    }
  });
  const end = n * (levels.length - 1);
  for (let i = 1; i < n - 1; i++) f.push(0, i, i + 1, end, end + i + 1, end + i);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setAttribute("color", new Float32BufferAttribute(cols, 3));
  g.setIndex(f);
  g.computeVertexNormals();
  return g;
}

// Painted glacial lotus. The dora box uses the very same art as the standing tiles.
export function crest(ctx) {
  ctx.save();
  ctx.translate(120, 162);
  const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 114);
  g.addColorStop(0, "#7fe4ffc9");
  g.addColorStop(0.45, "#0b8fb58a");
  g.addColorStop(1, "#17467000");
  ctx.fillStyle = g;
  ctx.fillRect(-120, -150, 240, 300);
  for (const r of [69, 76]) {
    ctx.lineWidth = r === 69 ? 3 : 1.5;
    ctx.strokeStyle = r === 69 ? "#e0c293" : "#acdfeeaa";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.bezierCurveTo(-4, -27, -26, -31, 0, -60);
    ctx.bezierCurveTo(26, -31, 4, -27, 0, -9);
    ctx.fillStyle = i % 2 ? "#ddf8ff" : "#74d5f3";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(-2, -35);
    ctx.lineTo(0, -49);
    ctx.lineTo(2, -35);
    ctx.fillStyle = "#21547b";
    ctx.fill();
    ctx.fillStyle = "#ffdd94";
    ctx.beginPath();
    ctx.arc(0, -73, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#7d1331";
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe6af";
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, s * 82);
    ctx.lineTo(8, s * 96);
    ctx.lineTo(0, s * 129);
    ctx.lineTo(-8, s * 96);
    ctx.fillStyle = "#e7cfaa";
    ctx.fill();
  }
  ctx.restore();
}

function silkTexture() {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext("2d"),
    d = ctx.createLinearGradient(0, 0, 0, 256);
  d.addColorStop(0, "#177398");
  d.addColorStop(0.24, "#72e2ff");
  d.addColorStop(0.54, "#e3fdff");
  d.addColorStop(0.74, "#8fe7ff");
  d.addColorStop(1, "#177197");
  ctx.fillStyle = d;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = "#09365b4a";
  for (let y = 0; y < 256; y += 12) ctx.fillRect(0, y, 512, 2);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(i * 128 + 64, 128);
    ctx.scale(0.83, 1.2);
    ctx.strokeStyle = "#09436a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(37, 0);
    ctx.lineTo(0, 48);
    ctx.lineTo(-37, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "#8c2a38";
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, -14, 6, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const tex = new CanvasTexture(cv);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export function lanterns(room, glowMap) {
  const mount = batch(room),
    silver = glowMaterial(0x819fba),
    amber = glowMaterial(0xd4a16c);
  const lacquered = lacquer(0x142539),
    thread = glowMaterial(0xac2945);
  const silk = new MeshBasicMaterial({ map: silkTexture(), toneMapped: false });
  const shade = new CylinderGeometry(0.48, 0.48, 1, 12);
  const roof = new CylinderGeometry(0.24, 0.56, 1, 8),
    disk = new CylinderGeometry(0.5, 0.5, 1, 16);
  const pendant = new CylinderGeometry(0.16, 0.5, 1, 12);
  const glow = new SpriteMaterial({
    map: glowMap,
    transparent: true,
    opacity: 0.26,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  for (const s of [-1, 1]) {
    const x = s * 10.38,
      y = 2.9,
      z = -11.42;
    const at = (geo, m, dy, r, h) => mount(geo, m, x, y + dy, z, r, h, r, Math.PI / 8);
    at(disk, amber, 7.85, 0.046, 14);
    at(disk, thread, 1.04, 0.106, 0.48);
    at(roof, lacquered, 0.773, 1.49, 0.31);
    at(roof, amber, 0.641, 1.46, 0.068);
    at(disk, lacquered, 0.585, 1.15, 0.124);
    at(disk, amber, 0.513, 1.06, 0.041);
    at(shade, silk, 0, 1, 1.026);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      mount(disk, lacquered, x + 0.473 * Math.sin(a), y, z + 0.473 * Math.cos(a), 0.036, 1.06, 0.036);
    }
    at(disk, amber, -0.535, 1.05, 0.045);
    at(disk, lacquered, -0.608, 1.13, 0.11);
    at(roof, silver, -0.704, 0.7, 0.103);
    at(disk, thread, -0.895, 0.054, 0.32);
    at(disk, amber, -0.896, 0.152, 0.142);
    at(pendant, thread, -1.19, 0.217, 0.466);
    for (let i = -2; i <= 2; i++)
      mount(disk, thread, x + 0.042 * i, y - 1.43, z, 0.023, 0.19 + 0.044 * Math.cos(i), 0.023);
    const halo = new Sprite(glow);
    halo.position.set(x, y, z + 0.08);
    halo.scale.set(4.45, 4.45, 1);
    room.add(halo);
  }
  mount.finish();
  for (const geo of [shade, roof, disk, pendant]) geo.dispose();
}
