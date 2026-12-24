import * as THREE from 'three'

/*
  The illustrated look, in two steps:
   1. every mesh uses `toon()`, which writes flat cel-shaded colour to one
      buffer and (view normal, object id, depth) to a second one;
   2. `createComposite()` compares neighbouring pixels in that second buffer and
      draws an ink line wherever the object, the facing or the depth jumps.
  Colours are treated as plain sRGB values throughout, so a hex here is the hex
  you see on screen.
*/
THREE.ColorManagement.enabled = false

const vertexShader = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vWorldN;
varying vec3 vViewN;
varying float vDepth;
varying vec2 vUv2;
void main() {
  vUv2 = uv;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vViewN = normalize(transformedNormal);
  vWorldN = inverseTransformDirection(vViewN, viewMatrix);
  vDepth = -mvPosition.z;
}`

const fragmentShader = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outInfo;
uniform vec3 uColor;
uniform float uId;
uniform float uKind;   // 0 = plaster, 1 = coloured object, 2 = unlit/screen, 3 = ground
uniform float uFocus;
uniform sampler2D uMap;
uniform float uHasMap;
varying vec3 vWorldN;
varying vec3 vViewN;
varying float vDepth;
varying vec2 vUv2;
void main() {
  float side = gl_FrontFacing ? 1.0 : -1.0; // paper has two sides
  vec3 n = normalize(vWorldN) * side;
  vec3 vn = normalize(vViewN) * side;
  vec3 base = uColor;
  if (uHasMap > 0.5) base *= texture(uMap, vUv2).rgb;

  if (uKind > 2.5) {
    // Ground is see-through except where a shadow falls on it.
    float s = 1.0 - getShadowMask();
    outColor = vec4(uColor * s, s);
    outInfo = vec4(0.0);
    return;
  }
  vec3 col = base;
  if (uKind < 1.5) {
    float l = dot(n, normalize(vec3(-0.12, 0.88, 0.40)));
    vec3 mid  = uKind < 0.5 ? vec3(0.885, 0.820, 0.808) : vec3(0.96, 0.93, 0.95);
    vec3 dark = uKind < 0.5 ? vec3(0.815, 0.735, 0.738) : vec3(0.91, 0.86, 0.90);
    vec3 tone = mix(dark, mid, smoothstep(0.16, 0.19, l));
    tone = mix(tone, vec3(1.0), smoothstep(0.62, 0.65, l));
    float lit = mix(1.0, getShadowMask(), smoothstep(0.02, 0.12, l));
    tone *= mix(vec3(0.84, 0.76, 0.80), vec3(1.0), lit);
    col *= tone;
  }
  outColor = vec4(col, 1.0);
  // Ids above 10 mark things that give off light; the night grade spares them.
  outInfo = vec4(vn.xy, uKind > 1.5 ? uId + 10.0 : uId, vDepth - uFocus);
}`

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
white.needsUpdate = true

// Shared by every material so the camera rig only has to set it once.
export const focusUniform = { value: 0 }

let idSeed = 1
export const nextId = () => {
  // Golden-ratio hop keeps consecutive ids far apart, so neighbours always ink.
  idSeed += 1
  return 1 + ((idSeed * 0.61803398875) % 1) * 4
}

export function toon(color, { kind = 1, id = nextId(), map = null, side = THREE.FrontSide } = {}) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.lights,
    { uColor: { value: new THREE.Color(color) }, uId: { value: id }, uKind: { value: kind }, uHasMap: { value: map ? 1 : 0 } },
  ])
  uniforms.uMap = { value: map || white }
  uniforms.uFocus = focusUniform
  return new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, lights: true, glslVersion: THREE.GLSL3, side,
  })
}

export function createComposite() {
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: null }, tInfo: { value: null },
      uTexel: { value: new THREE.Vector2() }, uLine: { value: 1 }, uDark: { value: 0 },
      uNight: { value: 0 }, uLamp: { value: new THREE.Vector3(0, 0, 1) }, uAspect: { value: 1 },
      uSky: { value: 0 }, uTime: { value: 0 },
    },
    vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
    in vec2 vUv;
    out vec4 frag;
    uniform sampler2D tColor, tInfo;
    uniform vec2 uTexel;
    uniform float uLine, uDark, uNight, uAspect, uSky, uTime;
    uniform vec3 uLamp; // screen position, reach

    float diff(vec4 a, vec4 b) {
      float n = smoothstep(0.28, 0.55, length(a.xy - b.xy));
      float i = smoothstep(0.01, 0.05, abs(a.z - b.z));
      return max(n, i);
    }
    float hash(vec2 p);

    // One star per grid cell at most: small dots, a few four-pointed ones.
    float stars(vec2 p, float cell) {
      vec2 id = floor(p / cell), f = fract(p / cell) - 0.5;
      float pick = hash(id);
      if (pick < 0.58) return 0.0;
      vec2 d = (f - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6) * cell;
      float big = step(0.95, pick);
      float dot_ = 1.0 - smoothstep(0.0011, 0.0021, length(d));
      vec2 q = sqrt(abs(d));
      float cross_ = 1.0 - smoothstep(0.088, 0.100, q.x + q.y);
      float twinkle = 0.65 + 0.35 * sin(uTime * (0.8 + pick * 2.0) + pick * 60.0);
      return mix(dot_ * 0.75, cross_, big) * twinkle;
    }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    float inkAt(vec2 uv) {
      vec2 o = uTexel * uLine * 0.5;
      vec4 a = texture(tInfo, uv - o);
      vec4 b = texture(tInfo, uv + o);
      vec4 d = texture(tInfo, uv + vec2(-o.x,  o.y));
      vec4 e = texture(tInfo, uv + vec2( o.x, -o.y));
      vec4 m = texture(tInfo, uv);
      // Second derivative of depth: zero across a flat face, large at a step.
      float lap = max(abs(a.w + b.w - 2.0 * m.w), abs(d.w + e.w - 2.0 * m.w));
      return max(max(diff(a, b), diff(d, e)), smoothstep(0.10, 0.22, lap) * step(0.5, m.z));
    }

    void main() {
      vec4 c = texture(tColor, vUv);
      // Four taps on a rotated grid soften the line's staircase.
      vec2 q = uTexel * 0.5;
      float edge = 0.25 * (inkAt(vUv + q * vec2(0.25, 0.75)) + inkAt(vUv + q * vec2(-0.75, 0.25))
                         + inkAt(vUv + q * vec2(-0.25, -0.75)) + inkAt(vUv + q * vec2(0.75, -0.25)));

      vec3 bg = mix(vec3(0.945, 0.372, 0.302), vec3(0.914, 0.455, 0.270),
                    smoothstep(0.35, 1.25, vUv.x * 0.6 + vUv.y * 0.75));

      // Lights off: cool dusk, a warm pool under the lamp, screens stay lit.
      float reach = distance(vUv * vec2(uAspect, 1.0), uLamp.xy * vec2(uAspect, 1.0)) / uLamp.z;
      float pool = 1.0 - smoothstep(0.0, 1.0, reach);
      vec3 dusk = mix(vec3(0.27, 0.27, 0.50), vec3(1.0, 0.80, 0.55), pool * 0.85 * step(0.5, texture(tInfo, vUv).z));
      float glow = step(9.5, texture(tInfo, vUv).z);
      vec3 lit = c.rgb * mix(vec3(1.0), mix(dusk, vec3(1.0), glow), uNight);
      vec3 sky = mix(vec3(0.135, 0.105, 0.265), vec3(0.055, 0.060, 0.185), smoothstep(0.0, 1.0, vUv.y));
      sky += vec3(1.0, 0.95, 0.82) * stars(vUv * vec2(uAspect, 1.0), 0.075) * uSky * smoothstep(0.12, 0.6, vUv.y);
      bg = mix(bg, sky, uNight);
      vec3 col = lit + bg * (1.0 - c.a);
      col = mix(col, vec3(0.105, 0.072, 0.098) * (1.0 - 0.6 * uNight), edge * 0.94);

      // The Dark Hour: everything drains to a sick green.
      float l = dot(col, vec3(0.30, 0.55, 0.15));
      vec3 g = mix(vec3(0.01, 0.06, 0.05), vec3(0.09, 0.47, 0.32), smoothstep(0.0, 0.62, l));
      g = mix(g, vec3(0.72, 1.0, 0.76), smoothstep(0.62, 1.0, l));
      g *= 1.0 - 0.55 * smoothstep(0.25, 0.8, distance(vUv, vec2(0.5)));
      col = mix(col, g, uDark);

      col += (hash(gl_FragCoord.xy) - 0.5) * 0.018;
      frag = vec4(col, 1.0);
    }`,
  })
  const scene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  scene.add(quad)
  return { scene, material, camera: new THREE.Camera() }
}
