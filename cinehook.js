// The part of cinematic mode that every material on the map carries (it does nothing while the mode is off). It is kept apart
// from cinematic.js so that file and its libraries (1.2 MB) are only downloaded when the mode is first switched on.
import * as THREE from './vendor/three.module.js';

/* ---------- shared uniforms, used by the cloud layer (cinematic.js) and by the materials (for shadows) ---------- */
export const CINE_U = {
  uCineOn: { value: 0 }, uCineTime: { value: 0 }, uCineSun: { value: new THREE.Vector3(0, 1, 0) },
  uCineZen: { value: new THREE.Color() }, uCineHor: { value: new THREE.Color() }, uCineGnd: { value: new THREE.Color() },
  uCN: { value: null }, uCover: { value: 0.26 }, uCBase: { value: 480 }, uCTop: { value: 590 }, uCDens: { value: 0.08 },
  uWind: { value: new THREE.Vector2(2.4, 1) }, uCShadowK: { value: 0.75 },
  uClear: { value: null }, uClearBox: { value: new THREE.Vector4(0, 0, 1, 1) },      // where the campus buildings stand (clouds over them are see-through): the map, and its west, north, width, depth
  uCShadowTex: { value: null }, uCShadowBox: { value: new THREE.Vector4(0, 0, 1000, 0) },   // the cloud-shadow map: centre x, z, half size
};
/* ---------- material hook: cloud shadows, sky reflections and sun glints ---------- */
const CINE_PARS = `
  uniform float uCineOn, uCShadowK; uniform vec3 uCineSun, uCineZen, uCineHor, uCineGnd;
  varying vec3 vCineW;
  uniform sampler2D uCShadowTex; uniform vec4 uCShadowBox;
  // sunlight let through the clouds, from the top-down map made each frame: follow the sun ray down to the ground
  float cCloudT(vec3 w) {
    if (uCineSun.y <= 0.02) return 1.0;
    vec2 uv = (w.xz - uCineSun.xz * (w.y / uCineSun.y) - uCShadowBox.xy) / (2.0 * uCShadowBox.z) + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
    return texture(uCShadowTex, uv).r;
  }
  vec3 cSky(vec3 d) {
    vec3 sky = mix(uCineHor, uCineZen, pow(clamp(d.y, 0.0, 1.0), 0.45));
    float sd = max(dot(d, uCineSun), 0.0);
    sky += uCineHor * (pow(sd, 900.0) * 40.0 + pow(sd, 24.0) * 0.4);
    return d.y < 0.0 ? mix(uCineHor * 0.8, uCineGnd, (1.0 - smoothstep(-0.25, 0.0, d.y))) : sky;
  }
`;
export function cineHook(sh) {
  if (!sh.fragmentShader.includes('#include <lights_fragment_begin>')) return;   // unlit: nothing to do
  Object.assign(sh.uniforms, CINE_U);
  sh.vertexShader = 'varying vec3 vCineW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    #ifdef USE_INSTANCING
      vCineW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
    #else
      vCineW = (modelMatrix * vec4(transformed, 1.0)).xyz;
    #endif`);
  const [head, dir] = THREE.ShaderChunk.lights_fragment_begin.split('getDirectionalLightInfo( directionalLight, directLight );');
  const RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const lights = `
    float cLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    float cGlass = smoothstep(0.004, 0.04, diffuseColor.b - diffuseColor.r) * (1.0 - smoothstep(0.12, 0.4, cLum));
    float cCloud = uCineOn > 0.5 ? mix(1.0, cCloudT(vCineW), uCShadowK) : 1.0;
    vec3 cSpec = vec3(0.0);
  ` + head + `getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= cCloud;` + dir.replace(RE, RE + `
    if (uCineOn > 0.5) { vec3 H = normalize(directLight.direction + geometryViewDir);
      float ndl = max(dot(geometryNormal, directLight.direction), 0.0), ndh = max(dot(geometryNormal, H), 0.0);
      float sh = mix(24.0, 1400.0, cGlass);
      float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(H, geometryViewDir), 0.0, 1.0), 5.0);
      cSpec += directLight.color * ndl * pow(ndh, sh) * (sh + 8.0) / 25.13 * F * mix(0.04, 1.0, cGlass); }`);
  sh.fragmentShader = CINE_PARS + sh.fragmentShader
    .replace('#include <lights_fragment_begin>', lights)
    .replace('#include <opaque_fragment>', `
      if (uCineOn > 0.5) { vec3 N = geometryNormal, V = geometryViewDir;
        vec3 Rw = normalize((vec4(reflect(-V, N), 0.0) * viewMatrix).xyz);
        float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
        float k = mix(F * 0.12, 0.1 + 0.75 * F, cGlass) * uCineOn;
        outgoingLight = mix(outgoingLight, cSky(Rw) * mix(0.6, 1.0, cCloud), k) + cSpec * uCineOn; }
      #include <opaque_fragment>`);
}
