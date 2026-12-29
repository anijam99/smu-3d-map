/* ---------- High detail (Settings > Light and effects > High detail) ----------
   Loaded the first time the mode is switched on; the map is the same as before without it. It works in every light: with or
   without cinematic mode, by day and by night. Everything here is made for this map (tools/hd_*.py) except eight surface
   pictures from Poly Haven (CC0).
     1 surfaces    each material gets relief, roughness, panel joints and highlights, laid on by place (no texture coordinates needed)
     2 ground      sharp edges at any zoom from hd/ground_sdf.png (tools/hd_ground.py), kerbs, yellow lines, lane dashes as shapes
     3 light       how much sky each place sees (hd/sky.bin, tools/hd_sky.py) shades the ambient light; sunlight thrown back by the
                   ground; shadows fitted to the view, so they sharpen as you come closer
     5 glass       a room behind each stretch of the campus's own windows: floor, desks, ceiling lights, blinds; the sky on the pane
     6 trees       sprays of leaves (hd/leaf.png) all over every crown, palms, grass on the lawn; they sway
     7 street      cars, taxis, vans and buses that keep to their lanes and stop at the lights, people on the footways, crossings,
                   signals, benches, a bus shelter, street names (hd/street.json, tools/hd_street.py); lamps on at night
     4 neighbours  the blocks round the campus: a kind of facade each, windows with rooms, lit at night; parapets, plant, tiled roofs
   A hook like cinehook.js sits on every lit material. uHd switches it: off, the picture is exactly the plain one. */
import * as THREE from './vendor/three.module.js';
import { CINE_U } from './cinehook.js';
import { NU } from './night.js';
import { blocks, squash, KEYS, roofOf } from './hd_blocks.js';

/* ---------- settings ---------- */
// the pictures in hd/surf_c.jpg and surf_n.jpg, top to bottom (tools/hd_textures.py)
const L = Object.fromEntries(['asphalt', 'pavement', 'pavers', 'grass', 'concrete', 'tile', 'plaster', 'roof', 'brick', 'timber', 'metal', 'tiles', 'granite', 'leaf'].map((k, i) => [k, i]));
// material name (its start, the first that fits) -> surface: [picture, metres a tile, relief, colour], [roughness, metal, panel width m, panel height m]
export const SURF = [
  [/^(leaf|hedge)/, ['leaf', 1.3, 1.1, 0.75], [0.62, 0, 0, 0]],
  [/^bark/, ['timber', 1.4, 0.8, 0.5], [0.9, 0, 0, 0]],
  [/^(lawn|bank|turf|grass|site_grass)/, ['grass', 2.6, 0.9, 0.85], [0.95, 0, 0, 0]],
  [/^(bands|stone|clad|cladpink)/, ['granite', 1.4, 0.7, 0.9], [0.5, 0, 1.2, 0.6]],
  [/^(brick|site_brick|white_roadwall)/, ['brick', 0.95, 0.8, 0.85], [0.85, 0, 0, 0]],
  [/^(timber|deck|slat|seat|board)/, ['timber', 1.25, 0.8, 0.75], [0.6, 0, 2.4, 0]],
  [/^terracotta/, ['tiles', 3.2, 0.9, 0.8], [0.72, 0, 0, 0]],
  [/^(alu|steel|fin|frame|grate|rim|white_panel|bronze|corten)/, ['metal', 2.4, 0.25, 0.7], [0.36, 0.55, 0, 0]],
  [/^(dark|belly|lamp|door|hazard)/, ['metal', 2.4, 0.3, 0.7], [0.45, 0.2, 0, 0]],
  [/^(roof)/, ['roof', 4, 1.2, 1.6], [0.88, 0, 3.6, 3.6]],
  [/^(asphalt|road|track|soil|mulch|wf_bed)/, ['asphalt', 5, 0.8, 0.7], [0.92, 0, 0, 0]],
  [/^(paving|site_paving|walkfloor|slab)/, ['pavement', 2.4, 1.2, 1.2], [0.75, 0, 0, 0]],
  [/^(plaza|path|tactile)/, ['granite', 1.4, 0.6, 0.8], [0.7, 0, 0, 0]],
  [/^(granite|ring_stone|tray_stone|wf_|coping|edge|plinth|site_plinth)/, ['granite', 1.2, 0.7, 1], [0.45, 0, 1.2, 0]],
  [/^(solar)/, ['granite', 1.2, 0, 0], [0.16, 0, 0, 0]],
  [/^(white|cream|beige|taupe|soffit)/, ['plaster', 5, 0.7, 0.3], [0.6, 0, 0, 0]],
  [/^(concrete|lining|bore)/, ['concrete', 3.2, 0.9, 1.1], [0.78, 0, 2.4, 1.2]],
];
const PLAIN = ['plaster', 5, 0.5, 0.25];
export const surfOf = name => { const s = SURF.find(([re]) => re.test(name)); const [a, b] = s ? [s[1], s[2]] : [PLAIN, [0.75, 0, 0, 0]]; return [new THREE.Vector4(L[a[0]], 1 / a[1], a[2], a[3]), new THREE.Vector4(...b)]; };

// cinematic mode's day light with high detail on. Pairs: sun high, sun low
const CINE_LIGHT = { plain: 2.5, exposure: [3.0, 3.3], sun: [1.3, 2.7], warm: [1, 0.60, 0.28], tint: [0.14, 0.8] };

/* ---------- shared uniforms ---------- */
export const HDU = {
  uHG: { value: null }, uHSky: { value: null }, uHSk0: { value: new THREE.Vector3() }, uHSk1: { value: new THREE.Vector3(1, 1, 1) }, uHAmb: { value: new THREE.Vector3(1.6, 0.4, 0.5) }, uHShR: { value: 1.5 }, uHd: { value: 0 }, uHC: { value: null }, uHN: { value: null }, uHTime: { value: 0 }, uHNb: { value: 1 }, uHLeaf: { value: null }, uHTree: { value: 1 }, uHBlade: { value: 0 },
  uHZen: { value: new THREE.Color(0.3, 0.45, 0.7) }, uHHor: { value: new THREE.Color(0.8, 0.85, 0.9) }, uHGnd: { value: new THREE.Color(0.25, 0.24, 0.22) },   // the sky things mirror
};

const PARS = `
  uniform float uHd, uHTime; uniform vec3 uHZen, uHHor, uHGnd; uniform highp sampler2DArray uHC, uHN;
  uniform highp sampler3D uHSky; uniform vec3 uHSk0, uHSk1, uHAmb; uniform float uHShR; float hOpen = 1.0;
  // how much sky a place sees, a step out from the face
  float hSeen(vec3 w, vec3 n) { vec3 p = w + n * 1.7; return textureLod(uHSky, (vec3(p.x, -p.z, p.y) - uHSk0) * uHSk1, 0.0).r; }
  vec3 hGlow = vec3(0.0); vec3 hT, hB, hTw, hBw, hF; vec2 hNr; float hRough, hMetal;
  float hH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float hV(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hH(i), hH(i + vec2(1, 0)), u.x), mix(hH(i + vec2(0, 1)), hH(i + vec2(1, 1)), u.x), u.y); }
  // the face's own axes, in the model (hT level along it, hB up it) and on the map (hTw, hBw); axis: the way a flat roof is laid out
  void hFrame(vec3 P, vec3 W, vec2 axis, vec2 rot) {
    vec3 n = cross(dFdx(P), dFdy(P)), w = cross(dFdx(W), dFdy(W)); n = normalize(n);
    if (dot(w, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) < 0.0) n = -n;
    float h = length(n.xz); hF = n;
    hT = h > 0.05 ? vec3(n.z, 0.0, -n.x) / h : vec3(axis.x, 0.0, -axis.y); hB = cross(n, hT);
    hTw = vec3(hT.x * rot.x + hT.z * rot.y, hT.y, hT.z * rot.x - hT.x * rot.y); hBw = vec3(hB.x * rot.x + hB.z * rot.y, hB.y, hB.z * rot.x - hB.x * rot.y);
  }
  float hLine(float x, float every, float w) {      // lines w wide every so many metres, fading rather than flickering when far
    float d = abs(fract(x / every + 0.5) - 0.5) * every, px = fwidth(x);
    return clamp((w + px * 0.5 - d) / max(px, 1e-4), 0.0, 1.0) * min(1.0, 2.0 * w / max(px, 1e-4)) ;
  }
  void hSurf(vec3 P, vec3 W, vec4 A, vec4 B, inout vec3 col) {
    vec3 px = dFdx(P), py = dFdy(P); vec2 at = vec2(dot(P, hT), dot(P, hB)), q = vec2(at.x, -at.y) * A.y;
    vec2 gx = vec2(dot(px, hT), -dot(px, hB)) * A.y, gy = vec2(dot(py, hT), -dot(py, hB)) * A.y;
    vec3 c = textureGrad(uHC, vec3(q, A.x), gx, gy).rgb, d = textureGrad(uHN, vec3(q, A.x), gx, gy).rgb;
    // the same picture again, larger and turned: breaks up the repeat
    vec3 c2 = textureGrad(uHC, vec3(q.yx * 0.23 + 0.37, A.x), gx.yx * 0.23, gy.yx * 0.23).rgb;
    float l2 = dot(c2, vec3(0.666));
    col *= mix(vec3(1.0), pow(c * 2.0, vec3(1.9)) * mix(1.0, l2 * l2, 0.5), A.w);
    hNr = (d.rg * 2.0 - 1.0) * A.z; hRough = clamp(B.x * (0.55 + 0.75 * d.b), 0.05, 1.0); hMetal = B.y;
    float wall = 1.0 - smoothstep(0.5, 0.9, abs(hF.y)), m = hV(W.xz * 0.11 + W.y * 0.07) * 0.6 + hV(W.xz * 0.6 + W.y * 0.5) * 0.4;
    col *= 0.93 + 0.14 * m;
    col *= 1.0 - wall * 0.12 * (1.0 - B.y) * smoothstep(0.45, 0.9, hV(vec2(at.x * 1.7, at.y * 0.09 + 3.0)) * 0.7 + 0.3 * hV(vec2(at.x * 6.0, at.y * 0.2)));      // rain streaks
    if (B.z > 0.0) {
      vec2 id = vec2(floor(at.x / B.z), B.w > 0.0 ? floor(at.y / B.w) : 0.0);
      float j = max(hLine(at.x, B.z, 0.012), B.w > 0.0 ? hLine(at.y, B.w, 0.012) : 0.0);
      col *= (0.95 + 0.1 * hH(id + 3.0)) * (1.0 - 0.55 * j); hRough = mix(hRough, 0.95, j);
    }
  }
  // a room behind a window: p on the pane from its lower left corner, S the room's width, height, depth, r the view into it (along, up, in).
  // day: its colours by the light from the window; lamp: with its own lights on
  void hRoom(vec2 p, vec3 S, vec3 r, float id, float fine, out vec3 day, out vec3 lamp) {
    r.z = max(r.z, 0.06); float tx = r.x > 0.0 ? (S.x - p.x) / r.x : p.x / max(-r.x, 1e-3), ty = r.y > 0.0 ? (S.y - p.y) / r.y : p.y / max(-r.y, 1e-3), tz = S.z / r.z, t = min(tx, min(ty, tz));
    vec3 q = vec3(p, 0.0) + r * t; float h1 = hH(vec2(id, 1.7)), h2 = hH(vec2(id, 8.3));
    vec3 wall = mix(vec3(0.78, 0.76, 0.71), mix(vec3(0.62, 0.70, 0.74), vec3(0.80, 0.70, 0.55), h2), step(0.6, h1)), c;
    if (t == ty) {
      if (r.y < 0.0) { c = mix(vec3(0.34, 0.36, 0.38), vec3(0.44, 0.31, 0.20), step(0.55, h2));                                  // floor, with desks and chairs
        vec2 g = vec2(q.x / 1.9, q.z / 1.7), gi = floor(g), f = fract(g); float k = hH(gi + id), d = step(0.3, k) * step(0.14, f.x) * step(f.x, 0.84) * step(0.2, f.y) * step(f.y, 0.62), ch = step(0.3, k) * step(length((f - vec2(0.5, 0.82)) * vec2(1.9, 1.7)), 0.24);
        c = mix(c, mix(vec3(0.74, 0.70, 0.62), vec3(0.42, 0.28, 0.17), step(0.7, k)), d * fine); c = mix(c, mix(vec3(0.08, 0.09, 0.11), vec3(0.45, 0.10, 0.08), step(0.85, k)), ch * fine); }
      else { c = vec3(0.80); float s = step(0.36, fract(q.x / 1.8)) * step(fract(q.x / 1.8), 0.64) * step(0.2, fract(q.z / 2.4)) * step(fract(q.z / 2.4), 0.8); c += s * fine * vec3(0.9); }
    } else if (t == tz) { c = wall; vec2 g = vec2(q.x / 0.9, q.y / 0.42), gi = floor(g); float sh = step(0.5, h2) * step(q.y, 2.0) * step(0.35, hH(vec2(gi.x, id))); c = mix(c, mix(vec3(0.22, 0.20, 0.18), vec3(0.62, 0.55, 0.46), hH(gi + id)) + 0.16 * (vec3(hH(gi + 3.0 + id), hH(gi + 6.0 + id), hH(gi + 9.0 + id)) - 0.5), sh * fine * step(0.12, fract(g.y))); }
    else c = wall * 0.86;
    c *= 0.72 + 0.28 * smoothstep(0.0, 0.5, min(min(q.y, S.y - q.y), min(q.x, S.x - q.x)) + (t == ty ? 0.5 : 0.0));                // corners
    day = c * (0.10 + 0.75 * exp(-q.z / 1.9)); lamp = c * (0.8 + 0.25 * q.y / S.y);
  }
  vec3 hSky(vec3 d, float rough) {
    vec3 sky = mix(uHHor, uHZen, pow(clamp(d.y, 0.0, 1.0), 0.5));
    return mix(uHGnd, sky, smoothstep(-0.12 - rough * 0.6, 0.06 + rough * 0.6, d.y));
  }
  vec3 hGgx(vec3 N, vec3 V, vec3 Ld, float r, vec3 F0) {
    vec3 H = normalize(V + Ld); float a = max(r * r, 0.004), nl = max(dot(N, Ld), 0.0), nv = max(dot(N, V), 0.02), nh = max(dot(N, H), 0.0); vec3 nx = dFdx(N), ny = dFdy(N); float a2 = min(1.0, a * a + min(1.5 * (dot(nx, nx) + dot(ny, ny)), 0.25)),      // where the surface turns within a pixel the glint is spread out: it would flare for one picture and be gone
       q = nh * nh * (a2 - 1.0) + 1.0;
    float D = a2 / (3.14159 * q * q), G = 0.5 / mix(2.0 * nl * nv, nl + nv, a);
    return (F0 + (1.0 - F0) * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * min(D * G, 6.0) * nl;
  }
`;
const WPOS = sh => {                      // place in the model (vNp) and on the map (vNw): night.js usually has them already
  if (sh.vertexShader.includes('vNw')) return;
  sh.vertexShader = 'varying vec3 vNp, vNw;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vNp = position;
    #ifdef USE_INSTANCING
      vNw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
    #else
      vNw = (modelMatrix * vec4(transformed, 1.0)).xyz;
    #endif`);
  sh.fragmentShader = 'varying vec3 vNp, vNw;\n' + sh.fragmentShader;
};
const after = (sh, chunk, code) => { sh.fragmentShader = sh.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`); };
const before = (sh, chunk, code) => { sh.fragmentShader = sh.fragmentShader.replace(`#include <${chunk}>`, `${code}\n#include <${chunk}>`); };

// the light part, the same for every kind: relief, then highlights and the mirrored sky (joinery: hNr, hRough, hMetal, hTw, hBw are set)
const SHADOW = `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  float hShadow(sampler2DShadow m, vec2 size, float k, float bias, float radius, vec4 c) {
    if (uHd < 0.5) return getShadow(m, size, k, bias, radius, c);
    c.xyz /= c.w; c.z += bias; if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
    vec2 r = max(uHShR, radius) / size; float s = 0.0;
    for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, d = sqrt((float(i) + 0.5) / 12.0); s += texture(m, vec3(c.xy + vec2(cos(a), sin(a)) * d * r, c.z)); }
    return mix(1.0, s / 12.0, k);
  }
  #endif`;
function lit(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', () => THREE.ShaderChunk.lights_fragment_begin).replace('getShadow( directionalShadowMap[ i ]', 'hShadow( directionalShadowMap[ i ]');
  after(sh, 'shadowmap_pars_fragment', SHADOW);
  // ambient: less in the hollows, a little less blue, and the sun thrown back up by the ground
  before(sh, 'aomap_fragment', `if (uHd > 0.5) {
    vec3 hN = normalize((vec4(normal, 0.0) * viewMatrix).xyz); hOpen = hSeen(vNw, hN);
    float k = mix(0.30, 1.0, hOpen); vec3 I = reflectedLight.indirectDiffuse; float l = dot(I, vec3(0.2126, 0.7152, 0.0722)), dl = max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.01);
    reflectedLight.indirectDiffuse = mix(I, diffuseColor.rgb / dl * l, uHAmb.y) * k * uHAmb.x;
    #if NUM_DIR_LIGHTS > 0
      float up = clamp((vec4(directionalLights[0].direction, 0.0) * viewMatrix).y, 0.0, 1.0);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * up * vec3(0.46, 0.42, 0.35) * uHAmb.z * (0.6 - 0.4 * hN.y) * hOpen;
    #endif
  }`);
  after(sh, 'normal_fragment_maps', 'if (uHd > 0.5) normal = normalize(normal + (viewMatrix * vec4(hTw * hNr.x + hBw * hNr.y, 0.0)).xyz);');
  before(sh, 'opaque_fragment', `
    #if NUM_DIR_LIGHTS > 0
    if (uHd > 0.5) {
      vec3 V = geometryViewDir, N = normal, F0 = mix(vec3(0.04), diffuseColor.rgb, hMetal); float nv = clamp(dot(N, V), 0.0, 1.0);
      vec3 Rw = normalize((vec4(reflect(-V, N), 0.0) * viewMatrix).xyz);
      outgoingLight *= 1.0 - 0.45 * hMetal;
      outgoingLight += hGgx(N, V, directLight.direction, hRough, F0) * directLight.color * 0.32;
      vec3 Fe = F0 + (max(vec3(1.0 - hRough), F0) - F0) * pow(1.0 - nv, 5.0);
      outgoingLight += hSky(Rw, hRough) * Fe * (1.0 - 0.5 * hRough) * mix(0.25, 1.0, hOpen) + hGlow;
      outgoingLight = min(outgoingLight, vec3(3.0));      // sunlit white is about 1: one far brighter pixel at the rim of a triangle would flare across the picture through the glow
    }
    #endif`);
}
const surfHook = (list, axis, rot) => sh => {
  WPOS(sh); const many = list.length > 1, n = 16, full = k => ({ value: Array.from({ length: n }, (_, i) => (list[i] || list[0])[k]) });
  Object.assign(sh.uniforms, HDU, many ? { hAA: full(0), hBB: full(1) } : { hA: { value: list[0][0] }, hB4: { value: list[0][1] } }, { hAx: { value: axis }, hRo: { value: rot } });
  sh.fragmentShader = PARS + (many ? `uniform vec4 hAA[${n}], hBB[${n}];` : 'uniform vec4 hA, hB4;') + 'uniform vec2 hAx, hRo;\n' + sh.fragmentShader;
  after(sh, 'color_fragment', `if (uHd > 0.5) { hFrame(vNp, vNw, hAx, hRo); hSurf(vNp, vNw, ${many ? 'hAA[vPart], hBB[vPart]' : 'hA, hB4'}, diffuseColor.rgb); }`);
  lit(sh);
};
/* ---------- ground ---------- */
const GROUND = { grid: -0.69 };           // the way the streets run (radians from east): paving is laid along it
const groundHook = tex => sh => {
  WPOS(sh); Object.assign(sh.uniforms, HDU, { hBox: { value: new THREE.Vector4(tex[0], tex[3], tex[2] - tex[0], tex[3] - tex[1]) } });
  sh.fragmentShader = PARS + `uniform sampler2D uHG; uniform vec4 hBox;
    void hLay(vec2 p, vec2 gx, vec2 gy, float layer, float size, float nk, float ck, float w, inout vec3 col, inout vec2 n, inout float r) {
      vec3 u = vec3(vec2(p.x, -p.y) / size, layer); gx = vec2(gx.x, -gx.y) / size; gy = vec2(gy.x, -gy.y) / size;
      vec3 c = textureGrad(uHC, u, gx, gy).rgb, d = textureGrad(uHN, u, gx, gy).rgb, c2 = textureGrad(uHC, vec3(u.yx * 0.19 + 0.3, layer), gx.yx * 0.19, gy.yx * 0.19).rgb; float l = dot(c2, vec3(0.666));
      col *= mix(vec3(1.0), pow(c * 2.0, vec3(1.9)) * mix(1.0, l * l, 0.6), ck * w); n += (d.rg * 2.0 - 1.0) * nk * w; r = mix(r, d.b, w);
    }
  ` + sh.fragmentShader;
  after(sh, 'color_fragment', `if (uHd > 0.5) {
    vec2 w = vNw.xz; vec4 g = texture2D(uHG, (w - vec2(hBox.x, -hBox.y)) / hBox.zw) ; vec3 e = (g.rgb * 255.0 - 128.0) / 16.0;      // metres inside: road, grass, paved
    float px = max(length(vec2(length(dFdx(w)), length(dFdy(w)))) * 0.7, 1e-3), ca = ${Math.cos(GROUND.grid).toFixed(5)}, sa = ${Math.sin(GROUND.grid).toFixed(5)};
    vec2 m = vec2(w.x * ca - w.y * sa, -w.x * sa - w.y * ca), gx = dFdx(m), gy = dFdy(m);
    hF = vec3(0, 1, 0); hTw = vec3(ca, 0.0, -sa); hBw = vec3(-sa, 0.0, -ca); hNr = vec2(0.0); hRough = 0.85; hMetal = 0.0;
    float road = clamp(0.5 + e.r / px, 0.0, 1.0), grass = clamp(0.5 + (e.g + (hV(w * 3.0) - 0.5) * 0.25) / px, 0.0, 1.0) * (1.0 - road), wet = step(max(e.r, max(e.g, e.b)), -0.3);
    float big = hV(w * 0.021) * 0.6 + hV(w * 0.083) * 0.4, mid = hV(w * 0.45);
    // paving: a pavement of slabs beside the road, larger pavers beyond, each block of the city its own shade
    float side = 1.0 - smoothstep(3.2 - px, 3.2 + px, -e.r), zone = hH(floor(m / 47.0) + 5.0);
    vec3 cp = mix(mix(vec3(0.56, 0.52, 0.45), vec3(0.60, 0.575, 0.53), zone), vec3(0.50, 0.485, 0.455), side) * (0.90 + 0.2 * big);
    if (road < 0.99 && grass < 0.99) {
      vec2 cell = floor(m / 1.2); float j = max(hLine(m.x, 1.2, 0.012), hLine(m.y, 1.2, 0.012)), band = max(hLine(m.x + 3.0, 9.6, 0.3), hLine(m.y + 3.0, 9.6, 0.3));
      cp *= mix((0.95 + 0.1 * hH(cell)) * (1.0 - 0.4 * j) * (1.0 - 0.16 * band), 1.0, side);
      hLay(m, gx, gy, ${L.pavement}.0, 2.4, 1.1, 1.0, side, cp, hNr, hRough); hLay(m, gx, gy, ${L.granite}.0, 1.6, 0.6, 0.8, 1.0 - side, cp, hNr, hRough);
      float kerb = clamp(0.5 + (e.r + 0.32) / px, 0.0, 1.0) * step(e.g, 1.5); cp = mix(cp, vec3(0.62, 0.61, 0.58) * (1.0 - 0.35 * hLine(m.x + m.y, 1.4, 0.015)), kerb);      // the kerb
      cp *= 1.0 - 0.25 * smoothstep(0.5, 0.0, e.g + 0.5) * step(-0.5, e.g);
    }
    vec3 cr = vec3(0.168, 0.170, 0.176) * (0.84 + 0.32 * big) * (0.93 + 0.14 * mid);
    if (road > 0.01) {
      vec2 n = vec2(0.0); hLay(m, gx, gy, ${L.asphalt}.0, 7.0, 0.8, 0.42, 1.0, cr, n, hRough); hNr = mix(hNr, n, road); hRough = mix(hRough, 0.8, road);
      vec2 pc = floor(m / vec2(7.0, 11.0)), pf = fract(m / vec2(7.0, 11.0)); float pa = step(0.86, hH(pc + 2.0)) * step(0.15, pf.x) * step(pf.x, 0.7) * step(0.2, pf.y) * step(pf.y, 0.6); cr *= 1.0 - 0.13 * pa;      // mended places
      cr *= 1.0 - 0.45 * smoothstep(0.45, 0.0, e.r);                                                                                    // the gutter
      float yl = clamp((0.05 + px * 0.5 - abs(e.r - 0.42)) / px, 0.0, 1.0) + clamp((0.05 + px * 0.5 - abs(e.r - 0.64)) / px, 0.0, 1.0);
      cr = mix(cr, vec3(0.62, 0.40, 0.06), clamp(yl, 0.0, 1.0) * min(1.0, 0.1 / px) * 0.8 * step(e.g, -1.0));                                // no-waiting lines along the kerb
    }
    vec3 cg = mix(vec3(0.120, 0.245, 0.052), vec3(0.205, 0.320, 0.090), big * 0.75 + mid * 0.25);
    if (grass > 0.01) { vec2 n = vec2(0.0); hLay(m, gx, gy, ${L.grass}.0, 2.6, 0.9, 1.0, 1.0, cg, n, hRough); hNr = mix(hNr, n, grass);
      cg *= 0.86 + 0.28 * hV(w * 9.0) * min(1.0, 0.25 / px); cg = mix(cg, vec3(0.23, 0.19, 0.12), 0.5 * smoothstep(0.7, 0.0, e.g) * hV(w * 1.3)); }
    vec3 hc = mix(mix(cp, cg, grass), cr, road); hc = mix(hc, vec3(0.05, 0.16, 0.20), wet); hRough = mix(hRough, 0.12, wet);
    diffuseColor.rgb = hc * diffuse; }`);
  lit(sh);
};
// the lane dashes: thin quads just over the road
function marks(list, hAt, mat) {
  const n = list.length / 4, P = new Float32Array(n * 12), I = new Uint32Array(n * 6), N = new Float32Array(n * 12), W = 0.11;
  for (let i = 0; i < n; i++) {
    const [x, y, hx, hy] = list.slice(i * 4, i * 4 + 4), l = Math.hypot(hx, hy), wx = -hy / l * W, wy = hx / l * W;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => { const px = x + hx * a + wx * b, py = y + hy * a + wy * b; P.set([px, hAt(px, py) + 0.05, -py], (i * 4 + k) * 3); N.set([0, 1, 0], (i * 4 + k) * 3); });
    I.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.raycast = () => {}; return m;
}
const glassHook = sh => {                 // panes: hardly rough at all, a little uneven from one to the next
  WPOS(sh); Object.assign(sh.uniforms, HDU); sh.fragmentShader = PARS + sh.fragmentShader;
  // by day, rooms behind it: night.js has told every pane its floor and its place along the wall (vNg), and by night draws them lit itself
  const rooms = !/varying vec4 vNg/.test(sh.fragmentShader) ? '' : `if (uHd > 0.5 && uLit < 0.99 && uGr.w < 0.5 && abs(hF.y) < 0.5 && vNg.z - vNg.y > 1.0) {
    float hgt = vNg.z - vNg.y, y0 = vNg.y, k = 0.0, fy = vNp.y; if (hgt > 6.0) { float c = max(1.0, floor(hgt / 4.2 + 0.5)), H = hgt / c; k = min(c - 1.0, floor((fy - y0) / H)); y0 += k * H; hgt = H; }
    vec3 rd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), nh = normalize(vec3(hF.x, 0.0, hF.z)), T = vec3(-nh.z, 0.0, nh.x); float pt = dot(vNw, T), sg = dFdx(vNg.x) * dFdx(pt) + dFdy(vNg.x) * dFdy(pt) < 0.0 ? -1.0 : 1.0;
    float u = vNg.x + vNg.w * 37.0, W = 6.0, id = floor(u / W), px = max(fwidth(vNg.x), fwidth(fy)), fine = 1.0 - smoothstep(0.12, 0.4, px), pane = floor(u / 1.5), h1 = hH(vec2(id, vNg.w * 113.0 + k)), h2 = hH(vec2(pane, vNg.w * 71.0 + k)); vec3 day, lamp;
    hRoom(vec2(u - id * W, fy - y0 + 0.75), vec3(W, hgt + 1.0, 5.5), vec3(dot(rd, T) * sg, rd.y, -dot(rd, nh)), h1 * 91.0 + vNg.w * 17.0, fine, day, lamp);
    float drop = h1 < 0.45 ? 0.0 : h2 < 0.5 ? 0.25 + 0.5 * h1 : 0.15 + 0.3 * h2, bl = smoothstep(-px, px, fy - (y0 + hgt * (1.0 - drop))) * 0.9; vec3 cloth = vec3(0.60, 0.59, 0.55) * (0.88 + 0.12 * mix(0.5, step(0.5, fract(fy / 0.13)), fine));
    float l = max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.02); vec3 tint = clamp(mix(vec3(1.0), diffuseColor.rgb / l, 0.30), 0.45, 1.3), room = mix(day * 1.1 + lamp * (h1 > 0.35 ? 0.34 : 0.10), cloth * 0.75, bl) * tint;
    diffuseColor.rgb = mix(diffuseColor.rgb, room * 0.85, 0.88 * (1.0 - uLit)); float mu = 1.0 - smoothstep(0.03, 0.035 + px, abs(fract(u / 1.5 + 0.5) - 0.5) * 1.5); diffuseColor.rgb *= 1.0 - 0.5 * mu * fine * (1.0 - uLit);
  }`;
  after(sh, 'color_fragment', 'if (uHd > 0.5) { hFrame(vNp, vNw, vec2(1, 0), vec2(1, 0)); vec2 at = vec2(dot(vNp, hT), dot(vNp, hB)), id = floor(at / vec2(1.5, 1.2)); hNr = (vec2(hH(id), hH(id + 9.0)) - 0.5) * 0.02; hRough = 0.07; hMetal = 0.0; }\n' + rooms);
  lit(sh);
};

/* ---------- the neighbours ---------- */
// aBld: a number of its own, its kind (KINDS), its foot and its full height (both before the height slider); aWal: metres along the wall, the wall's length
const facadeHook = own => sh => {          // own: the buildings of hd_blocks.js, which bring their colour along; a kind above 9 stands on something, so it has no ground floor
  WPOS(sh); Object.assign(sh.uniforms, HDU);
  sh.vertexShader = 'attribute vec4 aBld; attribute vec2 aWal; flat varying vec4 vBld; varying vec2 vWal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBld = aBld; vWal = aWal;');
  sh.fragmentShader = PARS + `flat varying vec4 vBld; varying vec2 vWal; uniform float uHNb;
    float hIn(vec2 p, vec2 a, vec2 b, vec2 w) { vec2 q = clamp((p - a) / w + 0.5, 0.0, 1.0) * clamp((b - p) / w + 0.5, 0.0, 1.0); return q.x * q.y; }
  ` + sh.fragmentShader;
  after(sh, 'color_fragment', `if (uHd > 0.5) {
    hFrame(vNw, vNw, vec2(1, 0), vec2(1, 0)); float s = vBld.x, H = vBld.w * ${own ? '1.0' : 'uHNb'}, y = (vNp.y - vBld.z) * ${own ? '1.0' : 'uHNb'}, L = max(vWal.y, 0.1), u = vWal.x; int kd = int(vBld.y + 0.5); bool up = kd > 9; if (up) kd -= 10;
    float s2 = fract(s * 7.31), s3 = fract(s * 13.7); vec2 w = max(vec2(fwidth(u), fwidth(y)), 1e-3);
    vec3 pal = kd == 3 ? mix(vec3(0.80, 0.77, 0.69), vec3(0.78, 0.66, 0.47), step(0.7, s2)) : kd == 4 ? 0.30 + 0.5 * vec3(hH(vec2(s, 1)), hH(vec2(s, 2)), hH(vec2(s, 3))) + vec3(0.10, 0.06, 0.0) : kd == 2 ? vec3(0.34, 0.37, 0.39) + 0.2 * s2 : mix(mix(vec3(0.70, 0.68, 0.63), vec3(0.56, 0.57, 0.57), s2), mix(vec3(0.62, 0.53, 0.42), vec3(0.76, 0.75, 0.72), s3), step(0.5, s3));
    ${own ? 'pal = diffuseColor.rgb;' : ''}
    float fh = kd == 3 ? 4.6 : kd == 2 ? 3.7 : 3.4, g = up || kd == 6 || kd == 7 ? 0.0 : min(kd == 4 ? 3.6 : 4.8, H * 0.55), cap = H > 7.0 ? 1.1 : 0.6, n = kd == 7 ? 1.0 : max(1.0, floor((H - g - cap) / fh + 0.5)), F = max((H - g - cap) / n, 0.5);
    float bw = kd == 0 ? 3.3 : kd == 1 ? 3.0 : kd == 2 ? 1.6 : kd == 3 ? 3.6 : kd == 4 ? 1.8 : kd == 7 ? 4.4 : 6.0, nb = max(1.0, floor(L / bw + 0.5)), B = L / nb, i = min(floor(u / B), nb - 1.0), x = u - i * B, k = floor((y - g) / F), v = y - g - k * F;
    bool shop = y < g, top = y > H - cap; vec2 a, b, room; float base = 0.0;
    if (shop) { float sb = kd == 3 ? B : kd == 4 ? L / max(1.0, floor(L / 5.0 + 0.5)) : L / max(1.0, floor(L / 5.4 + 0.5)); i = floor(u / sb); x = u - i * sb; v = y; k = -1.0; B = sb; F = g; a = vec2(kd == 3 ? 0.9 : 0.35, kd == 3 ? 0.4 : 0.12); b = vec2(sb - a.x, g - (kd == 5 ? 0.9 : 1.3)); }
    else if (kd == 0) { a = vec2(0.0, 1.0); b = vec2(B, F - 0.45); }
    else if (kd == 1) { a = vec2(B * 0.2, 0.55); b = vec2(B * 0.8, F - 0.6); }
    else if (kd == 2) { a = vec2(0.0, 0.0); b = vec2(B, F); }
    else if (kd == 3) { a = vec2(B * 0.31, 0.9); b = vec2(B * 0.69, F - 0.9); }
    else if (kd == 4) { a = vec2(B * 0.22, 0.6); b = vec2(B * 0.78, F - 0.6); }
    else if (kd == 7) { a = vec2(B * 0.5 - 0.75, 2.0); b = vec2(B * 0.5 + 0.75, max(2.5, F - 2.0)); }
    else { a = vec2(0.4, F * 0.3); b = vec2(B - 0.4, F * 0.72); if (hH(vec2(i, s + 4.0)) < 0.45) b = a; }
    bool bare = top || kd == 6 || L < 1.4 && kd != 2 && kd != 0; if (bare) { a = b = vec2(-9.0); }
    float win = hIn(vec2(x, v), a, b, w); vec2 sz = b - a;
    if ((kd == 3 || kd == 7) && !bare) { float r = sz.x * 0.5; vec2 c = vec2(x - (a.x + b.x) * 0.5, v - (b.y - 0.0)); win = max(win, clamp((r - length(c)) / w.x + 0.5, 0.0, 1.0) * step(0.0, c.y)); }      // round heads
    float far = smoothstep(0.35, 1.0, max(w.x / max(B, 0.1), w.y / F)), mean = bare ? 0.0 : clamp(sz.x * sz.y / (B * F), 0.0, 1.0);
    // the wall: its material, floor lines, a lighter head and foot
    vec3 c = pal; float layer = kd == 4 || kd == 3 || kd > 5 ? ${L.plaster}.0 : ${L.concrete}.0; vec4 A = vec4(layer, kd == 3 || kd == 4 ? 0.2 : 0.31, 0.6, 0.4), Q = vec4(0.8, 0.0, 0.0, 0.0); hSurf(vNw, vNw, A, Q, c); ${own ? 'c = mix(c, pal, 0.45);' : ''}
    float line = max(hLine(y - g, F, 0.05) * step(g - 0.2, y), top ? hLine(y - H + cap, 50.0, 0.09) : 0.0); c *= 1.0 - 0.35 * line * (1.0 - far);
    if (kd == 0 && !shop && !top) c *= 0.94 + 0.12 * step(0.5, fract(k * 0.5)); if (kd == 3) c = mix(c, ${own ? 'min(pal * 1.12, vec3(0.92))' : 'vec3(0.88, 0.86, 0.80)'}, clamp(hLine(y - g, F, 0.22) + (top ? 0.8 : 0.0), 0.0, 1.0) * 0.8);
    if (kd == 4 && !shop && !bare) { float sh = hIn(vec2(x, v), a - vec2(sz.x * 0.28, 0.0), b + vec2(sz.x * 0.28, 0.0), w) * (1.0 - win); c = mix(c, 0.12 + 0.45 * vec3(hH(vec2(s, 11)), hH(vec2(s, 12)), hH(vec2(s, 13))), sh * (1.0 - far)); }      // shutters
    if (shop && !bare) { float aw = hIn(vec2(x, v), vec2(0.1, b.y + 0.05), vec2(B - 0.1, b.y + 0.75), w) * step(0.35, hH(vec2(i, s))) * step(0.5, float(kd != 3)); c = mix(c, mix(vec3(0.12, 0.13, 0.15), 0.15 + 0.6 * vec3(hH(vec2(i, s + 1.0)), hH(vec2(i, s + 2.0)), hH(vec2(i, s + 3.0))), step(0.55, hH(vec2(i, s + 5.0)))), aw * (1.0 - far)); }      // shop signs
    c *= 1.0 + 0.10 * hIn(vec2(x, v), vec2(a.x - 0.1, a.y - 0.16), vec2(b.x + 0.1, a.y - 0.02), w) - 0.35 * hIn(vec2(x, v), vec2(a.x - 0.05, a.y - 0.3), vec2(b.x + 0.05, a.y - 0.16), w) * step(1.0, a.y + 0.5);      // the sill and its shade
    // the window: a room, blinds, frame, and the shade of its own depth
    vec3 rd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), day, lamp; float id = hH(vec2(i + 31.0 * k, s * 97.0) + floor(L * 3.0)), rw = kd == 2 ? 3.0 : 1.0;
    vec2 rp = kd == 2 ? vec2(mod(i, 3.0) * B + x, v) : vec2(x, v); if (kd == 2) id = hH(vec2(floor(i / 3.0) + 31.0 * k, s * 97.0) + floor(L * 3.0));
    hRoom(rp, vec3(B * rw, F - 0.05, shop ? 6.0 : 4.5), vec3(dot(rd, hTw), rd.y, -dot(rd, hF)), id * 91.0 + s, 1.0 - smoothstep(0.1, 0.35, w.x), day, lamp);
    float blind = kd == 2 || shop ? step(0.72, id) * 0.6 : id < 0.35 ? 0.0 : id * 0.9, bl = smoothstep(-w.y, w.y, v - (b.y - sz.y * blind)); vec3 cloth = mix(vec3(0.62, 0.60, 0.55), vec3(0.75, 0.74, 0.70), id) * (0.9 + 0.1 * step(0.5, fract(v / 0.12)));
    vec3 tint = kd == 2 ? ${own ? 'pal * 1.9 + 0.02' : 'mix(vec3(0.30, 0.42, 0.48), vec3(0.24, 0.36, 0.36), s2)'} : vec3(0.55, 0.62, 0.62); vec3 gl = mix(day * 0.85, cloth * 0.6, bl) * tint;
    float mx = kd == 2 ? min(x, B - x) : min(x - a.x, b.x - x), fr = 1.0 - smoothstep(0.045, 0.045 + w.x, mx); if (kd == 0 || kd == 1 || shop) fr = max(fr, 1.0 - smoothstep(0.03, 0.03 + w.x, abs(fract((x - a.x) / (sz.x / (shop ? 3.0 : 2.0)) + 0.5) - 0.5) * sz.x / (shop ? 3.0 : 2.0)));
    if (kd == 2) { float sp = step(v, 0.95); gl = mix(gl, tint * 0.35, sp * 0.8); fr = max(fr, max(hLine(v, 99.0, 0.05), hLine(v - 0.95, 99.0, 0.035))); }
    fr *= 1.0 - far; gl = mix(gl, kd == 2 ? vec3(0.42, 0.44, 0.45) : vec3(0.20, 0.21, 0.22), fr);
    gl *= 1.0 - (kd == 2 ? 0.0 : 0.6) * smoothstep(0.38, 0.0, b.y - v + (kd == 3 ? sz.x * 0.4 : 0.0)); float W1 = mix(win, mean, far);
    diffuseColor.rgb = mix(c, gl, W1) * mix(1.0, 0.96, W1); hRough = mix(hRough, 0.08, W1 * (1.0 - fr)); hNr = mix(hNr, (vec2(id, hH(vec2(id, 4.0))) - 0.5) * 0.03, W1); hMetal = 0.0;
    if (uLit > 0.0) { float o = nOn(id, shop ? 0.75 : kd == 2 ? 0.30 : 0.26, shop ? 0.3 : 0.5), wrm = hH(vec2(id, 6.0)); vec3 lc = mix(vec3(1.0, 0.66, 0.34), vec3(0.80, 0.90, 1.0), step(shop ? 0.45 : 0.62, wrm)) * (shop ? 0.85 : 0.5) * (0.6 + 0.7 * wrm);
      hGlow = mix(lamp, cloth * 0.9, bl) * lc * o * W1 * (1.0 - fr) * mix(1.0, 0.8, far); }
  }`);
  lit(sh);
};
const roofHook = sh => {                  // their roofs: bays of screed or clay tiles, in the colour each has on the satellite image (ROOFS in hd_blocks.js)
  WPOS(sh); Object.assign(sh.uniforms, HDU);
  sh.vertexShader = 'attribute vec4 aBld, aRoof; flat varying vec4 vBld, vRoof;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBld = aBld; vRoof = aRoof;');
  sh.fragmentShader = PARS + 'flat varying vec4 vBld, vRoof;\n' + sh.fragmentShader;
  after(sh, 'color_fragment', `if (uHd > 0.5) { hFrame(vNw, vNw, vec2(${Math.cos(GROUND.grid).toFixed(4)}, ${Math.sin(GROUND.grid).toFixed(4)}), vec2(1, 0)); float s = vBld.x; vec3 c = vRoof.rgb; bool clay = vRoof.a > 0.5;
    hSurf(vNw, vNw, clay ? vec4(${L.tiles}.0, 0.3125, 0.9, 0.8) : vec4(${L.roof}.0, 0.25, 1.0, 1.5), clay ? vec4(0.72, 0.0, 0.0, 0.0) : vec4(0.9, 0.0, 4.2, 4.2), c); c *= 0.88 + 0.24 * hV(vNw.xz * 0.09 + s * 40.0); diffuseColor.rgb = c; }`);
  lit(sh);
};
const HERITAGE = /Museum|Church|Cathedral|St Joseph|Synagogue|Carlo|Archdiocese|Substation|Calligraphy|Keramat|Centre 42|Canning|Theatre Practice|Registry|Singapore Art|Chijmes|Convent/i;
const area = f => { let a = 0; for (let i = 0, j = f.length - 1; i < f.length; j = i++) a += f[j][0] * f[i][1] - f[i][0] * f[j][1]; return a / 2; };
const inside = (x, y, f) => { let c = false; for (let i = 0, j = f.length - 1; i < f.length; j = i++) if ((f[i][1] > y) !== (f[j][1] > y) && x < (f[j][0] - f[i][0]) * (y - f[i][1]) / (f[j][1] - f[i][1]) + f[i][0]) c = !c; return c; };
const edge = (x, y, f) => { let d = 1e9; for (let i = 0, j = f.length - 1; i < f.length; j = i++) { const dx = f[i][0] - f[j][0], dy = f[i][1] - f[j][1], t = Math.max(0, Math.min(1, ((x - f[j][0]) * dx + (y - f[j][1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - f[j][0] - dx * t, y - f[j][1] - dy * t)); } return d; };
const rnd = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// a heap of boxes and faces in one geometry: position, normal, colour. Map axes: x east, y north, z up
class Heap {
  constructor() { this.P = []; this.N = []; this.C = []; }
  tri(a, b, c, k) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) { this.P.push(p[0], p[2], -p[1]); this.N.push(n[0] / l, n[2] / l, -n[1] / l); this.C.push(...k); } }
  quad(a, b, c, d, k) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  box(x, y, z, w, d, h, a, k, cap = k) {   // standing on z, turned a
    const c = Math.cos(a), s = Math.sin(a), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * w * c - j * d * s) / 2, y + (i * w * s + j * d * c) / 2]);
    for (let i = 0; i < 4; i++) { const [e, f] = [q[i], q[(i + 1) % 4]]; this.quad([...e, z], [...f, z], [...f, z + h], [...e, z + h], k); } this.quad(...q.map(p => [...p, z + h]), cap);
  }
  tube(x, y, z, r, h, k, n = 10) { const q = Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * 6.2832), y + r * Math.sin(i / n * 6.2832)]); for (let i = 0; i < n; i++) { const e = q[i], f = q[(i + 1) % n]; this.quad([...e, z], [...f, z], [...f, z + h], [...e, z + h], k); this.tri([x, y, z + h], [...e, z + h], [...f, z + h], k); } }
  geometry() { const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', this.P], ['normal', this.N], ['color', this.C]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); return g; }
}
function neighbours(ctxGroups, CAMPUS, M, mats, own) {
  const tops = [];
  const list = CAMPUS.filter(b => !b.id && b.n !== 'Innovation Bridge');
  for (const grp of ctxGroups) {
    const mesh = grp.children[0], P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, n = P.count; mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox;
    if (own.has(grp)) continue;             // it has its real shape (hd_blocks.js)
    const b = list.find(q => Math.abs(q.b - grp.userData.b0) < 1e-6 && Math.abs(Math.min(...q.f.map(p => p[0])) - bb.min.x) < 0.02 && Math.abs(Math.max(...q.f.map(p => p[1])) + bb.min.z) < 0.02) || list.find(q => Math.abs(Math.min(...q.f.map(p => p[0])) - bb.min.x) < 0.02 && Math.abs(Math.max(...q.f.map(p => p[1])) + bb.min.z) < 0.02); if (!b) continue;
    const f = b.f.slice(0, -1), A = Math.abs(area(f)), H = bb.max.y - bb.min.y, v = Math.sin(f[0][0] * 12.9 + f[0][1] * 78.2) * 43758.5, seed = v - Math.floor(v);
    // 0 bands of windows, 1 windows one by one, 2 glass wall, 3 old and plastered, 4 shophouse, 5 podium
    const kind = HERITAGE.test(b.n || '') ? 3 : H > 34 ? (seed < 0.4 ? 2 : seed < 0.7 ? 0 : 1) : H > 19 ? (seed < 0.25 ? 2 : seed < 0.6 ? 0 : 1) : A < 520 ? 4 : seed < 0.35 ? 5 : seed < 0.7 ? 0 : 1;
    const [clay, r0, r1, r2, wings] = roofOf(b) || [0, 0.40 + 0.1 * seed, 0.40 + 0.09 * seed, 0.39 + 0.07 * seed], roof = [r0, r1, r2];
    const B = new Float32Array(n * 4), W = new Float32Array(n * 2), Q = new Float32Array(n * 4); for (let i = 0; i < n; i++) { B.set([seed, kind, bb.min.y, H], i * 4); Q.set([...roof, clay], i * 4); }
    for (let i = 0; i + 5 < n; i += 6) {      // the walls come six corners at a time (ExtrudeGeometry); caps are left at nought
      if (Math.abs(N.getY(i)) > 0.5) { i -= 3; continue; }
      const tx = N.getZ(i), tz = -N.getX(i); let lo = 1e9, hi = -1e9; for (let k = 0; k < 6; k++) { const d = P.getX(i + k) * tx + P.getZ(i + k) * tz; lo = Math.min(lo, d); hi = Math.max(hi, d); }
      for (let k = 0; k < 6; k++) W.set([P.getX(i + k) * tx + P.getZ(i + k) * tz - lo, hi - lo], (i + k) * 2);
    }
    mesh.geometry.setAttribute('aBld', new THREE.BufferAttribute(B, 4)); mesh.geometry.setAttribute('aWal', new THREE.BufferAttribute(W, 2)); mesh.geometry.setAttribute('aRoof', new THREE.BufferAttribute(Q, 4));
    // what stands on the roof
    const h = new Heap(), tile = new Heap(), R = rnd(Math.floor(seed * 1e9)), ccw = area(f) > 0 ? f : [...f].reverse(); let li = 0, lb = 0, cx = 0, cy = 0;
    for (let i = 0; i < f.length; i++) { const p = f[i], q = f[(i + 1) % f.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > lb) { lb = l; li = Math.atan2(q[1] - p[1], q[0] - p[0]); } cx += p[0] / f.length; cy += p[1] / f.length; }
    const c = Math.cos(li), s = Math.sin(li), U = f.map(p => (p[0] - cx) * c + (p[1] - cy) * s), V = f.map(p => -(p[0] - cx) * s + (p[1] - cy) * c), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), at = (u, w) => [cx + u * c - w * s, cy + u * s + w * c];
    const wall = [0.62, 0.61, 0.58], pale = [0.75, 0.74, 0.71];
    // a hipped roof of clay tiles over a0..a1, b0..b1 (along and across the building; turn: the ridge goes across)
    const hipped = (a0, a1, b0, b1, turn, k, z = 0.05) => {
      const hw = (b1 - b0) / 2, bm = (b0 + b1) / 2, rise = Math.min(hw * 0.52, 5.5), G = (a, w, z) => [...(turn ? at(w, a) : at(a, w)), z], hip = Math.min(hw * 0.9, (a1 - a0) / 2 - 0.2), put = (...q) => { turn ? tile.quad(q[3], q[2], q[1], q[0], k) : tile.quad(...q, k); };
      const e = [G(a0, b0, z), G(a1, b0, z), G(a1, b1, z), G(a0, b1, z)], r0 = G(a0 + hip, bm, z + rise), r1 = G(a1 - hip, bm, z + rise);
      put(e[0], e[1], r1, r0); put(e[2], e[3], r0, r1); put(e[1], e[2], r1, r1); put(e[3], e[0], r0, r0);
    };
    const inWing = (x, y, r) => (wings || []).some(([X, Y, w, d]) => { const p = (x - X) * c + (y - Y) * s, q = -(x - X) * s + (y - Y) * c; return Math.abs(p) < w / 2 + r && Math.abs(q) < d / 2 + r; });
    for (const [X, Y, w, d, ...k] of wings || []) { const p = (X - cx) * c + (Y - cy) * s, q = -(X - cx) * s + (Y - cy) * c; hipped(p - w / 2, p + w / 2, q - d / 2, q + d / 2, false, k, 0.3); }
    if (clay && !(b.h || []).length && A / ((u1 - u0) * (v1 - v0)) > 0.84 && Math.min(u1 - u0, v1 - v0) > 4) {      // clay tiles on a plain rectangle: a hipped roof with eaves
      const o = 0.7; if (v1 - v0 > u1 - u0) hipped(v0 - o, v1 + o, u0 - o, u1 + o, true, roof); else hipped(u0 - o, u1 + o, v0 - o, v1 + o, false, roof);
    } else {
      const T = 0.28, PH = 0.9;               // the parapet: a low wall round the edge
      for (let i = 0; i < ccw.length; i++) {
        const p = ccw[i], q = ccw[(i + 1) % ccw.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.3) continue; const nx = -(q[1] - p[1]) / l * T, ny = (q[0] - p[0]) / l * T, a = [p[0] + nx, p[1] + ny], e = [q[0] + nx, q[1] + ny];
        h.quad([...p, 0], [...q, 0], [...q, PH], [...p, PH], wall); h.quad([...e, 0], [...a, 0], [...a, PH], [...e, PH], wall); h.quad([...p, PH], [...q, PH], [...e, PH], [...a, PH], pale);
      }
      const free = [], fits = (x, y, r) => !clay && !inWing(x, y, r) && inside(x, y, f) && edge(x, y, f) > r && !(b.h || []).some(q => inside(x, y, q) || edge(x, y, q) < r) && !free.some(([a, e, q]) => Math.hypot(a - x, e - y) < q + r), spot = (r, tries = 24) => { while (tries--) { const p = at(u0 + (u1 - u0) * R(), v0 + (v1 - v0) * R()); if (fits(...p, r)) { free.push([...p, r]); return p; } } return null; };
      if (A > 130) { const cores = Math.min(3, 1 + Math.floor(A / 900)); for (let i = 0; i < cores; i++) { const w = 4 + R() * 4, d = 3.4 + R() * 2.5, p = spot(Math.hypot(w, d) / 2 + 0.6); if (p) { const z = 2.6 + R() * 1.6; h.box(...p, 0, w, d, z, li, wall, pale); if (R() < 0.6) h.box(...at((p[0] - cx) * c + (p[1] - cy) * s + w * 0.2, -(p[0] - cx) * s + (p[1] - cy) * c), z, 1.6, 1.4, 1, li, [0.5, 0.51, 0.52]); } } }
      const rows = Math.min(6, Math.floor(A / 170));      // air conditioning: rows of units with their fans
      for (let i = 0; i < rows; i++) { const m = 2 + Math.floor(R() * 4), p = spot(m * 0.95 + 0.6, 14); if (!p) continue; const t = R() < 0.7 ? 0 : Math.PI / 2; for (let j = 0; j < m; j++) { const o = (j - (m - 1) / 2) * 1.75, x = p[0] + Math.cos(li + t) * o, y = p[1] + Math.sin(li + t) * o; h.box(x, y, 0.25, 1.35, 1.1, 1.25, li + t, [0.66, 0.67, 0.67], [0.55, 0.56, 0.56]); h.tube(x, y, 1.5, 0.42, 0.06, [0.10, 0.10, 0.11], 10); } }
      if (A > 300 && R() < 0.6) { const p = spot(2.2); if (p) for (const o of [-1.3, 1.3]) h.tube(p[0] + c * o, p[1] + s * o, 0.3, 1.1, 2.1, [0.62, 0.64, 0.65], 14); }
      if (A > 500 && R() < 0.5) { const m = 3 + Math.floor(R() * 5), p = spot(m * 1.1 + 1); if (p) for (let j = 0; j < m; j++) for (let q = 0; q < 2; q++) { const uu = (j - (m - 1) / 2) * 2.1, w = (q - 0.5) * 3.4, x = p[0] + c * uu - s * w, y = p[1] + s * uu + c * w; h.box(x, y, 0.35, 2, 3, 0.08, li, [0.02, 0.035, 0.08]); } }
      for (let i = 0, m = Math.min(8, A / 90); i < m; i++) { const p = spot(0.5, 6); if (p) h.box(...p, 0, 0.5, 0.5, 0.6 + R() * 0.6, li, [0.55, 0.55, 0.54]); }
    }
    for (const [H1, mt] of [[h, mats.top], [tile, mats.tile]]) { if (!H1.P.length) continue; const m = new THREE.Mesh(H1.geometry(), mt); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; m.userData.matName = mt.userData.name; m.userData.roofY = bb.max.y; m.visible = false; grp.add(m); tops.push(m); }
  }
  return tops;
}

/* ---------- trees ---------- */
// aLeaf: the way out from the crown at that place (its shade is that of a round crown, not of a flat card), and how far it sways
const leafHook = keep => sh => {
  WPOS(sh); Object.assign(sh.uniforms, HDU);
  sh.vertexShader = 'uniform float uHTime; attribute vec2 aSpray; varying vec2 vSpray;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vSpray = uv; { vec3 o = vec3(modelMatrix[3]);
    #ifdef USE_INSTANCING
      o += vec3(instanceMatrix[3]);
    #endif
    float ph = aSpray.x * 6.28 + dot(o.xz, vec2(0.21, 0.17)), gust = 0.5 + 0.5 * sin(uHTime * 0.45 + dot(o.xz, vec2(0.02, 0.013)));
    transformed += aSpray.y * (0.35 + 0.65 * gust) * vec3(sin(uHTime * 1.7 + ph), 0.4 * sin(uHTime * 2.3 + ph * 1.7), cos(uHTime * 1.4 + ph * 1.3)); }`);
  sh.fragmentShader = PARS + 'uniform sampler2D uHLeaf; uniform float uHTree; varying vec2 vSpray;\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', () => THREE.ShaderChunk.normal_fragment_begin.replace(/float faceDirection = .*;/, 'float faceDirection = 1.0;'));
  after(sh, 'color_fragment', `{ vec4 q = texture(uHLeaf, vSpray); vec2 tx = fwidth(vSpray) * 1024.0; float a = q.a * (1.0 + 0.22 * max(0.0, log2(max(tx.x, tx.y))));
    if (a < 0.5${keep ? '' : ' || uHTree < 0.999 && uHTree < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))'}) discard;
    diffuseColor.rgb *= mix(0.55, 1.35, q.r); hNr = vec2(0.0); hTw = hBw = vec3(0.0); hRough = 0.62; hMetal = 0.0; }`);
  lit(sh);
  // leaves let some sun through
  before(sh, 'opaque_fragment', `
    #if NUM_DIR_LIGHTS > 0
    if (uHd > 0.5) outgoingLight += diffuseColor.rgb * vec3(1.05, 1.2, 0.5) * directLight.color * RECIPROCAL_PI * 0.30 * max(0.0, 0.35 - dot(normal, directLight.direction));
    #endif`);
};
// crowns: the triangles of a foliage-kit mesh (flat faces, each in one colour) turned into sprays of leaves on its surface, and the
// mesh itself drawn in and darkened so it reads as the shade inside. tall: metres of height per metre of radius, for shapes made to a unit size
function leaves(geo, { size, tall = 1, unit = 1, fill = 1.2, seed = 1, max = 1e9, sheet = 0 }) {
  const P = geo.attributes.position, C = geo.attributes.color, n = P.count, R = rnd(seed), key = i => `${Math.round(P.getX(i) * 2e3 / unit)},${Math.round(P.getY(i) * 2e3 / unit)},${Math.round(P.getZ(i) * 2e3 / unit)}`;
  const leafy = new Uint8Array(n / 3), nor = new Map(), at = new Array(n), up = [], box = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3(), areas = new Float32Array(n / 3), V = (v, i) => v.set(P.getX(i), P.getY(i) * tall, P.getZ(i));
  const par = [], find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let t = 0; t < n; t += 3) {
    leafy[t / 3] = C.getY(t) > C.getX(t) * 1.04 ? 1 : 0; V(a, t); V(b, t + 1); V(c, t + 2); fn.crossVectors(b.sub(a), c.sub(a)); areas[t / 3] = fn.length() / 2;
    for (let k = 0; k < 3; k++) { const q = at[t + k] = key(t + k); if (!nor.has(q)) { nor.set(q, { v: new THREE.Vector3(), id: par.length }); par.push(par.length); } if (leafy[t / 3]) nor.get(q).v.add(fn); }
    if (leafy[t / 3]) { const i = find(nor.get(at[t]).id); par[find(nor.get(at[t + 1]).id)] = i; par[find(nor.get(at[t + 2]).id)] = i; }
  }
  // each lump's size and middle
  const lump = new Map(); for (let i = 0; i < n; i++) { if (!leafy[Math.floor(i / 3)]) continue; const r = find(nor.get(at[i]).id); if (!lump.has(r)) lump.set(r, new THREE.Box3()); lump.get(r).expandByPoint(V(a, i)); }
  const inner = geo.clone(), ip = inner.attributes.position, ic = inner.attributes.color;
  const out = { p: [], n: [], c: [], uv: [], s: [] }, u = new THREE.Vector3(), w = new THREE.Vector3(), m = new THREE.Vector3(), sn = new THREE.Vector3(), col = new THREE.Color(); let total = 0; const want = [];
  for (let t = 0; t < n; t += 3) { if (!leafy[t / 3]) { want.push(0); continue; } const L = lump.get(find(nor.get(at[t]).id)); const e = L.getSize(box), s = size(Math.min(e.x, e.z), e.y); const k = areas[t / 3] / (s * s) * fill; want.push(k); total += k; }
  const cut = Math.min(1, max / total);
  for (let t = 0; t < n; t += 3) {
    if (!leafy[t / 3]) continue; const L = lump.get(find(nor.get(at[t]).id)), e = L.getSize(box), s0 = size(Math.min(e.x, e.z), e.y) / Math.sqrt(cut); const ns = [0, 1, 2].map(k => nor.get(at[t + k]).v), mid = L.getCenter(m), low = L.min.y, hi = e.y;
    for (let k = 0; k < 3; k++) { sn.copy(ns[k]).normalize(); const i = t + k; ip.setXYZ(i, P.getX(i) - sn.x * s0 * 0.34, P.getY(i) - sn.y * s0 * 0.34 / tall, P.getZ(i) - sn.z * s0 * 0.34); ic.setXYZ(i, C.getX(i) * 0.5, C.getY(i) * 0.5, C.getZ(i) * 0.5); }
    let k = want[t / 3] * cut; k = Math.floor(k) + (R() < k % 1 ? 1 : 0); V(a, t); V(b, t + 1); V(c, t + 2);
    while (k-- > 0) {
      let r1 = R(), r2 = R(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } const r0 = 1 - r1 - r2, s = s0 * (0.8 + R() * 0.5);
      sn.copy(ns[0]).normalize().multiplyScalar(r0).addScaledVector(fn.copy(ns[1]).normalize(), r1).addScaledVector(fn.copy(ns[2]).normalize(), r2).normalize();
      const x = a.x * r0 + b.x * r1 + c.x * r2 + sn.x * s * (R() * 0.34 - 0.1), y = a.y * r0 + b.y * r1 + c.y * r2 + sn.y * s * (R() * 0.34 - 0.1), z = a.z * r0 + b.z * r1 + c.z * r2 + sn.z * s * (R() * 0.34 - 0.1);
      const face = fn.set(sn.x + (R() - 0.5) * 1.3, sn.y + (R() - 0.35) * 1.1, sn.z + (R() - 0.5) * 1.3).normalize(); u.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(face).normalize(); w.crossVectors(face, u);
      const round = new THREE.Vector3(x - mid.x, (y - mid.y) * 0.8 + hi * 0.12, z - mid.z).normalize().multiplyScalar(0.62).addScaledVector(sn, 0.5).addScaledVector(face, 0.25).normalize(); round.y *= tall; round.normalize();
      const shade = (0.74 + 0.42 * Math.min(1, Math.max(0, (y - low) / hi))) * (0.88 + R() * 0.26), warm = (R() - 0.5) * 0.12; col.setRGB(C.getX(t) * shade * (1 + warm), C.getY(t) * shade, C.getZ(t) * shade * (1 - warm));
      const cell = sheet === 2 ? 2 : R() < 0.5 ? 0 : 1, cu = (cell % 2) * 0.5, cv = cell < 2 ? 0 : 0.5, ph = R(), sw = Math.min(0.12, s * 0.055), base = out.p.length / 3;
      for (const [i, j] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        out.p.push(x + (u.x * i + w.x * j) * s, (y + (u.y * i + w.y * j) * s) / tall, z + (u.z * i + w.z * j) * s); out.n.push(round.x, round.y, round.z); out.c.push(col.r, col.g, col.b); out.uv.push(cu + (i + 0.5) * 0.5, cv + (j + 0.5) * 0.5); out.s.push(ph, sw);
      }
    }
  }
  return { cards: cardGeometry(out), inner };
}
function cardGeometry(o) { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', o.p, 3], ['normal', o.n, 3], ['color', o.c, 3], ['uv', o.uv, 2], ['aSpray', o.s, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
// a palm, made to the same unit size as the kit's shapes (radius 1, height 1; tall as above): ringed trunk and arching fronds
function palm(tall, seed) {
  const R = rnd(seed), T = new Heap(), o = { p: [], n: [], c: [], uv: [], s: [] }, H = 0.80, k0 = [0.36, 0.32, 0.27], k1 = [0.29, 0.26, 0.22], lean = 0.10, rad = f => 0.075 - 0.03 * f + 0.02 * Math.exp(-f * 14), at = f => lean * f * f;
  const seg = 14, m = 9; for (let i = 0; i < seg; i++) for (let j = 0; j < m; j++) { const f = i / seg, g = (i + 1) / seg, q = (j / m) * 6.2832, r = ((j + 1) / m) * 6.2832, pt = (a, e) => [at(e) + Math.cos(a) * rad(e), Math.sin(a) * rad(e), e * H]; T.quad(pt(q, f), pt(r, f), pt(r, g), pt(q, g), i % 2 ? k0 : k1); }
  const top = new THREE.Vector3(at(1), H * tall, 0), n = 19, L = 0.98, d = new THREE.Vector3(), sd = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const az = i * 2.39996, el = 1.25 - 1.45 * (i / n) + (R() - 0.5) * 0.15, w = 0.21, l = L * (0.85 + R() * 0.25), sp = 6, shade = 0.8 + 0.4 * (1 - i / n) * (0.8 + R() * 0.3), ph = R(); let p0 = top.clone(), e = el; sd.set(-Math.sin(az), 0, Math.cos(az));
    for (let j = 0; j < sp; j++) {
      d.set(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)); const p1 = p0.clone().addScaledVector(d, l / sp), nn = d.clone().cross(sd).multiplyScalar(-1); if (nn.y < 0) nn.negate(); e -= 0.24 + 0.06 * j;
      for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { const c = t ? p1 : p0, droop = w * 0.35; o.p.push(c.x + sd.x * s * w, (c.y - droop) / tall, c.z + sd.z * s * w); o.n.push(...nn.clone().multiplyScalar(0.6).addScaledVector(up, 0.5).addScaledVector(sd, s * 0.35).normalize().toArray()); o.c.push(0.15 * shade, 0.27 * shade, 0.06 * shade); o.uv.push(0.75 + s * 0.24, 1 - (j + t) / sp * 0.5); o.s.push(ph, 0.02 * (j + t) / sp); }
      p0 = p1;
    }
  }
  return { cards: cardGeometry(o), inner: T.geometry() };
}
// grass: small bunches of blades standing on the lawn's own triangles
function turf(meshes, every, seed = 5) {
  const R = rnd(seed), o = { p: [], n: [], c: [], uv: [], s: [] }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), x = new THREE.Vector3();
  for (const m of meshes) { m.updateWorldMatrix(true, false); const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count;
    for (let t = 0; t < n; t += 3) { [a, b, c].forEach((v, k) => v.fromBufferAttribute(P, I ? I.getX(t + k) : t + k).applyMatrix4(m.matrixWorld)); x.crossVectors(b.clone().sub(a), c.clone().sub(a)); const A = x.length() / 2; if (x.y < A * 1.7) continue;
      let k = A / every; k = Math.floor(k) + (R() < k % 1 ? 1 : 0); while (k-- > 0) { let r = R(), s = R(); if (r + s > 1) { r = 1 - r; s = 1 - s; } const q = a.clone().addScaledVector(b.clone().sub(a), r).addScaledVector(c.clone().sub(a), s), ph = R(), g = 0.8 + R() * 0.45, y = R() * 0.05;
        for (let i = 0; i < 4; i++) { const f = R() * 6.283, h = 0.10 + R() * 0.13, w = 0.022, ox = q.x + (R() - 0.5) * 0.22, oz = q.z + (R() - 0.5) * 0.22, dx = Math.cos(f), dz = Math.sin(f);
          for (const [e, u, sw] of [[-1, 0, 0], [1, 0, 0], [0, 1, 0.025]]) { o.p.push(ox + dx * w * e + dz * h * 0.35 * u, q.y + h * u - 0.01, oz + dz * w * e - dx * h * 0.35 * u); o.n.push(0, 1, 0); const l = g * (0.62 + 0.5 * u); o.c.push((0.24 + y) * l, 0.46 * l, 0.10 * l); o.uv.push(0.25, 0.75); o.s.push(ph, sw); } } } } }
  return o.p.length ? cardGeometry(o) : null;
}

/* ---------- street life ---------- */
// aMask: 0 the part's own colour, 1 the vehicle's paint (or a shirt), 2 trousers, 3 skin; aLamp: 1 head lamp, 2 tail lamp, 3 lit inside, 4 taxi sign
const streetHook = sh => {
  WPOS(sh); Object.assign(sh.uniforms, HDU);
  sh.vertexShader = 'uniform float uHTime; attribute vec2 aMask; attribute vec3 aTone; attribute vec4 aWho; attribute vec2 aLimb; varying vec4 vTone; varying float vLamp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float m = aMask.x; vTone = vec4(m > 2.5 ? mix(vec3(0.62, 0.40, 0.27), vec3(0.24, 0.13, 0.08), aWho.w) : m > 1.5 ? mix(vec3(0.03, 0.035, 0.06), vec3(0.30, 0.27, 0.22), aWho.z) : aTone, m > 0.5 ? 1.0 : 0.0); vLamp = aMask.y;
      if (aLimb.x != 0.0) transformed.x += aLimb.x * aWho.y * sin(uHTime * 6.5 + aWho.x * 6.28) * 0.42 * (aLimb.y - position.y); }`);
  sh.fragmentShader = PARS + 'uniform float uHTree; varying vec4 vTone; varying float vLamp;\n' + sh.fragmentShader;
  after(sh, 'color_fragment', `if (uHTree < 0.999 && uHTree < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
    diffuseColor.rgb = mix(diffuseColor.rgb, vTone.rgb, vTone.a); hNr = vec2(0.0); hTw = hBw = vec3(0.0); hMetal = 0.0; hRough = vLamp < -0.5 ? 0.05 : vTone.a > 0.5 && vLamp > -0.25 ? 0.24 : 0.7; if (vLamp < -1.5) hRough = 0.85;
    if (vLamp > 0.5) { float o = uLit; hGlow = vLamp < 1.5 ? vec3(1.0, 0.93, 0.8) * 2.2 * o : vLamp < 2.5 ? vec3(1.0, 0.05, 0.03) * 1.1 * o : vLamp < 3.5 ? vec3(0.95, 0.9, 0.75) * 0.75 * o : vec3(0.2, 1.0, 0.35) * 0.8 * o; }`);
  lit(sh);
};
class Body extends Heap {                 // a Heap whose corners also carry mask, lamp and limb
  constructor() { super(); this.M = []; this.L = []; this.set(0, 0); this.limb = [0, 0]; }
  set(m, l) { this.m = [m, l]; return this; }
  tri(a, b, c, k) { super.tri(a, b, c, k); for (let i = 0; i < 3; i++) { this.M.push(...this.m); this.L.push(...this.limb); } }
  geometry() { const g = super.geometry(); g.setAttribute('aMask', new THREE.Float32BufferAttribute(this.M, 2)); g.setAttribute('aLimb', new THREE.Float32BufferAttribute(this.L, 2)); return g; }
  // rings of [x, half width, bottom, top, half width at the top], joined front to back and closed at both ends
  loft(R, side, top = side, ends = side) {
    const q = r => [[r[0], -r[1], r[2]], [r[0], -r[1], r[2] + (r[3] - r[2]) * 0.55], [r[0], -r[4], r[3]], [r[0], r[4], r[3]], [r[0], r[1], r[2] + (r[3] - r[2]) * 0.55], [r[0], r[1], r[2]]];
    for (let i = 0; i + 1 < R.length; i++) { const a = q(R[i]), b = q(R[i + 1]); for (let k = 0; k < 5; k++) this.quad(a[k + 1], a[k], b[k], b[k + 1], k === 2 ? top : side); }
    for (const [r, f] of [[R[0], 0], [R[R.length - 1], 1]]) { const p = q(r); for (let k = 1; k < 5; k++) f ? this.tri(p[0], p[k], p[k + 1] || p[0], ends) : this.tri(p[0], p[k + 1] || p[0], p[k], ends); }
  }
  wheel(x, y, r, w) { const n = 14, k = [0.03, 0.03, 0.035], h = [0.42, 0.43, 0.45], s = Math.sign(y), P = (a, q, e) => [x + Math.cos(a) * q, y + e, r + Math.sin(a) * q]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; this.quad(P(a, r, -w / 2), P(a, r, w / 2), P(b, r, w / 2), P(b, r, -w / 2), k); const e = s * w / 2; for (const [q0, q1, c] of [[r, r * 0.64, k], [r * 0.64, 0, h]]) s > 0 ? this.quad(P(b, q0, e), P(a, q0, e), P(a, q1, e), P(b, q1, e), c) : this.quad(P(a, q0, e), P(b, q0, e), P(b, q1, e), P(a, q1, e), c); } }
}
const GLS = [0.035, 0.05, 0.06], BLK = [0.035, 0.035, 0.04], LMP = [0.85, 0.86, 0.85], RED = [0.45, 0.02, 0.02];
function car(kind) {
  const b = new Body(), P = [1, 1, 1], V = kind === 'van', L = V ? 4.7 : kind === 'suv' ? 4.5 : 4.4, W = V ? 0.88 : 0.90, h = L / 2, up = V ? 1.95 : kind === 'suv' ? 1.68 : 1.44, belt = V ? 1.15 : kind === 'suv' ? 1.02 : 0.90;
  b.set(1, 0); b.loft([[-h, W * 0.82, 0.38, belt * 0.92, W * 0.76], [-h + 0.12, W * 0.95, 0.26, belt * 0.98, W * 0.84], [-h * 0.55, W, 0.22, belt, W * 0.9], [h * 0.3, W, 0.22, belt, W * 0.9], [h * 0.62, W, 0.22, belt * 0.93, W * 0.86], [h - 0.18, W * 0.94, 0.26, belt * 0.80, W * 0.78], [h, W * 0.80, 0.36, belt * 0.66, W * 0.70]], P);
  const x0 = V ? -h + 0.06 : kind === 'suv' ? -h + 0.12 : -h * 0.74, x1 = -h * (V ? 0.92 : kind === 'suv' ? 0.80 : 0.40), x2 = V ? h * 0.42 : h * 0.12, x3 = V ? h * 0.72 : h * 0.52;
  b.set(0, -1); b.loft([[x0, W * 0.88, belt - 0.03, belt, W * 0.86], [x1, W * 0.87, belt - 0.03, up - 0.05, W * 0.70], [x2, W * 0.87, belt - 0.03, up - 0.05, W * 0.70], [x3, W * 0.86, belt - 0.05, belt - 0.02, W * 0.84]], GLS);
  b.set(1, 0); b.loft([[x1 - 0.05, W * 0.70, up - 0.09, up - 0.02, W * 0.62], [(x1 + x2) / 2, W * 0.73, up - 0.09, up, W * 0.66], [x2 + 0.06, W * 0.70, up - 0.09, up - 0.02, W * 0.62]], P);
  for (const y of [-1, 1]) for (const x of V ? [x1 + 0.9, x2 - 0.05] : [(x1 + x2) / 2 - 0.05, x1 + 0.02, x2 + 0.02]) b.quad(...(y > 0 ? [[x + 0.05, y * W * 0.885, belt - 0.02], [x - 0.05, y * W * 0.885, belt - 0.02], [x - 0.05, y * W * 0.715, up - 0.06], [x + 0.05, y * W * 0.715, up - 0.06]] : [[x - 0.05, y * W * 0.885, belt - 0.02], [x + 0.05, y * W * 0.885, belt - 0.02], [x + 0.05, y * W * 0.715, up - 0.06], [x - 0.05, y * W * 0.715, up - 0.06]]), P);      // pillars
  for (const y of [-1, 1]) { b.set(1, 0); b.box(x3 - 0.28, y * (W + 0.07), belt, 0.16, 0.16, 0.13, 0, P); b.set(0, 1); b.box(h - 0.13, y * W * 0.62, belt * 0.62, 0.24, 0.34, 0.13, 0, LMP); b.set(0, 2); b.box(-h + 0.08, y * W * 0.66, belt * 0.72, 0.18, 0.34, 0.15, 0, RED); b.set(0, -2); for (const x of [-h * 0.60, h * 0.62]) b.wheel(x, y * (W - 0.09), 0.33, 0.22); }
  b.set(0, -2); b.box(h - 0.02, 0, 0.36, 0.08, W * 1.1, 0.16, 0, BLK); b.box(0, 0, 0.16, L * 0.9, W * 1.7, 0.1, 0, BLK);
  if (kind === 'taxi') { b.set(0, 4); b.box(-0.1, 0, up - 0.02, 0.22, 0.62, 0.16, 0, [0.9, 0.9, 0.85]); }
  return b.geometry();
}
function bus() {                          // a double-decker, 12 m
  const b = new Body(), P = [1, 1, 1], h = 6, W = 1.25, H = 4.35; b.set(1, 0);
  b.loft([[-h, W * 0.96, 0.38, H - 0.12, W * 0.9], [-h + 0.15, W, 0.30, H, W * 0.94], [h - 0.55, W, 0.30, H, W * 0.94], [h - 0.12, W * 0.97, 0.34, H - 0.08, W * 0.9], [h, W * 0.9, 0.42, H - 0.45, W * 0.84]], P);
  const pane = (x0, x1, z0, z1, l = 3) => { b.set(0, l); for (const y of [-1, 1]) { const e = y * (W + 0.012), k = GLS; y > 0 ? b.quad([x1, e, z0], [x0, e, z0], [x0, e, z1], [x1, e, z1], k) : b.quad([x0, e, z0], [x1, e, z0], [x1, e, z1], [x0, e, z1], k); } };
  for (let i = 0; i < 8; i++) { const x = -h + 0.45 + i * 1.38; pane(x, x + 1.27, 2.62, 3.55); if (i < 7) pane(x, x + 1.27, 1.15, 2.0); } pane(h - 0.95, h - 0.2, 0.5, 2.05);
  b.set(0, 3); b.quad([h + 0.012, -W * 0.86, 1.0], [h + 0.012, W * 0.86, 1.0], [h + 0.012, W * 0.84, 2.05], [h + 0.012, -W * 0.84, 2.05], GLS); b.quad([h + 0.012, -W * 0.84, 2.6], [h + 0.012, W * 0.84, 2.6], [h + 0.012, W * 0.8, 3.7], [h + 0.012, -W * 0.8, 3.7], GLS); b.quad([-h - 0.012, W * 0.8, 2.6], [-h - 0.012, -W * 0.8, 2.6], [-h - 0.012, -W * 0.8, 3.4], [-h - 0.012, W * 0.8, 3.4], GLS);
  b.set(0, 4); b.quad([h + 0.02, -0.8, 2.16], [h + 0.02, 0.8, 2.16], [h + 0.02, 0.8, 2.46], [h + 0.02, -0.8, 2.46], [0.9, 0.6, 0.1]);
  for (const y of [-1, 1]) { b.set(0, 1); b.box(h - 0.02, y * 0.92, 0.62, 0.1, 0.36, 0.2, 0, LMP); b.set(0, 2); b.box(-h, y * 1.0, 0.9, 0.1, 0.22, 0.5, 0, RED); b.set(0, -2); for (const x of [-3.4, 3.3]) b.wheel(x, y * (W - 0.12), 0.48, 0.28); b.box(h + 0.1, y * (W + 0.14), 1.9, 0.12, 0.12, 0.42, 0, BLK); }
  b.set(0, -2); b.box(0, 0, 0.24, 11.4, 2.3, 0.1, 0, BLK); for (const x of [-3.6, 1.5]) b.box(x, 0, H, 2.2, 1.5, 0.16, 0, [0.8, 0.8, 0.8]); return b.geometry();
}
function person(extra) {
  const b = new Body(), w = [1, 1, 1], ring = (x, y, z, r, q, h, k, n = 7, kx = 1) => { const p = (a, e, s) => [x + Math.cos(a) * e * kx, y + Math.sin(a) * e, s]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, c = (i + 1) / n * 6.2832; b.quad(p(a, r, z), p(c, r, z), p(c, q, z + h), p(a, q, z + h), k); b.tri([x, y, z + h], p(a, q, z + h), p(c, q, z + h), k); } };
  for (const s of [-1, 1]) { b.limb = [s, 0.86]; b.set(2, -2); ring(0, s * 0.09, 0.07, 0.055, 0.085, 0.8, w); b.set(0, -2); b.box(0.04, s * 0.09, 0, 0.26, 0.1, 0.09, 0, [0.08, 0.08, 0.09]); b.limb = [-s * 0.75, 1.38]; b.set(3, -2); ring(0.02, s * 0.235, 0.78, 0.035, 0.045, 0.34, w, 5); b.set(1, -2); ring(0, s * 0.225, 1.1, 0.05, 0.06, 0.3, w, 5); }
  b.limb = [0, 0]; b.set(1, -2); ring(0, 0, 0.84, 0.16, 0.19, 0.42, w, 8, 0.68); ring(0, 0, 1.26, 0.19, 0.08, 0.16, w, 8, 0.7); b.set(3, -2); ring(0, 0, 1.40, 0.055, 0.055, 0.08, w, 6); ring(0, 0, 1.46, 0.07, 0.105, 0.09, w, 8); ring(0, 0, 1.55, 0.105, 0.09, 0.1, w, 8);
  b.set(0, -2); ring(-0.015, 0, 1.57, 0.114, 0.075, 0.15, [0.025, 0.02, 0.018], 8); if (extra === 'bag') b.box(-0.2, 0, 0.95, 0.15, 0.3, 0.42, 0, [0.09, 0.11, 0.16]);
  if (extra === 'umbrella') { b.box(0.14, 0.12, 1.1, 0.025, 0.025, 0.98, 0, [0.3, 0.3, 0.3]); b.set(1, -2); const n = 8; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, c = (i + 1) / n * 6.2832; b.tri([0.14, 0.12, 2.2], [0.14 + Math.cos(a) * 0.55, 0.12 + Math.sin(a) * 0.55, 1.98], [0.14 + Math.cos(c) * 0.55, 0.12 + Math.sin(c) * 0.55, 1.98], w); } }
  return b.geometry();
}
const flat = (w, l, x) => { const g = new THREE.PlaneGeometry(l, w); g.rotateX(-Math.PI / 2); g.translate(x, 0, 0); return g; };
function glowPlane(kind) {                // unlit planes under things: 'shade' darkens the road below a car, 'beam' is what its head lamps light
  const m = new THREE.MeshBasicMaterial({ color: kind === 'beam' ? 0xffe2b0 : 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, blending: kind === 'beam' ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uHTree: HDU.uHTree, uLit: NU.uLit }); sh.vertexShader = 'varying vec2 vQ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vQ = uv * 2.0 - 1.0;');
    sh.fragmentShader = 'uniform float uHTree, uLit; varying vec2 vQ;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', kind === 'beam' ? 'float bx = vQ.x * 0.5 + 0.5; diffuseColor.a = 0.42 * uLit * uHTree * smoothstep(0.0, 0.12, bx) * pow(1.0 - bx, 1.6) * smoothstep(1.0, 0.1, abs(vQ.y) / (0.35 + 0.65 * bx));\n#include <opaque_fragment>' : 'vec2 e = smoothstep(vec2(1.0), vec2(0.62, 0.45), abs(vQ)); diffuseColor.a = e.x * e.y * mix(0.62, 0.35, uLit) * uHTree;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'hd' + kind; return m;
}
const CYCLE = 34, green = (t, j, ph) => { const c = (t + j * 9.7) % CYCLE; return ph ? c > 18 && c < 30 : c < 14; };
function street(D, { scene, hAt, put, ground, near }) {
  const R = rnd(99), mt = new THREE.MeshLambertMaterial({ vertexColors: true }); mt.userData.street = true; const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), all = [];
  const unlit = m => { m.userData.twin = true; m.raycast = () => {}; m.frustumCulled = false; put(m); all.push(m); return m; };
  const crowd = (geo, n, tone, who) => { geo.setAttribute('aTone', new THREE.InstancedBufferAttribute(new Float32Array(tone.flat()), 3)); geo.setAttribute('aWho', new THREE.InstancedBufferAttribute(new Float32Array(who.flat()), 4)); const im = new THREE.InstancedMesh(geo, mt, n); im.frustumCulled = false; im.receiveShadow = true; im.raycast = () => {}; im.userData.hd = true; put(im); all.push(im); return im; };
  // lanes with their heights
  const lanes = D.lanes.map((l, i) => { const n = l.length / 2, p = new Float32Array(n * 3); for (let k = 0; k < n; k++) p.set([l[k * 2], hAt(l[k * 2], l[k * 2 + 1]) + 0.04, -l[k * 2 + 1]], k * 3); return { p, n, len: (n - 1) * 2, stops: D.stops[i], cars: [], fast: { p: 12.5, s: 11.5, t: 9.5 }[D.kind[i]] || 8, main: 'ps'.includes(D.kind[i]), edge: D.edge[i] }; });
  const at = (L, s, a, b) => { const f = Math.min(L.n - 1.001, Math.max(0, s / 2)), i = Math.floor(f), u = f - i, q = L.p, k = i * 3; a.set(q[k] + (q[k + 3] - q[k]) * u, q[k + 1] + (q[k + 4] - q[k + 1]) * u, q[k + 2] + (q[k + 5] - q[k + 2]) * u); const c = Math.max(0, i - 1) * 3, d = Math.min(L.n - 1, i + 2) * 3; b.set(q[d] - q[c], q[d + 1] - q[c + 1], q[d + 2] - q[c + 2]).normalize(); };
  const KIND = { car: { len: 4.4, w: 1.8 }, suv: { len: 4.5, w: 1.8 }, taxi: { len: 4.4, w: 1.8 }, van: { len: 4.7, w: 1.76 }, bus: { len: 12, w: 2.5 } }, fleet = { car: [], suv: [], taxi: [], van: [], bus: [] };
  const PAINT = [[0.72, 0.73, 0.74], [0.80, 0.80, 0.78], [0.36, 0.38, 0.40], [0.03, 0.032, 0.036], [0.12, 0.13, 0.15], [0.42, 0.03, 0.03], [0.05, 0.10, 0.26], [0.52, 0.47, 0.38], [0.78, 0.79, 0.80]], TAXI = [[0.03, 0.16, 0.52], [0.80, 0.52, 0.02], [0.55, 0.05, 0.05], [0.75, 0.75, 0.72]], BUS = [[0.10, 0.42, 0.10], [0.10, 0.42, 0.10], [0.45, 0.04, 0.05]];
  for (const L of lanes) { let s = 4 + R() * 20; while (s < L.len - 8) { const r = R(), k = L.main && L.edge && r < 0.16 ? 'bus' : r < 0.34 ? 'taxi' : r < 0.44 ? 'van' : r < 0.66 ? 'suv' : 'car', pal = k === 'bus' ? BUS : k === 'taxi' ? TAXI : PAINT, c = { L, s, v: L.fast * 0.7, k, len: KIND[k].len, i: fleet[k].length, tone: pal[Math.floor(R() * pal.length)], keen: 0.85 + R() * 0.25 }; L.cars.push(c); fleet[k].push(c); s += c.len + (L.main ? 14 : 30) + R() * R() * 90; } }
  const wheels = {}; for (const k in fleet) if (fleet[k].length) { const n = fleet[k].length, im = crowd(k === 'bus' ? bus() : car(k), n, fleet[k].map(c => c.tone), fleet[k].map(() => [0, 0, 0, 0])), l = KIND[k].len, w = KIND[k].w; im.castShadow = false;
    const sh = new THREE.InstancedMesh(flat(w * 1.55, l * 1.18, 0), glowPlane('shade'), n), be = new THREE.InstancedMesh(flat(5.6, 13, l / 2 + 6.4), glowPlane('beam'), n); sh.instanceMatrix = be.instanceMatrix = im.instanceMatrix; unlit(sh); unlit(be); wheels[k] = { im, be }; }
  function place(c) { at(c.L, c.s, v, X); Z.crossVectors(X, U).normalize(); Y.crossVectors(Z, X); const e = Math.min(1, Math.max(0.001, Math.min(c.s, c.L.len - c.s) / 6)); m4.makeBasis(X, Y, Z).scale(U.set(e, e, e)).setPosition(v); U.set(0, 1, 0); wheels[c.k].im.setMatrixAt(c.i, m4); }
  function drive(t, dt) {
    for (const L of lanes) { const q = L.cars; if (!q.length) continue; q.sort((a, b) => a.s - b.s);
      for (let i = q.length - 1; i >= 0; i--) { const c = q[i], a = q[i + 1]; let room = a ? a.s - c.s - (a.len + c.len) / 2 - 2.2 : 1e3;
        for (const [s, j, ph] of L.stops) { const g = s - c.s - c.len / 2; if (g > -1.5 && g < 60 && !green(t + Math.min(2.5, Math.max(0, g) / 14), j, ph)) room = Math.min(room, Math.max(0, g)); }
        const want = Math.min(L.fast * c.keen, Math.sqrt(Math.max(0, 2 * 2.6 * room)) , room / 0.9); c.v += Math.max(-7 * dt, Math.min(1.9 * dt, want - c.v)); if (c.v < 0.03 && room < 0.4) c.v = 0; c.s += Math.max(0, c.v) * dt; }
      const z = q[q.length - 1]; if (z.s >= L.len) { if (!(q.length > 1) || q[0].s > z.len + q[0].len) { z.s = 0; z.v = L.fast * 0.6; } else { z.s = L.len; z.v = 0; } } }
    for (const k in fleet) { for (const c of fleet[k]) place(c); if (wheels[k]) wheels[k].im.instanceMatrix.needsUpdate = true; }
  }
  // people: each keeps to a footway, to and fro
  const walks = D.walks.map(w => { const n = w.length / 2, p = new Float32Array(n * 3); for (let k = 0; k < n; k++) p.set([w[k * 2], ground(w[k * 2], w[k * 2 + 1]), -w[k * 2 + 1]], k * 3); return { p, n, len: (n - 1) * 1.5 }; }), folk = { plain: [], bag: [], umbrella: [] };
  for (const W of walks) { const mid = Math.floor(W.n / 2) * 3, close = Math.hypot(W.p[mid] + 75, W.p[mid + 2] - 10) < 260 ? 1 : 0.35; let s = R() * 25; while (s < W.len) { const r = R(), k = r < 0.09 ? 'umbrella' : r < 0.42 ? 'bag' : 'plain', still = R() < 0.14, group = R() < 0.3 ? 2 : 1, off = (R() - 0.5) * 1.6, dir = R() < 0.5 ? 1 : -1, sp = 1.05 + R() * 0.5; for (let g = 0; g < group; g++) folk[g ? 'plain' : k].push({ W, s, off: off + g * 0.6, dir, sp: still ? 0 : sp, face: still ? R() * 6.28 : 0, size: 0.93 + R() * 0.14, hue: R(), ph: R(), a: R(), b: R() }); s += (5 + R() * 30) / close; } }
  const SHIRT = [[0.78, 0.78, 0.76], [0.06, 0.07, 0.09], [0.10, 0.20, 0.42], [0.55, 0.10, 0.10], [0.70, 0.56, 0.22], [0.16, 0.36, 0.26], [0.45, 0.47, 0.50], [0.62, 0.40, 0.44], [0.30, 0.52, 0.66]], crowds = {};
  for (const k in folk) if (folk[k].length) { const f = folk[k], im = crowd(person(k), f.length, f.map(p => SHIRT[Math.floor(p.hue * SHIRT.length)]), f.map(p => [p.ph, p.sp ? 1 : 0, p.a, p.b * p.b])); im.castShadow = false; const sh = new THREE.InstancedMesh(flat(0.75, 0.9, 0), glowPlane('shade'), f.length); sh.instanceMatrix = im.instanceMatrix; unlit(sh); crowds[k] = im; }
  function stroll(dt) {
    for (const k in crowds) { folk[k].forEach((p, i) => { p.s += p.sp * p.dir * dt; if (p.s > p.W.len) { p.s = p.W.len; p.dir = -1; } if (p.s < 0) { p.s = 0; p.dir = 1; }
      const f = Math.min(p.W.n - 1.001, p.s / 1.5), j = Math.floor(f), u = f - j, q = p.W.p, a = j * 3, dx = q[a + 3] - q[a], dz = q[a + 5] - q[a + 2], l = Math.hypot(dx, dz) || 1, h = p.sp ? Math.atan2(-dz * p.dir, dx * p.dir) : p.face, e = p.size;
      m4.makeRotationY(h).scale(v.set(e, e, e)).setPosition(q[a] + dx * u - dz / l * p.off, q[a + 1] + (q[a + 4] - q[a + 1]) * u + 0.03, q[a + 2] + dz * u + dx / l * p.off); crowds[k].setMatrixAt(i, m4); }); crowds[k].instanceMatrix.needsUpdate = true; }
  }
  // what stands still: poles, benches, the shelter, name plates
  const H = new Body(), grey = [0.30, 0.31, 0.32], wood = [0.36, 0.22, 0.12], away = (x, y, h, f, s) => [x + Math.cos(h) * f - Math.sin(h) * s, y + Math.sin(h) * f + Math.cos(h) * s]; H.set(0, -2);
  for (const [x, y, h] of D.signals) { const z = hAt(x, y); H.tube(x, y, z, 0.07, 5.6, grey, 8); const [ax, ay] = away(x, y, h, 0, -1.7); H.box(ax, ay, z + 5.45, 0.09, 3.5, 0.09, h, grey); for (const [s, zz] of [[0, 2.6], [-3.1, 4.55]]) { const [bx, by] = away(x, y, h, 0.05, s); H.box(bx, by, z + zz, 0.2, 0.36, 1.05, h, BLK); } }
  for (const [x, y, h] of D.benches) { const z = ground(x, y); for (const o of [-0.16, 0, 0.16]) H.box(...away(x, y, h, 0, o), z + 0.42, 1.7, 0.13, 0.05, h, wood); for (const o of [0.58, 0.74]) H.box(...away(x, y, h, 0, 0.26), z + o, 1.7, 0.05, 0.12, h, wood); for (const o of [-0.65, 0.65]) H.box(...away(x, y, h, o, 0.03), z, 0.07, 0.46, 0.43, h, grey); }
  for (const [x, y, h] of D.shelters) { const z = hAt(x, y); H.box(x, y, z + 2.55, 9, 2.4, 0.14, h, [0.72, 0.73, 0.73], [0.62, 0.64, 0.65]); for (const o of [-4, -1.35, 1.35, 4]) H.tube(...away(x, y, h, o, 0.85), z, 0.06, 2.55, grey, 8); for (const o of [-2.6, 0, 2.6]) H.box(...away(x, y, h, o, 0.5), z + 0.45, 1.7, 0.35, 0.06, h, [0.55, 0.30, 0.08]); H.set(0, 3); H.box(...away(x, y, h, 4.2, 0), z + 0.5, 0.12, 1.2, 1.8, h, [0.75, 0.78, 0.8]); H.set(0, -2); }
  // name plates: white on green, both ways
  const c = document.createElement('canvas'), N = D.names.length, cols = 2, rows = Math.ceil(N / cols); c.width = 1024; c.height = 64 * rows; const g = c.getContext('2d'); g.fillStyle = '#0b5a3c'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const pp = [], pn = [], pu = []; D.names.forEach(([x, y, h, t], i) => { const cx = (i % cols) * 512, cy = Math.floor(i / cols) * 64; let px = 40; do g.font = `600 ${px}px system-ui, sans-serif`; while (g.measureText(t).width > 470 && --px > 16); g.fillText(t, cx + 256, cy + 34); const z = hAt(x, y); H.tube(x, y, z, 0.04, 2.75, grey, 6);
    for (const f of [1, -1]) { const w = 1.05, q = [[-w, 2.3], [w, 2.3], [w, 2.57], [-w, 2.57]].map(([a, b]) => { const e = away(x, y, h, a * f, -0.05 * f); return [e[0], z + b, -e[1]]; }), uv = [[cx, cy + 64], [cx + 512, cy + 64], [cx + 512, cy], [cx, cy]].map(([a, b]) => [a / c.width, 1 - b / c.height]), n = [Math.sin(h) * f, 0, Math.cos(h) * f]; for (const k of [0, 1, 2, 0, 2, 3]) { pp.push(...q[k]); pn.push(...n); pu.push(...uv[k]); } } });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute('normal', new THREE.Float32BufferAttribute(pn, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(pu, 2)); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const plates = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ map: tx })); plates.raycast = () => {}; plates.userData.plain = true; put(plates); all.push(plates);
  const sg = H.geometry(), sn = sg.attributes.position.count; sg.setAttribute('aTone', new THREE.Float32BufferAttribute(new Float32Array(sn * 3), 3)); sg.setAttribute('aWho', new THREE.Float32BufferAttribute(new Float32Array(sn * 4), 4)); const still = new THREE.Mesh(sg, mt); still.castShadow = still.receiveShadow = true; still.raycast = () => {}; put(still); all.push(still);
  // the lights themselves
  const lens = new THREE.CircleGeometry(0.12, 12); lens.rotateY(-Math.PI / 2); const lamps = new THREE.InstancedMesh(lens, new THREE.MeshBasicMaterial({ transparent: true }), D.signals.length * 6); const lamp = (i, t) => { const [, , , j, ph] = D.signals[i], on = green(t, j, ph) ? 2 : green(t - 2.6, j, ph) ? 1 : 0; return on; }, C0 = new THREE.Color(), RYG = [[1, 0.06, 0.03], [1, 0.55, 0.02], [0.05, 1, 0.45]]; let shown = '';
  D.signals.forEach(([x, y, h], i) => [[0, 2.6], [-3.1, 4.55]].forEach(([s, zz], a) => [0, 1, 2].forEach(k => { const [bx, by] = away(x, y, h, -0.07, s); m4.makeRotationY(h).setPosition(bx, hAt(x, y) + zz + 0.85 - k * 0.33, -by); lamps.setMatrixAt(i * 6 + a * 3 + k, m4); lamps.setColorAt(i * 6 + a * 3 + k, C0.setRGB(0.02, 0.02, 0.02)); }))); unlit(lamps);
  function signals(t) { const st = D.signals.map((_, i) => lamp(i, t)), key = st.join(''); if (key === shown) return; shown = key; st.forEach((on, i) => { for (let a = 0; a < 2; a++) for (let k = 0; k < 3; k++) lamps.setColorAt(i * 6 + a * 3 + k, k === on ? C0.setRGB(...RYG[k]).multiplyScalar(1.6) : C0.setRGB(0.03, 0.03, 0.03)); }); lamps.instanceColor.needsUpdate = true; }
  let T = 0; for (let i = 0; i < 500; i++) { T += 0.1; drive(T, 0.1); } stroll(0); signals(T);      // let the traffic settle first
  return { all, mt, counts: { vehicles: Object.values(fleet).flat().length, people: Object.values(folk).flat().length }, step(dt, lit) { T += dt; drive(T, dt); stroll(dt); signals(T); for (const k in wheels) wheels[k].be.visible = wheels[k].im.visible && lit > 0.02; } };
}
// painted crossings: zebra bars, or two broken lines where there are lights
function crossings(D) { const o = []; for (const [x, y, u, v, L] of D.cross) for (const s of [-1.7, 1.7]) for (let d = -L / 2 + 0.3; d < L / 2; d += 1.1) o.push(x + u * d - v * s, y + v * d + u * s, u * 0.3, v * 0.3); for (const [x, y, u, v, L] of D.zebra) for (let d = -L / 2 + 0.4; d < L / 2; d += 1.1) for (const w of [-0.2, 0, 0.2]) o.push(x + u * (d + w), y + v * (d + w), -v * 1.5, u * 1.5); return o; }

// anything else on the map: only the light
const bladeHook = sh => { landHook(sh); sh.vertexShader = 'uniform float uHTime; attribute vec2 aSpray;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.xz += aSpray.y * sin(uHTime * 2.0 + aSpray.x * 1.5 + position.xz * vec2(0.6, 0.5));'); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', () => THREE.ShaderChunk.normal_fragment_begin.replace(/float faceDirection = .*;/, 'float faceDirection = 1.0;')); };
const landHook = sh => { WPOS(sh); Object.assign(sh.uniforms, HDU); sh.fragmentShader = PARS + sh.fragmentShader; after(sh, 'color_fragment', 'hNr = vec2(0.0); hTw = hBw = vec3(0.0); hRough = 0.9; hMetal = 0.0;'); lit(sh); };

/* ---------- pictures ---------- */
async function layers(u, get) {           // a tall picture of squares -> one texture with a layer for each
  const img = await createImageBitmap(new Blob([await get(u)]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), n = img.width, d = img.height / n;
  const c = document.createElement('canvas'); c.width = n; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); img.close();
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, n, c.height).data.buffer), n, n, d);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

async function picture(u, get) {          // a picture whose colours are numbers
  const img = await createImageBitmap(new Blob([await get(u)]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(img);
  t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}
const json = async (u, get) => JSON.parse(new TextDecoder().decode(await get(u)));

/* ================================================================================================================== */
// ctx: what app.js lends: { renderer, scene, camera, controls, addHook, get, DETAILED, CAMPUS, ... }
export async function createHD(ctx) {
  const { scene, camera, renderer, addHook, get, DETAILED, CAMPUS, sun, hemi, M, GR, hAt, washOut } = ctx;
  let dashes, sky, box, leaf, roads;
  [HDU.uHC.value, HDU.uHN.value, HDU.uHG.value, dashes, sky, box, leaf, roads] = await Promise.all([layers('hd/surf_c.jpg', get), layers('hd/surf_n.jpg', get), picture('hd/ground_sdf.png', get), json('hd/marks.json', get), get('hd/sky.bin'), json('hd/sky.json', get), picture('hd/leaf.png', get), json('hd/street.json', get)]);
  HDU.uHLeaf.value = leaf;
  { const [x, y, z] = box.n, t = HDU.uHSky.value = new THREE.Data3DTexture(new Uint8Array(sky), x, y, z); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    HDU.uHSk0.value.set(box.x0, box.y0, box.z0); HDU.uHSk1.value.set(1 / (x * box.cell), 1 / (y * box.cell), 1 / (z * box.cell)); }
  const extra = [];                       // things that are only there in this mode
  const put = o => { o.visible = false; scene.add(o); extra.push(o); o.traverse(q => { if (q.isMesh && !q.userData.twin) for (const mt of [].concat(q.material)) if (!mt.isShaderMaterial) washOut(mt); }); return o; };
  put(marks([...dashes, ...crossings(roads)], hAt, new THREE.MeshLambertMaterial({ color: 0xe9e7df, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })));

  // the way each building runs: along the longest side of its outline
  const topMats = { top: new THREE.MeshLambertMaterial({ vertexColors: true }), tile: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) }; topMats.top.userData.name = 'white'; topMats.tile.userData.name = 'terracotta';
  // the buildings round the campus in their own shapes (hd_blocks.js): each hangs on the group of the plain block it replaces, so it fades and hides with it
  const ownWall = new THREE.MeshLambertMaterial({ vertexColors: true }), ownTop = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); ownTop.userData.name = 'white'; washOut(ownWall); washOut(ownTop);
  const plain = [], shaped = [], own = new Set();
  {
    const groups = new Map(); for (const g of ctx.ctxGroups) groups.set(g.userData.src, g);
    for (const { of, S, foot, n, whole, down } of blocks(CAMPUS, KEYS, Heap, b => { const v = Math.sin(b.f[0][0] * 12.9 + b.f[0][1] * 78.2) * 43758.5; return v - Math.floor(v); })) {
      const y = hAt(foot[0], foot[1]) - down, grp = groups.get(of[0]); for (const b of of) { own.add(groups.get(b)); plain.push(groups.get(b).children[0]); }
      for (const [heap, mt] of [[S.wall, ownWall], [S.top, ownTop], [S.tile, topMats.tile]]) {
        if (!heap.P.length) continue; const g = heap.geometry(), m = new THREE.Mesh(g, mt); if (mt === ownWall) { g.setAttribute('aBld', new THREE.Float32BufferAttribute(S.bld, 4)); g.setAttribute('aWal', new THREE.Float32BufferAttribute(S.wal, 2)); m.userData.B = new Float32Array(S.bld); }
        m.userData.H = Float32Array.from({ length: heap.P.length / 3 }, (_, i) => heap.P[i * 3 + 1]); m.userData.rides = heap.rides || []; m.userData.foot = y; m.userData.whole = whole; m.userData.b0 = grp.userData.b0; m.castShadow = m.receiveShadow = true; m.raycast = () => {}; m.userData.matName = mt.userData.name; m.name = n; m.visible = false; grp.add(m); shaped.push(m); extra.push(m);
      }
    }
  }
  const tops = neighbours(ctx.ctxGroups, CAMPUS, M, topMats, own); extra.push(...tops); for (const k in topMats) washOut(topMats[k]);
  let nbWas = 0;                          // they keep their true size whatever the height slider does to the block under them
  function stand() { const k = ctx.ctxGroups[0].scale.y; if (k === nbWas) return; nbWas = k; HDU.uHNb.value = k; for (const m of tops) { m.scale.y = 1 / k; m.position.y = m.userData.roofY; }
    for (const m of shaped) {
      const { H, B, foot, b0, whole } = m.userData, P = m.geometry.attributes.position; for (let i = 0; i < H.length; i++) P.setY(i, squash(H[i], k, whole)); if (!whole) for (const [a, b, z] of m.userData.rides) { const base = squash(z, k), g = Math.min(1, k / 0.45); for (let i = a; i < b; i++) P.setY(i, base + (H[i] - z) * g); } P.needsUpdate = true; m.geometry.computeBoundingSphere(); m.geometry.boundingBox = null;
      if (B) { const A = m.geometry.attributes.aBld; for (let i = 0; i < H.length; i++) { const z = squash(B[i * 4 + 2], k, whole); A.setZ(i, z); A.setW(i, squash(B[i * 4 + 3], k, whole) - z); } A.needsUpdate = true; }
      m.scale.y = 1 / k; m.position.y = (foot - b0 * (1 - k)) / k;      // (their group is squeezed about b0)
    } renderer.shadowMap.needsUpdate = true; ctx.touch(); }
  // trees: built the first time the mode comes on, when the detailed models are all there
  const leafMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), leafKeep = leafMat.clone(), blade = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), shadeLeaf = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.45, map: leaf });
  const swaps = [], crowns = [], lawns = []; washOut(leafKeep); washOut(blade); let grown = false;
  for (const m of [leafMat, leafKeep, blade]) Object.assign(m.userData, { dim: 0.8, reach: 9 });
  function grow() {
    if (grown) return; grown = true; const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3(), made = new Map();
    const card = (geo, mt, from) => { const c = from.isInstancedMesh ? new THREE.InstancedMesh(geo, mt, from.count) : new THREE.Mesh(geo, mt); if (from.isInstancedMesh) { c.instanceMatrix = from.instanceMatrix; c.instanceColor = from.instanceColor; c.frustumCulled = false; } c.castShadow = c.receiveShadow = true; c.customDepthMaterial = shadeLeaf; c.raycast = () => {}; c.userData.hd = true; return c; };
    const kits = []; scene.traverse(o => { if (o.isInstancedMesh && o.material === ctx.treeMat && !o.userData.hd) kits.push(o); });
    for (const im of kits) {                // the map's trees
      const geo = im.geometry, n = geo.attributes.position.count; if (!made.has(geo)) { let r = 0, h = 0; for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m4); m4.decompose(v, q, e); r += e.x; h += e.y; } const tall = r ? h / r : 2, big = r / im.count > 6;
        made.set(geo, n === 564 && im.count > 5 ? palm(tall, 11) : leaves(geo, { tall, size: () => big ? 0.13 : n > 1000 ? 0.18 : n === 408 ? 0.30 : 0.25, fill: n > 1000 ? 1.8 : n === 408 ? 2.4 : 2.6, seed: n + im.count, sheet: n === 1344 || n < 500 ? 2 : 0 })); }
      const g = made.get(geo), c = card(g.cards, leafMat, im); c.matrixAutoUpdate = false; scene.add(c); crowns.push([c, im]); swaps.push([im, geo, g.inner]);
    }
    const greens = []; scene.traverse(o => { if (o.isMesh && (M.greenTree && o.material === M.greenTree || /^LAW(SITE|SHRUB)_leaf/.test(o.name)) && o.geometry.attributes.color && !o.userData.hd) greens.push(o); });
    for (const o of greens) { const g = leaves(o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, { size: (w, h) => Math.min(1.0, Math.max(0.4, Math.min(w, h * 1.6) * 0.09)), unit: 10, fill: 1.6, seed: 3, max: 90000, sheet: 2 }); if (!g.cards.attributes.position.count) continue; const c = card(g.cards, leafKeep, o); c.userData.leaves = true; o.add(c); crowns.push([c, null]); swaps.push([o, o.geometry, g.inner]); }
    const lawn = []; scene.traverse(o => { if (o.isMesh && M.lawnG && o.material === M.lawnG) lawn.push(o); });
    const t = turf(lawn, 0.16); if (t) { const c = new THREE.Mesh(t, blade); c.receiveShadow = true; c.raycast = () => {}; c.userData.hd = true; scene.add(c); lawns.push([c, lawn[0]]); }
  }
  let life = null, lifeWas = null;
  function people() {                       // the first time: people stand on the detailed Campus Green where it is, on the map's ground elsewhere
    if (life) return; const G = ctx.greenSite.grp, bb = G && new THREE.Box3().setFromObject(G), ray = new THREE.Raycaster(), o = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0), tops = []; if (G) G.traverse(q => { if (q.isMesh && !q.userData.hd && q.material !== M.greenTree) tops.push(q); });
    const ground = (x, y) => { const h = hAt(x, y); if (!bb || x < bb.min.x || x > bb.max.x || -y < bb.min.z || -y > bb.max.z) return h; ray.set(o.set(x, h + 3.5, -y), dn); const hit = ray.intersectObjects(tops, false)[0]; return hit && hit.point.y > h - 2.5 ? hit.point.y : h; };
    life = street(roads, { scene, hAt, put, ground }); for (const o of life.all) o.visible = HD.on; HD.life = life;
  }
  const greens = [];                        // Law's hill lawn is painted pale to suit the plain map: here it takes the lawn's own green
  function lawn(v) { if (v && !greens.length) scene.traverse(o => { if (o.isMesh && o.name === 'LAWSITE_h_grass') greens.push([o.material.color, o.material.color.clone()]); }); for (const [c, was] of greens) v ? c.setRGB(0.165, 0.285, 0.072) : c.copy(was); }
  function trees(v) {
    lawn(v);
    if (v) { grow(); people(); } for (const [o, a, b] of swaps) { o.geometry = v ? b : a; for (const t of o.children) if (t.userData.twin) t.geometry = o.geometry; } if (!v) for (const [c] of [...crowns, ...lawns]) c.visible = false; }
  function stepTrees() {                    // the map's trees go when a building opens; the lawn's blades are only drawn close by
    const f = 1 - ctx.washU.value; HDU.uHTree.value = f; for (const [c, im] of crowns) { if (im) { c.visible = im.visible && f > 0.01; c.castShadow = f > 0.6; } else c.visible = true; }
    for (const [c, l] of lawns) { let s = camera.zoom > 6; for (let q = l; q; q = q.parent) s &&= q.visible; c.visible = s; }
    if (life) for (const o of life.all) o.visible = f > 0.01 && ctx.SET.life;      // Settings > High detail > Street life
    if (lifeWas !== ctx.SET.life) { lifeWas = ctx.SET.life; renderer.shadowMap.needsUpdate = true; ctx.touch(); }
  }
  const axes = {};
  for (const b of CAMPUS) if (b.id) for (let i = 1; i < b.f.length; i++) { const dx = b.f[i][0] - b.f[i - 1][0], dy = b.f[i][1] - b.f[i - 1][1], l = Math.hypot(dx, dy); if (l > (axes[b.id]?.l || 0)) axes[b.id] = { l, a: Math.atan2(dy, dx) }; }
  const done = new WeakSet();
  // called for every material on the map, after night.js has seen it
  function material(mt, o) {
    if (done.has(mt)) return; done.add(mt);
    if (!(mt.isMeshLambertMaterial || mt.isMeshPhongMaterial) || o.userData.twin) return;
    if (/(^|\+)hd[A-Z]/.test(mt.customProgramCacheKey())) return;      // a copy of one that has been through here (blocks that fade)
    if (mt === leafMat || mt === leafKeep) { addHook(mt, mt === leafMat ? 'hdLeaf' : 'hdLeafK', leafHook(mt === leafKeep)); return; }
    if (mt.userData.street) { addHook(mt, 'hdStreet', streetHook); return; }
    if (mt === blade) { addHook(mt, 'hdBlade', bladeHook); return; }
    if (mt === M.ground) { addHook(mt, 'hdGround', groundHook(GR.tex)); return; }
    if (mt === M.ctxWall) { addHook(mt, 'hdFacade', facadeHook()); return; }
    if (mt === ownWall) { addHook(mt, 'hdFacadeOwn', facadeHook(true)); return; }
    if (mt === M.ctx) { addHook(mt, 'hdRoof', roofHook); return; }
    const bid = o.userData.bid, name = o.userData.matName || o.userData.kind || (/^LAW(SITE|SHRUB)_/.test(o.name) ? o.name.replace(/^LAW(SITE|SHRUB)_(h_)?/, '') : ''), key = mt.customProgramCacheKey();
    if (/water|niteLamp/.test(key) || name === 'water') return;
    const rot = bid && DETAILED[bid]?.shown === 'detail' || o.userData.matName ? DETAILED[bid]?.rot || 0 : 0, a = (axes[bid]?.a ?? -0.69) - rot;
    const axis = new THREE.Vector2(Math.cos(a), Math.sin(a)), ro = new THREE.Vector2(Math.cos(rot), Math.sin(rot));
    if (mt.isMeshPhongMaterial || /glass|skylight/.test(name)) { addHook(mt, 'hdGlass', glassHook); return; }
    if (name === 'joined') { addHook(mt, 'hdJoin', surfHook(mt.userData.parts.map(surfOf), axis, ro)); return; }
    if (!name) { addHook(mt, 'hdLand', landHook); return; }
    addHook(mt, 'hdSurf', surfHook([surfOf(name)], axis, ro));
  }

  /* shadows: the map's one shadow picture covers just what is on screen (with a margin, so it is not made again at every step) */
  const cam = sun.shadow.camera, was = { l: cam.left, r: cam.right, t: cam.top, b: cam.bottom, bias: sun.shadow.bias, nb: sun.shadow.normalBias }, FULL = was.r;
  const eye = new THREE.Object3D(), inv = new THREE.Matrix4(), p = new THREE.Vector3(), d = new THREE.Vector3(), at = new THREE.Vector3(1e9, 0, 0); let fit = null;
  function setShadow(x, y, h) {
    Object.assign(cam, { left: x - h, right: x + h, top: y + h, bottom: y - h }); cam.updateProjectionMatrix(); const texel = 2 * h / sun.shadow.mapSize.x;
    sun.shadow.normalBias = Math.max(0.05, texel * 1.6); sun.shadow.bias = -(0.05 + texel * 1.2) / (cam.far - cam.near); HDU.uHShR.value = Math.min(4, Math.max(1.3, 0.2 / texel)); renderer.shadowMap.needsUpdate = true;
  }
  function fitShadow() {
    const moved = at.distanceToSquared(sun.position) > 1e-4; if (moved) at.copy(sun.position);
    eye.position.copy(sun.position); eye.up.set(0, 1, 0); { const m = new THREE.Matrix4().lookAt(sun.position, sun.target.position, eye.up); m.setPosition(sun.position); inv.copy(m).invert(); }
    camera.updateMatrixWorld(); camera.getWorldDirection(d); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const [mx0, my0, mx1, my1] = GR.tex;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const hh of [-6, 45]) {
      p.set(sx, sy, 0).unproject(camera); p.addScaledVector(d, (hh - p.y) / Math.min(d.y, -0.02));
      p.x = Math.min(mx1, Math.max(mx0, p.x)); p.z = Math.min(-my0, Math.max(-my1, p.z)); p.applyMatrix4(inv); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    const need = Math.max(x1 - x0, y1 - y0) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (!moved && fit && x0 >= fit.x - fit.h && x1 <= fit.x + fit.h && y0 >= fit.y - fit.h && y1 <= fit.y + fit.h && fit.h < need * 2.2 || !moved && fit?.h === FULL && need * 1.25 > FULL * 0.7) return;
    fit = need * 1.25 > FULL * 0.8 ? { x: 0, y: 0, h: FULL } : { x: cx, y: cy, h: need * 1.25 }; setShadow(fit.x, fit.y, fit.h);
  }

  const washZero = () => ctx.washU.value < 0.99, warm = new THREE.Color();
  const HD = { ready: true, on: false, material, U: HDU,
    enable(v) { HD.on = v; if (!v && ctx.cine.real) ctx.cine.real.params.exposure = CINE_LIGHT.plain; HDU.uHd.value = NU.uHdOn.value = v ? 1 : 0; trees(v); stand(); ctx.closest(v ? 22 : 10); for (const o of extra) o.visible = v; for (const m of plain) m.visible = !v;
      if (v) { fit = null; fitShadow(); } else { Object.assign(cam, { left: was.l, right: was.r, top: was.t, bottom: was.b }); cam.updateProjectionMatrix(); sun.shadow.bias = was.bias; sun.shadow.normalBias = was.nb; renderer.shadowMap.needsUpdate = true; } },
    // the light has changed: what shiny things mirror follows it
    light(dark, sky) {
      const real = ctx.cine.real, cineOn = ctx.film(); HD.last = [dark, sky]; if (real) real.params.exposure = CINE_LIGHT.plain;
      if (HD.on && cineOn && !dark) {        // cinematic by day: a stronger, warmer key, more so when the sun is low
        const low = 1 - THREE.MathUtils.smoothstep(p.copy(sun.position).sub(sun.target.position).normalize().y, 0.15, 0.5), C = CINE_LIGHT;
        real.params.exposure = C.exposure[0] + (C.exposure[1] - C.exposure[0]) * low; sun.intensity = C.sun[0] + (C.sun[1] - C.sun[0]) * low; sun.color.lerp(warm.setRGB(...C.warm).multiplyScalar(Math.max(sun.color.r, sun.color.g)), C.tint[0] + (C.tint[1] - C.tint[0]) * low);
      }
      HD.sunI = sun.intensity;
      const Z = HDU.uHZen.value, H = HDU.uHHor.value, G = HDU.uHGnd.value; HDU.uHAmb.value.set(...(dark ? [1.25, 0.1, 0.2] : cineOn ? [2.1, 0.55, 0.75] : [1.75, 0.35, 0.35]));       // ambient: strength, less blue, sun off the ground
      if (cineOn && !dark) { Z.copy(CINE_U.uCineZen.value); H.copy(CINE_U.uCineHor.value); G.copy(CINE_U.uCineGnd.value); }
      else { Z.copy(hemi.color).multiplyScalar(hemi.intensity * (dark ? 0.16 : 0.42)); H.copy(sky).multiplyScalar(dark ? 0.5 : 0.85); G.copy(hemi.groundColor).multiplyScalar(hemi.intensity * (dark ? 0.1 : 0.26)); }
    },
    step(now, dt) { if (!HD.on) return; if (sun.intensity !== HD.sunI && HD.last) HD.light(...HD.last); stand(); fitShadow(); stepTrees();
      if (!ctx.reduced && !document.hidden) { HDU.uHTime.value = (HDU.uHTime.value + dt / 1000) % 7200; if (life && ctx.SET.life && washZero()) life.step(Math.min(dt, 50) / 1000, NU.uLit.value); if (!ctx.film() && now - (HD.drawn || 0) > 32) { HD.drawn = now; ctx.redraw(); } } },      // (cinematic mode sets its own light when its sky is ready)
  };
  return HD;
}
