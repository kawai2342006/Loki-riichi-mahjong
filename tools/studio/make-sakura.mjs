import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  AnimationClip, BufferGeometry, CatmullRomCurve3, Euler, Float32BufferAttribute,
  Group, Mesh, MeshStandardMaterial, Quaternion, QuaternionKeyframeTrack, SphereGeometry,
  TubeGeometry, Vector3, VectorKeyframeTrack
} from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { parlorDesigns, parlorTorsoLift } from "./parlor-designs.mjs";
import { hairEnvelope, sculptAnimeFace } from "./anime-face.mjs";

// The exporter uses the browser FileReader API to assemble the binary container.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};

function material(name, color, roughness = 0.66, metalness = 0) {
  return new MeshStandardMaterial({ name, color, roughness, metalness });
}

async function buildCharacter(name, design) {
  const mat = {
    skin: material("Apricot skin", 0xffe1d4, 0.67),
    ear: material("Petal pink", 0xf1b3ad),
    blush: material("Peach blush", 0xf5a08d),
    blushMark: material("Peony blush marks", 0xde756e),
    hair: material("Black cherry hair", 0x513649, 0.72),
    hairLit: material("Mulberry locks", 0x69506a, 0.72),
    hairShade: material("Plum shadows", 0x463346, 0.79),
    hairDetail: material("Rosewood highlights", 0x9c6f8c, 0.82),
    ink: material("Lash ink", 0x463143),
    iris: material("Wine iris rim", 0x58263e, 0.41),
    irisLit: material("Pomegranate iris", 0xc76c9e, 0.43),
    irisAmber: material("Rose quartz reflection", 0xffbcba, 0.53),
    mouth: material("Carmine smile", 0x763044),
    kimono: material("Azalea silk", 0xde8ca5, 0.85),
    drape: material("Dark rose silk", 0xb06989, 0.85),
    seam: material("Raspberry embroidery", 0x702642),
    obi: material("Blue spruce woven obi", 0x23615c),
    sash: material("Jade obijime", 0x45927d),
    cream: material("Cream silk trim", 0xffe3c3),
    rose: material("Sakuragai enamel", 0xe887a0),
    petal: material("Sakura petal", 0xf8b8bd),
    gold: material("Brushed champagne gold", 0xd6a358, 0.43, 0.28),
    leather: material("Plum lacquer sandal", 0x42283b, 0.55)
  };

  for (const [part, color] of Object.entries(design?.palette ?? {})) mat[part].color.setHex(color);
  const unitBall = new SphereGeometry(1, 18, 12);
  const vector = coordinates => new Vector3(...coordinates);
  function group(parent, name, location = [0, 0, 0]) {
    const node = new Group();
    node.name = name;
    node.position.set(...location);
    parent?.add(node);
    return node;
  }

  function ball(parent, finish, location, radii, roll = 0) {
    const node = new Mesh(unitBall, finish);
    node.position.set(...location);
    node.scale.set(...radii);
    node.rotation.z = roll;
    parent.add(node);
    return node;
  }

  function cord(parent, finish, points, radius, segments = 24) {
    const curve = new CatmullRomCurve3(points.map(vector));
    const node = new Mesh(new TubeGeometry(curve, segments, radius, 7, false), finish);
    parent.add(node);
    return node;
  }

  function collarPanel(parent, finish, points, width) {
    const spine = new CatmullRomCurve3(points.map(vector));
    const positions = [], indices = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28, point = spine.getPoint(t), direction = spine.getTangent(t);
      const across = new Vector3(direction.y, -direction.x, 0).normalize();
      const breadth = width * (.72 + .28 * Math.sin(t * Math.PI));
      positions.push(...point.clone().addScaledVector(across, -breadth).toArray());
      positions.push(...point.clone().addScaledVector(across, breadth).toArray());
      if (i) indices.push(i*2-2, i*2-1, i*2, i*2-1, i*2+1, i*2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    parent.add(new Mesh(geometry, finish));
  }

  // Rounded garment panels and swept hair both use smooth, closed rings.
  function ringSurface(parent, finish, rows, vertexAt, sides = 40, pigmentAt) {
    const vertices = [], indices = [], pigment = [];
    rows.forEach((row, r) => {
      for (let j = 0; j < sides; j++) {
        const angle = 2 * Math.PI * j / sides;
        vertices.push(...vertexAt(row, angle));
        if (pigmentAt) pigment.push(...pigmentAt(row, angle));
        if (r === 0) continue;
        const here = sides * r + j;
        const next = sides * r + (j + 1) % sides;
        indices.push(here - sides, next - sides, here, next - sides, next, here);
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    if (pigmentAt) geometry.setAttribute("color", new Float32BufferAttribute(pigment, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const node = new Mesh(geometry, finish);
    parent.add(node);
    return node;
  }

  function garment(parent, finish, rows, folds = 0) {
    return ringSurface(parent, finish, rows, ([y, w, d, z = 0], angle) => {
      const pleat = 1 + folds * Math.cos(7 * angle + 0.4 * y);
      return [w * pleat * Math.sin(angle), y, z + d * pleat * Math.cos(angle)];
    });
  }

  function flower(parent, location, size, colors, turn = 0) {
    const [petals, middle] = colors;
    for (let i = 0; i < 5; i++) {
      const angle = turn + (2 * Math.PI * i) / 5;
      ball(parent, petals, [location[0] - Math.sin(angle) * size * 0.61,
        location[1] + Math.cos(angle) * size * 0.61, location[2]],
        [size * 0.43, size * 0.61, size * 0.29], angle);
    }
    ball(parent, middle, [location[0], location[1], location[2] + size * 0.21],
      [size * 0.34, size * 0.34, size * 0.2]);
  }

  const root = group(null, name[0].toUpperCase() + name.slice(1));
  const costume = group(root, "Kimono");
  // In the seated models the skirt follows the thighs and then falls toward
  // the ankles below the table. The standing Sakura model uses the same cloth.
  const skirtDepth = y => design ? Math.max(0, Math.min(.54, 1.11 - y * 1.24)) : 0;
  const skirtRows = rows => rows.map(([y, width, depth]) => [y, width, depth, skirtDepth(y)]);
  const onSkirt = ([x,y,z]) => [x,y,z + skirtDepth(y)];
  for (const x of [-0.17, 0.17]) {
    ball(costume, mat.leather, onSkirt([x, 0.083, 0.068]), [0.146, 0.078, 0.224]);
    ball(costume, mat.cream, onSkirt([x, 0.155, 0.078]), [0.134, 0.105, 0.196]);
    cord(costume, mat.obi, [[x - 0.107, 0.199, 0.111], [x - 0.035, 0.24, 0.165],
      [x + 0.013, 0.228, 0.216], [x + 0.093, 0.191, 0.122]].map(onSkirt), 0.02, 14);
  }
  garment(costume, mat.drape, skirtRows([[0.202, 0.01, 0.01], [0.22, 0.373, 0.244], [0.25, 0.41, 0.265],
    [0.37, 0.416, 0.264], [0.64, 0.365, 0.24], [0.91, 0.32, 0.21], [1.06, 0.306, 0.2]]), 0.034);
  garment(costume, mat.kimono, skirtRows([[0.29, 0.417, 0.267], [0.338, 0.42, 0.27], [0.45, 0.403, 0.258],
    [0.72, 0.367, 0.245], [0.98, 0.317, 0.218], [1.1, 0.3, 0.205]]), 0.03);
  garment(costume, mat.gold, skirtRows([[0.282, 0.415, 0.269], [0.291, 0.422, 0.273], [0.305, 0.419, 0.272]]), 0.031);
  garment(costume, mat.kimono, [[0.98, 0.294, 0.196], [1.12, 0.319, 0.213], [1.27, 0.335, 0.218],
    [1.47, 0.352, 0.21], [1.58, 0.315, 0.2], [1.665, 0.188, 0.157], [1.68, 0.01, 0.01]]);
  const hem = [[-0.024, 0.284, 0.28], [0.029, 0.53, 0.267], [0.116, 0.79, 0.23], [0.178, 1.07, 0.185]];
  cord(costume, mat.seam, hem.map(onSkirt), 0.011);
  flower(costume, onSkirt([-0.22, 0.5, 0.223]), 0.057, [mat.petal, mat.gold], 0.22);
  flower(costume, onSkirt([-0.13, 0.65, 0.245]), 0.037, [mat.rose, mat.cream], 0.78);
  flower(costume, onSkirt([-0.27, 0.38, 0.204]), 0.026, [mat.cream, mat.rose]);
  flower(costume, onSkirt([0.242, 0.72, 0.19]), 0.036, [mat.rose, mat.gold], 0.3);

  garment(costume, mat.obi, [[1.008, 0.308, 0.213], [1.029, 0.328, 0.229], [1.232, 0.345, 0.234],
    [1.253, 0.329, 0.222]]);
  garment(costume, mat.gold, [[1.034, 0.331, 0.232], [1.05, 0.332, 0.233]]);
  garment(costume, mat.gold, [[1.225, 0.347, 0.237], [1.24, 0.344, 0.235]]);
  garment(costume, mat.sash, [[1.12, 0.344, 0.237], [1.158, 0.347, 0.241]]);
  for (const side of [-1, 1]) {
    ball(costume, mat.obi, [side * 0.156, 1.194, -0.218], [0.211, 0.123, 0.131], side * 0.53);
    cord(costume, mat.gold, [[side * 0.019, 1.146, 0.248], [side * 0.118, 1.102, 0.229],
      [side * 0.18, 1.045, 0.204]], 0.012, 13);
  }
  ball(costume, mat.gold, [0, 1.132, 0.248], [0.104, 0.058, 0.034]);
  flower(costume, [0, 1.135, 0.287], 0.041, [mat.cream, mat.rose]);

  const collar = [[-.158,1.655,.141],[-.099,1.537,.209],[.019,1.385,.226],[.169,1.249,.214]];
  collarPanel(costume, mat.cream, collar, .048);
  const outerLap = [[.173,1.657,.150],[.108,1.548,.219],[-.024,1.422,.251],[-.174,1.250,.225]];
  collarPanel(costume, mat.drape, outerLap, .069);
  collarPanel(costume, mat.cream, [[.132,1.662,.156],[.081,1.546,.225],
    [-.053,1.425,.256],[-.196,1.253,.225]], .023);
  cord(costume, mat.gold, [[.211,1.643,.151],[.145,1.529,.225],
    [.012,1.401,.249],[-.141,1.243,.225]], .0046);
  ball(costume, mat.skin, [0, 1.687, 0.027], [0.111, 0.135, 0.107]);

  // Reuse the existing Sculta tile body for the tiny obi charm.
  const tileBinary = await readFile(new URL("../../assets/studio/models/live-scoreboard/tile.glb", import.meta.url));
  const tile = await new GLTFLoader().parseAsync(Uint8Array.from(tileBinary).buffer, "");
  const charm = group(costume, "ScultaTileCharm", [0.19, 0.981, 0.215]);
  charm.rotation.set(0.04, -0.25, -0.22);
  tile.scene.scale.setScalar(0.224);
  charm.add(tile.scene);
  cord(costume, mat.gold, [[0.136, 1.115, 0.239], [0.183, 1.088, 0.233], [0.214, 1.058, 0.218]], 0.01, 14);
  flower(charm, [0, 0, 0.033], 0.034, [mat.rose, mat.gold], 0.18);

  function makeArm(side, label) {
    const shoulder = group(root, label + "Shoulder", [side * 0.296, 1.517, 0.018]);
    shoulder.rotation.z = side * 0.264;
    garment(shoulder, mat.kimono, [[-0.349, 0.118, 0.104], [-0.24, 0.174, 0.133],
      [-0.09, 0.162, 0.142], [0.063, 0.131, 0.126], [0.118, 0.009, 0.009]]);
    const elbow = group(shoulder, label + "Elbow", [0, -0.307, 0]);
    garment(elbow, mat.drape, [[-0.349, 0.005, 0.005], [-0.327, 0.133, 0.129],
      [-0.292, 0.178, 0.154], [-0.199, 0.173, 0.148], [-0.086, 0.144, 0.141], [0.084, 0.123, 0.111]]);
    garment(elbow, mat.kimono, [[-0.292, 0.182, 0.16], [-0.225, 0.176, 0.155],
      [-0.087, 0.15, 0.145], [0.071, 0.127, 0.115]]);
    garment(elbow, mat.cream, [[-0.315, 0.146, 0.14], [-0.303, 0.169, 0.154], [-0.291, 0.18, 0.161]]);
    flower(elbow, [side * 0.041, -0.18, 0.149], 0.041, [mat.petal, mat.gold], -0.31);
    flower(elbow, [side * -0.067, -0.22, 0.141], 0.024, [mat.cream, mat.rose], 0.52);

    const wrist = group(elbow, label + "Wrist", [side * 0.009, -0.302, 0.025]);
    ball(wrist, mat.skin, [0, -0.055, 0.013], [0.085, 0.096, 0.057]);
    ball(wrist, mat.skin, [-side * 0.013, -0.125, 0.012], [0.075, 0.047, 0.045], side * 0.057);
    ball(wrist, mat.skin, [side * 0.064, -0.107, 0.042], [0.032, 0.07, 0.032], side * 0.46);
    for (const [x, len] of [[-0.055, 0.143], [-0.023, 0.162], [0.011, 0.163], [0.04, 0.146]]) {
      ball(wrist, mat.skin, [side * x, -len, 0.009], [0.024, len * 0.36, 0.035], -side * x * 2.6);
    }
    cord(wrist, mat.blush, [[-0.037,-0.111,0.054], [0,-0.087,0.069], [0.034,-0.083,0.065]], 0.0035, 10);
    return { shoulder, elbow, wrist };
  }

  const leftArm = makeArm(-1, "Rest");
  const arm = makeArm(1, "Wave");

  const head = group(root, "Head", [0, 1.763, 0]);
  const eyes = sculptAnimeFace(head, mat, design?.eyeScale ?? [1,1,1]);
  const hairFinishes = new Map();
  function paintHair(finish) {
    if (!hairFinishes.has(finish)) {
      const painted = finish.clone();
      painted.vertexColors = true;
      hairFinishes.set(finish, painted);
    }
    return hairFinishes.get(finish);
  }
  function hairPigment(along, around) {
    const window = Math.max(0, Math.cos(around - .36));
    const band = Math.exp(-(((along - .40 - .043 * Math.sin(around * 2)) / .13) ** 2));
    const wash = Math.min(1, .74 + .18 * window + band * window * .12);
    return [wash, wash * (1 - .02 * (1 - along)), Math.min(1, wash + .026 * along)];
  }

  // The cap hugs the head and follows an asymmetric, lower hairline at the back.
  const style = design?.hair;
  const hairline = Array.from({ length: 41 }, (_, i) => 1 - i / 40);
  const crown = ringSurface(head, paintHair(mat.hair), hairline, (t, angle) => {
    const forward = Math.max(0, Math.cos(angle));
    const nape = style === "tousled" ? 2.39 : style === "swept" ? 2.51 : 2.65;
    const maxAngle = nape - (nape - 1.158) * forward ** 2.6 + 0.055 * Math.sin(angle) * forward;
    const arc = 0.004 + t * maxAngle;
    return hairEnvelope(.493 + Math.cos(arc) * .565, angle, t);
  }, 72, hairPigment);
  crown.name = "Hair silhouette";

  function lock(finish, path, crossSections) {
    const curve = new CatmullRomCurve3(path.map(vector));
    const rows = Array.from({ length: 30 }, (_, i) => 1 - i / 29);
    ringSurface(head, paintHair(finish), rows, (t, angle) => {
      const sample = t * (crossSections.length - 1);
      const key = Math.min(Math.floor(sample), crossSections.length - 2);
      const blend = sample - key;
      const [width, depth] = crossSections[key].map((v, i) =>
        v + (crossSections[key + 1][i] - v) * blend);
      const center = curve.getPoint(t);
      const axial = curve.getTangent(t);
      const side = new Vector3(-axial.y, axial.x, 0).normalize();
      return center.addScaledVector(side, width * Math.sin(angle))
        .addScaledVector(new Vector3(0, 0, 1), depth * Math.cos(angle)).toArray();
    }, 28, hairPigment);
  }

  // The sweep is made from curved, tapered solids, with individual sculpted ends.
  lock(mat.hairLit, [[.14,1.046,.108],[-.034,1.024,.269],[-.215,.933,.372],
    [-.366,.782,.392],[-.488,.592,.269]],
  [[.012,.009],[.110,.040],[.124,.055],[.096,.038],[.002,.003]]);
  lock(mat.hair, [[.139,1.042,.17],[.083,.990,.323],[.004,.905,.422],
    [-.102,.777,.468],[-.214,.670,.411]],
  [[.010,.009],[.103,.041],[.116,.051],[.087,.042],[.003,.003]]);
  lock(mat.hairLit, [[.207,1.049,.112],[.272,.989,.256],[.325,.899,.367],
    [.366,.787,.385],[.438,.646,.324]],
  [[.013,.010],[.108,.045],[.096,.056],[.068,.035],[.002,.003]]);
  lock(mat.hair, [[.117,1.037,.170],[.150,.984,.325],[.198,.874,.430],
    [.208,.760,.444],[.274,.687,.403]],
  [[.007,.009],[.079,.033],[.077,.046],[.053,.033],[.002,.003]]);
  for (const side of [-1, 1]) {
    ball(head, mat.skin, [side * 0.492, 0.418, 0.012], [0.086,0.126,0.078]);
    ball(head, mat.ear, [side * 0.535, 0.417, 0.065], [0.04,0.066,0.018]);
    const tip = style === "tousled" ? [side * 0.513, 0.443, 0.173] :
      style === "swept" ? [side * 0.477, 0.304, 0.162] : [side * 0.421,0.13,0.121];
    const frontLock = [[side * 0.388,0.918,0.05], [side * 0.519,0.71,0.122],
      [side * 0.551, style === "tousled" ? 0.58 : 0.415, 0.148]];
    if (style !== "tousled" && style !== "swept") frontLock.push([side * 0.496,0.191,0.149]);
    frontLock.push(tip);
    lock(side < 0 ? mat.hair : mat.hairLit, frontLock,
    [[0.015,0.011],[0.111,0.115],[0.103,0.113],[0.073,0.093],[0.005,0.005]]);
    const backLock = [[side * 0.457,0.806,-0.148], [side * 0.57,0.585,-0.129]];
    if (design) backLock.push([side * 0.591,0.366,-0.131], [side * 0.47, style === "long" ? -0.16 : tip[1] - 0.08, -0.115]);
    else backLock.push([side * 0.596,0.344,-0.122], [side * 0.53,0.103,-0.12], [side * 0.473,0.063,-0.108]);
    lock(mat.hairShade, backLock,
    [[0.018,0.012],[0.087,0.11],[0.098,0.108],[0.071,0.078],[0.004,0.004]]);
  }
  const strand = [[0.013,0.014],[0.075,0.056],[0.094,0.065],[0.062,0.039],[0.004,0.004]];
  if (style === "tousled") {
    const wisp = [[.009,.009],[.060,.031],[.074,.036],[.044,.025],[.002,.002]];
    lock(mat.hairLit, [[-.073,1.011,.109],[-.220,1.028,.177],[-.358,.981,.241],[-.451,.914,.267]], wisp);
    lock(mat.hair, [[.004,1.028,-.039],[.113,1.078,.007],[.231,1.071,.066],[.312,1.029,.081]], wisp);
    lock(mat.hairLit, [[.232,.977,.12],[.373,.947,.213],[.482,.876,.237],[.551,.814,.192]], wisp);
    lock(mat.hairDetail, [[.186,1.017,.237],[.114,.977,.347],[.044,.895,.418],[-.047,.801,.460]], wisp);
  } else if (style === "long") {
    ball(head, mat.hairShade, [0.046,0.216,-0.26], [0.527,0.589,0.241]);
    lock(mat.hairLit, [[0.43,0.703,-0.105],[0.575,0.35,0.014],[0.56,-0.027,0.16],
      [0.411,-0.364,0.15],[0.29,-0.418,0.12]], [[0.034,0.035],[0.15,0.109],[0.161,0.107],[0.119,0.082],[0.006,0.006]]);
    lock(mat.hair, [[-0.404,0.759,0.022],[-0.518,0.4,0.142],[-0.478,0.04,0.173],[-0.375,-0.143,0.126]], strand);
  } else if (style === "swept") {
    lock(mat.hairLit, [[0.155,1.028,0.121],[-0.004,1.006,0.332],[-0.203,0.835,0.448],[-0.274,0.69,0.35]], strand);
    lock(mat.hairShade, [[0.383,0.884,-0.12],[0.547,0.873,-0.23],[0.644,0.67,-0.256],[0.611,0.55,-0.254]], strand);
    lock(mat.hairLit, [[-.067,1.010,-.09],[-.17,1.067,-.059],[-.285,1.047,-.011],[-.351,.983,.065]], strand);
  }

  const ornament = group(head, design ? "HairOrnament" : "BlossomClip", style === "long" ? [0.441,0.784,0.338] : [-0.469,0.779,0.338]);
  ornament.rotation.set(-0.21, style === "long" ? 0.46 : -0.46, -0.28);
  if (style === "tousled") {
    for (const y of [0, 0.06]) ball(ornament, mat.gold, [0.055,y,0], [0.126,0.013,0.014], 0.44);
  } else if (style === "swept") {
    ball(ornament, mat.gold, [0,0,0], [0.065,0.117,0.016], -0.76);
    ball(ornament, mat.sash, [0,0,0.016], [0.05,0.095,0.014], -0.76);
    cord(ornament, mat.cream, [[-0.054,-0.058,0.02],[0,0,0.034],[0.052,0.061,0.02]], 0.005, 12);
  } else {
    ball(ornament, mat.gold, [0.035, 0.012, -0.023], [0.162, 0.026, 0.017], 0.44);
    flower(ornament, [0, 0, 0], 0.116, [mat.petal, mat.gold], 0.12);
    flower(ornament, [0.126, 0.071, 0.008], 0.053, [mat.cream, mat.rose], 0.86);
    for (const [x, y] of [[-0.044,-0.161], [0.034,-0.201]]) {
      cord(ornament, mat.gold, [[x, -0.044, 0.012], [x + 0.006, y + 0.048, 0.022], [x, y, 0.03]], 0.007, 12);
      ball(ornament, mat.rose, [x, y - 0.014, 0.03], [0.019, 0.028, 0.016]);
    }
  }

  const blinkTimes = [0, 0.068, 0.12, 0.169, 0.27];
  const eyeScale = [1, 0.48, 0.045, 0.27, 1].flatMap(y => [1, y, 1]);
  const blink = new AnimationClip("Blink", -1, eyes.map(eye =>
    new VectorKeyframeTrack(`${eye.name}.scale`, blinkTimes, eyeScale)));

  const waveTimes = [0, 0.28, 0.61, 0.87, 1.13, 1.39, 1.65, 1.92, 2.32, 2.5];
  function turn(node, rotations) {
    const keys = rotations.flatMap(values => new Quaternion().setFromEuler(new Euler(...values)).toArray());
    return new QuaternionKeyframeTrack(`${node.name}.quaternion`, waveTimes, keys);
  }
  const wave = new AnimationClip("Wave", -1, [
    turn(arm.shoulder, [[0,0,0.264],[-0.2,-0.09,0.59],[-0.3,-0.1,1.82],[-0.33,-0.11,1.84],
      [-0.26,-0.07,1.84],[-0.33,-0.1,1.82],[-0.27,-0.08,1.84],[-0.28,-0.08,1.66],[-0.15,-0.04,0.53],[0,0,0.264]]),
    turn(arm.elbow, [[0,0,0],[-0.27,0,0.33],[-0.24,0.04,0.91],[-0.19,0.04,0.83],
      [-0.25,0.05,0.96],[-0.19,0.03,0.83],[-0.25,0.04,0.96],[-0.23,0.02,0.84],[-0.19,0,0.2],[0,0,0]]),
    turn(arm.wrist, [[0,0,0],[0,-0.12,0.02],[0,-0.32,0.28],[0,-0.31,-0.45],
      [0,-0.29,0.29],[0,-0.31,-0.44],[0,-0.27,0.28],[0,-0.16,-0.14],[0,-0.07,0.04],[0,0,0]]),
    turn(head, [[0,0,0],[0.015,0,0.012],[-0.024,0.03,0.112],[-0.033,0.027,0.109],
      [-0.029,0.023,0.107],[-0.04,0.026,0.108],[-0.032,0.021,0.105],[-0.015,0.02,0.084],[0,0,0.015],[0,0,0]])
  ]);

  // Combine static details of the same material within each part. The hierarchy
  // between animated parts remains intact, and the browser draws fewer meshes.
  function batchDetails(node) {
    if (node === charm) return;
    const byMaterial = new Map();
    for (const child of [...node.children]) {
      if (!child.isMesh) {
        batchDetails(child);
        continue;
      }
      const meshes = byMaterial.get(child.material) ?? [];
      meshes.push(child);
      byMaterial.set(child.material, meshes);
    }
    for (const [finish, meshes] of byMaterial) {
      if (meshes.length < 2) continue;
      const parts = meshes.map(mesh => {
        mesh.updateMatrix();
        const geometry = new BufferGeometry();
        geometry.setAttribute("position", mesh.geometry.attributes.position.clone());
        const normal = mesh.geometry.attributes.normal;
        if (normal) geometry.setAttribute("normal", normal.clone());
        const color = mesh.geometry.attributes.color;
        if (color) geometry.setAttribute("color", color.clone());
        geometry.setIndex(mesh.geometry.index.clone());
        return geometry.applyMatrix4(mesh.matrix);
      });
      node.remove(...meshes);
      node.add(new Mesh(mergeGeometries(parts), finish));
    }
  }

  const lift = design ? parlorTorsoLift : .35;
  costume.scale.y = (1.517 + lift) / 1.517;
  head.position.y += lift;
  head.scale.set(design?.faceWidth ?? .717, design ? .75 : .82, design ? .78 : .86);
  for (const joints of [leftArm, arm]) {
    joints.shoulder.position.y += lift;
    joints.shoulder.position.x *= 1.09;
  }
  batchDetails(root);
  const binary = await new GLTFExporter().parseAsync(root, { binary: true, animations: [blink, wave] });
  const folder = design ? "parlor" : "sakura";
  const output = new URL(`../../assets/studio/models/${folder}/`, import.meta.url);
  await mkdir(output, { recursive: true });
  await writeFile(new URL(name + ".glb", output), Buffer.from(binary));
}

const cast = process.argv.includes("--cast") ? Object.entries(parlorDesigns) : [["sakura", null]];
for (const [name, design] of cast) await buildCharacter(name, design);
