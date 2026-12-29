import {
  AdditiveBlending, CanvasTexture, CircleGeometry, DirectionalLight, ExtrudeGeometry, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping,
  PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, ShaderChunk,
  Shape, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { inlay, enamelBack, crest } from "./frost-details.mjs";
import { drawMotion } from "./rack-hands.mjs";
import { ParlorCast } from "./parlor-cast.mjs";
import { makeParlorRoom } from "./parlor-room.mjs";
export { openCharacterPreview } from "./character-preview.mjs";

const ATLAS_COLUMNS = 8, ATLAS_CELL_WIDTH = 120, ATLAS_CELL_HEIGHT = 162;
let studioAtlas;
let atlasLoaded = false;
function getStudioAtlas() {
  if (!studioAtlas) {
    studioAtlas = new Image();
    studioAtlas.addEventListener("load", () => { atlasLoaded = true; }, { once: true });
    studioAtlas.src = "./assets/studio/images/table-tile-atlas.png";
  }
  return studioAtlas;
}

// Tile positions and orientation in table coordinates.
var QUARTER_TURN = Math.PI / 2;
var TILE_WIDTH = 0.636;
var TILE_LENGTH = 0.876;
var TILE_THICKNESS = 0.278;
var FELT_HEIGHT = 0.028;
var STANDING_TILT = QUARTER_TURN;
var HAND_Z = 6.43;
var RIVER_SCALE = 0.955;
var RIVER_START = 2.31;
var MELD_SCALE = 0.82;
function toTable(seat, point) {
  const angle = seat * QUARTER_TURN;
  return {
    x: point.x * Math.cos(angle) + point.z * Math.sin(angle),
    y: point.y,
    z: point.z * Math.cos(angle) - point.x * Math.sin(angle)
  };
}
function orderedHand(player) {
  const hand2 = player.hand.filter((tile) => tile !== player.drawn);
  if (player.drawn !== null) hand2.push(player.drawn);
  return hand2;
}
function standingHand(player, rightEdge, seat) {
  const tiles = orderedHand(player);
  // Leave a palm-width at both ends. Reserve the draw gap before the draw
  // so the thirteen standing tiles and the resting hand stay in place.
  const linedUp = seat === 1 || seat === 2;
  const step = linedUp ? 0.606 : 0.67;
  const scale = linedUp ? 0.878 : 0.96;
  const intervals = Math.max(0, tiles.length - 1);
  const drawn = player.drawn !== null;
  const span = intervals * step + (drawn ? 0.22 : 0);
  const reserved = linedUp && !drawn ? span + step + 0.22 : span;
  const rackStart = linedUp ? -reserved / 2 : player.melds.length ? -4.1 : -(intervals * step + 0.22) / 2;
  const left = Math.min(rackStart, rightEdge - reserved - faceWidth(false, scale) / 2);
  return tiles.map((tile, index) => ({
    tile,
    x: left + index * step + (tile === player.drawn ? 0.22 : 0),
    z: HAND_Z,
    scale,
    standing: true
  }));
}
function faceWidth(turned, scale) {
  return (turned ? TILE_LENGTH : TILE_WIDTH) * scale;
}
function riverPositions(river) {
  const laid = river;
  const rowCount = Math.ceil(laid.length / 6);
  const rowStep = Math.min(0.89, 3.16 / Math.max(rowCount - 1, 1));
  const scale = Math.min(RIVER_SCALE, (rowStep - 0.05) / TILE_LENGTH);
  const rowGap = 0.027;
  const footprint = (TILE_WIDTH * 5 + TILE_LENGTH) * scale + 5 * rowGap;
  let lineX = -footprint / 2;
  return laid.map((entry, index) => {
    if (index % 6 === 0) lineX = -footprint / 2;
    const span = faceWidth(entry.sideways, scale);
    const tile = {
      ...entry,
      x: lineX + span / 2,
      z: RIVER_START + Math.floor(index / 6) * rowStep,
      scale,
      turned: entry.sideways
    };
    lineX += span + rowGap;
    return tile;
  });
}
function meldPositions(melds, seat) {
  const gap = 0.029;
  let edge = 5.94;
  const tiles = melds.flatMap((meld, index) => {
    const width = meld.slots.reduce((sum, slot) => sum + faceWidth(slot.sideways, MELD_SCALE), 0) + (meld.slots.length - 1) * gap;
    let left = edge - width;
    const z = seat === 0 ? 4.94 - index * 0.83 : 5.83;
    // Opponents lay successive groups along the same seat-relative rail.
    if (seat) edge = left - 0.18;
    return meld.slots.flatMap(slot => {
      const span = faceWidth(slot.sideways, MELD_SCALE);
      const position = {
        tile: slot.id,
        x: left + span / 2,
        z,
        scale: MELD_SCALE,
        turned: slot.sideways,
        faceDown: slot.hidden,
        bonus: slot.bonus,
        meldIndex: index,
        isAdded: false
      };
      left += span + gap;
      if (slot.added == null) return [position];
      return [position, {
        ...position,
        tile: slot.added,
        bonus: slot.addedBonus,
        elevation: TILE_THICKNESS * MELD_SCALE + 0.015,
        meldIndex: index,
        isAdded: true
      }];
    });
  });
  return { tiles, edge: seat && melds.length ? edge : Infinity };
}
function tablePoint(point) {
  const height = point.standing ? TILE_LENGTH : TILE_THICKNESS;
  return { x: point.x, y: FELT_HEIGHT + height * point.scale / 2 + 0.012 + (point.elevation ?? 0), z: point.z };
}

function makeSparkTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 192;
  const ctx = c.getContext("2d");
  const cx = 96, cy = 96;
  // Warm golden radial aura bloom
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 90);
  glow.addColorStop(0, "rgba(255, 252, 232, 1)");
  glow.addColorStop(0.22, "rgba(255, 224, 130, 0.92)");
  glow.addColorStop(0.52, "rgba(255, 174, 62, 0.42)");
  glow.addColorStop(1, "rgba(255, 150, 40, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 192, 192);
  // Crisp anime 8-point starburst rays (inspired by Mahjong Soul meld spark!)
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 10; i++) {
    ctx.rotate((Math.PI * 2) / 10);
    const len = i % 2 === 0 ? 86 : 58;
    const wid = i % 2 === 0 ? 9 : 5;
    const rg = ctx.createLinearGradient(0, 0, len, 0);
    rg.addColorStop(0, "rgba(255, 255, 240, 0.95)");
    rg.addColorStop(0.45, "rgba(255, 214, 102, 0.7)");
    rg.addColorStop(1, "rgba(255, 180, 60, 0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, -wid * 0.5);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, wid * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

// 3D board renderer.
const defaultCameraView = { distance:100, pitch:32 };
var CLOTH_WIDTH = 14.51;
var DISCARD_DURATION = 190;
function roundedPrism(width, length, height, radius, bevel = 0.014) {
  const x2 = width / 2;
  const y2 = length / 2;
  const path = new Shape();
  path.moveTo(-x2 + radius, -y2);
  path.lineTo(x2 - radius, -y2);
  path.quadraticCurveTo(x2, -y2, x2, -y2 + radius);
  path.lineTo(x2, y2 - radius);
  path.quadraticCurveTo(x2, y2, x2 - radius, y2);
  path.lineTo(-x2 + radius, y2);
  path.quadraticCurveTo(-x2, y2, -x2, y2 - radius);
  path.lineTo(-x2, -y2 + radius);
  path.quadraticCurveTo(-x2, -y2, -x2 + radius, -y2);
  const geometry = new ExtrudeGeometry(path, {
    depth: height,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 6
  });
  geometry.rotateX(-QUARTER_TURN);
  return geometry;
}
function surface(color, roughness = 0.65, metalness = 0) {
  return new MeshStandardMaterial({ color, roughness, metalness });
}
function mesh(geometry, material, x2 = 0, y2 = 0, z2 = 0) {
  const result = new Mesh(geometry, material);
  result.position.set(x2, y2, z2);
  return result;
}
function makeTexture(source) {
  const texture = new CanvasTexture(source);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
// A small mip bias retains the fine strokes on foreshortened tile faces.
// The cloth and lighting continue to use the standard Three.js shader.
const tileMapFragment = ShaderChunk.map_fragment.replace("texture2D( map, vMapUv )", "texture2D( map, vMapUv, -0.45 )");
function clothArt(scoreboard = false) {
  const canvas = document.createElement("canvas");
  const size = 1024;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  // 《絕區零》· 星見雅 (Miyabi Frost) sumi-ink velvet felt fallback while high-res miyabi-frost-felt-3d.webp loads
  const dye = ctx.createRadialGradient(512, 512, 120, 512, 512, 740);
  dye.addColorStop(0, scoreboard ? "#1c3344" : "#152836");
  dye.addColorStop(0.58, scoreboard ? "#112230" : "#0e1b26");
  dye.addColorStop(1, scoreboard ? "#09131c" : "#070f17");
  ctx.fillStyle = dye;
  ctx.fillRect(0, 0, size, size);
  const weave = ctx.getImageData(0, 0, size, size);
  let noiseSeed = 8061;
  for (let y2 = 0; y2 < size; y2++) {
    for (let x2 = 0; x2 < size; x2++) {
      noiseSeed = Math.imul(noiseSeed, 1664525) + 1013904223 | 0;
      const strand = (x2 % 3 === 0 ? 1.3 : -0.6) + (y2 % 4 === 0 ? 1.2 : -0.5);
      const noise = strand + ((noiseSeed >>> 28) - 7) * 0.42;
      const index = (y2 * size + x2) * 4;
      for (let channel = 0; channel < 3; channel++) weave.data[index + channel] += noise;
    }
  }
  ctx.putImageData(weave, 0, 0);
  ctx.strokeStyle = "#b8d8e896";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(22, 22, 980, 980, 26);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "#c82d3a78";
  ctx.beginPath();
  ctx.roundRect(32, 32, 960, 960, 22);
  ctx.stroke();
  return canvas;
}
function miyabiTileBackArt() {
  const w = 240, h = 324;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  // Deep indigo-sapphire lacquer sheen base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#244d73");
  bg.addColorStop(0.5, "#193756");
  bg.addColorStop(1, "#0f243b");
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 16);
  ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle Japanese diagonal diamond weave (菱文)
  ctx.strokeStyle = "rgba(148, 224, 250, 0.09)";
  ctx.lineWidth = 1.2;
  for (let i = -h; i < w + h; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.moveTo(i + h, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
  }

  // Outer moonlit platinum-silver frame & inner crimson lacquer accent
  ctx.strokeStyle = "rgba(206, 236, 250, 0.68)";
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(14, 14, w - 28, h - 28, 12);
  ctx.stroke();

  ctx.strokeStyle = "rgba(204, 46, 62, 0.56)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(22, 22, w - 44, h - 44, 8);
  ctx.stroke();

  // Four corner Japanese kumiko brackets in bright frost-silver
  ctx.strokeStyle = "rgba(164, 234, 255, 0.80)";
  ctx.lineWidth = 2.4;
  for (const [cx, cy, sx, sy] of [[28, 28, 1, 1], [w - 28, 28, -1, 1], [28, h - 28, 1, -1], [w - 28, h - 28, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * 18);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * 18, cy);
    ctx.stroke();
  }

  crest(ctx);
  return c;
}
function fitCamera(camera, width, height, { distance, pitch }, rise = 0) {
  const aspect = width / height;
  camera.aspect = aspect * (aspect > 2.5 ? 0.92 : 1);
  camera.fov = 33.8 + Math.max(0, 2.02 - aspect) * 9;
  const overhead = Math.max(0, (pitch - 32) / 41);
  const low = Math.max(0, (32 - pitch) / 22);
  const elevation = pitch * Math.PI / 180;
  // Pull the table closer to eliminate wasted bottom felt and give the opposite
  // character generous vertical room to render larger without clipping.
  const radius = (20.1 + 9.4 * overhead + .5 * low) * distance / 100 + rise * 2.7;
  const lookY = 1.24 + .70 * low + .36 * overhead + rise * 2.18;
  const lookZ = -.35 - .88 * overhead;
  camera.position.set(0, lookY + radius * Math.sin(elevation), lookZ + radius * Math.cos(elevation));
  camera.lookAt(0, lookY, lookZ);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // Reserve headroom for the halo at close zoom, without moving the
  // camera origin or breaking projected seats, input rays or the wind dial.
  const crown=new Vector3(0,4.98+rise*3.39,-10.26).project(camera);
  camera.projectionMatrix.elements[9]+=Math.max(0,crown.y-.932);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function projectTable(camera, point, width, height) {
  const projection = new Vector3(point.x, point.y, point.z).project(camera);
  return { x: (projection.x + 1) * width / 2, y: (1 - projection.y) * height / 2 };
}
function placementLabel(position, width, height) {
  return [
    Math.min(width - 59, Math.max(59, position.x)),
    Math.min(height - 22, Math.max(26, position.y))
  ];
}

export async function loadLiveScoreboard() {
  const loader = new GLTFLoader();
  const folder = "./assets/studio/models/live-scoreboard/";
  const [table, dial, tile, stick] = await Promise.all(
    ["table", "wind-dial", "tile", "riichi-stick"].map(name => loader.loadAsync(folder + name + ".glb?v=20261209"))
  );
  function tileLayer(name) {
    const part = tile.scene.getObjectByName(name);
    if (!part?.isMesh) throw new Error("Missing tile layer: " + name);
    part.updateWorldMatrix(true, false);
    return {
      geometry: part.geometry.clone().applyMatrix4(part.matrixWorld),
      material: part.material
    };
  }
  return { table: table.scene, dial: dial.scene, back: tileLayer("back"),
    ivory: tileLayer("ivory"), stick: stick.scene };
}

function releaseModels(models) {
  const geometries = new Set([models.back.geometry, models.ivory.geometry]);
  const materials = new Set([models.back.material, models.ivory.material]);
  for (const scene of [models.table, models.dial, models.stick]) {
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
  }
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

export class MahjongBoard {
  constructor(host, center2, labels2, effects, onLost) {
    this.host = host;
    this.center = center2;
    this.labels = labels2;
    this.effects = effects;
    this.effectPoints = [];
    this.impactPoint = null;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(29, 1, 0.1, 75);
    this.cameraView = defaultCameraView;
    this.frame = null;
    this.trip = null;
    this.flipping = [];
    this.handTucks = [];
    this.meldSlides = [];
    this.meldSparks = [];
    this.prevMeldTileIds = [new Set(), new Set(), new Set(), new Set()];
    this.sparkGeometry = new PlaneGeometry(1, 1).rotateX(-QUARTER_TURN);
    this.sparkTexture = makeSparkTexture();
    this.sparkGroup = new Group();
    this.scene.add(this.sparkGroup);
    this.raycaster = new Raycaster();
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    this.faceAnisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.renderer.setClearColor(0, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.pieces = new Group();
    this.scene.add(this.pieces);
    this.models = null;
    this.backGeometry = enamelBack();
    this.ivoryGeometry = roundedPrism(TILE_WIDTH, TILE_LENGTH, 0.177, 0.067, 0.014);
    this.artGeometry = new PlaneGeometry(TILE_WIDTH - 0.048, TILE_LENGTH - 0.048).rotateX(-QUARTER_TURN);
    this.backArtGeometry = new PlaneGeometry(TILE_WIDTH - 0.048, TILE_LENGTH - 0.048).rotateX(QUARTER_TURN);
    this.defaultBackArt = makeTexture(miyabiTileBackArt());
    host.closest(".table")?.style.setProperty("--frost-back", 'url("' + this.defaultBackArt.image.toDataURL() + '")');
    this.defaultBackArt.anisotropy = this.faceAnisotropy || 4;
    this.backArt = new MeshBasicMaterial({ map: this.defaultBackArt, transparent: true, alphaTest: 0.35, toneMapped: false });
    this.stickGeometry = roundedPrism(1.5, 0.118, 0.055, 0.048, 0.011);
    this.collarGeometry = roundedPrism(0.058, 0.123, 0.069, 0.016, 0.008);
    this.stickTopGeometry = new PlaneGeometry(1.48, 0.125).rotateX(-QUARTER_TURN);
    this.stickTopMaterial = new MeshBasicMaterial({ color: 0xffffff, transparent: true, alphaTest: 0.1, toneMapped: false });
    new TextureLoader().load("./assets/themes/miyabi-frost/stick-h.webp", tex => {
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = this.faceAnisotropy || 4;
      this.stickTopMaterial.map = tex;
      this.stickTopMaterial.needsUpdate = true;
      this.paint();
    });
    this.stickMark = new CircleGeometry(0.036, 32).rotateX(-QUARTER_TURN);
    this.ceramic = surface("#f7fafc", 0.36, 0.025);
    this.amber = surface("#25507d", 0.28, 0.16);
    this.amber.vertexColors = true;
    this.edge = surface("#e8ca82", 0.26, 0.32);
    this.stickLacquer = surface("#0d1622", 0.30, 0.24);
    this.highlight = new MeshBasicMaterial({ color: "#76ebff", toneMapped: false });
    this.highlightGeometry = new PlaneGeometry(TILE_WIDTH + 0.026, TILE_LENGTH + 0.026).rotateX(-QUARTER_TURN);
    const sheen = document.createElement("canvas");
    sheen.width = 64;
    sheen.height = 86;
    this.sheenContext = sheen.getContext("2d");
    this.sheenContext.beginPath();
    this.sheenContext.roundRect(0, 0, sheen.width, sheen.height, 3);
    this.sheenContext.clip();
    this.sheenMaterial = new MeshBasicMaterial({ map: makeTexture(sheen), transparent: true, depthWrite: false, toneMapped: false,
      name: "Dora shimmer" });
    this.animateDora = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.hasDora = false;
    this.sheenTimer = null;
    this.stickRed = surface("#cd2341", 0.22, 0.12);
    this.faces = new Map();
    this.faceAtlas = getStudioAtlas();
    this.onAtlasLoad = () => {
      this.faces.forEach(face => face.drawArtwork());
      this.paint();
    };
    this.faceAtlas.addEventListener("load", this.onAtlasLoad);
    this.buildTable();
    this.room = makeParlorRoom(() => this.paint());
    this.scene.add(this.room);
    this.lastRoomTick = performance.now();
    this.cast = new ParlorCast(this.scene, this.labels, () => this.resize());
    const canvas = this.renderer.domElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      onLost();
    });
    host.append(canvas);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
  }
  buildTable() {
    // 《絕區零》· 星見雅 (Miyabi Frost) crisp moonlit Japanese sanctuary lighting
    const atmosphere = new HemisphereLight("#e6f4ff", "#121f2e", 2.18);
    const lamp = new DirectionalLight("#fff7ec", 2.58);
    lamp.position.set(-7.2, 14.5, 5.5);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    Object.assign(lamp.shadow.camera, { near: 2, far: 37, left: -12, right: 12, top: 12, bottom: -12 });
    lamp.shadow.bias = -23e-5;
    lamp.shadow.normalBias = 0.024;
    const bounce = new DirectionalLight("#6ee0ff", 0.48);
    bounce.position.set(7.4, 7.2, -9.3);
    this.scene.add(atmosphere, lamp, bounce);
    // Sumi-ebony Japanese lacquer cabinet + brushed moonlit platinum bevel & vermilion trim
    const apron = mesh(roundedPrism(15.38, 15.38, 0.42, 0.58, 0.081), surface("#080e16", 0.36, 0.20), 0, -0.72);
    const frame = mesh(roundedPrism(15.48, 15.48, 0.245, 0.54, 0.064), surface("#101c2b", 0.30, 0.24), 0, -0.33);
    const lip = mesh(roundedPrism(14.98, 14.98, 0.054, 0.44, 0.026), surface("#c7dce9", 0.24, 0.68), 0, -0.07);
    const crimsonAccent = mesh(roundedPrism(14.87, 14.87, 0.050, 0.42, 0.020), surface("#a6202a", 0.34, 0.24), 0, -0.056);
    const liner = mesh(roundedPrism(14.78, 14.78, 0.048, 0.40, 0.019), surface("#0a1622", 0.42, 0.14), 0, -0.044);
    this.originalCloth = makeTexture(clothArt());
    this.clothMaterial = new MeshStandardMaterial({ map: this.originalCloth, roughness: 0.92 });
    // Swap seamlessly to the unstretched square Miyabi Frost felt (fox mask crest, crimson maple, silver moon, kitsune spirit!)
    new TextureLoader().load("./assets/studio/images/miyabi-frost-felt-3d.webp?v=20261211-miyabi", tex => {
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = this.faceAnisotropy || 4;
      const usingDefault = this.clothMaterial.map === this.originalCloth;
      this.originalCloth.dispose();
      this.originalCloth = tex;
      if (usingDefault) {
        this.clothMaterial.map = tex;
        this.clothMaterial.needsUpdate = true;
        this.paint();
      }
    });
    const cloth = mesh(
      new PlaneGeometry(CLOTH_WIDTH, CLOTH_WIDTH).rotateX(-QUARTER_TURN),
      this.clothMaterial,
      0,
      FELT_HEIGHT
    );
    for (const part of [apron, frame, lip, crimsonAccent, liner]) part.castShadow = true;
    cloth.receiveShadow = true;
    this.scene.add(cloth);
    const consoleBase = mesh(roundedPrism(3.22, 2.94, 0.16, 0.55), surface("#09121e", 0.32, 0.24), 0, 0.025);
    const consoleTrim = mesh(roundedPrism(3.13, 2.86, 0.048, 0.53), surface("#f5d49a", 0.26, 0.55), 0, 0.188);
    const consoleGlow = mesh(
      roundedPrism(3.07, 2.80, 0.022, 0.52),
      new MeshStandardMaterial({ color: 0x6ce8ff, emissive: 0x35c9e8, emissiveIntensity: 0.9, roughness: 0.24, metalness: 0.35 }),
      0,
      0.224
    );
    const consoleTop = mesh(roundedPrism(3.02, 2.75, 0.030, 0.51), surface("#07101b", 0.28, 0.20), 0, 0.238);
    consoleBase.castShadow = true;
    this.originalShells = new Group();
    this.originalShells.add(inlay(), apron, frame, lip, crimsonAccent, liner, consoleBase, consoleTrim, consoleGlow, consoleTop);
    this.scene.add(this.originalShells);
  }
  setModels(models) {
    if (this.models === models) return;
    if (this.models) {
      this.modelShells.removeFromParent();
      this.pieces.clear();
      releaseModels(this.models);
      this.modelShells = null;
    }
    this.models = models;
    this.originalShells.visible = !models;
    if (!models) return;
    this.modelShells = new Group();
    this.modelShells.add(models.table.clone(true), models.dial.clone(true));
    this.modelShells.traverse(object => {
      if (!object.isMesh) return;
      object.receiveShadow = true;
      object.castShadow = object.name === "housing" || object.name === "frame";
    });
    this.scene.add(this.modelShells);
  }
  setArtwork({cloth, back, models = null}) {
    this.setModels(models);
    if (models && !this.scoreboardCloth) this.scoreboardCloth = makeTexture(clothArt(true));
    const base = models ? this.scoreboardCloth : this.originalCloth;
    const map = this.clothMaterial.map;
    if (map.image !== (cloth ?? base.image)) {
      if (map !== this.originalCloth && map !== this.scoreboardCloth) map.dispose();
      this.clothMaterial.map = cloth ? makeTexture(cloth) : base;
    }
    const targetBack = back ?? this.defaultBackArt.image;
    if ((this.backArt.map?.image ?? null) !== targetBack) {
      if (this.backArt.map && this.backArt.map !== this.defaultBackArt) this.backArt.map.dispose();
      this.backArt.map = back ? makeTexture(back) : this.defaultBackArt;
      this.backArt.needsUpdate = true;
    }
  }
  spot(point) {
    return projectTable(this.camera, point, this.host.clientWidth, this.host.clientHeight);
  }
  placeEffects() {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    this.effectPoints.forEach((point, seat) => {
      const [x, y] = placementLabel(this.spot(toTable(seat, point)), width, height);
      this.effects.style.setProperty("--seat-" + seat + "-x", x + "px");
      this.effects.style.setProperty("--seat-" + seat + "-y", y + "px");
    });
    if (this.impactPoint) {
      const hit = this.spot(this.impactPoint);
      this.effects.style.setProperty("--hit-x", hit.x + "px");
      this.effects.style.setProperty("--hit-y", hit.y + "px");
    }
  }
  resize() {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) return;
    // Supersample the tile faces even on 1x displays. Limit the drawing
    // buffer for large windows so animations can still run smoothly.
    const budget = Math.max(1, Math.sqrt(3600000 / (width * height)));
    const ratio = Math.min(2, budget, Math.max(1.65, window.devicePixelRatio || 1));
    if (this.pixelRatio !== ratio) {
      this.renderer.setPixelRatio(ratio);
      this.pixelRatio = ratio;
    }
    this.renderer.setSize(width, height, false);
    this.frameCamera(width, height);
  }
  setCamera(view) {
    this.cameraView = view;
    this.frameCamera(this.host.clientWidth, this.host.clientHeight);
  }
  frameCamera(width, height) {
    if (!width || !height) return;
    fitCamera(this.camera, width, height, this.cameraView, this.rise);
    const center2 = this.spot({ x: 0, y: 0.285, z: 0 });
    const edge = this.spot({ x: 1.55, y: 0.285, z: 0 });
    const back = this.spot({ x: 0, y: 0.285, z: -1.43 });
    const front = this.spot({ x: 0, y: 0.285, z: 1.45 });
    this.center.style.setProperty("--dial-x", center2.x + "px");
    this.center.style.setProperty("--dial-y", center2.y + "px");
    this.center.style.setProperty("--dial-width", Math.round((edge.x - center2.x) * 2) + "px");
    const dialHeight = Math.round(front.y - back.y);
    this.center.style.setProperty("--dial-height", dialHeight + "px");
    this.center.toggleAttribute("data-low-view", dialHeight < 62);
    const anchors = {
      1: { x: 11.45, y: 0.15, z: 2.35 },
      2: { x: 4.85, y: 1.50, z: -8.45 },
      3: { x: -11.45, y: 0.15, z: 2.35 }
    };
    for (const [seatText, point] of Object.entries(anchors)) {
      const seat = Number(seatText);
      const position = this.spot(point);
      const label = this.labels[seat];
      const halfWidth = label.offsetWidth / 2 + 8;
      const halfHeight = label.offsetHeight / 2 + 8;
      label.style.setProperty("--seat-x", Math.min(width - halfWidth, Math.max(halfWidth, position.x)) + "px");
      label.style.setProperty("--seat-y", Math.min(height - halfHeight, Math.max(halfHeight, position.y)) + "px");
    }
    this.placeEffects();
    this.paint();
  }
  faceMaterial(tile, bonus, matched = false) {
    const key = MJ.key(tile);
    const cacheKey = key * 4 + Number(bonus) * 2 + Number(matched);
    if (!this.faces.has(cacheKey)) {
      // 2x supersampled porcelain-ivory tile face for crisp carved calligraphy & glossy rim bevel
      const canvas = document.createElement("canvas");
      canvas.width = ATLAS_CELL_WIDTH * 2;
      canvas.height = ATLAS_CELL_HEIGHT * 2;
      const ctx = canvas.getContext("2d");
      const w = canvas.width, h = canvas.height;
      const gradient = ctx.createLinearGradient(0, 0, w, h);
      gradient.addColorStop(0, matched ? "#ebfcff" : bonus ? "#fffef6" : "#ffffff");
      gradient.addColorStop(0.46, matched ? "#c4f1ff" : bonus ? "#fff9db" : "#fffdf6");
      gradient.addColorStop(1, matched ? "#93dffc" : bonus ? "#ffea9f" : "#e2e7ed");
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 14);
      ctx.clip();
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);

      // Subtle sculpted porcelain specular top-left gleam & concave center warmth
      const sheen = ctx.createRadialGradient(w * 0.28, h * 0.18, 6, w * 0.45, h * 0.42, w * 0.92);
      sheen.addColorStop(0, matched ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.72)");
      sheen.addColorStop(0.6, "rgba(255,255,255,0.0)");
      sheen.addColorStop(1, matched ? "rgba(42,132,175,0.14)" : bonus ? "rgba(186,136,36,0.14)" : "rgba(130,120,104,0.12)");
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);

      // Outer bevel border + fine inner porcelain fillet
      ctx.strokeStyle = matched ? "#62cef2" : bonus ? "#d8b454" : "#bbc2cf";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(3, 3, w - 6, h - 6, 12);
      ctx.stroke();

      ctx.strokeStyle = matched ? "rgba(255,255,255,0.85)" : bonus ? "rgba(255,244,196,0.9)" : "rgba(255,255,255,0.86)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(10, 10, w - 20, h - 20, 8);
      ctx.stroke();

      const texture = makeTexture(canvas);
      texture.anisotropy = this.faceAnisotropy || 1;
      const material = new MeshBasicMaterial({
        map: texture, toneMapped: false, alphaTest: 0.5,
        name: "Studio tile " + key + (bonus ? " · dora" : "") + (matched ? " · match" : "")
      });
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", tileMapFragment);
      };
      const atlasCell = key < 34 ? key : 34 + [38, 47, 56].indexOf(key);
      let artworkDrawn = false;
      const drawArtwork = () => {
        if (artworkDrawn) return;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        // Subtle recessed carving shadow under the tile ink
        ctx.shadowColor = "rgba(20, 34, 48, 0.16)";
        ctx.shadowBlur = 2.5;
        ctx.shadowOffsetY = 1.6;
        ctx.drawImage(this.faceAtlas,
          (atlasCell % ATLAS_COLUMNS) * ATLAS_CELL_WIDTH,
          Math.floor(atlasCell / ATLAS_COLUMNS) * ATLAS_CELL_HEIGHT,
          ATLAS_CELL_WIDTH, ATLAS_CELL_HEIGHT, 6, 6, w - 12, h - 12);
        ctx.restore();
        artworkDrawn = true;
        texture.needsUpdate = true;
      };
      if (atlasLoaded) drawArtwork();
      this.faces.set(cacheKey, { material, drawArtwork });
    }
    return this.faces.get(cacheKey).material;
  }
  highlightRiver(target) {
    if (this.highlightedType === target) return;
    this.highlightedType = target;
    for (const { location, tile, glint } of this.riverTiles) {
      const matched = (location.tile >> 2) === target;
      tile.userData.face.material = this.faceMaterial(location.tile, location.bonus, matched);
      tile.userData.back.material = matched ? this.highlight :
        glint || location.bonus ? this.edge : (this.models?.back.material ?? this.amber);
    }
    this.paint();
  }
  updateDoraSheen() {
    const ctx = this.sheenContext, { width, height } = ctx.canvas;
    const elapsed = Date.now() % 3600, sweep = 1050;
    ctx.clearRect(0, 0, width, height);
    if (elapsed < sweep) {
      const x = width * (elapsed / sweep * 2.2 - 0.7);
      const stripe = ctx.createLinearGradient(x - width * 0.25, height / 2, x + width * 0.25, 0);
      stripe.addColorStop(0, "#fff5cc00");
      stripe.addColorStop(0.47, "#fff6d96e");
      stripe.addColorStop(0.54, "#fffcdfb3");
      stripe.addColorStop(1, "#fff5cc00");
      ctx.fillStyle = stripe;
      ctx.fillRect(0, 0, width, height);
    }
    this.sheenMaterial.map.needsUpdate = true;
    return elapsed < sweep ? 30 : 3600 - elapsed;
  }
  piece(location, faceVisible = true, glint = false) {
    const tile = new Group();
    const position = tablePoint(location);
    tile.position.set(position.x, position.y, position.z);
    tile.rotation.y = location.turned ? QUARTER_TURN : 0;
    const body = new Group();
    tile.add(body);
    body.rotation.x = location.standing ? STANDING_TILT : location.faceDown ? Math.PI : 0;
    tile.scale.setScalar(location.scale);
    const trim = glint || location.bonus ? this.edge : (this.models?.back.material ?? this.amber);
    const back = this.models ? mesh(this.models.back.geometry, trim) :
      mesh(this.backGeometry, trim, 0, -TILE_THICKNESS / 2 + 4e-3);
    tile.userData.back = back;
    if (location.calling) {
      body.add(mesh(this.highlightGeometry, this.highlight, 0, -TILE_THICKNESS / 2 + 0.005));
    }
    const ivory = this.models ? mesh(this.models.ivory.geometry, this.models.ivory.material) :
      mesh(this.ivoryGeometry, this.ceramic, 0, -TILE_THICKNESS / 2 + 0.101);
    for (const piece of [back, ivory]) {
      piece.castShadow = true;
      piece.receiveShadow = true;
      body.add(piece);
    }
    if (this.backArt.map) {
      body.add(mesh(this.backArtGeometry, this.backArt, 0, -TILE_THICKNESS / 2 - 0.015));
    }
    if (faceVisible && !location.faceDown) {
      const faceHeight = TILE_THICKNESS / 2 + 0.016;
      const face = mesh(this.artGeometry, this.faceMaterial(location.tile, !!location.bonus), 0, faceHeight);
      tile.userData.face = face;
      body.add(face);
      if (location.bonus && this.animateDora) {
        this.hasDora = true;
        body.add(mesh(this.artGeometry, this.sheenMaterial, 0, faceHeight + 0.003));
      }
    }
    tile.userData.body = body;
    return tile;
  }
  riichiStick() {
    if (this.models) {
      const stick = this.models.stick.clone(true);
      stick.position.set(0, FELT_HEIGHT + 6e-3, 1.7);
      return stick;
    }
    const stick = new Group();
    stick.add(mesh(this.stickGeometry, this.stickTopMaterial.map ? this.stickLacquer : this.ceramic, 0, FELT_HEIGHT + 6e-3, 1.7));
    if (this.stickTopMaterial.map) {
      stick.add(mesh(this.stickTopGeometry, this.stickTopMaterial, 0, FELT_HEIGHT + 0.074, 1.7));
    }
    for (const side of [-1, 1]) {
      stick.add(mesh(this.collarGeometry, this.edge, side * .67, FELT_HEIGHT + .003, 1.7));
    }
    stick.add(mesh(this.stickMark, this.stickRed, 0, FELT_HEIGHT + .078, 1.7));
    return stick;
  }
  screenStart(origin) {
    const bounds = this.host.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    const point = new Vector2(
      (origin.x - bounds.left) / bounds.width * 2 - 1,
      Math.max(-1.055, 1 - (origin.y - bounds.top) / bounds.height * 2)
    );
    this.raycaster.setFromCamera(point, this.camera);
    return this.raycaster.ray.intersectPlane(
      new Plane(new Vector3(0, 1, 0), -0.56),
      new Vector3()
    );
  }
  sendToRiver(tile, seat, origin, order = null, discardInfo = null) {
    const handTracked = seat ? this.cast.followsHand(seat) : false;
    if (handTracked) {
      this.cast.ensureDiscard(seat, discardInfo);
      const hand = this.cast.discardOrigin(seat);
      if (!hand) return;
      const tipLocal = tile.parent.worldToLocal(hand);
      const rackOrigin = discardInfo?.rackOrigin ? discardInfo.rackOrigin.clone() : tipLocal.clone();
      const end = tile.position.clone();
      const scale = tile.scale.x;
      const isTedashi = discardInfo?.drawn === false;
      const holdSec = this.cast.discardHoldSeconds(seat) || (isTedashi ? 0.48 : 0.38);
      this.trip = {
        tile, order, start: rackOrigin, rackOrigin, releaseStart: tipLocal.clone(), end, scale, seat,
        age: performance.now(), handTracked: true, isTedashi, pickupSec: 0.15, holdSec, flySec: 0.20
      };
      // Start at its real standing-hand slot (zero mid-air teleportation on frame 1!)
      tile.position.copy(rackOrigin);
      tile.userData.body.rotation.x = STANDING_TILT;
      tile.userData.body.rotation.z = 0;
      tile.scale.setScalar(scale);
      return;
    }
    const hand = seat ? this.cast.discardOrigin(seat) : null;
    const start2 = hand ? tile.parent.worldToLocal(hand) : seat === 0 && origin ? this.screenStart(origin) :
      new Vector3(seat === 0 ? 0.8 : 3.23, 0.49, HAND_Z - 0.14);
    if (!start2) return;
    const end = tile.position.clone();
    const scale = tile.scale.x;
    this.trip = { tile, start: start2, end, scale, seat, age: performance.now() + (hand ? 92 : 0) };
    tile.position.copy(start2);
    tile.userData.body.rotation.x = STANDING_TILT;
    if (seat === 0) tile.scale.setScalar(scale * 1.31);
  }
  spawnMeldSpark(seat, localX, localZ) {
    const world = toTable(seat, { x: localX, y: FELT_HEIGHT + 0.34, z: localZ });
    const mat = new MeshBasicMaterial({
      map: this.sparkTexture,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      opacity: 0.95
    });
    const mesh = new Mesh(this.sparkGeometry, mat);
    mesh.position.set(world.x, world.y, world.z);
    mesh.rotation.y = Math.random() * Math.PI;
    mesh.renderOrder = 4;
    this.sparkGroup.add(mesh);
    this.meldSparks.push({ mesh, material: mat, started: performance.now(), duration: 500 });
  }
  update(game2, { discardOrder, discardSeat, discardDrawn, discardCutRatio, discardKeptDraw, origin, showHands, reveal, focused, characterCue, resetCast }) {
    if (resetCast) {
      this.cast.reset();
      this.meldSlides = [];
      this.handTucks = [];
      this.prevMeldTileIds = game2.players.map((p, s) => new Set(meldPositions(p.melds, s).tiles.map(t => t.tile)));
    }
    this.cast.cue(characterCue);
    this.drawnTiles = [];
    // Preserve active hand-tracked discard, rack tile tucking & meld tile slides across intermediate UI refreshes
    const prevTrip = !resetCast && this.trip?.handTracked ? this.trip : null;
    const prevSlides = !resetCast && this.meldSlides.length ? this.meldSlides : [];
    const prevTucks = !resetCast && this.handTucks.length ? this.handTucks : [];
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.pieces.clear();
    this.trip = null;
    this.meldSlides = [];
    this.handTucks = [];
    this.flipping = [];
    this.impactPoint = null;
    this.riverTiles = [];
    this.highlightedType = undefined;
    this.hasDora = false;
    this.renderer.shadowMap.needsUpdate = true;
    const now = performance.now();
    game2.players.forEach((player, seat) => {
      const side = new Group();
      side.rotation.y = seat * QUARTER_TURN;
      this.pieces.add(side);
      const melds = meldPositions(player.melds, seat);
      const rack = standingHand(player, melds.edge, seat);
      if (seat && rack.length) {
        this.cast.setRow(seat, {
          start: rack[0].x,
          end: rack.at(-1).x,
          gap: player.drawn !== null && rack.length > 1 ? rack.at(-1).x - rack.at(-2).x : 0,
          z: HAND_Z
        });
      }
      const winner = player.winningTile !== null;
      const faceVisible = showHands || winner;
      const hit = focused?.seat === seat ? focused : null;
      const faceUpZ = HAND_Z - (seat === 0 ? 0.83 : 0.48);
      const handZ = winner ? faceUpZ : HAND_Z;
      this.effectPoints[seat] = {
        x: rack.length ? (rack[0].x + rack.at(-1).x) / 2 : 0,
        y: 0.3, z: handZ - (winner ? 0.84 : 1.15)
      };
      const stepSpan = (seat === 1 || seat === 2) ? 0.606 : 0.67;
      const rackScale = (seat === 1 || seat === 2) ? 0.878 : 0.96;
      const rackTileY = FELT_HEIGHT + TILE_LENGTH * rackScale / 2 + 0.012;
      const oldDrawnX = rack.length ? rack.at(-1).x + stepSpan + 0.22 : 3.9;
      const estCutIdx = rack.length ? Math.round(Math.min(1, Math.max(0, discardCutRatio ?? 0.42)) * Math.max(0, rack.length - 1)) : 0;
      const discardRackOrigin = seat > 0
        ? new Vector3(discardDrawn === false ? (rack[estCutIdx]?.x ?? 0) : oldDrawnX, rackTileY, handZ)
        : null;

      if (seat !== 0 || winner) {
        const isTedashi = !resetCast && !reducedMotion && !winner && seat > 0 && discardOrder != null && seat === discardSeat && discardDrawn === false && rack.length > 0;
        const cutIdx = isTedashi ? estCutIdx : -1;
        const keptIdx = isTedashi && discardKeptDraw != null ? rack.findIndex(entry => entry.tile === discardKeptDraw) : -1;

        for (let rIdx = 0; rIdx < rack.length; rIdx++) {
          const location = rack[rIdx];
          if (hit?.hand && location.tile === hit.id) continue;
          const bonus = faceVisible && player.bonusTiles.has(location.tile);
          const winning = winner && location.tile === player.winningTile;
          const placed = { ...location, bonus, z: handZ, standing: !faceVisible };
          const tile = this.piece(placed, faceVisible, winning);
          side.add(tile);
          const prevTuck = prevTucks.find(t => t.seat === seat && t.tileId === location.tile);
          if (prevTuck) {
            this.handTucks.push({ ...prevTuck, tile, end: tile.position.clone() });
          } else if (isTedashi) {
            const endPos = tile.position.clone();
            if (rIdx === keptIdx) {
              // Kept newly-drawn tile visibly tucks from the outer right-hand draw gap into its sorted hand slot!
              const startPos = new Vector3(oldDrawnX, endPos.y, endPos.z);
              tile.position.copy(startPos);
              this.handTucks.push({
                seat, tileId: location.tile, tile, start: startPos, end: endPos,
                started: now + 150, duration: 390, arcY: 0.24, arcZ: 0.18
              });
            } else if (keptIdx >= 0 && cutIdx !== keptIdx) {
              // Neighboring standing tiles shift by 1 tile-width to close the plucked gap & open the insertion slot!
              let shiftDir = 0;
              if (cutIdx < keptIdx && rIdx >= cutIdx && rIdx < keptIdx) shiftDir = 1;
              else if (keptIdx < cutIdx && rIdx > keptIdx && rIdx <= cutIdx) shiftDir = -1;
              if (shiftDir !== 0) {
                const startPos = new Vector3(endPos.x + shiftDir * stepSpan, endPos.y, endPos.z);
                tile.position.copy(startPos);
                this.handTucks.push({
                  seat, tileId: location.tile, tile, start: startPos, end: endPos,
                  started: now + 170, duration: 290, arcY: 0, arcZ: 0
                });
              }
            }
          }
          if (seat && !winner && location.tile === player.drawn) {
            this.drawnTiles.push({ seat, tile, base: tile.position.clone() });
          }
          if (winner && reveal?.flip > 0 && (seat === 0 || !showHands)) {
            this.flipping.push({ tile, base: tile.position.y, z: handZ, scale: placed.scale,
              at: reveal.at, duration: reveal.flip });
          }
        }
      }
      if (hit?.hand) {
        const location = rack.find(entry => entry.tile === hit.id);
        const z = hit.hand === "tsumo" ? faceUpZ : handZ - 0.64;
        const placed = { tile: hit.id, x: location?.x ?? 0, z, scale: 0.96,
          bonus: player.bonusTiles.has(hit.id) };
        side.add(this.piece(placed, true, true));
        this.placeHit(seat, placed);
      }
      for (const location of riverPositions(player.river)) {
        const glint = location.order === game2.discardCount;
        const tile = this.piece(location, true, glint);
        this.riverTiles.push({ location, tile, glint });
        side.add(tile);
        if (location.order === discardOrder) {
          this.sendToRiver(tile, seat, origin, location.order, {
            drawn: discardDrawn !== false,
            cutRatio: discardCutRatio ?? 1,
            rackOrigin: discardRackOrigin
          });
        }
        else if (prevTrip && prevTrip.seat === seat && prevTrip.order === location.order) {
          this.trip = { ...prevTrip, tile, end: tile.position.clone(), scale: tile.scale.x };
        }
        if (hit && hit.id === location.tile && hit.order === location.order) this.placeHit(seat, location);
      }

      // Keep existing melds fixed in their original spots; slide ONLY newly added meld tiles
      // smoothly from the player's hand area rightward to stop at the leftmost edge of the meld stack!
      const prevIds = this.prevMeldTileIds[seat];
      const newMeldTileMeshes = [];
      let sparkSumX = 0, sparkSumZ = 0, sparkCount = 0;

      for (const location of melds.tiles) {
        const tile = this.piece(location);
        side.add(tile);
        const existingSlide = prevSlides.find(s => s.seat === seat && s.tileId === location.tile);
        if (existingSlide) {
          this.meldSlides.push({ ...existingSlide, tile, end: tile.position.clone() });
        } else if (!resetCast && !reducedMotion && !prevIds.has(location.tile)) {
          newMeldTileMeshes.push({ tile, location });
          sparkSumX += location.x;
          sparkSumZ += location.z;
          sparkCount++;
        }
      }
      if (newMeldTileMeshes.length) {
        const centerX = sparkSumX / sparkCount;
        const centerZ = sparkSumZ / sparkCount;
        const handCenterX = rack.length ? (rack[0].x + rack.at(-1).x) / 2 : -1.8;
        const isSingleKakan = newMeldTileMeshes.length === 1 && newMeldTileMeshes[0].location.isAdded;
        const slideDist = isSingleKakan
          ? 2.4
          : seat === 0
            ? 3.4
            : Math.min(4.5, Math.max(2.6, centerX - Math.min(handCenterX, centerX - 2.6)));
        const startTime = now + 60;
        newMeldTileMeshes.forEach(({ tile, location }, idx) => {
          const end = tile.position.clone();
          const start = new Vector3(
            end.x - slideDist,
            end.y + (isSingleKakan ? 0.24 : 0.11),
            Math.min(HAND_Z - 0.10, end.z + (seat === 0 ? 0.52 : 0.30))
          );
          tile.position.copy(start);
          this.meldSlides.push({
            seat,
            tileId: location.tile,
            tile,
            start,
            end,
            started: startTime,
            duration: 460,
            sparked: idx !== 0, // Trigger one golden spark burst per newly melded group
            sparkX: centerX,
            sparkZ: centerZ
          });
        });
      }
      this.prevMeldTileIds[seat] = new Set(melds.tiles.map(t => t.tile));

      if (player.riichi) side.add(this.riichiStick());
    });
    this.placeEffects();
    this.paint();
  }
  placeHit(seat, location) {
    const point = tablePoint(location);
    point.y += TILE_THICKNESS * location.scale / 2;
    this.impactPoint = toTable(seat, point);
  }
  paint() {
    if (this.disposed) return;
    clearTimeout(this.sheenTimer);
    if (this.frame !== null) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = null;
      const cast = this.cast.tick(now);
      for (const { seat, tile, base } of this.drawnTiles ?? []) {
        const phase = this.cast.actors.get(seat)?.puppet?.drawProgress?.() ?? 1;
        const { visible, pull } = drawMotion(phase);
        tile.visible = visible;
        tile.position.copy(base);
        tile.position.x += 0.39 * pull;
        tile.position.z -= 0.14 * pull;
      }
      if(Math.abs((this.rise??0)-cast.rise)>.001 || (!cast.rise && this.rise)){
        this.rise=cast.rise;
        this.frameCamera(this.host.clientWidth,this.host.clientHeight);
      }
      const roomDt = Math.max(0, (now - (this.lastRoomTick ?? now)) / 1000);
      this.lastRoomTick = now;
      const roomMoving = Boolean(this.room?.userData?.update?.(
        roomDt,
        matchMedia("(prefers-reduced-motion: reduce)").matches,
        cast.celebrating
      ));
      if (this.trip) {
        this.renderer.shadowMap.needsUpdate = true;
        const { tile, start: start2, end, scale, seat, age, handTracked, holdSec, flySec } = this.trip;
        if (handTracked) {
          // 3-Stage Natural Discard: (1) Lift tile UP off its actual standing-hand slot into her fingertips ->
          // (2) Guide tile over the standing wall with her wrist -> (3) Crisp downward wrist tap onto river!
          const d = this.cast.discardProgress(seat);
          const pickupSec = this.trip.pickupSec ?? 0.15;
          if (d >= 0 && d < holdSec) {
            const handWorld = this.cast.discardOrigin(seat);
            const localTip = (handWorld && tile.parent) ? tile.parent.worldToLocal(handWorld) : this.trip.releaseStart;
            const originPos = this.trip.rackOrigin;
            let rotX;
            if (d < pickupSec && originPos) {
              // Stage 1: Pluck vertically UP out of its standing slot FIRST (holding X locked over its own slot
              // until clear of neighboring standing tiles at wallTopY <= 0.88!), while leveling toward horizontal!
              const p1 = Math.max(0, d / pickupSec);
              const e1 = p1 * p1 * (3 - 2 * p1);
              const yEase = 1 - (1 - p1) ** 3.2;
              const xEase = p1 * p1 * p1 * p1;
              const targetPickY = Math.max(localTip.y, 1.34);
              tile.position.set(
                originPos.x + (localTip.x - originPos.x) * xEase,
                originPos.y + (targetPickY - originPos.y) * yEase + Math.sin(Math.PI * p1) * (this.trip.isTedashi ? 0.32 : 0.24),
                originPos.z + (localTip.z - originPos.z) * (p1 * p1 * p1) - Math.sin(Math.PI * p1) * 0.12
              );
              rotX = STANDING_TILT * (1.0 - 0.68 * yEase);
              tile.userData.body.rotation.z = 0.09 * e1;
              tile.scale.setScalar(scale * (1.0 + 0.08 * e1));
            } else {
              tile.position.copy(localTip);
              const hp = (d - pickupSec) / Math.max(0.05, holdSec - pickupSec);
              rotX = STANDING_TILT * (0.32 - 0.14 * hp);
              tile.userData.body.rotation.z = 0.09 * (1 - 0.7 * hp);
              tile.scale.setScalar(scale * 1.08);
            }
            // Standing-wall clearance guard: once the tile has lifted out of its slot (or shifted laterally),
            // guarantee its bottom surface clears all standing tiles whenever within |z - HAND_Z| < 0.74!
            if (originPos) {
              const lat = Math.min(1, Math.max(0, (Math.abs(tile.position.x - originPos.x) - 0.05) / 0.14));
              const emerge = Math.min(1, Math.max(0, (d - 0.03) / 0.06));
              const activeLift = Math.max(lat, emerge);
              const wallDist = Math.abs(tile.position.z - HAND_Z);
              const overWall = 1 - Math.min(1, Math.max(0, (wallDist - 0.42) / 0.34));
              const guard = activeLift * overWall;
              if (guard > 0) {
                tile.position.y = Math.max(tile.position.y, tile.position.y * (1 - guard) + Math.max(tile.position.y, 1.36) * guard);
              }
            }
            tile.userData.body.rotation.x = rotX;
            this.trip.releaseStart.copy(tile.position);
          } else if (d >= holdSec && d < holdSec + flySec) {
            // Stage 3: Smooth wrist-flick placement onto the river felt (with wall-crossing arc safeguard)!
            const t2 = Math.min(1, (d - holdSec) / flySec);
            const ease = 1 - (1 - t2) ** 2.3;
            tile.position.lerpVectors(this.trip.releaseStart, end, ease);
            tile.position.y += Math.sin(Math.PI * t2) * 0.20;
            const wallDist = Math.abs(tile.position.z - HAND_Z);
            if (wallDist < 0.56) {
              const overWall = 1 - Math.min(1, Math.max(0, (wallDist - 0.24) / 0.32));
              tile.position.y = Math.max(tile.position.y, 1.24 * overWall);
            }
            tile.userData.body.rotation.x = STANDING_TILT * 0.20 * (1 - ease);
            tile.userData.body.rotation.z = 0.03 * (1 - ease);
            tile.scale.setScalar(scale * (1.08 - 0.08 * ease));
          } else {
            tile.position.copy(end);
            tile.userData.body.rotation.x = 0;
            tile.userData.body.rotation.z = 0;
            tile.scale.setScalar(scale);
            this.trip = null;
          }
        } else {
          const t2 = Math.min(1, Math.max(0, (now - age) / DISCARD_DURATION));
          const ease = 1 - (1 - t2) ** 2.35;
          tile.position.lerpVectors(start2, end, ease);
          tile.position.y += Math.sin(Math.PI * t2) * 0.35;
          tile.userData.body.rotation.x = STANDING_TILT * (1 - ease);
          if (seat === 0) tile.scale.setScalar(scale * (1 + 0.31 * (1 - ease)));
          if (t2 === 1) this.trip = null;
        }
      }
      if (this.flipping.length) {
        this.renderer.shadowMap.needsUpdate = true;
        this.flipping = this.flipping.filter(({ tile, base, z, scale, at, duration }) => {
          const t = Math.min(1, Math.max(0, (now - at) / duration));
          const remaining = (1 - t) ** 2;
          const tilt = STANDING_TILT * remaining;
          tile.userData.body.rotation.x = tilt;
          tile.position.y = base + scale * (Math.sin(tilt) * TILE_LENGTH +
            (Math.cos(tilt) - 1) * TILE_THICKNESS) / 2;
          tile.position.z = z + 0.37 * remaining;
          return t < 1;
        });
      }
      if (this.meldSlides.length) {
        this.renderer.shadowMap.needsUpdate = true;
        this.meldSlides = this.meldSlides.filter(slide => {
          const t = Math.min(1, Math.max(0, (now - slide.started) / slide.duration));
          const ease = 1 - (1 - t) ** 2.6;
          slide.tile.position.lerpVectors(slide.start, slide.end, ease);
          slide.tile.position.y = slide.end.y + (1 - ease) * 0.12 + Math.sin(Math.PI * t) * 0.08;
          if (!slide.sparked && t >= 0.72) {
            slide.sparked = true;
            this.spawnMeldSpark(slide.seat, slide.sparkX, slide.sparkZ);
          }
          if (t >= 1) {
            slide.tile.position.copy(slide.end);
            return false;
          }
          return true;
        });
      }
      if (this.meldSparks.length) {
        this.meldSparks = this.meldSparks.filter(spark => {
          const t = Math.min(1, Math.max(0, (now - spark.started) / spark.duration));
          const scale = 0.55 + Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.5) * 2.45;
          spark.mesh.scale.setScalar(scale);
          spark.mesh.rotation.y += 0.03;
          spark.material.opacity = t < 0.22 ? t / 0.22 : Math.max(0, 1 - (t - 0.22) / 0.78);
          if (t >= 1) {
            spark.mesh.removeFromParent();
            spark.material.dispose();
            return false;
          }
          return true;
        });
      }
      if (this.handTucks.length) {
        this.renderer.shadowMap.needsUpdate = true;
        this.handTucks = this.handTucks.filter(tuck => {
          if (now < tuck.started) {
            tuck.tile.position.copy(tuck.start);
            return true;
          }
          const t = Math.min(1, (now - tuck.started) / tuck.duration);
          const ease = 1 - (1 - t) ** 2.4;
          tuck.tile.position.lerpVectors(tuck.start, tuck.end, ease);
          if (tuck.arcY) tuck.tile.position.y = tuck.end.y + Math.sin(Math.PI * t) * tuck.arcY;
          if (tuck.arcZ) tuck.tile.position.z = tuck.end.z + Math.sin(Math.PI * t) * tuck.arcZ;
          if (t >= 1) {
            tuck.tile.position.copy(tuck.end);
            return false;
          }
          return true;
        });
      }
      const nextSheen = this.hasDora ? this.updateDoraSheen() : 0;
      this.renderer.render(this.scene, this.camera);
      if (this.trip || this.flipping.length || this.meldSlides.length || this.meldSparks.length || this.handTucks.length || cast.animating || roomMoving) this.paint();
      else {
        const delay = Math.min(this.hasDora ? nextSheen : Infinity, cast.wake);
        if (Number.isFinite(delay)) this.sheenTimer = setTimeout(() => this.paint(), delay);
      }
    });
  }
  dispose() {
    this.disposed = true;
    this.resizeObserver.disconnect();
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    clearTimeout(this.sheenTimer);
    this.faceAtlas.removeEventListener("load", this.onAtlasLoad);
    this.cast.dispose();
    this.setModels(null);
    const geometries = new Set([
      this.backGeometry, this.ivoryGeometry, this.artGeometry, this.backArtGeometry, this.highlightGeometry,
      this.stickGeometry, this.collarGeometry, this.stickTopGeometry, this.stickMark, this.sparkGeometry
    ]);
    this.sparkTexture?.dispose();
    this.defaultBackArt?.dispose();
    const materials = new Set([
      this.ceramic, this.amber, this.highlight, this.edge, this.stickLacquer, this.stickTopMaterial, this.stickRed, this.sheenMaterial, this.backArt,
      ...Array.from(this.faces.values(), face => face.material)
    ]);
    this.scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => {
      material.map?.dispose();
      material.dispose();
    });
    if (this.clothMaterial.map !== this.originalCloth) this.originalCloth.dispose();
    if (this.clothMaterial.map !== this.scoreboardCloth) this.scoreboardCloth?.dispose();
    this.renderer.dispose();
    this.host.replaceChildren();
  }
}
