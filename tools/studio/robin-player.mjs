import { AnimationClip, AnimationMixer, LoopOnce, Vector3 } from "three";

import { rackHands } from "./rack-hands.mjs";

export const kohakuUrl = "./assets/studio/models/parlor/kohaku-blender.glb?v=20261214-b1";
export const robinUrl = "./assets/studio/models/parlor/robin.glb?v=20261214-r2";
const cueClip = {
  draw: "Draw",
  discard: "Discard",
  reach: "Reach",
  chi: "Meld",
  pon: "Meld",
  daiminkan: "Meld",
  ankan: "Meld",
  kakan: "Meld",
  ron: "Win",
  tsumo: "Win",
  reveal: "Celebrate",
};

// A narrow, blue-violet falloff along the silhouette. Keep the gem irises
// and ink strokes untouched. The GLB also works with plain glTF unlit shading.
function addLinework(material) {
  if (!["Porcelain", "Periwinkle", "Plumage", "Silk", "Velvet", "Filigree"].includes(material.name)) return;
  material.onBeforeCompile = (shader) => {
    const varying = "varying float rimAngle;\n";
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
      #include <project_vertex>
      vec3 viewDirection = isOrthographic ? vec3(0.,0.,1.) : normalize(-mvPosition.xyz);
      rimAngle = dot(normalize(normalMatrix * normal), viewDirection);
    `,
      );
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      float contour = 1. - smoothstep(.03, .20, abs(rimAngle));
      outgoingLight *= mix(vec3(1.), vec3(.38,.38,.57), contour);
      #include <opaque_fragment>
    `,
      );
  };
}

// All pose and expression data live inside the GLB. One clock for the fingers
// and the tile avoids independent setTimeouts drifting on a slow GPU.
export function createRobin(gltf, preview = false, seat = 2) {
  const model = gltf.scene;
  const grip = model.getObjectByName("GripR");
  const mixer = new AnimationMixer(model);
  const clips = new Map(gltf.animations.map((clip) => [clip.name, clip]));
  const materials = new Set(),
    geometry = new Set(),
    textures = new Set();
  model.traverse((node) => {
    if (!node.isMesh) return;
    geometry.add(node.geometry);
    const m = node.material;
    m.toneMapped = false;
    if (!materials.has(m)) addLinework(m);
    materials.add(m);
    if (m.map) textures.add(m.map);
  });
  function dispose() {
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    model.removeFromParent();
    for (const item of [...geometry, ...materials, ...textures]) item.dispose();
  }
  if (!grip || ["Idle", "Seat", "Blink", "Wave", "Jump", ...Object.values(cueClip)].some((k) => !clips.has(k))) {
    dispose();
    throw Error("Incomplete Robin actor");
  }
  if (preview) {
    // Keep feet grounded when previewing table gestures on the standing figure.
    for (const k of ["Discard", "Meld"]) {
      const raw = clips.get(k);
      clips.set(
        k,
        new AnimationClip(
          k,
          raw.duration,
          raw.tracks.filter((track) => !/^(Hip|Knee|Ankle|Petticoat)/.test(track.name)),
        ),
      );
    }
  } else {
    if (seat === 1) {
      model.scale.setScalar(6.57);
      model.position.set(8.81, -3.83, 0.04);
      model.rotation.y = -Math.PI / 2 + 0.24;
    } else {
      model.scale.setScalar(7.52);
      model.position.set(0, -4.15, -8.64);
    }
  }
  const seated = preview ? null : rackHands(model, seat);
  const previewShoulderR = model.getObjectByName("ShoulderR");
  const previewHead = model.getObjectByName("Head");
  const idle = mixer.clipAction(clips.get(preview ? "Idle" : "Seat"));
  const blink = mixer.clipAction(clips.get("Blink")).setLoop(LoopOnce, 1);
  let action = null,
    key = null,
    done = null,
    blinkDone = null,
    delay = 0,
    discardDrawn = true;
  const finish = () => {
    action?.stop();
    const cb = done;
    key = action = done = null;
    delay = 0;
    idle.reset().play();
    cb?.();
  };
  const stopBlink = () => {
    blink.stop();
    const cb = blinkDone;
    blinkDone = null;
    cb?.();
  };
  function play(name, callback = null, wait = 0) {
    seated?.restore();
    if (name === "Blink") {
      stopBlink();
      blinkDone = callback;
      blink.reset().play();
      return;
    }
    finish();
    stopBlink();
    seated?.startGesture();
    key = preview && name === "Celebrate" ? "Jump" : name;
    action = mixer.clipAction(clips.get(key)).setLoop(LoopOnce, 1);
    // game.js holds the revealed tiles for 0.42 + 2.35 s. Allow 0.36 s
    // for the flip and return to the seat just before the score panel opens.
    if (key === "Celebrate") action.setDuration(2.29);
    done = callback;
    action.reset().play();
    action.clampWhenFinished = true;
    delay = wait;
    idle.stop();
    mixer.update(0);
    seated?.apply(key, action?.time ?? 0, action?.getClip().duration ?? 1);
  }
  function stepMixer(dt, reduced) {
    if (reduced) {
      if (action || blink.isRunning()) resetPose();
      return;
    }
    // Apply actual elapsed time to live gestures. Idle playback may drop frames.
    let step = Math.max(0, dt);
    if (delay > 0) {
      const pause = Math.min(delay, step);
      delay -= pause;
      step -= pause;
    }
    mixer.update(action ? step : Math.min(step, 0.1));
    if (action && !action.isRunning()) {
      finish();
      mixer.update(0);
    }
    if (blinkDone && !blink.isRunning()) stopBlink();
  }
  function update(dt, reduced = false) {
    seated?.restore();
    stepMixer(dt, reduced);
    if (preview && (key === "Discard" || key === "Reach") && action && previewShoulderR) {
      const p = action.time / Math.max(0.01, action.getClip().duration);
      const env = Math.sin(Math.min(1, p / 0.82) * Math.PI);
      if (discardDrawn) {
        // 摸切 preview: reach outward to her right-hand draw side & flick straight forward
        previewShoulderR.rotateZ(-0.26 * env);
      } else {
        // 手切 preview: reach inward across chest, pluck higher upward, and glance toward hand
        const pluck = Math.sin(Math.min(1, Math.max(0, (p - 0.04) / 0.48)) * Math.PI);
        previewShoulderR.rotateZ(0.32 * env);
        previewShoulderR.rotateX(-0.22 * pluck);
        previewHead?.rotateY(0.18 * pluck);
        previewHead?.rotateX(0.08 * pluck);
      }
    }
    seated?.apply(key, action?.time ?? 0, action?.getClip().duration ?? 1);
  }
  function resetPose() {
    seated?.restore();
    finish();
    stopBlink();
    mixer.update(0);
  }
  resetPose();
  return {
    model,
    dispose,
    update,
    resetPose,
    setRow: (row) => seated?.setRow(row),
    drawProgress: () => key === "Draw" ? action.time / action.getClip().duration : 1,
    triggerCue(kind, _gestureMs, drawSeconds = 0.49, opts = null) {
      if (!cueClip[kind]) return;
      if (kind === "discard" || kind === "reach") {
        discardDrawn = opts?.drawn !== false;
        seated?.setDiscard(opts);
      }
      play(cueClip[kind], null, kind === "reveal" ? 0.36 : 0);
      if (kind === "draw") action.setDuration(drawSeconds);
      if (kind === "discard" || kind === "reach") action.setDuration(discardDrawn ? 0.86 : 1.06);
    },
    triggerBlink(cb) {
      if (!action || cb) play("Blink", cb);
    },
    triggerDiscard(reach, cb, opts = null) {
      discardDrawn = opts?.drawn !== false;
      seated?.setDiscard(opts);
      play(reach ? "Reach" : "Discard", cb);
      if (action) action.setDuration(discardDrawn ? 0.86 : 1.06);
    },
    discardHoldSeconds: () => (discardDrawn ? 0.42 : 0.52),
    triggerMeld(cb) {
      play("Meld", cb);
    },
    triggerWave(cb) {
      play("Wave", cb);
    },
    triggerCelebrate(seconds, cb) {
      play("Celebrate", cb);
    },
    heldTileWorldPosition: () => grip.getWorldPosition(new Vector3()),
    discardProgress: () => (key === "Discard" || key === "Reach" ? action.time / (action.timeScale || 1) : -1),
    isCelebrating: () => key === "Celebrate" && delay <= 0,
    rise: () =>
      key === "Celebrate"
        ? Math.max(0, Math.min(1, (model.getObjectByName("Hips").position.y - 0.451) / 0.366))
        : 0,
  };
}
