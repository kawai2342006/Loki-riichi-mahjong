import { BackSide, Color, Mesh, ShaderMaterial, Vector2 } from "three";

const pigmentVertex = `
  varying vec3 illustratedNormal;
  varying vec3 pigment;
  void main() {
    illustratedNormal = normalize(normalMatrix * normal);
    #ifdef USE_COLOR
      pigment = color;
    #else
      pigment = vec3(1.0);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const pigmentFragment = `
  uniform vec3 midtone;
  uniform vec3 shadow;
  uniform vec3 light;
  uniform float softness;
  varying vec3 illustratedNormal;
  varying vec3 pigment;
  void main() {
    // An art-directed key fixed to the viewer gives clean color regions at
    // every table angle. Screen-space derivatives soften only the dividing edge.
    vec3 normal = normalize(illustratedNormal);
    float grade = dot(normal, normalize(vec3(-0.44, 0.69, 0.58)));
    float feather = max(softness, fwidth(grade) * 1.1);
    float fill = smoothstep(-0.19 - feather, -0.19 + feather, grade);
    float highlight = smoothstep(0.16, 0.96, grade);
    vec3 color = mix(shadow, mix(midtone, light, highlight), fill) * pigment;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const lineVertex = `
  uniform vec2 viewport;
  uniform float weight;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vec3 edgeNormal = normalize(normalMatrix * normal);
    vec4 clip = projectionMatrix * view;
    float offset = weight * clip.w * 2.0 / (viewport.y * projectionMatrix[1][1]);
    gl_Position = projectionMatrix * (view + vec4(edgeNormal * offset, 0.0));
    gl_Position.z += gl_Position.w * 0.00008;
  }
`;
const lineFragment = `
  uniform vec3 ink;
  void main() {
    gl_FragColor = vec4(ink, 1.0);
    #include <colorspace_fragment>
  }
`;

const pearl = new Color(0xffeae8);
const lilac = new Color(0xb992aa);
const deepInk = new Color(0x332c42);
const avatarFiles = ["sakura/sakura", "parlor/kohaku", "parlor/tsukiyo", "parlor/aoba"];

export function avatarUrl(seat) {
  return "./assets/studio/models/" + (avatarFiles[seat] ?? avatarFiles[0]) + ".glb?v=20261209-illustrated";
}

function illustratedMaterial(source) {
  const base = source.color.clone();
  const skin = /skin|apricot|petal pink/i.test(source.name);
  const shadow = base.clone().multiplyScalar(skin ? .86 : .65).lerp(lilac, skin ? .16 : .09);
  const light = base.clone().lerp(pearl, skin ? .22 : .16);
  return new ShaderMaterial({
    name: "Cel · " + source.name,
    toneMapped: false,
    vertexColors: source.vertexColors,
    vertexShader: pigmentVertex,
    fragmentShader: pigmentFragment,
    uniforms: {
      midtone:{ value:base }, shadow:{ value:shadow }, light:{ value:light },
      softness:{ value:skin ? .106 : .078 }
    }
  });
}

function inkMaterial(source, weight) {
  return new ShaderMaterial({
    name: "Outline · " + source.name,
    side:BackSide,
    toneMapped:false,
    vertexShader:lineVertex,
    fragmentShader:lineFragment,
    uniforms:{
      viewport:{ value:new Vector2(1,1) },
      weight:{ value:weight },
      ink:{ value:source.color.clone().multiplyScalar(.19).lerp(deepInk, .55) }
    }
  });
}

export function styleAvatar(model, weight = .68) {
  const fills = new Map(), inks = new Map(), parts = [];
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (mesh.material?.isMeshBasicMaterial) mesh.material.toneMapped = false;
    if (mesh.material?.isMeshStandardMaterial && !mesh.material.map && !mesh.material.transparent) parts.push(mesh);
  });
  for (const part of parts) {
    const source = part.material;
    if (!fills.has(source)) fills.set(source, illustratedMaterial(source));
    part.material = fills.get(source);
    if (!/face skin|hair|locks|silk|sandal/i.test(source.name)) continue;
    if (!inks.has(source)) inks.set(source, inkMaterial(source, weight));
    const material = inks.get(source);
    const edge = new Mesh(part.geometry, material);
    edge.name = "Ink silhouette";
    edge.onBeforeRender = renderer => renderer.getSize(material.uniforms.viewport.value);
    part.add(edge);
  }
  for (const source of fills.keys()) source.dispose();
}
