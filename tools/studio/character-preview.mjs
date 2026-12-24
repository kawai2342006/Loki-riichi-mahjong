import { openRobinPreview } from "./robin-preview.mjs";
import {
  AnimationMixer, Box3, BoxGeometry, CanvasTexture, Group, HemisphereLight, LoopOnce,
  Mesh, MeshBasicMaterial, NeutralToneMapping, OrthographicCamera, PerspectiveCamera,
  PlaneGeometry, Scene, Vector3, WebGLRenderer
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { avatarUrl, styleAvatar } from "./anime-cel.mjs";
import { createLive2DPuppet, hasLive2DSeat, live2dCast } from "./live2d-puppet.mjs";

function releaseMeshes(root) {
  const geometries = new Set();
  const materials = new Set();
  root.traverse(node => {
    if (!node.isMesh) return;
    geometries.add(node.geometry);
    materials.add(node.material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}

function floorShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(48, 48, 1, 48, 48, 47);
  gradient.addColorStop(0, "rgba(37, 12, 27, 0.29)");
  gradient.addColorStop(0.53, "rgba(37, 12, 27, 0.14)");
  gradient.addColorStop(1, "rgba(37, 12, 27, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 96, 96);
  const texture = new CanvasTexture(canvas);
  const mesh = new Mesh(new PlaneGeometry(1.8, 1.35), new MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0.02, 0, 0.04);
  return mesh;
}

function previewPropTile() {
  const tile = new Group();
  const faceMat = new MeshBasicMaterial({ color: 0xfbf4e4, toneMapped: false });
  const backMat = new MeshBasicMaterial({ color: 0xd9a84e, toneMapped: false });
  const front = new Mesh(new BoxGeometry(0.19, 0.26, 0.08), faceMat);
  const back = new Mesh(new BoxGeometry(0.19, 0.26, 0.045), backMat);
  back.position.z = -0.055;
  // Tiny red chun / dragon emblem dot on tile face for crisp readability
  const emblem = new Mesh(new PlaneGeometry(0.08, 0.11), new MeshBasicMaterial({ color: 0xc23442, toneMapped: false }));
  emblem.position.z = 0.042;
  tile.add(front, back, emblem);
  tile.visible = false;
  tile.renderOrder = 3;
  return {
    node: tile,
    dispose() {
      front.geometry.dispose();
      back.geometry.dispose();
      emblem.geometry.dispose();
      faceMat.dispose();
      backMat.dispose();
      emblem.material.dispose();
    }
  };
}

async function openLive2DPreview(host, seat, onManualMotion) {
  const cfg = live2dCast[seat];
  const puppet = await createLive2DPuppet(seat, {
    height: cfg.previewHeight,
    tint: 0xffffff,
    bottomFade: 0,
    preview: true
  });
  if (!host.isConnected) {
    puppet.dispose();
    return null;
  }

  let renderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true });
  } catch (error) {
    puppet.dispose();
    throw error;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0xf4dfd8, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  // Subtle PerspectiveCamera gives genuine 3D foreshortening as her hand & tile reach FORWARD!
  const midline = puppet.height * 0.5 + 0.14;
  const camera = new PerspectiveCamera(28, 1, 0.1, 30);
  camera.position.set(0, midline + 0.55, 8.2);
  camera.lookAt(0, midline, 0);

  const scene = new Scene();
  const shadow = floorShadow();
  shadow.position.set(0, 0.02, -0.2);
  const propTile = previewPropTile();
  scene.add(shadow, puppet.model, propTile.node);

  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last = performance.now();
  let nextBlink = last + 1450;
  let propThrow = null;

  function play(name) {
    if (name === "Blink") {
      onManualMotion("Blink", true);
      nextBlink = performance.now() + 3100;
      puppet.triggerBlink(() => onManualMotion("Blink", false));
    } else if (name === "Wave") {
      onManualMotion("Wave", true);
      puppet.triggerWave(() => onManualMotion("Wave", false));
    } else if (name === "Meld") {
      onManualMotion("Meld", true);
      puppet.triggerMeld(() => onManualMotion("Meld", false));
    } else if (name === "Celebrate") {
      onManualMotion("Celebrate", true);
      puppet.triggerCelebrate(2.8, () => onManualMotion("Celebrate", false));
    } else if (name === "Discard" || name === "DiscardDrawn" || name === "DiscardHand") {
      const isDrawn = name !== "DiscardHand";
      onManualMotion(name, true);
      propThrow = { holdSec: isDrawn ? 0.42 : 0.52, flySec: 0.24, releasePos: new Vector3() };
      propTile.node.visible = true;
      puppet.triggerDiscard(false, () => {
        propTile.node.visible = false;
        propThrow = null;
        onManualMotion(name, false);
      }, { drawn: isDrawn, cutRatio: isDrawn ? 1.0 : 0.35 });
    }
  }

  function render() {
    renderer.render(scene, camera);
  }

  function resize() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    const ratio = width / height;
    camera.aspect = ratio;
    const vFov = (camera.fov * Math.PI) / 180;
    const halfH = puppet.height * 0.5 + 0.64;
    const halfW = puppet.width * 0.5 + 0.56;
    const distH = halfH / Math.tan(vFov / 2);
    const distW = halfW / (Math.tan(vFov / 2) * ratio);
    const dist = Math.max(distH, distW);
    camera.position.set(0, midline + dist * 0.09, dist);
    camera.lookAt(0, midline, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }

  function tick(now) {
    const elapsed = Math.max(0, now - last) / 1000;
    last = now;
    const reduced = motionPreference.matches;
    if (!reduced && now >= nextBlink) {
      puppet.triggerBlink();
      nextBlink = now + 2750 + Math.random() * 1950;
    }
    puppet.update(elapsed, reduced);
    if (propThrow) {
      const d = puppet.discardProgress();
      if (d >= 0 && d < propThrow.holdSec) {
        const tip = puppet.heldTileWorldPosition();
        const hp = d / propThrow.holdSec;
        const pushTilt = Math.max(0, (hp - 0.25) / 0.75);
        propTile.node.position.copy(tip);
        propTile.node.rotation.set(0.32 + 0.65 * pushTilt, 0.08 * (1 - pushTilt), 0.06 * (1 - pushTilt));
        propTile.node.scale.setScalar(1.0 + 0.14 * pushTilt);
        propThrow.releasePos.copy(tip);
        propTile.node.visible = true;
      } else if (d >= propThrow.holdSec && d < propThrow.holdSec + propThrow.flySec) {
        const t = Math.min(1, (d - propThrow.holdSec) / propThrow.flySec);
        const ease = 1 - (1 - t) ** 2.2;
        propTile.node.position.set(
          propThrow.releasePos.x + ease * 0.20,
          propThrow.releasePos.y - ease * 0.72 + Math.sin(Math.PI * t) * 0.14,
          propThrow.releasePos.z + ease * 2.1
        );
        propTile.node.rotation.set(0.97 + ease * 0.55, 0, 0);
        propTile.node.scale.setScalar(1.14 + ease * 0.16);
        propTile.node.visible = true;
      } else {
        propTile.node.visible = false;
      }
    }
    render();
    frame = requestAnimationFrame(tick);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  frame = requestAnimationFrame(tick);

  return {
    play,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      shadow.material.map.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
      propTile.dispose();
      puppet.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
  };
}

export async function openCharacterPreview(host, seat, onManualMotion) {
  const selector = seat === 1 ? "#right-style" : "#opposite-style";
  if ((seat === 1 || seat === 2) && document.querySelector(selector)?.value !== "2d") {
    return openRobinPreview(host, onManualMotion, seat);
  }
  if (hasLive2DSeat(seat)) {
    return openLive2DPreview(host, seat, onManualMotion);
  }
  const loader = new GLTFLoader();
  const { scene: avatar, animations } = await loader.loadAsync(avatarUrl(seat));
  if (!host.isConnected) {
    releaseMeshes(avatar);
    return null;
  }

  let renderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true });
  } catch (error) {
    releaseMeshes(avatar);
    throw error;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0xf4dfd8, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  styleAvatar(avatar, .82);
  const bounds = new Box3().setFromObject(avatar);
  const size = bounds.getSize(new Vector3());
  const midline = (bounds.min.y + bounds.max.y) / 2;
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  camera.position.set(.48, midline + .74, 7.2);
  camera.lookAt(.045, midline, 0);
  const scene = new Scene();
  const shadow = floorShadow();
  scene.add(avatar, shadow, new HemisphereLight(0xfff4eb, 0xf3cfe1, 2.2));

  const mixer = new AnimationMixer(avatar);
  const clips = animations.map(clip => mixer.clipAction(clip).setLoop(LoopOnce, 1));
  const actions = new Map(clips.map(action => [action.getClip().name, action]));
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const manual = new Set();
  let frame = 0;
  let last = performance.now();
  let nextBlink = last + 1450;

  function play(name) {
    const action = actions.get(name);
    if (!action) return;
    manual.add(action);
    onManualMotion(name, true);
    action.reset().play();
    if (name === "Blink") nextBlink = performance.now() + 3200;
  }

  mixer.addEventListener("finished", ({ action }) => {
    action.stop();
    if (manual.delete(action)) onManualMotion(action.getClip().name, false);
  });

  function render() {
    renderer.render(scene, camera);
  }

  function resize() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    const ratio = width / height;
    const halfHeight = Math.max(size.y / 2 + .21, 1.14 / ratio);
    camera.left = -halfHeight * ratio;
    camera.right = halfHeight * ratio;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }

  function tick(now) {
    const elapsed = Math.max(0, now - last) / 1000;
    last = now;
    if (!motionPreference.matches && now >= nextBlink) {
      const blink = actions.get("Blink");
      if (blink && !blink.isRunning()) blink.reset().play();
      nextBlink = now + 2750 + Math.random() * 1750;
    }
    if (clips.some(action => action.isRunning())) {
      mixer.update(elapsed);
      render();
    }
    frame = requestAnimationFrame(tick);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  frame = requestAnimationFrame(tick);

  return {
    play,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mixer.stopAllAction();
      mixer.uncacheRoot(avatar);
      shadow.material.map.dispose();
      releaseMeshes(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
  };
}
