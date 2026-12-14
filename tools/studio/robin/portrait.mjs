import {
  S,
  pi,
  tau,
  sin,
  cos,
  abs,
  pow,
  sqrt,
  exp,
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
} from "./sculpt.mjs";

// Matched contour rings: forehead, temples, eye sockets, cheek, jaw, chin.
// The front and back have independent curvature, with a shallow undercut at the jaw.
const headRows = [
  [144, 3, 21, -47],
  [160, 63, 70, -82],
  [201, 98, 111, -113],
  [244, 117, 132, -121],
  [285, 116, 139, -116],
  [310, 112, 139, -106],
  [331, 109, 138, -94],
  [351, 103, 136, -77],
  [370, 95, 131, -56],
  [390, 79, 124, -30],
  [406, 62, 117, 0],
  [419, 40, 113, 29],
  [431, 17, 106, 61],
  [438, 1, 97, 89],
];
function faceDepth(x, y, row) {
  if (!row) {
    let l = 0,
      r = 1;
    for (let k = 0; k < 14; k++) {
      const m = (l + r) / 2;
      if (spline(headRows, m)[0] < y) l = m;
      else r = m;
    }
    row = spline(headRows, (l + r) / 2);
  }
  const [, w, f, b] = row;
  const roundness = 0.39 - 0.08 * bell(y - 335, 60);
  let z = mix((f + b) / 2, f, pow(clamp(1 - (x / w) ** 2), roundness));
  z += (bell(x, 10) * 11 + bell(x, 18) * 4) * bell(y - 365, 10) + 9 * bell(x, 10) * bell(y - 350, 23);
  z += 3.6 * bell(x, 22) * bell(y - 398, 6) - 4 * bell(abs(x) - 52, 32) * bell(y - 330, 20);
  return z;
}
function complexion(x, y, s, c) {
  const blush = bell(abs(x) - 59, 24) * bell(y - 368, 15);
  let v = tint(
    0xfff1e2,
    0xd18789,
    0.48 * (1 - c) ** 2 + 0.18 * soft((y - 410) / 26) + 0.25 * soft((290 - y) / 22),
  );
  v = tint(v, 0xff968b, blush * 0.54);
  const bang = 292 + 26 * bell(x, 28) + 30 * soft((abs(x) - 72) / 27);
  v = tint(v, 0xc47772, 0.29 * soft((bang - y + 7) / 13) * clamp(c * 2));
  v = tint(v, 0xe28d87, 0.25 * bell(x, 17) * bell(y - 366, 10));
  v = tint(v, 0xffbbae, 0.38 * bell(x, 18) * bell(y - 399, 7));
  return v;
}
function face(head) {
  const rows = 88;
  let row;
  grid(
    head,
    136,
    rows,
    (u, v) => {
      if (u === 0) row = spline(headRows, v);
      const [y, w, f, b] = row,
        a = tau * u,
        s = sin(a),
        c = cos(a),
        x = w * s;
      const z = c >= 0 ? faceDepth(x, y, row) : mix((f + b) / 2, b, -c);
      return [x, y, z, complexion(x, y, s, c)];
    },
    "Porcelain",
  );
  const ink = 0x54354b;
  const contour = (node, pts, color, depth = 1) =>
    stroke(
      node,
      pts.map(([x, y, w]) => [x, y, faceDepth(x, y) + depth, w]),
      color,
    );
  for (const side of S) {
    const eye = joint(head, side === -1 ? "EyeR" : "EyeL", [side * 51, 337, 128]);
    // Gem eyes: wrap the sclera, iris, limbal ring, glints and linework onto
    // the socket. Their detail survives a full-screen closeup without resampling.
    const top = (u) => mix(324, 331, u) - 15.2 * pow(Math.max(0, sin(pi * u)), 0.77);
    const low = (u) => mix(324, 331, u) + 27 * pow(Math.max(0, sin(pi * u)), 0.46) + 3.2 * bell(u - 0.26, 0.23);
    const eyeZ = (x, y) => faceDepth(x, y) + 1.65 + 2.4 * bell(x - 52, 20) * bell(y - 332, 17);
    grid(
      eye,
      32,
      12,
      (u, v) => {
        const x = mix(26, 82, u),
          y = mix(top(u), low(u), v);
        return [
          x * side,
          y,
          eyeZ(x, y),
          tint(0xfffcf6, 0xb88e9b, bell(v, 0.32) * 0.72 + pow(2 * u - 1, 4) * 0.35),
        ];
      },
      "Pearls",
      side < 0,
    );
    grid(
      eye,
      72,
      30,
      (u, v) => {
        const a = u * tau,
          dx = sin(a) * v,
          x = 51 + dx * 16.9,
          dy = cos(a) * v,
          y = 335 + dy * 20.4;
        const yy = Math.min(low((x - 26) / 56) - 0.4, y);
        const sparkle = pow(0.5 + 0.5 * sin(43 * a + sin(9 * a)), 5) * bell(v - 0.71, 0.15);
        let col = ramp([0x201935, 0x322655, 0x37367c, 0x267eaf, 0x57d6cc, 0xfeffd3], (dy + 1) * 0.5);
        col = tint(col, 0xd0fffc, sparkle * 0.31 + 0.25 * bell(v - 0.55, 0.07) * clamp(dy * 2));
        col = tint(col, 0x1c1538, soft((v - 0.84) * 7) * 0.89);
        col = tint(col, 0x1b244d, soft((0.55 - sqrt((dx * 1.35) ** 2 + (dy + 0.1) ** 2)) * 18) * 0.96);
        return [side * x, yy, eyeZ(x, yy) + 1.1 + 0.81 * (1 - v * v), col];
      },
      "Crystals",
      side < 0,
    );
    for (const [dx, dy, r, col] of [
      [-8, -10, 3.7, 0xffffff],
      [-2, -12, 1.45, 0xeeffff],
      [8, -2, 1.9, 0x9cb8f7],
      [-10, 6, 1.3, 0xbefaff],
      [4, 10, 2.4, 0xc6fff5],
      [7, 12, 1.2, 0xffffff],
      [0, -2, 1.35, 0x747cb8],
    ]) {
      const x = side * 51 + dx,
        y = 335 + dy;
      grid(
        eye,
        16,
        3,
        (u, v) => [x + r * v * sin(u * tau), y + r * v * cos(u * tau), eyeZ(abs(x), y) + 2.2, col],
        "Crystals",
      );
    }
    star(eye, side * 51 + 9, 339, eyeZ(51 + side * 9, 339) + 2.8, 2.25, 4, 0.28, 0xe2ffff, 3.55);
    grid(
      eye,
      46,
      6,
      (u, v) => {
        const x = 26 + 56 * u,
          y = top(u) - (1.9 + 6.5 * cos(u * pi * 0.34)) * pow(sin(u * pi), 0.6) * (v - 0.24);
        return [x * side, y, eyeZ(x, y) + 2.03, tint(0x371f33, 0x634056, bell(u - 0.44, 0.23) * v)];
      },
      "Ink",
      side < 0,
    );
    const crv = (o, pts, col = ink, off = 1.8) =>
      contour(
        o,
        pts.map(([x, y, w]) => [side * x, y, w]),
        col,
        off,
      );
    crv(
      head,
      [
        [21, 291, 0.1],
        [42, 283, 1.35],
        [64, 283, 1.48],
        [83, 289, 0.12],
      ],
      0x886481,
    );
    crv(
      eye,
      [
        [29, 312, 0.1],
        [46, 305, 0.68],
        [65, 306, 0.68],
        [75, 313, 0.1],
      ],
      0xa0676b,
      2.4,
    );
    crv(
      eye,
      [
        [26, 325, 0.15],
        [34, 317, 1.35],
        [51, 312, 2.45],
        [65, 315, 2.45],
        [78, 325, 3.3],
        [84, 330, 2.4],
        [93, 330, 0.12],
      ],
      0x462b42,
      3.3,
    );
    crv(
      eye,
      [
        [69, 319, 1.5],
        [75, 317, 0.95],
        [80, 312, 0.05],
      ],
      0x462b42,
      4,
    );
    crv(
      eye,
      [
        [74, 323, 1.5],
        [81, 322, 0.98],
        [86, 318, 0.1],
      ],
      0x462b42,
      4,
    );
    crv(
      eye,
      [
        [34, 350, 0.1],
        [44, 354, 0.6],
        [58, 354, 0.8],
        [67, 351, 0.1],
      ],
      0x9c696c,
      2.2,
    );
    const shut = joint(head, side === -1 ? "LidR" : "LidL", [side * 51, 338, 126]);
    crv(
      shut,
      [
        [28, 334, 0.25],
        [48, 340, 1.7],
        [69, 340, 2.45],
        [83, 336, 1.5],
        [89, 332, 0.05],
      ],
      0x452c4f,
      4,
    );
    crv(
      shut,
      [
        [69, 339, 1.2],
        [77, 342, 0.8],
        [81, 345, 0.1],
      ],
      0x452c4f,
      4,
    );
    for (let i = 0; i < 6; i++) {
      const x = 45 + i * 5;
      crv(
        head,
        [
          [x + 2, 364, 0.05],
          [x, 368, 0.55],
          [x - 2, 371, 0.08],
        ],
        0xe99693,
      );
    }
    bead(head, side * 67, 357, faceDepth(67, 357) + 0.6, 1.7, 0xffffff);
    // Outer helix, inner ear and small stud
    sweep(
      head,
      [
        [107 * side, 307, 0, 1],
        [114 * side, 321, 8, 11, 7],
        [111 * side, 344, 12, 12, 7],
        [100 * side, 363, 8, 1],
      ],
      (s, c, t) => tint(0xffe0ce, 0xe59891, 1 - s * s),
      "Porcelain",
    );
    bead(head, 104 * side, 353, 18, 5, gold);
  }
  contour(
    head,
    [
      [-1.3, 367, 0.02],
      [0, 369, 0.59],
      [-0.8, 371, 0.02],
    ],
    0xd2887d,
    2.1,
  );
  bead(head, -2, 360, faceDepth(-2, 360) + 0.7, 1.65, 0xffffff);
  const smile = joint(head, "Smile", [0, 397, 124]);
  contour(
    smile,
    [
      [-18, 394, 0.08],
      [-11, 398, 0.8],
      [0, 399, 0.75],
      [11, 398, 0.8],
      [18, 394, 0.08],
    ],
    0x87454f,
    1.7,
  );
  contour(
    smile,
    [
      [-11, 398, 0.35],
      [-7, 399.6, 0.75],
      [-3, 400, 0.05],
    ],
    0xa3565c,
    1.9,
  );
  const sing = joint(head, "Sing", [0, 394, 127]);
  grid(
    sing,
    44,
    28,
    (u, v) => {
      const s = u * 2 - 1,
        x = s * 18.5,
        y = 394 + mix(-3 + 1.2 * cos(s * pi), 18 - 3 * s * s, v) * sqrt(1 - s * s);
      let col = tint(0x873344, 0xe97588, soft((v - 0.58 + 0.093 * cos(s * pi)) / 0.086));
      col = tint(col, 0xffeee7, soft((0.244 - v - s * s * 0.082) / 0.05));
      if (v < 0.08 || v > 0.97 || abs(s) > 0.965) col = 0x732f48;
      return [x, y, faceDepth(x, y) + 2.5, col];
    },
    "Petal",
  );
}

// Locks are swept solid, lenticular cross sections. Narrow chromatic edges,
// an off-axis light band and a broken highlight follow the comb direction.
function lock(node, points, shade = 0, fine = false) {
  sweep(
    node,
    points,
    (s, c, t, p, u) => {
      const edge = abs(s),
        y = p[1];
      const velvet = 0.47 + 0.23 * abs(c) + 0.145 * sin(4 * s + 5 * t) + 0.072 * sin(s * 11 + 3 * t);
      let col = ramp(
        [0x4a477f, 0x716da2, 0x939fd3, 0xbbcff0, 0xe2efff],
        velvet - shade + 0.09 * bell(y - 217, 46) + 0.11 * (1 - soft((y - 146) / 58)),
      );
      col = tint(col, 0xd4e7ff, 0.26 * bell(y - 210, 52) + 0.12 * soft((y - 445) / 150));
      col = tint(col, 0x4e507e, 0.21 * soft((0.45 - abs(c)) * 7) * soft((y - 156) / 40));
      col = tint(col, 0x595591, 0.42 * bell(s - 0.78, 0.035));
      const stripe = bell(y - (223 + 8 * sin(20 * u + shade * 21) + 6 * cos(32 * u)), 10) * soft(12 * (c - 0.2));
      col = tint(col, 0xfdffff, 0.74 * stripe + 0.43 * bell(s + 0.37, 0.073));
      const strand = bell(s + 0.54, 0.061) * soft(c * 4) * bell(y - 298, 90);
      col = tint(col, 0x545693, 0.29 * strand);
      col = tint(col, 0x665e9b, 0.24 * pow(edge, 3));
      return tint(col, 0x46416c, 0.83 * pow(edge, 46));
    },
    "Periwinkle",
    fine ? 8 : 24,
    (points.length - 1) * (fine ? 4 : 6),
  );
}
function hair(head) {
  // Custom occipital volume, deep nape and crown, no flat cards.
  lathe(
    head,
    [
      [127, 0.5, 1, -15],
      [136, 49, 60, -19],
      [167, 93, 107, -16],
      [212, 120, 133, -14],
      [270, 136, 150, -20],
      [320, 135, 124, -36],
      [377, 123, 91, -45],
      [432, 118, 68, -56],
      [471, 104, 42, -72],
      [500, 1, 1, -77],
    ],
    (s, c, t, p, a) =>
      tint(0x666599, 0xd1e2ff, 0.24 + 0.45 * bell(p[1] - 195, 103) + 0.08 * cos(22 * a) + 0.07 * sin(46 * a)),
    "Periwinkle",
    92,
    46,
  );
  for (const side of S) {
    const mirror = (p) => p.map(([x, y, z, ...w]) => [side * x, y, z, ...w]);
    const strand = (p, shade, fine) => lock(head, mirror(p), shade, fine);
    // Cascading outer curtains and flyaway curls. Each pivots independently.
    const hair = joint(head, side < 0 ? "CascadeR" : "CascadeL", [side * 115, 287, -54]);
    const long = (p, shade, fine) => lock(hair, mirror(p), shade, fine);
    for (let i = 0; i < 7; i++) {
      const u = i / 6,
        a = u * 1.6,
        x = side * 6 * sin(i * 2);
      const X = sin(a),
        Z = cos(a);
      long(
        [
          [8 + X * 26, 142, -14 - Z * 25, 9, 9],
          [68 * X, 161, -22 - Z * 72, 28, 20],
          [116 * X, 217, -15 - Z * 124, 32, 34],
          [121 * X, 320, -34 - Z * 127, 36, 34],
          [139 * X, 447, -80 - Z * 97, 36, 36],
          [177 * X, 605, -100 - Z * 87, 39, 34],
          [185 * X + x, 748, -101 - Z * 73, 34, 28],
          [167 * X + x, 818 + 19 * cos(i), -90 - Z * 61, 17, 13],
          [144 * X + x, 830 + 24 * cos(i), -76 - Z * 55, 0.1, 0.1],
        ],
        0.055 + i * 0.012,
      );
    }
    long(
      [
        [109, 256, -19, 10],
        [137, 350, -15, 26, 24],
        [157, 464, -22, 35, 26],
        [184, 557, -23, 40, 23],
        [242, 649, -19, 39, 22],
        [262, 738, -4, 28, 15],
        [238, 783, 9, 13, 8],
        [211, 778, 21, 0.2],
      ],
      0.03,
    );
    long(
      [
        [120, 285, 4, 4],
        [135, 377, 6, 22, 14],
        [163, 482, 10, 25, 16],
        [219, 583, 18, 29, 17],
        [279, 666, 27, 29, 18],
        [296, 725, 46, 23, 14],
        [274, 786, 60, 16, 10],
        [291, 821, 60, 8, 5],
        [329, 813, 58, 0.1],
      ],
      -0.045,
    );
    long(
      [
        [136, 348, -19, 2],
        [173, 455, -4, 5, 3],
        [246, 546, 32, 6, 3],
        [292, 623, 34, 6, 3],
        [286, 661, 30, 0.1],
      ],
      0.055,
      true,
    );
    long(
      [
        [233, 602, -2, 0.1],
        [282, 661, 10, 8, 4],
        [330, 728, 21, 7, 4],
        [334, 764, 35, 4, 2],
        [319, 779, 40, 0.1],
      ],
      0.01,
      true,
    );
    long(
      [
        [126, 357, -3, 1],
        [146, 446, 8, 6, 5],
        [172, 517, 25, 4, 3],
        [189, 560, 36, 0.2],
      ],
      0,
      true,
    );
    long(
      [
        [135, 326, 3, 1],
        [136, 407, 14, 11, 7],
        [170, 491, 19, 12, 6],
        [199, 519, 20, 0.1],
      ],
      -0.06,
    );
    for (let j = 0; j < 3; j++) {
      const x = j * 45;
      long(
        [
          [side * 12, 151, -51, 2],
          [x * 0.6 + 13, 203, -158 + j * 17, 9, 6],
          [x + 20, 336, -201 + j * 21, 19, 11],
          [x * 1.32 + 44, 465, -211 + j * 20, 18, 11],
          [x * 1.36 + 31, 582, -205 + j * 14, 14, 10],
          [x * 1.67 + 8, 671, -192 + j * 7, 9, 7],
          [x * 1.84 + 24, 767, -181 + j * 5, 0.1],
        ],
        0.07,
        true,
      );
    }
    // Front locks curve over the shoulder and taper across the bodice.
    const fall = joint(head, side < 0 ? "CurlR" : "CurlL", [side * 90, 353, 70]);
    lock(
      fall,
      mirror([
        [110, 300, 42, 12],
        [102, 372, 66, 19, 13],
        [89, 436, 85, 17, 12],
        [80, 495, 106, 16, 13],
        [101, 554, 121, 18, 11],
        [96, 587, 126, 11, 7],
        [72, 603, 123, 0.1],
      ]),
      -0.03,
    );
    lock(
      fall,
      mirror([
        [97, 375, 51, 3],
        [78, 437, 77, 5],
        [70, 496, 103, 4],
        [93, 555, 112, 0.1],
      ]),
      0.09,
      true,
    );
    // Curls swept from the centre part over the crown.
    for (let j = 0; j < 4; j++) {
      const a = 0.38 * j,
        X = cos(a),
        Z = sin(a);
      strand(
        [
          [0, 131, -22, 2],
          [38 * X, 143, -25 - 42 * Z, 17, 9],
          [83 * X, 153, -24 - 88 * Z, 27, 16],
          [117 * X, 203, -20 - 131 * Z, 28, 23],
          [131 * X, 297, -34 - 143 * Z, 19, 15],
          [143 * X, 374, -53 - 134 * Z, 1],
        ],
        0.02 * j,
      );
    }
    strand(
      [
        [0, 138, 5, 0.3],
        [26, 140, 55, 5],
        [64, 157, 93, 7],
        [96, 211, 116, 0.2],
      ],
      -0.07,
      true,
    );
    strand(
      [
        [34, 168, 132, 0.12],
        [66, 190, 146, 3],
        [88, 239, 145, 3],
        [94, 301, 141, 0.1],
      ],
      -0.12,
      true,
    );
    strand(
      [
        [100, 206, 113, 0.1],
        [115, 246, 118, 5],
        [117, 302, 114, 4],
        [102, 340, 113, 0.15],
      ],
      -0.04,
      true,
    );
    strand(
      [
        [83, 292, 138, 0.12],
        [92, 331, 135, 3],
        [87, 358, 133, 2],
        [72, 372, 132, 0.1],
      ],
      -0.08,
      true,
    );
    // Side bangs and crown
    strand(
      [
        [7, 140, 14, 3],
        [52, 150, 50, 21, 17],
        [98, 186, 66, 28, 19],
        [128, 247, 42, 27, 21],
        [130, 315, 28, 21, 18],
        [116, 367, 46, 16, 12],
        [86, 393, 63, 0.2],
      ],
      0.065,
    );
    strand(
      [
        [3, 140, 19, 5],
        [53, 162, 70, 32, 23],
        [97, 215, 96, 29, 19],
        [108, 287, 108, 25, 19],
        [105, 348, 103, 20, 14],
        [93, 378, 106, 10, 8],
        [64, 393, 111, 0.1],
      ],
      -0.028,
    );
    strand(
      [
        [4, 146, 52, 3],
        [54, 172, 104, 21, 17],
        [83, 222, 117, 24, 14],
        [100, 288, 122, 17, 13],
        [97, 340, 122, 11, 9],
        [74, 377, 115, 0.1],
      ],
      -0.055,
    );
    strand(
      [
        [14, 147, 58, 3],
        [44, 171, 109, 23, 17],
        [62, 214, 133, 28, 15],
        [72, 260, 138, 22, 16],
        [86, 301, 135, 0.2],
      ],
      0.025,
    );
    strand(
      [
        [21, 167, 92, 1],
        [51, 211, 134, 14, 12],
        [54, 261, 145, 8, 5],
        [65, 306, 144, 0.15],
      ],
      0.06,
      true,
    );
    strand(
      [
        [118, 249, 87, 0.2],
        [126, 305, 76, 4],
        [114, 368, 95, 4],
        [91, 397, 91, 0.12],
      ],
      0.025,
      true,
    );
    strand(
      [
        [87, 189, 82, 0.1],
        [118, 240, 94, 3],
        [129, 308, 93, 0.1],
      ],
      -0.18,
      true,
    );
  }
  lock(
    head,
    [
      [-32, 154, 66, 4],
      [-30, 187, 117, 19, 14],
      [-29, 246, 150, 20, 13],
      [-21, 291, 149, 11, 9],
      [-11, 323, 141, 0.1],
    ],
    0.06,
  );
  lock(
    head,
    [
      [0, 146, 56, 4],
      [18, 170, 107, 20, 19],
      [31, 216, 147, 22, 13],
      [33, 265, 154, 17, 12],
      [22, 315, 149, 0.18],
    ],
    0.028,
  );
  lock(
    head,
    [
      [0, 149, 76, 3],
      [-9, 188, 131, 27, 18],
      [-13, 233, 160, 29, 16],
      [-6, 286, 159, 22, 13],
      [8, 310, 151, 12, 7],
      [19, 321, 149, 0.1],
    ],
    -0.01,
  );
  lock(
    head,
    [
      [3, 152, 87, 3],
      [9, 186, 137, 16, 12],
      [14, 235, 171, 16, 8],
      [26, 281, 163, 0.15],
    ],
    -0.051,
  );
  lock(
    head,
    [
      [-17, 180, 121, 0.2],
      [-31, 227, 152, 4, 3],
      [-27, 287, 157, 5, 3],
      [-14, 319, 147, 0.1],
    ],
    0.02,
    true,
  );
}
function jewellery(head) {
  const halo = joint(head, "Orrery", [0, 220, -134]);
  const ring = (r, a) => [sin(a) * r, 221 - cos(a) * r, -138 - 12 * cos(a)];
  const arc = (r, w, col) =>
    sweep(
      halo,
      Array.from({ length: 25 }, (_, i) => [...ring(r, (i - 12) * 0.151), w]),
      col,
      "Filigree",
      8,
      68,
    );
  arc(145, 4.4, gold);
  arc(137, 1.3, 0xffdf9e);
  for (const s of S)
    for (let j = 0; j < 6; j++) {
      const a = s * (0.48 + j * 0.188),
        v = j % 2 ? 1 : -1;
      sweep(
        halo,
        [
          [...ring(145, a), 0.1],
          [...ring(145 + v * 7, a - 0.044 * s), 4.6, 2.4],
          [...ring(145 + v * 12, a - 0.123 * s), 0.05],
        ],
        gold,
        "Filigree",
        8,
        8,
      );
      bead(halo, ...ring(136, a), 2.8, gold, "Filigree");
    }
  for (const s of S) {
    const [x, y, z] = ring(145, s * 1.812);
    sweep(
      halo,
      [
        [x, y, z, 4],
        [s * 142, 269, -116, 3.4],
        [s * 130, 284, -62, 3],
        [s * 130, 292, 4, 3],
      ],
      gold,
      "Filigree",
    );
    star(halo, x, y, z + 2, 9, 4, 0.34, 0xffeaab, 14);
  }
  crescent(halo, 78, 94, -142, 30, -2.3);
  for (let j = 0; j < 5; j++) {
    const a = (tau * j) / 5;
    sweep(
      halo,
      [
        [-122, 143, -137, 1],
        [-122 + 12 * cos(a), 143 + 12 * sin(a), -131, 9, 3],
        [-122 + 22 * cos(a), 143 + 22 * sin(a), -127, 6, 2],
        [-122 + 25 * cos(a), 143 + 25 * sin(a), -126, 0.1],
      ],
      silver,
      "Filigree",
      10,
      9,
    );
  }
  bead(halo, -122, 143, -122, 7, gold);
  star(halo, -122, 143, -115, 5);
  star(halo, 36, 81, -142, 8, 4, 0.26, 0xffebbe, 13);
  for (const side of S) {
    const wing = joint(head, side < 0 ? "PinionR" : "PinionL", [side * 130, 288, 32]);
    for (let j = 0; j < 7; j++) {
      const a = 0.34 + j * 0.212,
        L = 119 - j * 11,
        x = 135 + j * 1.5,
        z = 26 + j * 3;
      const plume = [
        [125 * side, 298, z, 1],
        [side * (x + L * sin(a) * 0.29), 286 - L * cos(a) * 0.31, z, 13, 7],
        [side * (x + L * sin(a) * 0.74), 284 - L * cos(a) * 0.72, z + 4, 10, 6],
        [side * (x + L * sin(a)), 288 - L * cos(a), z + 1, 0.1],
      ];
      sweep(
        wing,
        plume,
        (s, c, t) => tint(tint(0x8d8bc3, 0xfffeff, 0.17 + 0.8 * t + 0.29 * c), 0x544d83, pow(abs(s), 12) * 0.7),
        "Plumage",
        12,
        15,
      );
      stroke(
        wing,
        plume.map(([x, y, z], i) => [x, y, z + [2, 8, 7, 1][i], i === 3 ? 0.1 : 0.6]),
        0xa2a6d5,
      );
    }
    sweep(
      wing,
      [
        [125 * side, 297, 8, 3],
        [155 * side, 312, 6, 15, 6],
        [175 * side, 333, 0, 19, 8],
        [150 * side, 328, 0, 1],
      ],
      silver,
      "Silk",
    );
    sweep(
      wing,
      [
        [138 * side, 311, 1, 3],
        [156 * side, 351, 0, 5, 3],
        [186 * side, 388, 20, 6, 2],
        [196 * side, 423, 31, 10, 2],
        [202 * side, 433, 30, 0.2],
      ],
      silver,
      "Silk",
    );
    bead(wing, 136 * side, 296, 55, 9, gold);
    bead(wing, 136 * side, 296, 61, 6, 0x80cfff);
    const drop = joint(wing, side < 0 ? "ChimeR" : "ChimeL", [135 * side, 296, 56]);
    for (let i = 0; i <= 6; i++) bead(drop, (136 + 1.25 * i) * side, 305 + i * 8, 58, 3.7);
    bead(drop, 144 * side, 359, 58, 6.8, gold);
    bead(drop, 144 * side, 358, 64, 4.6, 0x99d8ff);
    for (let j = -2; j <= 2; j++)
      sweep(
        drop,
        [
          [144 * side + j, 363, 58, 0.3],
          [144 * side + 2 * j, 385, 58, 2.9],
          [144 * side + 4 * j, 418 - abs(j), 57, 2.8],
        ],
        silver,
        "Silk",
        6,
        8,
      );
  }
}
export function portrait(torso) {
  const head = joint(torso, "Head", [0, 421, 6]);
  face(head);
  hair(head);
  jewellery(head);
}
