import {
  Color, DoubleSide, Group, LinearFilter, MathUtils, Mesh, PlaneGeometry,
  SRGBColorSpace, ShaderMaterial, TextureLoader, Vector2, Vector3, Vector4
} from "three";

// Registry of seats upgraded to the 2.5D Live2D layered character system.
// Other seats automatically fall back to their existing GLB models.
export const live2dCast = {
  2: {
    id: "tsukiyo",
    basePath: "./assets/studio/live2d/tsukiyo/",
    version: "20261210-v3",
    // World-space dimensions when seated at the parlor table
    tableHeight: 6.9,
    shoulderWorldY: 1.08,
    seatZOffset: 0.14,
    // Preview stage height
    previewHeight: 3.35
  }
};

export function hasLive2DSeat(seat) {
  return Boolean(live2dCast[seat]);
}

const live2dBodyVertex = /* glsl */ `
  uniform float uTime;
  uniform float uBreath;
  uniform float uSway;
  uniform float uHeadTilt;
  uniform float uHeadNod;
  uniform float uHairSway;
  uniform float uHaloFloat;
  uniform float uOtherArm;
  uniform float uBounce;
  uniform vec2 uSize;
  uniform vec2 uNeck;
  uniform vec2 uShoulderL;
  uniform vec2 uElbowL;
  uniform float uHaloY;

  varying vec2 vUv;

  vec2 rotateAround(vec2 p, vec2 pivot, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    vec2 d = p - pivot;
    return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  }

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec2 p = pos.xy;

    vec2 neckP = (uNeck - 0.5) * uSize;
    vec2 waistP = vec2(0.0, (0.34 - 0.5) * uSize.y);
    vec2 shLP = (uShoulderL - 0.5) * uSize;
    vec2 elLP = (uElbowL - 0.5) * uSize;

    // 1. Subtle 2.5D anatomical relief so low/high camera pitch has organic depth
    float centerDist = abs(uv.x - 0.5);
    float bodyRelief = (1.0 - smoothstep(0.0, 0.42, centerDist)) * smoothstep(0.05, 0.45, uv.y) * (1.0 - smoothstep(0.80, 0.96, uv.y));
    pos.z += bodyRelief * 0.22;

    // 2. Smooth chest breathing & joyous bounce
    float aboveWaist = smoothstep(0.24, 0.52, uv.y);
    float chestBand = exp(-pow((uv.y - 0.47) / 0.14, 2.0)) * (1.0 - smoothstep(0.18, 0.34, centerDist));
    p.y += uBreath * aboveWaist * 0.032 + uBounce * 0.085;
    p.x += p.x * (uBreath * chestBand * 0.016);

    // 3. Gentle whole-body idle sway around waist
    float upperSway = smoothstep(0.14, 0.65, uv.y);
    p = rotateAround(p, waistP, uSway * upperSway);

    // 4. Subtle left-arm (viewer-right) lift on two-handed calls (Chi/Pon/Kan)
    // Carefully bounded strictly outside the skirt (diagonal boundary)
    float skirtEdgeR = 0.74 - max(0.0, (0.45 - uv.y)) * 0.10;
    float armLMask = smoothstep(skirtEdgeR - 0.03, skirtEdgeR + 0.04, uv.x)
                   * (1.0 - smoothstep(uShoulderL.y + 0.01, uShoulderL.y + 0.06, uv.y))
                   * smoothstep(0.06, 0.14, uv.y);
    if (armLMask > 0.001) {
      vec2 pArmL = rotateAround(p, shLP, uOtherArm * 0.18);
      p = mix(p, pArmL, armLMask);
      pos.z += uOtherArm * 0.32 * armLMask;
    }

    // 5. Head tilt, cute nod & face 2.5D depth
    float headMask = smoothstep(uNeck.y - 0.035, uNeck.y + 0.055, uv.y);
    float headCore = headMask * (1.0 - smoothstep(0.19, 0.34, centerDist) * (1.0 - smoothstep(0.62, 0.78, uv.y)));
    vec2 pHead = rotateAround(p, neckP, uHeadTilt * headCore);
    pHead.y -= uHeadNod * headCore * 0.11;
    pos.z += uHeadNod * headCore * 0.24 * smoothstep(uNeck.y, 0.85, uv.y);
    p = pHead;

    // 6. Flowing long ice-blue hair & feather ear ornaments secondary physics sway
    float outerHair = smoothstep(0.15, 0.28, centerDist)
                    * smoothstep(0.28, 0.44, uv.y)
                    * (1.0 - smoothstep(0.76, 0.86, uv.y))
                    * (1.0 - armLMask * 0.85);
    float hairTipWeight = outerHair * (1.0 - smoothstep(0.32, 0.74, uv.y) * 0.65);
    float wavePhase = sin(uTime * 1.45 - uv.y * 5.2 + sign(uv.x - 0.5) * 0.7);
    p.x += (uHairSway * 0.095 + wavePhase * 0.022) * hairTipWeight;
    p.y += cos(uTime * 1.35 + uv.x * 4.0) * 0.010 * hairTipWeight;

    // Feather wing ornaments gentle flutter near ears
    float featherZone = smoothstep(0.16, 0.23, centerDist)
                      * (1.0 - smoothstep(0.28, 0.35, centerDist))
                      * smoothstep(0.64, 0.72, uv.y)
                      * (1.0 - smoothstep(0.84, 0.90, uv.y));
    float featherFlutter = sin(uTime * 2.4 + sign(uv.x - 0.5) * 0.5) * (0.012 + uBounce * 0.032);
    p.y += featherFlutter * featherZone;
    p.x += sign(uv.x - 0.5) * featherFlutter * 0.65 * featherZone;

    // 7. Golden crescent-and-blossom halo gentle levitation
    float haloZone = smoothstep(uHaloY - 0.02, uHaloY + 0.045, uv.y);
    p.y += uHaloFloat * 0.045 * haloZone;
    pos.z -= 0.06 * haloZone;

    pos.xy = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

// Dedicated vertex shader for the independent Right Arm layer (zero skirt distortion!)
const live2dArmRVertex = /* glsl */ `
  uniform float uBreath;
  uniform float uSway;
  uniform float uBounce;
  uniform float uWaveArm;
  uniform float uWaveWrist;
  uniform float uReachArm;
  uniform float uDiscardArm;
  uniform float uDiscardFlick;
  uniform vec2 uSize;
  uniform vec4 uArmRect;   // (u0, v0, u1, v1) in full character UV
  uniform vec2 uShoulderR; // full UV
  uniform vec2 uElbowR;    // full UV
  uniform vec2 uWristR;    // full UV

  varying vec2 vUv;
  varying float vCharV;

  vec2 rotateAround(vec2 p, vec2 pivot, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    vec2 d = p - pivot;
    return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  }

  void main() {
    vUv = uv;
    // Map local arm UV (0..1) into full character UV space so pivots & breathing match body 1:1
    vec2 charUv = mix(uArmRect.xy, uArmRect.zw, uv);
    vCharV = charUv.y;

    vec2 p = (charUv - 0.5) * uSize;
    vec3 pos = vec3(p, 0.14);

    vec2 waistP = vec2(0.0, (0.34 - 0.5) * uSize.y);
    vec2 shP = (uShoulderR - 0.5) * uSize;
    vec2 elP = (uElbowR - 0.5) * uSize;
    vec2 wrP = (uWristR - 0.5) * uSize;

    // Smooth upper-arm / forearm / wrist weights along the arm
    float belowShoulder = 1.0 - smoothstep(uShoulderR.y - 0.03, uShoulderR.y + 0.025, charUv.y);
    float forearmW = 1.0 - smoothstep(uElbowR.y - 0.055, uElbowR.y + 0.055, charUv.y);
    float handW = 1.0 - smoothstep(uWristR.y - 0.035, uWristR.y + 0.035, charUv.y);

    // 1. Shoulder swing outward & upward (negative angle = CCW toward viewer's top-left!)
    float shAngle = -uWaveArm * 0.72 - uReachArm * 0.24 - uDiscardArm * 1.12 + uDiscardFlick * 0.24;
    p = rotateAround(p, shP, shAngle * belowShoulder);

    // 2. Forearm bend & lively waving / crisp discard flick around moved elbow
    vec2 elMoved = rotateAround(elP, shP, shAngle);
    float elAngle = -uWaveArm * 0.42 - uReachArm * 0.22 - uDiscardArm * 0.62 + uDiscardFlick * 0.48 + uWaveWrist * 0.24;
    p = rotateAround(p, elMoved, elAngle * forearmW);

    // 3. Cute hand/wrist flutter during Wave or crisp wrist snap during Discard
    vec2 wrMoved = rotateAround(rotateAround(wrP, shP, shAngle), elMoved, elAngle);
    p = rotateAround(p, wrMoved, (uWaveWrist * 0.22 + uDiscardFlick * 0.36) * handW);

    // Proportional inward-upward grace during Discard so her tile-holding hand rises high above the table
    p.x += (uDiscardArm * 0.065 + uDiscardFlick * 0.032) * uSize.x * forearmW;
    p.y += (uDiscardArm * 0.048 - uDiscardFlick * 0.024) * uSize.y * forearmW;

    // 4. Match body breathing, bounce & idle sway so shoulder seam stays 100% locked
    float aboveWaist = smoothstep(0.24, 0.52, uShoulderR.y);
    p.y += uBreath * aboveWaist * 0.032 + uBounce * 0.085;
    float upperSway = smoothstep(0.14, 0.65, uShoulderR.y);
    p = rotateAround(p, waistP, uSway * upperSway);

    // 5. Reach forward toward the mahjong tiles in +Z
    pos.z += (uReachArm * 0.48 + uWaveArm * 0.14 + uDiscardArm * 1.18 + uDiscardFlick * 0.45) * (0.25 + 0.75 * forearmW);
    pos.xy = p;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const live2dArmRFragment = /* glsl */ `
  uniform sampler2D uArmMap;
  uniform vec3 uTint;
  uniform float uBottomFade;

  varying vec2 vUv;
  varying float vCharV;

  void main() {
    vec4 col = texture2D(uArmMap, vUv);
    if (col.a < 0.015) discard;
    float fade = mix(1.0, smoothstep(0.0, 0.14, vCharV), uBottomFade);
    float outAlpha = col.a * fade;
    if (outAlpha < 0.01) discard;
    gl_FragColor = vec4(col.rgb * uTint, outAlpha);
    #include <colorspace_fragment>
  }
`;

const live2dFragment = /* glsl */ `
  uniform sampler2D uBaseMap;
  uniform sampler2D uBlinkMap;
  uniform sampler2D uCallMap;
  uniform sampler2D uHappyMap;
  uniform vec4 uFaceRect; // (u0, v0, u1, v1)
  uniform float uBlink;
  uniform float uCall;
  uniform float uHappy;
  uniform vec3 uTint;
  uniform float uBottomFade;

  varying vec2 vUv;

  void main() {
    vec4 baseColor = texture2D(uBaseMap, vUv);
    if (baseColor.a < 0.015) discard;

    vec3 rgb = baseColor.rgb;

    // Composite pixel-aligned expression patches smoothly inside the face oval
    if (vUv.x >= uFaceRect.x && vUv.x <= uFaceRect.z && vUv.y >= uFaceRect.y && vUv.y <= uFaceRect.w) {
      vec2 fUv = (vUv - uFaceRect.xy) / (uFaceRect.zw - uFaceRect.xy);

      if (uCall > 0.001) {
        vec4 callCol = texture2D(uCallMap, fUv);
        rgb = mix(rgb, callCol.rgb, callCol.a * uCall);
      }
      if (uBlink > 0.001) {
        vec4 blinkCol = texture2D(uBlinkMap, fUv);
        rgb = mix(rgb, blinkCol.rgb, blinkCol.a * uBlink);
      }
      if (uHappy > 0.001) {
        vec4 happyCol = texture2D(uHappyMap, fUv);
        rgb = mix(rgb, happyCol.rgb, happyCol.a * uHappy);
      }
    }

    // Harmonize with the warm Japanese tea room lighting
    rgb *= uTint;

    // Soft bottom fade when seated behind the table rim (0 in full preview mode)
    float fade = mix(1.0, smoothstep(0.0, 0.14, vUv.y), uBottomFade);
    float outAlpha = baseColor.a * fade;
    if (outAlpha < 0.01) discard;

    gl_FragColor = vec4(rgb, outAlpha);
    #include <colorspace_fragment>
  }
`;

function loadTexture(loader, url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      tex => {
        tex.colorSpace = SRGBColorSpace;
        tex.minFilter = LinearFilter;
        tex.magFilter = LinearFilter;
        tex.generateMipmaps = false;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

export async function createLive2DPuppet(seat, options = {}) {
  const cfg = live2dCast[seat];
  if (!cfg) throw new Error("No Live2D config for seat " + seat);

  const query = "?v=" + cfg.version;
  const metaRes = await fetch(cfg.basePath + "meta.json" + query);
  if (!metaRes.ok) throw new Error("Failed to load Live2D meta for " + cfg.id);
  const meta = await metaRes.json();

  const loader = new TextureLoader();
  const [baseMap, blinkMap, callMap, happyMap, armRMap] = await Promise.all([
    loadTexture(loader, cfg.basePath + "base.webp" + query),
    loadTexture(loader, cfg.basePath + "face-blink.webp" + query),
    loadTexture(loader, cfg.basePath + "face-call.webp" + query),
    loadTexture(loader, cfg.basePath + "face-happy.webp" + query),
    loadTexture(loader, cfg.basePath + "arm-r.webp" + query)
  ]);

  const height = options.height ?? cfg.tableHeight;
  const width = height * meta.aspect;
  const tintColor = new Color(options.tint ?? 0xffffff);
  const bottomFade = options.bottomFade ?? 0;

  const bodyGeometry = new PlaneGeometry(width, height, 64, 84);
  const bodyMaterial = new ShaderMaterial({
    name: "Live2D · " + cfg.id,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
    vertexShader: live2dBodyVertex,
    fragmentShader: live2dFragment,
    uniforms: {
      uBaseMap: { value: baseMap },
      uBlinkMap: { value: blinkMap },
      uCallMap: { value: callMap },
      uHappyMap: { value: happyMap },
      uFaceRect: { value: new Vector4(meta.faceRect.u0, meta.faceRect.v0, meta.faceRect.u1, meta.faceRect.v1) },
      uTime: { value: 0 },
      uBreath: { value: 0 },
      uSway: { value: 0 },
      uHeadTilt: { value: 0 },
      uHeadNod: { value: 0 },
      uHairSway: { value: 0 },
      uHaloFloat: { value: 0 },
      uOtherArm: { value: 0 },
      uBounce: { value: 0 },
      uBlink: { value: 0 },
      uCall: { value: 0 },
      uHappy: { value: 0 },
      uSize: { value: new Vector2(width, height) },
      uNeck: { value: new Vector2(...meta.pivots.neck) },
      uShoulderL: { value: new Vector2(...meta.pivots.shoulderL) },
      uElbowL: { value: new Vector2(...meta.pivots.elbowL) },
      uHaloY: { value: meta.pivots.haloY },
      uTint: { value: tintColor },
      uBottomFade: { value: bottomFade }
    }
  });

  const bodyMesh = new Mesh(bodyGeometry, bodyMaterial);
  bodyMesh.name = "Live2D_" + cfg.id;
  bodyMesh.position.y = height * 0.5;
  bodyMesh.renderOrder = 1;

  // Independent Right Arm layer (rendered cleanly in front of body with zero skirt pull)
  const armR = meta.armR;
  const armGeometry = new PlaneGeometry(1, 1, 24, 36);
  const armMaterial = new ShaderMaterial({
    name: "Live2D ArmR · " + cfg.id,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
    vertexShader: live2dArmRVertex,
    fragmentShader: live2dArmRFragment,
    uniforms: {
      uArmMap: { value: armRMap },
      uBreath: { value: 0 },
      uSway: { value: 0 },
      uBounce: { value: 0 },
      uWaveArm: { value: 0 },
      uWaveWrist: { value: 0 },
      uReachArm: { value: 0 },
      uDiscardArm: { value: 0 },
      uDiscardFlick: { value: 0 },
      uSize: { value: new Vector2(width, height) },
      uArmRect: { value: new Vector4(armR.rect.u0, armR.rect.v0, armR.rect.u1, armR.rect.v1) },
      uShoulderR: { value: new Vector2(...armR.shoulder) },
      uElbowR: { value: new Vector2(...armR.elbow) },
      uWristR: { value: new Vector2(...armR.wrist) },
      uTint: { value: tintColor },
      uBottomFade: { value: bottomFade }
    }
  });

  const armMesh = new Mesh(armGeometry, armMaterial);
  armMesh.name = "Live2D_ArmR_" + cfg.id;
  armMesh.position.y = height * 0.5;
  armMesh.renderOrder = 2;
  armMesh.frustumCulled = false;

  const group = new Group();
  group.name = "Live2DRoot_" + cfg.id;
  group.add(bodyMesh, armMesh);

  const state = {
    time: Math.random() * 6.0,
    blinkTimer: -1,
    blinkDuration: 0.27,
    waveTimer: -1,
    waveDuration: 2.5,
    discardTimer: -1,
    discardDuration: 0.78,
    discardHoldEnd: 0.28,
    discardReach: false,
    onWaveDone: null,
    onBlinkDone: null,
    onDiscardDone: null,
    cue: null,
    callWeight: 0,
    happyWeight: 0,
    reachWeight: 0,
    otherWeight: 0,
    nodWeight: 0,
    bounceWeight: 0,
    hairVel: 0,
    hairPos: 0,
    lastHeadTilt: 0
  };

  function triggerBlink(onDone) {
    state.blinkTimer = 0;
    state.onBlinkDone = onDone ?? null;
  }

  function triggerWave(onDone) {
    state.waveTimer = 0;
    state.onWaveDone = onDone ?? null;
  }

  function triggerDiscard(isReach = false, onDone = null) {
    state.discardTimer = 0;
    state.discardReach = Boolean(isReach);
    state.onDiscardDone = onDone ?? null;
  }

  function triggerCue(kind, durationMs) {
    if (kind === "discard" || kind === "reach") {
      triggerDiscard(kind === "reach");
      return;
    }
    state.cue = { kind, elapsed: 0, duration: Math.max(0.28, (durationMs ?? 550) / 1000) };
  }

  function resetPose() {
    state.cue = null;
    state.waveTimer = -1;
    state.discardTimer = -1;
  }

  function update(dt, reducedMotion = false) {
    const step = Math.min(Math.max(dt, 0), 0.05);
    const u = bodyMaterial.uniforms;
    const ua = armMaterial.uniforms;

    if (!reducedMotion) {
      state.time += step;
    }

    const t = state.time;

    const breath = reducedMotion ? 0 : Math.sin(t * 1.65) * 0.5 + 0.5;
    const idleSway = reducedMotion ? 0 : Math.sin(t * 0.72) * 0.016;
    const idleHeadTilt = reducedMotion ? 0 : Math.sin(t * 0.58 + 0.4) * 0.042 + Math.sin(t * 1.16) * 0.012;
    const haloFloat = reducedMotion ? 0 : Math.sin(t * 1.48);

    // 1. Blink envelope (0.27s)
    let blinkVal = 0;
    if (state.blinkTimer >= 0) {
      state.blinkTimer += step;
      const p = state.blinkTimer / state.blinkDuration;
      if (p >= 1) {
        state.blinkTimer = -1;
        blinkVal = 0;
        const cb = state.onBlinkDone;
        state.onBlinkDone = null;
        cb?.();
      } else {
        blinkVal = p < 0.38
          ? Math.sin((p / 0.38) * (Math.PI * 0.5))
          : p < 0.52
            ? 1.0
            : Math.cos(((p - 0.52) / 0.48) * (Math.PI * 0.5));
      }
    }

    // 2. Wave animation (2.5s)
    let waveArm = 0;
    let waveWrist = 0;
    let waveTilt = 0;
    let waveHappy = 0;
    let waveBounce = 0;
    if (state.waveTimer >= 0) {
      state.waveTimer += step;
      const p = state.waveTimer / state.waveDuration;
      if (p >= 1) {
        state.waveTimer = -1;
        const cb = state.onWaveDone;
        state.onWaveDone = null;
        cb?.();
      } else {
        const rise = MathUtils.smoothstep(p, 0.0, 0.20);
        const fall = 1.0 - MathUtils.smoothstep(p, 0.78, 1.0);
        const env = rise * fall;
        waveArm = env;
        waveWrist = env * Math.sin((p - 0.18) * Math.PI * 6.5);
        waveTilt = env * 0.095;
        waveHappy = MathUtils.smoothstep(p, 0.06, 0.22) * (1.0 - MathUtils.smoothstep(p, 0.80, 0.98));
        waveBounce = env * (0.28 + 0.18 * Math.abs(Math.sin((p - 0.18) * Math.PI * 3.25)));
      }
    }

    // 3. Tile-holding & throwing discard choreography (0.72s)
    // Phase 1 (0..0.25s): lift hand pinching the mahjong tile clearly above the table
    // Phase 2 (0.25..0.46s): crisp forward wrist flick releasing the tile onto the river
    // Phase 3 (0.46..0.72s): smooth return to relaxed idle
    let discardArm = 0;
    let discardFlick = 0;
    let discardNod = 0;
    let discardTilt = 0;
    let discardCall = 0;
    if (state.discardTimer >= 0) {
      state.discardTimer += step;
      const dtSec = state.discardTimer;
      if (dtSec >= state.discardDuration) {
        state.discardTimer = -1;
        const cb = state.onDiscardDone;
        state.onDiscardDone = null;
        cb?.();
      } else {
        const liftIn = MathUtils.smoothstep(dtSec, 0.0, 0.15);
        const holdOut = 1.0 - MathUtils.smoothstep(dtSec, 0.48, state.discardDuration);
        discardArm = liftIn * holdOut;
        // Crisp wrist flick right at release (0.24s -> 0.38s peak -> 0.54s relax)
        if (dtSec >= 0.24 && dtSec <= 0.54) {
          const fp = (dtSec - 0.24) / 0.30;
          discardFlick = Math.sin(fp * Math.PI);
        }
        discardNod = discardArm * 0.28 + discardFlick * 0.42;
        discardTilt = discardArm * 0.055 - discardFlick * 0.04;
        if (state.discardReach) {
          discardCall = MathUtils.smoothstep(dtSec, 0.02, 0.12) * (1.0 - MathUtils.smoothstep(dtSec, 0.42, 0.65));
        }
      }
    }

    // 4. Gameplay gesture cues
    let targetCall = discardCall;
    let targetHappy = waveHappy;
    let targetReach = 0;
    let targetOther = 0;
    let targetNod = discardNod;
    let targetBounce = waveBounce;
    let cueTilt = discardTilt;

    if (state.cue) {
      state.cue.elapsed += step;
      const p = state.cue.elapsed / state.cue.duration;
      if (p >= 1) {
        state.cue = null;
      } else {
        const env = p < 0.28
          ? MathUtils.smoothstep(p, 0, 0.28)
          : 1.0 - MathUtils.smoothstep(p, 0.36, 1.0);
        const k = state.cue.kind;
        if (k === "ron" || k === "tsumo") {
          targetHappy = Math.max(targetHappy, env);
          targetReach = env * 0.85;
          targetNod = -env * 0.28;
          targetBounce = Math.max(targetBounce, env * 0.85);
          cueTilt = env * 0.075;
        } else if (k === "chi" || k === "pon" || k === "daiminkan" || k === "ankan" || k === "kakan" || k === "reach") {
          targetCall = env;
          targetReach = env * 0.95;
          targetOther = k === "reach" ? 0 : env * 0.72;
          targetNod = env * 0.65;
          targetBounce = Math.max(targetBounce, env * 0.35);
          cueTilt = -env * 0.04;
        } else if (k === "reveal") {
          targetHappy = Math.max(targetHappy, env * 0.85);
          targetReach = env * 0.65;
          targetOther = env * 0.65;
          targetNod = env * 0.55;
        } else {
          targetReach = env * 0.78;
          targetNod = env * 0.38;
        }
      }
    }

    const ease = 1.0 - Math.exp(-step * 14.0);
    state.callWeight = MathUtils.lerp(state.callWeight, targetCall, ease);
    state.happyWeight = MathUtils.lerp(state.happyWeight, targetHappy, ease);
    state.reachWeight = MathUtils.lerp(state.reachWeight, targetReach, ease);
    state.otherWeight = MathUtils.lerp(state.otherWeight, targetOther, ease);
    state.nodWeight = MathUtils.lerp(state.nodWeight, targetNod, ease);
    state.bounceWeight = MathUtils.lerp(state.bounceWeight, targetBounce, ease);

    const headTilt = idleHeadTilt + waveTilt + cueTilt;

    // Spring-damper hair physics driven by head tilt velocity
    const headDelta = (headTilt - state.lastHeadTilt) / Math.max(step, 0.001);
    state.lastHeadTilt = headTilt;
    const springForce = -18.0 * state.hairPos - 4.8 * state.hairVel - headDelta * 0.45;
    state.hairVel += springForce * step;
    state.hairPos = MathUtils.clamp(state.hairPos + state.hairVel * step, -0.8, 0.8);

    const effectiveBlink = blinkVal * (1.0 - state.happyWeight);

    // Update body uniforms
    u.uTime.value = t;
    u.uBreath.value = breath;
    u.uSway.value = idleSway;
    u.uHeadTilt.value = headTilt;
    u.uHeadNod.value = state.nodWeight;
    u.uHairSway.value = state.hairPos + idleSway * 3.0;
    u.uHaloFloat.value = haloFloat;
    u.uOtherArm.value = state.otherWeight;
    u.uBounce.value = state.bounceWeight;
    u.uBlink.value = effectiveBlink;
    u.uCall.value = state.callWeight * (1.0 - state.happyWeight);
    u.uHappy.value = state.happyWeight;

    // Update independent right arm uniforms
    ua.uBreath.value = breath;
    ua.uSway.value = idleSway;
    ua.uBounce.value = state.bounceWeight;
    ua.uWaveArm.value = waveArm;
    ua.uWaveWrist.value = waveWrist;
    ua.uReachArm.value = state.reachWeight;
    ua.uDiscardArm.value = discardArm;
    ua.uDiscardFlick.value = discardFlick;
  }

  function rotate2D(px, py, pivX, pivY, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const dx = px - pivX, dy = py - pivY;
    return [pivX + dx * c - dy * s, pivY + dx * s + dy * c];
  }

  // Computes the exact real-time world position of her pinching fingertips,
  // mirroring live2dArmRVertex math 1:1 so a held 3D mahjong tile locks cleanly to her hand.
  function heldTileWorldPosition() {
    const ua = armMaterial.uniforms;
    // Exact index/thumb pinch point on arm-r.webp (pixel ~136, 982 in 864x1152 -> u=0.157, v=0.148)
    const tipU = 0.157;
    const tipV = 0.148;
    let px = (tipU - 0.5) * width;
    let py = (tipV - 0.5) * height;

    const shX = (armR.shoulder[0] - 0.5) * width;
    const shY = (armR.shoulder[1] - 0.5) * height;
    const elX = (armR.elbow[0] - 0.5) * width;
    const elY = (armR.elbow[1] - 0.5) * height;
    const wrX = (armR.wrist[0] - 0.5) * width;
    const wrY = (armR.wrist[1] - 0.5) * height;
    const waistY = (0.34 - 0.5) * height;

    const belowShoulder = 1.0 - MathUtils.smoothstep(tipV, armR.shoulder[1] - 0.03, armR.shoulder[1] + 0.025);
    const forearmW = 1.0 - MathUtils.smoothstep(tipV, armR.elbow[1] - 0.055, armR.elbow[1] + 0.055);
    const handW = 1.0 - MathUtils.smoothstep(tipV, armR.wrist[1] - 0.035, armR.wrist[1] + 0.035);

    const uWaveArm = ua.uWaveArm.value;
    const uWaveWrist = ua.uWaveWrist.value;
    const uReachArm = ua.uReachArm.value;
    const uDiscardArm = ua.uDiscardArm.value;
    const uDiscardFlick = ua.uDiscardFlick.value;

    const shAngle = -uWaveArm * 0.72 - uReachArm * 0.24 - uDiscardArm * 1.12 + uDiscardFlick * 0.24;
    [px, py] = rotate2D(px, py, shX, shY, shAngle * belowShoulder);

    const [elMX, elMY] = rotate2D(elX, elY, shX, shY, shAngle);
    const elAngle = -uWaveArm * 0.42 - uReachArm * 0.22 - uDiscardArm * 0.62 + uDiscardFlick * 0.48 + uWaveWrist * 0.24;
    [px, py] = rotate2D(px, py, elMX, elMY, elAngle * forearmW);

    const [wrT1X, wrT1Y] = rotate2D(wrX, wrY, shX, shY, shAngle);
    const [wrMX, wrMY] = rotate2D(wrT1X, wrT1Y, elMX, elMY, elAngle);
    [px, py] = rotate2D(px, py, wrMX, wrMY, (uWaveWrist * 0.22 + uDiscardFlick * 0.36) * handW);

    px += (uDiscardArm * 0.065 + uDiscardFlick * 0.032) * width * forearmW;
    py += (uDiscardArm * 0.048 - uDiscardFlick * 0.024) * height * forearmW;

    const aboveWaist = MathUtils.smoothstep(armR.shoulder[1], 0.24, 0.52);
    py += ua.uBreath.value * aboveWaist * 0.032 + ua.uBounce.value * 0.085;
    const upperSway = MathUtils.smoothstep(armR.shoulder[1], 0.14, 0.65);
    [px, py] = rotate2D(px, py, 0, waistY, ua.uSway.value * upperSway);

    // Sit cleanly in front of her pinching fingers (+0.20 in Z)
    const pz = 0.14 + (uReachArm * 0.48 + uWaveArm * 0.14 + uDiscardArm * 1.18 + uDiscardFlick * 0.45) * (0.25 + 0.75 * forearmW) + 0.20;
    return group.localToWorld(new Vector3(px, py + height * 0.5, pz));
  }

  function handWorldPosition() {
    return heldTileWorldPosition();
  }

  function dispose() {
    group.removeFromParent();
    bodyGeometry.dispose();
    bodyMaterial.dispose();
    armGeometry.dispose();
    armMaterial.dispose();
    baseMap.dispose();
    blinkMap.dispose();
    callMap.dispose();
    happyMap.dispose();
    armRMap.dispose();
  }

  return {
    config: cfg,
    meta,
    model: group,
    width,
    height,
    shoulderLocalY: meta.pivots.shoulderR[1] * height,
    triggerBlink,
    triggerWave,
    triggerDiscard,
    triggerCue,
    resetPose,
    update,
    handWorldPosition,
    heldTileWorldPosition,
    discardProgress: () => state.discardTimer >= 0 ? state.discardTimer : -1,
    isDiscarding: () => state.discardTimer >= 0,
    isBusy: () => state.blinkTimer >= 0 || state.waveTimer >= 0 || state.discardTimer >= 0 || state.cue !== null,
    dispose
  };
}
