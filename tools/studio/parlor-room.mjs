import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PointLight, Quaternion, SRGBColorSpace, Vector3
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const parlorSeatAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
export const parlorSeatPositions = [[0, 0, 8.23], [8.23, 0, 1.12], [0, 0, -8.23], [-8.23, 0, 1.12]];
const floorLevel = -4.15;

function ricePaper() {
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 256;
  const ink = sheet.getContext("2d");
  const light = ink.createRadialGradient(143, 172, 10, 151, 170, 203);
  light.addColorStop(0, "#c4ae8b");
  light.addColorStop(0.54, "#ae9878");
  light.addColorStop(1, "#776f66");
  ink.fillStyle = light;
  ink.fillRect(0, 0, sheet.width, sheet.height);
  for (let i = 0; i < 350; i++) {
    ink.fillStyle = i % 2 ? "#fae7be18" : "#56382e18";
    ink.fillRect((i * 59.71) % 256, (i * 112.31) % 256, 2.6 + i % 7, .5);
  }
  const texture = new CanvasTexture(sheet);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function makeParlorRoom() {
  const room = new Group();
  room.name = "Tsukimi tea room";
  const standard = (color, roughness = 0.86) => new MeshStandardMaterial({ color, roughness });
  const cedar = standard(0x60412c, 0.68);
  const cedarGold = standard(0x9b7147, 0.68);
  const lacquer = standard(0x362932, 0.55);
  const tatami = standard(0x71664b);
  const tatamiAlt = standard(0x7c6c51);
  const tatamiEdge = standard(0x384741);
  const plaster = standard(0x29313a);
  const indigo = standard(0x1e3044);
  const fadedBlue = standard(0x526172);
  const agedBrass = standard(0xc5995a, 0.48);
  const cushion = standard(0x7d414a);
  const paper = new MeshBasicMaterial({ map:ricePaper(), toneMapped:false });
  const lanternPaper = new MeshStandardMaterial({ color:0xf6cb8b, emissive:0xff9d53, emissiveIntensity:0.62, roughness:0.9 });
  const box = new BoxGeometry(1, 1, 1);
  const cylinder = new CylinderGeometry(1, 1, 1, 20);
  const batches = new Map();
  const location = new Vector3(), size = new Vector3(), rotation = new Quaternion(), matrix = new Matrix4();
  const up = new Vector3(0, 1, 0);

  function piece(geometry, material, x, y, z, width, height, depth, azimuth = 0) {
    location.set(x, y, z);
    size.set(width, height, depth);
    rotation.setFromAxisAngle(up, azimuth);
    const part = geometry.clone().applyMatrix4(matrix.compose(location, rotation, size));
    const parts = batches.get(material) ?? [];
    parts.push(part);
    batches.set(material, parts);
  }
  const block = (material, ...args) => piece(box, material, ...args);

  // Tatami borders and alternating sections stay visible around the cabinet.
  block(lacquer, 0, floorLevel - 0.21, 0, 46, 0.38, 44);
  for (let row = -2; row <= 2; row++) {
    for (let col = -3; col <= 3; col++) {
      const x = col * 6.6 + (row % 2 ? 2.15 : 0), z = row * 4.8;
      block(tatamiEdge, x, floorLevel - 0.097, z, 6.6, 0.158, 4.8);
      block((row + col) % 2 ? tatami : tatamiAlt, x, floorLevel - 0.063, z, 6.46, 0.126, 4.59);
    }
  }
  for (const x of [-6.48, 6.48]) {
    for (const z of [-6.48, 6.48]) {
      block(lacquer, x, -2.45, z, 0.9, 3.36, 0.9);
      block(cedar, x, -3.92, z, 1.02, 0.29, 1.02);
    }
  }

  // A low wood dado and shoji lattice give the far wall depth without drawing
  // focus from the faces or the mahjong tiles.
  block(plaster, 0, 1.35, -13.74, 51, 11.6, 0.48);
  block(cedar, 0, -2.23, -13.38, 49, 3.84, 0.28);
  for (const y of [-3.91, -0.35, 0.14, 5.98]) block(cedarGold, 0, y, -13.16, 49, 0.15, 0.26);
  for (let panel = -2; panel <= 2; panel++) {
    const x = panel * 8.07;
    block(lacquer, x, 2.95, -13.17, 7.87, 5.54, .22);
    block(paper, x, 2.95, -13.029, 7.56, 5.24, .036);
    for (const dx of [-3.76,-2.50,-1.25,0,1.25,2.50,3.76]) block(cedar, x + dx, 2.95, -12.97, .075, 5.24, .096);
    for (const dy of [-2.58,-1.29,0,1.29,2.58]) block(cedar, x, 2.95 + dy, -12.97, 7.6, .075, .096);
  }
  // Indigo noren frames the center with a simple stitched border.
  block(lacquer, 0, 5.89, -12.65, 6.45, .14, .19);
  for (const side of [-1, 1]) {
    block(indigo, side * 1.57, 4.55, -12.80, 3.04, 2.58, .075);
    block(fadedBlue, side * 1.57, 3.35, -12.75, 2.84, .047, .021);
    block(cedar, side * 20.4, 0.04, -0.3, .38, 8.4, 27);
    block(plaster, side * 20.16, 1.2, -0.3, .1, 6.18, 27);
  }

  for (const x of [-10.6, 10.6]) {
    const lanternZ = -11.75;
    piece(cylinder, lanternPaper, x, 2.42, lanternZ, 0.59, 1.61, 0.59);
    for (const y of [1.62, 3.22]) piece(cylinder, lacquer, x, y, lanternZ, 0.62, .14, .62);
    for (const y of [1.91,2.15,2.39,2.63,2.87]) piece(cylinder, agedBrass, x, y, lanternZ, .596, .025, .596);
    block(lacquer, x, 4.24, lanternZ, .053, 2.04, .053);
    const glow = new PointLight(0xffc080, 7.4, 8.2, 2);
    glow.position.set(x, 2.42, lanternZ + .65);
    room.add(glow);
  }

  for (let seat = 1; seat <= 3; seat++) {
    const [x, , z] = parlorSeatPositions[seat], angle = parlorSeatAngles[seat];
    const chair = (material, dx, y, dz, width, height, depth) => {
      const cosine = Math.cos(angle), sine = Math.sin(angle);
      block(material, x + dx * cosine + dz * sine, y, z - dx * sine + dz * cosine, width, height, depth, angle);
    };
    chair(lacquer, 0, -2.22, .30, 2.44, .24, 1.9);
    chair(cushion, 0, -2.04, .25, 2.18, .20, 1.66);
    chair(cedar, 0, .92, 1.20, 2.54, .26, .22);
    chair(lacquer, 0, -.39, 1.20, 2.44, 2.35, .18);
    chair(cushion, 0, -.17, 1.07, 2.08, 1.77, .14);
    for (const side of [-1, 1]) {
      chair(cedar, side * 1.14, -.57, 1.18, .20, 3.20, .22);
      chair(lacquer, side * .91, -3.17, -.46, .27, 1.9, .26);
      chair(lacquer, side * .91, -3.13, 1.0, .27, 1.9, .26);
    }
  }
  for (const [material, geometries] of batches) {
    const mesh = new Mesh(mergeGeometries(geometries), material);
    mesh.receiveShadow = material === tatami || material === tatamiAlt || material === tatamiEdge;
    room.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }
  box.dispose();
  cylinder.dispose();
  return room;
}
