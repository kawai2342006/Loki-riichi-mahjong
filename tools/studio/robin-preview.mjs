import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  MathUtils,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { robinUrl, kohakuUrl, createRobin } from "./robin-player.mjs";

// Stage tile is local to the inspection window, independent of the live deck.
function tileProp() {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fffaec";
  ctx.fillRect(0, 0, 192, 256);
  ctx.strokeStyle = "#af2334";
  ctx.lineWidth = 13;
  ctx.strokeRect(35, 76, 122, 84);
  ctx.beginPath();
  ctx.moveTo(96, 29);
  ctx.lineTo(96, 225);
  ctx.stroke();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  const tile = new Mesh(
    new RoundedBoxGeometry(0.083, 0.115, 0.039, 3, 0.008),
    new MeshBasicMaterial({ map: tex }),
  );
  tile.visible = false;
  return tile;
}
export async function openRobinPreview(host, onMotion, seat = 2) {
  const avatar = createRobin(await new GLTFLoader().loadAsync(seat === 1 ? kohakuUrl : robinUrl), true, seat);
  if (!host.isConnected) {
    avatar.dispose();
    return null;
  }
  let renderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true });
  } catch (e) {
    avatar.dispose();
    throw e;
  }
  const canvas = renderer.domElement;
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(2, Math.max(1.45, devicePixelRatio)));
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 12);
  const tile = tileProp();
  scene.add(avatar.model, tile);
  const controls = document.createElement("div");
  controls.className = "inspect-robin";
  controls.innerHTML =
    '<div><button data-scale="1.84">全身</button><button data-scale=".94">半身</button><button data-scale=".52">特寫</button></div>' +
    '<span>拖曳旋轉　滾輪縮放</span><div><button data-turn="0">正面</button><button data-turn="90">側面</button><button data-turn="180">背面</button></div>';
  for (const b of controls.querySelectorAll("button")) b.type = "button";
  host.removeAttribute("role");
  host.setAttribute("role", "group");
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", (seat === 1 ? "琥珀" : "知更鳥") + " 3D 模型。方向鍵旋轉，加減鍵縮放，Home 重設視角");
  host.append(canvas, controls);
  let yaw = -0.24,
    tilt = 0.065,
    scale = 0.94,
    drag = null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function aim() {
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const height = Math.max(scale, (scale * 0.69) / aspect);
    const cy = 0.839 + 0.5 * (1.84 - scale) * 0.78;
    const angle = yaw;
    camera.top = height * 0.5;
    camera.bottom = -camera.top;
    camera.right = height * 0.5 * aspect;
    camera.left = -camera.right;
    camera.position.set(
      3 * Math.sin(angle) * Math.cos(tilt),
      cy + 3 * Math.sin(tilt),
      3 * Math.cos(angle) * Math.cos(tilt),
    );
    camera.lookAt(0, cy, 0);
    camera.updateProjectionMatrix();
    for (const b of controls.querySelectorAll("button")) {
      const active = b.hasAttribute("data-turn")
        ? Math.cos(yaw - (Number(b.dataset.turn) * Math.PI) / 180) > 0.9999
        : Math.abs(Number(b.dataset.scale) - scale) < 0.003;
      b.setAttribute("aria-pressed", active);
    }
  }
  function zoom(v) {
    scale = MathUtils.clamp(v, 0.42, 1.91);
    aim();
  }
  function turn(x, y) {
    yaw += x;
    tilt = MathUtils.clamp(tilt + y, -0.2, 0.51);
    aim();
  }
  controls.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.turn) {
      yaw = (Number(b.dataset.turn) * Math.PI) / 180;
      tilt = 0;
      aim();
    } else zoom(Number(b.dataset.scale));
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY];
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    turn((drag[0] - e.clientX) * 0.009, (e.clientY - drag[1]) * 0.006);
    drag = [e.clientX, e.clientY];
  });
  canvas.addEventListener("lostpointercapture", () => (drag = null));
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(scale * Math.exp(0.001 * e.deltaY));
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "Home") {
      yaw = tilt = 0;
      zoom(0.94);
    } else if (e.key === "+" || e.key === "=") zoom(scale - 0.13);
    else if (e.key === "-") zoom(scale + 0.13);
    else if (e.key.startsWith("Arrow"))
      turn(
        (Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")) * 0.16,
        (Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown")) * 0.07,
      );
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  const resize = () => {
    renderer.setSize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight), false);
    aim();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  let last = performance.now(),
    next = last + 3200,
    frame,
    manual = false;
  function play(name) {
    const cb = () => {
      manual = false;
      onMotion(name, false);
    };
    if (["Wave", "Discard", "DiscardDrawn", "DiscardHand", "Meld"].includes(name) && scale < 0.94) zoom(0.94);
    if (name === "Celebrate") {
      zoom(1.84);
      avatar.triggerCelebrate(2.42, cb);
    } else if (name === "Discard" || name === "DiscardDrawn" || name === "DiscardHand") {
      const isDrawn = name !== "DiscardHand";
      avatar.triggerDiscard(false, cb, { drawn: isDrawn, cutRatio: isDrawn ? 1.0 : 0.35 });
    }
    else if (name === "Meld") avatar.triggerMeld(cb);
    else if (name === "Wave") avatar.triggerWave(cb);
    else avatar.triggerBlink(cb);
    next = performance.now() + 3400;
    manual = true;
    onMotion(name, true);
  }
  function tick(t) {
    if (!manual && !reduced.matches && t > next) {
      avatar.triggerBlink();
      next = t + 3700;
    }
    avatar.update((t - last) / 1000, reduced.matches && !manual);
    last = t;
    const d = avatar.discardProgress();
    const hold = avatar.discardHoldSeconds ? avatar.discardHoldSeconds() : 0.44;
    tile.visible = d >= 0 && d < hold + 0.23;
    if (tile.visible) {
      tile.position.copy(avatar.heldTileWorldPosition());
      if (d >= hold) {
        const f = (d - hold) / 0.23;
        tile.position.y -= 0.34 * f * f;
        tile.position.z += 0.52 * f;
      }
      tile.rotation.x = 0.16 + Math.min(1, d / (hold + 0.24)) * 1.3;
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return {
    play,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      avatar.dispose();
      tile.geometry.dispose();
      tile.material.map.dispose();
      tile.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      controls.remove();
    },
  };
}
