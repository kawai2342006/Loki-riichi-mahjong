import {
  BufferGeometry, Color, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial
} from "three";

// Height, half-width, front and back of the head. The cheek plane is broad
// and the jaw narrows gradually into a small chin.
const headSections = [
  [.005,.005,.064,-.04], [.047,.135,.228,-.196], [.103,.244,.312,-.30],
  [.19,.352,.377,-.36], [.31,.448,.418,-.419], [.46,.508,.451,-.454],
  [.62,.523,.444,-.447], [.77,.503,.402,-.403], [.91,.394,.304,-.313],
  [1.015,.18,.153,-.155], [1.046,.005,.006,-.006]
];
const smooth = MathUtils.smoothstep;
const clamp = MathUtils.clamp;

function sectionAt(height) {
  const upper = headSections.findIndex(row => row[0] >= height);
  if (upper <= 0) return headSections[upper === 0 ? 0 : headSections.length - 1].slice(1);
  const start = headSections[upper - 1], end = headSections[upper];
  const prev = headSections[Math.max(0, upper - 2)], next = headSections[Math.min(headSections.length - 1, upper + 1)];
  const step = end[0] - start[0], t = (height - start[0]) / step;
  const square = t * t, cube = square * t;
  return [1,2,3].map(i => {
    const a = step * (end[i] - prev[i]) / (end[0] - prev[0]);
    const b = step * (next[i] - start[i]) / (next[0] - start[0]);
    return (2 * cube - 3 * square + 1) * start[i] + (cube - 2 * square + t) * a +
      (-2 * cube + 3 * square) * end[i] + (cube - square) * b;
  });
}

function cheekDepth(x, y, cosine, front, back) {
  const nose = cosine > 0 ? .037 * Math.exp(-((x / .063) ** 2 + ((y - .413) / .059) ** 2)) : 0;
  const bend = cosine >= 0 ? cosine ** .72 : cosine;
  return (front + back) / 2 + (front - back) / 2 * bend + nose;
}

function surfaceZ(x, y) {
  const [width, front, back] = sectionAt(y);
  return cheekDepth(x, y, Math.sqrt(Math.max(0, 1 - (x / width) ** 2)), front, back);
}

export function hairEnvelope(y, angle, ease) {
  const [width, front, back] = sectionAt(y);
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const clearance = (.012 + Math.sin(Math.PI * (.17 + ease * .65)) * .050) * Math.min(1, ease * 18);
  return [(width + clearance) * sine, y, cheekDepth(width * sine,y,cosine,front,back) + clearance * .88 * cosine];
}

function paintMesh(name, material, xyz, indices, rgb) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  if (rgb) geometry.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  geometry.setIndex(indices);
  if (!material.isMeshBasicMaterial) geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}

function skinSurface(finish) {
  const positions = [], indices = [], colors = [];
  const rows = 44, around = 88;
  const rosy = new Color(0xf7a0b2), porcelain = new Color(0xffffff), dye = new Color();
  for (let row = 0; row <= rows; row++) {
    const y = MathUtils.lerp(.005, 1.046, row / rows);
    const [width, front, back] = sectionAt(y);
    for (let i = 0; i < around; i++) {
      const angle = 2 * Math.PI * i / around;
      const cosine = Math.cos(angle), x = width * Math.sin(angle);
      positions.push(x, y, cheekDepth(x, y, cosine, front, back));
      const warmth = Math.exp(-(((Math.abs(x)-.325)/.123) ** 2 + ((y-.369)/.079) ** 2));
      colors.push(...dye.copy(porcelain).lerp(rosy, warmth * .36 * Math.max(0, cosine)).toArray());
      if (row === 0) continue;
      const here = row * around + i, next = row * around + (i + 1) % around;
      indices.push(here - around, next - around, here, next - around, next, here);
    }
  }
  const material = finish.clone();
  material.name = "Face skin";
  material.vertexColors = true;
  return paintMesh("Sculpted face", material, positions, indices, colors);
}

// Tapered strokes live on the same surface as the painted features. There is
// no raised tube to catch an unwanted highlight as the avatar turns.
function line(parent, finish, sample, thickness, origin = [0,0,0], lift = .0046) {
  const xyz = [], indices = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const [x, y] = sample(t), [beforeX,beforeY] = sample(Math.max(0, t - .008));
    const [afterX,afterY] = sample(Math.min(1, t + .008));
    const dx = afterX - beforeX, dy = afterY - beforeY;
    const width = thickness(t) / Math.max(Math.hypot(dx, dy), .0001);
    for (const [xx,yy] of [[x + dy * width, y - dx * width], [x - dy * width, y + dx * width]]) {
      xyz.push(xx, yy, surfaceZ(origin[0] + xx, origin[1] + yy) - origin[2] + lift);
    }
    if (i !== 0) {
      const end = i * 2;
      indices.push(end - 2, end, end - 1, end - 1, end, end + 1);
    }
  }
  parent.add(paintMesh("Drawn facial line", finish, xyz, indices));
}

function ellipse(x, y, [cx, cy, rx, ry, tilt = 0]) {
  const dx = x - cx, dy = y - cy;
  return ((dx + dy * tilt) / rx) ** 2 + ((dy - dx * tilt) / ry) ** 2;
}

function gemPalette(finish, side) {
  const white = new Color(0xfff8fd), lidShadow = new Color(0xc4b6d4);
  const rim = finish.iris.color, lit = finish.irisLit.color, jewel = finish.irisAmber.color;
  const glint = new Color(0xfffaff), pupil = new Color(0x241b35), color = new Color(), iris = new Color();
  return (x,y) => {
    color.copy(white).lerp(lidShadow, smooth(y, .008, .098) * .63);
    const u = (x + side * .009) / .093, v = (y - .011) / .102;
    const radius = Math.hypot(u,v), hue = Math.atan2(v,u);
    const crown = smooth(-v, -.52, 1);
    iris.copy(rim).lerp(lit, .29 + crown * .71).lerp(jewel, smooth(-v, -.06, .92) * .81);
    const wavelength = Math.cos(hue * 12 + radius * 5) * .55 + Math.cos(hue * 7 - radius * 3) * .45;
    iris.lerp(jewel, Math.max(0, wavelength) * smooth(radius, .40, .89) * .36);
    iris.lerp(rim, smooth(radius, .82, 1) * .69);
    iris.lerp(pupil, 1 - smooth(Math.hypot(u / .44, (v - .15) / .59), .85, 1.03));
    color.lerp(iris, 1 - smooth(radius, .984, 1.043));
    const shine = clamp(Math.max(
      1 - smooth(ellipse(x,y, [-.034,.056,.029,.025,-.20]), .78, 1.10),
      1 - smooth(ellipse(x,y, [.048,-.036,.015,.011,.30]), .72, 1.18),
      .82 * (1 - smooth(ellipse(x,y, [-.065,.015,.009,.009]), .68, 1.20)),
      .65 * (1 - smooth(ellipse(x,y, [.025,-.055,.008,.007]), .60, 1.28))
    ), 0, 1);
    return color.lerp(glint, shine);
  };
}

function eye(head, finish, side, proportions, ink) {
  const origin = [side * .221,.537,0];
  origin[2] = surfaceZ(origin[0], origin[1]);
  const socket = new Group();
  socket.name = side < 0 ? "LeftEye" : "RightEye";
  socket.position.set(...origin);
  head.add(socket);
  const width = .171 * proportions[0], tall = proportions[1];
  const curve = t => Math.max(0, Math.sin(Math.PI * t)) ** .80;
  const tilt = t => (t - .5) * side * .026;
  const upper = t => .093 * tall * curve(t) + tilt(t);
  const lower = t => -.069 * tall * curve(t) + tilt(t);
  const columns = 68, rows = 38;
  const xyz = [], indices = [], rgb = [], colorAt = gemPalette(finish, side);
  for (let col = 0; col <= columns; col++) {
    const t = col / columns, x = width * (t * 2 - 1);
    for (let row = 0; row <= rows; row++) {
      const y = MathUtils.lerp(lower(t),upper(t),row/rows);
      xyz.push(x, y, surfaceZ(origin[0] + x, origin[1] + y) - origin[2] + .0038);
      rgb.push(...colorAt(x / proportions[0], y / tall).toArray());
      if (col === 0 || row === 0) continue;
      const i = col * (rows + 1) + row, previous = i - rows - 1;
      indices.push(previous - 1, i - 1, i, previous - 1, i, previous);
    }
  }
  const material = new MeshBasicMaterial({ name:"Painted gemstone iris", vertexColors:true });
  socket.add(paintMesh("Iris and sclera", material, xyz, indices, rgb));
  line(socket, ink, t => [width * (t * 2 - 1), upper(t) + .002],
    t => .0009 + .0089 * curve(t) + .0029 * Math.sin(Math.PI * t) * (side > 0 ? t : 1-t), origin, .0068);
  line(socket, ink, t => {
    const part = side > 0 ? .38 + t * .62 : t * .62;
    return [width * (part * 2 - 1), lower(part)];
  }, t => .0006 + .0023 * curve(t), origin, .0062);
  for (const shift of [.012,.034]) line(socket, ink, t => {
    const direction = side > 0 ? .89 - shift : .11 + shift;
    return [width * (direction * 2 - 1) + side * t * .043, upper(direction) + (.037 - shift * .20) * t];
  }, t => .0028 * (1 - t) + .0005, origin, .007);
  return socket;
}

export function sculptAnimeFace(head, finish, proportions) {
  head.add(skinSurface(finish.skin));
  const ink = new MeshBasicMaterial({ name:"Painted plum lineart", color:finish.ink.color });
  const brow = new MeshBasicMaterial({ name:"Painted brow", color:finish.hairShade.color.clone().lerp(finish.ink.color,.29) });
  const mouth = new MeshBasicMaterial({ name:"Painted lip line", color:finish.mouth.color });
  const lip = new MeshBasicMaterial({ name:"Painted lip tint", color:finish.skin.color.clone().lerp(finish.blushMark.color,.43) });
  const blush = new MeshBasicMaterial({ name:"Painted cheek strokes", color:finish.skin.color.clone().lerp(finish.blushMark.color,.33) });
  const eyes = [-1,1].map(side => {
    line(head,brow,t=>[side * (.10 + t * .245), .665 + .036 * Math.sin(t * Math.PI * .94) + .004 * t],
      t=>.0007 + .0063 * Math.sin(t * Math.PI));
    for (let i=0; i<3; i++) line(head,blush,t=>[
      side*(.300 + i*.026) + (t-.5)*.012, .374 - i*.005 + (t-.5)*.021
    ],t=>.0006 + .0014 * Math.sin(Math.PI*t));
    return eye(head, finish, side, proportions, ink);
  });
  line(head,lip,t=>[-.065 + t*.137,.283 + .018 * (2*t-1)**2], t=>.001 + .013 * Math.sin(t*Math.PI));
  line(head,mouth,t=>[-.076 + t*.156,.296 + .024 * (2*t-1)**2], t=>.0009 + .0034*Math.sin(t*Math.PI));
  line(head,lip,t=>[-.012 + t*.040,.387 + .010 * (2*t-1)**2],t=>.0006 + .0029*Math.sin(t*Math.PI));
  return eyes;
}
