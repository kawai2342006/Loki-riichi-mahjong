// Geometry tools for the songbird. Authoring coordinates match the supplied
// costume drawing (x=0 on centre seam, y down, z towards viewer), 1 mm/unit.
// Parts with the same finish and pivot share a single indexed vertex buffer.
import {
  BufferGeometry,
  Float32BufferAttribute,
  MeshBasicMaterial,
  Group,
  Mesh,
  Vector3,
  Color,
  DoubleSide,
} from "three";
export const pi = Math.PI,
  tau = pi * 2,
  { sin, cos, abs, sqrt, pow, exp } = Math;
export const clamp = (x) => Math.min(1, Math.max(0, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const bell = (x, w) => exp((-x * x) / (w * w));
export const soft = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
export const S = [-1, 1];
const colors = new Map();
export function rgb(c) {
  if (typeof c !== "number") return c;
  if (!colors.has(c)) colors.set(c, new Color(c).toArray());
  return colors.get(c);
}
export function tint(a, b, t) {
  const f = rgb(a),
    g = rgb(b);
  return [0, 1, 2].map((i) => mix(f[i], g[i], clamp(t)));
}
export function ramp(stops, x) {
  x = clamp(x) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return tint(stops[i], stops[i + 1], x - i);
}
// Non-uniform values, uniform knots, cubic end tangents from the adjacent span.
export function spline(points, t) {
  const end = points.length - 1,
    q = clamp(t) * end,
    i = Math.min(end - 1, Math.floor(q)),
    u = q - i;
  const a = points[Math.max(0, i - 1)],
    b = points[i],
    c = points[i + 1],
    d = points[Math.min(end, i + 2)];
  return b.map(
    (v, k) =>
      v + 0.5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + u * (3 * (v - c[k]) + d[k] - a[k]))),
  );
}
export function joint(parent, name, p) {
  const group = new Group();
  group.name = name;
  const [x, y, z] = parent?.originMM ?? [0, 0, 0];
  group.originMM = p;
  group.batches = new Map();
  group.position.set(p[0] - x, y - p[1], p[2] - z).multiplyScalar(0.001);
  parent?.add(group);
  return group;
}
export function grid(g, n, m, fn, finish = "Enamel", reverse = false) {
  const b = g.batches.get(finish) ?? { v: [], c: [], uv: [], i: [] };
  g.batches.set(finish, b);
  const [x, y, z] = g.originMM;
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const [u, v, w, col, uv] = fn(i / n, j / m);
      const a = b.v.length / 3;
      if (!Number.isFinite(u + v + w)) throw Error(g.name + " invalid coordinate");
      b.v.push(0.001 * (u - x), 0.001 * (y - v), 0.001 * (w - z));
      const C = rgb(col ?? 0xffffff);
      b.c.push(...C);
      if (uv) b.uv.push((432 + uv[0]) / 864, uv[1] / 1152);
      if (i < n && j < m) {
        const f = a + n + 1;
        if (reverse) b.i.push(a, a + 1, f, f, a + 1, f + 1);
        else b.i.push(a, f, a + 1, f, f + 1, a + 1);
      }
    }
}
export function finalize(g) {
  const cache = new Map();
  const groups = [];
  g.traverse((o) => {
    if (o.batches) groups.push(o);
  });
  for (const node of groups) {
    for (const [finish, b] of node.batches) {
      if (!cache.has(finish))
        cache.set(
          finish,
          new MeshBasicMaterial({ name: finish, vertexColors: true, side: DoubleSide, toneMapped: false }),
        );
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(b.v, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(b.c, 3));
      if (b.uv.length) geometry.setAttribute("uv", new Float32BufferAttribute(b.uv, 2));
      geometry.setIndex(b.i);
      geometry.computeVertexNormals();
      // Collapsed tips at the ends of hair locks and embroidery.
      const normal = geometry.getAttribute("normal");
      for (let i = 0; i < normal.count; i++)
        if (!(normal.getX(i) ** 2 + normal.getY(i) ** 2 + normal.getZ(i) ** 2 > 0.1)) normal.setXYZ(i, 0, 0, 1);
      const mesh = new Mesh(geometry, cache.get(finish));
      mesh.name = node.name + "_" + finish;
      node.add(mesh);
    }
    delete node.batches;
    delete node.originMM;
  }
  return g;
}
// Variable elliptical cross sections, rotated about the local tangent.
// Centreline rows contain x, y, z, half-width, half-depth and optional twist.
export function sweep(
  g,
  points,
  shade,
  finish = "Enamel",
  n = 10,
  m = (points.length - 1) * 5,
  axis = [0, 0, 1],
) {
  let C, U, V;
  points = points.map(([x, y, z, w, h = w, twist = 0]) => [x, y, z, w, h, twist]);
  grid(
    g,
    n,
    m,
    (u, t) => {
      if (u === 0) {
        C = spline(points, t);
        const A = spline(points, t - 0.0001),
          B = spline(points, t + 0.0001);
        const T = new Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize();
        U = new Vector3().crossVectors(T, new Vector3(...axis));
        if (U.length() < 0.001) U.crossVectors(T, new Vector3(1, 0, 0));
        U.normalize().applyAxisAngle(T, C[5] ?? 0);
        V = new Vector3().crossVectors(U, T).normalize();
      }
      const s = sin(tau * u),
        c = cos(tau * u),
        w = Math.max(0.01, C[3]) * s,
        h = Math.max(0.01, C[4] ?? C[3]) * c;
      const p = [C[0] + U.x * w + V.x * h, C[1] + U.y * w + V.y * h, C[2] + U.z * w + V.z * h];
      return [...p, typeof shade === "function" ? shade(s, c, t, p, u) : shade];
    },
    finish,
  );
}
export function stroke(g, p, col, w = 0.9, n = 5, m) {
  sweep(
    g,
    p.map(([x, y, z, r]) => [x, y, z, r ?? w]),
    col,
    "Ink",
    n,
    m ?? (p.length - 1) * 4,
  );
}
export function lathe(g, profile, shade, finish, n = 32, m = (profile.length - 1) * 4, warp = null) {
  let row;
  grid(
    g,
    n,
    m,
    (u, v) => {
      if (u === 0) row = spline(profile, v);
      const [y, w, d, z = 0, x = 0] = row,
        a = tau * u,
        c = cos(a),
        s = sin(a);
      const p = [x + w * s, y, z + d * c];
      warp?.(p, a, v);
      return [...p, typeof shade === "function" ? shade(s, c, v, p, a) : shade];
    },
    finish,
  );
}
export const gold = (s, c) =>
  ramp([0x88532c, 0xf9ce83, 0xfff8dd, 0xd39751, 0xffdf99, 0x965932], 0.5 + 0.36 * s - 0.08 * c);
export const pearl = (s, c, t) => tint(0x867697, 0xfff9ff, 0.28 + 0.5 * c + 0.28 * cos(t * pi) - s * 0.23);
export const skin = (s, c, t) => tint(0xe69f9c, 0xffeadb, 0.26 + 0.71 * abs(c) - 0.16 * s + 0.05 * sin(t * pi));
export const blueSilk = (s, c, t) =>
  tint(0x282249, 0x9886cd, 0.14 + 0.53 * abs(c) - 0.19 * s + 0.17 * sin(t * 12));
export const silver = (s, c) => ramp([0x766993, 0xf1efff, 0xffffff, 0xa6a7d2, 0xf8feff], s * 0.5 + 0.5);
export function bead(g, x, y, z, r, col = pearl, finish = "Pearls", n = 8, h = r) {
  grid(
    g,
    n,
    Math.max(4, n >> 1),
    (u, t) => {
      const s = sin(tau * u) * sin(t * pi),
        c = cos(tau * u) * sin(t * pi);
      return [x + r * s, y - h * cos(t * pi), z + r * c, typeof col === "function" ? col(s, c, t) : col];
    },
    finish,
  );
}
export function star(g, x, y, z, r, n = 4, ratio = 0.4, mat = 0xffefb4, h = r) {
  grid(
    g,
    n * 2,
    2,
    (u, t) => {
      const a = tau * u,
        f = Math.round(u * 2 * n) % 2 ? ratio : 1;
      return [x + r * sin(a) * t * f, y - h * cos(a) * t * f, z + r * 0.19 * (1 - t), tint(mat, 0xffffff, 1 - t)];
    },
    "Stars",
  );
}
export function crescent(g, x, y, z, r, angle = 0) {
  grid(
    g,
    10,
    52,
    (u, t) => {
      const a = (0.25 + 1.5 * t) * pi,
        b = (-0.5 + t) * pi * 1.07;
      const p = mix(cos(a), 0.79 - 0.79 * cos(b), 0.5 + 0.5 * sin(tau * u));
      const q = mix(sin(a), -0.71 * sin(b), 0.5 + 0.5 * sin(tau * u));
      return [
        x + r * (p * cos(angle) - q * sin(angle)),
        y + r * (p * sin(angle) + q * cos(angle)),
        z + r * 0.13 * cos(tau * u) * sin(t * pi),
        gold(sin(tau * u), cos(tau * u)),
      ];
    },
    "Filigree",
  );
}
