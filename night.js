/* ---------- the night: everything that changes after dark ----------
   One number drives it all: the hour, 7 (7 am) .. 31 (7 am the next day). setHour() turns it into a sky, a moon and three
   shared uniforms (how dark it is, how far the lights are on, how late it is); every shader below reads those, so nothing
   switches and the slider can be dragged freely.
     - glass: each pane looks into a small made-up room (floor, back wall, furniture) behind it, so lit floors have depth.
       Rooms are switched on and off by a fixed random pattern per floor and bay (bakeGlass gives every pane its floor and
       its distance along the wall)
     - walls: spotlights fading upwards, lit soffits, amber timber, hedges catching light
     - ground: one painted light map of the campus (street lamps, light spilling out of the buildings)
     - glow sprites, SOA's zigzag, the amphitheatre strips: small overlays, only drawn after dark
     - a soft bloom over the finished picture, skipped by day
   No real-time lights are added: the map's sun becomes the moon. */
import * as THREE from './vendor/three.module.js';

/* ==================================================================================================================
   PER-BUILDING SETTINGS. Tune the look here; reload to see it.

   windows  warm, cool   the two colours lit rooms are drawn from      mix    0 = all warm .. 1 = all cool
            share        part of the rooms that are lit (0..1)         late   part of those still lit at 3 am
            bright       brightness                                    bay    room width, m
            depth        room depth, m                                 open   1 = open floor, 0 = separate rooms
   ground   { colour, bright, top }   glazing that starts below `top` metres: always lit (lobbies, shops, gym)
   stair    { colour, bright }        tall glass strips (over 10 m): stairs
   spandrel { colour, bright }        the solid teal glass between the floors: a faint back-light
   tower    { colour, bright, fade, from }   spotlights on the striped stone, dying away over `fade` metres from height `from`
   drum     same, on the curved cream stone       timber { colour, bright, storey, from }   lit from each floor's edge
   soffit   { colour, bright }        white undersides                walls { colour, bright, fade }  white walls near the ground
   hedge    how much light the planting catches
   spill    { colour, bright, width } light on the ground round the building
   glows    small lamps: { on: material, y: [from, to], every: m, colour, size, up }
   from: 'photo' = matched to the night photos, 'guess' = inferred from similar buildings
   ================================================================================================================== */
export const NIGHT = {
  lks: { from: 'photo: lks, lks aerial, lks courtyard',
    windows: { warm: 0xffd684, cool: 0xb6ffdc, mix: 0.82, share: 0.97, late: 0.9, bright: 1.25, bay: 7.5, depth: 9, open: 1 },
    front: { dir: [-0.62, 0.78], mix: 0.12 },          // the zigzag front to the green is the warm side
    ground: { colour: 0xffcc82, bright: 1.35, top: 1.6 }, stair: { colour: 0xe6fff0, bright: 0.9 },
    spandrel: { colour: 0x2f9c93, bright: 0.13 }, tower: { colour: 0xe8ecff, bright: 0.75, fade: 7, from: 0 },
    soffit: { colour: 0xffe2b0, bright: 0.9 }, walls: { colour: 0xffdca8, bright: 0.5, fade: 5 }, hedge: 0.42,
    spill: { colour: 0xffcf90, bright: 0.5, width: 9 },
    glows: [{ on: 'glassdark', y: [18, 21.2], every: 5.5, colour: 0xffe9b8, size: 2.6, up: 0.4 }] },
  law: { from: 'photo: lawlibrary, lawlibrary2, front law and connex',
    windows: { warm: 0xffc94e, cool: 0xfff0c0, mix: 0.2, share: 0.72, late: 0.55, bright: 1.05, bay: 6, depth: 7, open: 0.5 },
    ground: { colour: 0xffd890, bright: 1.1, top: 4.6 }, stair: { colour: 0xffd98a, bright: 0.6 },
    dome: { colour: 0xffc63a, bright: 1.2, to: 0.66 },   // glows up to 2/3 of its height, dark blue above
    soffit: { colour: 0xffd9a0, bright: 0.6 }, walls: { colour: 0xffd9a8, bright: 0.28, fade: 6 }, hedge: 0.16,
    spill: { colour: 0xffc878, bright: 0.5, width: 7 }, glows: [] },
  soss: { from: 'photo: soss cis',
    windows: { warm: 0xffc470, cool: 0xfff1d0, mix: 0.3, share: 0.66, late: 0.5, bright: 0.95, bay: 5, depth: 6, open: 0 },
    timber: { colour: 0xffab45, bright: 3.4, storey: 4.35, from: 7.1 },
    soffit: { colour: 0xffc27a, bright: 0.6 }, walls: { colour: 0xffc27a, bright: 0.55, fade: 16 }, hedge: 0.2,
    spill: { colour: 0xffb861, bright: 0.5, width: 8 },
    glows: [{ on: 'timber', y: [19, 24.4], every: 14, colour: 0xffcf8a, size: 2.6, up: -0.6 }] },
  lkcsb: { from: 'photo: business entrance, business entrance aerial',
    windows: { warm: 0xf2fff4, cool: 0x68e2ee, mix: 0.68, share: 0.56, late: 0.4, bright: 0.95, bay: 6.5, depth: 7, open: 0.3 },
    ground: { colour: 0xe2fbff, bright: 1.15, top: 2 }, stair: { colour: 0xe9fff6, bright: 1.35 },
    spandrel: { colour: 0x25a8a8, bright: 0.2 }, tower: { colour: 0xf0f2ff, bright: 1.7, fade: 7.5, from: 1 },
    drum: { colour: 0xffd796, bright: 0.95, fade: 11, from: 1 },
    soffit: { colour: 0xfff0d2, bright: 0.8 }, walls: { colour: 0xffe9c6, bright: 0.5, fade: 7 }, hedge: 0.22,
    spill: { colour: 0xffdcae, bright: 0.42, width: 8 },
    glows: [{ on: 'canopy_glass', y: [3, 5], every: 4.5, colour: 0xf4fbff, size: 2.0, up: -0.2 }] },
  scis1: { from: 'photo: scis1 facing gym, campus green bowl',
    windows: { warm: 0xe6ffd8, cool: 0x7ff0e0, mix: 0.6, share: 0.52, late: 0.45, bright: 1.0, bay: 8, depth: 8, open: 0.6, byFloor: 0.55 },
    ground: { colour: 0xffffff, bright: 1.6, top: 2.2 }, stair: { colour: 0xcffff0, bright: 0.8 },
    spandrel: { colour: 0x2fb09c, bright: 0.18 }, tower: { colour: 0xf4f2ff, bright: 1.5, fade: 7, from: 0 },
    drum: { colour: 0xffdba0, bright: 0.7, fade: 10, from: 4 },
    soffit: { colour: 0xffffff, bright: 1.1 }, walls: { colour: 0xf4fbff, bright: 0.42, fade: 6 }, hedge: 0.3,
    spill: { colour: 0xdcebf6, bright: 0.42, width: 9 }, glows: [] },
  soa: { from: 'photo: soa auditorium and connex (the auditorium side); the front wing is a guess after LKCSB',
    windows: { warm: 0xe8f2ff, cool: 0x9fd0ff, mix: 0.6, share: 0.3, late: 0.3, bright: 0.85, bay: 6, depth: 7, open: 0 },
    strip: { y: [17, 21.2, 24.5, 26.8], colour: 0xb4dcff, bright: 1.12 },   // the drum's two window bands, always lit: from, to, from, to
    ground: { colour: 0xdff0ff, bright: 0.9, top: 1.2 }, stair: { colour: 0xcfe6ff, bright: 0.28 },
    spandrel: { colour: 0x2c8f98, bright: 0.07 }, tower: { colour: 0xeceeff, bright: 0.6, fade: 6, from: 0 },
    drum: { colour: 0xffd9a0, bright: 0.45, fade: 9, from: 0 }, belly: { colour: 0xfff6e6, bright: 1.2 },
    soffit: { colour: 0xfff2dc, bright: 0.7 }, walls: { colour: 0xfff0d8, bright: 0.5, fade: 4.5 }, hedge: 0.12,
    spill: { colour: 0xfff0d6, bright: 0.42, width: 7 }, glows: [] },
  conx: { from: 'photo: soa auditorium and connex, front law and connex',
    windows: { warm: 0xf4f8ff, cool: 0xc3d8ff, mix: 0.6, share: 0.5, late: 0.5, bright: 1.1, bay: 3.2, depth: 6, open: 0 },
    ground: { colour: 0xffe0a0, bright: 1.1, top: 1.2 }, stair: { colour: 0xe4eeff, bright: 0.5 },
    timber: { colour: 0xffa040, bright: 1.5, storey: 5.1, from: 0.6 },
    soffit: { colour: 0xffd9a8, bright: 0.4 }, walls: { colour: 0xffd9a8, bright: 0.3, fade: 5 }, hedge: 0.2,
    spill: { colour: 0xffc98a, bright: 0.36, width: 7 }, glows: [] },
  soe: { from: 'guess: after SCIS1, LKCSB and LKS',
    windows: { warm: 0xf0ffdf, cool: 0x86f0e2, mix: 0.5, share: 0.6, late: 0.42, bright: 1.0, bay: 7, depth: 7.5, open: 0.4, byFloor: 0.3 },
    ground: { colour: 0xf2fff6, bright: 1.1, top: 2 }, stair: { colour: 0xdcfff2, bright: 1.0 },
    spandrel: { colour: 0x2fb09c, bright: 0.17 }, tower: { colour: 0xf2f2ff, bright: 1.35, fade: 7, from: 0 },
    drum: { colour: 0xffd796, bright: 0.85, fade: 11, from: 0 },
    soffit: { colour: 0xfff4de, bright: 0.8 }, walls: { colour: 0xffefd4, bright: 0.5, fade: 7 }, hedge: 0.28,
    spill: { colour: 0xffdcb0, bright: 0.24, width: 8 }, glows: [] },
  admin: { from: 'guess: office tower (it shows small behind LKS in the aerial: cream wall, white SMU sign, cool glass)',
    windows: { warm: 0xffe2a6, cool: 0xc8f2f0, mix: 0.55, share: 0.42, late: 0.35, bright: 0.95, bay: 6, depth: 6.5, open: 0 },
    ground: { colour: 0xffdf9c, bright: 1.3, top: 7 }, stair: { colour: 0xe0f6ff, bright: 0.4 },
    spandrel: { colour: 0x2b9a94, bright: 0.09 },
    walls: { colour: 0xffe2b4, bright: 0.45, fade: 9 }, soffit: { colour: 0xffe8c4, bright: 0.6 }, hedge: 0.25,
    crown: { colour: 0xffe9c8, bright: 0.5, from: 61 },   // the gentle glow round the roof
    spill: { colour: 0xffd9a0, bright: 0.55, width: 9 }, glows: [] },
};
export const STREET = { lamp: 0xffb35e, pool: 0.62, radius: 15, height: 8.5, glow: 5.5,       // street lamps
  windows: { share: 0.17, late: 0.45, bright: 0.34 },                                         // the neighbouring blocks
  green: { lamp: 0xfff6e2, strip: 0xeaffa0, strips: 1.0, pool: 0.32 },          // Campus Green
  water: { under: 0.68, strip: 0xffd9a0, strips: 1.25, lamp: 0xffe2b4, size: 3.0, pool: 0.34, sheen: 0x8fd8e8 },      // the waterfront: light in the water, strips under the steps, small lamps, their light on the paving
  bloom: 0.55 };                                                                              // bloom strength

/* ---------- the sky through the 24 hours: sky low / high on the screen, light from above / below ---------- */
const KEYS = [   // hour, low, high, from above, from below, its strength, ambient, exposure
  [18.0, 0xf2cfae, 0xa9c0de, 0xddcbd6, 0xc0a184, 1.12, 0.20, 1.12],
  [18.55, 0xc98d92, 0x5a78b8, 0x9f9bd0, 0x7d6c78, 0.98, 0.20, 1.10],
  [19.0, 0x5b6fb4, 0x1b3c86, 0x7690d2, 0x343b58, 0.95, 0.2, 1.08],
  [19.7, 0x2a4180, 0x0f2456, 0x6480c2, 0x2a3350, 0.82, 0.19, 1.08],
  [21.0, 0x1a2b55, 0x0a1734, 0x5a74b2, 0x272e46, 0.76, 0.18, 1.08],
  [24.0, 0x142244, 0x080f26, 0x546da8, 0x242b40, 0.72, 0.18, 1.08],
  [28.8, 0x142244, 0x080f26, 0x546da8, 0x242b40, 0.72, 0.18, 1.08],
  [29.7, 0x33498a, 0x152c62, 0x607dcc, 0x343d5e, 0.86, 0.21, 1.08],
  [30.3, 0xb48a9c, 0x4a6bb0, 0x9298cc, 0x75687a, 0.95, 0.20, 1.10],
  [30.7, 0xf0c8a4, 0x9ab6dc, 0xd0c6d8, 0xb89c86, 1.05, 0.20, 1.12],
];
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = h => new THREE.Color(h), lin = (h, k = 1) => { const c = C(h); return new THREE.Vector3(c.r * k, c.g * k, c.b * k); };

/* ---------- shared uniforms ---------- */
export const NU = {
  uHdOn: { value: 0 },                                                                  // high detail (hd.js) draws the neighbours' windows and the rooms behind glass itself
  uNk: { value: 0 }, uLit: { value: 0 }, uLate: { value: 0 }, uNWash: { value: 0 },     // dark, lights on, late, a plan is open
  uWUnder: { value: STREET.water.under }, uPool: { value: null }, uPGz: { value: null }, uPBox: { value: new THREE.Vector4() }, uNSkyLo: { value: C(0) }, uNSkyHi: { value: C(0) },
};

const PARS = `
  uniform float uNk, uLit, uLate, uNWash, uHdOn; uniform sampler2D uPool, uPGz; uniform vec4 uPBox;
  varying vec3 vNp, vNw;
  float nH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float nN(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(nH(i), nH(i + vec2(1, 0)), u.x), mix(nH(i + vec2(0, 1)), nH(i + vec2(1, 1)), u.x), u.y); }
  vec3 nRay() { return -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); }          // the map's camera is parallel
  vec3 nFace() { vec3 n = normalize(cross(dFdx(vNw), dFdy(vNw))); return dot(n, nRay()) > 0.0 ? -n : n; }
  // a light that comes on (and late at night goes off) at its own moment
  float nOn(float h, float share, float late) {
    float s = share * mix(1.0, late, uLate);
    return smoothstep(h * 0.7, h * 0.7 + 0.3, uLit) * smoothstep(h - 0.02, h + 0.02, s);
  }
  // shape: the side of things toward the last of the light in the west (later, the city's glow) stays a little brighter
  float nForm(vec3 n) { return 1.0 + uNk * (0.34 * dot(n, vec3(-0.62, 0.3, 0.72)) - 0.06); }
  // the painted light on the ground, reaching up walls, trunks and leaves near it
  vec3 nPool(vec3 n, float reach) {
    vec2 uv = (vec2(vNw.x, -vNw.z) - uPBox.xy) / uPBox.zw;
    float h = vNw.y - texture2D(uPGz, uv).r, up = smoothstep(2.0, 5.0, h);
    return texture2D(uPool, uv).rgb * exp(-max(h - 1.5, 0.0) / reach) * mix(1.0, 0.6 - 0.5 * n.y, up);
  }
`;
function common(sh, extra) {
  Object.assign(sh.uniforms, NU, extra);
  if (!sh.vertexShader.includes('vNw')) {
    sh.vertexShader = 'varying vec3 vNp, vNw;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vNp = position;
      #ifdef USE_INSTANCING
        vNw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vNw = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
    sh.fragmentShader = PARS + sh.fragmentShader;
  }
}
const decl = (sh, s) => { sh.fragmentShader = s + '\n' + sh.fragmentShader; };
const atEnd = (sh, s) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `if (uNk + uLit > 0.0) {${s}}\n#include <opaque_fragment>`); };

/* ---------- landscape: ground, trees, roofs of the neighbours: a little darker by night, lit by the painted light ---------- */
const landHook = (dim, reach) => sh => {
  common(sh, { uNDim: { value: dim }, uNReach: { value: reach } }); decl(sh, 'uniform float uNDim, uNReach;');
  atEnd(sh, `outgoingLight *= mix(1.0, uNDim, uNk) * nForm((vec4(normal, 0.0) * viewMatrix).xyz); if (uLit > 0.0) outgoingLight += diffuseColor.rgb * nPool(nFace(), uNReach) * uLit * 1.9;`);
};
/* the neighbouring blocks: sparse, dim windows */
const blockHook = sh => {
  const w = STREET.windows;
  common(sh, { uNB: { value: new THREE.Vector3(w.share, w.late, w.bright) } }); decl(sh, 'uniform vec3 uNB;');
  atEnd(sh, `vec3 n = nFace(); outgoingLight *= mix(1.0, 0.55, uNk) * nForm(n); outgoingLight += diffuseColor.rgb * nPool(n, 5.0) * uLit * 1.5;
    if (uLit > 0.0 && abs(n.y) < 0.5 && uHdOn < 0.5) {
      vec2 q = vec2(dot(vNw.xz, normalize(vec2(-n.z, n.x))) / 3.4, vNw.y / 3.3), id = floor(q), f = fract(q), w = fwidth(q);
      float wall = floor(atan(n.z, n.x) * 20.0), h = nH(id + wall), far = smoothstep(0.35, 0.9, max(w.x, w.y));
      vec2 e = smoothstep(vec2(0.2, 0.28) - w, vec2(0.2, 0.28) + w, f) * (1.0 - smoothstep(vec2(0.8, 0.76) - w, vec2(0.8, 0.76) + w, f));
      float block = 0.4 + 1.2 * nN(vNw.xz / 60.0);
      float on = mix(nOn(h, uNB.x * block, uNB.y) * e.x * e.y, uNB.x * block * 0.33 * mix(1.0, uNB.y, uLate) * uLit, far);
      float c = nH(id.yx + 7.0);
      outgoingLight += on * uNB.z * mix(0.5, 1.2, nH(id + 3.0)) * (c < 0.62 ? vec3(1.0, 0.70, 0.36) : vec3(0.72, 0.86, 1.0));
    }`);
};
/* ---------- walls ---------- */
const WALL = `uniform vec3 uWc, uWs, uWg, uWk; uniform vec4 uWp; uniform vec3 uWq; uniform float uWm; uniform vec4 uWd;`;
const wallValues = p => ({
  uWc: lin(p.wash?.colour ?? 0, p.wash?.bright ?? 0), uWp: new THREE.Vector4(p.wash?.from ?? 0, p.wash?.fade ?? 6, p.wash?.storey ?? 0, p.reach ?? 6),
  uWs: lin(p.soffit?.colour ?? 0, p.soffit?.bright ?? 0), uWg: lin(p.near?.colour ?? 0, p.near?.bright ?? 0),
  uWk: lin(p.crown?.colour ?? 0, p.crown?.bright ?? 0), uWq: new THREE.Vector3(p.near?.fade ?? 5, p.crown?.from ?? 999, p.hedge ?? 0), uWm: p.beam ?? 0, uWd: p.dark ?? new THREE.Vector4(0, 0, 0, 0) });      // dark: x, y, z, r of a globe whose frame stands dark against its light
const wallHook = p => sh => { const v = wallValues(p); common(sh, Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value }]))); decl(sh, WALL); wallLook(sh); };
// the plain-coloured parts of a building joined into one mesh (app.js, joinParts): each vertex carries its part's number, and
// the part's colour, shading and night look are read from lists. Always PARTS_MAX long, so every building shares one shader
export const PARTS_MAX = 16;
const joinHook = (colours, shades, values, shadeU) => sh => {
  const V = { uWc: 'vec3', uWs: 'vec3', uWg: 'vec3', uWk: 'vec3', uWp: 'vec4', uWq: 'vec3', uWm: 'float', uWd: 'vec4' }, full = (l, pad) => ({ value: Array.from({ length: PARTS_MAX }, (_, i) => l[i] ?? pad) });
  common(sh, { uShade: shadeU, pCol: full(colours, new THREE.Color(0)), pSh: full(shades, 0), ...Object.fromEntries(Object.keys(V).map(k => ['p' + k, full(values.map(v => v[k]), values[0][k])])) });
  sh.vertexShader = 'attribute float aPart; attribute vec3 aTint; flat varying int vPart; varying vec3 vTint;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPart = int(aPart + 0.5); vTint = aTint;');
  decl(sh, `flat varying int vPart; varying vec3 vTint; uniform float uShade; uniform vec3 pCol[${PARTS_MAX}]; uniform float pSh[${PARTS_MAX}];\n` + Object.entries(V).map(([k, t]) => `uniform ${t} p${k}[${PARTS_MAX}]; ${t} ${k};`).join('\n'));
  sh.fragmentShader = sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( pCol[vPart] * vTint, opacity );\n' + Object.keys(V).map(k => `${k} = p${k}[vPart];`).join(' '));
  wallLook(sh);
  sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
    if (pSh[vPart] > 0.0) gl_FragColor.rgb *= mix(1.0, mix(1.0 - pSh[vPart], 1.0, smoothstep(-1.0, 9.0, vNw.y)) * mix(1.0, 1.04, smoothstep(12.0, 30.0, vNw.y)), uShade);`);
};
const wallLook = sh => {
  atEnd(sh, `outgoingLight *= nForm((vec4(normal, 0.0) * viewMatrix).xyz);
    if (uWd.w > 0.0) outgoingLight *= 1.0 - 0.85 * uLit * (1.0 - smoothstep(uWd.w, uWd.w + 1.0, length((vNp - uWd.xyz) * vec3(1.0, 1.3, 1.0)))) * (1.0 - smoothstep(4.0, 8.0, vNp.y - uWd.y));
    if (uLit > 0.0) {
    vec3 n = nFace(), L = nPool(n, uWp.w) * 1.5;
    float side = 1.0 - smoothstep(0.35, 0.8, abs(n.y)), y = vNp.y - uWp.x;
    if (uWp.z > 0.0) {                                   // timber: a lamp line along each floor's edge, light running down from it
      float s = y / uWp.z, f = fract(s), k = floor(s), wob = nN(vec2(dot(vNp.xz, vec2(0.13, 0.17)), k * 5.0));
      float g = exp(-(1.0 - f) * 2.2) * smoothstep(1.0, 0.94, f) * 1.15 + 0.22;
      float hot = nN(vNp.xz * 0.42 + k * 9.0); hot = 0.65 + 0.9 * hot * hot;
      L += uWc * g * hot * (0.35 + 0.95 * wob) * mix(1.0, 0.75, uLate) * (0.25 + 0.75 * side) * smoothstep(-0.5, 1.0, y);
    } else if (y > -1.0) {                               // spotlights from below: scallops low down that blend as they climb
      float b = 0.5 + 0.25 * (cos(vNp.x * 1.45) + cos(vNp.z * 1.45)), t = max(y, 0.0) / uWp.y;
      L += uWc * side * (exp(-t * 1.25) * mix(1.0, 0.45 + 1.1 * b, uWm * exp(-t)) + 0.05);
    }
    L += uWs * smoothstep(0.25, 0.8, -n.y) + uWg * side * exp(-max(vNp.y, 0.0) / uWq.x);
    L += uWk * smoothstep(uWq.y - 3.0, uWq.y + 2.0, vNp.y) * (0.35 + 0.65 * side);
    if (uWq.z > 0.0) L += uWq.z * vec3(1.0, 1.0, 0.72) * (0.3 + 0.7 * nN(vNp.xz * 0.7 + vNp.y)) * smoothstep(1.0, 4.0, vNp.y) * (0.7 - 0.5 * n.y);
    outgoingLight += diffuseColor.rgb * L * uLit;
  }`);
};
/* ---------- glass ---------- */
const GLASS = `
  uniform vec3 uG1, uG2, uGg, uGs, uGt, uGb; uniform vec4 uGp, uGq, uGr; uniform vec3 uGf; uniform vec4 uGy; varying vec4 vNg;
  vec3 nGlass(vec3 n) {
    vec3 rd = nRay(); float fy = vNp.y;
    if (abs(n.y) > 0.75) return uGt * 0.5 * uLit * (0.6 + 0.4 * nN(vNp.xz * 0.3));                  // canopies, seen from above: the lamps under them
    float hgt = vNg.z - vNg.y, tall = step(10.0, hgt), y0 = vNg.y, k = 0.0;
    if (uGr.w > 0.5) return uGs * uLit * (0.55 + 0.45 * smoothstep(y0, vNg.z, fy)) * (0.75 + 0.5 * nN(vec2(vNg.x * 0.12, vNg.w * 31.0)));   // spandrels: back-light only
    if (hgt > 6.0) { float c = max(1.0, floor(hgt / 4.2 + 0.5)), H = hgt / c; k = min(c - 1.0, floor((fy - y0) / H)); y0 += k * H; hgt = H; }
    float fl = vNg.w * 113.0 + k * 7.0, u = vNg.x + vNg.w * 37.0;
    float W = uGp.y, id = floor(u / W), pu = u - id * W, r = nH(vec2(id, fl)), r2 = nH(vec2(fl, id + 5.0));
    bool lobby = vNg.y < uGr.x, strip = (vNg.y > uGy.x && vNg.z < uGy.y) || (vNg.y > uGy.z && vNg.z < uGy.w);
    float level = nH(vec2(floor(vNg.y * 0.9), 3.0)), share = clamp(uGp.x + (level < 0.5 ? -uGf.z : uGf.z * 0.7), 0.0, 1.0);
    float on = lobby || strip || tall > 0.5 ? smoothstep(0.1, 0.8, uLit) : nOn(r, share, uGq.w);
    float dim = lobby || strip ? 1.0 : 0.55 + 0.6 * r2;
    // the room behind: from this point follow the view down to its floor or back to its far wall
    vec3 nh = normalize(vec3(n.x, 0.0, n.z)), T = vec3(-nh.z, 0.0, nh.x);
    float pt = dot(vNw, T), sg = dFdx(vNg.x) * dFdx(pt) + dFdy(vNg.x) * dFdy(pt) < 0.0 ? -1.0 : 1.0;
    float ru = dot(rd, T) * sg, ri = max(-dot(rd, nh), 0.05), ry = min(rd.y, -0.05), D = uGp.z;
    float py = fy - (y0 - 0.75), tF = py / -ry, tB = D / ri, tS = uGq.x > r2 ? 1e3 : (ru > 0.0 ? (W - pu) / ru : pu / max(-ru, 1e-3));
    float t = min(tF, min(tB, tS)), qu = pu + ru * t, qd = ri * t, px = fwidth(vNg.x), fine = 1.0 - smoothstep(0.25, 0.8, px);
    float v;
    if (t == tF) { vec2 c = vec2((qu + id * W) / 1.9, qd / 1.5), ci = floor(c), cf = fract(c);        // floor, with desks and shelves standing on it
      float d = step(0.42, nH(ci + fl)) * smoothstep(0.12, 0.2, cf.x) * smoothstep(0.88, 0.8, cf.x) * smoothstep(0.15, 0.25, cf.y) * smoothstep(0.9, 0.75, cf.y);
      v = mix(0.8, mix(0.8, 0.3 + 0.75 * nH(ci.yx + fl), d), fine); }
    else if (t == tB) { float s = nH(vec2(floor((qu + id * W) / 1.2), fl)); v = 0.92 + 0.2 * fine * (s - 0.6); }
    else v = 0.74;
    v *= mix(1.0, 0.62, qd / D) * (0.86 + 0.3 * clamp((fy - y0) / hgt, 0.0, 1.0));
    float pane = nH(vec2(floor(u / 1.5), fl + 2.0)); v *= 0.93 + 0.14 * pane * fine;                    // each pane a touch different
    v *= 1.0 - 0.45 * fine * (1.0 - smoothstep(0.03, 0.09 + px, abs(fract(u / 1.5 + 0.5) - 0.5) * 1.5)); // mullions
    float warm = clamp(uGq.y + (r2 - 0.5) * 0.7, 0.0, 1.0);
    if (uGq.z >= 0.0) warm = mix(warm, clamp(uGq.z + (r2 - 0.5) * 0.25, 0.0, 1.0), smoothstep(0.5, 0.88, dot(vec2(nh.x, -nh.z), uGf.xy)));
    vec3 col = lobby ? uGg : strip ? uGb : tall > 0.5 ? uGt : mix(uG1, uG2, warm) * uGp.w;
    vec3 idle = mix(uG1, uG2, uGq.y) * uGp.w * 0.035 * uLit;                                         // unlit rooms still catch the corridor
    if (tall > 0.5) v = 0.7 + 0.4 * smoothstep(0.1, 0.3, abs(fract((fy - vNg.y) / 1.05 + vNg.x * 0.18) - 0.5));   // stair flights
    return idle + col * v * dim * on;
  }`;
const glassHook = p => sh => {
  const w = p.windows, g = p.ground, f = p.front, s = p.strip;
  common(sh, { uG1: { value: lin(w.warm) }, uG2: { value: lin(w.cool) }, uGp: { value: new THREE.Vector4(w.share, w.bay, w.depth, w.bright) },
    uGq: { value: new THREE.Vector4(w.open, w.mix, f ? f.mix : -1, w.late) }, uGf: { value: new THREE.Vector3(...(f ? f.dir : [1, 0]), w.byFloor || 0) },
    uGg: { value: lin(g?.colour ?? 0, g?.bright ?? 0) }, uGr: { value: new THREE.Vector4(g?.top ?? -99, 0, 0, p.back ? 1 : 0) },
    uGs: { value: lin(p.spandrel?.colour ?? 0, p.spandrel?.bright ?? 0) }, uGt: { value: lin(p.stair?.colour ?? 0, p.stair?.bright ?? 0) },
    uGb: { value: lin(s?.colour ?? 0, s?.bright ?? 0) }, uGy: { value: new THREE.Vector4(...(s ? s.y : [999, 999, 999, 999])) } });
  sh.vertexShader = 'attribute vec4 aNite; varying vec4 vNg;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vNg = aNite;');
  // GLASS uses the helpers in PARS, so it goes after them
  sh.fragmentShader = sh.fragmentShader.replace(PARS, PARS + GLASS + '\n');
  atEnd(sh, `outgoingLight *= mix(1.0, 0.7, uNk); if (uLit > 0.0) outgoingLight += nGlass(nFace());`);
};
/* the Law library's dome: look through the glass onto its lit reading floors; above them the roof fades to blue */
const domeHook = p => sh => {
  const d = p.dome;
  common(sh, { uDc: { value: lin(d.colour, d.bright) }, uDb: { value: p.box }, uDt: { value: d.to } });
  decl(sh, 'uniform vec3 uDc; uniform mat3 uDb; uniform float uDt;');   // uDb: centre, half size
  atEnd(sh, `if (uLit > 0.0) {
    vec3 rd = nRay(), c = uDb[0], e = uDb[1]; float a = uDb[2].x;
    rd = vec3(rd.x * cos(a) - rd.z * sin(a), rd.y, rd.x * sin(a) + rd.z * cos(a));                    // into the model's axes
    float y0 = c.y - e.y, hy = (vNp.y - y0) / (2.0 * e.y), H = 4.1, k = floor((vNp.y - y0 - 0.4) / H), yf = y0 + 0.4 + k * H;
    float t = (vNp.y - yf) / max(-rd.y, 0.05); vec3 q = vNp + rd * t, m = (q - c) / e;
    float in1 = 1.0 - smoothstep(0.86, 0.97, dot(m, m)), ang = atan(m.z, m.x), rad = length(m.xz);
    float fine = 1.0 - smoothstep(0.3, 0.9, fwidth(vNp.y));
    float shelf = smoothstep(0.30, 0.46, abs(fract(ang * 9.0) - 0.5)) * smoothstep(0.42, 0.5, rad) * (0.6 + 0.4 * nH(vec2(floor(ang * 9.0), k)));     // bookshelves like spokes
    float v = mix(0.9, mix(1.12, 0.34, shelf), fine) * mix(0.8, 1.0, in1), lv = vNp.y - yf;
    v *= mix(1.0, mix(0.34, 1.0, smoothstep(0.35, 0.6, lv)) + 0.55 * smoothstep(H - 0.75, H - 0.35, lv) * smoothstep(H, H - 0.12, lv), fine);     // each slab's dark edge, the lit ceiling under it
    v *= 0.72 + 0.4 * nN(vec2(ang * 3.0 + k * 7.0, k));
    float up = 1.0 - smoothstep(uDt - 0.16, uDt + 0.12, hy + 0.03 * (nN(vNp.xz * 0.2) - 0.5));
    float pane = 0.9 + 0.2 * nH(vec2(floor(atan(vNp.z - c.z, vNp.x - c.x) * 11.5), floor((vNp.y - y0) / 1.5)));
    outgoingLight = mix(outgoingLight * mix(1.0, 0.8, uNk), outgoingLight * 0.25, up * uLit);
    outgoingLight += uDc * v * pane * mix(0.035, 1.0, up) * smoothstep(0.0, 1.0, uLit) + vec3(0.02, 0.085, 0.2) * (0.55 + 0.6 * pane * hy) * (1.0 - up) * uNk;
  }`);
};
/* the older simple buildings: their window map, lit room by room */
const plainHook = p => sh => {
  const w = p.windows, c = C(w.warm).lerp(C(w.cool), w.mix);
  common(sh, { uOc: { value: new THREE.Vector4(c.r, c.g, c.b, w.share) } }); decl(sh, 'uniform vec4 uOc;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `
    #ifdef USE_EMISSIVEMAP
    { vec3 g = texture2D(emissiveMap, vEmissiveMapUv).rgb; vec3 n = nFace(); vec2 id = floor(vec2(dot(vNw.xz, normalize(vec2(-n.z, n.x) + 1e-4)) / 5.0, vNw.y / 4.6));
      totalEmissiveRadiance = uLit > 0.0 && abs(n.y) < 0.6 ? uOc.rgb * g * (nOn(nH(id + 11.0), uOc.w, 0.6) * (0.3 + 0.35 * nH(id)) + 0.03 * uLit) : vec3(0.0); }
    #endif`);
  atEnd(sh, `outgoingLight += diffuseColor.rgb * nPool(nFace(), 6.0) * uLit * 1.4;`);
};
const lampHook = sh => { common(sh); atEnd(sh, 'outgoingLight += vec3(1.0, 0.95, 0.84) * 2.2 * uLit;'); };
/* outlines and other flat-coloured lines: no light falls on them, so they are dimmed by hand */
const lineHook = sh => { Object.assign(sh.uniforms, NU); sh.fragmentShader = 'uniform float uNk;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb *= mix(1.0, 0.22, uNk);'); };

/* every pane learns its floor (bottom and top of its band), how far along the wall it is, and a number of its own.
   Distances run along the glass itself, so a curved wall is divided as evenly as a straight one */
function bakeGlass(geo) {
  if (geo.attributes.aNite) return;
  const P = geo.attributes.position, I = geo.index, n = P.count, ids = new Map(), at = new Int32Array(n), pts = [];
  for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 100)},${Math.round(P.getY(i) * 100)},${Math.round(P.getZ(i) * 100)}`; if (!ids.has(k)) { ids.set(k, pts.length); pts.push([P.getX(i), P.getY(i), P.getZ(i)]); } at[i] = ids.get(k); }
  const adj = pts.map(() => []), N = I ? I.count : n;
  for (let t = 0; t < N; t += 3) { const q = [0, 1, 2].map(k => at[I ? I.getX(t + k) : t + k]); for (let k = 0; k < 3; k++) { const a = q[k], b = q[(k + 1) % 3]; adj[a].push(b); adj[b].push(a); } }
  const out = new Float32Array(n * 4), seen = new Int32Array(pts.length).fill(-1), comp = [];
  for (let s = 0; s < pts.length; s++) {
    if (seen[s] >= 0) continue;
    const c = comp.length, list = [s]; seen[s] = c; let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < list.length; i++) { const p = pts[list[i]]; y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); for (const b of adj[list[i]]) if (seen[b] < 0) { seen[b] = c; list.push(b); } }
    // start from an end of the strip: the point farthest from the middle
    let mx = 0, mz = 0; for (const i of list) { mx += pts[i][0] / list.length; mz += pts[i][2] / list.length; }
    const start = list.reduce((a, b) => Math.hypot(pts[b][0] - mx, pts[b][2] - mz) > Math.hypot(pts[a][0] - mx, pts[a][2] - mz) ? b : a, list[0]);
    const d = new Map(list.map(i => [i, Infinity])); d.set(start, 0); const q = [start];
    while (q.length) { const a = q.shift(), pa = pts[a]; for (const b of adj[a]) { const w = d.get(a) + Math.hypot(pts[b][0] - pa[0], pts[b][2] - pa[2]); if (w < d.get(b) - 1e-4) { d.set(b, w); q.push(b); } } }
    const x = Math.sin(mx * 12.9 + mz * 78.2 + y0 * 37.7) * 43758.5453; comp.push({ y0, y1, d, seed: x - Math.floor(x) });
  }
  for (let i = 0; i < n; i++) { const c = comp[seen[at[i]]]; out.set([c.d.get(at[i]), c.y0, c.y1, c.seed], i * 4); }
  geo.setAttribute('aNite', new THREE.BufferAttribute(out, 4));
}


/* ================================================================================================================== */
export function createNight({ renderer, scene, camera, GR, CAMPUS, addHook, DETAILED, shells, CUTS, state, washU, cineOn }) {
  /* ---------- the painted light ---------- */
  const [bx0, by0, bx1, by1] = GR.tex, SZ = 2048, kx = SZ / (bx1 - bx0), pc = document.createElement('canvas'); pc.width = pc.height = SZ;
  const pg = pc.getContext('2d'), LAMPS = window.LAMPS || [], extra = [];
  const X = x => (x - bx0) * kx, Y = y => (by1 - y) * kx, css = (h, a) => { const c = C(h); return `rgba(${c.getStyle().match(/\d+/g).slice(0, 3)},${a})`; };
  const poolTex = new THREE.CanvasTexture(pc); poolTex.colorSpace = THREE.SRGBColorSpace; poolTex.anisotropy = 4;
  function blob(x, y, r, col, a) {
    const g = pg.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * kx);
    for (const [s, k] of [[0, 1], [0.15, 0.82], [0.35, 0.5], [0.6, 0.2], [0.8, 0.06], [1, 0]]) g.addColorStop(s, css(col, a * k));
    pg.fillStyle = g; pg.fillRect(X(x) - r * kx, Y(y) - r * kx, 2 * r * kx, 2 * r * kx);
  }
  function paintPools() {
    pg.globalCompositeOperation = 'source-over'; pg.filter = 'none'; pg.fillStyle = '#000'; pg.fillRect(0, 0, SZ, SZ); pg.globalCompositeOperation = 'lighter';
    for (let i = 0; i < LAMPS.length; i += 2) blob(LAMPS[i], LAMPS[i + 1], STREET.radius, STREET.lamp, STREET.pool);
    for (const b of CAMPUS) {
      const s = b.id && NIGHT[b.id] && NIGHT[b.id].spill; if (!s) continue;
      pg.beginPath(); b.f.forEach(([x, y], i) => i ? pg.lineTo(X(x), Y(y)) : pg.moveTo(X(x), Y(y))); pg.closePath();
      pg.filter = `blur(${(s.width * 0.5 * kx).toFixed(1)}px)`; pg.strokeStyle = pg.fillStyle = css(s.colour, s.bright); pg.lineWidth = s.width * 0.9 * kx; pg.stroke(); pg.globalAlpha = 0.7; pg.fill(); pg.globalAlpha = 1;
    }
    pg.filter = 'none';
    for (const e of extra) blob(...e);
    poolTex.needsUpdate = true;
  }
  paintPools();
  const gz = new THREE.DataTexture(Uint16Array.from(GR.z, v => THREE.DataUtils.toHalfFloat(v)), GR.cols, GR.rows, THREE.RedFormat, THREE.HalfFloatType);
  gz.minFilter = gz.magFilter = THREE.LinearFilter; gz.unpackAlignment = 2; gz.needsUpdate = true;
  NU.uPool.value = poolTex; NU.uPGz.value = gz; NU.uPBox.value.set(bx0, by0, bx1 - bx0, by1 - by0);

  /* ---------- glow sprites: round, additive, sized in metres ---------- */
  const uPx = { value: 1 }, sets = [];               // sets: things that fade in with the lights and out with their building
  function glows(list, bid) {                        // [[x, y, z, colour, size m], ...]
    const g = new THREE.BufferGeometry(), pos = [], col = [], sz = [];
    for (const [x, y, z, c, s] of list) { const k = C(c); pos.push(x, y, z); col.push(k.r, k.g, k.b); sz.push(s); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sz, 1));
    const uK = { value: 0 };
    const m = new THREE.ShaderMaterial({ uniforms: { uPx, uK }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: `attribute float aS; attribute vec3 color; varying vec3 vC; uniform float uPx;
        void main() { vC = color; vec4 v = modelViewMatrix * vec4(position, 1.0); v.z += 1.6; gl_Position = projectionMatrix * v; gl_PointSize = max(aS * uPx, 3.0); }`,
      fragmentShader: `varying vec3 vC; uniform float uK;
        void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float a = exp(-r * r * 5.5) * 0.42 + exp(-r * r * 90.0) * 0.9; a *= 1.0 - smoothstep(0.7, 1.0, r);
          gl_FragColor = vec4(mix(vC, vec3(1.0), exp(-r * r * 60.0) * 0.7) * a * uK, 1.0); }` });
    const p = new THREE.Points(g, m); p.raycast = () => {}; p.renderOrder = 40; p.visible = false;
    sets.push({ o: p, bid, k: 0, set: v => { uK.value = v; } });
    return p;
  }
  function flat(mesh, bid, gain = 1) {               // a light line: plain bright colour
    mesh.raycast = () => {}; mesh.visible = false; mesh.renderOrder = 30; mesh.material.transparent = true; mesh.material.depthWrite = false; mesh.material.toneMapped = false;
    sets.push({ o: mesh, bid, k: 0, set: v => { mesh.material.opacity = v * gain; } }); return mesh;
  }
  /* street lamps: the head's glow, and a slim post that is only there with the light */
  const hG = (x, y) => { const c = Math.max(0, Math.min(GR.cols - 1.001, (x - GR.x0) / GR.cell)), r = Math.max(0, Math.min(GR.rows - 1.001, (y - GR.y0) / GR.cell)), i = Math.floor(r) * GR.cols + Math.floor(c), u = c % 1, v = r % 1, z = GR.z; return (z[i] * (1 - u) + z[i + 1] * u) * (1 - v) + (z[i + GR.cols] * (1 - u) + z[i + GR.cols + 1] * u) * v; };
  {
    const L = [], posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.11, STREET.height, 5), new THREE.MeshBasicMaterial({ color: 0x2b3242 }), LAMPS.length / 2), m4 = new THREE.Matrix4();
    for (let i = 0; i < LAMPS.length; i += 2) { const x = LAMPS[i], y = LAMPS[i + 1], z = hG(x, y); L.push([x, z + STREET.height, -y, STREET.lamp, STREET.glow]); posts.setMatrixAt(i / 2, m4.makeTranslation(x, z + STREET.height / 2, -y)); }
    if (L.length) { posts.frustumCulled = false; scene.add(glows(L), flat(posts)); }
  }

  /* ---------- materials ---------- */
  const seen = new WeakSet();
  function material(mt, o) {                         // called once for every material on the map that has no night look yet
    if (seen.has(mt)) return; seen.add(mt);          // by object, not by a mark in userData: clone() would copy the mark but not the shader
    if (mt.isShaderMaterial || mt.customProgramCacheKey().includes('nite')) return;
    if (mt.isLineBasicMaterial || mt.isLineDashedMaterial) { if (!mt.userData.keepLit) addHook(mt, 'niteLine', lineHook); return; }
    if (!(mt.isMeshLambertMaterial || mt.isMeshPhongMaterial)) return;
    addHook(mt, 'niteLand', landHook(mt.userData.dim ?? 1, mt.userData.reach ?? 6));
  }
  const classes = {
    bands: p => ({ wash: p.tower, beam: 1, near: p.walls }), stone: p => ({ wash: p.drum || p.tower, beam: 0.4, near: p.walls }), timber: p => ({ wash: p.timber, soffit: p.soffit, near: p.walls }),
    white: p => ({ soffit: p.soffit, near: p.walls, crown: p.crown }), concrete: p => ({ soffit: p.soffit, near: p.walls, crown: p.crown }), belly: p => ({ soffit: p.belly || p.soffit, near: p.belly, wash: p.belly && { ...p.belly, bright: p.belly.bright * 0.5, from: 3, fade: 7 } }),
    beige: p => ({ near: p.walls, crown: p.crown }), leaf: p => ({ hedge: p.hedge, reach: 8 }), bronze: p => ({ wash: { colour: 0xffb450, bright: 1.1, from: 0, fade: 14 } }),
  };
  function building(bid, m, name) {                  // a mesh of a detailed model, by its material's name
    const p = NIGHT[bid], mt = m.material; if (!p || mt.userData.nite || mt.isShaderMaterial) return;
    if (/glass_dome/.test(name)) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, c = b.getCenter(new THREE.Vector3()), e = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      mt.userData.nite = 1; addHook(mt, 'niteDome', domeHook({ ...p, box: new THREE.Matrix3().set(c.x, e.x, DETAILED[bid].rot, c.y, e.y, 0, c.z, e.z, 0) })); return; }
    if (/glass|skylight/.test(name) && !/guard|pale/.test(name)) {
      bakeGlass(m.geometry); mt.userData.nite = 1;
      const back = !/^glassdark/.test(name) && !(bid === 'law' && name === 'glass');     // only the clear glass shows rooms; the rest is lit from behind
      const q = /stair|canopy|skylight/.test(name) ? { ...p, stair: { ...p.stair, bright: p.stair.bright * (/skylight/.test(name) ? 0.45 : 1) }, spandrel: { colour: p.stair.colour, bright: /skylight/.test(name) ? 0.22 : 0.16 } } : p;
      addHook(mt, 'niteGlass', glassHook({ ...q, back })); return;
    }
    if (name === 'water') return;
    const look = wallOf(bid, name); if (!look) return;
    mt.userData.nite = 1; addHook(mt, 'niteWall', wallHook(look));
  }
  function wallOf(bid, name) {
    const p = NIGHT[bid], key = Object.keys(classes).find(k => name.startsWith(k)) || (name === 'site_grass' ? null : 'other');
    return key && { ...(key === 'other' ? {} : classes[key](p)), dark: bid === 'law' && /^(alu|white|dark)$/.test(name) ? new THREE.Vector4(-41.9, 21, -17, 18.6) : null };
  }
  function joined(bid, mt, parts, shadeU) { mt.userData.nite = 1; addHook(mt, 'niteJoin', joinHook(parts.map(p => p.colour), parts.map(p => p.shade), parts.map(p => wallValues(wallOf(bid, p.name))), shadeU)); }
  function plain(bid, mats) { for (const mt of mats) if (mt && NIGHT[bid] && !mt.userData.nite) { mt.userData.nite = 1; mt.emissive.set(0xffffff); mt.emissiveIntensity = 1; addHook(mt, 'nitePlain', plainHook(NIGHT[bid])); } }
  function blocks(mt) { mt.userData.nite = 1; addHook(mt, 'niteBlock', blockHook); }

  /* lamps strung along a mesh: vertices picked at an even spacing */
  function strung(m, g) {
    const P = m.geometry.attributes.position, L = [];
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (y < g.y[0] || y > g.y[1] || (g.top !== false && m.geometry.attributes.aNite && y < m.geometry.attributes.aNite.getZ(i) - 0.05)) continue; if (L.every(q => Math.hypot(q[0] - x, q[2] - z) > g.every)) L.push([x, y + (g.up || 0), z, g.colour, g.size]); }
    return L;
  }
  function overlays(bid, meshes, nameOf) {           // once a detailed model has loaded: its lamps and light lines
    const p = NIGHT[bid], D = DETAILED[bid]; if (!p) return;
    const grp = new THREE.Group(); grp.position.copy(D.shift); grp.rotation.y = D.rot || 0; scene.add(grp);
    const L = []; for (const g of p.glows || []) for (const m of meshes) if (nameOf(m).startsWith(g.on)) L.push(...strung(m, g));
    if (L.length) grp.add(glows(L, bid));
    if (bid === 'soa') zigzag(meshes.find(m => nameOf(m) === 'belly'), grp);
    grp.updateMatrixWorld(true);
  }
  /* SOA: three zigzag light lines across the underside of the auditorium, laid on the belly itself by casting rays up at it */
  function zigzag(belly, grp) {
    if (!belly) return;
    belly.geometry.computeBoundingBox(); const b = belly.geometry.boundingBox, ray = new THREE.Raycaster(), hit = new THREE.Mesh(belly.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), tri = [], up = new THREE.Vector3(0, 1, 0);
    const on = (x, z) => { ray.set(new THREE.Vector3(x, b.min.y - 5, z), up); const h = ray.intersectObject(hit)[0]; return h ? h.point.y - 0.12 : null; };
    const n = 13, w = 0.16;
    for (let line = 0; line < 4; line++) {
      let prev = null;
      for (let i = 0; i <= n * 6; i++) {             // zigzag along the belly, in short pieces that follow its curve
        const s = i / 6, z = b.min.z + 1.5 + (b.max.z - b.min.z - 3) * i / (n * 6), saw = Math.abs((s % 2) - 1) - 0.5, x = b.min.x + (b.max.x - b.min.x) * (0.17 + line * 0.22) + saw * 1.1, y = on(x, z);
        const q = y == null ? null : [x, y, z];
        if (prev && q) { const dx = q[0] - prev[0], dz = q[2] - prev[2], l = Math.hypot(dx, dz), ax = -dz / l * w, az = dx / l * w, A = [prev[0] + ax, prev[1], prev[2] + az], B = [prev[0] - ax, prev[1], prev[2] - az], E = [q[0] + ax, q[1], q[2] + az], F = [q[0] - ax, q[1], q[2] - az]; tri.push(...A, ...B, ...E, ...B, ...F, ...E); }
        prev = q;
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    grp.add(flat(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })), 'soa'));
  }

  /* ---------- Campus Green: its lamps, and a strip of light under every step of the amphitheatre ---------- */
  function green(meshes, kindOf, at, y, front) {
    const G = STREET.green, grp = new THREE.Group(); grp.position.set(at.x, y, -at.y); scene.add(grp);
    const L = [];
    for (const m of meshes) {
      const k = kindOf(m), geo = m.geometry;
      if (k === 'lamp') {
        m.material.userData.nite = 1; addHook(m.material, 'niteLamp', lampHook); bakeGlass(geo);
        const A = geo.attributes.aNite, P = geo.attributes.position, by = new Map();
        for (let i = 0; i < P.count; i++) { const key = A.getW(i).toFixed(5); if (!by.has(key)) by.set(key, []); by.get(key).push(i); }
        for (const l of by.values()) {
          let x = 0, z = 0; for (const i of l) { x += P.getX(i) / l.length; z += P.getZ(i) / l.length; }
          const y0 = A.getY(l[0]), y1 = A.getZ(l[0]), post = y1 - y0 > 0.5;
          L.push([x, post ? y1 - 0.2 : y1 + 0.1, z, G.lamp, post ? 4.2 : 2.6]); extra.push([x + at.x, -z + at.y, post ? 13 : 8, G.lamp, post ? G.pool : G.pool * 1.15]);
        }
      }
      if (k === 'seat') grp.add(strips(geo));
    }
    if (front) waterfront(meshes, kindOf, front, at, grp, L);
    // soft light on the pools' coping and the lawn's middle
    for (const [x, y, q, a] of [[-12, 13, 20, 0.24], [2, 0, 26, 0.2], [18, 12, 24, 0.18], [12, 22, 22, 0.17], [-24, 26, 20, 0.18], [28, -4, 24, 0.16], [-30, 8, 18, 0.16]]) extra.push([at.x + x, at.y + y, q, 0xeaf08c, a]);
    if (L.length) grp.add(glows(L, 'green'));
    paintPools();
  }
  function strips(geo) {
    const P = geo.attributes.position, I = geo.index, key = i => `${P.getX(i).toFixed(2)},${P.getY(i).toFixed(2)},${P.getZ(i).toFixed(2)}`, E = new Map();
    for (let t = 0; t < I.count; t += 3) for (let k = 0; k < 3; k++) { const a = I.getX(t + k), b = I.getX(t + (k + 1) % 3), ka = key(a), kb = key(b), e = ka < kb ? ka + '|' + kb : kb + '|' + ka; E.has(e) ? E.set(e, null) : E.set(e, [a, b]); }
    // the steps are arcs round the stage: find their centre (least squares circle through the outermost step), then keep each step's inner edge
    const edges = [...E.values()].filter(Boolean).map(([a, b]) => [P.getX(a), P.getY(a), P.getZ(a), P.getX(b), P.getY(b), P.getZ(b)]);
    let S = null; { const pts = []; const top = Math.max(...edges.map(e => e[1])); for (const e of edges) if (e[1] > top - 0.15) pts.push([e[0], e[2]]);
      const cx0 = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      // two rings lie in one step: take the centre that makes the radii cluster best
      let best = Infinity; for (let r = 0, w = 12, c = [cx0, cz0]; r < 5; r++, w /= 3) { const o = c; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = o[0] + i * w / 4, z = o[1] + j * w / 4, d = pts.map(p => Math.hypot(p[0] - x, p[1] - z)).sort((a, b) => a - b), h = d.length >> 1; let v = 0; for (const part of [d.slice(0, h), d.slice(h)]) { const m = part[part.length >> 1]; for (const q of part) v += Math.min(1, Math.abs(q - m)); } if (v < best) { best = v; c = [x, z]; } } S = c; } }
    const rad = (x, z) => Math.hypot(x - S[0], z - S[1]), lev = new Map(), pos = [], a = [];
    for (const e of edges) { const y = Math.round((e[1] + e[4]) * 2.5); (lev.get(y) || lev.set(y, []).get(y)).push(e); }
    for (const l of lev.values()) {
      const arc = l.filter(e => Math.abs(rad(e[0], e[2]) - rad(e[3], e[5])) < 0.3 * Math.hypot(e[0] - e[3], e[2] - e[5])), rs = arc.map(e => rad(e[0], e[2])).sort((p, q) => p - q), mid = (rs[0] + rs[rs.length - 1]) / 2;
      for (const e of arc) {
        if (rad(e[0], e[2]) > mid) continue;
        const inw = (x, z, d) => { const r = rad(x, z) || 1; return [x + (S[0] - x) / r * d, z + (S[1] - z) / r * d]; }, W = 0.85;
        const [ax, az] = inw(e[0], e[2], 0.02), [bx, bz] = inw(e[3], e[5], 0.02), [cx, cz] = inw(e[0], e[2], W), [dx, dz] = inw(e[3], e[5], W), ya = e[1] + 0.05, yb = e[4] + 0.05;
        pos.push(ax, ya, az, bx, yb, bz, cx, ya - 0.05, cz, bx, yb, bz, dx, yb - 0.05, dz, cx, ya - 0.05, cz); a.push(1, 1, 0, 1, 0, 0);
      }
    }
    return strip(pos, a, STREET.green.strip, STREET.green.strips);
  }
  function strip(pos, a, colour, gain) {              // light lying on the ground: aA 1 at the lamp's edge, 0 where it has died away
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 1));
    const uK = { value: 0 }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uK, uC: { value: C(colour) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -40,
      vertexShader: 'attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; uniform float uK; uniform vec3 uC; void main() { gl_FragColor = vec4(mix(uC, vec3(1.0), smoothstep(0.86, 0.95, vA) * 0.8) * (pow(max(vA, 0.0), 2.2) * 0.5 + smoothstep(0.84, 0.92, vA) * 0.55) * uK, 1.0); }' }));
    m.raycast = () => {}; m.renderOrder = 35; m.visible = false; sets.push({ o: m, bid: 'green', k: 0, set: v => { uK.value = v * gain; } });
    return m;
  }

  /* ---------- the waterfront: everything is placed from the model's own edges, in the pool's frame (u along it, v across, towards the road) ---------- */
  function waterfront(meshes, kindOf, F, at, grp, L) {
    const G = STREET.water, byKind = {}, V = new THREE.Vector3(), X = (u, v) => [F.x + u * F.ux - v * F.uy, F.y + u * F.uy + v * F.ux];
    for (const m of meshes) {
      const P = m.geometry.attributes.position, l = byKind[kindOf(m)] ||= [];
      for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i); const dx = V.x - F.x, dy = -V.z - F.y, u = dx * F.ux + dy * F.uy, v = -dx * F.uy + dy * F.ux; if (Math.abs(u) < 46 && Math.abs(v) < 22) l.push([u, v, V.y]); }
    }
    // the height of an edge along u (or along v), from the vertices that lie on it; null if the model has no such edge
    const edge = (kind, near) => { const m = new Map(); for (const [u, v, y] of byKind[kind] || []) { const k = near(u, v); if (k != null) { const q = Math.round(k * 5) / 5; m.set(q, Math.max(m.get(q) ?? -1e9, y)); } }
      const p = [...m].sort((a, b) => a[0] - b[0]); if (p.length < 2) return null;
      return k => { let i = 0; while (i < p.length - 2 && k > p[i + 1][0]) i++; const f = Math.max(0, Math.min(1, (k - p[i][0]) / (p[i + 1][0] - p[i][0]))); return p[i][1] + (p[i + 1][1] - p[i][1]) * f; }; };
    const pos = [], a = [];
    const run = (h, u0, u1, v0, w) => {               // a strip along u at v0, its light dying away over w metres
      if (!h) return; const n = Math.max(1, Math.round((u1 - u0) / 2));
      for (let i = 0; i < n; i++) { const p = [u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n], q = []; for (const v of [v0, v0 + w]) for (const u of p) { const [x, y] = X(u, v); q.push([x, h(u) + 0.05, -y]); }
        pos.push(...q[0], ...q[1], ...q[2], ...q[1], ...q[3], ...q[2]); a.push(1, 1, 0, 1, 0, 0); }
    };
    // the terraces down to the road, grass at both ends and wet stone in the middle: a strip under every step
    for (const v0 of [13.0, 13.6, 14.2, 14.8]) for (const [kind, spans] of [['lawn', [[-43, -21], [21, 43]]], ['wf_wet', [[-20.5, -14], [-12, 12], [14, 20.5]]]])
      for (const [u0, u1] of spans) run(edge(kind, (u, v) => Math.abs(v - v0) < 0.09 && u > u0 - 0.6 && u < u1 + 0.6 ? u : null), u0, u1, v0, 0.48);
    // round the big pool, under the timber edge
    for (const s of [-1, 1]) run(edge('wf_shallow', (u, v) => Math.abs(v - s * 9.2) < 0.3 ? u : null), -30.5, 30.5, s * 8.25, s * 0.9);
    if (pos.length) grp.add(strip(pos, a, G.strip, G.strips));
    const lamp = (u, v, y, size, r) => { const [x, z] = X(u, v); L.push([x, y, -z, G.lamp, size]); if (r) extra.push([x + at.x, z + at.y, r, G.lamp, G.pool]); };
    for (const c of [-13, 13]) { const h = edge('glass_bridge', (u, v) => Math.abs(u - c) < 1.3 ? v : null); if (h) for (const s of [-0.85, 0.85]) for (let v = -7; v <= 7.1; v += 2.8) lamp(c + s, v, h(v) + 0.12, G.size * 0.6, 0); }      // both bridges
    for (const s of [-1, 1]) { const h = edge('granite_grey', (u, v) => u * s > 32.5 && u * s < 40.5 && Math.abs(v) < 6.6 ? v : null); if (h) for (const [u, v] of [[34, -5.6], [34, 0], [34, 5.6], [39.6, -5.6], [39.6, 5.6]]) lamp(u * s, v, h(v) + 0.35, G.size * 0.8, 6); }      // the decks at the ends
    for (let u = -28; u <= 28.1; u += 8) { const [x, z] = X(u, -11.6); lamp(u, -11.6, hG(x + at.x, z + at.y) - grp.position.y + 0.7, G.size, 9); }      // bollards along the walkway
    for (let u = -24; u <= 24; u += 12) for (const v of [-10, 11]) { const [x, z] = X(u, v); extra.push([x + at.x, z + at.y, 11, G.sheen, 0.13]); }      // what the lit water throws back on the stone
  }

  /* ---------- the sky behind the map ---------- */
  const back = new THREE.Scene(), backCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); let sky;
  { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { uLo: NU.uNSkyLo, uHi: NU.uNSkyHi, uNk: NU.uNk, uAsp: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform vec3 uLo, uHi; uniform float uNk;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main() { vec3 c = mix(uLo, uHi, smoothstep(0.35, 1.0, vUv.y)); c += (h(gl_FragCoord.xy) - 0.5) / 200.0; gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }` })); q.frustumCulled = false; q.renderOrder = -1e6; q.raycast = () => {}; back.add(sky = q); }

  /* ---------- bloom over the finished picture: bright parts, shrunk and blurred three times, added back ---------- */
  const bs = new THREE.Vector2(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad);
  const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', mk = (u, f, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...o });
  const down = mk({ t: { value: null }, p: { value: new THREE.Vector2() }, cut: { value: 1 } }, `uniform sampler2D t; uniform vec2 p; uniform float cut; varying vec2 vUv;
    vec3 s(vec2 o) { vec3 c = texture2D(t, vUv + o * p).rgb; if (cut > 0.5) { c *= c; float m = max(c.r, max(c.g, c.b)); c *= smoothstep(0.3, 0.8, m); } return c; }
    void main() { gl_FragColor = vec4((s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1)) + s(vec2(0)) * 2.0) / 6.0, 1.0); }`);
  const blur = mk({ t: { value: null }, d: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 d; varying vec2 vUv;
    void main() { gl_FragColor = vec4(texture2D(t, vUv).rgb * 0.227 + (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316 + (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.0703, 1.0); }`);
  const add = mk({ a: { value: null }, b: { value: null }, c: { value: null }, k: { value: 0 } }, `uniform sampler2D a, b, c; uniform float k; varying vec2 vUv;
    void main() { gl_FragColor = vec4((texture2D(a, vUv).rgb * 0.4 + texture2D(b, vUv).rgb * 0.55 + texture2D(c, vUv).rgb * 0.6) * k, 1.0); }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, transparent: true });   // screen: never blows out
  const fine = { shot: null, RT: [] }, rough = [];           // rough[i]: the same, for each coarser size (render's share)
  const raw = mk({ t: { value: null } }, 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }');
  function snap() {                                  // copy the picture so far (before the bloom)
    renderer.getDrawingBufferSize(bs);
    if (!fine.shot || fine.shot.image.width !== bs.x || fine.shot.image.height !== bs.y) { fine.shot?.dispose(); fine.shot = new THREE.FramebufferTexture(bs.x, bs.y); fine.shot.minFilter = fine.shot.magFilter = THREE.LinearFilter; }
    renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(fine.shot);
  }
  const pass = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); renderer.render(qs, backCam); };
  function bloom(k, of = fine) {                     // of a picture that has been copied
    const w = of.shot.image.width, h = of.shot.image.height, RT = of.RT; if (w < 16 || h < 16) return;
    if (RT[0]?.width !== Math.ceil(w / 4) || RT[0].height !== Math.ceil(h / 4)) for (let i = 0; i < 6; i++) { RT[i] ||= new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType }); const s = 4 * 2 ** (i >> 1); RT[i].setSize(Math.ceil(w / s), Math.ceil(h / s)); }
    const auto = renderer.autoClear; renderer.autoClear = false;
    let src = of.shot, sw = w, sh = h;
    for (let i = 0; i < 3; i++) {
      const A = RT[i * 2], B = RT[i * 2 + 1];
      down.uniforms.t.value = src; down.uniforms.p.value.set(1 / sw, 1 / sh); down.uniforms.cut.value = i ? 0 : 1; pass(down, A);
      for (const [f, t, x, y] of [[A, B, 1, 0], [B, A, 0, 1]]) { blur.uniforms.t.value = f.texture; blur.uniforms.d.value.set(x / A.width, y / A.height); pass(blur, t); }
      src = A.texture; sw = A.width; sh = A.height;
    }
    add.uniforms.a.value = RT[0].texture; add.uniforms.b.value = RT[2].texture; add.uniforms.c.value = RT[4].texture; add.uniforms.k.value = k; pass(add, null);
    renderer.autoClear = auto;
  }

  /* ---------- the hour ---------- */
  const A = new THREE.Color(), out = { sky: C(0xdce7ef), hemi: C(0), ground: C(0), hemiI: 1, amb: 0.2, exposure: 1, sun: C(0), sunI: 0, az: 0, el: 45, dusk: 0 };
  // day: the look the map has at this hour by day { hemi, ground, hemiI, amb, exposure, sun, sunI, az, el, sky }; returns the same, blended into the night
  function setHour(h, day) {
    const dark = ss(17.3, 18.9, h) * (1 - ss(30.0, 31, h)), n = Math.min(ss(17.9, 19.5, h), 1 - ss(29.4, 30.8, h));
    NU.uNk.value = n; NU.uLit.value = Math.min(ss(17.95, 18.8, h), 1 - ss(29.9, 30.85, h)); NU.uLate.value = ss(21.8, 26, h); out.dusk = n;
    let i = 0; while (i < KEYS.length - 2 && h > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], f = ss(0, 1, (h - a[0]) / (b[0] - a[0]));
    const col = (k, base, to) => to.copy(base).lerp(A.set(a[k]).lerp(_b.set(b[k]), f), dark), num = (k, base) => base + (a[k] + (b[k] - a[k]) * f - base) * dark;
    col(1, day.sky, NU.uNSkyLo.value); col(2, day.sky, NU.uNSkyHi.value); out.sky.copy(NU.uNSkyLo.value);
    col(3, day.hemi, out.hemi); col(4, day.ground, out.ground); out.hemiI = num(5, day.hemiI); out.amb = num(6, day.amb); out.exposure = num(7, day.exposure);
    // the sun sinks and reddens, goes out, and the same light comes back as the moon
    const sunK = 1 - ss(17.6, 19.2, h) + ss(29.95, 31, h), moon = Math.min(ss(19.6, 21.2, h), 1 - ss(28.6, 29.85, h));
    if (h > 19.58 && h < 29.9) { out.sun.set(0xa9c2ff); out.sunI = 0.95 * moon; const m = (h - 19.58) / 10.32; out.az = 118 + 74 * m; out.el = 44 + 14 * Math.sin(Math.PI * m); }
    else { out.sun.copy(day.sun).lerp(A.set(0xff9a70).lerp(_b.set(0xc79ad8), ss(18.4, 19.2, h)), dark * 0.85); out.sunI = day.sunI * sunK; out.az = day.az; out.el = Math.max(3, day.el); }
    return out;
  }
  const _b = new THREE.Color();
  function off() { NU.uNk.value = NU.uLit.value = NU.uLate.value = 0; }

  /* every frame: overlays follow the lights and their buildings */
  let greenOn = () => true;
  function step(dt, share = 1) {
    NU.uNWash.value = washU.value; renderer.getDrawingBufferSize(bs); uPx.value = share * bs.y * camera.zoom / (camera.top - camera.bottom);
    let moving = false;
    for (const s of sets) {
      let t = 1 - washU.value * 0.85;
      if (s.bid === 'green') t *= greenOn() ? 1 : 0;
      else if (s.bid) { const D = DETAILED[s.bid], g = shells[s.bid] && shells[s.bid][0]; t = D.shown !== 'detail' || !g || !g.visible || (CUTS[s.bid] && CUTS[s.bid].on) || state.b === s.bid ? 0 : Math.max(0, ((g.userData.fade ?? 1) - 0.28) / 0.72); }
      if (s.k !== t) moving = true;
      s.k += (t - s.k) * (1 - Math.exp(-dt / 160)); if (Math.abs(t - s.k) < 0.004) s.k = t;
      const v = s.k * ss(0.15, 1, NU.uLit.value); s.o.visible = v > 0.002; if (s.o.visible) s.set(v);
    }
    return moving && NU.uLit.value > 0;             // true while any of them is fading
  }
  // the plain renderer, by day and by night. keep: hold on to the picture, so that the next frames can redraw parts of it.
  // patches: [{ x, y, w, h (pixels, from the bottom left), layer }]: the kept picture, with only these parts drawn again
  // share: under 1, the map is drawn at that part of the size and stretched over the canvas (slow devices, while it moves)
  function render(keep, patches, share = 1) {
    const dark = NU.uNk.value > 0 || NU.uLit.value > 0, auto = renderer.autoClear;
    const all = () => { if (dark) { renderer.autoClear = false; renderer.render(back, backCam); } renderer.render(scene, camera); };
    if (share < 1) {
      let to = rough.find(r => r.share === share); if (!to) rough.push(to = { share, rt: null, RT: [] });
      renderer.getDrawingBufferSize(bs); const w = Math.round(bs.x * share), h = Math.round(bs.y * share);
      if (!to.rt) {                                  // marked as an XR target: three.js then draws it with the very shaders it uses for the canvas (same colours, nothing to compile; RGBA8: the shaders have already made the colours ready for the screen)
        to.rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, stencilBuffer: true, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', resolveDepthBuffer: false, resolveStencilBuffer: false }); to.rt.isXRRenderTarget = true;
      } else if (to.rt.width !== w || to.rt.height !== h) to.rt.setSize(w, h);
      to.shot = to.rt.texture;
      if (dark) scene.add(sky);                      // in one go with the map: a target's picture does not last from one render to the next
      renderer.setRenderTarget(to.rt); renderer.render(scene, camera); if (dark) back.add(sky);
      renderer.autoClear = false; raw.uniforms.t.value = to.shot; pass(raw, null); renderer.autoClear = auto;
      const k = dark ? STREET.bloom * NU.uLit.value * NU.uNk.value * (1 - washU.value) : 0; if (k > 0.004) bloom(k, to);
      return;
    }
    if (patches) {
      const pr = renderer.getPixelRatio(), was = camera.layers.mask; renderer.autoClear = false; raw.uniforms.t.value = fine.shot; pass(raw, null); renderer.setScissorTest(true);
      for (const p of patches) { renderer.setScissor(p.x / pr, p.y / pr, p.w / pr, p.h / pr); renderer.clear(); camera.layers.set(p.layer); all(); camera.layers.mask = was; }
      renderer.setScissorTest(false);
    } else { if (dark) renderer.render(back, backCam); renderer.autoClear = auto && !dark; renderer.render(scene, camera); }
    renderer.autoClear = auto;
    const k = dark ? STREET.bloom * NU.uLit.value * NU.uNk.value * (1 - washU.value) : 0;
    if (k > 0.004) { snap(); bloom(k); } else if (keep) snap();
  }
  return { material, building, joined, plain, blocks, overlays, green, setHour, off, step, render, setGreen: f => { greenOn = f; } };
}
