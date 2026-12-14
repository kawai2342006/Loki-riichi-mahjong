import {
  S,
  pi,
  tau,
  sin,
  cos,
  abs,
  pow,
  sqrt,
  clamp,
  soft,
  mix,
  bell,
  tint,
  ramp,
  spline,
  joint,
  grid,
  stroke,
  sweep,
  lathe,
  gold,
  silver,
  bead,
  star,
  crescent,
  blueSilk,
  skin,
} from "./sculpt.mjs";
const white = (s, c, v, p, a) =>
  tint(0x9999c8, 0xfffcff, 0.56 + 0.23 * c - 0.13 * s + 0.11 * cos(a * 6) + 0.1 * sin(v * 5));
const embroidery = (s, c) => tint(0xa76e44, 0xffe6a4, 0.4 + 0.39 * c - 0.18 * s);
function ribbon(g, x, y, z, size) {
  for (const side of S) {
    const pt = (dx, dy, dz, w, h) => [x + side * dx * size, y + dy * size, z + dz * size, w * size, h * size];
    sweep(
      g,
      [pt(3, 2, 0, 6, 6), pt(25, 4, 3, 13, 7), pt(43, 7, 4, 14, 6), pt(47, 6, 3, 1, 2)],
      blueSilk,
      "Velvet",
      16,
      18,
    );
    sweep(
      g,
      [pt(5, 1, -1, 3, 2), pt(14, 30, 2, 9, 3), pt(29, 70, 14, 11, 3), pt(31, 76, 16, 10, 3)],
      blueSilk,
      "Velvet",
      12,
      18,
    );
    stroke(g, [pt(11, 6, 6, 1, 1), pt(24, 2, 11, 1, 1), pt(41, 1, 10, 0.2, 1)], 0x473666);
  }
  bead(g, x, y, z + 9, 12 * size, gold, "Filigree", 14);
  bead(g, x, y, z + 12, 10 * size, blueSilk, "Velvet", 14);
  crescent(g, x, y, z + 23 * size, 10 * size, -0.76);
  star(g, x + 3 * size, y - 4 * size, z + 24 * size, size * 4);
}
function bodice(torso) {
  // Continuous neck and shoulders beneath a stand collar and a crossover bodice
  lathe(
    torso,
    [
      [383, 36, 38, 3],
      [425, 33, 34, 3],
      [454, 35, 35, 2],
      [477, 76, 46, 0],
      [494, 124, 54, 0],
      [517, 145, 56, 0],
      [569, 113, 67, 1],
      [614, 102, 74, 2],
      [688, 91, 64, 0],
    ],
    (s, c, v, p) => tint(skin(s, c, v), 0xc77981, soft((472 - p[1]) / 50) * 0.65),
    "Porcelain",
    56,
  );
  lathe(
    torso,
    [
      [430, 42, 40, 0],
      [448, 42, 42, 0],
      [462, 45, 43, 0],
      [473, 49, 45, 0],
    ],
    white,
    "Silk",
    96,
    9,
    (p, a, v) => {
      p[1] += 12 * (1 - v) * cos(a) + 3 * cos(16 * a);
      p[2] += 3 * sin(16 * a) * (1 - v);
    },
  );
  lathe(
    torso,
    [
      [452, 45, 44],
      [463, 47, 46],
      [470, 49, 47],
    ],
    blueSilk,
    "Velvet",
    64,
    6,
    (p, a) => (p[1] += 12 * cos(a)),
  );
  ribbon(torso, 0, 481, 58, 1);
  for (const side of S) {
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      bead(torso, side * (8 + 95 * t), 490 + 21 * sin(pi * t) + 5 * t, 58 - 27 * t * t, 3.4);
    }
    // Fanned shoulder pleats
    grid(
      torso,
      18,
      38,
      (u, v) => {
        const a = pi * (v - 0.55),
          x = side * (103 + u * (32 + 4 * sin(9 * a)) + 12 * cos(a));
        return [
          x,
          534 + 64 * sin(a),
          67 * cos(a) + 9 * sin(9 * a) * u,
          ramp([0x544078, 0x9984d0, 0x554477], 0.52 + 0.42 * cos(9 * a)),
        ];
      },
      "Velvet",
      side < 0,
    );
  }
  // Each panel has its own seam. Gold piping and small pearls sit above the cloth.
  const form = (a, v) => {
    const y0 = 546 + 51 * pow(abs(cos(a)), 3) - 6 * sin(2 * a);
    const y = mix(y0, 733, v);
    const d = bell(y - 628, 63);
    const r = 103 + 17 * d + 4 * bell(y - 572, 24) - 7 * v;
    const z = (69 + 26 * d + 3 * sin(a * 8 + v * 6)) * cos(a) + 15 * d;
    return [r * sin(a), y, z];
  };
  grid(
    torso,
    112,
    35,
    (u, v) => {
      const a = tau * u,
        [x, y, z] = form(a, v);
      const wrinkle = sin(11 * a + v * 7 + 1.8 * sin(a * 4)) + cos(18 * a - v * 9);
      return [
        x,
        y,
        z,
        tint(
          0x9794bc,
          0xfffdff,
          0.61 + 0.24 * cos(a) - 0.13 * sin(a) + wrinkle * 0.07 - 0.41 * soft((y - 640) / 58),
        ),
      ];
    },
    "Silk",
  );
  grid(
    torso,
    192,
    6,
    (u, v) => {
      const a = u * tau,
        w = 5 * sin(34 * a),
        [x, y, z] = form(a, 0);
      return [
        x + (5 + w * v) * sin(a),
        y - v * (13 + cos(a * 34) * 3),
        z + (4 + w * v) * cos(a),
        ramp([0x4a3768, 0x9985c1, 0x604986], 0.5 + 0.49 * cos(a * 34)),
      ];
    },
    "Velvet",
  );
  for (const side of S) {
    const edge = [];
    for (let i = 0; i < 19; i++) {
      const u = i / 18,
        a = side * u * 1.48;
      let [x, y, z] = form(a, 0);
      edge.push([x + 4 * sin(a), y, z + 4 * cos(a), 3.2]);
      if (i < 13) bead(torso, x, y + 9, z + 9, 3.4);
    }
    sweep(torso, edge, embroidery, "Filigree", 8, 36);
  }
  const wrap = [
    [6, 596, 105, 4],
    [0, 606, 114, 5],
    [-17, 627, 115, 5],
    [-32, 649, 111, 5],
    [-45, 672, 96, 5],
    [-49, 690, 88, 5],
  ];
  sweep(torso, wrap, gold, "Filigree");
  sweep(
    torso,
    wrap.map(([x, y, z]) => [x - 8, y, z - 1, 6, 3]),
    blueSilk,
    "Velvet",
  );
  for (let i = 0; i <= 16; i++) {
    const [x, y, z] = spline(wrap, i / 16);
    bead(torso, x + 10, y + 3, z, 3.5);
  }
  // Starry obi, UV limited to the woven band on the supplied illustration.
  grid(
    torso,
    96,
    14,
    (u, v) => {
      const a = u * tau,
        s = sin(a),
        c = cos(a),
        x = 105 * s * (1 - 0.04 * sin(pi * v));
      return [x, 686 + 81 * v, 83 * c + 6, tint(0x60619e, 0xffffff, 0.54 + 0.46 * c), [96 * s, 690 + 67 * v]];
    },
    "Illustration",
  );
  for (const [y, r] of [
    [687, 1.5],
    [726, 2.7],
    [766, 1.6],
  ]) {
    lathe(
      torso,
      [
        [y - r, 105, 84, 6],
        [y, 107, 87, 6],
        [y + r, 105, 84, 6],
      ],
      (s, c, v) => gold(sin(v * pi * 2), c),
      "Filigree",
      64,
      4,
    );
  }
  const pend = joint(torso, "Charm", [65, 725, 82]);
  star(pend, 65, 725, 87, 15, 8, 0.48, 0xeab971);
  for (let i = 0; i < 10; i++) bead(pend, 65, 737 + 6 * i, 90 + i * 8.4, 2.7, gold, "Filigree");
  crescent(pend, 65, 807, 180, 18, -2.4);
  star(pend, 61, 804, 186, 6, 5, 0.36, 0xffe1b6);
  sweep(
    pend,
    [
      [65, 825, 182, 0.1],
      [65, 853, 200, 6],
      [65, 865, 205, 0.1],
    ],
    gold,
    "Filigree",
  );
}
function skirts(hips) {
  const g = joint(hips, "Petticoat", [0, 813, 0]);
  function panel(top, bottom, w0, w1, d0, d1, pleat, count, material, palette) {
    const hem = (a, v) => {
      const s = sin(a),
        c = cos(a),
        wave = sin(a * count + 0.45 * v),
        f = pleat * wave * pow(v, 1.3);
      const h = typeof bottom === "function" ? bottom(a) : bottom;
      const y = mix(top, h, v) + v * v * (6 * wave + 5 * cos(3 * a));
      return [s * (mix(w0, w1, v) + f + 8 * sin(v * pi)), y, c * (mix(d0, d1, v) + f + 8 * sin(v * pi))];
    };
    grid(
      g,
      144,
      21,
      (u, v) => {
        const a = u * tau;
        const grd =
          0.54 +
          0.12 * cos(a) -
          0.1 * sin(a) +
          0.23 * sin(a * count + 0.45 * v - 0.84) +
          0.048 * sin(44 * a) +
          0.15 * v;
        const col = ramp(palette, grd);
        return [...hem(a, v), tint(col, 0x3e325a, 0.36 * soft((v - 0.96) / 0.04))];
      },
      material,
    );
    return hem;
  }
  const lace = [0x69648b, 0xb8b2da, 0xe9ebff, 0xfffdff];
  panel(874, 1093, 110, 233, 80, 182, 8, 26, "Silk", lace);
  const base = panel(741, 1047, 84, 245, 67, 200, 10, 16, "Velvet", [0x262140, 0x44376e, 0x6958a1, 0xa492ce]);
  const over = (a) => 939 - 134 * pow(Math.max(0, cos(a - 0.15)), 5);
  panel(767, (a) => over(a) + 43, 84, 219, 56, 178, 8, 28, "Silk", lace);
  const hem = panel(752, over, 104, 220, 81, 188, 7, 13, "Silk", lace);
  for (const [fn, v0, w] of [
    [hem, 0.97, 0.035],
    [base, 0.839, 0.003],
    [base, 0.86, 0.003],
  ]) {
    grid(
      g,
      170,
      4,
      (u, v) => {
        const [x, y, z] = fn(u * tau, v0 + w * v);
        return [x * 1.011, y, z * 1.011, gold(cos(pi * v), 1)];
      },
      "Filigree",
    );
  }
  for (let i = 0; i < 19; i++) {
    const [x, y, z] = base((tau * i) / 19, 0.79 + 0.035 * sin(i * 5));
    star(g, x * 1.025, y, z * 1.025, 3.5);
  }
  // Obi knot and falling back ribbons
  for (const s of S) {
    sweep(
      g,
      [
        [0, 735, -85, 5],
        [s * 56, 722, -103, 32, 12],
        [s * 92, 709, -118, 43, 16],
        [s * 104, 703, -112, 1],
      ],
      blueSilk,
      "Velvet",
      20,
      14,
    );
    sweep(
      g,
      [
        [0, 735, -95, 6],
        [s * 39, 804, -132, 22, 7],
        [s * 75, 900, -167, 25, 6],
        [s * 90, 965, -178, 23, 4],
      ],
      blueSilk,
      "Velvet",
    );
  }
}
function arm(torso, side) {
  const x = side * 137,
    tag = side < 0 ? "R" : "L";
  const shoulder = joint(torso, "Shoulder" + tag, [x, 512, 0]);
  const elbow = joint(shoulder, "Elbow" + tag, [x, 722, 0]);
  const hand = joint(elbow, "Hand" + tag, [x, 926, 0]);
  const tube = (g, p, shade, mat, n = 28, wave = 0) =>
    lathe(
      g,
      p.map(([y, w, d = w]) => [y, w, d, 0, x]),
      shade,
      mat,
      n,
      16,
      (p, a, v) => {
        p[0] += sin(a * 9) * wave;
        p[2] += wave * cos(a * 9) * v;
        p[1] += wave * sin(a * 9) * v;
      },
    );
  tube(
    shoulder,
    [
      [481, 2],
      [488, 22],
      [508, 32],
      [557, 32],
      [608, 29],
      [683, 25],
      [728, 24],
      [742, 2],
    ],
    skin,
    "Porcelain",
  );
  tube(
    shoulder,
    [
      [595, 41],
      [617, 37],
      [650, 43],
      [678, 39],
      [693, 32],
      [705, 28],
      [720, 8],
    ],
    blueSilk,
    "Velvet",
    60,
    4,
  );
  tube(
    shoulder,
    [
      [679, 39],
      [684, 40],
      [689, 39],
    ],
    silver,
    "Silk",
    40,
    3,
  );
  tube(
    shoulder,
    [
      [611, 39],
      [615, 42],
      [621, 40],
    ],
    gold,
    "Filigree",
    32,
    1,
  );
  tube(
    shoulder,
    [
      [628, 41],
      [650, 53],
      [664, 56],
    ],
    blueSilk,
    "Velvet",
    64,
    5,
  );
  tube(
    elbow,
    [
      [690, 2],
      [702, 24],
      [725, 33],
      [759, 38],
      [832, 33],
      [883, 39],
      [911, 24],
      [925, 20],
    ],
    (s, c, v, p, a) =>
      tint(0x9082b6, 0xffe3e1, 0.44 + 0.2 * c - 0.14 * s + 0.12 * sin(a * 6 + 8 * v) + 0.1 * cos(14 * v + a * 2)),
    "Organza",
    46,
    2.4,
  );
  tube(
    elbow,
    [
      [899, 24],
      [921, 34],
      [938, 38],
    ],
    white,
    "Silk",
    64,
    4.5,
  );
  tube(
    elbow,
    [
      [896, 29],
      [900, 31],
      [906, 28],
    ],
    gold,
    "Filigree",
  );
  for (const a of [-1.1, -0.22, 0.9]) {
    for (let i = 0; i < 6; i++)
      bead(elbow, x + 34 * sin(a), 775 + 18 * i + 12 * cos(5 * a), 35 * cos(a), 1.25, 0xffeedf, "Stars", 6);
  }
  // Tapered palm with four individually articulated fingers and an opposing thumb.
  tube(
    hand,
    [
      [910, 14, 12],
      [932, 18, 13],
      [958, 27, 14],
      [984, 26, 12],
      [991, 12, 7],
      [993, 1, 1],
    ],
    skin,
    "Porcelain",
  );
  for (let i = 0; i < 4; i++) {
    const x0 = x + side * (-19 + i * 12.55),
      len = [57, 63, 58, 46][i];
    const finger = joint(hand, "Finger" + i + tag, [x0, 980, 0]);
    const dx = side * (i - 1.5) * 3;
    sweep(
      finger,
      [
        [x0, 973, -1, 5, 6],
        [x0, 984, 0, 6.6, 7],
        [x0 + dx * 0.5, 980 + len * 0.43, 1, 6, 6.4],
        [x0 + dx, 980 + len * 0.79, -3, 5.6, 5.2],
        [x0 + dx, 980 + len - 3, -6, 4.7, 4.6],
        [x0 + dx, 980 + len, -7, 0.2, 0.2],
      ],
      skin,
      "Porcelain",
      10,
      13,
    );
    sweep(
      finger,
      [
        [x0 + dx, 980 + len - 15, 3, 0.1],
        [x0 + dx, 980 + len - 10, 2, 3.6, 1],
        [x0 + dx, 980 + len - 5, 0, 3.8, 0.7],
        [x0 + dx, 980 + len - 3, -1, 0.1],
      ],
      0xffc3bd,
      "Nails",
      8,
      6,
    );
  }
  const thumb = joint(hand, "Thumb" + tag, [x - side * 15, 949, -3]);
  sweep(
    thumb,
    [
      [x - side * 10, 941, -2, 9],
      [x - side * 23, 957, -4, 10],
      [x - side * 32, 973, -10, 8],
      [x - side * 43, 984, -19, 7],
      [x - side * 47, 987, -23, 1],
    ],
    skin,
    "Porcelain",
    12,
    17,
  );
  joint(hand, "Grip" + tag, [x, 1020, -35]);
}
function legs(hips, s) {
  const x = s * 68,
    side = s < 0 ? "R" : "L";
  const thigh = joint(hips, "Hip" + side, [x, 813, 0]);
  const shin = joint(thigh, "Knee" + side, [x, 1189, 0]);
  const foot = joint(shin, "Ankle" + side, [x, 1552, 0]);
  const limb = (g, p, shade, finish, n = 28, warp) =>
    lathe(
      g,
      p.map(([y, w, d = w, z = 0]) => [y, w, d, z, x]),
      shade,
      finish,
      n,
      p.length * 3,
      warp,
    );
  limb(
    thigh,
    [
      [792, 43],
      [847, 61],
      [951, 66],
      [1055, 60],
      [1164, 45],
      [1196, 43],
      [1220, 17],
      [1225, 1],
    ],
    skin,
    "Porcelain",
  );
  limb(
    shin,
    [
      [1156, 1],
      [1173, 37],
      [1194, 43],
      [1236, 43],
      [1308, 45],
    ],
    skin,
    "Porcelain",
  );
  limb(
    shin,
    [
      [1253, 48],
      [1299, 48, 52, -6],
      [1350, 50, 55, -7],
      [1436, 36, 44, -1],
      [1534, 26, 29],
      [1570, 26],
    ],
    white,
    "Silk",
  );
  limb(
    shin,
    [
      [1241, 52],
      [1259, 49],
      [1270, 50],
    ],
    silver,
    "Silk",
    72,
    (p, a, v) => (p[1] += cos(a * 18) * 4),
  );
  limb(
    shin,
    [
      [1266, 51],
      [1272, 51],
      [1276, 51],
    ],
    blueSilk,
    "Velvet",
  );
  limb(
    foot,
    [
      [1526, 24, 28],
      [1562, 28, 38, 6],
      [1588, 38, 68, 26],
      [1605, 36, 63, 27],
    ],
    white,
    "Silk",
  );
  limb(
    foot,
    [
      [1559, 31, 42, 1],
      [1579, 39, 73, 27],
      [1597, 43, 82, 34],
      [1619, 42, 82, 33],
    ],
    blueSilk,
    "Velvet",
  );
  limb(
    foot,
    [
      [1612, 43, 82, 33],
      [1618, 43, 83, 33],
      [1622, 42, 82, 33],
    ],
    gold,
    "Filigree",
  );
  limb(
    foot,
    [
      [1620, 43, 82, 33],
      [1628, 41, 81, 33],
      [1630, 0.1, 0.2, 30],
    ],
    0x3c2940,
    "Velvet",
  );
  limb(
    foot,
    [
      [1516, 28, 32],
      [1525, 30, 34],
      [1532, 28, 32],
    ],
    blueSilk,
    "Velvet",
  );
  bead(foot, x + s * 28, 1526, 7, 8, gold);
  for (const d of S)
    sweep(
      foot,
      [
        [x, 1578, 83, 5],
        [x + 16 * d, 1575, 83, 9, 6],
        [x + 22 * d, 1574, 84, 11, 6],
        [x + 24 * d, 1574, 83, 1],
      ],
      gold,
      "Filigree",
    );
  bead(foot, x, 1578, 87, 5);
}
export function costume(hips, torso) {
  bodice(torso);
  skirts(hips);
  for (const s of S) {
    arm(torso, s);
    legs(hips, s);
  }
}
