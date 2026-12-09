import {
  AnimationMixer, CanvasTexture, Color, DirectionalLight, HemisphereLight, LoopOnce,
  Mesh, MeshBasicMaterial, NeutralToneMapping, OrthographicCamera, PlaneGeometry,
  Scene, WebGLRenderer
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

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

export async function openSakuraPreview(host, onManualMotion) {
  const loader = new GLTFLoader();
  const { scene: avatar, animations } = await loader.loadAsync("./assets/studio/models/sakura/sakura.glb?v=20261209");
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

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  camera.position.set(0.42, 2.73, 7.2);
  camera.lookAt(0.045, 1.419, 0);
  const scene = new Scene();
  const shadow = floorShadow();
  scene.add(avatar, shadow, new HemisphereLight(0xfff4eb, 0xd5a2b5, 1.6));
  const key = new DirectionalLight(0xffeee4, 2.45);
  key.position.set(-3.6, 5.2, 4.8);
  const fill = new DirectionalLight(0xffc8dd, 0.6);
  fill.position.set(3, 2.8, 4);
  const rim = new DirectionalLight(new Color(0xffdfbd), 2.06);
  rim.position.set(2, 4.2, -4.3);
  scene.add(key, fill, rim);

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
    const halfHeight = Math.max(1.62, 1.17 / ratio);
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
