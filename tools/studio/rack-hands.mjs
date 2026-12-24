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
      if (!right) return 1;
      return 1; // Driven continuously via analytical 2-bone IK for distinct 摸切 (tsumogiri) vs 手切 (tedashi)!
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
  const head = model.getObjectByName("Head");
  const joints = arms.flatMap(arm => [arm.shoulder, arm.elbow, arm.wrist]).concat(head ? [head] : []);
  const saved = joints.map(j => j.quaternion.clone());
  let applied = false;
  let row, before;
  let discardMode = { drawn: true, cutRatio: 1.0 };
  return {
    setRow(next) { row = next; },
    setDiscard(next) {
      const isDrawn = next?.drawn !== false;
      discardMode = {
        drawn: isDrawn,
        cutRatio: isDrawn ? 1.0 : MathUtils.clamp(next?.cutRatio ?? 0.42, 0.0, 0.82)
      };
    },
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
        if (right && (key === "Discard" || key === "Reach")) {
          // Two unmistakable 3D discard motions:
          //   1) 摸切 (discardMode.drawn = true): pick straight up from outer right-hand drawn slot (activeRow.end) & push directly onto river!
          //   2) 手切 (discardMode.drawn = false): sweep inward across rack to interior tile slot (cutX), pluck HIGH UP over standing tiles, then arc onto river!
          const activeRow = before ?? row;
          const restFlank = row.end + 0.53;
          const behindRest = seat === 1 ? 1 : 0;
          const restX = MathUtils.lerp(restFlank, 1.95, behindRest);
          const restY = 0.247 + behindRest * 0.065;
          const restZ = row.z + 0.63 + 0.61 * behindRest;
          const p = MathUtils.clamp(time / Math.max(0.01, duration), 0, 1);

          let tx, ty, tz, pitchAdd = 0, yawAdd = 0;
          if (discardMode.drawn) {
            // Mode 1: 摸切 — pick directly from outer drawn slot (activeRow.end) & flick forward
            const pickX = activeRow.end + 0.04;
            const releaseX = activeRow.end * 0.54;
            const liftUp = ease(p, 0.0, 0.20);
            const pushOut = ease(p, 0.16, 0.49);
            const ret = ease(p, 0.56, 0.96);
            const actX = MathUtils.lerp(pickX, releaseX, pushOut);
            const actY = 0.30 + 0.86 * liftUp - 0.16 * ease(p, 0.36, 0.52);
            const actZ = row.z + 0.18 - 1.72 * pushOut;
            tx = MathUtils.lerp(MathUtils.lerp(restX, actX, liftUp), restX, ret);
            ty = MathUtils.lerp(MathUtils.lerp(restY, actY, liftUp), restY, ret);
            tz = MathUtils.lerp(MathUtils.lerp(restZ, actZ, liftUp), restZ, ret);
            pitchAdd = 0.34 * pushOut * (1 - ret);
          } else {
            // Mode 2: 手切 — Beat 1: sweep inward across standing tiles to cutX & dip slightly to pinch; Beat 2: pluck HIGH UP over wall & arc forward
            const innerEnd = activeRow.end - (activeRow.gap || 0.82);
            const cutX = MathUtils.lerp(activeRow.start + 0.32, Math.max(activeRow.start + 0.5, innerEnd - 0.42), discardMode.cutRatio);
            const releaseX = cutX * 0.35;
            const reachIn = ease(p, 0.0, 0.22);
            const pluckUp = ease(p, 0.18, 0.36) * (1 - ease(p, 0.42, 0.58));
            const pushOut = ease(p, 0.24, 0.50);
            const ret = ease(p, 0.58, 0.97);
            const actX = MathUtils.lerp(cutX, releaseX, pushOut);
            const actY = 0.32 + 0.66 * reachIn + 0.52 * pluckUp + 0.28 * pushOut - 0.20 * ease(p, 0.40, 0.54);
            const actZ = row.z + 0.14 - 1.78 * pushOut;
            tx = MathUtils.lerp(MathUtils.lerp(restX, actX, reachIn), restX, ret);
            ty = MathUtils.lerp(MathUtils.lerp(restY, actY, reachIn), restY, ret);
            tz = MathUtils.lerp(MathUtils.lerp(restZ, actZ, reachIn), restZ, ret);
            pitchAdd = (0.38 * pushOut - 0.14 * pluckUp) * (1 - ret);
            yawAdd = 0.18 * reachIn * (1 - pushOut) * (1 - ret);
            if (head) {
              const glance = ease(p, 0.02, 0.20) * (1 - ease(p, 0.38, 0.66));
              head.rotateY(glance * MathUtils.clamp((activeRow.end - cutX) * 0.055, 0.08, 0.28));
              head.rotateX(glance * 0.09);
            }
          }
          const target = new Vector3(tx, ty, tz).applyAxisAngle(yAxis, direction);
          const orientation = new Quaternion().setFromAxisAngle(yAxis, direction + Math.PI + arm.side * 0.13 + yawAdd);
          orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.486 + pitchAdd));
          placeArm(arm, target, orientation, 1.0);
          continue;
        }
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
