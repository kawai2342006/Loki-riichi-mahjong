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
    version: "20261210-v4",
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
  uniform float uBounce;
  uniform float uCelebrate;
  uniform vec2 uSize;
  uniform vec2 uNeck;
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

    // 1. Subtle 2.5D anatomical relief so low/high camera pitch has organic depth
    float centerDist = abs(uv.x - 0.5);
    float bodyRelief = (1.0 - smoothstep(0.0, 0.42, centerDist)) * smoothstep(0.05, 0.45, uv.y) * (1.0 - smoothstep(0.80, 0.96, uv.y));
    pos.z += bodyRelief * 0.22;

    // 2. Smooth chest breathing & joyous bounce
    float aboveWaist = smoothstep(0.24, 0.52, uv.y);
    float chestBand = exp(-pow((uv.y - 0.47) / 0.14, 2.0)) * (1.0 - smoothstep(0.18, 0.34, centerDist));
    p.y += uBreath * aboveWaist * 0.032 + uBounce * 0.085;
    p.x += p.x * (uBreath * chestBand * 0.016);

    // 3. Gentle whole-body idle & celebratory sway around waist
    float upperSway = smoothstep(0.14, 0.65, uv.y);
    p = rotateAround(p, waistP, uSway * upperSway);

    // 4. Head tilt, cute nod & face 2.5D depth
    float headMask = smoothstep(uNeck.y - 0.035, uNeck.y + 0.055, uv.y);
    float headCore = headMask * (1.0 - smoothstep(0.19, 0.34, centerDist) * (1.0 - smoothstep(0.62, 0.78, uv.y)));
    vec2 pHead = rotateAround(p, neckP, uHeadTilt * headCore);
    pHead.y -= uHeadNod * headCore * 0.11;
    pos.z += uHeadNod * headCore * 0.24 * smoothstep(uNeck.y, 0.85, uv.y);
    p = pHead;

    // 5. Flowing long ice-blue hair & feather ear ornaments secondary physics sway
    float outerHair = smoothstep(0.15, 0.28, centerDist)
                    * smoothstep(0.24, 0.42, uv.y)
                    * (1.0 - smoothstep(0.76, 0.86, uv.y));
    float hairTipWeight = outerHair * (1.0 - smoothstep(0.32, 0.74, uv.y) * 0.65);
    float wavePhase = sin(uTime * (1.45 + uCelebrate * 2.2) - uv.y * 5.2 + sign(uv.x - 0.5) * 0.7);
    p.x += (uHairSway * 0.095 + wavePhase * (0.022 + uCelebrate * 0.035)) * hairTipWeight;
    p.y += cos(uTime * 1.35 + uv.x * 4.0) * (0.010 + uCelebrate * 0.018) * hairTipWeight;

    // Feather wing ornaments excited flutter near ears
    float featherZone = smoothstep(0.16, 0.23, centerDist)
                      * (1.0 - smoothstep(0.28, 0.35, centerDist))
                      * smoothstep(0.64, 0.72, uv.y)
                      * (1.0 - smoothstep(0.84, 0.90, uv.y));
    float featherFlutter = sin(uTime * (2.4 + uCelebrate * 5.0) + sign(uv.x - 0.5) * 0.5)
                         * (0.012 + uBounce * 0.032 + uCelebrate * 0.038);
    p.y += featherFlutter * featherZone;
    p.x += sign(uv.x - 0.5) * featherFlutter * 0.65 * featherZone;

    // 6. Golden crescent-and-blossom halo gentle levitation (lifts higher when celebrating!)
    float haloZone = smoothstep(uHaloY - 0.02, uHaloY + 0.045, uv.y);
    p.y += (uHaloFloat * 0.045 + uCelebrate * 0.075) * haloZone;
    pos.z -= 0.06 * haloZone;

    pos.xy = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

// Unified 3D-capable arm vertex shader used by BOTH independent arm layers (arm-r & arm-l).
// Supports:
//  - True 3D forward pitch around shoulder X-axis to reach straight out over the mahjong table!
//  - Sideways/upward Z-roll for Wave & Joyful Double-Arm Win Celebration!
//  - Zero skirt stretching on either side!
const live2dArmVertex = /* glsl */ `
  uniform float uSide;        // -1.0 = Right Arm (viewer-left), +1.0 = Left Arm (viewer-right)
  uniform float uBreath;
  uniform float uSway;
  uniform float uBounce;
  uniform float uShoulderRoll;  // Z-plane outward-upward swing (positive = outward/upward away from body)
  uniform float uElbowRoll;     // Z-plane elbow bend (positive = upward/outward)
  uniform float uWristRoll;     // Z-plane wrist flutter
  uniform float uForwardPitch;  // TRUE 3D X-axis pitch forward toward +Z (mahjong table!)
  uniform float uInwardShift;   // Normalized X pull inward toward center of table (positive = inward)
  uniform float uUpwardShift;   // Normalized Y lift (positive = up)
  uniform float uForwardPush;   // Extra Z reach toward table (in units of height)
  uniform vec2 uSize;
  uniform vec4 uArmRect;      // (u0, v0, u1, v1) in full character UV
  uniform vec2 uShoulder;     // full UV
  uniform vec2 uElbow;        // full UV
  uniform vec2 uWrist;        // full UV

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
    vec2 charUv = mix(uArmRect.xy, uArmRect.zw, uv);
    vCharV = charUv.y;

    vec2 p = (charUv - 0.5) * uSize;
    vec2 waistP = vec2(0.0, (0.34 - 0.5) * uSize.y);
    vec2 shP = (uShoulder - 0.5) * uSize;
    vec2 elP = (uElbow - 0.5) * uSize;
    vec2 wrP = (uWrist - 0.5) * uSize;

    // Smooth joint weights along the arm from shoulder -> elbow -> wrist
    float belowShoulder = 1.0 - smoothstep(uShoulder.y - 0.03, uShoulder.y + 0.025, charUv.y);
    float forearmW = 1.0 - smoothstep(uElbow.y - 0.055, uElbow.y + 0.055, charUv.y);
    float handW = 1.0 - smoothstep(uWrist.y - 0.035, uWrist.y + 0.035, charUv.y);

    // 1. Z-plane shoulder / elbow / wrist rotation (uSide mirrors cleanly for Left vs Right!)
    float shAngle = uSide * uShoulderRoll;
    p = rotateAround(p, shP, shAngle * belowShoulder);

    vec2 elMoved = rotateAround(elP, shP, shAngle);
    float elAngle = uSide * uElbowRoll;
    p = rotateAround(p, elMoved, elAngle * forearmW);

    vec2 wrMoved = rotateAround(rotateAround(wrP, shP, shAngle), elMoved, elAngle);
    p = rotateAround(p, wrMoved, uSide * uWristRoll * handW);

    // 2. TRUE 3D forward pitch around shoulder X-axis toward +Z (reaching out over the mahjong table!)
    float zBase = 0.14;
    float pitch = uForwardPitch * belowShoulder;
    float dySh = p.y - shP.y;
    float cp = cos(pitch);
    float sp = sin(pitch);
    p.y = shP.y + dySh * cp;
    float zOut = zBase - dySh * sp + uForwardPush * uSize.y * (0.20 + 0.80 * forearmW);

    // Apply inward aim & upward clearance arc AFTER 3D pitch so the forearm & hand
    // arc cleanly OVER TOP of the standing tiles without ever getting pitched down into them!
    p.x += (-uSide * uInwardShift) * uSize.x * (0.25 * belowShoulder + 0.75 * forearmW);
    p.y += uUpwardShift * uSize.y * (0.30 * belowShoulder + 0.70 * forearmW);

    // 3. Match body breathing, bounce & idle sway so shoulder seam stays 100% locked
    float aboveWaist = smoothstep(0.24, 0.52, uShoulder.y);
    p.y += uBreath * aboveWaist * 0.032 + uBounce * 0.085;
    float upperSway = smoothstep(0.14, 0.65, uShoulder.y);
    p = rotateAround(p, waistP, uSway * upperSway);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, p.y, zOut, 1.0);
  }
`;

const live2dArmFragment = /* glsl */ `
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

    rgb *= uTint;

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

function makeArmLayer(name, side, armMap, armMeta, width, height, tintColor, bottomFade, renderOrder) {
  const geometry = new PlaneGeometry(1, 1, 24, 36);
  const material = new ShaderMaterial({
    name,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
    vertexShader: live2dArmVertex,
    fragmentShader: live2dArmFragment,
    uniforms: {
      uSide: { value: side },
      uArmMap: { value: armMap },
      uBreath: { value: 0 },
      uSway: { value: 0 },
      uBounce: { value: 0 },
      uShoulderRoll: { value: 0 },
      uElbowRoll: { value: 0 },
      uWristRoll: { value: 0 },
      uForwardPitch: { value: 0 },
      uInwardShift: { value: 0 },
      uUpwardShift: { value: 0 },
      uForwardPush: { value: 0 },
      uSize: { value: new Vector2(width, height) },
      uArmRect: { value: new Vector4(armMeta.rect.u0, armMeta.rect.v0, armMeta.rect.u1, armMeta.rect.v1) },
      uShoulder: { value: new Vector2(...armMeta.shoulder) },
      uElbow: { value: new Vector2(...armMeta.elbow) },
      uWrist: { value: new Vector2(...armMeta.wrist) },
      uTint: { value: tintColor },
      uBottomFade: { value: bottomFade }
    }
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.position.y = height * 0.5;
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  return { mesh, geometry, material };
}

export async function createLive2DPuppet(seat, options = {}) {
  const cfg = live2dCast[seat];
  if (!cfg) throw new Error("No Live2D config for seat " + seat);

  const query = "?v=" + cfg.version;
  const metaRes = await fetch(cfg.basePath + "meta.json" + query);
  if (!metaRes.ok) throw new Error("Failed to load Live2D meta for " + cfg.id);
  const meta = await metaRes.json();

  const loader = new TextureLoader();
  const [baseMap, blinkMap, callMap, happyMap, armRMap, armLMap] = await Promise.all([
    loadTexture(loader, cfg.basePath + "base.webp" + query),
    loadTexture(loader, cfg.basePath + "face-blink.webp" + query),
    loadTexture(loader, cfg.basePath + "face-call.webp" + query),
    loadTexture(loader, cfg.basePath + "face-happy.webp" + query),
    loadTexture(loader, cfg.basePath + "arm-r.webp" + query),
    loadTexture(loader, cfg.basePath + "arm-l.webp" + query)
  ]);

  const height = options.height ?? cfg.tableHeight;
  const width = height * meta.aspect;
  const tintColor = new Color(options.tint ?? 0xffffff);
  const bottomFade = options.bottomFade ?? 0;
  const isPreview = Boolean(options.preview);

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
      uBounce: { value: 0 },
      uCelebrate: { value: 0 },
      uBlink: { value: 0 },
      uCall: { value: 0 },
      uHappy: { value: 0 },
      uSize: { value: new Vector2(width, height) },
      uNeck: { value: new Vector2(...meta.pivots.neck) },
      uHaloY: { value: meta.pivots.haloY },
      uTint: { value: tintColor },
      uBottomFade: { value: bottomFade }
    }
  });

  const bodyMesh = new Mesh(bodyGeometry, bodyMaterial);
  bodyMesh.name = "Live2D_" + cfg.id;
  bodyMesh.position.y = height * 0.5;
  bodyMesh.renderOrder = 1;

  const armR = makeArmLayer("Live2D_ArmR_" + cfg.id, -1.0, armRMap, meta.armR, width, height, tintColor, bottomFade, 2);
  const armL = makeArmLayer("Live2D_ArmL_" + cfg.id, +1.0, armLMap, meta.armL, width, height, tintColor, bottomFade, 2);

  // Inner rig group handles whole-character standing-up lift & forward lean without disturbing seat placement!
  const rig = new Group();
  rig.name = "Live2DRig_" + cfg.id;
  rig.add(bodyMesh, armR.mesh, armL.mesh);

  const group = new Group();
  group.name = "Live2DRoot_" + cfg.id;
  group.add(rig);

  const state = {
    time: Math.random() * 6.0,
    blinkTimer: -1,
    blinkDuration: 0.27,
    waveTimer: -1,
    waveDuration: 2.5,
    // Discard choreography (high over-the-wall arc so hand NEVER clips through standing tiles!):
    //   0.00..0.22s = Lift hand HIGH ABOVE the standing tile wall (y > 1.25) while still behind tiles
    //   0.22..0.46s = Glide arm FORWARD OVER TOP of the standing tiles out over the river!
    //   0.44..0.60s = Gentle wrist push/snap releasing tile onto the river while staying clear above tiles
    //   0.60..0.94s = Lift cleanly back OVER the standing tiles and settle into seat
    discardTimer: -1,
    discardDuration: 0.94,
    discardReach: false,
    // Standing-up happy win celebration (triggers AFTER hand flips open on reveal!)
    celebrateTimer: -1,
    celebrateDelay: 0,
    celebrateDuration: 2.4,
    celebrateWeight: 0,
    onWaveDone: null,
    onBlinkDone: null,
    onDiscardDone: null,
    onCelebrateDone: null,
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
    state.celebrateTimer = -1;
    state.waveTimer = 0;
    state.onWaveDone = onDone ?? null;
  }

  function triggerDiscard(isReach = false, onDone = null) {
    state.discardTimer = 0;
    state.discardReach = Boolean(isReach);
    state.onDiscardDone = onDone ?? null;
  }

  function triggerCelebrate(durationSec = 2.6, onDone = null, delaySec = 0) {
    state.waveTimer = -1;
    state.discardTimer = -1;
    state.celebrateTimer = 0;
    state.celebrateDelay = Math.max(0, delaySec);
    state.celebrateDuration = durationSec;
    if (onDone) state.onCelebrateDone = onDone;
  }

  function triggerCue(kind, durationMs) {
    if (kind === "discard" || kind === "reach") {
      triggerDiscard(kind === "reach");
      return;
    }
    if (kind === "tsumo" || kind === "ron") {
      // Wait for the winning hand to flip open (reveal) before standing up!
      // While the 自摸 / 榮和 banner & 2D cut-in play, show an excited seated smile.
      state.cue = { kind, elapsed: 0, duration: kind === "tsumo" ? 2.1 : 0.95 };
      return;
    }
    if (kind === "reveal") {
      // Trigger joyful stand-up celebration RIGHT AFTER her 14 tiles flip open (~360ms flip)!
      state.cue = null;
      triggerCelebrate(2.35, null, 0.36);
      return;
    }
    state.cue = { kind, elapsed: 0, duration: Math.max(0.28, (durationMs ?? 550) / 1000) };
  }

  function resetPose() {
    state.cue = null;
    state.waveTimer = -1;
    state.discardTimer = -1;
    state.celebrateTimer = -1;
    state.celebrateDelay = 0;
  }

  function update(dt, reducedMotion = false) {
    const step = Math.min(Math.max(dt, 0), 0.05);
    const u = bodyMaterial.uniforms;
    const ur = armR.material.uniforms;
    const ul = armL.material.uniforms;

    if (!reducedMotion) state.time += step;
    const t = state.time;

    const breath = reducedMotion ? 0 : Math.sin(t * 1.65) * 0.5 + 0.5;
    const idleSway = reducedMotion ? 0 : Math.sin(t * 0.72) * 0.016;
    const idleHeadTilt = reducedMotion ? 0 : Math.sin(t * 0.58 + 0.4) * 0.042 + Math.sin(t * 1.16) * 0.012;
    const haloFloat = reducedMotion ? 0 : Math.sin(t * 1.48);

    // 1. Blink (0.27s)
    let blinkVal = 0;
    if (state.blinkTimer >= 0) {
      state.blinkTimer += step;
      const p = state.blinkTimer / state.blinkDuration;
      if (p >= 1) {
        state.blinkTimer = -1;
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

    // 2. Wave (2.5s)
    let waveArm = 0, waveWrist = 0, waveTilt = 0, waveHappy = 0, waveBounce = 0;
    if (state.waveTimer >= 0) {
      state.waveTimer += step;
      const p = state.waveTimer / state.waveDuration;
      if (p >= 1) {
        state.waveTimer = -1;
        const cb = state.onWaveDone;
        state.onWaveDone = null;
        cb?.();
      } else {
        const env = MathUtils.smoothstep(p, 0.0, 0.20) * (1.0 - MathUtils.smoothstep(p, 0.78, 1.0));
        waveArm = env;
        waveWrist = env * Math.sin((p - 0.18) * Math.PI * 6.5);
        waveTilt = env * 0.095;
        waveHappy = MathUtils.smoothstep(p, 0.06, 0.22) * (1.0 - MathUtils.smoothstep(p, 0.80, 0.98));
        waveBounce = env * (0.28 + 0.18 * Math.abs(Math.sin((p - 0.18) * Math.PI * 3.25)));
      }
    }

    // 3. Over-The-Wall Forward Table-Reach Discard Choreography (0.94s)
    //   Lift comes UP FIRST (0..0.18s) and stays HIGH until AFTER forward reach pulls back (0.68..0.94s),
    //   so her arm & tile ALWAYS pass cleanly OVER TOP of the standing tiles (never through them)!
    let discardLift = 0;
    let discardForward = 0;
    let discardSnap = 0;
    let discardNod = 0;
    let discardTilt = 0;
    let discardCall = 0;
    if (state.discardTimer >= 0) {
      state.discardTimer += step;
      const d = state.discardTimer;
      if (d >= state.discardDuration) {
        state.discardTimer = -1;
        const cb = state.onDiscardDone;
        state.onDiscardDone = null;
        cb?.();
      } else {
        // High clearance envelope: rises fast BEFORE moving forward, stays high until AFTER pulling back!
        discardLift = MathUtils.smoothstep(d, 0.0, 0.16) * (1.0 - MathUtils.smoothstep(d, 0.68, 0.94));
        // Forward reach over top of the standing tiles: starts AFTER lift is high (0.18s), pulls back BEFORE lift drops (0.70s)!
        discardForward = MathUtils.smoothstep(d, 0.18, 0.42) * (1.0 - MathUtils.smoothstep(d, 0.54, 0.76));
        // Gentle forward push/flick right above the river (0.42..0.58s)
        if (d >= 0.40 && d <= 0.60) {
          discardSnap = Math.sin(((d - 0.40) / 0.20) * Math.PI);
        }
        discardNod = discardLift * 0.18 + discardForward * 0.28 + discardSnap * 0.26;
        discardTilt = discardLift * 0.04 - discardForward * 0.025;
        if (state.discardReach) {
          discardCall = MathUtils.smoothstep(d, 0.02, 0.12) * (1.0 - MathUtils.smoothstep(d, 0.58, 0.85));
        }
      }
    }

    // 4. Stand-Up Joyful Win Celebration (triggers AFTER hand flips open!)
    let celebTarget = 0;
    let celebCheerWave = 0;
    let celebHop = 0;
    let celebSway = 0;
    let celebTilt = 0;
    let preRevealSmile = 0;
    if (state.celebrateTimer >= 0) {
      state.celebrateTimer += step;
      const elapsedSinceTrigger = state.celebrateTimer;
      if (elapsedSinceTrigger < state.celebrateDelay) {
        // While winning tiles are actively flipping open, smile brightly in seat before jumping up!
        preRevealSmile = MathUtils.smoothstep(elapsedSinceTrigger, 0.0, Math.max(0.12, state.celebrateDelay * 0.7));
      } else {
        const c = elapsedSinceTrigger - state.celebrateDelay;
        const dur = state.celebrateDuration;
        if (c >= dur) {
          state.celebrateTimer = -1;
          state.celebrateDelay = 0;
          const cb = state.onCelebrateDone;
          state.onCelebrateDone = null;
          cb?.();
        } else {
          // Energetic stand-up rise (0..0.30s with spring overshoot), hold upright, smooth sit down (last 0.46s)
          const rise = MathUtils.smoothstep(c, 0.0, 0.28);
          const overshoot = c < 0.46 ? Math.sin(Math.min(1, c / 0.46) * Math.PI) * 0.14 : 0;
          const sit = 1.0 - MathUtils.smoothstep(c, Math.max(0.5, dur - 0.46), dur);
          celebTarget = Math.min(1.14, (rise + overshoot) * sit);
          const active = MathUtils.smoothstep(c, 0.12, 0.30) * sit;
          celebHop = active * Math.abs(Math.sin(c * 6.8));
          celebCheerWave = active * Math.sin(c * 7.6);
          celebSway = active * Math.sin(c * 3.8) * 0.045;
          celebTilt = active * Math.sin(c * 3.8 + 0.4) * 0.095;
        }
      }
    }

    // 5. Other Gameplay Call Cues (吃 / 碰 / 槓 / 摸牌 / pre-reveal 自摸・榮和 smile)
    let targetCall = discardCall;
    let targetHappy = Math.max(waveHappy, Math.min(1, celebTarget), preRevealSmile);
    let targetReach = 0;
    let targetOther = 0;
    let targetNod = discardNod;
    let targetBounce = Math.max(waveBounce, celebHop * 0.85);
    let cueTilt = discardTilt + celebTilt;

    if (state.cue) {
      state.cue.elapsed += step;
      const p = state.cue.elapsed / state.cue.duration;
      if (p >= 1) {
        state.cue = null;
      } else {
        const env = p < 0.22
          ? MathUtils.smoothstep(p, 0, 0.22)
          : 1.0 - MathUtils.smoothstep(p, 0.72, 1.0);
        const k = state.cue.kind;
        if (k === "tsumo" || k === "ron") {
          // Pre-reveal beat: stay seated with a bright eager happy smile!
          targetHappy = Math.max(targetHappy, env);
          targetBounce = Math.max(targetBounce, env * 0.25);
          cueTilt += env * 0.045;
        } else if (k === "chi" || k === "pon" || k === "daiminkan" || k === "ankan" || k === "kakan") {
          targetCall = Math.max(targetCall, env);
          targetReach = env * 0.85;
          targetOther = env * 0.80;
          targetNod = Math.max(targetNod, env * 0.65);
          targetBounce = Math.max(targetBounce, env * 0.35);
          cueTilt -= env * 0.04;
        } else {
          // draw
          targetReach = env * 0.55;
          targetNod = Math.max(targetNod, env * 0.30);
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
    state.celebrateWeight = MathUtils.lerp(state.celebrateWeight, celebTarget, 1.0 - Math.exp(-step * 11.0));

    const celeb = Math.max(0, state.celebrateWeight);
    const headTilt = idleHeadTilt + waveTilt + cueTilt;

    // Spring-damper hair physics driven by head tilt velocity & happy jumps
    const headDelta = (headTilt - state.lastHeadTilt) / Math.max(step, 0.001);
    state.lastHeadTilt = headTilt;
    const springForce = -18.0 * state.hairPos - 4.8 * state.hairVel - headDelta * 0.45;
    state.hairVel += springForce * step;
    state.hairPos = MathUtils.clamp(state.hairPos + state.hairVel * step, -0.85, 0.85);

    const effectiveBlink = blinkVal * (1.0 - state.happyWeight);

    // Whole-character rig posture:
    //  - Discard: rise up slightly (+0.48 on table) & lean gently forward so shoulder clears the tile wall!
    //  - Celebrate: STAND UP enthusiastically out of her chair with happy rhythmic hops!
    const standLift = celeb * (isPreview ? height * 0.085 : height * 0.215) + celebHop * (isPreview ? 0.09 : 0.22);
    const overWallLift = discardLift * (isPreview ? 0.06 : 0.48);
    rig.position.y = standLift + overWallLift;
    rig.position.z = discardForward * (isPreview ? 0.24 : 0.46) + celeb * (isPreview ? 0.14 : 0.36);
    rig.rotation.x = discardForward * (isPreview ? 0.06 : 0.10) - celeb * 0.04;
    rig.rotation.z = celebSway;

    // Update Body Uniforms
    u.uTime.value = t;
    u.uBreath.value = breath;
    u.uSway.value = idleSway + celebSway * 0.6;
    u.uHeadTilt.value = headTilt;
    u.uHeadNod.value = state.nodWeight - celeb * 0.18;
    u.uHairSway.value = state.hairPos + (idleSway + celebSway) * 3.0;
    u.uHaloFloat.value = haloFloat + celebHop * 0.6;
    u.uBounce.value = state.bounceWeight;
    u.uCelebrate.value = Math.min(1, celeb);
    u.uBlink.value = effectiveBlink;
    u.uCall.value = state.callWeight * (1.0 - state.happyWeight);
    u.uHappy.value = state.happyWeight;

    // Compute Right Arm (viewer-left) kinematics:
    //  - Discard: FIRST lifts high ABOVE standing tile top (y > 1.25), THEN extends forward
    //    OVER TOP of the standing tiles to push the tile out over the river, NEVER clipping through!
    //  - Wave: classic cheerful sideways wave
    //  - Celebrate: high joyful victory raise + rhythmic cheer!
    const rShoulderRoll =
      waveArm * 0.72
      + state.reachWeight * 0.22
      + discardLift * (0.98 - discardForward * 0.48)
      + celeb * 1.12 + celebCheerWave * 0.16;
    const rElbowRoll =
      waveArm * 0.42
      + state.reachWeight * 0.18
      + discardLift * (0.56 - discardForward * 0.36) - discardSnap * 0.24
      + celeb * 0.56 + celebCheerWave * 0.24;
    const rWristRoll =
      waveWrist * 0.24
      - discardSnap * 0.34
      + celebCheerWave * 0.28;
    const rForwardPitch =
      state.reachWeight * 0.48
      + discardLift * 0.28
      + discardForward * 1.18
      + discardSnap * 0.12
      + celeb * 0.16;
    const rInwardShift =
      discardLift * 0.04 + discardForward * 0.13 + discardSnap * 0.04;
    // Strong post-pitch upward clearance arc so forearm & hand glide clearly OVER y=0.88 standing tiles!
    const rUpwardShift =
      discardLift * 0.115 + discardForward * 0.055 - discardSnap * 0.025 + celeb * 0.04;
    const rForwardPush =
      state.reachWeight * 0.05 + discardForward * 0.09 + discardSnap * 0.04 + waveArm * 0.02;

    ur.uBreath.value = breath;
    ur.uSway.value = idleSway + celebSway * 0.6;
    ur.uBounce.value = state.bounceWeight;
    ur.uShoulderRoll.value = rShoulderRoll;
    ur.uElbowRoll.value = rElbowRoll;
    ur.uWristRoll.value = rWristRoll;
    ur.uForwardPitch.value = rForwardPitch;
    ur.uInwardShift.value = rInwardShift;
    ur.uUpwardShift.value = rUpwardShift;
    ur.uForwardPush.value = rForwardPush;

    // Compute Left Arm (viewer-right) kinematics:
    //  - Celebrate: symmetric high victory raise + joyful cheer!
    //  - Calls (吃/碰/槓): clean forward reach toward table!
    const lShoulderRoll =
      state.otherWeight * 0.24
      + celeb * 1.12 - celebCheerWave * 0.16;
    const lElbowRoll =
      state.otherWeight * 0.20
      + celeb * 0.56 - celebCheerWave * 0.24;
    const lWristRoll = -celebCheerWave * 0.28;
    const lForwardPitch = state.otherWeight * 0.55 + celeb * 0.16;
    const lUpwardShift = celeb * 0.04;
    const lForwardPush = state.otherWeight * 0.06;

    ul.uBreath.value = breath;
    ul.uSway.value = idleSway + celebSway * 0.6;
    ul.uBounce.value = state.bounceWeight;
    ul.uShoulderRoll.value = lShoulderRoll;
    ul.uElbowRoll.value = lElbowRoll;
    ul.uWristRoll.value = lWristRoll;
    ul.uForwardPitch.value = lForwardPitch;
    ul.uInwardShift.value = 0;
    ul.uUpwardShift.value = lUpwardShift;
    ul.uForwardPush.value = lForwardPush;
  }

  function rotate2D(px, py, pivX, pivY, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const dx = px - pivX, dy = py - pivY;
    return [pivX + dx * c - dy * s, pivY + dx * s + dy * c];
  }

  // Computes exact real-time 3D world position of her pinching fingertips,
  // mirroring live2dArmVertex (including TRUE 3D forward X-pitch & rig lean!) 1:1.
  function heldTileWorldPosition() {
    const ur = armR.material.uniforms;
    const armMeta = meta.armR;
    const side = -1.0;
    // Exact index/thumb pinch point on arm-r.webp (pixel ~136, 982 in 864x1152 -> u=0.157, v=0.148)
    const tipU = 0.157;
    const tipV = 0.148;
    let px = (tipU - 0.5) * width;
    let py = (tipV - 0.5) * height;

    const shX = (armMeta.shoulder[0] - 0.5) * width;
    const shY = (armMeta.shoulder[1] - 0.5) * height;
    const elX = (armMeta.elbow[0] - 0.5) * width;
    const elY = (armMeta.elbow[1] - 0.5) * height;
    const wrX = (armMeta.wrist[0] - 0.5) * width;
    const wrY = (armMeta.wrist[1] - 0.5) * height;
    const waistY = (0.34 - 0.5) * height;

    const belowShoulder = 1.0 - MathUtils.smoothstep(tipV, armMeta.shoulder[1] - 0.03, armMeta.shoulder[1] + 0.025);
    const forearmW = 1.0 - MathUtils.smoothstep(tipV, armMeta.elbow[1] - 0.055, armMeta.elbow[1] + 0.055);
    const handW = 1.0 - MathUtils.smoothstep(tipV, armMeta.wrist[1] - 0.035, armMeta.wrist[1] + 0.035);

    const shAngle = side * ur.uShoulderRoll.value;
    [px, py] = rotate2D(px, py, shX, shY, shAngle * belowShoulder);

    const [elMX, elMY] = rotate2D(elX, elY, shX, shY, shAngle);
    const elAngle = side * ur.uElbowRoll.value;
    [px, py] = rotate2D(px, py, elMX, elMY, elAngle * forearmW);

    const [wrT1X, wrT1Y] = rotate2D(wrX, wrY, shX, shY, shAngle);
    const [wrMX, wrMY] = rotate2D(wrT1X, wrT1Y, elMX, elMY, elAngle);
    [px, py] = rotate2D(px, py, wrMX, wrMY, side * ur.uWristRoll.value * handW);

    // Mirror exact 3D forward X-pitch toward +Z (mahjong table!)
    const zBase = 0.14;
    const pitch = ur.uForwardPitch.value * belowShoulder;
    const dySh = py - shY;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    py = shY + dySh * cp;
    let pz = zBase - dySh * sp + ur.uForwardPush.value * height * (0.20 + 0.80 * forearmW);

    // Mirror post-pitch inward aim & upward clearance arc 1:1 with live2dArmVertex!
    px += (-side * ur.uInwardShift.value) * width * (0.25 * belowShoulder + 0.75 * forearmW);
    py += ur.uUpwardShift.value * height * (0.30 * belowShoulder + 0.70 * forearmW);

    const aboveWaist = MathUtils.smoothstep(armMeta.shoulder[1], 0.24, 0.52);
    py += ur.uBreath.value * aboveWaist * 0.032 + ur.uBounce.value * 0.085;
    const upperSway = MathUtils.smoothstep(armMeta.shoulder[1], 0.14, 0.65);
    [px, py] = rotate2D(px, py, 0, waistY, ur.uSway.value * upperSway);

    // Offset slightly in front of fingers (+0.16) so 3D tile never clips behind arm plane
    pz += 0.16;

    group.updateMatrixWorld(true);
    return rig.localToWorld(new Vector3(px, py + height * 0.5, pz));
  }

  function handWorldPosition() {
    return heldTileWorldPosition();
  }

  function dispose() {
    group.removeFromParent();
    bodyGeometry.dispose();
    bodyMaterial.dispose();
    armR.geometry.dispose();
    armR.material.dispose();
    armL.geometry.dispose();
    armL.material.dispose();
    baseMap.dispose();
    blinkMap.dispose();
    callMap.dispose();
    happyMap.dispose();
    armRMap.dispose();
    armLMap.dispose();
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
    triggerCelebrate,
    triggerCue,
    resetPose,
    update,
    handWorldPosition,
    heldTileWorldPosition,
    discardProgress: () => state.discardTimer >= 0 ? state.discardTimer : -1,
    isDiscarding: () => state.discardTimer >= 0,
    isCelebrating: () => state.celebrateTimer >= 0,
    isBusy: () => state.blinkTimer >= 0 || state.waveTimer >= 0 || state.discardTimer >= 0 || state.celebrateTimer >= 0 || state.cue !== null,
    dispose
  };
}
