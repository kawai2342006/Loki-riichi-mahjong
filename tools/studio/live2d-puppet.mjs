import {
  CanvasTexture, Color, DoubleSide, Group, LinearFilter, MathUtils, Mesh, MeshBasicMaterial,
  PlaneGeometry, SRGBColorSpace, ShaderMaterial, TextureLoader, Vector2, Vector3, Vector4
} from "three";

// Registry of seats upgraded to the 2.5D Live2D layered character system.
// Other seats automatically fall back to their existing GLB models.
export const live2dCast = {
  1: {
    id: "kohaku",
    basePath: "./assets/studio/live2d/kohaku/",
    version: "20261211-v8",
    hasPoseSprites: true,
    hasWavePose: true,
    hasCelebrateStand: true,
    hasArmLayers: false,
    hairStyle: "twintails",
    // Right-side seat: seated HIGHER & CENTERED cleanly behind her standing wall,
    // gazing 45° left across the mahjong table center, with exact 3D table-top cover occlusion!
    tableHeight: 7.75,
    shoulderWorldY: 1.94,
    seatXOffset: 0.34,
    seatZOffset: -1.30,
    tableYaw: -0.44,
    // Grounded full-body celebration in the open right-side floor space (chair slides back out of the way!):
    // Stands firmly with BOTH feet on the floor -> crouches -> springs into \o/ mid-air pose -> lands on both feet (x3)!
    celebScale: 1.24,
    celebStandCenterY: 3.12,
    celebCenterY: 3.88,
    celebJumpY: 0.86,
    celebWorldX: 1.78,
    celebWorldZ: -1.18,
    celebYawDelta: 0.54,
    celebGrounded: true,
    previewHeight: 3.35
  },
  2: {
    id: "tsukiyo",
    basePath: "./assets/studio/live2d/tsukiyo/",
    version: "20261211-v8",
    hasPoseSprites: true,
    hasWavePose: false,
    hasCelebrateStand: true,
    hasArmLayers: true,
    hairStyle: "flowing",
    // World-space dimensions when seated at the parlor table
    tableHeight: 8.15,
    shoulderWorldY: 1.32,
    seatZOffset: 0.14,
    // 1:1 seated-scale grounded celebration behind Seat 2 (chair slides back out of the way!):
    // Stands ready behind her seat -> gentle knee dip -> springs into \o/ jump -> lands smoothly (x3)!
    celebScale: 1.24,
    celebStandCenterY: 1.33,
    celebCenterY: 2.56,
    celebJumpY: 0.80,
    celebWorldX: 0,
    celebWorldZ: -0.24,
    celebGrounded: true,
    celebShadow: false,
    // Preview stage height
    previewHeight: 3.35
  },
  3: {
    id: "cissnei",
    basePath: "./assets/studio/live2d/cissnei/",
    version: "20261229-real-v4",
    hasPoseSprites: true,
    hasDiscardHandPose: false,
    hasWavePose: true,
    hasCelebrateStand: true,
    hasArmLayers: false,
    hairStyle: "flowing",
    // Left-side seat (exact mirror of Seat 1 Kohaku): seated cleanly behind her left standing wall,
    // gazing 45° right across the mahjong table center, with exact 3D table-top cover occlusion!
    tableHeight: 7.35,
    shoulderWorldY: 1.92,
    seatXOffset: -0.34,
    seatZOffset: -1.30,
    tableYaw: 0.44,
    // Two-stage 1:1 grounded celebration in the open left-side floor space (chair slides back out of the way,
    // both black stiletto heels planted on floor -> crouch -> \o/ jump -> land x3 cleanly below top-left Dora HUD!)
    celebScale: 1.36,
    celebStandCenterY: 2.87,
    celebCenterY: 3.30,
    celebJumpY: 0.76,
    celebWorldX: -1.55,
    celebWorldZ: -0.35,
    celebYawDelta: -0.54,
    celebGrounded: true,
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
  uniform vec2 uSize;
  uniform vec2 uNeck;
  uniform float uHaloY;
  uniform float uTwinTails;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vArmOverTable;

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

    // Subtle 2.5D anatomical relief
    float centerDist = abs(uv.x - 0.5);
    float bodyRelief = (1.0 - smoothstep(0.0, 0.42, centerDist)) * smoothstep(0.05, 0.45, uv.y) * (1.0 - smoothstep(0.80, 0.96, uv.y));
    pos.z += bodyRelief * 0.22;

    // Smooth chest breathing & subtle bounce
    float aboveWaist = smoothstep(0.24, 0.52, uv.y);
    float chestBand = exp(-pow((uv.y - 0.47) / 0.14, 2.0)) * (1.0 - smoothstep(0.18, 0.34, centerDist));
    p.y += uBreath * aboveWaist * 0.032 + uBounce * 0.085;
    p.x += p.x * (uBreath * chestBand * 0.016);

    // Gentle idle sway around waist
    float upperSway = smoothstep(0.14, 0.65, uv.y);
    p = rotateAround(p, waistP, uSway * upperSway);

    // Head tilt & nod
    float headMask = smoothstep(uNeck.y - 0.035, uNeck.y + 0.055, uv.y);
    float headCore = headMask * (1.0 - smoothstep(0.19, 0.34, centerDist) * (1.0 - smoothstep(0.62, 0.78, uv.y)));
    vec2 pHead = rotateAround(p, neckP, uHeadTilt * headCore);
    pHead.y -= uHeadNod * headCore * 0.11;
    pos.z += uHeadNod * headCore * 0.24 * smoothstep(uNeck.y, 0.85, uv.y);
    p = pHead;

    // Flowing long hair OR bouncy twin-tails & ear ornaments
    float outerHair = smoothstep(0.15, 0.28, centerDist)
                    * smoothstep(0.24, 0.42, uv.y)
                    * (1.0 - smoothstep(0.76, 0.86, uv.y));
    float hairTipWeight = outerHair * (1.0 - smoothstep(0.32, 0.74, uv.y) * 0.65);
    float twinZone = smoothstep(0.16, 0.27, centerDist)
                   * smoothstep(0.42, 0.56, uv.y)
                   * (1.0 - smoothstep(0.84, 0.92, uv.y));
    float twinTipWeight = twinZone * (1.0 - smoothstep(0.45, 0.85, uv.y) * 0.72);
    float activeHairW = mix(hairTipWeight, twinTipWeight * 1.35, uTwinTails);
    float wavePhase = sin(uTime * mix(1.45, 2.05, uTwinTails) - uv.y * 5.2 + sign(uv.x - 0.5) * 0.7);
    p.x += (uHairSway * 0.105 + wavePhase * 0.026) * activeHairW;
    p.y += (cos(uTime * 1.6 + uv.x * 4.0) * 0.014 + uBounce * 0.045 * uTwinTails) * activeHairW;

    float featherZone = smoothstep(0.16, 0.23, centerDist)
                      * (1.0 - smoothstep(0.28, 0.35, centerDist))
                      * smoothstep(0.64, 0.72, uv.y)
                      * (1.0 - smoothstep(0.84, 0.90, uv.y));
    float featherFlutter = sin(uTime * 2.4 + sign(uv.x - 0.5) * 0.5) * (0.012 + uBounce * 0.032);
    p.y += featherFlutter * featherZone;
    p.x += sign(uv.x - 0.5) * featherFlutter * 0.65 * featherZone;

    // Golden crescent-and-blossom halo float (disabled for non-halo characters like twintail bow)
    float haloZone = smoothstep(uHaloY - 0.02, uHaloY + 0.045, uv.y) * (1.0 - uTwinTails);
    p.y += uHaloFloat * 0.045 * haloZone;
    pos.z -= 0.06 * haloZone;

    pos.xy = p;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vArmOverTable = 0.0;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Dedicated vertex shader for the anime foreshortened forward-push Discard Pose (pose-discard.webp)
// Gently lunges her foreshortened right arm & hand OVER the standing tiles & drops cleanly onto the river!
const live2dDiscardVertex = /* glsl */ `
  uniform float uTime;
  uniform float uBreath;
  uniform float uHeadTilt;
  uniform float uHeadNod;
  uniform float uHairSway;
  uniform float uHaloFloat;
  uniform float uPush;       // 0 -> 1 forward push extension toward table
  uniform float uDrop;       // 0 -> 1 crisp downward tile placement snap (打落去)
  uniform float uPluck;      // 0 -> 1 upward pluck arc when pulling a tile out from inside standing hand (手切)
  uniform float uPushScale;  // Subtle perspective growth of hand as it extends forward
  uniform float uSideSeat;   // 0 = opposite Seat 2, 1 = side seats (Seat 1 Kohaku / Seat 3 Cissnei)
  uniform float uSideDir;    // +1 = Seat 1 (right seat facing left), -1 = Seat 3 (left seat facing right)
  uniform vec2 uSize;
  uniform vec2 uNeck;
  uniform vec2 uHandTip;     // UV of curved fingertips on pose-discard.webp
  uniform float uHaloY;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vArmOverTable;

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
    float centerDist = abs(uv.x - 0.5);

    // Subtle 2.5D body relief (kept subtle on front seat so torso/obi stay strictly behind far table rim!)
    float bodyRelief = (1.0 - smoothstep(0.0, 0.42, centerDist)) * smoothstep(0.05, 0.45, uv.y) * (1.0 - smoothstep(0.80, 0.96, uv.y));
    pos.z += bodyRelief * mix(0.14, 0.22, uSideSeat);

    // Side seats:
    //   - Seat 1 (Kohaku, uSideDir=+1): calibrated ellipse on viewer-left outstretched hand & upper cuff ONLY
    //     (cut cleanly above v>=0.425 so her lower hanging haori bell sleeve stays behind the table rim & never clips tiles!)
    //   - Seat 3 (Cissnei, uSideDir=-1): SURGICAL outer-wrist mask strictly to the right of her bodice (u>=0.635)
    //     and below her chin/far-shoulder (v<=0.635) so chin, far bare shoulder & black satin bust have 0.000 distortion!
    float kohakuUpperCut = smoothstep(0.425, 0.468, uv.y);
    vec2 dHandSide = (uv - (uHandTip + vec2(0.085 * uSideDir, 0.015))) / vec2(0.215, 0.165);
    float kohakuHandMask = (1.0 - smoothstep(0.55, 1.15, length(dHandSide))) * kohakuUpperCut;
    vec2 dTipSide = (uv - uHandTip) / vec2(0.145, 0.125);
    float kohakuTipMask = (1.0 - smoothstep(0.45, 1.15, length(dTipSide))) * kohakuUpperCut;

    float cissneiWristMask = smoothstep(0.635, 0.715, uv.x)
                           * smoothstep(0.39, 0.44, uv.y)
                           * (1.0 - smoothstep(0.585, 0.635, uv.y));
    float handMaskSide = uSideDir > 0.0 ? kohakuHandMask : cissneiWristMask;
    float tipMaskSide = uSideDir > 0.0 ? kohakuTipMask : cissneiWristMask * smoothstep(0.71, 0.80, uv.x);

    // Seat 2 (Tsukiyo front seat): SURGICAL razor-clean arm mask running directly through the empty transparent gap
    // u_gap(v) = 0.296 + (v - 0.255) * 0.68 between her right thumb/cuff and her flared white skirt & bodice,
    // giving 1.000 weight on every opaque finger/forearm pixel and 0.000 on skirt/hair!
    float leftEdgeFront = 0.180 - smoothstep(0.295, 0.340, uv.y) * 0.036 + max(0.0, uv.y - 0.395) * 0.44;
    float rightGapFront = min(0.346, 0.296 + max(0.0, uv.y - 0.255) * 0.68);
    float armRightCut = 1.0 - smoothstep(rightGapFront - 0.004, rightGapFront + 0.004, uv.x);
    float armLeftCut = smoothstep(leftEdgeFront - 0.008, leftEdgeFront + 0.012, uv.x);
    float armBotCut = smoothstep(0.244, 0.251, uv.y);
    float armTopCut = 1.0 - smoothstep(0.485, 0.545, uv.y);
    float handMaskFront = armRightCut * armLeftCut * armBotCut * armTopCut;
    float tipMaskFront = handMaskFront * (1.0 - smoothstep(0.390, 0.455, uv.y));

    float handMask = mix(handMaskFront, handMaskSide, uSideSeat);
    float tipMask = mix(tipMaskFront, tipMaskSide, uSideSeat);

    if (uSideSeat > 0.5 && uSideDir < 0.0) {
      // Seat 3 (Cissnei): Hips & thighs stay 100% planted in her chair while her upper torso leans naturally
      // forward-right from the waist (+7.5 deg) toward the table and her outer right wrist taps gently downward
      // over the top edge of the standing tiles onto the felt (zero chest/shoulder warp, zero dogleg Z-kink)!
      vec2 wristP = (vec2(0.635, 0.510) - 0.5) * uSize;
      float wristAngle = (-0.065 * uDrop - 0.020 * uPush + 0.08 * uPluck) * cissneiWristMask;
      p = rotateAround(p, wristP, wristAngle);
      p.x += (0.038 * uPush + 0.012 * uPluck) * uSize.x * cissneiWristMask;
      p.y += (0.010 - 0.004 * uDrop + 0.018 * uPluck) * uSize.y * cissneiWristMask;
      pos.z += (0.44 + 0.30 * uPush) * cissneiWristMask;

      vec2 waistCissnei = (vec2(0.40, 0.20) - 0.5) * uSize;
      float mWaist = smoothstep(0.16, 0.48, uv.y);
      float waistAngle = -(0.075 * uPush + 0.035 * uPluck) * mWaist;
      p = rotateAround(p, waistCissnei, waistAngle);
    } else if (uSideSeat < 0.5) {
      // Seat 2 (Tsukiyo front-facing): 3D shoulder-pitch foreshortening around her right shoulder (v=0.525)
      // pitches her forearm & hand cleanly UP and FORWARD over the 0.81m standing tile wall onto the river
      // (C1 seamless at shoulder v=0.525 where dy=0, while keeping fingertips & forearm at world Y >= 1.02m > 0.81m)!
      float shYFront = (0.525 - 0.5) * uSize.y;
      float dySh = max(0.0, shYFront - p.y);
      float pitchFront = 1.18 + 0.10 * uPush + 0.08 * uPluck - 0.05 * uDrop;
      float pitchLiftY = dySh * (1.0 - cos(pitchFront)) + (0.095 + 0.032 * uPluck - 0.012 * uDrop) * uSize.y;
      float pitchPushZ = dySh * sin(pitchFront) + (0.035 + 0.085 * uPush + 0.020 * uPluck) * uSize.y;
      float inwardXFront = (0.032 * handMaskFront + 0.022 * tipMaskFront) * uSize.x * uPush
                         + (0.048 * handMaskFront + 0.034 * tipMaskFront) * uSize.x * uPluck;

      vec2 handCenterP = (uHandTip - 0.5) * uSize;
      p = mix(p, handCenterP + (p - handCenterP) * (1.0 + uPushScale * uPush * 0.55), tipMaskFront * 0.75);
      p.x += inwardXFront;
      p.y += pitchLiftY * handMaskFront;
      pos.z += pitchPushZ * handMaskFront;
    } else {
      // Seat 1 (Kohaku right-side): outstretched right hand & upper cuff pass cleanly high above her standing wall!
      float pluckYSide = (0.024 * handMaskSide + 0.032 * tipMaskSide) * uSize.y * uPluck;
      float liftYSide = (0.034 * handMaskSide + 0.018 * tipMaskSide) * uSize.y + pluckYSide;
      float dropYSide = -(0.012 * tipMaskSide) * uSize.y * uDrop;
      float extendXSide = -uSideDir * (0.052 * handMaskSide + 0.036 * tipMaskSide) * uSize.x * uPush;
      float pushZSide = (0.052 * handMaskSide + 0.034 * tipMaskSide) * uSize.y * uPush + 0.025 * handMaskSide * uSize.y * uPluck;

      vec2 handCenterP = (uHandTip - 0.5) * uSize;
      p = mix(p, handCenterP + (p - handCenterP) * (1.0 + uPushScale * uPush * 0.35), tipMaskSide * 0.85);
      p.x += extendXSide;
      p.y += liftYSide + dropYSide;
      pos.z += 0.44 * handMaskSide + 0.32 * tipMaskSide + pushZSide;
    }

    // Gentle head nod following her tile push
    float headMask = smoothstep(uNeck.y - 0.035, uNeck.y + 0.055, uv.y);
    float headCore = headMask * (1.0 - smoothstep(0.19, 0.34, centerDist) * (1.0 - smoothstep(0.62, 0.78, uv.y)));
    vec2 pHead = rotateAround(p, neckP, uHeadTilt * headCore);
    pHead.y -= uHeadNod * headCore * 0.11;
    pos.z += uHeadNod * headCore * 0.20 * smoothstep(uNeck.y, 0.85, uv.y);
    p = pHead;

    // Flowing hair sway (masked out of hand zone)
    float outerHair = smoothstep(0.16, 0.29, centerDist)
                    * smoothstep(0.24, 0.42, uv.y)
                    * (1.0 - smoothstep(0.76, 0.86, uv.y))
                    * (1.0 - handMask * 0.9);
    float wavePhase = sin(uTime * 1.55 - uv.y * 5.2 + sign(uv.x - 0.5) * 0.7);
    p.x += (uHairSway * 0.08 + wavePhase * 0.02) * outerHair;

    // Golden halo float
    float haloZone = smoothstep(uHaloY - 0.02, uHaloY + 0.045, uv.y);
    p.y += uHaloFloat * 0.045 * haloZone;
    pos.z -= 0.06 * haloZone;

    pos.xy = p;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    // Allow ONLY her raised straight outstretched hand & forearm to pass cleanly OVER
    // the table rim & standing wall, while her lower hanging sleeve (Kohaku) & skirt stay cleanly covered!
    float upperArmBand = uSideSeat < 0.5
      ? 1.0
      : (uSideDir > 0.0
          ? smoothstep(0.435, 0.475, uv.y)
          : smoothstep(0.41, 0.46, uv.y) * smoothstep(0.55, 0.61, uv.x));
    vArmOverTable = smoothstep(0.06, 0.34, max(handMask, tipMask)) * upperArmBand;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Dedicated vertex shader for the Right-Hand Side-Sweep Meld Push/Pull Pose (pose-meld.webp)
// Seat 2: sweeps right arm outward to viewer-left (-X meld corner).
// Seat 1 (Kohaku): pulls/sweeps right arm RIGHTWARD (+X) & BACK-UP along her right-hand meld rail (-Z) into top-right meld corner!
const live2dMeldVertex = /* glsl */ `
  uniform float uTime;
  uniform float uBreath;
  uniform float uHeadTilt;
  uniform float uHeadNod;
  uniform float uHairSway;
  uniform float uHaloFloat;
  uniform float uSweep;      // -0.35 (near table center) -> +1.0 (pulled to her meld corner!)
  uniform float uSideSeat;   // 0 = opposite Seat 2, 1 = side seats (Seat 1 Kohaku / Seat 3 Cissnei)
  uniform float uSideDir;    // +1 = Seat 1 (arm on viewer-left), -1 = Seat 3 (arm on viewer-right)
  uniform vec2 uSize;
  uniform vec2 uNeck;
  uniform float uHaloY;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vArmOverTable;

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
    float centerDist = abs(uv.x - 0.5);

    // Subtle 2.5D relief
    float bodyRelief = (1.0 - smoothstep(0.0, 0.42, centerDist)) * smoothstep(0.05, 0.45, uv.y) * (1.0 - smoothstep(0.80, 0.96, uv.y));
    pos.z += bodyRelief * mix(0.14, 0.22, uSideSeat);

    // Side seats (Seat 1: raised melding hand & upper cuff u<0.32, v>=0.425 so lower bell sleeve stays tucked behind rim;
    // Seat 3: right arm crossing to viewer-right u>0.56)
    float sideU = mix(uv.x, 1.0 - uv.x, step(uSideDir, 0.0));
    float armMaskSide = uSideDir < 0.0
      ? smoothstep(0.54, 0.64, uv.x) * smoothstep(0.41, 0.46, uv.y) * (1.0 - smoothstep(0.62, 0.69, uv.y))
      : (1.0 - smoothstep(0.24, 0.34, sideU)) * smoothstep(0.425, 0.470, uv.y) * (1.0 - smoothstep(0.64, 0.72, uv.y));
    float handTipMaskSide = (1.0 - smoothstep(0.14, 0.28, sideU)) * armMaskSide;

    // Seat 2 (Tsukiyo): surgical arm-only mask (excludes obi/bodice u>=0.35 & white skirt v<=0.325!)
    float armMaskFront = (1.0 - smoothstep(0.332, 0.352, uv.x))
                       * smoothstep(0.320, 0.336, uv.y)
                       * (1.0 - smoothstep(0.495, 0.548, uv.y));
    float handTipMaskFront = armMaskFront * (1.0 - smoothstep(0.21, 0.28, uv.x));

    float armMask = mix(armMaskFront, armMaskSide, uSideSeat);
    float handTipMask = mix(handTipMaskFront, handTipMaskSide, uSideSeat);

    // Seat 2 (front-facing): 3D shoulder-pitch foreshortening around v=0.525 lifts her right arm & open hand
    // cleanly ABOVE the 0.81m standing tiles while sweeping outward to viewer-left (-X meld corner)!
    float shYMeld = (0.525 - 0.5) * uSize.y;
    float dyShMeld = max(0.0, shYMeld - p.y);
    float pitchMeld = 1.08 + 0.10 * max(0.0, uSweep);
    float sweepXFront = -uSweep * (0.095 * armMaskFront + 0.065 * handTipMaskFront) * uSize.x;
    float sweepYFront = (dyShMeld * (1.0 - cos(pitchMeld)) + (0.095 - abs(uSweep) * 0.010) * uSize.y) * armMaskFront;
    float sweepZFront = (dyShMeld * sin(pitchMeld) + (0.32 + max(0.0, uSweep) * 0.62)) * armMaskFront
                      + (0.20 + max(0.0, uSweep) * 0.32) * handTipMaskFront;

    // Side seats:
    //   - Seat 1 (Kohaku, uSideDir > 0): pull left-side sleeve cleanly toward her top-right meld corner
    //   - Seat 3 (Cissnei, uSideDir < 0): keep bare right forearm 100% FULL NATURAL LENGTH (zero -X wrist crush!),
    //     extending gently over the felt during gather (uSweep < 0) and sweeping forward in 3D depth (+Z toward her
    //     foreground bottom-left meld corner!) with a natural palm-down hook during pull (uSweep > 0)!
    float gatherPhase = max(0.0, -uSweep);
    float pullPhase = max(0.0, uSweep);
    float sweepXSide = uSideDir > 0.0
      ? uSideDir * uSweep * (0.092 * armMaskSide + 0.068 * handTipMaskSide) * uSize.x
      : (gatherPhase * 0.048 - pullPhase * 0.014) * (0.65 * armMaskSide + 0.35 * handTipMaskSide) * uSize.x;
    float sweepYSide = uSideDir > 0.0
      ? (0.022 * armMaskSide + pullPhase * 0.044 * handTipMaskSide) * uSize.y
      : (0.026 * armMaskSide + gatherPhase * 0.018 * handTipMaskSide - pullPhase * 0.018 * handTipMaskSide) * uSize.y;
    float sweepZSide = uSideDir > 0.0
      ? (0.16 - pullPhase * 0.62) * armMaskSide
      : (0.34 + gatherPhase * 0.24 + pullPhase * 0.68) * armMaskSide;

    p.x += mix(sweepXFront, sweepXSide, uSideSeat);
    p.y += mix(sweepYFront, sweepYSide, uSideSeat);
    pos.z += mix(sweepZFront, sweepZSide, uSideSeat);

    // Head glances & nods enthusiastically toward her right meld corner
    float headMask = smoothstep(uNeck.y - 0.035, uNeck.y + 0.055, uv.y);
    float headCore = headMask * (1.0 - smoothstep(0.19, 0.34, centerDist) * (1.0 - smoothstep(0.62, 0.78, uv.y)));
    vec2 pHead = rotateAround(p, neckP, uHeadTilt * headCore);
    pHead.y -= uHeadNod * headCore * 0.10;
    pos.z += uHeadNod * headCore * 0.18 * smoothstep(uNeck.y, 0.85, uv.y);
    p = pHead;

    // Flowing hair trails gently behind her sweep
    float outerHair = smoothstep(0.16, 0.29, centerDist)
                    * smoothstep(0.24, 0.42, uv.y)
                    * (1.0 - smoothstep(0.76, 0.86, uv.y))
                    * (1.0 - armMask * 0.85);
    float wavePhase = sin(uTime * 1.75 - uv.y * 5.2 + sign(uv.x - 0.5) * 0.7);
    p.x += (uHairSway * 0.09 + uSweep * mix(0.035, -0.028, uSideSeat) * uSize.x + wavePhase * 0.022) * outerHair;

    float haloZone = smoothstep(uHaloY - 0.02, uHaloY + 0.045, uv.y);
    p.y += uHaloFloat * 0.045 * haloZone;
    pos.z -= 0.06 * haloZone;

    pos.xy = p;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vArmOverTable = smoothstep(0.06, 0.36, armMask);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Dedicated vertex shader for a studio-drawn playful Wave Pose (pose-wave.webp)
// Gently waves the raised open hand around its wrist pivot with zero sleeve distortion!
const live2dWaveVertex = /* glsl */ `
  uniform float uTime;
  uniform float uBreath;
  uniform float uBounce;
  uniform float uHeadTilt;
  uniform float uHairSway;
  uniform float uWaveAngle;  // Oscillating wrist/hand wave angle
  uniform vec2 uSize;
  uniform vec2 uNeck;
  uniform vec2 uWavePivot;
  uniform float uSideDir;    // +1 = waving hand on viewer-left (Seat 1), -1 = viewer-right (Seat 3)
  uniform float uTwinTails;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vArmOverTable;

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
    vec2 waveP = (uWavePivot - 0.5) * uSize;
    float centerDist = abs(uv.x - 0.5);

    float bodyRelief = (1.0 - smoothstep(0.0, 0.42, centerDist)) * smoothstep(0.05, 0.45, uv.y) * (1.0 - smoothstep(0.80, 0.96, uv.y));
    pos.z += bodyRelief * 0.22;

    // Raised waving open hand & upper forearm zone (mirrored automatically via uSideDir!)
    float waveU = mix(uv.x, 1.0 - uv.x, step(uSideDir, 0.0));
    float handZone = (1.0 - smoothstep(0.24, 0.31, waveU))
                   * smoothstep(uWavePivot.y - 0.04, uWavePivot.y + 0.04, uv.y)
                   * (1.0 - smoothstep(0.72, 0.80, uv.y));
    p = rotateAround(p, waveP, uWaveAngle * uSideDir * handZone);
    pos.z += 0.12 * handZone;

    // Breathing & joyful bounce
    float aboveWaist = smoothstep(0.24, 0.52, uv.y);
    p.y += uBreath * aboveWaist * 0.032 + uBounce * 0.085;

    // Head tilt
    float headMask = smoothstep(uNeck.y - 0.035, uNeck.y + 0.055, uv.y);
    float headCore = headMask * (1.0 - smoothstep(0.19, 0.34, centerDist) * (1.0 - smoothstep(0.62, 0.78, uv.y)));
    p = rotateAround(p, neckP, uHeadTilt * headCore);

    // Bouncy twin-tails / hair sway (masked out of waving hand!)
    float twinZone = smoothstep(0.16, 0.27, centerDist)
                   * smoothstep(0.42, 0.56, uv.y)
                   * (1.0 - smoothstep(0.84, 0.92, uv.y))
                   * (1.0 - handZone);
    float wavePhase = sin(uTime * 2.1 - uv.y * 5.2 + sign(uv.x - 0.5) * 0.7);
    p.x += (uHairSway * 0.10 + wavePhase * 0.026) * twinZone * mix(0.8, 1.3, uTwinTails);

    pos.xy = p;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vArmOverTable = smoothstep(0.10, 0.45, handZone);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Dedicated vertex shader for the Full-Body Mid-Air Jumping Celebration Pose (pose-celebrate.webp)
// Adds lively joyful arm/hair/skirt flutter, squash-and-stretch hop energy & floating halo sparkle!
const live2dCelebrateVertex = /* glsl */ `
  uniform float uTime;
  uniform float uHopPhase;   // 0..1 mid-air hop height for dynamic squash/stretch & billow
  uniform float uCheerWave;  // -1..1 rhythmic excited arm/hair flutter
  uniform vec2 uSize;
  uniform float uHaloY;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec2 p = pos.xy;

    float centerDist = abs(uv.x - 0.5);

    // Subtle joyous elastic stretch at peak of jump & soft cushion at bottom of hop
    float stretchY = 1.0 + (uHopPhase - 0.35) * 0.045;
    float stretchX = 1.0 - (uHopPhase - 0.35) * 0.028;
    p.x *= stretchX;
    p.y *= stretchY;

    // Excited fluttering of her outstretched \o/ arms & fingertips
    float armZone = smoothstep(0.20, 0.36, centerDist) * smoothstep(0.56, 0.74, uv.y);
    float armWave = sin(uTime * 12.0 + sign(uv.x - 0.5) * 0.6) * 0.032 + uCheerWave * 0.028;
    p.y += armWave * uSize.y * armZone;

    // Billowing ice-blue hair & ruffled skirt responding to mid-air jump motion
    float hairSkirt = smoothstep(0.14, 0.30, centerDist) * smoothstep(0.24, 0.42, uv.y) * (1.0 - smoothstep(0.58, 0.72, uv.y));
    float billow = sin(uTime * 8.5 - uv.y * 6.0 + sign(uv.x - 0.5)) * 0.022;
    p.x += (billow + sign(uv.x - 0.5) * uHopPhase * 0.018) * uSize.x * hairSkirt;
    p.y -= uHopPhase * 0.020 * uSize.y * hairSkirt;

    // Golden halo lifts joyfully with extra sparkle bounce (kept cleanly inside top viewport)
    float haloZone = smoothstep(uHaloY - 0.02, uHaloY + 0.05, uv.y);
    p.y += (0.010 + uHopPhase * 0.012) * uSize.y * haloZone;

    pos.xy = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

// Dedicated vertex shader for the Grounded Standing / Anticipation-Crouch / Landing Pose (pose-celebrate-stand.webp)
// Anchors squash-and-stretch strictly to her planted shoe soles (uFootY) so BOTH feet stay glued flat on the floor!
const live2dCelebrateStandVertex = /* glsl */ `
  uniform float uTime;
  uniform float uSquash;     // 0..1 anticipation crouch / landing cushion (feet stay planted on floor!)
  uniform float uStretch;    // 0..1 crisp upward takeoff stretch right before springing into air!
  uniform float uCheerWave;  // -1..1 energetic arm/hair bounce
  uniform float uHaloFloat;  // -1..1 gentle floating halo motion for haloed characters
  uniform vec2 uSize;
  uniform float uFootY;      // UV.y of planted shoe soles
  uniform float uHaloY;      // UV.y of floating halo (>1.5 disables for non-halo characters)

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec2 p = pos.xy;

    float centerDist = abs(uv.x - 0.5);
    vec2 footP = vec2(0.0, (uFootY - 0.5) * uSize.y);
    vec2 d = p - footP;

    // Subtle, natural foot-anchored knee dip & takeoff lift (soles at uFootY stay planted; zero rubbery jitter!)
    float aboveFeet = smoothstep(uFootY - 0.01, uFootY + 0.06, uv.y);
    float sY = mix(1.0, 1.0 - uSquash * 0.036 + uStretch * 0.024, aboveFeet);
    float sX = mix(1.0, 1.0 + uSquash * 0.018 - uStretch * 0.012, aboveFeet);
    p = footP + vec2(d.x * sX, d.y * sY);

    // Gentle natural arm lift & soft hair follow-through (no rapid shaking)
    float armZone = smoothstep(0.16, 0.34, centerDist) * smoothstep(0.42, 0.62, uv.y) * (1.0 - smoothstep(0.76, 0.86, uv.y));
    p.y += (uStretch * 0.020 - uSquash * 0.008) * uSize.y * armZone;

    float hairSkirt = smoothstep(0.14, 0.30, centerDist) * smoothstep(0.24, 0.44, uv.y) * (1.0 - smoothstep(0.64, 0.78, uv.y));
    float sway = sin(uTime * 3.6 - uv.y * 4.0 + sign(uv.x - 0.5)) * 0.006;
    p.x += (sway + sign(uv.x - 0.5) * uSquash * 0.006) * uSize.x * hairSkirt;

    // Subtle golden halo float while standing (disabled when uHaloY > 1.5)
    float haloZone = smoothstep(uHaloY - 0.02, uHaloY + 0.045, uv.y);
    p.y += uHaloFloat * 0.035 * haloZone;

    pos.xy = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

// Unified arm vertex shader for seated Wave & Meld Call gestures (arm-r.webp & arm-l.webp)
const live2dArmVertex = /* glsl */ `
  uniform float uSide;
  uniform float uBreath;
  uniform float uSway;
  uniform float uBounce;
  uniform float uShoulderRoll;
  uniform float uElbowRoll;
  uniform float uWristRoll;
  uniform float uForwardPitch;
  uniform float uForwardPush;
  uniform vec2 uSize;
  uniform vec4 uArmRect;
  uniform vec2 uShoulder;
  uniform vec2 uElbow;
  uniform vec2 uWrist;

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

    float belowShoulder = 1.0 - smoothstep(uShoulder.y - 0.03, uShoulder.y + 0.025, charUv.y);
    float forearmW = 1.0 - smoothstep(uElbow.y - 0.055, uElbow.y + 0.055, charUv.y);
    float handW = 1.0 - smoothstep(uWrist.y - 0.035, uWrist.y + 0.035, charUv.y);

    float shAngle = uSide * uShoulderRoll;
    p = rotateAround(p, shP, shAngle * belowShoulder);

    vec2 elMoved = rotateAround(elP, shP, shAngle);
    float elAngle = uSide * uElbowRoll;
    p = rotateAround(p, elMoved, elAngle * forearmW);

    vec2 wrMoved = rotateAround(rotateAround(wrP, shP, shAngle), elMoved, elAngle);
    p = rotateAround(p, wrMoved, uSide * uWristRoll * handW);

    float zBase = 0.14;
    float pitch = uForwardPitch * belowShoulder;
    float dySh = p.y - shP.y;
    p.y = shP.y + dySh * cos(pitch);
    float zOut = zBase - dySh * sin(pitch) + uForwardPush * uSize.y * (0.20 + 0.80 * forearmW);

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
  uniform float uOpacity;

  varying vec2 vUv;
  varying float vCharV;

  void main() {
    if (uOpacity < 0.005) discard;
    vec4 col = texture2D(uArmMap, vUv);
    if (col.a < 0.015) discard;
    float fade = mix(1.0, smoothstep(0.0, 0.14, vCharV), uBottomFade);
    float outAlpha = col.a * fade * uOpacity;
    if (outAlpha < 0.01) discard;
    gl_FragColor = vec4(col.rgb * uTint, outAlpha);
    #include <colorspace_fragment>
  }
`;

const live2dSimpleFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    if (uOpacity < 0.005) discard;
    vec4 col = texture2D(uMap, vUv);
    if (col.a < 0.015) discard;
    float outAlpha = col.a * uOpacity;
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
  uniform vec4 uFaceRect;
  uniform float uBlink;
  uniform float uCall;
  uniform float uHappy;
  uniform vec3 uTint;
  uniform float uBottomFade;
  uniform float uOpacity;
  uniform float uTableClip;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vArmOverTable;

  float sdRoundBox2D(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - (b - vec2(r));
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    if (uOpacity < 0.005) discard;
    vec4 baseColor = texture2D(uBaseMap, vUv);
    if (baseColor.a < 0.015) discard;

    vec3 rgb = baseColor.rgb;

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
    float outAlpha = baseColor.a * fade * uOpacity;

    // Exact view-dependent 3D mahjong table-top & rim cover occlusion for side-seated Live2D characters:
    // Ensures the table top & lacquer frame cleanly COVER her lower clothes/skirt with ZERO clipping,
    // while her raised discarding/melding arm (vArmOverTable) passes cleanly OVER the rim & tiles!
    if (uTableClip > 0.5) {
      vec3 rd = vWorldPos - cameraPosition;
      if (rd.y < -0.001) {
        float tTop = (0.04 - cameraPosition.y) / rd.y;
        vec2 hitTop = cameraPosition.xz + rd.xz * tTop;
        float dTop = sdRoundBox2D(hitTop, vec2(7.79, 7.79), 0.56);

        float tBot = (-0.74 - cameraPosition.y) / rd.y;
        vec2 hitBot = cameraPosition.xz + rd.xz * tBot;
        float dBot = sdRoundBox2D(hitBot, vec2(7.76, 7.76), 0.58);

        float dSlab = min(dTop, dBot);
        float cover = (1.0 - smoothstep(-0.035, 0.035, dSlab)) * (1.0 - vArmOverTable);
        if (cover > 0.985) discard;
        outAlpha *= (1.0 - cover);

        // Subtle contact AO shadow right where her clothes tuck snugly behind the table rim
        float rimAO = (1.0 - smoothstep(0.0, 0.44, max(0.0, dSlab))) * (1.0 - vArmOverTable);
        rgb *= (1.0 - rimAO * 0.22);
      }
    }

    if (outAlpha < 0.01) discard;

    gl_FragColor = vec4(rgb, outAlpha);
    #include <colorspace_fragment>
  }
`;

function makeFloorShadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, "rgba(2, 6, 14, 0.78)");
  g.addColorStop(0.45, "rgba(4, 10, 22, 0.42)");
  g.addColorStop(1, "rgba(4, 10, 22, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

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
      uForwardPush: { value: 0 },
      uSize: { value: new Vector2(width, height) },
      uArmRect: { value: new Vector4(armMeta.rect.u0, armMeta.rect.v0, armMeta.rect.u1, armMeta.rect.v1) },
      uShoulder: { value: new Vector2(...armMeta.shoulder) },
      uElbow: { value: new Vector2(...armMeta.elbow) },
      uWrist: { value: new Vector2(...armMeta.wrist) },
      uTint: { value: tintColor },
      uBottomFade: { value: bottomFade },
      uOpacity: { value: 1.0 }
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

  const hasPoses = cfg.hasPoseSprites !== false && meta.hasPoseSprites !== false;
  const hasDiscardHandPose = Boolean(hasPoses && cfg.hasDiscardHandPose && meta.hasDiscardHandPose);
  const hasWavePose = Boolean(cfg.hasWavePose && meta.hasWavePose);
  const hasCelebrateStand = Boolean(cfg.hasCelebrateStand && meta.hasCelebrateStand);
  const hasArmLayers = cfg.hasArmLayers !== false && Boolean(meta.armR && meta.armL);
  const loader = new TextureLoader();
  const baseLoads = [
    loadTexture(loader, cfg.basePath + "base.webp" + query),
    loadTexture(loader, cfg.basePath + "face-blink.webp" + query),
    loadTexture(loader, cfg.basePath + "face-call.webp" + query),
    loadTexture(loader, cfg.basePath + "face-happy.webp" + query)
  ];
  const armLoads = hasArmLayers
    ? [
        loadTexture(loader, cfg.basePath + "arm-r.webp" + query),
        loadTexture(loader, cfg.basePath + "arm-l.webp" + query)
      ]
    : [];
  const poseLoads = hasPoses
    ? [
        loadTexture(loader, cfg.basePath + "pose-discard.webp" + query),
        loadTexture(loader, cfg.basePath + "pose-meld.webp" + query),
        loadTexture(loader, cfg.basePath + "pose-celebrate.webp" + query)
      ]
    : [];
  const discardHandLoads = hasDiscardHandPose
    ? [loadTexture(loader, cfg.basePath + "pose-discard-hand.webp" + query)]
    : [];
  const waveLoads = hasWavePose
    ? [loadTexture(loader, cfg.basePath + "pose-wave.webp" + query)]
    : [];
  const standLoads = hasCelebrateStand
    ? [loadTexture(loader, cfg.basePath + "pose-celebrate-stand.webp" + query)]
    : [];
  const loaded = await Promise.all([...baseLoads, ...armLoads, ...poseLoads, ...discardHandLoads, ...waveLoads, ...standLoads]);
  let cursor = 0;
  const baseMap = loaded[cursor++];
  const blinkMap = loaded[cursor++];
  const callMap = loaded[cursor++];
  const happyMap = loaded[cursor++];
  const armRMap = hasArmLayers ? loaded[cursor++] : null;
  const armLMap = hasArmLayers ? loaded[cursor++] : null;
  const discardMap = hasPoses ? loaded[cursor++] : null;
  const meldMap = hasPoses ? loaded[cursor++] : null;
  const celebrateMap = hasPoses ? loaded[cursor++] : null;
  const discardHandMap = hasDiscardHandPose ? loaded[cursor++] : null;
  const waveMap = hasWavePose ? loaded[cursor++] : null;
  const celebrateStandMap = hasCelebrateStand ? loaded[cursor++] : null;

  const height = options.height ?? cfg.tableHeight;
  const width = height * meta.aspect;
  const tintColor = new Color(options.tint ?? 0xffffff);
  const bottomFade = options.bottomFade ?? 0;
  const isPreview = Boolean(options.preview);
  const isRightSeat = !isPreview && seat === 1;
  const isLeftSeat = !isPreview && seat === 3;
  const isSideSeat = isRightSeat || isLeftSeat;
  const tableClipVal = isSideSeat ? 1.0 : 0.0;
  const sideSeatVal = isSideSeat ? 1.0 : 0.0;
  const sideDirVal = seat === 3 ? -1.0 : 1.0;
  const faceRectVec = new Vector4(meta.faceRect.u0, meta.faceRect.v0, meta.faceRect.u1, meta.faceRect.v1);

  // 1. Seated Idle / Wave / Call Body Layer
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
      uFaceRect: { value: faceRectVec },
      uTime: { value: 0 },
      uBreath: { value: 0 },
      uSway: { value: 0 },
      uHeadTilt: { value: 0 },
      uHeadNod: { value: 0 },
      uHairSway: { value: 0 },
      uHaloFloat: { value: 0 },
      uBounce: { value: 0 },
      uBlink: { value: 0 },
      uCall: { value: 0 },
      uHappy: { value: 0 },
      uSize: { value: new Vector2(width, height) },
      uNeck: { value: new Vector2(...meta.pivots.neck) },
      uHaloY: { value: meta.pivots.haloY },
      uTwinTails: { value: cfg.hairStyle === "twintails" ? 1.0 : 0.0 },
      uTint: { value: tintColor },
      uBottomFade: { value: bottomFade },
      uOpacity: { value: 1.0 },
      uTableClip: { value: tableClipVal }
    }
  });
  const bodyMesh = new Mesh(bodyGeometry, bodyMaterial);
  bodyMesh.name = "Live2D_" + cfg.id;
  bodyMesh.position.y = height * 0.5;
  bodyMesh.renderOrder = 1;

  const armR = hasArmLayers ? makeArmLayer("Live2D_ArmR_" + cfg.id, -1.0, armRMap, meta.armR, width, height, tintColor, bottomFade, 2) : null;
  const armL = hasArmLayers ? makeArmLayer("Live2D_ArmL_" + cfg.id, +1.0, armLMap, meta.armL, width, height, tintColor, bottomFade, 2) : null;

  // 2. Optional Dedicated Pose Meshes (when character provides studio-drawn pose sprites)
  const handTip = meta.discardPose?.handTip ?? meta.armR?.handTip ?? [0.252, 0.284];
  const discardHandTip = meta.discardHandPose?.handTip ?? handTip;
  let activeHandTip = handTip;
  let discardGeometry = null, discardMaterial = null, discardMesh = null;
  let meldGeometry = null, meldMaterial = null, meldMesh = null;
  let waveGeometry = null, waveMaterial = null, waveMesh = null;
  let celebrateGeometry = null, celebrateMaterial = null, celebrateMesh = null;
  let celebrateStandGeometry = null, celebrateStandMaterial = null, celebrateStandMesh = null;
  let celebShadowGeometry = null, celebShadowMaterial = null, celebShadowMesh = null;

  if (hasPoses) {
    discardGeometry = new PlaneGeometry(width, height, 64, 84);
    discardMaterial = new ShaderMaterial({
      name: "Live2D Discard · " + cfg.id,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
      vertexShader: live2dDiscardVertex,
      fragmentShader: live2dFragment,
      uniforms: {
        uBaseMap: { value: discardMap },
        uBlinkMap: { value: blinkMap },
        uCallMap: { value: callMap },
        uHappyMap: { value: happyMap },
        uFaceRect: { value: faceRectVec },
        uTime: { value: 0 },
        uBreath: { value: 0 },
        uHeadTilt: { value: 0 },
        uHeadNod: { value: 0 },
        uHairSway: { value: 0 },
        uHaloFloat: { value: 0 },
        uPush: { value: 0 },
        uDrop: { value: 0 },
        uPluck: { value: 0 },
        uPushScale: { value: isPreview ? 0.14 : 0.10 },
        uSideSeat: { value: sideSeatVal },
        uSideDir: { value: sideDirVal },
        uBlink: { value: 0 },
        uCall: { value: 0 },
        uHappy: { value: 0 },
        uSize: { value: new Vector2(width, height) },
        uNeck: { value: new Vector2(...meta.pivots.neck) },
        uHandTip: { value: new Vector2(...handTip) },
        uHaloY: { value: meta.pivots.haloY },
        uTint: { value: tintColor },
        uBottomFade: { value: bottomFade },
        uOpacity: { value: 0.0 },
        uTableClip: { value: tableClipVal }
      }
    });
    discardMesh = new Mesh(discardGeometry, discardMaterial);
    discardMesh.name = "Live2D_Discard_" + cfg.id;
    discardMesh.position.y = height * 0.5;
    discardMesh.renderOrder = 2;
    discardMesh.visible = false;

    meldGeometry = new PlaneGeometry(width, height, 64, 84);
    meldMaterial = new ShaderMaterial({
      name: "Live2D Meld · " + cfg.id,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
      vertexShader: live2dMeldVertex,
      fragmentShader: live2dFragment,
      uniforms: {
        uBaseMap: { value: meldMap },
        uBlinkMap: { value: blinkMap },
        uCallMap: { value: callMap },
        uHappyMap: { value: happyMap },
        uFaceRect: { value: faceRectVec },
        uTime: { value: 0 },
        uBreath: { value: 0 },
        uHeadTilt: { value: 0 },
        uHeadNod: { value: 0 },
        uHairSway: { value: 0 },
        uHaloFloat: { value: 0 },
        uSweep: { value: 0 },
        uSideSeat: { value: sideSeatVal },
        uSideDir: { value: sideDirVal },
        uBlink: { value: 0 },
        uCall: { value: 0 },
        uHappy: { value: 0 },
        uSize: { value: new Vector2(width, height) },
        uNeck: { value: new Vector2(...meta.pivots.neck) },
        uHaloY: { value: meta.pivots.haloY },
        uTint: { value: tintColor },
        uBottomFade: { value: bottomFade },
        uOpacity: { value: 0.0 },
        uTableClip: { value: tableClipVal }
      }
    });
    meldMesh = new Mesh(meldGeometry, meldMaterial);
    meldMesh.name = "Live2D_Meld_" + cfg.id;
    meldMesh.position.y = height * 0.5;
    meldMesh.renderOrder = 2;
    meldMesh.visible = false;

    const celebHeight = isPreview
      ? height * (cfg.celebScale ? Math.min(cfg.celebScale, 1.16) : 1.04)
      : (cfg.celebScale ? height * cfg.celebScale : Math.min(height * 0.72, 5.75));
    const celebWidth = celebHeight * (meta.celebratePose?.aspect ?? meta.aspect);
    celebrateGeometry = new PlaneGeometry(celebWidth, celebHeight, 48, 64);
    celebrateMaterial = new ShaderMaterial({
      name: "Live2D Celebrate · " + cfg.id,
      transparent: true,
      depthWrite: false,
      depthTest: !(cfg.celebNoDepthClip && !isPreview),
      side: DoubleSide,
      toneMapped: false,
      vertexShader: live2dCelebrateVertex,
      fragmentShader: live2dSimpleFragment,
      uniforms: {
        uMap: { value: celebrateMap },
        uTime: { value: 0 },
        uHopPhase: { value: 0 },
        uCheerWave: { value: 0 },
        uSize: { value: new Vector2(celebWidth, celebHeight) },
        uHaloY: { value: meta.celebratePose?.haloY ?? 0.81 },
        uTint: { value: tintColor },
        uOpacity: { value: 0.0 }
      }
    });
    celebrateMesh = new Mesh(celebrateGeometry, celebrateMaterial);
    celebrateMesh.name = "Live2D_Celebrate_" + cfg.id;
    celebrateMesh.position.y = isPreview
      ? celebHeight * 0.5 + 0.04
      : (cfg.celebCenterY ?? height * 0.54);
    if (!isPreview && cfg.celebYawDelta) {
      celebrateMesh.rotation.y = cfg.celebYawDelta;
    }
    celebrateMesh.renderOrder = 3;
    celebrateMesh.visible = false;

    if (hasCelebrateStand) {
      const standAspect = meta.celebrateStandPose?.aspect ?? meta.celebratePose?.aspect ?? meta.aspect;
      const standHeight = celebHeight * (meta.celebrateStandPose?.heightRatio ?? 1.0);
      const standWidth = standHeight * standAspect;
      celebrateStandGeometry = new PlaneGeometry(standWidth, standHeight, 48, 64);
      celebrateStandMaterial = new ShaderMaterial({
        name: "Live2D CelebrateStand · " + cfg.id,
        transparent: true,
        depthWrite: false,
        depthTest: !(cfg.celebNoDepthClip && !isPreview),
        side: DoubleSide,
        toneMapped: false,
        vertexShader: live2dCelebrateStandVertex,
        fragmentShader: live2dSimpleFragment,
        uniforms: {
          uMap: { value: celebrateStandMap },
          uTime: { value: 0 },
          uSquash: { value: 0 },
          uStretch: { value: 0 },
          uCheerWave: { value: 0 },
          uHaloFloat: { value: 0 },
          uSize: { value: new Vector2(standWidth, standHeight) },
          uFootY: { value: meta.celebrateStandPose?.footY ?? 0.065 },
          uHaloY: { value: meta.celebrateStandPose?.haloY ?? 2.0 },
          uTint: { value: tintColor },
          uOpacity: { value: 0.0 }
        }
      });
      celebrateStandMesh = new Mesh(celebrateStandGeometry, celebrateStandMaterial);
      celebrateStandMesh.name = "Live2D_CelebrateStand_" + cfg.id;
      celebrateStandMesh.position.y = isPreview
        ? standHeight * 0.5 + 0.04
        : (cfg.celebStandCenterY ?? cfg.celebCenterY ?? height * 0.54);
      if (!isPreview && cfg.celebYawDelta) {
        celebrateStandMesh.rotation.y = cfg.celebYawDelta;
        // Compensate group.rotation.x (-0.06) so both standing red shoes stay 100% level on the floor!
        celebrateStandMesh.rotation.x = 0.06;
      }
      celebrateStandMesh.renderOrder = 3;
      celebrateStandMesh.visible = false;
    }

    if (!isPreview && cfg.celebGrounded && cfg.celebShadow !== false) {
      celebShadowGeometry = new PlaneGeometry(3.4, 1.9);
      celebShadowMaterial = new MeshBasicMaterial({
        map: makeFloorShadowTexture(),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        opacity: 0
      });
      celebShadowMesh = new Mesh(celebShadowGeometry, celebShadowMaterial);
      celebShadowMesh.name = "Live2D_CelebShadow_" + cfg.id;
      // Compensate group.rotation.x (-0.06) so the shadow decal sits flat on floorLevel (-4.15)
      celebShadowMesh.rotation.x = -Math.PI * 0.5 + 0.06;
      const yaw = cfg.tableYaw ?? (seat === 3 ? 0.44 : -0.44);
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const wx = cfg.celebWorldX ?? 0;
      const wz = cfg.celebWorldZ ?? 0;
      const groupWorldY = cfg.shoulderWorldY - meta.pivots.shoulderR[1] * height;
      celebShadowMesh.position.set(
        wx * cosY - wz * sinY,
        (-4.11 - groupWorldY),
        wx * sinY + wz * cosY
      );
      celebShadowMesh.renderOrder = 1;
      celebShadowMesh.visible = false;
    }
  }

  if (hasWavePose) {
    const wavePivot = meta.wavePose?.handPivot ?? [0.21, 0.57];
    waveGeometry = new PlaneGeometry(width, height, 64, 84);
    waveMaterial = new ShaderMaterial({
      name: "Live2D Wave · " + cfg.id,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
      vertexShader: live2dWaveVertex,
      fragmentShader: live2dFragment,
      uniforms: {
        uBaseMap: { value: waveMap },
        uBlinkMap: { value: blinkMap },
        uCallMap: { value: callMap },
        uHappyMap: { value: happyMap },
        uFaceRect: { value: faceRectVec },
        uTime: { value: 0 },
        uBreath: { value: 0 },
        uBounce: { value: 0 },
        uHeadTilt: { value: 0 },
        uHairSway: { value: 0 },
        uWaveAngle: { value: 0 },
        uBlink: { value: 0 },
        uCall: { value: 0 },
        uHappy: { value: 0 },
        uSize: { value: new Vector2(width, height) },
        uNeck: { value: new Vector2(...meta.pivots.neck) },
        uWavePivot: { value: new Vector2(...wavePivot) },
        uSideDir: { value: sideDirVal },
        uTwinTails: { value: cfg.hairStyle === "twintails" ? 1.0 : 0.0 },
        uTint: { value: tintColor },
        uBottomFade: { value: bottomFade },
        uOpacity: { value: 0.0 },
        uTableClip: { value: tableClipVal }
      }
    });
    waveMesh = new Mesh(waveGeometry, waveMaterial);
    waveMesh.name = "Live2D_Wave_" + cfg.id;
    waveMesh.position.y = height * 0.5;
    waveMesh.renderOrder = 2;
    waveMesh.visible = false;
  }

  // Inner rig group handles whole-character posture (slight stand-up lean on discard/meld, joyful hops on win!)
  const rig = new Group();
  rig.name = "Live2DRig_" + cfg.id;
  rig.add(bodyMesh);
  if (armR && armL) rig.add(armR.mesh, armL.mesh);
  if (hasPoses) rig.add(discardMesh, meldMesh, celebrateMesh);
  if (celebrateStandMesh) rig.add(celebrateStandMesh);
  if (hasWavePose) rig.add(waveMesh);

  const group = new Group();
  group.name = "Live2DRoot_" + cfg.id;
  group.add(rig);
  if (celebShadowMesh) group.add(celebShadowMesh);

  const state = {
    time: Math.random() * 6.0,
    blinkTimer: -1,
    blinkDuration: 0.27,
    waveTimer: -1,
    waveDuration: 2.5,
    // Discard choreography (企起小小身 -> 右手向前推出牌 -> 坐返低):
    //   0.00..0.18s: Rise slightly up out of seat & blend into foreshortened forward-push pose
    //   0.18..0.44s: Lunge forward pushing the 3D mahjong tile cleanly over the standing tiles toward river
    //   0.44..0.64s: Tile glides onto river as arm finishes follow-through
    //   0.64..0.92s: Smoothly return back down into chair
    discardTimer: -1,
    discardDuration: 0.88,
    discardReach: false,
    discardDrawn: true,      // true = 摸切 (剛入章牌 from right draw end), false = 手切 (手牌內牌 plucked from rack interior)
    discardCutRatio: 1.0,    // 0..1 relative slot inside standing hand when discardDrawn === false
    // Right-hand meld-push choreography (吃 / 碰 / 槓: push tiles from center -> right meld corner!)
    meldTimer: -1,
    meldDuration: 0.96,
    // Full-body mid-air jump celebration (triggers AFTER hand flips open!)
    celebrateTimer: -1,
    celebrateDelay: 0,
    celebrateDuration: 2.35,
    onWaveDone: null,
    onBlinkDone: null,
    onDiscardDone: null,
    onMeldDone: null,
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
    state.discardTimer = -1;
    state.meldTimer = -1;
    state.waveTimer = 0;
    state.onWaveDone = onDone ?? null;
  }

  function triggerDiscard(isReach = false, onDone = null, opts = null) {
    state.celebrateTimer = -1;
    state.waveTimer = -1;
    state.meldTimer = -1;
    state.discardTimer = 0;
    state.discardReach = Boolean(isReach);
    const isDrawn = opts?.drawn !== false;
    state.discardDrawn = isDrawn;
    state.discardCutRatio = isDrawn ? 1.0 : MathUtils.clamp(opts?.cutRatio ?? 0.42, 0.0, 0.85);
    state.discardDuration = isDrawn ? 0.86 : 1.06;
    if (discardMaterial) {
      const useHandSprite = !isDrawn && Boolean(discardHandMap);
      activeHandTip = useHandSprite ? discardHandTip : handTip;
      discardMaterial.uniforms.uBaseMap.value = useHandSprite ? discardHandMap : discardMap;
      discardMaterial.uniforms.uHandTip.value.set(activeHandTip[0], activeHandTip[1]);
    }
    state.onDiscardDone = onDone ?? null;
  }

  function triggerMeld(onDone = null) {
    state.celebrateTimer = -1;
    state.waveTimer = -1;
    state.discardTimer = -1;
    state.meldTimer = 0;
    state.onMeldDone = onDone ?? null;
  }

  function triggerCelebrate(durationSec = 2.45, onDone = null, delaySec = 0) {
    state.waveTimer = -1;
    state.discardTimer = -1;
    state.meldTimer = -1;
    state.celebrateTimer = 0;
    state.celebrateDelay = Math.max(0, delaySec);
    state.celebrateDuration = durationSec;
    if (onDone) state.onCelebrateDone = onDone;
  }

  function triggerCue(kind, durationMs, _drawSec, opts = null) {
    if (kind === "discard" || kind === "reach") {
      triggerDiscard(kind === "reach", null, opts);
      return;
    }
    if (kind === "chi" || kind === "pon" || kind === "daiminkan" || kind === "ankan" || kind === "kakan") {
      triggerMeld();
      return;
    }
    if (kind === "tsumo" || kind === "ron") {
      // Stay seated smiling eagerly throughout Word -> Giant Cut-In -> Lightning Strike until tiles flip open!
      state.cue = { kind, elapsed: 0, duration: 2.95 };
      return;
    }
    if (kind === "reveal") {
      // Jump into full-body celebration RIGHT AFTER her 14 winning tiles finish flipping open!
      state.cue = null;
      triggerCelebrate(hasCelebrateStand ? 2.85 : 2.35, null, 0.36);
      return;
    }
    state.cue = { kind, elapsed: 0, duration: Math.max(0.28, (durationMs ?? 550) / 1000) };
  }

  function resetPose() {
    state.cue = null;
    state.waveTimer = -1;
    state.discardTimer = -1;
    state.meldTimer = -1;
    state.celebrateTimer = -1;
    state.celebrateDelay = 0;
  }

  function update(dt, reducedMotion = false) {
    const step = Math.min(Math.max(dt, 0), 0.05);
    const u = bodyMaterial.uniforms;
    const ud = discardMaterial?.uniforms ?? null;
    const um = meldMaterial?.uniforms ?? null;
    const uw = waveMaterial?.uniforms ?? null;
    const uc = celebrateMaterial?.uniforms ?? null;
    const ucs = celebrateStandMaterial?.uniforms ?? null;
    const ur = armR?.material.uniforms ?? null;
    const ul = armL?.material.uniforms ?? null;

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

    // 3. Dual Discard Choreography:
    //   Mode A — 摸切 (discardDrawn = true, 剛入章牌): Direct pickup from outer right-hand draw slot & crisp forward push (0.86s, release 0.42s)
    //   Mode B — 手切 (discardDrawn = false, 手牌內牌): Reach inward into standing hand -> pluck tile HIGH UP over rack -> arc onto river (1.06s, release 0.52s)
    let discardStand = 0;    // 0..1 slight rise out of chair
    let discardAlpha = 0;    // 0..1 crossfade into pose-discard.webp
    let discardPush = 0;     // 0..1 reach extension toward table/river
    let discardDrop = 0;     // 0..1 crisp downward tile-placing dip
    let discardPluck = 0;    // 0..1 upward pluck arc out of interior standing hand (手切 only!)
    let discardInspect = 0;  // 0..1 lateral shift into interior hand rack during Beat 1 (手切 only!)
    let discardNod = 0;
    let discardTilt = 0;
    let discardCall = 0;
    if (state.discardTimer >= 0) {
      state.discardTimer += step;
      const d = state.discardTimer;
      const dur = state.discardDuration;
      if (d >= dur) {
        state.discardTimer = -1;
        const cb = state.onDiscardDone;
        state.onDiscardDone = null;
        cb?.();
      } else if (state.discardDrawn) {
        // Mode A: 摸切 (剛入章牌) — crisp 55ms pose entry (no 4-arm ghost fade!), direct reach & downward wrist tap at 0.38s
        discardStand = MathUtils.smoothstep(d, 0.0, 0.14) * (1.0 - MathUtils.smoothstep(d, 0.56, dur));
        discardAlpha = MathUtils.smoothstep(d, 0.0, 0.055) * (1.0 - MathUtils.smoothstep(d, dur - 0.08, dur));
        discardPush = MathUtils.smoothstep(d, 0.06, 0.34) * (1.0 - MathUtils.smoothstep(d, 0.46, 0.74));
        discardDrop = MathUtils.smoothstep(d, 0.22, 0.41) * (1.0 - MathUtils.smoothstep(d, 0.48, 0.70));
        discardNod = discardStand * 0.10 + discardPush * 0.20;
        discardTilt = discardStand * 0.02 - discardPush * 0.02;
        if (state.discardReach) {
          discardCall = 0.80 * MathUtils.smoothstep(d, 0.02, 0.12) * (1.0 - MathUtils.smoothstep(d, 0.56, 0.80));
        }
      } else {
        // Mode B: 手切 (手牌內牌) — crisp 55ms pose entry, Beat 1: pluck from interior rack; Beat 2: wrist tap onto river at 0.48s
        discardStand = MathUtils.smoothstep(d, 0.0, 0.16) * (1.0 - MathUtils.smoothstep(d, 0.70, dur));
        discardAlpha = MathUtils.smoothstep(d, 0.0, 0.055) * (1.0 - MathUtils.smoothstep(d, dur - 0.08, dur));
        discardInspect = MathUtils.smoothstep(d, 0.01, 0.17) * (1.0 - MathUtils.smoothstep(d, 0.32, 0.54));
        const pluckScale = (!state.discardDrawn && discardHandMap) ? 0.36 : 1.0;
        discardPluck = pluckScale * MathUtils.smoothstep(d, 0.04, 0.22) * (1.0 - MathUtils.smoothstep(d, 0.36, 0.56));
        discardPush = MathUtils.smoothstep(d, 0.18, 0.46) * (1.0 - MathUtils.smoothstep(d, 0.58, 0.86));
        discardDrop = MathUtils.smoothstep(d, 0.34, 0.51) * (1.0 - MathUtils.smoothstep(d, 0.60, 0.82));
        discardNod = discardInspect * 0.24 + discardStand * 0.10 + discardPush * 0.22;
        discardTilt = -discardInspect * 0.045 + discardStand * 0.02 - discardPush * 0.02;
        if (state.discardReach) {
          discardCall = 0.80 * MathUtils.smoothstep(d, 0.04, 0.16) * (1.0 - MathUtils.smoothstep(d, 0.68, 0.94));
        }
      }
    }

    // 3b. Right-Hand Side-Sweep Meld Push Choreography (吃 / 碰 / 槓, 0.96s)
    //   0.00..0.14s: Rise slightly & blend into pose-meld.webp with hand near center
    //   0.10..0.54s: Sweep right arm & torso smoothly outward toward her right side (viewer-left meld corner!)
    //   0.62..0.96s: Smoothly return back to center and settle into chair
    let meldStand = 0;
    let meldAlpha = 0;
    let meldSweep = 0;
    let meldShiftX = 0;
    let meldNod = 0;
    let meldTilt = 0;
    if (state.meldTimer >= 0) {
      state.meldTimer += step;
      const m = state.meldTimer;
      if (m >= state.meldDuration) {
        state.meldTimer = -1;
        const cb = state.onMeldDone;
        state.onMeldDone = null;
        cb?.();
      } else {
        meldStand = MathUtils.smoothstep(m, 0.0, 0.14) * (1.0 - MathUtils.smoothstep(m, 0.68, state.meldDuration));
        meldAlpha = MathUtils.smoothstep(m, 0.03, 0.12) * (1.0 - MathUtils.smoothstep(m, 0.74, 0.90));
        // Drag/pull palm-down hand smoothly from near center (-0.48) across to her right (+1.05, viewer-left) in sync with sliding meld tiles!
        const pushOut = MathUtils.smoothstep(m, 0.08, 0.56);
        const pullBack = MathUtils.smoothstep(m, 0.64, 0.94);
        meldSweep = MathUtils.lerp(-0.48, 1.05, pushOut) * (1.0 - pullBack);
        meldShiftX = -Math.max(0, meldSweep) * (isPreview ? 0.16 : 0.62);
        meldNod = meldStand * 0.20 + Math.max(0, meldSweep) * 0.22;
        meldTilt = Math.max(0, meldSweep) * 0.06;
      }
    }

    // 4. Full-Body Celebration (Seat 1: Stand on both feet -> Crouch -> Spring into \o/ Jump -> Land on both feet x3!)
    let preRevealSmile = 0;
    let crouchDip = 0;
    let celebPresence = 0;   // 0..1 overall celebration pose active (seated -> standing/jumping on floor)
    let celebStandMix = 0;   // 0..1 blend weight for grounded standing/landing pose (pose-celebrate-stand.webp)
    let celebAirMix = 0;     // 0..1 blend weight for mid-air \o/ jump pose (pose-celebrate.webp)
    let standSquash = 0;     // 0..1 foot-anchored crouch / landing cushion
    let standStretch = 0;    // 0..1 crisp upward takeoff stretch
    let jumpArcY = 0;
    let hopPhase = 0;
    let jumpTilt = 0;
    let cheerWave = 0;
    if (state.celebrateTimer >= 0) {
      state.celebrateTimer += step;
      const elapsedSince = state.celebrateTimer;
      if (elapsedSince < state.celebrateDelay) {
        // Seated bright smile while 14 tiles flip open (& chair slides back!)
        preRevealSmile = MathUtils.smoothstep(elapsedSince, 0.0, Math.max(0.10, state.celebrateDelay * 0.65));
      } else {
        const c = elapsedSince - state.celebrateDelay;
        const dur = state.celebrateDuration;
        if (c >= dur) {
          state.celebrateTimer = -1;
          state.celebrateDelay = 0;
          const cb = state.onCelebrateDone;
          state.onCelebrateDone = null;
          cb?.();
        } else if (hasCelebrateStand && cfg.celebGrounded && !isPreview) {
          // Clean, natural continuous grounded 2-frame jump choreography (無多餘震動):
          //   0.00..0.24s: Stand steadily on both feet on the right floor
          //   0.24..2.44s: 3 crisp, natural jumps (single gentle knee-bend -> clean spring into \o/ -> smooth landing on both feet)
          //   2.44..dur : Calm happy standing finish, then glide smoothly back to chair
          const standInEnd = 0.24;
          const jumpsEnd = Math.max(standInEnd + 1.5, dur - 0.36);
          const fadeIn = MathUtils.smoothstep(c, 0.0, 0.14);
          const fadeOut = 1.0 - MathUtils.smoothstep(c, dur - 0.22, dur);
          celebPresence = fadeIn * fadeOut;

          if (c < standInEnd) {
            // Stand cleanly on both feet with zero jitter before jumping
            celebStandMix = 1.0;
            celebAirMix = 0.0;
            standSquash = 0;
            standStretch = 0;
            jumpArcY = 0;
            hopPhase = 0;
          } else if (c < jumpsEnd) {
            const jDur = jumpsEnd - standInEnd;
            const hopCount = 3.0;
            const jp = (c - standInEnd) / jDur;
            const hopT = (jp * hopCount) % 1.0;
            const hopIndex = Math.floor(jp * hopCount);

            if (hopT < 0.20) {
              // Single gentle, smooth knee bend on the floor before takeoff (no double-bounce jitter!)
              const p = hopT / 0.20;
              celebStandMix = 1.0;
              celebAirMix = 0.0;
              standSquash = Math.sin(p * Math.PI) * 0.55;
              standStretch = MathUtils.smoothstep(p, 0.78, 1.0) * 0.45;
              hopPhase = 0;
              jumpArcY = 0;
            } else if (hopT < 0.90) {
              // Clean natural spring UP into \o/ celebration and smooth descent back onto feet
              const airU = (hopT - 0.20) / 0.70;
              hopPhase = 4.0 * airU * (1.0 - airU);
              jumpArcY = hopPhase;
              const toAir = MathUtils.smoothstep(airU, 0.0, 0.10);
              const toLand = 1.0 - MathUtils.smoothstep(airU, 0.88, 0.98);
              celebAirMix = toAir * toLand;
              celebStandMix = 1.0 - celebAirMix;
              standStretch = (1.0 - toAir) * 0.50;
              standSquash = 0;
              const tiltDir = hopIndex % 2 === 0 ? 1.0 : -1.0;
              jumpTilt = tiltDir * hopPhase * 0.055 * celebAirMix;
            } else {
              // Clean steady foot plant flowing smoothly into the next jump (no duplicate squash!)
              celebStandMix = 1.0;
              celebAirMix = 0.0;
              standSquash = 0;
              standStretch = 0;
              hopPhase = 0;
              jumpArcY = 0;
            }
            cheerWave = Math.sin((c - standInEnd) * 7.5);
          } else {
            // Calm happy grounded standing finish before gliding smoothly back to chair
            const lp = (c - jumpsEnd) / Math.max(0.08, dur - jumpsEnd);
            celebStandMix = 1.0;
            celebAirMix = 0.0;
            standSquash = Math.sin(Math.min(1.0, lp * 2.2) * Math.PI) * 0.28;
            standStretch = 0;
            hopPhase = 0;
            jumpArcY = 0;
            cheerWave = 0;
          }
        } else if (c < 0.11) {
          // Cute quick anticipation crouch before springing into the air!
          const p = c / 0.11;
          preRevealSmile = 1.0;
          crouchDip = Math.sin(p * Math.PI) * 1.0;
        } else {
          // Single-pose airborne full-body \o/ joy jump (Seat 2 Robin & preview fallback)
          const airDur = Math.max(0.6, dur - 0.11);
          const ac = c - 0.11;
          const airP = ac / airDur;
          const fadeIn = MathUtils.smoothstep(ac, 0.0, 0.08);
          const fadeOut = 1.0 - MathUtils.smoothstep(airP, 0.86, 1.0);
          celebPresence = fadeIn * fadeOut;
          celebAirMix = 1.0;
          celebStandMix = 0.0;

          const hopCount = 3.0;
          const hopT = (airP * hopCount) % 1.0;
          if (cfg.celebGrounded && !isPreview) {
            if (hopT < 0.16) {
              hopPhase = 0.0;
              crouchDip = Math.sin((hopT / 0.16) * Math.PI) * 0.42;
            } else {
              const u = (hopT - 0.16) / 0.84;
              hopPhase = 4.0 * u * (1.0 - u);
            }
            jumpArcY = hopPhase * fadeIn * fadeOut;
          } else {
            hopPhase = 4.0 * hopT * (1.0 - hopT);
            const baseAir = MathUtils.smoothstep(ac, 0.0, 0.14) * (1.0 - MathUtils.smoothstep(airP, 0.82, 1.0));
            jumpArcY = baseAir * (0.52 + 0.48 * hopPhase);
          }
          const hopIndex = Math.floor(airP * hopCount);
          const tiltDir = hopIndex % 2 === 0 ? 1.0 : -1.0;
          jumpTilt = tiltDir * hopPhase * (cfg.celebGrounded ? 0.065 : 0.085) * fadeOut;
          cheerWave = Math.sin(ac * 11.0) * celebPresence;
        }
      }
    }
    const celebAlpha = celebPresence;

    // 5. Other Gameplay Call Cues (吃 / 碰 / 槓 / 摸牌 / pre-reveal 自摸・榮和 smile)
    let targetCall = discardCall;
    let targetHappy = Math.max(waveHappy, preRevealSmile, celebAlpha);
    let targetReach = 0;
    let targetOther = 0;
    let targetNod = discardNod + meldNod;
    let targetBounce = waveBounce;
    let cueTilt = discardTilt + meldTilt;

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
          targetReach = env * 0.55;
          targetNod = Math.max(targetNod, env * 0.30);
        }
      }
    }

    const ease = 1.0 - Math.exp(-step * 15.0);
    state.callWeight = MathUtils.lerp(state.callWeight, targetCall, ease);
    state.happyWeight = MathUtils.lerp(state.happyWeight, targetHappy, ease);
    state.reachWeight = MathUtils.lerp(state.reachWeight, targetReach, ease);
    state.otherWeight = MathUtils.lerp(state.otherWeight, targetOther, ease);
    state.nodWeight = MathUtils.lerp(state.nodWeight, targetNod, ease);
    state.bounceWeight = MathUtils.lerp(state.bounceWeight, targetBounce, ease);

    const headTilt = idleHeadTilt + waveTilt + cueTilt;

    // Spring-damper hair physics
    const headDelta = (headTilt - state.lastHeadTilt) / Math.max(step, 0.001);
    state.lastHeadTilt = headTilt;
    const springForce = -18.0 * state.hairPos - 4.8 * state.hairVel - headDelta * 0.45;
    state.hairVel += springForce * step;
    state.hairPos = MathUtils.clamp(state.hairPos + state.hairVel * step, -0.85, 0.85);

    const effectiveBlink = blinkVal * (1.0 - state.happyWeight);

    // Layer crossfade opacities (energy-preserving sqrt blend prevents 25% see-through body dip!)
    const waveAlpha = hasWavePose ? MathUtils.smoothstep(waveArm, 0.05, 0.22) : 0;
    const activePose = Math.max(hasPoses ? Math.max(discardAlpha, meldAlpha) : 0, waveAlpha);
    const seatedOpacity = Math.max(0, Math.sqrt(Math.max(0, 1.0 - activePose)) * (1.0 - (hasPoses ? celebAlpha : 0)));
    const waveOpacity = hasWavePose ? Math.sqrt(waveAlpha) * (1.0 - celebAlpha) * (1.0 - discardAlpha) * (1.0 - meldAlpha) : 0;
    const discardOpacity = hasPoses ? Math.sqrt(discardAlpha) * (1.0 - celebAlpha) * (1.0 - meldAlpha) : 0;
    const meldOpacity = hasPoses ? Math.sqrt(meldAlpha) * (1.0 - celebAlpha) : 0;
    const celebAirOpacity = hasPoses ? celebAlpha * celebAirMix : 0;
    const celebStandOpacity = hasCelebrateStand ? celebAlpha * celebStandMix : 0;
    const celebTotalOpacity = Math.max(celebAirOpacity, celebStandOpacity);

    bodyMesh.visible = seatedOpacity > 0.005;
    if (armR) armR.mesh.visible = seatedOpacity > 0.005;
    if (armL) armL.mesh.visible = seatedOpacity > 0.005;
    if (waveMesh) waveMesh.visible = waveOpacity > 0.005;
    if (discardMesh) discardMesh.visible = discardOpacity > 0.005;
    if (meldMesh) meldMesh.visible = meldOpacity > 0.005;
    if (celebrateMesh) celebrateMesh.visible = celebAirOpacity > 0.005;
    if (celebrateStandMesh) celebrateStandMesh.visible = celebStandOpacity > 0.005;

    // Whole-character rig motion (seat-aware world directions so side seats NEVER slide along wrong axes!)
    const crouchY = -crouchDip * (isPreview ? 0.14 : 0.32);
    const jumpLiftY = jumpArcY * (isPreview ? 0.40 : (cfg.celebJumpY ?? (hasPoses ? 1.02 : 0.85)));

    if (isSideSeat) {
      // Convert desired world-space displacements (wx, wz) cleanly into rig-local coords under tableYaw
      const dir = isRightSeat ? 1 : -1;
      const yaw = cfg.tableYaw ?? (dir * -0.44);
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const toLocalX = (wx, wz) => wx * cosY - wz * sinY;
      const toLocalZ = (wx, wz) => wx * sinY + wz * cosY;

      // Side-Seat Dual Discard:
      //   - Seat 3 (Cissnei, isLeftSeat): KEEP HIPS SEATED IN CHAIR (no 1.5m chair-slide or 0.5m levitation!);
      //     her waist-lean vertex shader leans her upper torso forward over the wall while rig adds only a subtle
      //     natural seated weight-shift (+0.22 Z toward foreground draw end on 摸切, -0.26 Z toward inner rack on 手切)!
      //   - Seat 1 (Kohaku, isRightSeat): existing calibrated right-seat motion.
      let dLiftY, dWorldX, dWorldZ;
      if (!isRightSeat) {
        dLiftY = discardStand * 0.12 + discardPluck * 0.08;
        dWorldX = discardPush * (isPreview ? 0.16 : 0.36) + discardInspect * 0.10;
        const cissneiDrawZ = isPreview ? 0.14 : 0.26;
        const cissneiInnerZ = -MathUtils.lerp(isPreview ? 0.18 : 0.30, 0.08, state.discardCutRatio);
        dWorldZ = state.discardDrawn
          ? cissneiDrawZ * discardStand * (1.0 - 0.25 * discardPush)
          : cissneiInnerZ * discardInspect + discardPush * 0.06;
      } else {
        dLiftY = discardStand * 0.22 + discardPluck * (isPreview ? 0.10 : 0.14);
        dWorldX = -dir * (discardPush * (isPreview ? 0.22 : 0.46) + discardInspect * (isPreview ? 0.08 : 0.14));
        const drawnSlotZ = -dir * (isPreview ? 0.24 : 0.44);
        const innerSlotZ = dir * MathUtils.lerp(isPreview ? 0.28 : 0.54, isPreview ? 0.06 : 0.10, state.discardCutRatio);
        dWorldZ = state.discardDrawn
          ? drawnSlotZ * discardStand * (1.0 - 0.32 * discardPush)
          : innerSlotZ * discardInspect - dir * discardPush * 0.14;
      }

      // Side-Seat Meld (吃/碰/槓): reach OVER the standing wall onto the felt (+X for Seat 3, -X for Seat 1)
      // to gather the tiles, then keep her hand OVER her meld rail on the felt while pulling decisively along Z
      // into her own right-hand meld corner (Seat 1: top-right -Z; Seat 3: foreground bottom-left +Z)!
      const mLiftY = meldStand * (isRightSeat ? 0.30 : 0.38);
      const mPullPos = Math.max(0, meldSweep);
      const mGather = Math.max(0, -meldSweep);
      const mWorldX = isRightSeat
        ? dir * (-mGather * 0.55 + mPullPos * 0.32)
        : (mGather * 0.58 + mPullPos * 0.36 + meldStand * 0.14);
      const mWorldZ = isRightSeat
        ? dir * (mGather * 0.42 - mPullPos * 1.25)
        : (-mGather * 0.32 + mPullPos * 1.38);

      // Side-Seat Celebration jump: step into the open side floor space (where chair slid back)
      // and hop joyfully on the spot, completely outside the table & revealed tiles!
      const cWorldX = celebAlpha * (cfg.celebWorldX ?? (dir * 1.78));
      const cWorldZ = celebAlpha * (cfg.celebWorldZ ?? -1.18);

      const totalWX = dWorldX + mWorldX + cWorldX;
      const totalWZ = dWorldZ + mWorldZ + cWorldZ;

      rig.position.x = toLocalX(totalWX, totalWZ);
      rig.position.y = dLiftY + mLiftY + crouchY + jumpLiftY;
      rig.position.z = toLocalZ(totalWX, totalWZ);
      rig.rotation.x = discardDrop * 0.05 + meldStand * 0.03;
      rig.rotation.z = jumpTilt + dir * (discardPush * 0.035 - mPullPos * 0.045);
    } else {
      // Keep Seat 2's torso, obi & white skirt strictly BEHIND the far table rim (-7.78) & standing wall (-6.43)!
      // Dual Discard for Seat 2 (drawn tile is on viewer-LEFT -X; interior hand tiles are toward center/viewer-RIGHT +X):
      //   - 摸切 (discardDrawn=true): picks directly from her right-hand viewer-left drawn slot (-X) & pushes forward
      //   - 手切 (discardDrawn=false): reaches inward across her rack (+X), plucks HIGH UP over standing wall, then drops onto river
      const discardLiftY = discardStand * (isPreview ? 0.16 : 0.48) + discardPluck * (isPreview ? 0.14 : 0.24);
      const discardLeanZ = discardPush * (isPreview ? 0.22 : 0.14);
      const discardLeanX = discardPush * (isPreview ? 0.04 : 0.015);
      const frontDrawX = isPreview ? -0.18 : -0.38;
      const frontInnerX = MathUtils.lerp(isPreview ? 0.42 : 1.48, isPreview ? 0.14 : 0.42, state.discardCutRatio);
      const discardRackX = state.discardDrawn
        ? frontDrawX * discardStand * (1.0 - 0.35 * discardPush)
        : frontInnerX * discardInspect + (isPreview ? 0.08 : 0.24) * discardPush;

      const meldLiftY = meldStand * (isPreview ? 0.12 : 0.42);
      const meldLeanZ = Math.max(0, meldSweep) * (isPreview ? 0.14 : 0.14);
      const jumpShiftX = celebAlpha * (isPreview ? 0 : (cfg.celebWorldX ?? 0));
      const jumpShiftZ = celebAlpha * (isPreview ? 0.18 : (cfg.celebWorldZ ?? 0.55));

      rig.position.x = discardRackX + meldShiftX + jumpShiftX;
      rig.position.y = discardLiftY + meldLiftY + crouchY + jumpLiftY;
      rig.position.z = discardLeanZ + meldLeanZ + jumpShiftZ;
      rig.rotation.x = discardLeanX + meldStand * 0.02;
      rig.rotation.z = jumpTilt;
    }

    // Update Seated Body Uniforms
    u.uTime.value = t;
    u.uBreath.value = breath;
    u.uSway.value = idleSway;
    u.uHeadTilt.value = headTilt;
    u.uHeadNod.value = state.nodWeight;
    u.uHairSway.value = state.hairPos + idleSway * 3.0;
    u.uHaloFloat.value = haloFloat;
    u.uBounce.value = state.bounceWeight + (hasPoses ? 0 : hopPhase * 0.65);
    u.uBlink.value = effectiveBlink;
    u.uCall.value = state.callWeight * (1.0 - state.happyWeight);
    u.uHappy.value = state.happyWeight;
    u.uOpacity.value = seatedOpacity;

    // Update Seated Arm Layers (only for characters with split independent arm textures)
    if (ur && ul) {
      const procDiscardR = hasPoses ? 0 : discardStand;
      const procDiscardPush = hasPoses ? 0 : discardPush;
      const procMeldSweep = hasPoses ? 0 : Math.max(0, meldSweep);
      const procCheer = hasPoses ? 0 : celebAlpha;
      const procCheerWave = hasPoses ? 0 : cheerWave;

      ur.uBreath.value = breath;
      ur.uSway.value = idleSway;
      ur.uBounce.value = state.bounceWeight;
      ur.uShoulderRoll.value = waveArm * 0.72 + state.reachWeight * 0.22 + procDiscardR * 0.62 + procMeldSweep * 0.54 + procCheer * (1.28 + procCheerWave * 0.14);
      ur.uElbowRoll.value = waveArm * 0.42 + state.reachWeight * 0.18 + procDiscardPush * 0.34 + procMeldSweep * 0.26 + procCheer * 0.22;
      ur.uWristRoll.value = waveWrist * 0.24 - procDiscardPush * 0.28 + procCheerWave * 0.22;
      ur.uForwardPitch.value = state.reachWeight * 0.48 + procDiscardPush * 0.92 + procMeldSweep * 0.68;
      ur.uForwardPush.value = state.reachWeight * 0.05 + waveArm * 0.02 + procDiscardPush * 0.22 + procMeldSweep * 0.14;
      ur.uOpacity.value = seatedOpacity;

      ul.uBreath.value = breath;
      ul.uSway.value = idleSway;
      ul.uBounce.value = state.bounceWeight;
      ul.uShoulderRoll.value = state.otherWeight * 0.24 + procCheer * (1.28 - procCheerWave * 0.14);
      ul.uElbowRoll.value = state.otherWeight * 0.20 + procCheer * 0.22;
      ul.uWristRoll.value = -procCheerWave * 0.22;
      ul.uForwardPitch.value = state.otherWeight * 0.50;
      ul.uForwardPush.value = state.otherWeight * 0.05;
      ul.uOpacity.value = seatedOpacity;
    }

    // Update Dedicated Studio-Drawn Wave Pose Uniforms
    if (uw) {
      uw.uTime.value = t;
      uw.uBreath.value = breath;
      uw.uBounce.value = state.bounceWeight;
      uw.uHeadTilt.value = headTilt;
      uw.uHairSway.value = state.hairPos + idleSway * 2.5;
      uw.uWaveAngle.value = waveWrist * 0.16;
      uw.uBlink.value = effectiveBlink;
      uw.uCall.value = 0;
      uw.uHappy.value = 0; // pose-wave.webp already has her sparkling happy open-eyed smile drawn in!
      uw.uOpacity.value = waveOpacity;
    }

    // Update Dedicated Pose Uniforms (only when pose meshes exist)
    if (ud) {
      ud.uTime.value = t;
      ud.uBreath.value = breath;
      ud.uHeadTilt.value = headTilt;
      ud.uHeadNod.value = state.nodWeight;
      ud.uHairSway.value = state.hairPos + idleSway * 2.4;
      ud.uHaloFloat.value = haloFloat;
      ud.uPush.value = discardPush;
      ud.uDrop.value = discardDrop;
      ud.uPluck.value = discardPluck;
      ud.uBlink.value = effectiveBlink;
      ud.uCall.value = state.callWeight * (1.0 - state.happyWeight);
      ud.uHappy.value = state.happyWeight;
      ud.uOpacity.value = discardOpacity;
    }
    if (um) {
      um.uTime.value = t;
      um.uBreath.value = breath;
      um.uHeadTilt.value = headTilt;
      um.uHeadNod.value = state.nodWeight;
      um.uHairSway.value = state.hairPos + idleSway * 2.4;
      um.uHaloFloat.value = haloFloat;
      um.uSweep.value = meldSweep;
      um.uBlink.value = effectiveBlink;
      um.uCall.value = 0;
      um.uHappy.value = 0;
      um.uOpacity.value = meldOpacity;
    }
    if (uc) {
      uc.uTime.value = t;
      uc.uHopPhase.value = hopPhase;
      uc.uCheerWave.value = cheerWave;
      uc.uOpacity.value = celebAirOpacity;
    }
    if (ucs) {
      ucs.uTime.value = t;
      ucs.uSquash.value = standSquash;
      ucs.uStretch.value = standStretch;
      ucs.uCheerWave.value = cheerWave;
      ucs.uHaloFloat.value = haloFloat;
      ucs.uOpacity.value = celebStandOpacity;
    }
    if (celebShadowMesh && celebShadowMaterial) {
      celebShadowMesh.visible = celebTotalOpacity > 0.01;
      // Shadow sharpens & widens when feet land on floor, softens & shrinks at peak of each hop!
      const sScale = 1.0 + standSquash * 0.08 - hopPhase * 0.28;
      celebShadowMesh.scale.set(sScale, sScale, 1);
      celebShadowMaterial.opacity = celebTotalOpacity * (0.64 - hopPhase * 0.30);
    }
  }

  // Exact world position right beneath her outstretched right fingertips so the 3D mahjong tile stays glued!
  function heldTileWorldPosition() {
    group.updateMatrixWorld(true);
    if (discardMaterial) {
      const ud = discardMaterial.uniforms;
      const uPush = ud.uPush.value;
      const uDrop = ud.uDrop.value;
      const uPluck = ud.uPluck.value;
      let px = (activeHandTip[0] - 0.5) * width;
      let py = (activeHandTip[1] - 0.5) * height;
      if (isSideSeat) {
        if (!isRightSeat) {
          // Exact 1:1 analytical match to Seat 3 Cissnei's wrist-tap + seated waist-lean vertex shader!
          const rot2d = (x, y, cx, cy, a) => {
            const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy;
            return [cx + dx * c - dy * s, cy + dx * s + dy * c];
          };
          const wristAngle = -0.065 * uDrop - 0.020 * uPush + 0.08 * uPluck;
          [px, py] = rot2d(px, py, (0.635 - 0.5) * width, (0.510 - 0.5) * height, wristAngle);
          px += (0.038 * uPush + 0.012 * uPluck) * width;
          py += (0.010 - 0.004 * uDrop + 0.018 * uPluck) * height;
          const waistAngle = -(0.075 * uPush + 0.035 * uPluck);
          [px, py] = rot2d(px, py, (0.40 - 0.5) * width, (0.20 - 0.5) * height, waistAngle);
          const pz = 0.50 + 0.30 * uPush + 0.14;
          return rig.localToWorld(new Vector3(px, py + height * 0.5 - 0.08, pz));
        }
        const liftYSide = (0.034 + 0.018) * height + (0.024 + 0.032) * height * uPluck;
        const dropYSide = -0.012 * height * uDrop;
        const extendXSide = -sideDirVal * (0.052 + 0.036) * width * uPush;
        const pushZSide = (0.052 + 0.034) * height * uPush + 0.025 * height * uPluck;
        px += extendXSide;
        py += liftYSide + dropYSide;
        const tileOffsetY = -0.18;
        const pz = 0.76 + pushZSide + 0.16;
        return rig.localToWorld(new Vector3(px, py + height * 0.5 + tileOffsetY, pz));
      }
      // Exact 1:1 analytical match to Seat 2 Tsukiyo's 3D shoulder-pitch foreshortened vertex shader!
      const shYFront = (0.525 - 0.5) * height;
      const dySh = Math.max(0, shYFront - py);
      const pitchFront = 1.18 + 0.10 * uPush + 0.08 * uPluck - 0.05 * uDrop;
      const liftY = dySh * (1.0 - Math.cos(pitchFront)) + (0.095 + 0.032 * uPluck - 0.012 * uDrop) * height;
      const pushZ = dySh * Math.sin(pitchFront) + (0.035 + 0.085 * uPush + 0.020 * uPluck) * height;
      const inwardX = (0.032 + 0.022) * width * uPush + (0.048 + 0.034) * width * uPluck;
      px += inwardX;
      py += liftY;
      const tileOffsetY = isPreview ? -0.08 : -0.12;
      const pz = pushZ + (isPreview ? 0.10 : 0.16);
      return rig.localToWorld(new Vector3(px, py + height * 0.5 + tileOffsetY, pz));
    }
    // Procedural independent armR kinematics mirror (e.g. Seat 1 Kohaku)
    const ur = armR.material.uniforms;
    const rot2 = (p, piv, a) => {
      const c = Math.cos(a), s = Math.sin(a), dx = p[0] - piv[0], dy = p[1] - piv[1];
      return [piv[0] + dx * c - dy * s, piv[1] + dx * s + dy * c];
    };
    const shP = [(meta.armR.shoulder[0] - 0.5) * width, (meta.armR.shoulder[1] - 0.5) * height];
    const elP = [(meta.armR.elbow[0] - 0.5) * width, (meta.armR.elbow[1] - 0.5) * height];
    const wrP = [(meta.armR.wrist[0] - 0.5) * width, (meta.armR.wrist[1] - 0.5) * height];
    let p = [(handTip[0] - 0.5) * width, (handTip[1] - 0.5) * height];
    const shA = -ur.uShoulderRoll.value;
    const elA = -ur.uElbowRoll.value;
    p = rot2(p, shP, shA);
    const elM = rot2(elP, shP, shA);
    p = rot2(p, elM, elA);
    const wrM = rot2(rot2(wrP, shP, shA), elM, elA);
    p = rot2(p, wrM, -ur.uWristRoll.value);
    const pitch = ur.uForwardPitch.value;
    const dySh = p[1] - shP[1];
    p[1] = shP[1] + dySh * Math.cos(pitch);
    const pz = 0.14 - dySh * Math.sin(pitch) + ur.uForwardPush.value * height + (isPreview ? 0.14 : 0.28);
    return rig.localToWorld(new Vector3(p[0], p[1] + height * 0.5, pz));
  }

  function handWorldPosition() {
    return heldTileWorldPosition();
  }

  function dispose() {
    group.removeFromParent();
    bodyGeometry.dispose();
    bodyMaterial.dispose();
    discardGeometry?.dispose();
    discardMaterial?.dispose();
    meldGeometry?.dispose();
    meldMaterial?.dispose();
    waveGeometry?.dispose();
    waveMaterial?.dispose();
    celebrateGeometry?.dispose();
    celebrateMaterial?.dispose();
    celebrateStandGeometry?.dispose();
    celebrateStandMaterial?.dispose();
    celebShadowGeometry?.dispose();
    celebShadowMaterial?.map?.dispose();
    celebShadowMaterial?.dispose();
    armR?.geometry.dispose();
    armR?.material.dispose();
    armL?.geometry.dispose();
    armL?.material.dispose();
    baseMap.dispose();
    blinkMap.dispose();
    callMap.dispose();
    happyMap.dispose();
    armRMap?.dispose();
    armLMap?.dispose();
    discardMap?.dispose();
    discardHandMap?.dispose();
    meldMap?.dispose();
    waveMap?.dispose();
    celebrateMap?.dispose();
    celebrateStandMap?.dispose();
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
    triggerMeld,
    triggerCelebrate,
    triggerCue,
    resetPose,
    update,
    handWorldPosition,
    heldTileWorldPosition,
    discardHoldSeconds: () => (state.discardDrawn ? 0.38 : 0.48),
    discardProgress: () => state.discardTimer >= 0 ? state.discardTimer : -1,
    isDiscarding: () => state.discardTimer >= 0,
    isMelding: () => state.meldTimer >= 0,
    isCelebrating: () => state.celebrateTimer >= 0,
    isBusy: () => state.blinkTimer >= 0 || state.waveTimer >= 0 || state.discardTimer >= 0 || state.meldTimer >= 0 || state.celebrateTimer >= 0 || state.cue !== null,
    dispose
  };
}
