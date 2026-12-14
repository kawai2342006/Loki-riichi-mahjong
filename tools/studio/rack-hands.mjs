import { MathUtils, Quaternion, Vector3 } from "three";

const down = new Vector3(0, -1, 0);
const yAxis = new Vector3(0, 1, 0);
const ease = MathUtils.smoothstep;

// Targets are measured in the owner's tile row. Positive x is the drawn end.
// The hand moves first. After the tile appears, both travel the last few cm together.
export function drawMotion(t) {
  const open = ease(t, 0, 0.34);
  const pull = 1 - ease(t, 0.34, 0.85);
  return { open, pull, visible: t >= 0.30 };
}

function restWeight(key, time, duration, right) {
  switch (key) {
    case "Discard":
    case "Reach":
    case "Meld":
      if (!right) return 1;
      return 1 - ease(time, 0, 0.22) * ease(duration - time, 0, 0.32);
    case "Win":
    case "Celebrate":
      return 1 - ease(time, 0, 0.32) * ease(duration - time, 0, 0.38);
    default:
      return 1;
  }
}

function placeArm(arm, target, rotation, amount) {
  const { shoulder, elbow, wrist, side } = arm;
  const spine = shoulder.parent;
  const vector = spine.worldToLocal(target).sub(shoulder.position);
  const distance = vector.length();
  const upper = elbow.position.length(), lower = wrist.position.length();
  const axis = vector.normalize();
  const scale = Math.max(1.14, (distance + 0.043) / (upper + lower));
  const span = distance / scale;
  const mid = (span * span + upper * upper - lower * lower) / (2 * span);
  // Keep elbows just outside the table lip when the hand comes close to the body.
  const pole = new Vector3(side * 0.19, -0.85, -0.61);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const bend = axis.clone().multiplyScalar(mid)
    .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - mid * mid)));
  const face = new Quaternion().setFromUnitVectors(down, bend.clone().normalize());
  const forearm = new Quaternion().setFromUnitVectors(down, axis.multiplyScalar(span).sub(bend).normalize());
  const palm = spine.getWorldQuaternion(new Quaternion()).invert().multiply(rotation);
  // Blend into the baked gesture as the hand leaves the felt.
  shoulder.quaternion.slerp(face, amount);
  elbow.quaternion.slerp(face.invert().multiply(forearm), amount);
  wrist.quaternion.slerp(forearm.invert().multiply(palm), amount);
  const length = MathUtils.lerp(1, scale, amount);
  shoulder.scale.setScalar(length);
  wrist.scale.setScalar(1 / length);
}

export function rackHands(model, seat) {
  const direction = seat * Math.PI / 2;
  const arms = [-1, 1].map(side => {
    const suffix = side < 0 ? "R" : "L";
    const shoulder = model.getObjectByName("Shoulder" + suffix);
    const elbow = model.getObjectByName("Elbow" + suffix);
    const wrist = model.getObjectByName("Hand" + suffix);
    return { side, shoulder, elbow, wrist };
  });
  // Restore the mixer pose before advancing it. Three skips unmodified tracks.
  const joints = arms.flatMap(arm => [arm.shoulder, arm.elbow, arm.wrist]);
  const saved = joints.map(j => j.quaternion.clone());
  let applied = false;
  let row, before;
  return {
    setRow(next) { row = next; },
    startGesture() { before = row; },
    restore() {
      if (!applied) return;
      joints.forEach((joint, index) => {
        joint.quaternion.copy(saved[index]);
        joint.scale.setScalar(1);
      });
      applied = false;
    },
    apply(key, time, duration) {
      if (!row) return;
      joints.forEach((joint, index) => saved[index].copy(joint.quaternion));
      applied = true;
      const { open, pull } = drawMotion(key === "Draw" ? time / duration : 1);
      // Discards and calls change the rack at gesture start. Leave the palm
      // at its last contact until the baked lift takes it clear of the row.
      const lifting = before && (key === "Discard" || key === "Reach" || key === "Meld");
      const follow = lifting ? ease(time, 0, key === "Meld" ? 0.46 : 0.22) : 1;
      for (const arm of arms) {
        const right = arm.side < 0;
        const weight = restWeight(key, time, duration, right);
        if (!weight) continue;
        const sweep = right ? open * pull : 0;
        const next = right ? row.end - (1 - open) * row.gap : row.start;
        const edge = lifting ? MathUtils.lerp(right ? before.end : before.start, next, follow) : next;
        const flank = edge - arm.side * (0.53 + sweep * 0.39);
        // The side player keeps her sleeves on her own side of the standing row.
        const reach = lifting ? MathUtils.lerp(before.gap ? 1 : 0, row.gap ? 1 : 0, follow) : (row.gap ? open : 0);
        const behind = seat === 1 ? (right ? 1 - reach : 1) : 0;
        const x = MathUtils.lerp(flank, right ? 1.95 : -1.74, behind);
        const height = 0.247 + sweep * 0.20 + behind * 0.065;
        const target = new Vector3(x, height, row.z + 0.63 - 0.14 * sweep + 0.61 * behind).applyAxisAngle(yAxis, direction);
        const orientation = new Quaternion().setFromAxisAngle(yAxis, direction + Math.PI + arm.side * 0.13);
        orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.486 + 0.08 * sweep));
        placeArm(arm, target, orientation, weight);
      }
    }
  };
}
