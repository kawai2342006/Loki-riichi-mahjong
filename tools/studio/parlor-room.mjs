import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, PointLight, Quaternion, RepeatWrapping, RingGeometry,
  SRGBColorSpace, TextureLoader, Vector3
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const parlorSeatAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
export const parlorSeatPositions = [[0, 0, 8.23], [8.23, 0, 1.12], [0, 0, -8.23], [-8.23, 0, 1.12]];
const floorLevel = -4.15;

// Procedural polished dark Loki emerald-obsidian marble floor matching Marvel Loki · Classic
function lokiMarbleFloor() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 360);
  grad.addColorStop(0, "#152a1e");
  grad.addColorStop(0.55, "#0d1d15");
  grad.addColorStop(1, "#08130d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle emerald & antique-gold marble veining
  let seed = 4219;
  const rand = () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return ((seed >>> 8) & 0xffffff) / 0x1000000;
  };
  for (let v = 0; v < 26; v++) {
    ctx.beginPath();
    let x = rand() * 512, y = rand() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += (rand() - 0.35) * 65;
      y += (rand() - 0.45) * 55;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = v % 3 === 0 ? "rgba(206, 168, 86, 0.11)" : "rgba(74, 158, 108, 0.09)";
    ctx.lineWidth = 0.8 + rand() * 2.1;
    ctx.stroke();
  }
  // Faint architectural stone tile seam
  ctx.strokeStyle = "rgba(196, 158, 82, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, 510, 510);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.anisotropy = 4;
  return texture;
}

export function makeParlorRoom(onLoad) {
  const room = new Group();
  room.name = "Marvel Loki Classic Grand Hall";
  const standard = (color, roughness = 0.72, metalness = 0.08) =>
    new MeshStandardMaterial({ color, roughness, metalness });

  const obsidian = standard(0x0a1711, 0.44, 0.16);
  const emeraldWall = standard(0x11271c, 0.78, 0.06);
  const emeraldDado = standard(0x0b1a12, 0.52, 0.14);
  const velvet = standard(0x14452e, 0.78, 0.04);
  const antiqueGold = standard(0xd2aa56, 0.30, 0.62);
  const darkBronze = standard(0x6e5428, 0.42, 0.48);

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

  // 1. Polished Dark Emerald-Obsidian Marble Floor + Concentric Burnished Gold Rings (matching Loki Classic!)
  const floorMat = new MeshStandardMaterial({
    map: lokiMarbleFloor(),
    roughness: 0.34,
    metalness: 0.18
  });
  const floor = new Mesh(new PlaneGeometry(48, 46).rotateX(-Math.PI / 2), floorMat);
  floor.position.set(0, floorLevel, 0);
  floor.receiveShadow = true;
  room.add(floor);

  const goldRingMat = new MeshStandardMaterial({
    color: 0xd4ac58,
    emissive: 0x3b290c,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.68
  });
  for (const [innerR, outerR] of [[7.6, 7.94], [11.35, 11.76], [15.4, 15.86]]) {
    const ring = new Mesh(new RingGeometry(innerR, outerR, 84).rotateX(-Math.PI / 2), goldRingMat);
    ring.position.set(0, floorLevel + 0.015, 0);
    ring.receiveShadow = true;
    room.add(ring);
  }

  // 2. Official Marvel Loki · Classic Grand Hall Backdrop (Asgard Arch on Left, Loki Emerald Hall Center, TVA Console & Time Door on Right!)
  const backdropMat = new MeshBasicMaterial({ color: 0x102419, toneMapped: false });
  const backdrop = new Mesh(new PlaneGeometry(44.5, 25.0), backdropMat);
  // Floor horizon in bg.webp (~25% from bottom) aligns cleanly with floorLevel = -4.15!
  backdrop.position.set(0, 2.05, -13.25);
  room.add(backdrop);
  new TextureLoader().load("./assets/themes/loki-classic/bg.webp", tex => {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    backdropMat.color.set(0xffffff);
    backdropMat.map = tex;
    backdropMat.needsUpdate = true;
    onLoad?.();
  });

  // 3. Table Pedestal Legs in Obsidian-Emerald & Burnished Gold Feet
  for (const x of [-6.48, 6.48]) {
    for (const z of [-6.48, 6.48]) {
      block(obsidian, x, -2.45, z, 0.92, 3.36, 0.92);
      block(antiqueGold, x, -3.92, z, 1.06, 0.29, 1.06);
      block(darkBronze, x, -0.95, z, 1.0, 0.16, 1.0);
    }
  }

  // 4. Side Architectural Walls in Loki Emerald Marble + Fluted Asgardian Gold Pilasters
  for (const side of [-1, 1]) {
    block(emeraldWall, side * 20.6, 2.0, -0.3, 0.38, 13.0, 28);
    block(emeraldDado, side * 20.32, -2.2, -0.3, 0.22, 3.9, 28);
    block(antiqueGold, side * 20.16, -0.25, -0.3, 0.16, 0.18, 28);
    block(antiqueGold, side * 20.16, -3.98, -0.3, 0.18, 0.22, 28);
    for (const pz of [-9.5, -3.0, 3.5, 10.0]) {
      piece(cylinder, antiqueGold, side * 19.95, 1.8, pz, 0.62, 12.0, 0.62);
      block(darkBronze, side * 19.95, -3.85, pz, 0.88, 0.52, 0.88);
    }
  }

  // 5. Warm Asgardian Sunlit Glow (left) + Glowing Amber TVA Time Door Light (right)
  const asgardGlow = new PointLight(0xffe19c, 8.8, 26, 1.5);
  asgardGlow.position.set(-12.5, 4.2, -9.0);
  const tvaGlow = new PointLight(0xff9b38, 9.6, 26, 1.5);
  tvaGlow.position.set(12.5, 3.0, -9.0);
  room.add(asgardGlow, tvaGlow);

  // 6. Regal Asgardian Obsidian-Emerald & Burnished Gold Throne Chairs (Seats 1, 2, 3)
  for (let seat = 1; seat <= 3; seat++) {
    const [x, , z] = parlorSeatPositions[seat], angle = parlorSeatAngles[seat];
    const chair = (material, dx, y, dz, width, height, depth) => {
      const cosine = Math.cos(angle), sine = Math.sin(angle);
      block(material, x + dx * cosine + dz * sine, y, z - dx * sine + dz * cosine, width, height, depth, angle);
    };
    chair(obsidian, 0, -2.22, .30, 2.44, .24, 1.9);
    chair(velvet, 0, -2.04, .25, 2.18, .20, 1.66);
    chair(antiqueGold, 0, .94, 1.20, 2.62, .24, .24);
    chair(obsidian, 0, -.39, 1.20, 2.44, 2.35, .18);
    chair(velvet, 0, -.17, 1.07, 2.08, 1.77, .14);
    for (const side of [-1, 1]) {
      chair(antiqueGold, side * 1.16, -.57, 1.18, .20, 3.22, .22);
      chair(obsidian, side * .91, -3.17, -.46, .27, 1.9, .26);
      chair(obsidian, side * .91, -3.13, 1.0, .27, 1.9, .26);
    }
  }

  for (const [material, geometries] of batches) {
    const mesh = new Mesh(mergeGeometries(geometries), material);
    mesh.receiveShadow = true;
    room.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }
  box.dispose();
  cylinder.dispose();
  return room;
}
