import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry,
  Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Points,
  PointsMaterial, Quaternion, RepeatWrapping, RingGeometry, SRGBColorSpace, TextureLoader, Vector3
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const parlorSeatAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
export const parlorSeatPositions = [[0, 0, 8.23], [8.23, 0, 1.12], [0, 0, -8.23], [-8.23, 0, 1.12]];
const floorLevel = -4.15;

// Procedural polished dark Japanese ebony-slate parlor floor (《絕區零》· 星見雅 和風黑檀墨青石紋)
function miyabiWafuFloor() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createRadialGradient(256, 256, 36, 256, 256, 368);
  grad.addColorStop(0, "#132231");
  grad.addColorStop(0.55, "#0c1724");
  grad.addColorStop(1, "#070e17");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dark hinoki wood / sumi-slate grain streaks
  let seed = 7319;
  const rand = () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return ((seed >>> 8) & 0xffffff) / 0x1000000;
  };
  for (let i = 0; i < 42; i++) {
    ctx.beginPath();
    let x = rand() * 512, y = rand() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (rand() - 0.30) * 72;
      y += (rand() - 0.48) * 34;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = i % 4 === 0
      ? "rgba(126, 214, 240, 0.055)"
      : i % 5 === 0
        ? "rgba(196, 218, 232, 0.045)"
        : "rgba(32, 58, 82, 0.14)";
    ctx.lineWidth = 0.8 + rand() * 1.9;
    ctx.stroke();
  }

  // Refined dark tatami/engawa lacquer tile seams with faint silver-frost hairline
  ctx.strokeStyle = "rgba(130, 198, 224, 0.11)";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(1, 1, 510, 510);
  ctx.strokeStyle = "rgba(184, 42, 54, 0.08)";
  ctx.lineWidth = 1;
  ctx.strokeRect(8, 8, 496, 496);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.anisotropy = 4;
  return texture;
}

// Translucent moonlit washi shoji paper texture for side Japanese veranda screens
function moonlitShojiPaper() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(128, 96, 12, 128, 128, 196);
  grad.addColorStop(0, "#3a5c72");
  grad.addColorStop(0.55, "#22394a");
  grad.addColorStop(1, "#12212e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = i % 2 ? "rgba(186, 236, 255, 0.055)" : "rgba(10, 20, 32, 0.08)";
    ctx.fillRect((i * 61.3) % 256, (i * 107.7) % 256, 3 + (i % 9), 0.7);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Soft radial sprite texture for drifting Miyabi frost-cyan foxfire motes & crimson maple sparks
function makeAtmosphereSprite(innerColor, outerColor) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.42, outerColor);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export function makeParlorRoom(onLoad) {
  const room = new Group();
  room.name = "Miyabi Frost Japanese Sanctuary";
  const standard = (color, roughness = 0.72, metalness = 0.08) =>
    new MeshStandardMaterial({ color, roughness, metalness });

  const ebony = standard(0x0b121c, 0.36, 0.18);        // 黑檀漆木
  const deepSlate = standard(0x121e2c, 0.68, 0.08);    // 墨青壁面
  const indigoSilk = standard(0x172b40, 0.78, 0.05);   // 藍染織錦座墊
  const vermilion = standard(0x9a1f28, 0.42, 0.16);    // 鳥居朱漆
  const platinum = standard(0xc4d8e6, 0.28, 0.68);     // 月白銀飾
  const darkIron = standard(0x223244, 0.44, 0.46);     // 鍛鐵金具
  const shojiPaper = new MeshBasicMaterial({ map: moonlitShojiPaper(), toneMapped: false });
  const frostLanternCore = new MeshStandardMaterial({
    color: 0x9ef4ff,
    emissive: 0x3edbf7,
    emissiveIntensity: 1.15,
    roughness: 0.35
  });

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

  // 1. Polished Dark Ebony-Slate Japanese Floor + Delicate Moonlit Silver-Frost Floor Rings
  const floorMat = new MeshStandardMaterial({
    map: miyabiWafuFloor(),
    roughness: 0.34,
    metalness: 0.16
  });
  const floor = new Mesh(new PlaneGeometry(50, 48).rotateX(-Math.PI / 2), floorMat);
  floor.position.set(0, floorLevel, 0);
  floor.receiveShadow = true;
  room.add(floor);

  const silverRingMat = new MeshStandardMaterial({
    color: 0x6ea2ba,
    emissive: 0x0d2b3b,
    emissiveIntensity: 0.18,
    roughness: 0.34,
    metalness: 0.58
  });
  const crimsonRingMat = new MeshStandardMaterial({
    color: 0x8a1e28,
    emissive: 0x20060a,
    emissiveIntensity: 0.16,
    roughness: 0.46,
    metalness: 0.20
  });
  for (const [innerR, outerR, mat] of [
    [7.78, 7.89, silverRingMat],
    [8.02, 8.09, crimsonRingMat],
    [11.62, 11.73, silverRingMat],
    [15.72, 15.83, silverRingMat]
  ]) {
    const ring = new Mesh(new RingGeometry(innerR, outerR, 96).rotateX(-Math.PI / 2), mat);
    ring.position.set(0, floorLevel + 0.015, 0);
    ring.receiveShadow = true;
    room.add(ring);
  }

  // 2. Official 《絕區零》· 星見雅 (Miyabi Frost) Japanese Shrine Sanctuary Panoramic Backdrop
  // Left: Vermilion Torii, Red Maple Leaves, Snowy Steps & Frost-Cyan Stone Lanterns
  // Center: Deep Sumi-Ink Night Sky (clean contrast behind Seat 2)
  // Right: Silver Full Moon, Snow Mountain Pagoda, Frost Lantern & Vermilion Veranda Railing
  const backdropMat = new MeshBasicMaterial({ color: 0x0b1520, toneMapped: false });
  const backdrop = new Mesh(new PlaneGeometry(46.0, 25.88), backdropMat);
  backdrop.position.set(0, 2.55, -13.25);
  room.add(backdrop);
  new TextureLoader().load("./assets/themes/miyabi-frost/bg.webp", tex => {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    backdropMat.color.set(0xffffff);
    backdropMat.map = tex;
    backdropMat.needsUpdate = true;
    onLoad?.();
  });

  // 3. Table Pedestal Legs in Ebony Lacquer, Vermilion Collar & Brushed Platinum Feet
  for (const x of [-6.48, 6.48]) {
    for (const z of [-6.48, 6.48]) {
      block(ebony, x, -2.45, z, 0.90, 3.36, 0.90);
      block(platinum, x, -3.93, z, 1.04, 0.26, 1.04);
      block(vermilion, x, -0.94, z, 0.98, 0.14, 0.98);
      block(platinum, x, -0.82, z, 1.02, 0.06, 1.02);
    }
  }

  // 4. Side Japanese Veranda Walls: Ebony Pillars, Vermilion Dado Rails & Moonlit Shoji Lattice Screens
  for (const side of [-1, 1]) {
    block(deepSlate, side * 20.65, 2.0, -0.3, 0.36, 13.0, 28);
    block(ebony, side * 20.36, -2.25, -0.3, 0.22, 3.85, 28);
    block(vermilion, side * 20.18, -0.34, -0.3, 0.14, 0.20, 28);
    block(platinum, side * 20.16, -0.20, -0.3, 0.12, 0.06, 28);
    block(ebony, side * 20.18, -3.98, -0.3, 0.20, 0.24, 28);

    // Moonlit shoji screen panels along the side veranda
    for (const pz of [-6.4, 0.4, 7.2]) {
      block(ebony, side * 20.22, 3.0, pz, 0.18, 5.9, 5.4);
      block(shojiPaper, side * 20.10, 3.0, pz, 0.04, 5.4, 4.9);
      for (const dz of [-1.6, 0, 1.6]) {
        block(ebony, side * 20.06, 3.0, pz + dz, 0.07, 5.4, 0.075);
      }
      for (const dy of [-1.8, -0.6, 0.6, 1.8]) {
        block(ebony, side * 20.06, 3.0 + dy, pz, 0.07, 0.075, 4.95);
      }
    }
    // Tall dark Japanese veranda posts with platinum brackets
    for (const pz of [-9.8, -3.0, 3.8, 10.4]) {
      block(ebony, side * 19.88, 1.9, pz, 0.56, 12.2, 0.56);
      block(darkIron, side * 19.88, -3.86, pz, 0.72, 0.48, 0.72);
      block(vermilion, side * 19.88, 0.15, pz, 0.60, 0.14, 0.60);
    }
  }

  // 5. Flanking 3D Hanging Frost-Fire Shrine Lanterns (蒼火和風吊燈籠) + Balanced Moonlit Lighting
  for (const side of [-1, 1]) {
    const lx = side * 15.6, ly = 4.35, lz = -9.6;
    block(ebony, lx, ly + 1.85, lz, 0.07, 2.2, 0.07);            // hanging rod
    block(ebony, lx, ly + 0.78, lz, 1.24, 0.16, 1.24);          // lower eaves
    block(ebony, lx, ly + 0.94, lz, 0.86, 0.18, 0.86);          // upper eaves
    block(vermilion, lx, ly + 0.68, lz, 0.96, 0.06, 0.96);      // crimson trim
    block(frostLanternCore, lx, ly, lz, 0.66, 1.18, 0.66);      // glowing frost-cyan core
    for (const cx of [-0.34, 0.34]) {
      for (const cz of [-0.34, 0.34]) {
        block(ebony, lx + cx, ly, lz + cz, 0.08, 1.24, 0.08);   // lantern corner bars
      }
    }
    block(ebony, lx, ly - 0.66, lz, 0.88, 0.14, 0.88);          // base frame
    piece(cylinder, vermilion, lx, ly - 1.05, lz, 0.09, 0.62, 0.09); // crimson silk tassel

    const lanternGlow = new PointLight(side < 0 ? 0x74e0ff : 0x8ae8ff, 7.6, 26, 1.5);
    lanternGlow.position.set(lx - side * 1.4, ly - 0.2, lz + 1.4);
    room.add(lanternGlow);
  }
  // Subtle crimson torii warmth on the far left for richness
  const toriiWarmth = new PointLight(0xff8a7a, 3.2, 20, 1.6);
  toriiWarmth.position.set(-14.5, 2.4, -10.5);
  room.add(toriiWarmth);

  // 6. Refined Japanese Ebony & Vermilion Lacquer Parlor Chairs (Seats 1, 2, 3)
  // Built as independent movable Groups so a winning player's chair smoothly slides back out of the way
  // to open floor space for their grounded celebration hops!
  const seatChairs = new Map();
  for (let seat = 1; seat <= 3; seat++) {
    const [baseX, , baseZ] = parlorSeatPositions[seat];
    const angle = parlorSeatAngles[seat];
    const homeX = seat === 1 ? 9.95 : seat === 3 ? -9.95 : baseX;
    const homeZ = (seat === 1 || seat === 3) ? -0.35 : baseZ;
    const homeY = (seat === 1 || seat === 3) ? -0.22 : 0;

    const chairBatches = new Map();
    const chairPart = (material, dx, y, dz, width, height, depth) => {
      location.set(dx, y, dz);
      size.set(width, height, depth);
      rotation.setFromAxisAngle(up, 0);
      const part = box.clone().applyMatrix4(matrix.compose(location, rotation, size));
      const parts = chairBatches.get(material) ?? [];
      parts.push(part);
      chairBatches.set(material, parts);
    };
    chairPart(ebony, 0, -2.22, .30, 2.44, .24, 1.9);
    chairPart(indigoSilk, 0, -2.04, .25, 2.18, .20, 1.66);
    chairPart(vermilion, 0, .92, 1.20, 2.56, .18, .22);
    chairPart(platinum, 0, 1.04, 1.20, 2.62, .06, .24);
    chairPart(ebony, 0, -.39, 1.20, 2.44, 2.35, .18);
    chairPart(indigoSilk, 0, -.17, 1.07, 2.08, 1.77, .14);
    for (const side of [-1, 1]) {
      chairPart(ebony, side * 1.15, -.57, 1.18, .20, 3.22, .22);
      chairPart(platinum, side * 1.15, .96, 1.18, .23, .12, .25);
      chairPart(ebony, side * .91, -3.17, -.46, .27, 1.9, .26);
      chairPart(ebony, side * .91, -3.13, 1.0, .27, 1.9, .26);
    }

    const chairGroup = new Group();
    chairGroup.name = "ParlorChair_Seat" + seat;
    chairGroup.position.set(homeX, homeY, homeZ);
    chairGroup.rotation.y = angle;
    for (const [material, geometries] of chairBatches) {
      const m = new Mesh(mergeGeometries(geometries), material);
      m.receiveShadow = true;
      chairGroup.add(m);
      for (const g of geometries) g.dispose();
    }
    room.add(chairGroup);
    seatChairs.set(seat, {
      group: chairGroup,
      homeX,
      homeY,
      homeZ,
      homeAngle: angle,
      slide: 0
    });
  }

  for (const [material, geometries] of batches) {
    const mesh = new Mesh(mergeGeometries(geometries), material);
    mesh.receiveShadow = true;
    room.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }
  box.dispose();
  cylinder.dispose();

  // 7. Subtle Drifting Miyabi Frost Foxfire Motes & Crimson Maple Sparks in the background
  const frostCount = 26;
  const frostPos = new Float32Array(frostCount * 3);
  const frostSeed = new Float32Array(frostCount * 3);
  for (let i = 0; i < frostCount; i++) {
    frostPos[i * 3] = (Math.random() - 0.5) * 30;
    frostPos[i * 3 + 1] = -2.2 + Math.random() * 8.5;
    frostPos[i * 3 + 2] = -12.4 + Math.random() * 4.8;
    frostSeed[i * 3] = Math.random() * Math.PI * 2;
    frostSeed[i * 3 + 1] = 0.28 + Math.random() * 0.42;
    frostSeed[i * 3 + 2] = 0.35 + Math.random() * 0.55;
  }
  const frostGeo = new BufferGeometry();
  frostGeo.setAttribute("position", new BufferAttribute(frostPos, 3));
  const frostMat = new PointsMaterial({
    map: makeAtmosphereSprite("rgba(220,252,255,0.95)", "rgba(88,224,255,0.45)"),
    size: 0.36,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    opacity: 0.72
  });
  const frostPoints = new Points(frostGeo, frostMat);
  frostPoints.renderOrder = 0;
  room.add(frostPoints);

  const mapleCount = 14;
  const maplePos = new Float32Array(mapleCount * 3);
  const mapleSeed = new Float32Array(mapleCount * 3);
  for (let i = 0; i < mapleCount; i++) {
    maplePos[i * 3] = -16 + Math.random() * 32;
    maplePos[i * 3 + 1] = -1.5 + Math.random() * 9.0;
    maplePos[i * 3 + 2] = -12.2 + Math.random() * 4.2;
    mapleSeed[i * 3] = Math.random() * Math.PI * 2;
    mapleSeed[i * 3 + 1] = 0.22 + Math.random() * 0.32;
    mapleSeed[i * 3 + 2] = 0.25 + Math.random() * 0.45;
  }
  const mapleGeo = new BufferGeometry();
  mapleGeo.setAttribute("position", new BufferAttribute(maplePos, 3));
  const mapleMat = new PointsMaterial({
    map: makeAtmosphereSprite("rgba(255,112,118,0.92)", "rgba(204,34,46,0.42)"),
    size: 0.32,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    opacity: 0.65
  });
  const maplePoints = new Points(mapleGeo, mapleMat);
  maplePoints.renderOrder = 0;
  room.add(maplePoints);

  let animTime = 0;
  room.userData.update = (dt, reducedMotion = false, celebratingSeats = null) => {
    const step = Math.min(Math.max(dt, 0), 0.05);

    // Smoothly slide a winning seat's chair back out of the way to give floor room for celebration hops!
    let chairsMoving = false;
    for (const [seat, c] of seatChairs) {
      const want = celebratingSeats?.has(seat) ? 1 : 0;
      if (Math.abs(c.slide - want) > 0.002) {
        const speed = want > c.slide ? 6.5 : 4.2;
        c.slide = reducedMotion ? want : c.slide + (want - c.slide) * Math.min(1, step * speed);
        if (Math.abs(c.slide - want) <= 0.003) c.slide = want;
        else chairsMoving = true;
        // Smooth ease-out curve for chair push-back
        const s = c.slide * c.slide * (3 - 2 * c.slide);
        if (seat === 1) {
          c.group.position.set(c.homeX + s * 4.4, c.homeY, c.homeZ + s * 1.9);
          c.group.rotation.y = c.homeAngle - s * 0.48;
        } else if (seat === 3) {
          c.group.position.set(c.homeX - s * 4.4, c.homeY, c.homeZ + s * 1.9);
          c.group.rotation.y = c.homeAngle + s * 0.48;
        } else {
          c.group.position.set(c.homeX, c.homeY, c.homeZ - s * 2.2);
        }
      }
    }

    if (reducedMotion) return chairsMoving;
    animTime += step;
    const fAttr = frostGeo.attributes.position;
    for (let i = 0; i < frostCount; i++) {
      const phase = frostSeed[i * 3];
      const rise = frostSeed[i * 3 + 1];
      const drift = frostSeed[i * 3 + 2];
      let y = fAttr.getY(i) + rise * step;
      let x = fAttr.getX(i) + Math.sin(animTime * drift + phase) * 0.18 * step;
      if (y > 7.2) y = -2.4;
      fAttr.setXY(i, x, y);
    }
    fAttr.needsUpdate = true;

    const mAttr = mapleGeo.attributes.position;
    for (let i = 0; i < mapleCount; i++) {
      const phase = mapleSeed[i * 3];
      const fall = mapleSeed[i * 3 + 1];
      const sway = mapleSeed[i * 3 + 2];
      let y = mAttr.getY(i) - fall * step;
      let x = mAttr.getX(i) + Math.cos(animTime * sway + phase) * 0.34 * step;
      if (y < -2.6) {
        y = 7.6;
        x = -15 + Math.random() * 30;
      }
      mAttr.setXY(i, x, y);
    }
    mAttr.needsUpdate = true;
    return chairsMoving;
  };

  return room;
}
