// Depth of field (Settings > Camera): the edges of the map go softly out of focus, the campus never does.
// The blur belongs to the map, not to the camera: createDof gets the footprints to keep sharp, and the blur grows with the
// distance from the area they span (START to FULL metres outside it), so it is the same place from every angle and zoom.
// It works on the finished picture, so it is the same for the plain and the cinematic renderer and changes no colours:
//   1. copy the picture off the canvas,
//   2. draw the scene once more at half size for its depth only (with its own materials, so cut-away floors are right):
//      depth gives each pixel its place on the map,
//   3. blur at half size and lay the result over the sharp picture.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const START = 40, FULL = 150;      // the detailed models reach up to ~35 m past their map outlines (Admin's pool deck)
const COC = `
  uniform sampler2D tDepth, tZone; uniform mat4 uWorld; uniform vec4 uBox; uniform float uMax;
  float coc(vec2 uv, float d) {                        // blur radius (px) of what is seen at uv: looked up by its place on the map
    vec4 p = uWorld * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
    return uMax * texture2D(tZone, (vec2(p.x, -p.z) / p.w - uBox.xy) / uBox.zw).r;
  }`;

// how blurred each spot of the map is, 0..1, as a small texture over box = [x0, y0, x1, y1]
function zoneTexture(points, box) {
  const P = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => { const h = []; for (const p of list) { while (h.length > 1 && cross(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const H = [...half(P), ...half([...P].reverse())];     // convex hull, anticlockwise
  const N = 256, data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = box[0] + (i + 0.5) / N * (box[2] - box[0]), y = box[1] + (j + 0.5) / N * (box[3] - box[1]);
    let d = 1e9, inside = true;
    H.forEach((a, k) => {
      const b = H[(k + 1) % H.length], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey)));
      d = Math.min(d, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t)); if (cross(a, b, [x, y]) < 0) inside = false;
    });
    data.fill(inside ? 0 : Math.round(255 * THREE.MathUtils.smoothstep(d, START, FULL)), (j * N + i) * 4, (j * N + i) * 4 + 4);
  }
  const t = new THREE.DataTexture(data, N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function createDof(renderer, scene, camera, points, box) {
  const U = { tColor: { value: null }, tDepth: { value: null }, tBlur: { value: null }, uPx: { value: new THREE.Vector2() },
    tZone: { value: zoneTexture(points, box) }, uBox: { value: new THREE.Vector4(box[0], box[1], box[2] - box[0], box[3] - box[1]) },
    uWorld: { value: new THREE.Matrix4() }, uMax: { value: 1 } };
  const opts = { uniforms: U, vertexShader: VERT, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending };
  // golden-angle spiral; a sample counts if its own blur reaches this pixel, and never spreads over something sharper
  const blur = new THREE.ShaderMaterial({ ...opts, fragmentShader: `
    uniform sampler2D tColor; uniform vec2 uPx; varying vec2 vUv;
    ${COC}
    void main() {
      float r0 = coc(vUv, texture2D(tDepth, vUv).r), n = 1.0;
      vec3 c = texture2D(tColor, vUv).rgb; c *= c;
      if (r0 > 0.3) for (int i = 1; i < 64; i++) {
        float r = r0 * sqrt(float(i) / 64.0), a = float(i) * 2.39996323;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uPx;
        float m = smoothstep(r - 1.5, r + 0.5, coc(uv, texture2D(tDepth, uv).r) * 1.25);
        vec3 k = texture2D(tColor, uv).rgb;
        c += k * k * m; n += m;
      }
      gl_FragColor = vec4(sqrt(c / n), r0 / max(uMax, 0.001));
    }` });
  const comp = new THREE.ShaderMaterial({ ...opts, fragmentShader: `
    uniform sampler2D tColor, tBlur; uniform float uMax; varying vec2 vUv;
    void main() {
      vec4 b = texture2D(tBlur, vUv);
      gl_FragColor = vec4(mix(texture2D(tColor, vUv).rgb, b.rgb, smoothstep(0.4, 2.0, b.a * uMax)), 1.0);
    }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const depthRT = new THREE.WebGLRenderTarget(2, 2, { stencilBuffer: true, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', depthTexture: new THREE.DepthTexture(2, 2, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) });
  const blurRT = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, type: THREE.HalfFloatType });
  const size = new THREE.Vector2();
  let shot = null;

  return function render(amount, sameDepth, plain) {                       // amount 0..1; sameDepth: nothing has moved since the last call; plain: not the cinematic picture
    renderer.getDrawingBufferSize(size);
    const w = size.x, h = size.y, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    if (w < 2 || h < 2) return;
    if (!shot || shot.image.width !== w || shot.image.height !== h) {
      shot?.dispose(); shot = new THREE.FramebufferTexture(w, h); shot.minFilter = shot.magFilter = THREE.LinearFilter;
      depthRT.setSize(hw, hh); blurRT.setSize(hw, hh);
    }
    U.uWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    U.uMax.value = h * (0.004 + 0.016 * amount);                    // the widest blur, in pixels: 0.4 to 2 % of the view's height
    U.uPx.value.set(1 / w, 1 / h); U.tColor.value = shot; U.tDepth.value = depthRT.depthTexture; U.tBlur.value = blurRT.texture;

    renderer.setRenderTarget(null);
    renderer.copyFramebufferToTexture(shot);
    const auto = renderer.autoClear, mask = renderer.state.buffers.color; renderer.autoClear = true;
    if (!sameDepth) {
      depthRT.isXRRenderTarget = !!plain;                           // three.js then uses the very shaders it draws the canvas with, instead of building every one of them twice
      renderer.setRenderTarget(depthRT);
      mask.setMask(false); mask.setLocked(true);                    // depth only: no colour is written
      try { renderer.render(scene, camera); } finally { mask.setLocked(false); mask.setMask(true); }
    }
    quad.material = blur; renderer.setRenderTarget(blurRT); renderer.render(qs, qc);
    quad.material = comp; renderer.setRenderTarget(null); renderer.render(qs, qc);
    renderer.autoClear = auto;
  };
}
