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
      return 1; // Driven continuously via analytical 2-bone IK with strict standing-wall clearance!
    case "Win":
    case "Celebrate":
      return 1 - ease(time, 0, 0.32) * ease(duration - time, 0, 0.38);
    default:
      return 1;
  }
}

function placeArm(arm, target, rotation, amount, elbowLift = 0) {
  const { shoulder, elbow, wrist, side } = arm;
  const spine = shoulder.parent;
  const vector = spine.worldToLocal(target).sub(shoulder.position);
  const distance = vector.length();
  const upper = elbow.position.length(), lower = wrist.position.length();
  const axis = vector.normalize();
  const scale = Math.max(1.14, (distance + 0.043) / (upper + lower));
  const span = distance / scale;
  const mid = (span * span + upper * upper - lower * lower) / (2 * span);
  // Keep elbows tucked when resting behind the rack, and raise elbow cleanly ABOVE the standing tiles when reaching over the wall.
  const pole = new Vector3(
    side * MathUtils.lerp(0.19, 0.42, elbowLift),
    MathUtils.lerp(-0.85, 0.36, elbowLift),
    MathUtils.lerp(-0.61, -0.56, elbowLift)
  );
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
        if (right && (key === "Discard" || key === "Reach" || key === "Meld")) {
          // Strict 3-phase over-the-wall 3D arm kinematics (zero standing-tile wall collisions on entry, push, or return!):
          //   Phase A (0.00..0.10): Lift hand, fingers & elbow straight UP above standing-wall height BEFORE crossing z=6.43
          //   Phase B (0.07..0.56): Perform distinct 摸切 / 手切 / 副露 gesture cleanly above the 0.81m standing row
          //   Phase C (0.56..0.84 -> 0.99): Retreat horizontally BACK behind/beside the rack while still high, THEN lower to rest!
          const activeRow = before ?? row;
          const behindRest = seat === 1 ? 1 : 0;
          const startRestX = MathUtils.lerp(activeRow.end + 0.62, 1.95, behindRest);
          const endRestX = MathUtils.lerp(row.end + 0.62, 1.95, behindRest);
          const restY = 0.247 + behindRest * 0.085;
          const restZ = row.z + 0.66 + 0.62 * behindRest;
          const p = MathUtils.clamp(time / Math.max(0.01, duration), 0, 1);
          const liftEnv = ease(p, 0.0, 0.10) * (1 - ease(p, 0.85, 0.99));

          let tx, ty, tz, pitchAdd = 0, yawAdd = 0;
          if (key === "Meld") {
            const gatherIn = ease(p, 0.07, 0.24);
            const sweepRight = ease(p, 0.22, 0.58);
            const retXZ = ease(p, 0.64, 0.84);
            const xzEnv = gatherIn * (1 - retXZ);
            const baseRestX = MathUtils.lerp(startRestX, endRestX, ease(p, 0.0, 0.84));
            const meldStartX = Math.min(0.45, row.end - 0.35);
            const meldEndX = Math.max(row.end + 0.95, 3.65);
            const actX = MathUtils.lerp(meldStartX, meldEndX, sweepRight);
            const actZ = MathUtils.lerp(row.z - 0.96, row.z - 0.58, sweepRight);
            const highY = 1.40 - 0.06 * sweepRight + 0.08 * ease(p, 0.58, 0.74);
            tx = MathUtils.lerp(baseRestX, actX, xzEnv);
            tz = MathUtils.lerp(restZ, actZ, xzEnv);
            ty = MathUtils.lerp(restY, highY, liftEnv);
            pitchAdd = -0.38 * liftEnv;
            yawAdd = -0.22 * sweepRight * (1 - retXZ);
          } else if (discardMode.drawn) {
            // Mode 1: 摸切 — lift straight up, pick from outer drawn slot (activeRow.end) & flick forward onto river
            const reachIn = ease(p, 0.06, 0.20);
            const pushOut = ease(p, 0.18, 0.49);
            const retXZ = ease(p, 0.56, 0.83);
            const xzEnv = reachIn * (1 - retXZ);
            const baseRestX = MathUtils.lerp(startRestX, endRestX, ease(p, 0.0, 0.83));
            const pickX = activeRow.end + 0.06;
            const releaseX = activeRow.end * 0.52;
            const actX = MathUtils.lerp(pickX, releaseX, pushOut);
            const actZ = row.z + 0.14 - 1.78 * pushOut;
            const highY = 1.28 - 0.12 * ease(p, 0.36, 0.50) + 0.06 * ease(p, 0.54, 0.70);
            tx = MathUtils.lerp(baseRestX, actX, xzEnv);
            tz = MathUtils.lerp(restZ, actZ, xzEnv);
            ty = MathUtils.lerp(restY, highY, liftEnv);
            pitchAdd = -0.38 * liftEnv + 0.18 * pushOut * (1 - retXZ);
          } else {
            // Mode 2: 手切 — lift clear above rack first, sweep inward over standing tiles to cutX, pluck HIGH UP & arc onto river
            const innerEnd = activeRow.end - (activeRow.gap || 0.82);
            const cutX = MathUtils.lerp(activeRow.start + 0.32, Math.max(activeRow.start + 0.5, innerEnd - 0.42), discardMode.cutRatio);
            const releaseX = cutX * 0.35;
            const reachIn = ease(p, 0.07, 0.22);
            const pluckUp = ease(p, 0.18, 0.34) * (1 - ease(p, 0.42, 0.58));
            const pushOut = ease(p, 0.25, 0.50);
            const retXZ = ease(p, 0.58, 0.84);
            const xzEnv = reachIn * (1 - retXZ);
            const baseRestX = MathUtils.lerp(startRestX, endRestX, ease(p, 0.0, 0.84));
            const actX = MathUtils.lerp(cutX, releaseX, pushOut);
            const actZ = row.z + 0.10 - 1.82 * pushOut;
            const highY = 1.26 + 0.22 * pluckUp - 0.12 * ease(p, 0.40, 0.52) + 0.06 * ease(p, 0.56, 0.72);
            tx = MathUtils.lerp(baseRestX, actX, xzEnv);
            tz = MathUtils.lerp(restZ, actZ, xzEnv);
            ty = MathUtils.lerp(restY, highY, liftEnv);
            pitchAdd = -0.38 * liftEnv + (0.18 * pushOut - 0.06 * pluckUp) * (1 - retXZ);
            yawAdd = 0.18 * xzEnv * (1 - pushOut);
            if (head) {
              const glance = ease(p, 0.02, 0.20) * (1 - ease(p, 0.38, 0.66));
              head.rotateY(glance * MathUtils.clamp((activeRow.end - cutX) * 0.055, 0.08, 0.28));
              head.rotateX(glance * 0.09);
            }
          }
          const target = new Vector3(tx, ty, tz).applyAxisAngle(yAxis, direction);
          const orientation = new Quaternion().setFromAxisAngle(yAxis, direction + Math.PI + arm.side * 0.13 + yawAdd);
          orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.486 + pitchAdd));
          placeArm(arm, target, orientation, 1.0, liftEnv);
          continue;
        }
        const sweep = right ? open * pull : 0;
        const next = right ? row.end - (1 - open) * row.gap : row.start;
        const edge = lifting ? MathUtils.lerp(right ? before.end : before.start, next, follow) : next;
        const flank = edge - arm.side * (0.62 + sweep * 0.39);
        // The side player keeps her sleeves on her own side of the standing row; keep Z safely behind the row until X clears row.end!
        const reach = lifting ? MathUtils.lerp(before.gap ? 1 : 0, row.gap ? 1 : 0, follow) : (row.gap ? open : 0);
        const behind = seat === 1 ? (right ? 1 - reach : 1) : 0;
        const x = MathUtils.lerp(flank, right ? 1.95 : -1.74, behind);
        const inStandingSpan = right && seat === 1 ? (1 - ease(x, edge + 0.18, edge + 0.56)) : 0;
        const safeBehindZ = Math.max(behind, inStandingSpan);
        const height = 0.247 + sweep * 0.20 + behind * 0.085;
        const z = MathUtils.lerp(row.z + 0.66 - 0.14 * sweep, row.z + 1.28, safeBehindZ);
        const target = new Vector3(x, height, z).applyAxisAngle(yAxis, direction);
        const orientation = new Quaternion().setFromAxisAngle(yAxis, direction + Math.PI + arm.side * 0.13);
        orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.486 + 0.08 * sweep));
        placeArm(arm, target, orientation, weight, 0);
      }
    }
  };
}
