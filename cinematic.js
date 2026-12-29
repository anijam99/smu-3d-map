/* ---------- cinematic mode (Settings > Light > Cinematic shaders) ----------
   Libraries (vendored, see vendor/README-cinematic.md):
     - pmndrs postprocessing: the HDR effect composer, mipmap bloom, SMAA
     - takram three-atmosphere: Bruneton precomputed atmospheric scattering, for the colour of the sunlight, the sky
       light and the aerial perspective (haze)
   Written here, for this map:
     - the campus is placed on the real globe (SMU, 1.2966 N 103.8501 E): the sun is the real sun for today at the
       time of day, coloured by the atmosphere; the map's sun light and shadow map follow it, and a sky-light probe
       lights the shade, so the scene keeps its own three.js materials and building shadows
     - clouds: a raymarched cumulus layer at the map's scale (base 240 m, tops ~470 m) from a tileable 3D
       Perlin-Worley noise texture made at start-up, drifting on the wind; their shadows on the map come from the
       same density function evaluated in every lit material, so shadows and clouds always match. No temporal
       jitter or reprojection, so nothing flickers. Zoomed out you look down on them; zoomed in they fade away
       (you are below them) but their shadows stay
     - corner shading (ambient occlusion), light: one small pass and one to smooth it, laid on together with the haze
       (until December 2026 N8AO, vendor/n8ao.js: about 6 ms a frame at 3200 x 2000, most of it whatever its settings)
     - three times of day (app.js, CINE_TIMES); at night the moon and the lamps and windows of night.js
     - every lit material also gets sky reflections and sun glints on glass and solar panels
   Pass order: clouds (reduced resolution, own target); scene -> corner shading (small) -> corner shading + aerial perspective + clouds -> bloom + grade -> SMAA. */
import * as THREE from './vendor/three.module.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset, Effect, EffectAttribute, BlendFunction, Pass } from 'postprocessing';
import { AerialPerspectiveEffect, PrecomputedTexturesGenerator, SkyLightProbe, SunDirectionalLight, getSunDirectionECEF } from '@takram/three-atmosphere';
import { Ellipsoid, Geodetic, radians } from '@takram/three-geospatial';
import { CINE_U } from './cinehook.js';

const SITE = { lat: 1.2966, lon: 103.8501, h: 20 };     // SMU campus, metres above the WGS84 ellipsoid

/* ---------- cloud noise: a tileable 64^3 texture, r = Perlin-Worley (shape), g = Worley at 2x (erosion),
   b = smooth value noise at 1/2 (coverage) ---------- */
function cloudNoise(N = 64) {
  const data = new Uint8Array(N * N * N * 4);
  const rnd = (i, j, k, s) => { let h = (i * 374761393 + j * 668265263 + k * 1274126177 + s * 97531) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const worley = (x, y, z, c, s) => {        // x, y, z in 0..1, c cells per side, wraps
    const fx = x * c, fy = y * c, fz = z * c, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    let d = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) {
      const cx = ix + a, cy = iy + b, cz = iz + e, wx = ((cx % c) + c) % c, wy = ((cy % c) + c) % c, wz = ((cz % c) + c) % c;
      const px = cx + rnd(wx, wy, wz, s), py = cy + rnd(wx, wy, wz, s + 1), pz = cz + rnd(wx, wy, wz, s + 2);
      const dd = (px - fx) ** 2 + (py - fy) ** 2 + (pz - fz) ** 2; if (dd < d) d = dd;
    }
    return Math.min(1, Math.sqrt(d));
  };
  const vnoise = (x, y, z, c, s) => {        // smooth value noise, wraps
    const fx = x * c, fy = y * c, fz = z * c, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    const u = fx - ix, v = fy - iy, w = fz - iz, sm = t => t * t * (3 - 2 * t), su = sm(u), sv = sm(v), sw = sm(w);
    const g = (a, b, e) => rnd(((ix + a) % c + c) % c, ((iy + b) % c + c) % c, ((iz + e) % c + c) % c, s);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(g(0, 0, 0), g(1, 0, 0), su), l(g(0, 1, 0), g(1, 1, 0), su), sv), l(l(g(0, 0, 1), g(1, 0, 1), su), l(g(0, 1, 1), g(1, 1, 1), su), sv), sw);
  };
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, z = k / N;
    const wf = 0.625 * (1 - worley(x, y, z, 4, 1)) + 0.25 * (1 - worley(x, y, z, 8, 2)) + 0.125 * (1 - worley(x, y, z, 16, 3));
    const pn = 0.6 * vnoise(x, y, z, 4, 7) + 0.3 * vnoise(x, y, z, 8, 8) + 0.1 * vnoise(x, y, z, 16, 9);
    const pw = Math.min(1, Math.max(0, pn * 0.5 + wf * 0.5 + (pn - 0.5) * wf * 0.6));   // Perlin-Worley
    const o = 4 * (i + N * (j + N * k));
    data[o] = pw * 255;
    data[o + 1] = (0.6 * (1 - worley(x, y, z, 8, 4)) + 0.4 * (1 - worley(x, y, z, 16, 5))) * 255;
    data[o + 2] = vnoise(x, y, z, 2, 11) * 255;
    data[o + 3] = 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  Object.assign(t, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace, unpackAlignment: 1 });
  t.needsUpdate = true;
  return t;
}

/* ---------- how finely the clouds are drawn: lower is faster and softer (before 22 December 2026: 2, 32, 3, 512, 6) ---------- */
const CLOUDS = { shrink: 3, steps: 18, light: 2, shadowMap: 256, shadowSteps: 4 };      // picture size 1/shrink; samples through a cloud; samples towards the sun; the shadow map's size and samples

/* ---------- the cloud density, used by the cloud layer and by its shadow map (the shared uniforms and the material hook are in cinehook.js) ---------- */
const CLOUD_GLSL = `
  precision highp sampler3D;
  uniform sampler3D uCN; uniform float uCover, uCBase, uCTop, uCDens, uCineTime; uniform vec2 uWind;
  float cDensityC(vec3 p, float covAdj) {
    float h = (p.y - uCBase) / (uCTop - uCBase);
    if (h < 0.0 || h > 1.0) return 0.0;
    vec3 q = vec3(p.x - uWind.x * uCineTime, p.y, p.z - uWind.y * uCineTime);
    vec4 n = texture(uCN, q / 640.0);
    float cn = texture(uCN, q / 2400.0).b;                                    // where the sky is clear and where it is busy
    float cov = clamp(uCover + covAdj + (cn - 0.5) * 0.35, 0.0, 1.0);                  // coverage varies slowly across the sky
    float prof = smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.2 + 0.5 * clamp((n.r - 0.3) / 0.36, 0.0, 1.0), 1.0, h));  // flat bases, rounded tops
    float base = clamp((n.r - 0.3) / 0.36, 0.0, 1.0);                       // the noise spans ~0.3..0.66: stretch it to 0..1
    float d = (base * prof - (1.0 - cov)) / max(cov, 0.05);
    if (d <= 0.0) return 0.0;
    float er = texture(uCN, q / 120.0 + vec3(0.0, uCineTime * 0.0016, 0.0)).g;    // billowy edges, slowly churning
    d -= (1.0 - er) * 0.6 * (1.0 - smoothstep(0.0, 0.8, d));
    return smoothstep(0.0, 0.1, d) * (0.5 + d) * uCDens;   // crisp edges, dense cores
  }
  float cDensity(vec3 p) { return cDensityC(p, 0.0); }
  // sunlight transmittance down to point p (column density along the sun through the layer), for shadows
  float cSunT(vec3 p, vec3 sunDir) {
    if (sunDir.y <= 0.02) return 1.0;
    float t0 = max(0.0, (uCBase - p.y) / sunDir.y), t1 = (uCTop - p.y) / sunDir.y;
    if (t1 <= 0.0) return 1.0;
    float od = 0.0, dt = (t1 - t0) / ${CLOUDS.shadowSteps.toFixed(1)};
    for (int i = 0; i < ${CLOUDS.shadowSteps}; i++) od += cDensity(p + sunDir * (t0 + (float(i) + 0.5) * dt));
    return exp(-od * dt);
  }
`;

/* ---------- where the campus buildings stand, softened round the edge: a cloud in front of one is see-through ---------- */
function clearMap(N = 128, NEAR = 12, FAR = 65) {
  const F = (window.CAMPUS || []).filter(c => c.id).map(c => c.f), X = F.flatMap(f => f.map(p => p[0])), Z = F.flatMap(f => f.map(p => -p[1]));
  const x0 = Math.min(...X) - FAR - 5, x1 = Math.max(...X) + FAR + 5, z0 = Math.min(...Z) - FAR - 5, z1 = Math.max(...Z) + FAR + 5, data = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / N, y = -(z0 + (z1 - z0) * (j + 0.5) / N); let d2 = 1e9;
    for (const f of F) {
      let inside = false;
      for (let a = 0, b = f.length - 1; a < f.length; b = a++) {
        const [ax, ay] = f[a], [bx, by] = f[b], ex = bx - ax, ey = by - ay;
        if (ay > y !== by > y && x < ax + ex * (y - ay) / ey) inside = !inside;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
        d2 = Math.min(d2, (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2);
      }
      if (inside) { d2 = 0; break; }
    }
    data[j * N + i] = 255 * (1 - THREE.MathUtils.smoothstep(Math.sqrt(d2), NEAR, FAR));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  CINE_U.uClear.value = t; CINE_U.uClearBox.value.set(x0, z0, x1 - x0, z1 - z0);
}

/* ---------- the cloud layer: a slab raymarched from its top face ---------- */
function cloudLayer() {
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uSunCol: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() }, uViewDir: { value: new THREE.Vector3() },
      uOrtho: { value: 1 }, uFade: { value: 1 }, uHole: { value: new THREE.Vector3(0, 0, 300) } }, CINE_U),
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      ${CLOUD_GLSL}
      uniform vec3 uSunCol, uSkyCol, uViewDir, uCineSun, uHole; uniform float uOrtho, uFade;
      uniform sampler2D uClear; uniform vec4 uClearBox;
      varying vec3 vW;
      float over(vec3 p) { vec2 q = (p.xz - uClearBox.xy) / uClearBox.zw; return any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0))) ? 0.0 : texture(uClear, q).r; }
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        if (uFade <= 0.001) discard;
        vec3 rd = uOrtho > 0.5 ? normalize(uViewDir) : normalize(vW - cameraPosition);
        if (rd.y >= -0.02) discard;
        float len = (uCTop - uCBase) / -rd.y;
        const int STEPS = ${CLOUDS.steps};
        // what this line of sight meets below the clouds, at three heights: a campus building there, and the cloud is only a veil
        vec3 g = vW + rd * ((5.0 - vW.y) / rd.y), up = rd / rd.y;
        float show = 1.0 - 0.86 * max(over(g), max(over(g + up * 30.0), over(g + up * 60.0)));
        float dt = len / float(STEPS), t = dt * ign(gl_FragCoord.xy);           // a fixed per-pixel offset: no shimmer
        vec3 col = vec3(0.0); float T = 1.0;
        float mu = dot(rd, uCineSun);
        float phase = mix(0.08, 0.6, pow(max(mu, 0.0), 6.0)) + 0.06;             // a little forward-scatter glow
        for (int i = 0; i < STEPS; i++) {
          vec3 p = vW + rd * t;
          // thinner over the middle of the view, so they frame the campus rather than hide it (their shadows stay)
          float d = cDensityC(p, -0.5 * (1.0 - smoothstep(uHole.z * 0.45, uHole.z, length(p.xz - uHole.xy))));
          if (d > 0.0) {
            float ls = ${(72 / CLOUDS.light).toFixed(1)}, od = 0.0;
            for (int j = 1; j <= ${CLOUDS.light}; j++) od += cDensity(p + uCineSun * ls * float(j));
            float Tl = exp(-od * ls * 0.5), powder = 1.0 - exp(-d * dt * 2.0);   // light inside a cloud scatters forward: softer than its opacity
            float h = clamp((p.y - uCBase) / (uCTop - uCBase), 0.0, 1.0);
            vec3 S = uSunCol * (Tl + 0.15 * exp(-od * ls * 0.05)) * (0.45 + phase) * mix(0.5, 1.0, powder) + uSkyCol * mix(0.35, 1.0, h * h);
            float a = exp(-d * dt);
            col += T * S * (1.0 - a);
            T *= a;
            if (T < 0.04) break;
          }
          t += dt;
        }
        float alpha = (1.0 - T) * uFade * show;
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(col * uFade * show, alpha);      // premultiplied
      }`,
    transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), mat);
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------- the cloud-shadow map: sunlight through the clouds to the ground, top-down, around the view ---------- */
function cloudShadowPass() {
  const rt = new THREE.WebGLRenderTarget(CLOUDS.shadowMap, CLOUDS.shadowMap, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const mat = new THREE.ShaderMaterial({
    uniforms: CINE_U,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      ${CLOUD_GLSL}
      uniform vec3 uCineSun; uniform vec4 uCShadowBox;
      varying vec2 vUv;
      void main() {
        vec2 g = uCShadowBox.xy + (vUv - 0.5) * 2.0 * uCShadowBox.z;
        gl_FragColor = vec4(vec3(cSunT(vec3(g.x, 0.0, g.y), normalize(uCineSun))), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  CINE_U.uCShadowTex.value = rt.texture;
  return { rt, scene, cam };
}

/* ---------- corner shading: how much of the sky each point is cut off from by what stands within reach of it ----------
   Drawn small from the depth picture alone (the map's camera is parallel, so depth is distance), smoothed once over the 4 x 4
   pixels its sample pattern repeats in, then laid on at full size following the edges. Red: the light let through; green, blue: depth */
const AO = { shrink: 2, samples: 8, strength: 2.6, power: 1.5 };
const _inv = new THREE.Matrix4();
class CornerPass extends Pass {
  constructor(camera) {
    super('CornerPass'); this.needsSwap = false; this.needsDepthTexture = true; this.cam = camera;
    const mk = () => new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.a = mk(); this.b = mk(); this.c = mk();      // b: the result, c: the one before
    this.keep = 0; this.was = new THREE.Matrix4(); this.vp = new THREE.Matrix4();
    this.U = { tDepth: { value: null }, tAO: { value: this.a.texture }, tWas: { value: this.c.texture }, uKeep: { value: 0 }, uBack: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector3() }, uRad: { value: 5 }, uPx: { value: new THREE.Vector2() } };
    const mat = f => new THREE.ShaderMaterial({ uniforms: this.U, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'precision highp sampler2D; varying vec2 vUv; uniform sampler2D tDepth, tAO, tWas; uniform float uKeep; uniform mat4 uBack; uniform vec3 uSize; uniform vec2 uPx; uniform float uRad;\n' + f });
    this.shade = mat(`
      vec3 at(vec2 uv) { return vec3((uv - 0.5) * uSize.xy, -textureLod(tDepth, uv, 0.0).r * uSize.z); }      // metres, seen from the camera
      void main() {
        vec3 P = at(vUv); float d = -P.z / uSize.z;
        if (d > 0.9999) { gl_FragColor = vec4(1.0); return; }
        vec3 l = P - at(vUv - vec2(uPx.x, 0.0)), r = at(vUv + vec2(uPx.x, 0.0)) - P, b = P - at(vUv - vec2(0.0, uPx.y)), t = at(vUv + vec2(0.0, uPx.y)) - P;
        vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        ivec2 c = ivec2(gl_FragCoord.xy) & 3; float turn = float((c.x * 5 + c.y * 7 + (c.x ^ c.y) * 2) & 15) / 16.0, sum = 0.0, px = uSize.x * uPx.x;
        for (int i = 0; i < ${AO.samples}; i++) {
          float q = (float(i) + turn) / ${AO.samples.toFixed(1)}, a = (float(i) * 2.399963 + turn * 6.2831853);
          vec3 v = at(vUv + vec2(cos(a), sin(a)) * max(uRad * q, px * 1.5) / uSize.xy) - P;
          float s = dot(v, v), f = max(1.0 - s / (uRad * uRad), 0.0);
          sum += f * f * max(dot(v, N) - 0.02 * uRad - 0.15 * px, 0.0) / sqrt(s + 1e-4);
        }
        float o = pow(clamp(1.0 - ${AO.strength.toFixed(2)} * sum / ${AO.samples.toFixed(1)}, 0.0, 1.0), ${AO.power.toFixed(2)});
        float e = d * 255.0; gl_FragColor = vec4(o, floor(e) / 255.0, fract(e), 1.0);
      }`);
    this.smooth_ = mat(`
      float far(vec4 k) { return (k.g * 255.0 + k.b) / 255.0; }
      void main() {
        vec4 m = textureLod(tAO, vUv, 0.0); float d = far(m), sum = 0.0, w = 0.0, k = uSize.z / (uSize.x * uPx.x * 3.0 + 0.25);
        for (int j = -2; j < 2; j++) for (int i = -2; i < 2; i++) {
          vec4 s = textureLod(tAO, vUv + (vec2(i, j) + 0.0) * uPx, 0.0); float g = max(1.0 - abs(far(s) - d) * k * 0.5, 0.001); sum += s.r * g; w += g;
        }
        float o = sum / w;
        if (uKeep > 0.0) {                                                    // things are fading in or out: ease from the last picture, taken from where this spot was then
          vec4 q = uBack * vec4(vec3(vUv, textureLod(tDepth, vUv, 0.0).r) * 2.0 - 1.0, 1.0); vec2 p = q.xy / q.w * 0.5 + 0.5;
          if (p.x > 0.0 && p.y > 0.0 && p.x < 1.0 && p.y < 1.0) o = mix(o, textureLod(tWas, p, 0.0).r, uKeep);
        }
        gl_FragColor = vec4(o, m.gba);
      }`);
    this.fullscreenMaterial = this.shade;
  }
  setDepthTexture(t) { this.U.tDepth.value = t; }
  setSize(w, h) { const a = Math.max(1, Math.ceil(w / AO.shrink)), b = Math.max(1, Math.ceil(h / AO.shrink)); this.a.setSize(a, b); this.b.setSize(a, b); this.c.setSize(a, b); this.keep = 0; this.U.uPx.value.set(1 / a, 1 / b); }
  render(renderer) {
    const P = this.cam.projectionMatrix.elements; this.U.uSize.value.set(2 / P[0], 2 / P[5], this.cam.far - this.cam.near);
    this.fullscreenMaterial = this.shade; renderer.setRenderTarget(this.a); renderer.render(this.scene, this.camera);
    this.vp.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse);
    this.U.uKeep.value = this.keep; this.U.uBack.value.copy(this.was).multiply(_inv.copy(this.vp).invert()); this.was.copy(this.vp);
    const old = this.c; this.c = this.b; this.b = old; this.U.tWas.value = this.c.texture; this.shown.value = this.b.texture;
    this.fullscreenMaterial = this.smooth_; renderer.setRenderTarget(this.b); renderer.render(this.scene, this.camera);
  }
}
class CornerEffect extends Effect {
  constructor(pass) {
    super('CornerEffect', `
      uniform sampler2D cornerTex; uniform vec3 cornerSize;
      // one pixel that is no number (a shader's slip) would be spread over the whole picture by the glow, and show as a black flash:
      // it takes the colour of its neighbours (and replaces the picture, SRC: mixed with it, it would still be no number). Told by its bits: a graphics driver may leave out isnan()
      bool sound(vec3 c) { return all(notEqual(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
      vec3 mended(vec2 uv) {
        ivec2 n = textureSize(inputBuffer, 0), p = ivec2(uv * vec2(n)); vec3 s = vec3(0.0); float k = 0.0;
        for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec3 c = texelFetch(inputBuffer, clamp(p + ivec2(i, j), ivec2(0), n - 1), 0).rgb; if (sound(c)) { s += c; k += 1.0; } }
        return k > 0.0 ? s / k : s;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec2 n = vec2(textureSize(cornerTex, 0)), p = uv * n - 0.5, f = fract(p); ivec2 b = ivec2(floor(p)), top = ivec2(n) - 1;
        float sum = 0.0, w = 0.0, k = cornerSize.z / (cornerSize.x / n.x * 1.5 + 0.2);
        for (int i = 0; i < 4; i++) {
          ivec2 o = ivec2(i & 1, i >> 1); vec4 s = texelFetch(cornerTex, clamp(b + o, ivec2(0), top), 0);
          vec2 g = mix(1.0 - f, f, vec2(o)); float e = (g.x * g.y + 0.01) / (1.0 + pow(abs((s.g * 255.0 + s.b) / 255.0 - depth) * k, 2.0) * 8.0); sum += s.r * e; w += e;
        }
        vec3 c = sound(inputColor.rgb) ? inputColor.rgb : mended(uv);
        outputColor = vec4(c * mix(vec3(0.0033, 0.004, 0.007), vec3(1.0), depth > 0.9999 ? 1.0 : sum / w), inputColor.a);
      }`, { blendFunction: BlendFunction.SRC, attributes: EffectAttribute.DEPTH, uniforms: new Map([['cornerTex', pass.shown = new THREE.Uniform(pass.b.texture)], ['cornerSize', pass.U.uSize]]) });
  }
}

/* ---------- the clouds, drawn at reduced resolution, laid over the scene (premultiplied) ---------- */
class CloudCompositeEffect extends Effect {
  constructor(tex) {
    super('CloudCompositeEffect', `
      uniform sampler2D cloudTex;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 p = 1.0 / vec2(textureSize(cloudTex, 0));                     // smoothed over its neighbours: hides the small picture's grain and steps
        vec4 c = (texture(cloudTex, uv + p * vec2(1.0, 0.4)) + texture(cloudTex, uv + p * vec2(-0.4, 1.0)) + texture(cloudTex, uv + p * vec2(-1.0, -0.4)) + texture(cloudTex, uv + p * vec2(0.4, -1.0))) * 0.25;
        outputColor = vec4(inputColor.rgb * (1.0 - c.a) + c.rgb, inputColor.a);
      }`, { uniforms: new Map([['cloudTex', new THREE.Uniform(tex)]]) });
  }
}

/* ---------- final grade: exposure, ACES filmic curve, vibrance, contrast, vignette, grain ---------- */
class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', `
      uniform float exposure;
      vec3 aces(vec3 x) {
        const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        x = A * x; vec3 a = x * (x + 0.0245786) - 0.000090537, b = x * (0.983729 * x + 0.4329510) + 0.238081;
        return clamp(B * (a / b), 0.0, 1.0);
      }
      float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb * exposure;
        float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= mix(vec3(0.94, 0.98, 1.06), vec3(1.03, 1.0, 0.96), smoothstep(0.05, 1.2, L));       // cool shadows, warm highlights
        float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / max(mx, 1e-4);
        c = max(mix(vec3(L), c, 1.1 + 0.3 * (1.0 - sat)), 0.0);                                    // vibrance
        c = aces(c);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.2);                                                   // a gentle S-curve
        vec2 cc = (uv - 0.5) * vec2(resolution.x / resolution.y, 1.0);
        c *= clamp(1.0 - 0.3 * pow(length(cc) / 0.9, 2.4), 0.0, 1.0);                               // vignette
        c += (h12(uv * resolution) - 0.5) * 0.012 * (1.0 - 0.6 * L);                                // static fine grain
        outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
      }`, { uniforms: new Map([['exposure', new THREE.Uniform(1)]]) });
  }
}

export const CINE_LAST = {};   // the live instance, for tuning from the browser console
export function createCinematic(renderer, scene, camera, controls, lights) {
  const { sun, hemi, amb } = lights;
  const params = { exposure: 2.5, skyLight: 2.2, night: { exposure: 1.5, bloom: 0.55, back: 0.22 } };
  let built = null, ready = false, failed = false, timeT = 0.4, moon = null;
  const W2E = new THREE.Matrix4(), E2W = new THREE.Matrix3(), sunE = new THREE.Vector3(), sunW = new THREE.Vector3();
  const keep = { near: camera.near, amb: amb.intensity, sky: hemi.color.clone(), ground: hemi.groundColor.clone(), clear: new THREE.Color(), clearA: 1 };
  const clearCol = new THREE.Color(), sky = new THREE.Color(), tint = new THREE.Color();

  {   // the map's frame on the globe: x east, y up, z south (three.js z = -map north)
    const p = new Geodetic(radians(SITE.lon), radians(SITE.lat), SITE.h).toECEF();
    const east = new THREE.Vector3(), north = new THREE.Vector3(), up = new THREE.Vector3();
    Ellipsoid.WGS84.getEastNorthUpVectors(p, east, north, up);
    W2E.makeBasis(east, up, north.clone().negate()).setPosition(p);
    E2W.setFromMatrix4(W2E).transpose();
  }

  function build() {
    CINE_U.uCN.value = cloudNoise(); clearMap();
    const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, stencilBuffer: true, multisampling: 0 });
    const corners = new CornerPass(camera);
    const ap = new AerialPerspectiveEffect(camera, { sky: false, sunLight: false, skyLight: false });
    if ('worldToECEFMatrix' in ap) ap.worldToECEFMatrix.copy(W2E);
    const shadowPass = cloudShadowPass();
    const cloudScene = new THREE.Scene(), clouds = cloudLayer();
    cloudScene.add(clouds);
    const cloudRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
    const cloudComp = new CloudCompositeEffect(cloudRT.texture);
    const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.25, intensity: 0.5, radius: 0.72 });
    const grade = new GradeEffect();
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(corners);
    composer.addPass(new EffectPass(camera, new CornerEffect(corners), ap, cloudComp));
    composer.addPass(new EffectPass(camera, bloom, grade));
    composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.HIGH })));

    const sunTk = new SunDirectionalLight(), probe = new SkyLightProbe();
    sunTk.worldToECEFMatrix.copy(W2E); probe.worldToECEFMatrix.copy(W2E);
    const gen = new PrecomputedTexturesGenerator(renderer);
    gen.update().then(() => {
      const t = gen.textures;
      Object.assign(ap, t);
      sunTk.transmittanceTexture = t.transmittanceTexture; probe.irradianceTexture = t.irradianceTexture;
      ready = true; setTime(timeT, moon);
    }).catch(e => { failed = true; console.error('[cinematic] atmosphere precompute failed', e); });
    built = { composer, corners, ap, clouds, cloudScene, cloudRT, shadowPass, bloom, grade, sunTk, probe };
  }

  // a time of day (0 = 7 am .. 1 = 7 am the next day) today in Singapore -> the real sun; its colour and the sky light from the atmosphere.
  // Called every frame while the day runs, so it allocates nothing
  const day0 = new Date(); day0.setUTCHours(0, 0, 0, 0);
  const date = new Date();
  function setTime(t, night = null) {         // night: null by day, or the light of the night (night.js): the moon and the glow of the city
    timeT = t; moon = night;
    if (!built || !ready || !on) return;       // (switched off while it was being made: the plain light stays)
    date.setTime(day0.getTime() + ((7 + 24 * t) - 8) * 3600000);      // SGT = UTC+8
    getSunDirectionECEF(date, sunE);
    sunW.copy(sunE).applyMatrix3(E2W).normalize();
    const { sunTk, probe, ap, clouds } = built;
    sunTk.sunDirection.copy(sunE); probe.sunDirection.copy(sunE); ap.sunDirection.copy(sunE);
    sunTk.update(); probe.update();
    sun.position.copy(sun.target.position).addScaledVector(sunW, 1500);    // the map keeps its shadow frustum centred where it was
    const up = THREE.MathUtils.smoothstep(sunW.y, -0.02, 0.06);              // fade the key light in and out at the horizon
    sun.color.copy(sunTk.color); sun.intensity = up;
    probe.intensity = params.skyLight; amb.intensity = 0; built.bloom.luminanceMaterial.threshold = 0.9;
    if (moon) { nightLight(); return; }
    // the atmosphere's sky light has no bounce from the ground: a little warm light from the paving, via the map's hemisphere light
    hemi.color.set(0x9aa6b4); hemi.groundColor.set(0xd9bf94); hemi.intensity = 0.55 * (0.35 + 0.65 * up);
    CINE_U.uCineSun.value.copy(sunW);
    const c0 = probe.sh.coefficients[0];
    sky.setRGB(c0.x, c0.y, c0.z).multiplyScalar(0.282 * 1.6 * params.skyLight * 1.3);
    CINE_U.uCineZen.value.copy(sky).multiply(tint.setRGB(0.75, 0.88, 1.15));
    CINE_U.uCineHor.value.copy(sky).lerp(tint.copy(sun.color).multiplyScalar(0.25), 0.35).multiplyScalar(1.25);
    CINE_U.uCineGnd.value.copy(sky).multiplyScalar(0.25);
    const cu = clouds.material.uniforms;
    cu.uSunCol.value.copy(sun.color).multiplyScalar(up * 1.1);
    cu.uSkyCol.value.copy(sky).multiplyScalar(0.45).add(tint.setRGB(0.02, 0.022, 0.026));
    // the background (past the map's edge): the horizon haze, in display colour, so it sits with the grade
    clearCol.copy(CINE_U.uCineHor.value).multiplyScalar(params.exposure * 0.85).convertLinearToSRGB();
    renderer.setClearColor(clearCol, 1);
    renderer.shadowMap.needsUpdate = true;
  }

  // after dark: the map's own night light (moon, sky, city glow) with the lamps and windows of night.js, through this mode's
  // corner shading, clouds, bloom and grade
  function nightLight() {
    const L = moon, { probe } = built, cu = built.clouds.material.uniforms, a = radians(L.az), e = radians(L.el);
    sunW.set(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a));
    sun.position.copy(sun.target.position).addScaledVector(sunW, 1500); sun.color.copy(L.sun); sun.intensity = L.sunI;
    probe.intensity = 0; amb.intensity = L.amb; hemi.color.copy(L.hemi); hemi.groundColor.copy(L.ground); hemi.intensity = L.hemiI;
    CINE_U.uCineSun.value.copy(sunW); CINE_U.uCineZen.value.copy(L.sky).multiplyScalar(0.7); CINE_U.uCineHor.value.copy(L.sky).multiplyScalar(1.6); CINE_U.uCineGnd.value.copy(L.sky).multiplyScalar(0.3);
    cu.uSunCol.value.copy(L.sun).multiplyScalar(0.16); cu.uSkyCol.value.setRGB(0.030, 0.036, 0.058);       // moonlit tops, the city's glow from below
    built.bloom.luminanceMaterial.threshold = params.night.bloom;
    renderer.setClearColor(clearCol.copy(L.sky).multiplyScalar(params.night.back), 1); renderer.shadowMap.needsUpdate = true;
  }

  let on = false;
  function enable(v) {
    if (v === on) return;
    on = v;
    if (v) {
      if (!built) build();
      keep.near = camera.near; keep.amb = amb.intensity; keep.sky.copy(hemi.color); keep.ground.copy(hemi.groundColor);
      renderer.getClearColor(keep.clear); keep.clearA = renderer.getClearAlpha();
      scene.add(built.probe); setTime(timeT, moon);
    } else {
      CINE_U.uCineOn.value = 0;
      if (built) scene.remove(built.probe);
      amb.intensity = keep.amb; hemi.color.copy(keep.sky); hemi.groundColor.copy(keep.ground);
      renderer.setClearColor(keep.clear, keep.clearA);
      camera.near = keep.near; camera.updateProjectionMatrix();
    }
  }

  const _sz = new THREE.Vector2(), _v = new THREE.Vector3(), _cc = new THREE.Color();
  let last = 0, cloudK = null, calm = 0;
  function render(now = 0, busy = false, inside = false) {        // busy: things on the map are fading in or out; inside: a building is open
    if (!built || failed) { renderer.render(scene, camera); return; }
    const { composer, corners, clouds, cloudScene, cloudRT, shadowPass, grade } = built;
    renderer.getSize(_sz);
    const pr = renderer.getPixelRatio();
    if (_sz.x * pr !== composer.inputBuffer.width || _sz.y * pr !== composer.inputBuffer.height) {
      composer.setSize(_sz.x, _sz.y, false);
    }
    const cw = Math.ceil(_sz.x * pr / CLOUDS.shrink), ch = Math.ceil(_sz.y * pr / CLOUDS.shrink);
    if (cloudRT.width !== cw || cloudRT.height !== ch) cloudRT.setSize(cw, ch);
    if (!ready) { renderer.render(scene, camera); return; }
    CINE_U.uCineOn.value = 1; CINE_U.uCineTime.value = now / 1000;

    // pull the near plane in to a low aerial height above the map (never into the map): the haze is of that distance
    const span = (camera.top - camera.bottom) / camera.zoom, target = controls.target;
    const dist = camera.position.distanceTo(target), polar = Math.min(Math.acos(THREE.MathUtils.clamp((camera.position.y - target.y) / dist, -1, 1)), 1.45);      // from the camera itself: the controls' own figure stands still during a flight
    const reach = span / 2 * Math.tan(polar) + 150;          // the nearest the map comes to the camera, along the view
    const D = Math.max(Math.max(span * 1.6, 800) / Math.max(Math.cos(polar), 0.3), reach + 80);   // above the cloud tops
    camera.near = Math.max(10, dist - D); camera.updateProjectionMatrix();

    // the cloud layer sits over the view (its noise is in world space, so moving the slab does not move the clouds)
    clouds.position.set(target.x, CINE_U.uCTop.value, target.z);
    const cu = clouds.material.uniforms;
    cu.uViewDir.value.copy(camera.getWorldDirection(_v)); cu.uOrtho.value = camera.isOrthographicCamera ? 1 : 0;
    // the clouds in front of the middle of the screen are where the line of sight crosses the cloud layer
    const hm = 0.5 * (CINE_U.uCBase.value + CINE_U.uCTop.value) - target.y, k = _v.y < -0.05 ? hm / _v.y : 0;
    cu.uHole.value.set(target.x + _v.x * k, target.z + _v.z * k, span * 0.9);
    // zoomed in you are below them: only their shadows. They come and go in their own time, however fast the view zooms
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60, want = inside ? 0 : THREE.MathUtils.smoothstep(span, 120, 240); last = now;
    cloudK = cloudK == null ? want : cloudK + THREE.MathUtils.clamp(want - cloudK, -dt / 0.5, dt / 2.2);
    cu.uFade.value = cloudK * cloudK * (3 - 2 * cloudK);
    calm = busy ? 0 : calm + dt; corners.keep = calm < 0.4 ? Math.exp(-dt / 0.09) : 0;
    corners.U.uRad.value = THREE.MathUtils.clamp(span * 0.016, 1.5, 9);
    grade.uniforms.get('exposure').value = moon ? params.night.exposure : params.exposure;
    // the clouds first, into their small target (transparent where there are none)
    renderer.getClearColor(_cc); const ca = renderer.getClearAlpha();
    CINE_U.uCShadowBox.value.set(target.x, target.z, THREE.MathUtils.clamp(span * 1.6, 400, 2500), 0);
    renderer.setRenderTarget(shadowPass.rt); renderer.render(shadowPass.scene, shadowPass.cam);
    renderer.setRenderTarget(cloudRT); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
    if (cu.uFade.value > 0.001) renderer.render(cloudScene, camera);
    renderer.setRenderTarget(null); renderer.setClearColor(_cc, ca);
    composer.render(dt);
  }

  return Object.assign(CINE_LAST, { render, setTime, enable, params, sun, hemi, amb, isReady: () => ready, isFailed: () => failed, getParts: () => built });
}
