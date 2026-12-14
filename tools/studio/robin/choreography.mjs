// Bake the FK / two-link IK controls once, offline, into glTF animations.
// Runtime playback relies on the GLB clips, not a custom shader skeleton.
import {
  AnimationClip,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
  NumberKeyframeTrack,
  Float32BufferAttribute,
} from "three";
import { mix, sin, cos, tau, pi, soft, clamp, bell, S } from "./sculpt.mjs";
const down = new Vector3(0, -1, 0);
function reach(upper, lower, palm, s, x, y, z, tilt, roll, twist = 0) {
  const axis = new Vector3(x - upper.position.x, y, z);
  const L = lower.position.length(),
    l = palm.position.length();
  const d = Math.min(L + l - 0.002, Math.max(0.08, axis.length()));
  axis.normalize();
  const aim = new Vector3(s * 0.52, -0.84, 0.23);
  aim.addScaledVector(axis, -aim.dot(axis)).normalize();
  const a = (d * d + L * L - l * l) / (2 * d);
  const elbow = axis
    .clone()
    .multiplyScalar(a)
    .addScaledVector(aim, Math.sqrt(Math.max(0, L * L - a * a)));
  upper.quaternion.setFromUnitVectors(down, elbow.clone().normalize());
  lower.quaternion
    .setFromUnitVectors(down, axis.multiplyScalar(d).sub(elbow).normalize())
    .premultiply(upper.quaternion.clone().invert());
  palm.rotation.set(tilt, twist, roll, "YXZ");
  palm.quaternion.premultiply(upper.quaternion.clone().multiply(lower.quaternion).invert());
}
// Bend the two outer knuckles as well as the finger base for a closed fist.
// Compute the folded shape in finger-local space, including the nail vertices.
function curledFingers(root) {
  const xAxis = new Vector3(1, 0, 0);
  [0.057, 0.063, 0.058, 0.046].forEach((len, j) => {
    const near = new Vector3(0, -len * 0.43, 0.001);
    const far = new Vector3(0, -len * 0.79, -0.003);
    root.getObjectByName("Finger" + j + "R").children.forEach(m => {
      const g = m.geometry, src = g.attributes.position, offsets = [];
      for (let i = 0; i < src.count; ++i) {
        const point = new Vector3().fromBufferAttribute(src, i);
        const along = -point.y / len;
        const folded = point.clone();
        folded.sub(far).applyAxisAngle(xAxis, 0.59 * soft((along - 0.71) / 0.15)).add(far);
        folded.sub(near).applyAxisAngle(xAxis, 1.54 * soft((along - 0.34) / 0.19)).add(near);
        folded.x *= 1 - 0.88 * soft(along);
        offsets.push(...folded.sub(point).toArray());
      }
      g.morphTargetsRelative = true;
      g.morphAttributes.position = [new Float32BufferAttribute(offsets, 3)];
      m.updateMorphTargets();
    });
  });
}
function drape(root) {
  const skirt = root.getObjectByName("Petticoat");
  skirt.children.forEach((m) => {
    const g = m.geometry,
      src = g.attributes.position,
      deltas = [];
    for (let i = 0; i < src.count; i++) {
      const x = src.getX(i),
        y = src.getY(i),
        z = src.getZ(i);
      const k = soft((z + 0.05) / 0.123),
        length = Math.max(0, 0.058 - y);
      const rise = k * soft(length / 0.07);
      const layer = { Silk: 0.005, Velvet: 0.021, Filigree: 0.026, Stars: 0.026 }[m.material.name] ?? 0;
      const h =
        0.072 +
        0.17 * (z - 0.05) +
        layer -
        length * 0.19 -
        0.11 * soft((Math.abs(x) - 0.127) / 0.1) -
        0.1 * soft((length - 0.27) / 0.08);
      deltas.push(0, rise * (h - y), k * length * 0.83);
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new Float32BufferAttribute(deltas, 3)];
    m.updateMorphTargets();
  });
}
const duration = {
  Idle: 6.4,
  Seat: 6.4,
  Blink: 0.24,
  Wave: 2.1,
  Draw: 0.64,
  Discard: 0.93,
  Reach: 1.04,
  Meld: 1.02,
  Win: 2.8,
  Celebrate: 3.18,
  Jump: 2.42,
};
function pose(nodes, kind, t) {
  const T = duration[kind],
    v = t / T,
    u = (t * tau) / 6.4;
  if (kind === "Blink") {
    const w = soft(t / 0.085) * soft((T - t) / 0.115);
    for (const tag of ["L", "R"]) {
      const eye = nodes["Eye" + tag];
      eye.scale.set(1 - 0.9999 * soft((w - 0.88) / 0.11), 1 - 0.9999 * w, 1 - 0.9999 * soft((w - 0.88) / 0.11));
      nodes["Lid" + tag].scale.setScalar(0.0001 + 0.9999 * soft((w - 0.67) / 0.25));
    }
    return;
  }
  const stand = ["Idle", "Wave", "Jump"].includes(kind);
  const idle = kind === "Idle" || kind === "Seat";
  const celebration = kind === "Celebrate" || kind === "Jump";
  const throwTile = kind === "Discard" || kind === "Reach",
    meld = kind === "Meld",
    wave = kind === "Wave",
    win = kind === "Win";
  const lift = soft(t / 0.39) * soft((T - t) / 0.43);
  const seat = stand ? 0 : celebration ? 1 - lift : 1;
  const active = soft(v * 4) * soft((1 - v) * 3.1);
  // One upbeat bounce into a held cheer, with a small follow-through.
  const clock = clamp((t - (stand ? 0.06 : 0.36)) / 0.86);
  const phase = clock,
    air = celebration ? Math.max(0, sin(((phase - 0.12) * pi) / 0.76)) * lift : 0;
  const dip = celebration ? (bell(phase - 0.09, 0.105) + 0.55 * bell(phase - 0.91, 0.1)) * lift : 0;
  const smile = wave
    ? active
    : celebration
      ? lift
      : win || meld
        ? 0.86 * active
        : kind === "Reach"
          ? 0.34 * active
          : 0;
  const cheer = celebration ? lift : 0;
  const punch = soft((phase - 0.12) / 0.32);
  const draw = kind === "Draw" ? soft(t / 0.19) * soft((T - t) / 0.4) : 0;
  const tip = throwTile ? soft(t / 0.405) * soft((T - t) / 0.45) : 0;
  const tilt = idle ? 0.022 * sin(u) : 0;
  const hips = nodes.Hips,
    torso = nodes.Spine,
    head = nodes.Head;
  hips.position.set(0.025 * cheer, 0.817 - seat * 0.366 + 0.074 * air - 0.035 * dip, -0.038 * lift * (stand ? 0 : 1));
  for (const m of nodes.Petticoat.children) m.morphTargetInfluences[0] = seat;
  for (const s of S) {
    const tag = s === -1 ? "R" : "L";
    const bend = 0.29 * dip + 0.25 * air;
    nodes["Hip" + tag].rotation.set(-1.44 * seat - bend, 0, s * 0.028 * seat);
    nodes["Knee" + tag].rotation.x = 1.44 * seat + 2 * bend;
    nodes["Ankle" + tag].rotation.x = -bend + 0.39 * air;
  }
  torso.rotation.set(
    0.035 * seat + 0.069 * tip + 0.085 * (meld ? active : 0) + 0.1 * dip - 0.055 * air,
    throwTile ? -0.06 * tip : meld ? 0.16 * active : tilt,
    0.5 * tilt - 0.085 * cheer + draw * 0.016,
  );
  torso.position.y = 0.058 + (idle ? 0.0035 * sin(2 * u) : 0);
  head.rotation.set(
    -0.04 - seat * 0.07 + (idle ? 0.023 * sin(2 * u) : 0.044 * tip) - 0.12 * air + draw * 0.06,
    tilt * 3 - 0.146 * draw + (meld ? 0.25 * active : throwTile ? -0.08 * tip : 0),
    -0.025 + tilt * 1.6 + 0.1 * smile,
  );
  nodes.Orrery.position.y = 0.201 + (idle ? 0.004 * sin(2 * u) : 0.011 * air);
  nodes.Orrery.rotation.z = tilt;
  nodes.Sing.scale.setScalar(0.0001 + 0.9999 * smile);
  nodes.Smile.scale.setScalar(1 - 0.9999 * soft(smile * 5));
  nodes.Charm.rotation.x = -seat * 0.89 - 0.19 * air;
  nodes.Charm.rotation.z = tilt * 2 + 0.17 * tip;
  for (const s of S) {
    const tag = s < 0 ? "R" : "L",
      playing = s === -1;
    const upper = nodes["Shoulder" + tag],
      lower = nodes["Elbow" + tag],
      hand = nodes["Hand" + tag];
    const sway = idle ? 0.038 * sin(2 * u + s * 0.65) : 0.068 * tip + 0.08 * air;
    nodes["Cascade" + tag].rotation.set(0.24 + 0.08 * seat + 0.09 * air + 0.034 * tip + 0.35 * sway, 0, s * sway);
    nodes["Curl" + tag].rotation.set(-0.049 - 0.13 * air - 0.24 * tip, 0, s * (-0.033 + 0.75 * sway));
    nodes["Chime" + tag].rotation.set(-0.055 - tip * 0.11, 0, s * (sway + 0.05 * air));
    nodes["Pinion" + tag].rotation.z = s * 0.07 * air;
    let x = s * mix(0.268, 0.428, seat),
      y = mix(-0.388, -0.148, seat),
      z = mix(0.05, 0.21, seat);
    let pitch = mix(-0.21, -1.49, seat),
      roll = s * 0.19 * (1 - seat),
      twist = s * 0.28 * seat,
      curl = 0.13;
    const move = (w, xx, yy, zz, p, r = 0, h = 0) => {
      x = mix(x, xx, w);
      y = mix(y, yy, w);
      z = mix(z, zz, w);
      pitch = mix(pitch, p, w);
      roll = mix(roll, r, w);
      twist = mix(twist, h, w);
    };
    if (idle && !seat) {
      x += s * 0.004 * sin(2 * u);
      z += 0.004 * cos(2 * u);
    }
    if (playing && throwTile) {
      const up = soft(t / 0.18) * soft((T - t) / 0.28);
      move(up, -0.166 + 0.07 * tip, 0.061 - 0.04 * tip, 0.119 + 0.266 * tip, -1.65 + 0.42 * tip, -0.055, 0.14);
      curl = 0.17 + 0.62 * soft((0.51 - t) / 0.11) * up;
    } else if (playing && kind === "Draw") {
      move(draw, -0.482, -0.118, 0.193, -1.49, -0.11, -0.33);
      curl += draw * 0.15;
    } else if (playing && meld) {
      const slide = soft((t - 0.13) / 0.42),
        lift = soft(t / 0.19) * soft((T - t) / 0.4);
      move(lift, -0.082 - 0.302 * slide, -0.02, 0.289 - 0.058 * slide, -1.17, -0.22, -0.65);
      curl += 0.24 * active;
    } else if (playing && wave) {
      move(active, -0.313, 0.154, 0.133, -3.09, -0.22 + 0.44 * sin(t * 14.5), 0.08);
      curl = 0.08;
    } else if (win) {
      move(active, s * 0.105, 0.003, 0.16, -2.85, -s * 0.36, -0.13 * s);
      curl = active * 0.88;
    } else if (celebration && playing) {
      // Right fist winds up beside the cheek, then punches up on the jump.
      const pump = punch + 0.052 * sin(14 * (phase - 0.42)) * air;
      move(cheer, -0.21 - 0.077 * pump, -0.015 + 0.377 * pump, 0.135 - 0.074 * pump,
           -2.83 - 0.31 * pump, 0.14 + 0.26 * pump, -0.71);
      curl = 0.13 + 1.53 * cheer;
    } else if (celebration) {
      // Left elbow out, heel of the palm on the waist, fingers facing in.
      move(cheer, 0.129, -0.187, 0.044, -0.54, -0.60, -0.28);
      curl += 0.21 * cheer;
    }
    reach(upper, lower, hand, s, x, y, z, pitch, roll, twist);
    const fist = playing ? cheer : 0;
    for (let j = 0; j < 4; j++) {
      const finger = nodes["Finger" + j + tag];
      const knuckle = mix(curl * (0.7 + 0.14 * j), 1.19 + 0.055 * j, fist);
      finger.rotation.set(knuckle, 0, s * (j - 1.6) * (0.046 + 0.12 * smile) * (1 - cheer));
      if (playing) for (const mesh of finger.children) mesh.morphTargetInfluences[0] = fist;
    }
    nodes["Thumb" + tag].rotation.set(mix(curl * 0.7, 0.08, fist), 1.32 * fist, -0.15 * fist);
  }
}
export function bake(root) {
  drape(root);
  curledFingers(root);
  const nodes = {};
  root.traverse((n) => (nodes[n.name] = n));
  const channels = [];
  for (const n of Object.values(nodes)) {
    if (n.isGroup) for (const k of ["position", "scale", "quaternion"]) channels.push({ n, k });
    if (n.morphTargetInfluences) channels.push({ n, k: "morphTargetInfluences" });
  }
  const sample = (c) => c.n[c.k].toArray?.() ?? [...c.n[c.k]];
  pose(nodes, "Idle", 0);
  pose(nodes, "Blink", 0);
  const rest = channels.map(sample);
  const clips = Object.entries(duration).map(([name, T]) => {
    const N = name === "Blink" ? 16 : Math.ceil(T * (T > 4 ? 12 : 30));
    const times = Array.from({ length: N + 1 }, (_, i) => (i * T) / N);
    const trackRows = channels.map(() => []);
    for (const t of times) {
      pose(nodes, name, t);
      channels.forEach((c, i) => trackRows[i].push(...sample(c)));
    }
    const tracks = [];
    channels.forEach(({ n, k }, i) => {
      const eye = /^(Eye|Lid)[LR]$/.test(n.name);
      if (eye !== (name === "Blink")) return;
      const data = trackRows[i];
      if (data.every((v, j) => Math.abs(v - rest[i][j % rest[i].length]) < 0.000001)) return;
      const Type =
        k === "quaternion"
          ? QuaternionKeyframeTrack
          : k === "morphTargetInfluences"
            ? NumberKeyframeTrack
            : VectorKeyframeTrack;
      tracks.push(new Type(n.name + "." + k, times, data));
    });
    return new AnimationClip(name, T, tracks).optimize();
  });
  pose(nodes, "Idle", 0);
  pose(nodes, "Blink", 0);
  return clips;
}
