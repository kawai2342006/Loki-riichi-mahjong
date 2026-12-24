import { AnimationMixer, LoopOnce, MathUtils, Quaternion, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parlorSeatAngles, parlorSeatPositions } from "./parlor-room.mjs";
import { avatarUrl, styleAvatar } from "./anime-cel.mjs";
import { createLive2DPuppet, hasLive2DSeat } from "./live2d-puppet.mjs";

import { createRobin, robinUrl, kohakuUrl } from "./robin-player.mjs";

const castFiles = [null, "kohaku", "tsukiyo", "aoba"];
const gestures = {
  draw:      { time:310, hand:[.47,-.14,.52], nod:.12 },
  discard:   { time:380, hand:[.34,-.21,.57], nod:.12 },
  reach:     { time:670, hand:[.23,-.13,.57], nod:.24 },
  chi:       { time:580, hand:[.40,-.13,.56], other:[-.29,-.21,.49], nod:.23 },
  pon:       { time:580, hand:[.46,-.10,.53], other:[-.34,-.19,.50], nod:.28 },
  daiminkan: { time:690, hand:[.43,-.06,.53], other:[-.41,-.13,.49], nod:.24 },
  ankan:     { time:690, hand:[.43,-.06,.53], other:[-.41,-.13,.49], nod:.24 },
  kakan:     { time:690, hand:[.43,-.06,.53], other:[-.41,-.13,.49], nod:.24 },
  ron:       { time:860, hand:[.57,.31,.28], nod:-.17 },
  tsumo:     { time:860, hand:[.46,.36,.32], nod:-.20 },
  reveal:    { time:780, hand:[.36,-.23,.58], other:[-.37,-.23,.55], nod:.30 }
};

const down = new Vector3(0, -1, 0);
const smooth = value => value * value * (3 - 2 * value);
const mix = MathUtils.lerp;

// The mesh has articulated sleeves. Solve the two joints so the hand can
// approach the rack at a fixed position even as the body faces a different way.
function reach({ shoulder, elbow, wrist, side }, x, height, depth, lift) {
  const point = shoulder.position;
  const delta = new Vector3(x - point.x, height, depth - point.z);
  const upper = elbow.position.length();
  const lower = wrist.position.length();
  const distance = MathUtils.clamp(delta.length(), 0.045, upper + lower - 0.004);
  const axis = delta.normalize();
  const pole = new Vector3(side * 0.82, -0.46, -0.15);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const center = (distance * distance + upper * upper - lower * lower) / (2 * distance);
  const bend = Math.sqrt(Math.max(0, upper * upper - center * center));
  const elbowOffset = axis.clone().multiplyScalar(center).addScaledVector(pole, bend);
  shoulder.quaternion.setFromUnitVectors(down, elbowOffset.clone().normalize());
  const second = axis.multiplyScalar(distance).sub(elbowOffset).normalize();
  const inverseShoulder = shoulder.quaternion.clone().invert();
  elbow.quaternion.setFromUnitVectors(wrist.position.clone().normalize(), second.applyQuaternion(inverseShoulder));
  const wristPose = new Quaternion().setFromUnitVectors(down, new Vector3(-side * 0.12, -0.19 + lift * 1.9, 1).normalize());
  wrist.quaternion.copy(shoulder.quaternion).multiply(elbow.quaternion).invert().multiply(wristPose);
}

function makeActor(gltf, seat) {
  const model = gltf.scene;
  const group = (part, prefix = "") => model.getObjectByName(prefix + part);
  const arm = (prefix, side) => ({ side, shoulder: group("Shoulder", prefix), elbow: group("Elbow", prefix), wrist: group("Wrist", prefix) });
  const left = arm("Rest", -1), right = arm("Wave", 1), head = group("Head");
  if (!head || [left,right].some(joints => !joints.shoulder || !joints.elbow || !joints.wrist)) {
    throw new Error("Missing arm or head joints in " + castFiles[seat]);
  }
  const [x, , z] = parlorSeatPositions[seat];
  const scale = seat === 2 ? 2.12 : 2.04;
  const chest = seat === 2 ? 0.92 : 0.83;
  model.position.set(x, chest - right.shoulder.position.y * scale, z);
  // Side faces are turned a little toward the player's view.
  model.rotation.y = parlorSeatAngles[seat] + Math.PI + (seat === 1 ? .36 : seat === 3 ? -.36 : 0);
  model.scale.setScalar(scale);
  styleAvatar(model);
  const mixer = new AnimationMixer(model);
  const clip = gltf.animations.find(animation => animation.name === "Blink");
  const blink = clip ? mixer.clipAction(clip).setLoop(LoopOnce, 1) : null;
  const now = performance.now();
  const actor = { model, left, right, head, mixer, blink, last:now, nextBlink:now + 2200 + seat * 740, cue:null };
  poseActor(actor, 0, null, seat === 2 ? 0 : seat === 1 ? 0.10 : -0.10);
  return actor;
}

function poseActor(actor, amt, gesture, glance = 0) {
  const { left, right, head } = actor;
  const [rx, ry, rz] = gesture?.hand ?? [.42,-.23,.44];
  const [lx, ly, lz] = gesture?.other ?? [-.42,-.23,.44];
  reach(left, mix(-.42,lx,amt), mix(-.23,ly,amt), mix(.44,lz,amt), 0);
  reach(right, mix(.42,rx,amt), mix(-.23,ry,amt), mix(.44,rz,amt), Math.max(0,ry) * amt);
  head.rotation.set(.075 + (gesture?.nod ?? 0) * amt, glance * (1 - amt * .6), -.018 + amt * .045);
}

function release(actor) {
  if (!actor) return;
  if (actor.puppet) {
    actor.puppet?.dispose();
    return;
  }
  actor.mixer?.stopAllAction();
  actor.mixer?.uncacheRoot(actor.model);
  actor.model.removeFromParent();
  const geometry = new Set(), materials = new Set();
  actor.model.traverse(node => {
    if (!node.isMesh) return;
    geometry.add(node.geometry);
    materials.add(node.material);
  });
  for (const asset of geometry) asset.dispose();
  for (const asset of materials) asset.dispose();
}

function makeLive2DActor(puppet, seat) {
  const [x, , z] = parlorSeatPositions[seat];
  const cfg = puppet.config;
  puppet.model.position.set(
    x + (cfg.seatXOffset ?? 0),
    cfg.shoulderWorldY - puppet.shoulderLocalY,
    z + (cfg.seatZOffset ?? 0)
  );
  puppet.model.rotation.y = cfg.tableYaw ?? (parlorSeatAngles[seat] + Math.PI + (seat === 1 ? .36 : seat === 3 ? -.36 : 0));
  // Subtle backward tilt so she stays naturally readable even at steeper camera pitch
  puppet.model.rotation.x = -0.06;
  const now = performance.now();
  return {
    kind: "live2d",
    model: puppet.model,
    puppet,
    last: now,
    nextBlink: now + 2200 + seat * 740
  };
}

export class ParlorCast {
  constructor(scene, labels, onReady) {
    this.scene = scene;
    this.labels = labels;
    this.onReady = onReady;
    this.actors = new Map();
    this.animations = matchMedia("(prefers-reduced-motion: reduce)");
    this.disposed = false;
    this.loader = new GLTFLoader();
    this.rows = new Map();
    this.switches = new Map();
    for (const [seat, id, kind, url] of [[1, "right", "kohaku", kohakuUrl], [2, "opposite", "robin", robinUrl]]) {
      const select = document.querySelector("#" + id + "-style");
      const status = document.querySelector("#" + id + "-status");
      const switchActor = () => this.load(this.loader, seat);
      this.switches.set(seat, { select, status, switchActor, revision: 0, kind, url });
      select?.addEventListener("change", switchActor);
    }
    for (let seat = 1; seat <= 3; seat++) this.load(this.loader, seat);
  }

  async load(loader, seat) {
    const slot = this.switches.get(seat);
    const request = slot ? ++slot.revision : 0;
    const stale = () => this.disposed || (slot && request !== slot.revision);
    const show = message => {
      if (slot?.status && !stale()) slot.status.textContent = message;
    };
    try {
      let actor;
      let fallback = false;
      if (slot && slot.select?.value !== "2d") {
        show("載入 3D 中…");
        try {
          const puppet = createRobin(await loader.loadAsync(slot.url), false, seat);
          actor = { kind: slot.kind, model: puppet.model, puppet, last: performance.now(), nextBlink: performance.now() + 2700 };
        } catch (error) {
          if (stale()) return;
          console.warn(slot.kind + " 3D unavailable, loading original artwork", error);
          if (slot.select) slot.select.value = "2d";
          fallback = true;
        }
      }
      if (!actor && hasLive2DSeat(seat)) {
        const puppet = await createLive2DPuppet(seat, {
          tint: 0xfff7f0,
          bottomFade: 1.0
        });
        if (this.disposed) {
          puppet.dispose();
          return;
        }
        actor = makeLive2DActor(puppet, seat);
      } else if (!actor) {
        const gltf = await loader.loadAsync(avatarUrl(seat));
        if (this.disposed) {
          release({ model:gltf.scene });
          return;
        }
        try { actor = makeActor(gltf, seat); }
        catch (error) { release({ model:gltf.scene }); throw error; }
      }
      if(stale()){release(actor);return;}
      show(fallback ? "3D 載入失敗，已切回原畫" : "");
      actor.puppet?.setRow?.(this.rows.get(seat));
      actor.puppet?.update(0, this.animations.matches);
      release(this.actors.get(seat));
      this.actors.set(seat, actor);
      this.labels[seat].dataset.renderType=actor.kind??"model";
      this.scene.add(actor.model);
      this.labels[seat].setAttribute("data-character-model", "");
      this.onReady();
    } catch (error) {
      show("角色載入失敗");
      if (!stale()) console.warn("Could not load table character " + castFiles[seat], error);
    }
  }

  setRow(seat, row) {
    this.rows.set(seat, row);
    this.actors.get(seat)?.puppet?.setRow?.(row);
  }

  cue(event, now = performance.now()) {
    if (this.animations.matches || !event) return;
    const gesture = gestures[event.kind];
    if (!gesture) return;
    const seats = event.winners ?? [event.i];
    for (const seat of seats) {
      const actor = this.actors.get(seat);
      if (!actor) continue;
      if (actor.puppet) {
        if (actor.puppet.setRow) actor.last = now;
        actor.puppet.triggerCue(event.kind, gesture.time * 1.35, event.drawSeconds, {
          drawn: event.drawn,
          cutRatio: event.cutRatio
        });
      } else {
        actor.cue = { gesture, started:now, kind:event.kind };
      }
    }
  }

  followsHand(seat) {
    return Boolean(this.actors.get(seat)?.puppet);
  }

  discardProgress(seat) {
    const actor = this.actors.get(seat);
    return actor?.puppet ? actor.puppet.discardProgress() : -1;
  }

  discardHoldSeconds(seat) {
    const actor = this.actors.get(seat);
    return actor?.puppet?.discardHoldSeconds ? actor.puppet.discardHoldSeconds() : 0.44;
  }

  ensureDiscard(seat, opts = null) {
    const actor = this.actors.get(seat);
    if (!actor?.puppet || this.animations.matches) return false;
    const prog = actor.puppet.discardProgress();
    // Start discard animation unless it was just triggered in this same frame/cue
    if (prog < 0 || prog > 0.12) {
      actor.puppet.triggerDiscard(false, null, opts);
    }
    return true;
  }

  discardOrigin(seat) {
    const actor = this.actors.get(seat);
    if (!actor) return null;
    if (actor.puppet) return actor.puppet.heldTileWorldPosition();
    return actor.model.localToWorld(new Vector3(.36, actor.right.shoulder.position.y - .19, .69));
  }

  tick(now) {
    let animating = false, wake = Infinity;
    const celebrating = new Set();
    for (const [seat, actor] of this.actors) {
      const elapsed = Math.max(0, now - actor.last) / 1000;
      actor.last = now;
      if (actor.puppet) {
        const reduced = this.animations.matches;
        if (!reduced && now >= actor.nextBlink) {
          actor.puppet.triggerBlink();
          actor.nextBlink = now + 2900 + Math.random() * 2300;
        }
        actor.puppet.update(elapsed, reduced);
        if (actor.puppet.isCelebrating()) celebrating.add(seat);
        if (!reduced) animating = true;
        continue;
      }
      const glance = seat === 1 ? .10 : seat === 3 ? -.10 : 0;
      if (actor.cue) {
        const { gesture, started } = actor.cue;
        const progress = MathUtils.clamp((now - started) / gesture.time, 0, 1);
        const amount = progress < .31 ? smooth(progress / .31) : 1 - smooth((progress - .31) / .69);
        poseActor(actor, amount, gesture, glance);
        if (progress === 1) actor.cue = null;
        else animating = true;
      }
      if (actor.blink && !this.animations.matches) {
        if (actor.blink.isRunning()) {
          actor.mixer.update(elapsed);
          animating = actor.blink.isRunning() || animating;
        } else if (now >= actor.nextBlink) {
          actor.blink.reset().play();
          actor.nextBlink = now + 3000 + Math.random() * 2100;
          animating = true;
        }
        wake = Math.min(wake, Math.max(18, actor.nextBlink - now));
      }
    }
    return { animating, wake, celebrating, rise: Math.max(this.actors.get(2)?.puppet?.rise?.() ?? 0, this.actors.get(1)?.puppet?.rise?.() ?? 0) };
  }

  reset() {
    for (const [seat, actor] of this.actors) {
      if (actor.puppet) {
        actor.puppet.resetPose();
        continue;
      }
      if (!actor.cue) continue;
      actor.cue = null;
      poseActor(actor, 0, null, seat === 1 ? .10 : seat === 3 ? -.10 : 0);
    }
  }

  dispose() {
    this.disposed = true;
    for (const slot of this.switches.values()) slot.select?.removeEventListener("change", slot.switchActor);
    for (const [seat, actor] of this.actors) {
      this.labels[seat].removeAttribute("data-character-model");
      delete this.labels[seat].dataset.renderType;
      release(actor);
    }
    this.actors.clear();
  }
}
