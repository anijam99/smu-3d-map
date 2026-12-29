// SMU campus, floor by floor. Visual language after campus-world-model (MIT): light
// orthographic map, dark glass UI, buildings opened as cut-aways with the plan of the
// chosen storey as low-walled room boxes. Plans: tools/plans/*.py -> geo.js (metres,
// registered to the OpenStreetMap footprints in campus.js).
import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
// the browser may hold an index.html older than this script (its settings would be missing): fetch it afresh, once
if (!document.querySelector('#btnSearch') && !sessionStorage.getItem('smu.fresh')) {
  sessionStorage.setItem('smu.fresh', '1');
  await fetch(location.pathname, { cache: 'reload' }); location.reload();
  await new Promise(() => {});
}
sessionStorage.removeItem('smu.fresh');
// Every file is checked with the server before use (a 304 if it has not changed), so a rebuild always shows and a reload
// downloads only what changed. index.html starts the first ones; the page's own copy of a checked file then comes from the cache
const fresh = u => (window.FRESH ||= {})[u] ||= window.GET ? GET(u) : fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.arrayBuffer(); });
const mine = async u => { await fresh(u).catch(() => {}); delete window.FRESH[u]; return import('./' + u); };
const [{ createDof }, { createNight, NU, PARTS_MAX }, { cineHook }, { createSearch }] = await Promise.all(['dof.js', 'night.js', 'cinehook.js', 'search.js'].map(mine));     // night.js: everything after dark; its settings table is at the top of that file
async function loadGLB(u) {
  const { GLTFLoader } = await import('./vendor/addons/loaders/GLTFLoader.js');
  const got = fresh(u); delete window.FRESH[u]; const data = await got;           // used once: do not keep it in memory
  return new GLTFLoader().parseAsync(data, u.replace(/[^/]*$/, ''));
}
function loadTex(u, done) {            // a texture whose picture arrives when it has been checked
  const t = new THREE.Texture();
  fresh(u).catch(() => {}).then(() => { delete window.FRESH[u]; new THREE.ImageLoader().load(u, img => { t.image = img; t.needsUpdate = true; done(); }); });
  return t;
}

const CAMPUS = window.CAMPUS, GEO = window.GEO || {};
const BLD = [
  { id: 'soe', short: 'School of Economics', code: 'SOE / SCIS2', name: 'School of Economics / School of Computing & Information Systems 2', levels: ['B1', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'] },
  { id: 'lks', short: 'Li Ka Shing Library', code: 'LKS', name: 'Li Ka Shing Library', levels: ['B1', 'L1', 'L2', 'L3', 'L4', 'L5'] },
  { id: 'scis1', short: 'School of Computing', code: 'SCIS1', name: 'School of Computing & Information Systems 1', levels: ['B1', 'MEZZ', 'L1', 'L2', 'L3', 'L4', 'L5'] },
  { id: 'soss', short: 'Social Sciences', code: 'SOSS / CIS', name: 'School of Social Sciences / College of Integrative Studies', levels: ['B2', 'B1', 'L1', 'L2', 'L3', 'L4', 'L5'] },
  { id: 'lkcsb', short: 'School of Business', code: 'LKCSB', name: 'Lee Kong Chian School of Business', levels: ['B2', 'B1', 'L1', 'L2', 'L3', 'L4', 'L5'] },
  { id: 'soa', short: 'School of Accountancy', code: 'SOA', name: 'School of Accountancy', levels: ['B2', 'B1', 'L1', 'L2', 'L3', 'L4', 'L5'] },
  { id: 'conx', short: 'Connexion', code: 'Connexion', name: 'SMU Connexion', levels: ['L1', 'L2', 'L3', 'L4', 'L5'] },
  { id: 'law', short: 'School of Law', code: 'Law', name: 'Yong Pung How School of Law & Kwa Geok Choo Library', levels: ['B2', 'B1', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6'] },
  { id: 'admin', short: 'Administration', code: 'Admin', name: 'SMU Administration Building', levels: ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'L12', 'L13', 'L14'] },
  // not a building: the five connected basements on one plan (tools/basement.py). of: the buildings it lies under
  { id: 'b1', short: 'Connected Basement 1', code: 'B1', name: 'Connected Basement 1', of: ['soe', 'scis1', 'lks', 'soa', 'lkcsb'], levels: ['B1'] },
];
const BY = Object.fromEntries(BLD.map(b => [b.id, b]));
const isOpen = id => state.b === id || !!(state.b && BY[state.b].of?.includes(id));      // is this building, or a plan that runs under it, open?

/* ---------- palette (day / night) ---------- */
const PAL = {
  day: { sky: 0xdce7ef, ground: 0xe8e3d6, wall: 0xffffff, roof: 0xffffff, ctxWall: 0xd5dbe2, ctx: 0xe6eaef, ghost: 0xfdfbf6, edge: 0x857a67, accent: 0x0a84ff, hover: 0x7cb9ff,
    slab: 0xf6f0e2, slabBelow: 0xd6d0c4, planWall: 0xfaf6eb, roomEdge: 0x463f36, hemi: 1.35, sun: 0xffe2b8, sunI: 2.6, az: 35, el: 36, win: 0, tree: 0x81a96e },
  night: { sky: 0x0d1728, ground: 0x192639, wall: 0x7b8fae, roof: 0x8a7a80, ctxWall: 0x2c3b4c, ctx: 0x33445a, ghost: 0x6985b1, edge: 0x9ab1d2, accent: 0xffaf4b, hover: 0xffcc82,
    slab: 0x384f73, slabBelow: 0x273b58, planWall: 0x6985b1, roomEdge: 0xd7e4f5, hemi: 1.9, sun: 0xb0c5f1, sunI: 1.25, az: 300, el: 42, win: 0.85, tree: 0x285a44 },
};
const KIND = {
  lecture: { n: 'Lecture theatre', day: 0xe47a54, night: 0xeb8659 },
  teaching: { n: 'Classroom / meeting room', day: 0xeeb154, night: 0xe9ad52 },
  computer: { n: 'Computer lab', day: 0x5a9fb9, night: 0x59acca },
  lab: { n: 'Lab / research', day: 0x73b17d, night: 0x67b879 },
  studio: { n: 'Studio', day: 0xb686be, night: 0xbd8bc8 },
  study: { n: 'Study room', day: 0x8b98e2, night: 0x8f9fec },
  library: { n: 'Library', day: 0xa78877, night: 0xb59885 },
  hub: { n: 'Lounge / other room', day: 0xe785a9, night: 0xf08eb1 },
  green: { n: 'Outdoor terrace / garden', day: 0xa6be49, night: 0xa3bc52 },
  pool: { n: 'Swimming pool', day: 0x2f9be6, night: 0x3aa6f0 },
  other: { n: 'Printing / pantry', day: 0xb2bac5, night: 0x8293a9 },
};
function kindOf(r) {
  const t = r.t || '';
  if (r.k === 'green') return /Swimming Pool/.test(t) ? 'pool' : 'green';
  if (r.k === 'gsr' || /Study Lounge|Study Room|Study Booth/.test(t)) return 'study';
  if (r.k === 'lab') return /Comput/.test(t) ? 'computer' : 'lab';
  if (/Theatre/.test(t)) return 'lecture';
  if (/Studio|Music|Drama|Arts/.test(t)) return 'studio';
  if (r.k === 'office' || /Office|Library/.test(t)) return 'library';
  if (/Lounge|Gallery|Centre|Hub|Café|Cafe|Space/.test(t)) return 'hub';
  if (r.k === 'room' && /Seminar|Classroom|Meeting|Room \d|Lab/.test(t)) return 'teaching';
  if (r.k === 'room' && !/Printing|Printer|Pantry|Mother|Store/.test(t)) return 'hub';
  return 'other';
}
const LOW = new Set(['service', 'stair', 'lift', 'esc', 'store', 'wc', 'open', 'park', 'office']);   // unnamed spaces: low pale walls
// Spaces that are not learning rooms take a pale tint
// by type inside light walls; learning rooms are walled in their own kind colour.
const SPACE = { office: 0xdcc598, toilet: 0xb4cfe5, stairs: 0xb5aea8, amenity: 0xeebdc9, other: 0xe0d8c4 };
const spaceOf = rm => rm.k === 'wc' ? 'toilet' : rm.k === 'stair' || rm.k === 'esc' || rm.k === 'lift' ? 'stairs'
  : rm.k === 'office' ? 'office' : LOW.has(rm.k) ? 'other' : null;
const SPACE_N = { office: 'Office', toilet: 'Toilets', stairs: 'Stairs / lifts', other: 'Service / open area' };
// a room's colour and name, the same in the 3D floor, the small plan, the legend and the room card
const catOf = rm => { const s = spaceOf(rm), k = s || kindOf(rm); return { key: (s ? 's-' : '') + k, n: s ? SPACE_N[s] : KIND[k].n, hex: '#' + new THREE.Color(s ? SPACE[s] : KIND[k][mode]).getHexString(), space: !!s }; };
const CAT_ORDER = ['lecture', 'teaching', 'computer', 'lab', 'studio', 'study', 'library', 'hub', 'green', 'pool', 'other', 's-office', 's-toilet', 's-stairs', 's-other'];
const SIGN = { stair: 'stairs', esc: 'esc', lift: 'lift', wc: 'toilet' };
const SIGN_N = { stairs: 'Stairs', esc: 'Escalator', lift: 'Lift', toilet: 'Toilets' };
// glyphs on a 24-unit square, all drawn for this map
const GLYPH = {
  stairs: '<path d="M2 22v-4.2h5v-4.2h5V9.4h5V5.2h5V22z" fill="currentColor"/><path d="M2.6 11.6L12.4 3.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  esc: '<path d="M1.5 20.5H7L17 9.5h5.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 11.5l7-7.5M11.8 9V3.7H6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  lift: '<path d="M1 2.5h4.7v19H1zM7.3 2.5H12v19H7.3z" fill="currentColor"/><path d="M15.2 9.2l3.8-4.7 3.8 4.7M15.2 14.8l3.8 4.7 3.8-4.7" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>',
  toilet: '<g fill="currentColor"><rect x="3" y="2" width="6" height="9.4" rx="1.4"/><rect x="3" y="12.4" width="18.5" height="2.6" rx="1.3"/><path d="M5 16h15c-.5 2.6-2.5 4.3-5.2 4.7V22.5H7.2v-2.4C5.9 19.2 5.1 17.8 5 16z"/></g>',
};
let mode = 'day';
const P = () => PAL[mode];

/* ---------- renderer, camera, controls ---------- */
const $ = s => document.querySelector(s);
const canvas = $('#gl'), labelsEl = $('#labels');
let renderer, started = false;            // started: the page's link has been read, so the link can be written again
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: true }); }
catch (e) {
  console.warn(e); window.LOADER?.stop('This browser could not start 3D, which the map needs. Close other tabs or restart the browser, check that graphics acceleration is on in its settings, or try another browser.', 'Try again');
  await new Promise(() => {});
}
// The browser can drop the 3D view (short of memory, a driver restart, a phone waking up). What the map keeps on the graphics card
// is gone then, so the page is loaded again, with the same building, floor and room from its link (LOADER.crashed in index.html)
function lost() { renderer.setAnimationLoop(null); if (started) syncHash(); window.LOADER?.crashed(); }
canvas.addEventListener('webglcontextlost', lost);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;   // filmic roll-off on the bright roofs, colours kept
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.autoUpdate = false;
renderer.localClippingEnabled = true;     // the open building is cut just above its open floor (cut-away view)
const scene = new THREE.Scene();
// The map is drawn only when something on it has changed. Moving things (camera, fades, floors, the sun) are noticed by the
// loop at the bottom; whatever else alters the picture calls touch(), or it will not show until the next change
let dirty = 2;
const touch = () => { dirty = 2; };          // two frames: some steps finish one frame after they are asked for
const VIEW_H = 1000;
const MIN_ZOOM = 1.26;  // furthest view allowed: about 800 m top to bottom, the 1 km map seen at the usual tilt
let MAX_ZOOM = 10;   // closest view allowed: VIEW_H / MAX_ZOOM = about 100 m of map top to bottom
const camera = new THREE.OrthographicCamera(-500, 500, 500, -500, 10, 9000);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM, minPolarAngle: THREE.MathUtils.degToRad(12),
  maxPolarAngle: THREE.MathUtils.degToRad(78), zoomToCursor: true, screenSpacePanning: false, rotateSpeed: 0.55 });
const CAM_DIST = 3200;

function resize() {
  const w = innerWidth, h = innerHeight, a = w / h;
  renderer.setSize(w, h, false);
  camera.left = -VIEW_H / 2 * a; camera.right = VIEW_H / 2 * a; camera.top = VIEW_H / 2; camera.bottom = -VIEW_H / 2;
  applyOffset(); touch();
}
let planOpen = false;
// with a plan open the 3D view is centred in the part of the window it leaves free: to the right of the panel, or on a phone
// above it (or beside it, on its side). x, y: how far over it is; it slides there together with the camera flight (stepOffset)
const PHONE = matchMedia('(max-width: 720px), (max-height: 500px) and (max-width: 1000px)');      // the same line as in style.css
const sheet = { size: 1, h: [0, 0, 0], w: 0, top: 0, side: false };      // the phone's panel, see layoutSheet. size: 0 small, 1 half, 2 full
const shift = { x: 0, y: 0, ax: 0, ay: 0, el: 0, ms: 0, going: false };
const wideCard = () => !!(state.b && BY[state.b].of);      // the joined basements have a wider card (#plan.wide in style.css), and a floor that needs all the room beside it
function freeArea() {                  // of the window, in pixels, with a building open
  const w = innerWidth, h = innerHeight; if (!PHONE.matches) return { w: wideCard() ? w - Math.min(760, w * 0.52) - 32 : w, h };
  const s = sheet.h[Math.min(sheet.size, 1)];              // full covers the map: it stays where it was for half
  return sheet.side ? { w: sheet.size ? w - sheet.w : w, h: h - (sheet.size ? 0 : s) } : { w, h: h - s - sheet.top };
}
function offsetGoal() {
  if (!planOpen) return [0, 0];
  const w = innerWidth, h = innerHeight; if (!PHONE.matches) return [-(wideCard() ? Math.min(760, w * 0.52) + 32 : Math.min(590, w * 0.4)) / 2, 0];
  const f = freeArea(); return sheet.side ? [(f.w - w) / 2, (h - f.h) / 2] : [0, (h - f.h) / 2 - sheet.top];
}
function applyOffset() {
  const w = innerWidth, h = innerHeight; if (!shift.going) [shift.x, shift.y] = offsetGoal();
  if (shift.x || shift.y) camera.setViewOffset(w, h, shift.x, shift.y, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
function slideOffset() { const [x, y] = offsetGoal(); if (x !== shift.x || y !== shift.y) { Object.assign(shift, { ax: shift.x, ay: shift.y, el: 0, ms: 0, going: true }); touch(); } }
function stepOffset() {
  if (!shift.going) return;
  shift.ms ||= reduced ? 1 : flight ? flight.ms || 1 : 900;
  shift.el += frameDt; const t = Math.min(1, shift.el / shift.ms), k = ease(t), [x, y] = offsetGoal();
  shift.x = shift.ax + (x - shift.ax) * k; shift.y = shift.ay + (y - shift.ay) * k; if (t >= 1) shift.going = false;
  applyOffset();
}
addEventListener('resize', resize); resize();

/* ---------- lights ---------- */
const hemi = new THREE.HemisphereLight(0xffffff, 0xb6b1a7, 1.55);
const amb = new THREE.AmbientLight(0xffffff, 0.2);
const sun = new THREE.DirectionalLight(0xfff0d6, 2.1);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(Math.min(6848, renderer.capabilities.maxTextureSize));   // 0.2 m a texel over the 1 km map
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
Object.assign(sun.shadow.camera, { left: -725, right: 725, top: 725, bottom: -725, near: 100, far: 4000 });
scene.add(hemi, amb, sun, sun.target);
// Settings > Light > Cinematic shaders: real sun and atmosphere, volumetric clouds and their shadows, N8AO ambient
// occlusion, glass reflections, bloom and a filmic grade; see cinematic.js
const LOADER = window.LOADER;          // the loading screen (index.html)
const cineOff = () => { SET.cine = false; applySettings(); };
const cine = {                       // cinematic.js and its libraries are fetched the first time the mode is switched on; until then the plain picture shows
  on: false, t: 0.4, night: null, real: null, loading: null, wait: null, seen: 0,
  enable(v) {
    if (v === this.on) return;
    this.on = v;
    if (!v) { this.real?.enable(false); this.settled(); return; }
    this.wait ||= new Promise(done => { this.done = done; });
    if (this.real?.isReady()) { this.real.enable(true); return; }                        // made before: it is back at once
    if (LOADER && !LOADER.up) { LOADER.show('Cinematic mode', 'Downloading the shaders', true); LOADER.offer('Cancel', cineOff); }
    this.loading ||= (async () => {
      const m = await mine('cinematic.js');
      if (LOADER?.up && this.on) LOADER.first ? LOADER.say(`${SET.hd ? 'High detail' : 'Base'} map ready. Preparing clouds`, 0.3) : LOADER.say('Preparing clouds and sunlight', null);
      await new Promise(r => setTimeout(r, 60));                                         // let that be painted: making the clouds holds the page up for a moment
      this.real = m.createCinematic(renderer, scene, camera, controls, { sun, hemi, amb }); this.real.setTime(this.t, this.night);
      if (this.on) this.real.enable(true);
    })().catch(e => { this.loading = null; console.warn('The cinematic shaders did not load.', e); if (this.on) cineOff(); });
  },
  settled() {                          // on screen, or given up
    if (this.done) this.done(); this.done = this.wait = null; this.seen = 0; if (!LOADER?.up || LOADER.first) return;
    if (!this.on || !this.real?.isReady()) { LOADER.hide(); return; }
    LOADER.offerOpen(() => LOADER.hide());               // the floor plans need this mode's shaders too
    warmNow(p => { if (LOADER.up) LOADER.say('Preparing the floor plans', p); }).then(() => LOADER.hide());
  },
  setTime(t, night) { this.t = t; this.night = night; this.real?.setTime(t, night); },      // night: null by day, or the night's light (night.js)
  render(now) {
    this.real.render(now, stackMoving || LEAVING.length > 0, !!state.b);
    if (this.wait && ++this.seen > 2) this.settled();                   // its first pictures are drawn: lift the loading screen
  },
};
const cineDone = new WeakSet();
let night = null;                 // made once the map is built (createNight, below)
// Settings > Light and effects > High detail: surfaces, sharp ground, better light, facades, rooms behind the glass, fuller trees,
// street life and finer models. All of it is in hd.js (and the folder hd/), fetched the first time the mode is switched on
let hd = null;
const hdMode = { loading: null, wait: null, models: [] };
function cineMaterials() {        // the material hook goes on every lit material, including ones built or loaded later; it does nothing while the mode is off
  scene.traverse(o => { if (night && (o.isMesh || o.isLine) && !o.userData.twin) for (const mt of [].concat(o.material)) if (mt) { night.material(mt, o); hd?.material(mt, o); }     // and so does the night look
    if (!o.isMesh) return; for (const mt of [].concat(o.material)) if (mt && !cineDone.has(mt) && (mt.isMeshLambertMaterial || mt.isMeshPhongMaterial || mt.isMeshStandardMaterial)) { cineDone.add(mt); addHook(mt, 'cine', cineHook); } });
}

/* ---------- materials ---------- */
function windowTex(pane) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = pane ? '#000' : '#fff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = pane ? '#fff' : '#93a3ab'; g.fillRect(9, 12, 46, 34);
  if (!pane) { g.fillStyle = '#b4c0c6'; g.fillRect(9, 12, 46, 5); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 3.2, 1 / 3.6);
  t.colorSpace = pane ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const WIN = windowTex(false), GLOW = windowTex(true);
// SMU facade: one tile = one bay (3.6 m) x one storey (4.33 m): cream concrete, glazed band, sill line
const BAY = 3.6, STOREY = 4.33;
function facadeTex(glow) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 154;
  const g = c.getContext('2d'), H = c.height, W = c.width;
  g.fillStyle = glow ? '#000' : '#f3e8d2'; g.fillRect(0, 0, W, H);
  if (!glow) { g.fillStyle = '#e6d6b8'; g.fillRect(0, H - 34, W, 6); g.fillStyle = '#fbf5e9'; g.fillRect(0, H - 40, W, 6); }
  g.fillStyle = glow ? '#fff' : '#5f7f8c'; g.fillRect(10, 22, W - 20, H - 72);           // glass
  if (!glow) {
    const gr = g.createLinearGradient(0, 22, 0, H - 50); gr.addColorStop(0, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(10, 22, W - 20, H - 72);
    g.fillStyle = '#ece0c8'; for (const x of [W / 3, 2 * W / 3]) g.fillRect(x - 2, 22, 4, H - 72);   // mullions
    g.fillStyle = '#d9c7a6'; g.fillRect(0, 0, 4, H);                                              // pilaster joint
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / BAY, 1 / STOREY);
  t.colorSpace = glow ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function roofTex() {         // terracotta tiles, 0.4 m courses
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#cf7a5c'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#bf6a4e'; for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 64, 3);
  g.fillStyle = 'rgba(255,255,255,0.07)'; for (let y = 4; y < 64; y += 16) g.fillRect(0, y, 64, 3);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 1.6, 1 / 1.6);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const FACADE = facadeTex(false), FGLOW = facadeTex(true), ROOF = roofTex();

/* per-building look: colours measured from each building's photogrammetry scan
   (tools/building_palette.py), simplified; facade pattern after the real elevations */
const STYLE = {
  // sh = storey height (m, texture repeat); glass teal/blue after the scans; roofs from the scans
  soe:   { sh: 4.33, roof: '#c46f55', tiles: true,  wall: '#efefea', glass: '#4f8f8a', trim: '#d6d6d0', f: 'ribbon' },
  lks:   { sh: 5.2,  roof: '#c27059', tiles: true,  wall: '#e6e8e7', glass: '#4e9a8e', trim: '#c7cbca', f: 'ribbon' },
  scis1: { sh: 4.2,  roof: '#c27a63', tiles: true,  wall: '#ebecea', glass: '#4f9488', trim: '#cfd1cf', f: 'ribbon' },
  lkcsb: { sh: 5.4,  roof: '#c46d52', tiles: true,  wall: '#f1f2ef', glass: '#3f8478', trim: '#dfe2df', f: 'ribbon', court: true },
  soa:   { sh: 5.4,  roof: '#c27059', tiles: true,  wall: '#eceeec', glass: '#4b8d93', trim: '#cfd2d0', f: 'ribbon' },
  law:   { sh: 5.5,  roof: '#e4e5e3', tiles: false, wall: '#3c4147', glass: '#252f38', trim: '#5a6066', f: 'panel', podium: '#e9ebea', green: '#8fb27a' },   // charcoal metal panels over a white podium with louvre bands (Street View, Fort Canning Link and Armenian St)
  soss:  { sh: 3.75, roof: '#6b6e70', tiles: false, wall: '#3a3d3f', glass: '#2c3a44', trim: '#4a4d4f', fin: '#a8754a', f: 'fins', green: '#8fb27a' },
  conx:  { sh: 4.4,  roof: '#d7dadb', tiles: false, wall: '#2a2e31', glass: '#8fa7ae', trim: '#e9b832', fin: '#25292c', f: 'conx', green: '#8fb27a' },
  admin: { sh: 4.7,  roof: '#cfd2d2', tiles: false, wall: '#dfe2e2', glass: '#5b7c8c', trim: '#c2c7c8', f: 'curtain' },
};
function styleTex(st, glow, ground) {
  const W = 128, H = 154, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const fill = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const glass = glow ? '#fff' : st.glass, base = glow ? '#000' : st.wall;
  fill(base, 0, 0, W, H);
  const sheen = (x, y, w, h) => { if (glow) return; const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, 'rgba(255,255,255,0.30)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(255,255,255,0.14)'); g.fillStyle = gr; g.fillRect(x, y, w, h); };
  if (ground && st.f === 'conx') {    // Connexion ground floor: glazing in the dark steel frame
    fill(glow ? '#fff' : st.glass, 0, 0, W, H); sheen(0, 0, W, H);
    if (!glow) { fill(st.wall, 0, 0, 8, H); fill(st.wall, W / 2 - 3, 0, 6, H); fill(st.wall, 0, 0, W, 10); }
  } else if (ground && st.podium) {   // plain white podium wall with grey louvre bands (Law)
    fill(glow ? '#000' : st.podium, 0, 0, W, H);
    if (!glow) { for (const y of [40, 96]) { fill('#b9bdc0', 6, y, W - 12, 20); for (let k = y + 3; k < y + 20; k += 4) fill('rgba(0,0,0,0.18)', 6, k, W - 12, 1); } fill('rgba(0,0,0,0.08)', 0, 0, 1, H); }
  } else if (ground) {                // ground storey: recessed glazing behind a colonnade
    fill(glow ? '#fff' : st.glass, 0, 18, W, H - 18); sheen(0, 18, W, H - 18);
    if (!glow) { fill(st.wall, 0, 0, W, 18); fill(st.wall, 0, 0, 22, H); fill(st.trim, 22, 0, 3, H); fill('rgba(0,0,0,0.18)', 25, 18, 10, H - 18); }
  } else if (st.f === 'ribbon') {     // continuous window band, solid spandrel
    fill(glass, 0, 24, W, H - 78); sheen(0, 24, W, H - 78);
    if (!glow) { for (const x of [0, W / 2]) fill(st.trim, x, 24, 3, H - 78); fill(st.trim, 0, H - 54, W, 4); }
  } else if (st.f === 'curtain') {    // full-height glass grid
    fill(glass, 0, 0, W, H); sheen(0, 0, W, H);
    if (!glow) { fill(st.trim, 0, 0, 4, H); fill(st.trim, W / 2 - 1, 0, 2, H); fill(st.trim, 0, H - 10, W, 10); fill(st.trim, 0, H / 2 - 1, W, 2); }
  } else if (st.f === 'fins') {       // glazing behind vertical fins
    fill(glass, 0, 10, W, H - 30); sheen(0, 10, W, H - 30);
    if (!glow) { for (let x = 0; x < W; x += W / 4) { fill(st.fin || st.wall, x, 0, 9, H); fill('rgba(0,0,0,0.16)', x + 9, 10, 5, H - 30); } fill(st.trim, 0, H - 20, W, 3); }
  } else if (st.f === 'lawfins') {    // dark glazing behind closely spaced silver fins, a pale slab edge per floor
    fill(glass, 0, 0, W, H); sheen(0, 0, W, H);
    if (!glow) { for (let x = 0; x < W; x += W / 8) { fill(st.fin, x, 0, 5, H); fill('rgba(0,0,0,0.22)', x + 5, 0, 3, H); } fill(st.trim, 0, H - 12, W, 12); fill('rgba(0,0,0,0.2)', 0, H - 14, W, 2); }
  } else if (st.f === 'panel') {      // charcoal metal panels with long, narrow window slots
    if (!glow) { for (let x = 0; x < W; x += 32) fill('rgba(255,255,255,0.05)', x, 0, 16, H); for (let x = 0; x < W; x += 32) fill('rgba(255,255,255,0.16)', x, 0, 1.5, H); fill('rgba(255,255,255,0.14)', 0, 28, W, 1.5); fill('rgba(255,255,255,0.14)', 0, 118, W, 1.5); }
    fill(glass, 0, 58, W, 22); sheen(0, 58, W, 22);
    if (!glow) { fill('rgba(0,0,0,0.3)', 0, 80, W, 3); fill(st.trim, 0, H - 4, W, 4); }
  } else if (st.f === 'conx') {       // dark steel frame with a brise-soleil grid over the glazing
    fill(glass, 0, 0, W, H); sheen(0, 0, W, H);
    if (!glow) { fill(st.wall, 0, H - 22, W, 22); for (let x = 0; x < W; x += W / 4) fill(st.wall, x, 0, 6, H); for (let y = 18; y < H - 22; y += 26) fill('rgba(37,41,44,0.85)', 0, y, W, 5); }
  } else {                            // punched windows in a masonry wall
    for (const x of [14, 72]) { fill(glass, x, 30, 42, 74); sheen(x, 30, 42, 74); if (!glow) { fill(st.trim, x - 3, 104, 48, 6); fill('rgba(0,0,0,0.15)', x, 30, 42, 5); } }
    if (!glow) fill(st.trim, 0, H - 8, W, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / BAY, 1 / (st.sh || STOREY));
  t.colorSpace = glow ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// Connexion's solar roof (28 May 2025 imagery): over Connexion and the walkway beside it; SOA's roofs stand level with it
const CONX_ROOF = [[-157, -100.5], [-111, -70.5], [-95, -70.6], [-77, -128], [-84, -143.5]];


function flatTex(col, kind) {     // flat roofs: concrete pavers, standing-seam metal, lawn, solar panels
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), base = new THREE.Color(col);
  g.fillStyle = col; g.fillRect(0, 0, 64, 64);
  const dk = '#' + base.clone().multiplyScalar(0.9).getHexString();
  g.fillStyle = dk;
  if (kind === 'metal') for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 1.5, 64);
  else if (kind === 'grass') { for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < 0.5 ? dk : '#9fc08a'; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); } }
  else if (kind === 'pv') { g.fillStyle = '#596069'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1e2836'; for (let x = 1; x < 64; x += 16) for (let y = 1; y < 64; y += 32) g.fillRect(x, y, 15, 31); g.fillStyle = 'rgba(150,170,200,0.10)'; for (let x = 1; x < 64; x += 16) g.fillRect(x, 1, 15, 8); }
  else { g.fillRect(0, 0, 64, 1.2); g.fillRect(0, 0, 1.2, 64); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; const r = kind === 'metal' ? 4 : kind === 'pv' ? 3.2 : kind === 'grass' ? 6 : 3; t.repeat.set(1 / r, 1 / r);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function styleRoof(st) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), base = new THREE.Color(st.roof);
  g.fillStyle = st.roof; g.fillRect(0, 0, 64, 64);
  const dk = '#' + base.clone().multiplyScalar(0.88).getHexString(), lt = 'rgba(255,255,255,0.08)';
  if (st.tiles) { g.fillStyle = dk; for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 64, 3); g.fillStyle = lt; for (let y = 4; y < 64; y += 16) g.fillRect(0, y, 64, 3); }
  else { g.fillStyle = dk; g.fillRect(0, 0, 64, 1.5); g.fillRect(0, 0, 1.5, 64); }     // concrete roof slabs
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(st.tiles ? 1 / 1.6 : 1 / 6, st.tiles ? 1 / 1.6 : 1 / 6);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const BM = {};                 // building id -> { roof, wall, ground, kit }
function bmat(id) {
  if (BM[id]) return BM[id];
  const st = STYLE[id] || STYLE.soe;
  const lit = (map, glow) => new THREE.MeshLambertMaterial({ map, emissive: 0xffc56e, emissiveMap: glow, emissiveIntensity: 0 });
  return BM[id] = { st, roof: new THREE.MeshLambertMaterial({ map: styleRoof(st) }), wall: lit(styleTex(st, false), styleTex(st, true)),
    ground: Object.assign(lit(styleTex(st, false, true), styleTex(st, true, true)), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), trim: new THREE.MeshLambertMaterial({ color: st.trim }),
    green: new THREE.MeshLambertMaterial({ map: flatTex(st.green || '#8fb27a', 'grass') }),
    light: new THREE.MeshLambertMaterial({ map: flatTex('#e6e4dd', 'pavers') }),
    metal: new THREE.MeshLambertMaterial({ map: flatTex(st.tiles ? '#a9b1b4' : st.roof, 'metal') }),
    pv: new THREE.MeshLambertMaterial({ map: flatTex('#2d3e55', 'pv') }),
    soffit: new THREE.MeshLambertMaterial({ color: '#f4f2ec', side: THREE.DoubleSide }),
    fin: new THREE.MeshLambertMaterial({ color: st.fin || st.trim }) };
}
const inPoly = (x, y, f) => { let c = false; for (let i = 0, j = f.length - 1; i < f.length; j = i++) { const [xi, yi] = f[i], [xj, yj] = f[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const M = {
  ground: new THREE.MeshLambertMaterial(),
  wall: new THREE.MeshLambertMaterial({ map: FACADE, emissive: 0xffc56e, emissiveMap: FGLOW, emissiveIntensity: 0 }),
  roof: new THREE.MeshLambertMaterial({ map: ROOF }),
  ctxWall: new THREE.MeshLambertMaterial(),
  ctx: new THREE.MeshLambertMaterial(),
  edge: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55 }),
  ctxEdge: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.22 }),
  slab: new THREE.MeshLambertMaterial(),
  slabBelow: new THREE.MeshLambertMaterial(),
  slabEdge: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.5 }),
  belowEdge: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.45 }),
  planWall: new THREE.MeshLambertMaterial(),
  roomEdge: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.7 }),
  sel: new THREE.LineBasicMaterial({ linewidth: 2 }),
  ghost: new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.13, depthWrite: false }),
  ghostEdge: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.22 }),
  footEdge: new THREE.LineDashedMaterial({ dashSize: 2, gapSize: 1.6, transparent: true, opacity: 0.6 }),
};
const kindMat = {};          // shared fills for the plans of the floors below the chosen one
const kindFill = k => kindMat[k] ||= new THREE.MeshLambertMaterial({ color: new THREE.Color(KIND[k][mode]).lerp(new THREE.Color(P().slabBelow), 0.45) });

/* ---------- geometry helpers ---------- */
const flat = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push(new THREE.Vector2(a[i], a[i + 1])); return o; };
function shapeOf(outer, holes = []) {
  const s = new THREE.Shape(Array.isArray(outer[0]) ? outer.map(([x, y]) => new THREE.Vector2(x, y)) : flat(outer));
  for (const h of holes) if (h.length >= 6 || (Array.isArray(h[0]) && h.length >= 3)) s.holes.push(new THREE.Path(Array.isArray(h[0]) ? h.map(([x, y]) => new THREE.Vector2(x, y)) : flat(h)));
  return s;
}
function prism(shape, y0, h) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  return g;
}
function ring(flatPts, y) {
  const v = [];
  for (let i = 0; i < flatPts.length; i += 2) {
    const j = (i + 2) % flatPts.length;
    v.push(flatPts[i], y, -flatPts[i + 1], flatPts[j], y, -flatPts[j + 1]);
  }
  return v;
}
// a wall as tools/build_geo.py shares them out (part_walls): its pieces, none of which stands inside another wall
const pieces = (w, y0, h) => prism(w.map(([p, ...holes]) => shapeOf(p, holes)), y0, h);
function along(c, y) {            // an open line
  const v = []; for (let i = 0; i + 3 < c.length; i += 2) v.push(c[i], y, -c[i + 1], c[i + 2], y, -c[i + 3]); return v;
}
function lines(arr, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return new THREE.LineSegments(g, mat);
}
function centroid(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length, f = p[i] * p[j + 1] - p[j] * p[i + 1];
    a += f; cx += (p[i] + p[j]) * f; cy += (p[i + 1] + p[j + 1]) * f;
  }
  if (Math.abs(a) < 1e-6) return [p[0], p[1]];
  return [cx / (3 * a), cy / (3 * a)];
}
const area = p => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(a / 2); };

/* ---------- ground: terrain (4 m DEM) draped with the painted map, trees ---------- */
const GR = window.GROUND, MX = window.MASSING || {};
const smu = CAMPUS.filter(b => b.id);
const bb = new THREE.Box2();
for (const b of smu) for (const [x, y] of b.f) bb.expandByPoint(new THREE.Vector2(x, y));
const CENTER = bb.getCenter(new THREE.Vector2());
const dof = createDof(renderer, scene, camera, smu.flatMap(b => b.f), GR.tex);   // Settings > Light and effects: blurs the map's edges, never the SMU buildings; see dof.js
let FINE = null;              // the 1 m ground around Law, built below
const ZG = (r, c) => GR.z[Math.max(0, Math.min(GR.rows - 1, r)) * GR.cols + Math.max(0, Math.min(GR.cols - 1, c))];
// SOA, Connexion and the plaza and walkway between them stand on one level (their L1 floors are at 0.4 m), but the
// 4 m DEM runs a slope through them and a 12 m shoulder of Fort Canning hill up against the auditorium. The Google 3D
// capture in SMU_campus_v2 shows nearly level ground there, so the site is levelled and the land around it follows
// heights read off that capture (REF: x, y, height), easing back into the DEM further out.
{
  const SITE = [[-80.98, -44.12], [-72.98, -44.33], [-59.4, -60.68], [-43.72, -73.1], [-25.22, -92.58], [-27.56, -105.53], [-52.38, -136.89],
    [-65, -160.57], [-71, -160.42], [-155.49, -101.2], [-153.36, -96.25], [-114.44, -61.25], [-103.31, -56.54]], PAD = 0.35;
  const REF = [[-60, -40, 0.7], [-78, -34, 0.8], [-96, -40, 0.8], [-102, -58, 0.7], [-108, -40, 1.1], [-114, -70, 1], [-120, -40, 2], [-132, -40, 2.1], [-120, -82, 0.9],
    [-132, -88, 2.3], [-144, -88, 2.7], [-150, -88, 4.2], [-156, -88, 6.1], [-162, -94, 9.5], [-36, -64, 0.7], [-30, -88, 0.9], [-24, -112, 0.4], [-48, -130, 0.2], [-66, -148, 0], [-96, -150, 0.8], [-88, -176, 0.8], [-108, -158, 0.9], [-120, -124, 0.5], [-138, -130, 0.8], [-150, -124, 0.8]];
  const dist = (x, y) => Math.min(...SITE.map((a, i) => { const b = SITE[(i + 1) % SITE.length], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); }));
  const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let r = 0; r < GR.rows; r++) for (let c = 0; c < GR.cols; c++) {
    const x = GR.x0 + c * GR.cell, y = GR.y0 + r * GR.cell, i = r * GR.cols + c;
    if (x < -215 || x > 35 || y < -220 || y > 15) continue;
    const d = inPoly(x, y, SITE) ? 0 : dist(x, y);
    if (d < 4) { GR.z[i] = PAD; continue; }            // one grid cell past the edge, so no slope starts inside
    let sw = 0, sz = 0;
    for (const [rx, ry, rz] of REF) { const w = 1 / ((x - rx) ** 2 + (y - ry) ** 2 + 9); sw += w * w; sz += w * w * rz; }
    const near = PAD + (sz / sw - PAD) * ease(4, 12, d);
    GR.z[i] = Math.min(GR.z[i], near + (GR.z[i] - near) * ease(16, 52, d));
  }
  // a neighbour whose base now hangs over the lowered ground (the museum's south-east corner) reaches down to it
  for (const b of CAMPUS) if (!b.id && b.n !== 'Innovation Bridge' && b.f.some(([x, y]) => x > -215 && x < 35 && y > -220 && y < 15)) b.b = Math.min(b.b, ...b.f.map(([x, y]) => hAt(x, y)));
}
// SOE's ground floor is one open level from the south drop-off to the north plaza, but the DEM falls 2.4 m across it. The site is
// levelled at the detailed model's ground, 5 m past the outline, and eases back into the DEM over the next 14 m. The outline here
// is OpenStreetMap's plus SOE_SHIFT (below)
const SOE_BASE = 4.9;
{
  const f = CAMPUS.filter(b => b.id === 'soe').map(b => b.f).pop().map(([x, y]) => [x + 3.18, y + 5.86]);
  const dist = (x, y) => Math.min(...f.slice(1).map((b, i) => { const a = f[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); }));
  for (let r = 0; r < GR.rows; r++) for (let c = 0; c < GR.cols; c++) {
    const x = GR.x0 + c * GR.cell, y = GR.y0 + r * GR.cell, i = r * GR.cols + c;
    if (x < -240 || x > -85 || y < 75 || y > 230) continue;
    const t = inPoly(x, y, f) ? 0 : Math.max(0, Math.min(1, (dist(x, y) - 5) / 14));
    GR.z[i] = SOE_BASE + (GR.z[i] - SOE_BASE) * t * t * (3 - 2 * t);
  }
  for (const b of CAMPUS) if (!b.id && b.f.some(([x, y]) => x > -240 && x < -85 && y > 75 && y < 230)) b.b = Math.min(b.b, ...b.f.map(([x, y]) => hAt(x, y)));
  // its floor plans stood 3.43 m apart; the building's own storeys (Google 3D capture and photos) are 3.6 to 5.2 m
  const Z = { B1: -4.3, L1: 0, L2: 5, L3: 9.9, L4: 15.1, L5: 18.9, L6: 22.5, L7: 26.5 };
  if (GEO.soe) { GEO.soe.base = SOE_BASE; for (const lv of GEO.soe.levels) lv.z = SOE_BASE + Z[lv.l]; }
  if (MX.soe) MX.soe.base = SOE_BASE;
}
// SCIS1's streets are level along Queen Street and 1.2 m higher at the west plaza (photos and Google 3D capture), but the DEM falls
// 3.4 m across the site and buried the west side. The site is set to the building's own ground, 5 m past the outline, and eases back
// into the DEM over the next 14 m. scis1UV: map -> the building's own axes (u toward Queen Street, v toward Bras Basah Road).
// SCIS1_NORTH: metres the whole building (model, outline, ground, simple version) sits north of its satellite position, by eye
const SCIS1_NORTH = 5, SCIS1_BASE = 3, SCIS1_AT = { x: -80.4, y: 92 + SCIS1_NORTH, rot: -0.75 * Math.PI / 180 };
const scis1UV = (x, y) => { const a = 50.6 * Math.PI / 180 + SCIS1_AT.rot, c = Math.cos(a), s = Math.sin(a), dx = x + 81.61, dy = y - 85.257 - SCIS1_NORTH; return [dx * c + dy * s, dy * c - dx * s]; };
{
  const move = a => { if (a) for (let i = 1; i < a.length; i += 2) a[i] += SCIS1_NORTH; };
  for (const p of MX.scis1?.parts || []) for (const ring of [p.poly, ...(p.holes || [])]) for (const q of ring) q[1] += SCIS1_NORTH;
  for (const b of CAMPUS) if (b.id === 'scis1') for (const ring of [b.f, ...(b.h || [])]) for (const q of ring) q[1] += SCIS1_NORTH;
}
{
  const f = CAMPUS.filter(b => b.id === 'scis1').map(b => b.f).pop(), cl = v => Math.max(0, Math.min(1, v));
  const dist = (x, y) => Math.min(...f.slice(1).map((b, i) => { const a = f[i], dx = b[0] - a[0], dy = b[1] - a[1], t = cl(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); }));
  const site = (x, y) => { const [u, v] = scis1UV(x, y), n = cl((-14 - u) / 12), s = cl((-4 - u) / 20); return SCIS1_BASE + 1.2 * (s + (n - s) * cl(v / 4)); };
  for (let r = 0; r < GR.rows; r++) for (let c = 0; c < GR.cols; c++) {
    const x = GR.x0 + c * GR.cell, y = GR.y0 + r * GR.cell, i = r * GR.cols + c;
    if (x < -145 || x > -15 || y < 40 || y > 146) continue;
    const t = inPoly(x, y, f) ? 0 : cl((dist(x, y) - 5) / 14), h = site(x, y);
    GR.z[i] = h + (GR.z[i] - h) * t * t * (3 - 2 * t);
  }
  for (const b of CAMPUS) if (!b.id && b.f.some(([x, y]) => x > -145 && x < -15 && y > 40 && y < 146)) b.b = Math.min(b.b, ...b.f.map(([x, y]) => hAt(x, y)));
  // its floor plans stood 4.33 m apart; these are the detailed model's floors
  const Z = { B1: -4.5, MEZZ: -1, L1: 0.75, L2: 5.1, L3: 9.3, L4: 13.5, L5: 17.7 };
  if (GEO.scis1) { GEO.scis1.base = SCIS1_BASE; for (const lv of GEO.scis1.levels) lv.z = SCIS1_BASE + Z[lv.l]; }
  if (MX.scis1) MX.scis1.base = SCIS1_BASE;
}
// LKS stands on one open level (photos), but the DEM falls 4 m across it, from Campus Green down to Queen Street, and buried the
// green side. The site is set to the building's ground, 5 m past the outline, and eases back into the DEM over the next 14 m.
// LKS_AT is the detailed model's place: its roof edges matched to the 2025 satellite image, which the OpenStreetMap outline and
// the L2-L4 plates agree with.
const LKS_BASE = 1.4, LKS_AT = { x: -20.05, y: -30.3, rot: -0.35 * Math.PI / 180 };
{
  const f = CAMPUS.filter(b => b.id === 'lks').map(b => b.f).pop(), cl = v => Math.max(0, Math.min(1, v));
  const dist = (x, y) => Math.min(...f.slice(1).map((b, i) => { const a = f[i], dx = b[0] - a[0], dy = b[1] - a[1], t = cl(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); }));
  for (let r = 0; r < GR.rows; r++) for (let c = 0; c < GR.cols; c++) {
    const x = GR.x0 + c * GR.cell, y = GR.y0 + r * GR.cell, i = r * GR.cols + c;
    if (x < -90 || x > 50 || y < -100 || y > 32) continue;
    const t = inPoly(x, y, f) ? 0 : cl((dist(x, y) - 5) / 14);
    GR.z[i] = LKS_BASE + (GR.z[i] - LKS_BASE) * t * t * (3 - 2 * t);
  }
  for (const b of CAMPUS) if (!b.id && b.f.some(([x, y]) => x > -90 && x < 50 && y > -100 && y < 32)) b.b = Math.min(b.b, ...b.f.map(([x, y]) => hAt(x, y)));
  // its floor plans stood 4.86 m apart; these are the detailed model's floors
  const Z = { B1: -5, L1: 0, L2: 4.7, L3: 9.2, L4: 13.4, L5: 17.5 };
  if (GEO.lks) { GEO.lks.base = LKS_BASE; for (const lv of GEO.lks.levels) lv.z = LKS_BASE + Z[lv.l]; }
  if (MX.lks) MX.lks.base = LKS_BASE;
}
// Law and its library stand on a slope the 4 m DEM smooths over (up to 2 m too high along the south-west lane). The
// detailed model brings its own ground (plaza, lane, library steps, hill path), so the terrain is pressed to just under
// that site and eases back to the DEM within a few metres. LAW_AT is also the detailed model's place on the map.
const LAW_AT = { x: -149.26, y: -169.38, rot: -1.49 * Math.PI / 180 };
const lawUV = (x, y) => {                   // map -> the building's own axes: u toward Armenian Street, v toward the tunnel road
  const c = Math.cos(LAW_AT.rot), s = Math.sin(LAW_AT.rot), dx = x - LAW_AT.x, dy = y - LAW_AT.y, A = -32.4 * Math.PI / 180;
  const px = dx * c + dy * s - 4.69, py = -dx * s + dy * c + 3.52;
  return [px * Math.cos(A) + py * Math.sin(A), -px * Math.sin(A) + py * Math.cos(A)];
};
// The shophouses beside Law's front ramp: OpenStreetMap has them about 5 m too close, on top of the ramp. Set back to where the
// 2016 and 2025 satellite images show them, which leaves the walkway between the two (their angle was right)
for (const b of CAMPUS) if (!b.id && inPoly(-96, -211, b.f)) {
  const A = -32.4 * Math.PI / 180 + LAW_AT.rot, dx = 5.2 * Math.sin(A), dy = -5.2 * Math.cos(A);
  for (const ring of [b.f, ...(b.h || [])]) for (const p of ring) { p[0] += dx; p[1] += dy; }
}
// SOSS / CIS beside Law (soss_v2_web_map.blend). Its place was read off the satellite image against Law's corners. Its street level
// is 2.85 m lower than first drawn: that puts the drop-off on the lane beside Law and L3 on the bridge to Law's L2.
const SOSS_AT = { x: -203.4, y: -226.0, rot: -1.49 * Math.PI / 180 }, SOSS_DROP = -2.85;
const sossUV = (x, y) => {                  // map -> its own axes: u south along Canning Rise from the north corner, v into the hill
  const c = Math.cos(SOSS_AT.rot), s = Math.sin(SOSS_AT.rot), dx = x - SOSS_AT.x, dy = y - SOSS_AT.y, px = dx * c + dy * s, py = -dx * s + dy * c;
  return [38 - 0.46 * px - 0.888 * py, 20 - 0.888 * px + 0.46 * py];
};
const sossXY = (u, v) => {
  const x = -0.46 * (u - 38) - 0.888 * (v - 20), y = -0.888 * (u - 38) + 0.46 * (v - 20), c = Math.cos(SOSS_AT.rot), s = Math.sin(SOSS_AT.rot);
  return [x * c - y * s + SOSS_AT.x, x * s + y * c + SOSS_AT.y];
};
const SOSS_OUT = [[0, 0], [75.6, 0], [80.2, 3.3], [54, 25.5], [32.5, 36.2], [32.3, 39], [-5.6, 52.2], [-2.5, 41.1]].map(([u, v]) => sossXY(u, v));
if (MX.soss) MX.soss.base += SOSS_DROP;
for (const b of CAMPUS) if (b.id === 'soss') { b.b += SOSS_DROP; b.t += SOSS_DROP; b.f = [...SOSS_OUT, SOSS_OUT[0]].map(p => [...p]); }
const sossSite = (u, v) => {                // height of the ground the model needs there, or null off its site
  const street = 2.45 + 1.384 * Math.max(0, Math.min(3.1, (u - 14) * 3.1 / 36)) + Math.max(0, u - 50) * 0.035;
  if (u < -14 || u > 92 || v < -14) return null;
  if (v < 0) return street;
  if (u < 14.4) {
    if (v < 19) return 2.42;                                                        // the drop-off
    if (u < -0.061 * (v - 19)) return v < 53 ? 2.42 + 4.45 * Math.min(1, (v - 19) / 21) : null;   // the path up beside the plaza
    if (v < 21.5) return 2.42;
  } else if (v < 3 || (u < 19 && v < 19)) return Math.min(street, 6.5);
  const back = u < 32.3 ? 39 + (32.3 - u) * 0.348 : u < 54 ? 36.2 - (u - 32.5) * 0.498 : u < 80.2 ? 25.5 - (u - 54) * 0.847 : 3.3;
  if (v < back - 0.4) return u < 81 ? 6.55 : street;
  return v < back + 3.6 ? 6.86 + Math.max(0, u - 60) * 0.03 : null;                  // the path along the hill side
};
const lawSite = (u, v) => {                 // height of the modelled ground there, or null off the site
  if (u < -84 || u > 63 || v < -34 || v > 29 || (u > 14 && v < -9) || (u > 43 && v < -8.6) || (u < -67 && v < -18)) return null;
  const seg = (t, pts) => { for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, b] = pts[i - 1], [c, d] = pts[i]; return b + (d - b) * Math.max(0, t - a) / (c - a); } return pts[pts.length - 1][1]; };
  const HILL = 14.6, PLAZA = 5.98;
  if (v > 24.7) return u < -63 ? HILL : seg(u, [[-63, 13.1], [-53, 13.1], [-48, 11.7], [-42, 8.9], [-36, 5.2], [-30, 3.6], [-24, 2], [-18, 1.5], [0, 0.9], [44, 0.43], [63, 0.43]]);
  if (u < -61.8) {                          // library steps, turned square to the brick path: a runs down them, b across
    const a = (u + 72.7) * 0.9554 - (v - 3.15) * 0.2955, b = (u + 72.7) * 0.2955 + (v - 3.15) * 0.9554;
    if (Math.abs(b) < 5.2 && a > -0.1) return a < 9.9 ? HILL + (PLAZA - HILL) * a / 9.9 : PLAZA;
    if (v > 22 && v < 24.2 && u > -67.8) return 13.1;      // the ramp beside the entrance canopy
    return v > 0 ? (u < -63 ? HILL : v < 8 ? PLAZA : 13.1) : u < -67 ? HILL : PLAZA;
  }
  if (u < -30) return v > 8 ? 13.1 : v < -27 && u > -34 ? 5.4 : PLAZA;
  if (v < -19) return seg(u, [[-30, 5.2], [-18, 2.4], [14, 2.4]]);
  return u < 9 ? 1 : seg(u, [[9, 2.4], [14, 2.4], [44, 0.43], [63, 0.43]]);
};
const DEM = Float32Array.from(GR.z);        // the land before Law's site is cut into it
{
  const pts = [];
  for (let u = -84; u <= 63; u += 2) for (let v = -34; v <= 29; v += 2) { const h = lawSite(u, v); if (h != null) pts.push([u, v, h]); }
  for (let r = 0; r < GR.rows; r++) for (let c = 0; c < GR.cols; c++) {
    const x = GR.x0 + c * GR.cell, y = GR.y0 + r * GR.cell, i = r * GR.cols + c;
    if (Math.abs(x - LAW_AT.x) > 95 || Math.abs(y - LAW_AT.y) > 85) continue;
    const [u, v] = lawUV(x, y);
    let d = Infinity, h = 0, low = Infinity;
    for (const [pu, pv, ph] of pts) {
      const q = Math.hypot(pu - u, pv - v);
      if (q < d) { d = q; h = ph; }
      if (q < 4.6 && ph < low) low = ph;      // a cell beside a step takes the lower side, so nothing pokes through
    }
    // well inside the hill part the modelled ground covers it, so it can drop right out of the way of the L1 and basement plans
    if (u > -70 && u < -28 && v > -2 && v < 31 && low > 5.6) low = 5.6;
    if (lawSite(u, v) != null || low < Infinity) GR.z[i] = Math.min(GR.z[i], low - 0.3);
    else if (d < 8) GR.z[i] = Math.min(GR.z[i], h - 0.3 + (GR.z[i] - h + 0.3) * (d - 4.6) / 3.4);
  }
}
// the same for SOSS: a list of its ground points, and the land eased into them over 8 m
const SOSS_RIM = [];
for (let u = -14; u <= 92; u++) for (let v = -14; v <= 57; v++) { const h = sossSite(u, v); if (h != null && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => sossSite(u + a, v + b) == null)) SOSS_RIM.push([u, v, h]); }
const sossGround = (x, y, z0) => {          // z0 where SOSS does not reach; Law's own site keeps its heights
  const [u, v] = sossUV(x, y);
  if (u < -24 || u > 102 || v < -24 || v > 67 || lawSite(...lawUV(x, y)) != null) return z0;
  const h = sossSite(u, v); if (h != null) return h;
  let d = Infinity, q = 0;
  for (const [a, b, c] of SOSS_RIM) { const e = (a - u) ** 2 + (b - v) ** 2; if (e < d) { d = e; q = c; } }
  d = Math.sqrt(d); if (d >= 8) return z0;
  let t = d / 8;
  // where Law's hill stands well above this, the land stays with the hill: no cliff between the two sites
  const [lu, lv] = lawUV(x, y);
  near: for (let k = 1; k <= 10; k++) for (let a = 0; a < 12; a++) {
    const g = lawSite(lu + k * Math.cos(a * Math.PI / 6), lv + k * Math.sin(a * Math.PI / 6));
    if (g != null && g > q + 2.5) { t = Math.max(t, 1 - (k - 1) / 9); break near; }
  }
  return q + (z0 - q) * t * t * (3 - 2 * t);
};
for (let r = 0; r < GR.rows; r++) for (let c = 0; c < GR.cols; c++) { const i = r * GR.cols + c; GR.z[i] = Math.min(GR.z[i], sossGround(GR.x0 + c * GR.cell, GR.y0 + r * GR.cell, GR.z[i])); }
// Around Law (and SOSS next to it) the 4 m grid is replaced by a 1 m one with the same painted map on it, so lawns, hill and tunnel banks are one
// surface: the modelled site heights, the measured banks over the tunnel mouth (lawground.js), and the DEM beyond them
FINE = (() => {
  const L = window.LAWGROUND; if (!L) return null;
  const K = 4, ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const zg = (r, c) => { r = Math.max(0, Math.min(L.nv - 1, r)); c = Math.max(0, Math.min(L.nu - 1, c)); return L.z[r * L.nu + c] ?? L.z[r * L.nu + c - 1] ?? L.z[(r - 1) * L.nu + c]; };
  const grid = (u, v) => { const fu = Math.max(0, Math.min(L.nu - 1.001, u - L.u0)), fv = Math.max(0, Math.min(L.nv - 1.001, v - L.v0)), c = Math.floor(fu), r = Math.floor(fv), a = fu - c, b = fv - r;
    return (zg(r, c) * (1 - a) + zg(r, c + 1) * a) * (1 - b) + (zg(r + 1, c) * (1 - a) + zg(r + 1, c + 1) * a) * b; };
  const back = (u, v) => { const A = -32.4 * Math.PI / 180, c = Math.cos(LAW_AT.rot), s = Math.sin(LAW_AT.rot), x = u * Math.cos(A) - v * Math.sin(A) + 4.69, y = u * Math.sin(A) + v * Math.cos(A) - 3.52; return [x * c - y * s + LAW_AT.x, x * s + y * c + LAW_AT.y]; };
  const cs = [[-97, -49], [-97, 70], [78, 70], [78, -49]].map(([u, v]) => back(u, v)).concat([[-24, -24], [102, -24], [102, 66], [-24, 66]].map(([u, v]) => sossXY(u, v))), xs = cs.map(p => p[0]), ys = cs.map(p => p[1]);
  const c0 = Math.floor((Math.min(...xs) - GR.x0) / GR.cell), c1 = Math.ceil((Math.max(...xs) - GR.x0) / GR.cell), r0 = Math.floor((Math.min(...ys) - GR.y0) / GR.cell), r1 = Math.ceil((Math.max(...ys) - GR.y0) / GR.cell);
  const C = (c1 - c0) * K + 1, R = (r1 - r0) * K + 1, st = GR.cell / K, x0 = GR.x0 + c0 * GR.cell, y0 = GR.y0 + r0 * GR.cell, z = new Float32Array(C * R), plain = new Float32Array(C * R), zone = new Float32Array(C * R).fill(Infinity);
  const dem = (x, y) => { const fx = (x - GR.x0) / GR.cell, fy = (y - GR.y0) / GR.cell, c = Math.min(GR.cols - 2, Math.floor(fx + 1e-6)), r = Math.min(GR.rows - 2, Math.floor(fy + 1e-6)), a = fx - c, b = fy - r, i = r * GR.cols + c;
    return (DEM[i] * (1 - a) + DEM[i + 1] * a) * (1 - b) + (DEM[i + GR.cols] * (1 - a) + DEM[i + GR.cols + 1] * a) * b; };
  // the site's outline, for easing outwards
  const rim = [];
  for (let u = -84; u <= 63; u++) for (let v = -34; v <= 29; v++) { const h = lawSite(u, v); if (h != null && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => lawSite(u + a, v + b) == null)) rim.push([u, v, h]); }
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, x = x0 + c * st, y = y0 + r * st, d0 = dem(x, y), [u, v] = lawUV(x, y); z[i] = plain[i] = d0;
    if (u < -97 || u > 78 || v < -49 || v > 70) continue;
    zone[i] = Math.hypot(Math.max(0, -67 - u, u - 60), Math.max(0, -33 - v, v - 30));      // metres outside the plans
    const here = lawSite(u, v);
    if (here != null) {
      let low = here, edge = v > 24.7;
      for (const [a, b] of [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const q = lawSite(u + a, v + b); if (q == null) edge = true; else low = Math.min(low, q); }
      if (edge) z[i] = here - 0.06;
      else z[i] = here > 7 ? Math.min(low, u > -67 && v > -2 ? 5.98 : low) - 0.3 : low - 0.02;      // under the hill lawn and terrace, or itself the paving
    } else if ((v >= 29 && u <= -14) || (u < -84 && v > -34)) {
      const g = grid(u, v), w = ease(Math.min(u + 97, -13 - u, 70 - v) / 13);
      z[i] = u > -50 && v > 55 && g < 0.75 ? Math.min(g, d0) : d0 + (g - d0) * (v > 55 && u > -50 ? 1 : w);
      if (u < -63 && u > -85.5 && v > -19 && v < 30.5) z[i] = Math.min(z[i], 14.5);      // just under the lawn's edge all the way round
    } else {
      let d = Infinity, h = 0;
      for (const [pu, pv, ph] of rim) { const q = (pu - u) ** 2 + (pv - v) ** 2; if (q < d) { d = q; h = ph; } }
      d = Math.sqrt(d); if (d < 14) z[i] = h - 0.06 + (d0 - h + 0.06) * ease((d - 0.7) / 13.3);
    }
    plain[i] = here != null && u < -56 && v < 26 ? 5.3 + 9.2 * ease((-57 - u) / 21) : z[i];      // an even slope for the old block model, which has no steps or walls
  }
  for (let i = 0; i < z.length; i++) { const x = x0 + (i % C) * st, y = y0 + Math.floor(i / C) * st; z[i] = sossGround(x, y, z[i]); plain[i] = sossGround(x, y, plain[i]); }
  return { c0, c1, r0, r1, C, R, st, x0, y0, z, plain, zone };
})();
function hAt(x, y) {                      // terrain height, bilinear
  if (FINE) {
    const fx = (x - FINE.x0) / FINE.st, fy = (y - FINE.y0) / FINE.st;
    if (fx >= 0 && fy >= 0 && fx < FINE.C - 1 && fy < FINE.R - 1) {
      const c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r, i = r * FINE.C + c, Z = FINE.z;
      return (Z[i] * (1 - u) + Z[i + 1] * u) * (1 - v) + (Z[i + FINE.C] * (1 - u) + Z[i + FINE.C + 1] * u) * v;
    }
  }
  const fx = (x - GR.x0) / GR.cell, fy = (y - GR.y0) / GR.cell, c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r;
  return (ZG(r, c) * (1 - u) + ZG(r, c + 1) * u) * (1 - v) + (ZG(r + 1, c) * (1 - u) + ZG(r + 1, c + 1) * u) * v;
}
for (const b of CAMPUS) if (!b.id && b.n !== 'Innovation Bridge' && b.f.some(([x, y]) => { const [u, v] = lawUV(x, y); return u > -92 && u < 75 && v > -46 && v < 41; }) || (!b.id && b.f.some(([x, y]) => { const [u, v] = sossUV(x, y); return u > -24 && u < 102 && v > -24 && v < 67; }))) b.b = Math.min(b.b, ...b.f.map(([x, y]) => hAt(x, y)));
const groundTex = loadTex('ground.png', () => { renderer.shadowMap.needsUpdate = true; });
groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = 8;
M.ground.map = groundTex;
// Google Earth historical imagery, 28 May 2025, warped to the same extent as ground.png (tools/sat_overlay.py):
// 'Satellite' swaps it in under see-through buildings, to check the model against it
let satTex = null, satOn = false;
const seeThrough = new Map();
function setSatellite(on) {
  satOn = on;
  if (on && !satTex) { satTex = loadTex('sat2025.jpg', () => { renderer.shadowMap.needsUpdate = true; }); satTex.colorSpace = THREE.SRGBColorSpace; satTex.anisotropy = 8; }
  M.ground.map = on ? satTex : groundTex; M.ground.needsUpdate = true;
  scene.traverse(o => {
    if (!o.isMesh || o.material === M.ground) return;
    for (const m of [].concat(o.material)) {
      if (on && !seeThrough.has(m)) seeThrough.set(m, [m.transparent, m.opacity, m.depthWrite]);
      const [t, op, dw] = seeThrough.get(m) || [m.transparent, m.opacity, m.depthWrite];
      m.transparent = on ? true : t; m.opacity = on ? Math.min(op, 0.35) : op; m.depthWrite = on ? false : dw; m.needsUpdate = true;
    }
  });
  renderer.shadowMap.needsUpdate = true;
}
const ground = (() => {
  const { cols: C, rows: R, x0, y0, cell } = GR, [tx0, ty0, tx1, ty1] = GR.tex;
  const pos = new Float32Array(C * R * 3), uv = new Float32Array(C * R * 2), idx = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, x = x0 + c * cell, y = y0 + r * cell;
    pos.set([x, GR.z[i], -y], i * 3); uv.set([(x - tx0) / (tx1 - tx0), (y - ty0) / (ty1 - ty0)], i * 2);
    if (r < R - 1 && c < C - 1 && !(FINE && r >= FINE.r0 && r < FINE.r1 && c >= FINE.c0 && c < FINE.c1)) { const a = i, b = i + 1, d = i + C, e = d + 1; idx.push(a, b, d, b, e, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, M.ground); m.receiveShadow = true; scene.add(m);
  // the map is a cropped block: cut faces down from the terrain edge, no ground beyond
  const side = [], edge = [];
  const ring = [];
  for (let c = 0; c < C; c++) ring.push([0, c]);
  for (let r = 1; r < R; r++) ring.push([r, C - 1]);
  for (let c = C - 2; c >= 0; c--) ring.push([R - 1, c]);
  for (let r = R - 2; r > 0; r--) ring.push([r, 0]);
  const zb = Math.min(...GR.z) - 6;
  for (let k = 0; k < ring.length; k++) {
    const [ra, ca] = ring[k], [rb, cb] = ring[(k + 1) % ring.length];
    const ax = x0 + ca * cell, ay = y0 + ra * cell, bx = x0 + cb * cell, by = y0 + rb * cell, za = GR.z[ra * C + ca], zb2 = GR.z[rb * C + cb];
    side.push(ax, za, -ay, bx, zb2, -by, bx, zb, -by, ax, za, -ay, bx, zb, -by, ax, zb, -ay);
    edge.push(ax, za + 0.05, -ay, bx, zb2 + 0.05, -by);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(side, 3)); sg.computeVertexNormals();
  const skirt = new THREE.Mesh(sg, M.skirt = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })); scene.add(skirt);
  scene.add(lines(edge, new THREE.LineBasicMaterial({ color: 0x9b917f })));
  return m;
})();
// the code-built Campus Green below is swapped out for the detailed landscape model (loadGreenSite) while the detailed
// models are on: everything it adds to the scene goes through gAdd so it can be hidden as one
const greenOrig = [], gAdd = (...o) => { scene.add(...o); greenOrig.push(...o); };
// the detailed green's origin on the map (campus_green_v5_web.blend is centred on campus-file point (0, 32)) and its trees,
// so the map's own trees standing in the same spots can step aside while it is shown
const GREEN_AT = { x: -61.21, y: 26.67 };
// v5's six trees first, then the spots earlier versions cleared, so no map tree comes back there
const GREEN_MODEL_TREES = [[-8.5, -10.8], [0.5, 0.6], [19.3, -1.5], [28, 14], [-30, 28], [7, 15.8], [-14, -13], [2, 2], [25, 0], [26, 15], [-29, 35], [8, 22]].map(([x, y]) => [x + GREEN_AT.x, y + GREEN_AT.y]);
// the detailed model's waterfront (pools, deck, terraces) and the LKS forecourt it plants: map trees there give way to the model's
const WF_FRAME = { x: 91.65, y: -0.65, ux: 0.7705, uy: -0.6374 };   // pool centre and the direction of its long side, in the model's own metres
const greenModelZone = (x, y) => {
  const inZone = (a, b) => (a > -48 && a < 44 && b > -15 && b < 17) || (a > -31.5 && a < 42 && b > -42 && b <= -15);
  const mx = x - GREEN_AT.x, my = y - GREEN_AT.y, F = WF_FRAME, dx = mx - F.x, dy = my - F.y, ex = mx - 91.6, ey = my - 0.5;
  return inZone(dx * F.ux + dy * F.uy, -dx * F.uy + dy * F.ux) || inZone(ex * 0.804 - ey * 0.594, ex * 0.594 + ey * 0.804); };   // v5's frame, and v4's so nothing it cleared returns
let greenTreeSwap = null;
// Campus Green: a raised lawn over the B1 concourse, a low granite edge all round and a gentle crown,
// mown in stripes so it reads apart from the parks around it
const GREEN = GR.green || [];
function greenDist(x, y) {               // signed distance to the green's edge, + inside
  let d = 1e9, nx = x, ny = y;
  for (let i = 0, j = GREEN.length - 1; i < GREEN.length; j = i++) {
    const [ax, ay] = GREEN[j], [bx, by] = GREEN[i], ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))), px = ax + ex * t, py = ay + ey * t, q = Math.hypot(x - px, y - py);
    if (q < d) { d = q; nx = px; ny = py; }
  }
  return [inPoly(x, y, GREEN) ? d : -d, nx, ny];
}
const GREEN_EDGE = 0.9, GREEN_CROWN = 2.4;
// the green's sunken amphitheatre: a stepped half-bowl down to the concourse on its north-east side
// the stair dip: south centre of the green. Grass terraces in a semicircle on the south side step
// down northwards to a flat floor in front of a low white building whose green roof is flush with
// the lawn, so the bowl is only seen looking west towards the National Museum (SMU photos)
const AMP = { c: [-77, 13], R: 12, phi: 30 * Math.PI / 180 };   // arc on the east (turned 30° anticlockwise), opening west towards the National Museum
const inAmp = (x, y, pad = 0) => { const dx = x - AMP.c[0], dy = y - AMP.c[1]; return Math.hypot(dx, dy) < AMP.R + pad && dx * Math.cos(AMP.phi) + dy * Math.sin(AMP.phi) > -1.5; };
const greenLift = (x, y) => { if (!GREEN.length) return 0; const d = greenDist(x, y)[0]; if (d <= 0) return 0; const s = Math.min(1, d / 18); return GREEN_EDGE + GREEN_CROWN * s * s * (3 - 2 * s); };
if (GREEN.length > 2) {
  const xs = GREEN.map(p => p[0]), ys = GREEN.map(p => p[1]), st = 1.5;
  const gx0 = Math.min(...xs) - st, gy0 = Math.min(...ys) - st, nc = Math.ceil((Math.max(...xs) - gx0) / st) + 2, nr = Math.ceil((Math.max(...ys) - gy0) / st) + 2;
  // stripe direction from the lawn's long axis
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let sxx = 0, syy = 0, sxy = 0; GREEN.forEach(([x, y]) => { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); });
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), cu = Math.cos(th), su = Math.sin(th);
  const pos = [], uv = [], inside = [], idx = [], ampV = [];
  for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
    let x = gx0 + c * st, y = gy0 + r * st;
    const [d, nx, ny] = greenDist(x, y); inside.push(d > 0);
    const ia = d > 0 && inAmp(x, y); ampV.push(ia);
    if (d <= 0) { x = nx; y = ny; }
    if (ia) { const dx = x - AMP.c[0], dy = y - AMP.c[1], L = Math.hypot(dx, dy) || 1; x = AMP.c[0] + dx / L * AMP.R; y = AMP.c[1] + dy / L * AMP.R; }
    pos.push(x, hAt(x, y) + (d > 0 ? greenLift(x, y) : GREEN_EDGE), -y);
    uv.push(((x - mx) * cu + (y - my) * su) / 9, ((y - my) * cu - (x - mx) * su) / 9);
  }
  for (let r = 0; r < nr - 1; r++) for (let c = 0; c < nc - 1; c++) {
    const a = r * nc + c, b = a + 1, d = a + nc, e = d + 1;
    if ((inside[a] || inside[b] || inside[d]) && !(ampV[a] && ampV[b] && ampV[d])) idx.push(a, b, d);
    if ((inside[b] || inside[e] || inside[d]) && !(ampV[b] && ampV[e] && ampV[d])) idx.push(b, e, d);
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d');
  cx.fillStyle = '#8fc46a'; cx.fillRect(0, 0, 64, 64); cx.fillStyle = '#7db35a'; cx.fillRect(0, 0, 32, 64);
  for (let i = 0; i < 260; i++) { cx.fillStyle = `rgba(${i % 2 ? '255,255,230' : '40,80,20'},0.07)`; cx.fillRect((i * 37) % 64, (i * 53) % 64, 1, 2); }
  const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.magFilter = THREE.LinearFilter;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const lawn = new THREE.Mesh(g, M.lawn = new THREE.MeshLambertMaterial({ map: tx, polygonOffset: true, polygonOffsetFactor: -2 }));
  lawn.receiveShadow = true; gAdd(lawn);
  // granite edge: a wall from the pavement up to the lawn, capped with a light coping
  const wp = [], cp = [], n = GREEN.length;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = GREEN[i], [bx, by] = GREEN[(i + 1) % n], L = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.ceil(L / 3));
    for (let s = 0; s < k; s++) {
      const p0 = [ax + (bx - ax) * s / k, ay + (by - ay) * s / k], p1 = [ax + (bx - ax) * (s + 1) / k, ay + (by - ay) * (s + 1) / k];
      const z0 = hAt(...p0), z1 = hAt(...p1);
      wp.push(p0[0], z0 - 0.3, -p0[1], p1[0], z1 - 0.3, -p1[1], p1[0], z1 + GREEN_EDGE + 0.12, -p1[1], p0[0], z0 - 0.3, -p0[1], p1[0], z1 + GREEN_EDGE + 0.12, -p1[1], p0[0], z0 + GREEN_EDGE + 0.12, -p0[1]);
      cp.push(p0[0], z0 + GREEN_EDGE + 0.13, -p0[1], p1[0], z1 + GREEN_EDGE + 0.13, -p1[1]);
    }
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.computeVertexNormals();
  const wall = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ color: 0xcfcac0, side: THREE.DoubleSide })); wall.castShadow = wall.receiveShadow = true; gAdd(wall);
  gAdd(lines(cp, new THREE.LineBasicMaterial({ color: 0xf3f0e8 })));
  // amphitheatre: granite steps in half rings, each a step down, to a stage at concourse level
  {
    const { c: [ax, ay], R, phi } = AMP, a0 = phi - Math.PI / 2, a1 = phi + Math.PI / 2;
    const yTop = hAt(ax + Math.cos(phi) * R, ay + Math.sin(phi) * R) + greenLift(ax + Math.cos(phi) * (R + 1), ay + Math.sin(phi) * (R + 1));
    const yBot = hAt(ax, ay) - 3.6, N = 10, dh = (yTop - yBot) / N;
    {   // the bowl goes below the street: push the terrain under it down to the stage
      const gp = ground.geometry.attributes.position;
      for (let i = 0; i < gp.count; i++) if (inAmp(gp.getX(i), -gp.getZ(i), 2)) gp.setY(i, yBot - 0.6);
      gp.needsUpdate = true; ground.geometry.computeVertexNormals();
    }
    const stoneA = new THREE.MeshLambertMaterial({ color: 0x86b35f }), stoneB = new THREE.MeshLambertMaterial({ color: 0x7aa857 }), riser = new THREE.MeshLambertMaterial({ color: 0xd9d4c8 });   // grass terraces, concrete risers
    const ed = [];
    for (let k = 0; k <= N; k++) {
      const ro = R * (1 - k / N * 0.82), ri = k < N ? R * (1 - (k + 1) / N * 0.82) : 0, yk = yTop - (k + 1) * dh + (k === N ? dh : 0);
      const s = new THREE.Shape(); s.absarc(ax, ay, ro, a0, a1, false);
      if (ri > 0) s.absarc(ax, ay, ri, a1, a0, true); else s.lineTo(ax + Math.cos(a0) * ro, ay + Math.sin(a0) * ro);
      const g = new THREE.ExtrudeGeometry(s, { depth: yk - (yBot - 0.4), bevelEnabled: false, curveSegments: 40 });
      g.rotateX(-Math.PI / 2); g.translate(0, yBot - 0.4, 0);
      const m = new THREE.Mesh(g, [k === N ? stoneB : k % 2 ? stoneA : stoneB, riser]); m.castShadow = m.receiveShadow = true; gAdd(m);
      for (let q = 0; q < 40; q++) { const t0 = a0 + (a1 - a0) * q / 40, t1 = a0 + (a1 - a0) * (q + 1) / 40; ed.push(ax + Math.cos(t0) * ro, yk + 0.02, -(ay + Math.sin(t0) * ro), ax + Math.cos(t1) * ro, yk + 0.02, -(ay + Math.sin(t1) * ro)); }
    }
    // the low building the bowl faces: white walls, a glazed front onto the steps, a green roof
    // level with the lawn
    {
      const D = 8, H = yTop - yBot + 0.7, ux = -Math.cos(phi), uy = -Math.sin(phi);   // away from the bowl
      const cx = ax + ux * (D / 2), cy = ay + uy * (D / 2);
      const grpB = new THREE.Group(); grpB.position.set(cx, yBot - 0.4, -cy); grpB.rotation.y = phi - Math.PI / 2;
      const white = new THREE.MeshLambertMaterial({ color: 0xf2f1ec }), roofG = new THREE.MeshLambertMaterial({ color: 0x7fae5f });
      const body = new THREE.Mesh(new THREE.BoxGeometry(2 * R + 2, H, D), [white, white, roofG, white, white, white]); body.position.y = H / 2; grpB.add(body);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(2 * R - 2, 2.4, 0.2), new THREE.MeshPhongMaterial({ color: 0x4f6f7a, specular: 0xcfe0e6, shininess: 80 }));
      gl.position.set(0, 1.7, -D / 2 - 0.05); grpB.add(gl);
      grpB.traverse(o => { o.castShadow = o.receiveShadow = true; }); gAdd(grpB);
    }
    // the straight stair cutting down through the terraces on the west side
    {
      const a = phi - 0.75, L = R * 0.82, sw = 1.6, st = new THREE.MeshLambertMaterial({ color: 0xdedad2 }), ps = [];
      const sx = ax + Math.cos(a) * R, sy = ay + Math.sin(a) * R, ex = ax + Math.cos(a) * (R - L), ey = ay + Math.sin(a) * (R - L);
      const n = 10;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, x = sx + (ex - sx) * f, y = sy + (ey - sy) * f, h = yTop - (yTop - yBot) * (k + 1) / n;
        const b = new THREE.Mesh(new THREE.BoxGeometry(L / n + 0.05, Math.max(0.2, h - (yBot - 0.4)), sw), st);
        b.position.set(x, (h + yBot - 0.4) / 2 + 0.03, -y); b.rotation.y = a; b.castShadow = b.receiveShadow = true; gAdd(b);
      }
    }
    gAdd(lines(ed, new THREE.LineBasicMaterial({ color: 0x8f887c, transparent: true, opacity: 0.6 })));
  }
  // perimeter footpath, inset from the granite edge
  {
    const n = GREEN.length, ins = [];
    const ccw = GREEN.reduce((s, p, i) => s + (GREEN[(i + 1) % n][0] - p[0]) * (GREEN[(i + 1) % n][1] + p[1]), 0) < 0;
    for (let i = 0; i < n; i++) {
      const p = GREEN[(i - 1 + n) % n], q = GREEN[i], r = GREEN[(i + 1) % n];
      const n1 = [-(q[1] - p[1]), q[0] - p[0]], n2 = [-(r[1] - q[1]), r[0] - q[0]], l1 = Math.hypot(...n1), l2 = Math.hypot(...n2);
      let bx = n1[0] / l1 + n2[0] / l2, by = n1[1] / l1 + n2[1] / l2; const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
      const sgn = ccw ? 1 : -1, cosH = Math.max(0.5, (n1[0] * bx + n1[1] * by) / l1);
      ins.push([q[0] + sgn * bx * 2.6 / cosH, q[1] + sgn * by * 2.6 / cosH, q[0] + sgn * bx * 4.4 / cosH, q[1] + sgn * by * 4.4 / cosH]);
    }
    const pp = [];
    for (let i = 0; i < n; i++) {
      const A = ins[i], B = ins[(i + 1) % n], L = Math.hypot(B[0] - A[0], B[1] - A[1]), k = Math.max(1, Math.ceil(L / 2));
      for (let s = 0; s < k; s++) {
        const f0 = s / k, f1 = (s + 1) / k, P = (f, o) => { const x = A[o] + (B[o] - A[o]) * f, y = A[o + 1] + (B[o + 1] - A[o + 1]) * f; return [x, hAt(x, y) + greenLift(x, y) + 0.06, -y]; };
        const mxp = A[0] + (B[0] - A[0]) * (f0 + f1) / 2, myp = A[1] + (B[1] - A[1]) * (f0 + f1) / 2;
        if (inAmp(mxp, myp, 1.5)) continue;
        const o0 = P(f0, 0), o1 = P(f1, 0), i0 = P(f0, 2), i1 = P(f1, 2);
        pp.push(...o0, ...o1, ...i1, ...o0, ...i1, ...i0);
      }
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.computeVertexNormals();
    const path = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: 0xe7dcc4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })); path.receiveShadow = true; gAdd(path);
  }
}
// trees: the foliage kit (foliage.js, tools/foliage_kit.py), one instanced mesh per shape with its trunk; heights from the
// tree survey in world.json. Shape, turn and tint come from the tree's place, so they are the same on every visit
const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8a7560 });
const kitGeo = {}, kitGeometry = name => kitGeo[name] ||= (() => {      // flat faces, each in one colour
  const K = window.FOLIAGE[name], n = K.i.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
  for (let f = 0; f < n; f += 3) for (let a = 0; a < 3; a++) {
    const c = (K.c[K.i[f] * 3 + a] + K.c[K.i[f + 1] * 3 + a] + K.c[K.i[f + 2] * 3 + a]) / 3000;
    for (let k = 0; k < 3; k++) { P[(f + k) * 3 + a] = K.p[K.i[f + k] * 3 + a] / 1e4; C[(f + k) * 3 + a] = c; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
})();
const placeHash = (x, y, k) => { const v = Math.sin(x * 12.9898 + y * 78.233 + k * 37.7) * 43758.5453; return v - Math.floor(v); };
// list: { x, y (map), z (foot), h (height), r (crown radius), kit (shape) }; each gets its mesh and place in it as t.mesh, t.at
function plantTrees(list) {
  const by = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  for (const t of list) (by[t.kit] ||= []).push(t);
  return Object.keys(by).map(kit => {
    const im = new THREE.InstancedMesh(kitGeometry(kit), treeMat, by[kit].length);
    by[kit].forEach((t, i) => {
      m4.compose(new THREE.Vector3(t.x, t.z, -t.y), q.setFromAxisAngle(up, placeHash(t.x, t.y, 3) * Math.PI * 2), new THREE.Vector3(t.r, t.h, t.r)); im.setMatrixAt(i, m4);
      const v = placeHash(t.x, t.y, 4), w = placeHash(t.x, t.y, 5); im.setColorAt(i, col.setRGB(0.93 + v * 0.16, 0.94 + w * 0.1, 0.9 + v * 0.06));
      t.mesh = im; t.at = i;
    });
    im.castShadow = im.receiveShadow = true; return im;
  });
}
{
  const T = GR.trees, near = (x, y) => Math.hypot(x + 75, y + 10) < 260, list = [];     // near the campus: the fuller shapes
  T.forEach(([x, y, h, k], i) => {
    if (inAmp(x, y, 1.5) || (([u, v]) => u > -14 && u < 88 && v > -3 && sossSite(u, v) != null)(sossUV(x, y)) || lawSite(...lawUV(x, y)) != null || (([u, v]) => u > -58 && u < -13 && v > 28 && v < 57)(lawUV(x, y)) || (GREEN.length && greenDist(x, y)[0] > 1.5)) return;
    // the crown keeps the width and top it always had. Kinds (engine/tools/compile.mjs): 0 mapped in OpenStreetMap, 1 a canopy
    // peak in the height survey, 2 woodland filled in between. Species are not recorded: tall trees are drawn as rain trees more often
    const r = Math.max(2, h * 0.34) * (0.85 + ((i * 7919) % 100) / 330), a = placeHash(x, y, 1) < 0.5 ? 0 : 1, b = placeHash(x, y, 2);
    const kit = k === 2 ? `wood${a}lo` : (h > 13 && b < 0.55 ? 'rain' + a : b < 0.8 ? 'round' + a : 'tall0') + (near(x, y) ? 'hi' : 'lo');
    list.push({ x, y, z: hAt(x, y) + greenLift(x, y), h: h * 0.62 + Math.max(2, h * 0.36), r, kit });
  });
  scene.add(...plantTrees(list));
  greenTreeSwap = { hide: [] };
  for (const t of list) {
    const { x, y } = t;
    // also the map trees on the lawn's edge strip and the one between the lawn and the pools: the model has its own trees there
    const onGreen = GREEN.length && (greenDist(x, y)[0] > -7 || Math.hypot(x + 17.4, y - 17.2) < 3);
    if (!onGreen && !GREEN_MODEL_TREES.some(([tx, ty]) => Math.hypot(x - tx, y - ty) < 6) && !greenModelZone(x, y)) continue;
    const m = new THREE.Matrix4(); t.mesh.getMatrixAt(t.at, m); greenTreeSwap.hide.push([t.mesh, t.at, m]);
  }
  if (GREEN.length) {
    // the Bodhi tree: 19th-century, transplanted onto the green when the campus was built; one
    // broad, spreading crown over the lawn
    const bx = -65.5, by = 30.5, old = [{ x: bx, y: by, z: hAt(bx, by) + greenLift(bx, by), h: 19.5, r: 11, kit: 'tall0hi' }];
    // the large rain trees that ring the lawn, crowns placed and sized from the 2025 imagery
    // [x, y, crown radius]
    const RING = [[-96.7, 34, 11], [-99.5, 20, 9.5], [-86, 6, 8.5], [-78, -4, 7], [-58.7, 56.5, 9.5], [-77.7, 60, 7], [-100, 60, 7],
      [-41, 60, 8.5], [-34.5, 51, 8.5], [-38, 37.5, 11], [-26, 25, 9.5], [-17, 46, 8.5], [-8.5, 30.6, 8.5]];
    RING.forEach(([x, y, r], i) => old.push({ x, y, z: hAt(x, y) + greenLift(x, y), h: r * 1.5 * 0.68 + r * 0.55, r, kit: `rain${i % 2}hi` }));
    gAdd(...plantTrees(old));
  }
}

// the fine ground around Law. While Law is open it drops to just under the chosen floor, so the hill never covers a plan
const lawGround = (() => {
  if (!FINE) return null;
  const { C, R, st, x0, y0, z } = FINE, [tx0, ty0, tx1, ty1] = GR.tex, pos = new Float32Array(C * R * 3), uv = new Float32Array(C * R * 2), idx = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, x = x0 + c * st, y = y0 + r * st;
    pos.set([x, z[i], -y], i * 3); uv.set([(x - tx0) / (tx1 - tx0), (y - ty0) / (ty1 - ty0)], i * 2);
    if (r === R - 1 || c === C - 1) continue;
    const q = [i, i + 1, i + C, i + C + 1], zs = q.map(k => z[k]), [u, v] = lawUV(x + st / 2, y + st / 2);
    const arch = Math.abs(v - 41) < 7.7 ? -44.4 + 9 * (1 - Math.sqrt(1 - (Math.max(0, Math.abs(v - 41) - 0.8) / 7.6) ** 2)) : Infinity;
    if (u > arch && u < -30 && Math.max(...zs) > 1.9) continue;          // the open mouth of the tunnel: in front of the arch's rim only the road
    idx.push(i, i + 1, i + C, i + 1, i + C + 1, i + C);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, M.ground); m.receiveShadow = m.castShadow = true; scene.add(m);
  let cap = Infinity, old = false, p = 1; const from = new Float32Array(z.length), goal = new Float32Array(z.length);
  const nor = g.attributes.normal, nFrom = new Float32Array(nor.array.length), nGoals = new Map(); let nGoal = null;
  return { mesh: m, press(to = cap, plain = old) {
    if (to === cap && plain === old) return; cap = to; old = plain;
    const src = old ? FINE.plain : z;
    for (let i = 0; i < z.length; i++) { from[i] = pos[i * 3 + 1]; goal[i] = Math.min(src[i], cap + FINE.zone[i] * 1.1); }     // rising again evenly outside the plans
    nFrom.set(nor.array);
    const key = cap + '|' + old;
    if (!nGoals.has(key)) {
      for (let i = 0; i < z.length; i++) pos[i * 3 + 1] = goal[i];
      g.computeVertexNormals(); nGoals.set(key, nor.array.slice());
      for (let i = 0; i < z.length; i++) pos[i * 3 + 1] = from[i];
      nor.array.set(nFrom);
    }
    nGoal = nGoals.get(key); p = 0;
  }, step(dt) {
    if (p >= 1) return false;
    p = reduced ? 1 : Math.min(1, p + dt / 750); const k = p * p * (3 - 2 * p);
    for (let i = 0; i < z.length; i++) pos[i * 3 + 1] = from[i] + (goal[i] - from[i]) * k;
    for (let i = 0; i < nFrom.length; i++) nor.array[i] = nFrom[i] + (nGoal[i] - nFrom[i]) * k;      // the shader renormalises
    g.attributes.position.needsUpdate = nor.needsUpdate = true;
    return true;
  } };
})();
/* ---------- Fort Canning Tunnel: portal headwall where Fort Canning Link dives under the hill ---------- */
for (const p0 of GR.portals || []) {
  if (FINE && Math.hypot(p0.x - LAW_AT.x, p0.y - LAW_AT.y) < 90) continue;   // the mouth by Law is modelled: models/law_site.glb
  // the east portal faces the Law School: it sits square-on to the centre of the pearl
  const pr = MX.law && MX.law.pearl, p = { ...p0 };
  if (pr) { const t = (pr.c[0] - p.x) * p.dir[0] + (pr.c[1] - p.y) * p.dir[1], qx = p.x + p.dir[0] * t, qy = p.y + p.dir[1] * t;
    if (Math.hypot(qx - p.x, qy - p.y) < 40) { p.x = qx; p.y = qy; } }
  const [dx, dy] = p.dir, ang = Math.atan2(dy, dx), z = hAt(p.x - dx * 4, p.y - dy * 4), W = p.w + 1.5, H = 6.2;
  // the DEM cuts a trench up to where OSM ends the road; with the portal moved forward, fill that
  // trench back to the hillside behind it (it may run into Connexion's flank a little)
  const nx = -dy, ny = dx, hill = (t, s) => hAt(p.x + dx * Math.max(t, 26) + nx * s, p.y + dy * Math.max(t, 26) + ny * s);
  let zTop = z + H + 3;
  if (p.x !== p0.x) {
    const gp = ground.geometry.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const vx = gp.getX(i), vy = -gp.getZ(i), t = (vx - p.x) * dx + (vy - p.y) * dy, s = (vx - p.x) * nx + (vy - p.y) * ny;
      const [lu, lv] = lawUV(vx, vy);
      if (lu > -64 && lu < 0 && lv < 26) continue;   // under Law's own hill entrance: fill there would cover its L1 and basement plans
      if (t > 7 && t < 40 && Math.abs(s) < 32) gp.setY(i, Math.max(gp.getY(i), hill(t, s) - Math.max(0, Math.abs(s) - 24) * 0.4));
    }
    gp.needsUpdate = true; ground.geometry.computeVertexNormals();
    zTop = Math.max(zTop, hill(0, 0) + 0.4);
  }
  const conc = new THREE.MeshLambertMaterial({ color: 0xc9c4b8 }), dark = new THREE.MeshBasicMaterial({ color: 0x1b1f23 });
  const grp = new THREE.Group();
  const WH = zTop - (z - 0.2);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.6, WH, W + 14), conc); wall.position.set(0, WH / 2, 0);
  const grass = new THREE.MeshLambertMaterial({ color: 0xa9c48a });
  const hole = new THREE.Mesh(new THREE.BoxGeometry(8, H, W), [grass, dark, grass, dark, grass, grass]); hole.position.set(3.1, H / 2, 0);   // the bore, back under the hill
  // earth over the bore up to the hillside, between the headwall and where the terrain rises
  const bh = Math.max(0.1, WH - 0.4);
  const berm = new THREE.Mesh(new THREE.BoxGeometry(8.5, bh, W + 13), [grass, grass, grass, grass, grass, grass]); berm.position.set(4.9, bh / 2, 0); grp.add(berm);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, W + 14.4), conc); lintel.position.set(-0.2, WH + 0.2, 0);
  // wing walls flaring back into the slope
  // wing walls stepping down from the headwall alongside the approach
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const hh = WH * (1 - k * 0.3); const ww = new THREE.Mesh(new THREE.BoxGeometry(4, hh, 0.9), conc); ww.position.set(-2.5 - k * 4, hh / 2, s * (W / 2 + 1.2)); grp.add(ww); }
  grp.add(wall, hole, lintel);
  grp.position.set(p.x, z - 0.2, -p.y); grp.rotation.y = ang;          // local +x points into the tunnel
  grp.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(grp);
}

/* ---------- buildings ---------- */
const shells = {};          // building id -> [groups]
const bInfo = {};           // building id -> { box, top (absolute), base }
const pickables = [];
const ctxGroups = [];
const toV = ([x, y], h) => new THREE.Vector3(x, h, -y);
// low-pitched gable roof with eaves over an oriented rectangle (SMU's terracotta wings)
function gableRoof(pt, y0, eave, ridge, dir, S) {
  const u = [Math.cos(dir), Math.sin(dir)], v = [-u[1], u[0]], c = pt.reduce((a, p) => [a[0] + p[0] / pt.length, a[1] + p[1] / pt.length], [0, 0]);
  const su = pt.map(p => (p[0] - c[0]) * u[0] + (p[1] - c[1]) * u[1]), sv = pt.map(p => (p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1]);
  const o = 1.1, s0 = Math.min(...su) - o, s1 = Math.max(...su) + o, t0 = Math.min(...sv) - o, t1 = Math.max(...sv) + o, tm = (t0 + t1) / 2;
  const P = (s, t) => [c[0] + s * u[0] + t * v[0], c[1] + s * u[1] + t * v[1]];
  const ye = y0 + eave - 0.25, yr = ye + Math.min(Math.max(ridge - eave, 1), Math.tan(THREE.MathUtils.degToRad(13)) * (t1 - t0) / 2);   // SMU roofs: low pitch
  const A = toV(P(s0, t0), ye), B = toV(P(s1, t0), ye), Cc = toV(P(s1, t1), ye), D = toV(P(s0, t1), ye), R1 = toV(P(s0, tm), yr), R2 = toV(P(s1, tm), yr);
  const slope = Math.hypot(tm - t0, yr - ye), pos = [], uvs = [];
  const quad = (a, b, cc, d, uv) => { pos.push(...a, ...b, ...cc, ...a, ...cc, ...d); uvs.push(...uv[0], ...uv[1], ...uv[2], ...uv[0], ...uv[2], ...uv[3]); };
  quad([A.x, A.y, A.z], [B.x, B.y, B.z], [R2.x, R2.y, R2.z], [R1.x, R1.y, R1.z], [[s0, 0], [s1, 0], [s1, slope], [s0, slope]]);
  quad([Cc.x, Cc.y, Cc.z], [D.x, D.y, D.z], [R1.x, R1.y, R1.z], [R2.x, R2.y, R2.z], [[s1, 0], [s0, 0], [s0, slope], [s1, slope]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals();
  const roof = new THREE.Mesh(g, S.roofDS ||= Object.assign(S.roof.clone(), { side: THREE.DoubleSide }));
  const e = [];                                         // gable ends + soffit
  for (const [a, b, r] of [[A, D, R1], [B, Cc, R2]]) e.push(a.x, a.y, a.z, b.x, b.y, b.z, r.x, r.y, r.z);
  e.push(A.x, A.y, A.z, B.x, B.y, B.z, Cc.x, Cc.y, Cc.z, A.x, A.y, A.z, Cc.x, Cc.y, Cc.z, D.x, D.y, D.z);
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(e, 3)); ge.computeVertexNormals();
  const ends = new THREE.Mesh(ge, S.soffit);
  roof.castShadow = ends.castShadow = true; roof.receiveShadow = true;
  {   // rows of white skylights along each slope, as on every SMU terracotta roof
    const sp = [], ny = 0.1;
    // solar arrays: blocks along each slope with a terracotta strip between, a rim left round them
    for (let s = s0 + 2.2; s < s1 - 2.2 - 3; s += 9.6) for (const [ta, tb] of [[t0 + 1.8, tm - 0.9], [tm + 0.9, t1 - 1.8]]) {
      const hy = t => ye + (yr - ye) * (1 - Math.abs(t - tm) / (tm - t0)) + ny;
      const se = Math.min(s + 8.6, s1 - 2.2), q = [[s, ta], [se, ta], [se, tb], [s, tb]].map(([a, b]) => { const w = P(a, b); return [w[0], hy(b), -w[1]]; });
      sp.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.computeVertexNormals();
    const uvs = []; for (let k = 0; k < sp.length / 3; k++) uvs.push(sp[k * 3] / 3.2, sp[k * 3 + 2] / 3.2);
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    S.skyMat ||= new THREE.MeshLambertMaterial({ map: flatTex('#1e2836', 'pv'), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    var sky = new THREE.Mesh(sg, S.skyMat); sky.receiveShadow = true;
  }
  const ln = lines([A, B, B, Cc, Cc, D, D, A, R1, R2, A, R1, D, R1, B, R2, Cc, R2].flatMap(p => [p.x, p.y, p.z]).reduce((o, v, i, a) => (i % 6 === 0 && o.push(...a.slice(i, i + 6)), o), []), M.edge);
  return [roof, ends, ln, sky];
}
// inward miter offset of a simple polygon ([[x, y]...]), for recessed ground floors
function insetPoly(poly, d) {
  const n = poly.length, A = poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * p[1], 0), sg = A > 0 ? 1 : -1;
  return poly.map((q, i) => {
    const p = poly[(i - 1 + n) % n], r = poly[(i + 1) % n];
    const e1 = [q[0] - p[0], q[1] - p[1]], e2 = [r[0] - q[0], r[1] - q[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
    const n1 = [-e1[1] / l1 * sg, e1[0] / l1 * sg], n2 = [-e2[1] / l2 * sg, e2[0] / l2 * sg];   // inward normals
    let bx = n1[0] + n2[0], by = n1[1] + n2[1]; const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
    const k = Math.min(2.5, 1 / Math.max(0.4, bx * n1[0] + by * n1[1]));
    return [q[0] + bx * d * k, q[1] + by * d * k];
  });
}
// cream stone drums banded in buff, with dark slit windows: the bulging volumes on SMU's facades
let DRUM = null;
function drumTex() {
  if (DRUM) return DRUM;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#e6d9c2'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#cdbb9b'; for (let y = 4; y < 64; y += 11) g.fillRect(0, y, 128, 4);
  g.fillStyle = '#3c474c'; g.fillRect(14, 22, 30, 2); g.fillRect(70, 44, 40, 2); g.fillRect(96, 11, 22, 2);
  g.fillStyle = '#5d676b'; g.fillRect(0, 60, 128, 4);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 9, 1 / 4.3); t.colorSpace = THREE.SRGBColorSpace;
  return DRUM = t;
}
const lawLink = new THREE.Group();          // the covered link between SOSS and Law: kept apart, so it stays when Law's detailed model is shown
const PILOTI = new Set(['soe', 'scis1', 'lkcsb', 'lks', 'soa', 'admin']);   // recessed ground floors behind round columns (Street View)
function smuBuilding(bid, mx) {
  const S = bmat(bid), st = S.st, base = mx.base, grp = new THREE.Group();
  let top = 0;
  const flatMat = cls => cls === 'green' ? S.green : cls === 'grey' ? (bid === 'lks' || bid === 'soss' ? S.pv : S.metal) : cls === 'tile' ? S.roof : (bid === 'soss' ? S.pv : S.light);
  const pearl = mx.pearl ? { x: mx.pearl.c[0], y: mx.pearl.c[1], r: mx.pearl.r } : null;
  const cen = q => { let x = 0, y = 0; for (const v of q) { x += v[0]; y += v[1]; } return [x / q.length, y / q.length]; };
  const glassMat = S.glassRoof ||= new THREE.MeshPhongMaterial({ color: 0x5f97a0, specular: 0xd8e8ec, shininess: 90, map: flatTex('#8fb9c2', 'metal') });
  const darkGlass = S.darkGlass ||= new THREE.MeshPhongMaterial({ color: 0x34414d, specular: 0x9fb0bf, shininess: 80, map: flatTex('#6e7d8a', 'pv') });
  // details from Google Earth: roofs that are glazed rather than solid
  const roofOverride = p => {
    const [cx, cy] = cen(p.poly), A = area(p.poly.flat());
    if (bid === 'soe' && p.kind === 'flat' && p.cls === 'grey' && A > 100 && cx < -150) return A > 200 ? S.light : S.green;   // light roof and planted strip between the wings
    if (bid === 'scis1' && p.kind === 'flat' && p.h < 8 && A < 60) return glassMat;                         // teal glass box at the green
    if (bid === 'law' && p.kind === 'flat' && p.cls !== 'green' && A > 300) return S.pv;                   // solar arrays over most of the Law roofs
    if (bid === 'soa' && p.kind === 'flat' && p.h > 15 && A > 100) return S.pv;                             // SOA's flat roofs are solar arrays too
    return null;
  };
  for (const p of mx.parts) {
    let ph = p.h;
    // LKCSB: the scan breaks the courtyard block into many small roofs; level them to one cornice
    if (st.court && p.kind === 'flat' && p.h > 15 && area(p.poly.flat()) < 400) ph = 22.2;
    const sh = shapeOf(p.poly, p.holes || []), h = Math.max(3, ph);
    const atrium = false;
    // z0: a block that starts above the ground (SOE's stone bays sit on the colonnade)
    const z0 = p.z0 || 0, A0 = area(p.poly.flat()), recess = !z0 && PILOTI.has(bid) && h > 10 && A0 > 150, gh = Math.min(st.sh, h - 1);
    const g = z0 ? prism(sh, base + z0, h - z0) : recess ? prism(sh, base + gh, h - gh) : prism(sh, base, h);
    // the stone-banded drums are LKCSB/LKS/SOA's; SOE and SCIS1 are white bands and teal ribbon glazing all
    // round (Google Earth 3D), so they keep the ordinary skin
    // the stone-banded drums (LKCSB, LKS, SOA, and SOE's bays along Bencoolen and Stamford: Street View);
    // SCIS1 is faceted teal glass with planters instead
    const drum = p.skin === 'drum' || (!p.skin && PILOTI.has(bid) && bid !== 'soe' && bid !== 'scis1' && p.kind === 'flat' && p.h > 15 && A0 > 40 && A0 < 400);
    const body = new THREE.Mesh(g, [p.kind === 'gable' ? S.light : roofOverride(p) ? roofOverride(p) : atrium ? (S.skylight ||= new THREE.MeshLambertMaterial({ map: flatTex('#a9c9d3', 'metal') })) : flatMat(bid === 'law' && p.cls === 'light' ? 'light' : p.cls), drum ? (S.drum ||= new THREE.MeshLambertMaterial({ map: drumTex() })) : S.wall]);
    body.castShadow = body.receiveShadow = true; body.userData.bid = bid; pickables.push(body);
    grp.add(body, lines(new THREE.EdgesGeometry(g, 30).attributes.position.array, M.edge));
    if (recess) {
      // ground floor set back behind a colonnade of white round columns, under the soffit
      const ip = insetPoly(p.poly, 2.4);
      const gm = new THREE.Mesh(prism(shapeOf(ip), base, gh), [S.trim, S.ground]); gm.receiveShadow = true; grp.add(gm);
      const sof = new THREE.Mesh(prism(sh, base + gh - 0.05, 0.1), [S.soffit, S.soffit]); grp.add(sof);
      const cols = [];
      for (let i = 0; i < p.poly.length; i++) {
        const a = ip[i], b = ip[(i + 1) % ip.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), o = p.poly[i], o2 = p.poly[(i + 1) % p.poly.length];
        for (let t = 3; t < L - 2; t += 7.5) { const f = t / L; cols.push([a, b, f, o, o2]); }
      }
      const cm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.38, 0.38, 1, 12), S.col ||= new THREE.MeshLambertMaterial({ color: 0xf6f6f2 }), cols.length), m4 = new THREE.Matrix4();
      cols.forEach(([a, b, f, o, o2], k) => {
        const ix = a[0] + (b[0] - a[0]) * f, iy = a[1] + (b[1] - a[1]) * f, ox = o[0] + (o2[0] - o[0]) * f, oy = o[1] + (o2[1] - o[1]) * f;
        const x = ox + (ix - ox) * 0.3, y = oy + (iy - oy) * 0.3;          // just inside the slab edge
        cm.setMatrixAt(k, m4.compose(new THREE.Vector3(x, base + gh / 2, -y), new THREE.Quaternion(), new THREE.Vector3(1, gh, 1)));
      });
      cm.castShadow = true; grp.add(cm);
    } else if (h > 6 && !z0) {                     // ground storey skin
      const gm = new THREE.Mesh(prism(sh, base, Math.min(st.sh, h - 1)), [S.trim, S.ground]); gm.receiveShadow = true; grp.add(gm);
    }
    if (p.kind === 'gable') grp.add(...gableRoof(p.poly, base, h, p.ridge, p.dir, S));
    top = Math.max(top, p.ridge || h);
    // rooftop plant on light flat roofs
    if (p.kind === 'flat' && p.cls === 'light' && !atrium && area(p.poly.flat()) > 180 && bid !== 'conx' && bid !== 'law') {   // Law's roofs are solar arrays
      const xs = p.poly.map(q => q[0]), ys = p.poly.map(q => q[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      let seed = Math.abs(Math.round(x0 * 7 + y0 * 13)) % 997 + 1;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let k = 0, placed = 0; k < 30 && placed < 3; k++) {
        const w = 3 + rnd() * 5, d = 2.5 + rnd() * 3, x = x0 + w + rnd() * Math.max(0, x1 - x0 - 2 * w), y = y0 + d + rnd() * Math.max(0, y1 - y0 - 2 * d);
        if (![[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]].every(([px, py]) => inPoly(px, py, p.poly) && !inPoly(px, py, CONX_ROOF))) continue;   // none under Connexion's roof
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, 2, d), S.soffit); box.position.set(x, base + h + 1, -y);
        box.castShadow = box.receiveShadow = true; grp.add(box); placed++;
      }
    }
  }
  if (pearl) {
    // Kwa Geok Choo Law Library: a glazed pearl at the west end, ribbed in silver, its foot
    // sunk into the slope of Canning Rise
    const R = pearl.r, cy = base + R - 3.5;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 56, 32),
      new THREE.MeshPhongMaterial({ color: 0x9aa7b2, specular: 0xe8eef2, shininess: 90, emissive: 0x161c22 }));
    dome.position.set(pearl.x, cy, -pearl.y); dome.castShadow = dome.receiveShadow = true;
    dome.userData.bid = bid; pickables.push(dome); grp.add(dome);
    const rib = [], P3 = (ph, a, k = 1.004) => [pearl.x + R * k * Math.sin(ph) * Math.cos(a), cy + R * k * Math.cos(ph), -(pearl.y + R * k * Math.sin(ph) * Math.sin(a))];
    for (let k = 0; k < 64; k++) for (let s = 0; s < 24; s++) rib.push(...P3(s / 24 * Math.PI, k / 64 * Math.PI * 2), ...P3((s + 1) / 24 * Math.PI, k / 64 * Math.PI * 2));
    grp.add(lines(rib, new THREE.LineBasicMaterial({ color: 0xf4f6f8, transparent: true, opacity: 0.85 })));
    top = Math.max(top, cy - base + R);
  }
  const roofTop = (x, y) => { let z = base; for (const p of mx.parts) if (p.kind === 'flat' && inPoly(x, y, p.poly)) z = Math.max(z, base + Math.max(3, p.h)); return z; };
  if (bid === 'lks') {
    // two square teal skylights on the library roof, and the planted edge of its curved north end
    for (const [x, y] of [[-31, -14], [-17, -36]]) {
      const z = roofTop(x, y), sk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 4.2), glassMat); sk.position.set(x, z + 0.35, -y); sk.rotation.y = -0.6; grp.add(sk);
    }
    const green = S.planter ||= new THREE.MeshLambertMaterial({ color: 0x6f9a55 });
    for (const p of mx.parts) {
      const [cx, cy] = cen(p.poly);
      if (p.kind !== 'flat' || p.h < 15 || p.h > 20 || cy < -40 || area(p.poly.flat()) < 150) continue;
      const pts = [];
      for (let i = 0; i < p.poly.length; i++) {
        const a = p.poly[i], b = p.poly[(i + 1) % p.poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let t = 0; t < L; t += 1.6) pts.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]);
      }
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.9, 1.1), green, pts.length), m4 = new THREE.Matrix4();
      pts.forEach(([x, y], i) => { const k = 0.9 / Math.hypot(x - cx, y - cy), X = x + (cx - x) * k, Y = y + (cy - y) * k; im.setMatrixAt(i, m4.makeTranslation(X, base + Math.max(3, p.h) + 0.45, -Y)); });
      grp.add(im);
    }
  }
  if (bid === 'scis1') {
    // the curved glass south-west end, facing the museum, is banded with planters at every floor
    const green = S.planter ||= new THREE.MeshLambertMaterial({ color: 0x6f9a55 });
    for (const p of mx.parts) {
      const [cx] = cen(p.poly); if (p.kind !== 'flat' || cx > -95 || p.h < 12) continue;
      const pts = [];
      for (let i = 0; i < p.poly.length; i++) { const a = p.poly[i], b = p.poly[(i + 1) % p.poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t < L; t += 1.4) pts.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); }
      const lv = []; for (let z = base + st.sh + 1; z < base + p.h - 1; z += 4.2) lv.push(z);
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.9, 0.9), green, pts.length * lv.length), m4 = new THREE.Matrix4(); let k = 0;
      for (const z of lv) for (const [x, y] of pts) im.setMatrixAt(k++, m4.makeTranslation(x, z, -y));
      grp.add(im);
    }
  }
  if (bid === 'admin') {
    // the tower's south-west end is a solid white stone wall with one narrow glazed slot
    const poly = mx.parts[0].poly, n = poly.length, sgA = poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * p[1], 0) > 0 ? 1 : -1, H = mx.parts[0].h;
    const stone = new THREE.MeshLambertMaterial({ color: 0xeeeeea });
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 10) continue;
      const nx = (b[1] - a[1]) / L * sgA, ny = -(b[0] - a[0]) / L * sgA;            // outward normal
      if (!(nx < -0.4 && ny < -0.4)) continue;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), w = (L - 2.2) / 2;
      for (const s of [-1, 1]) {
        const f = 0.5 + s * (w / 2 + 1.1) / L, x = a[0] + (b[0] - a[0]) * f + nx * 0.35, y = a[1] + (b[1] - a[1]) * f + ny * 0.35;
        const pan = new THREE.Mesh(new THREE.BoxGeometry(w, H, 0.7), stone); pan.position.set(x, base + H / 2, -y); pan.rotation.y = ang; pan.castShadow = pan.receiveShadow = true; grp.add(pan);
      }
    }
  }
  if (bid === 'law') {
    // along Fort Canning Link (north-east side) the lower two storeys are pale white panel walls
    // with grey louvre bands, under the charcoal upper floors (Street View)
    const wp = S.whitePanel ||= new THREE.MeshLambertMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#e9eae7'; g.fillRect(0, 0, 64, 128); g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, 0, 1.5, 128); g.fillRect(0, 63, 64, 1.5);
      g.fillStyle = '#7d8388'; for (let y = 30; y < 44; y += 3) g.fillRect(0, y, 64, 1.6); for (let y = 94; y < 108; y += 3) g.fillRect(0, y, 64, 1.6);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })() });
    const HP = 2 * st.sh;
    for (const [a, b] of [[[-87.3, -182.1], [-98.9, -173.3]], [[-92.9, -174.2], [-111.6, -160.8]], [[-113.1, -163.1], [-120.5, -158.0]], [[-121.1, -153.4], [-126.2, -150.2]], [[-129.6, -150.9], [-156.2, -134.1]], [[-166.3, -152.6], [-169.5, -148.1]]]) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
      const geo = new THREE.BoxGeometry(L, HP, 0.4), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L / 6, uv.getY(i) * HP / (2 * st.sh) * 2);
      const w = new THREE.Mesh(geo, wp); w.position.set((a[0] + b[0]) / 2 + nx * 0.3, base + HP / 2, -((a[1] + b[1]) / 2 + ny * 0.3)); w.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]);
      w.castShadow = w.receiveShadow = true; grp.add(w);
    }
  }
  if (bid === 'law' && pearl) {
    // the pearl is joined straight onto the Law block: a low dark-roofed wedge on its north-east
    // side and the building's west face against its east side (Google Earth imagery, 28 May 2025)
    const link = [[-182, -126.4], [-165.3, -125.3], [-159.8, -132], [-170, -146], [-172, -158], [-178, -158]];
    const lm = new THREE.Mesh(prism(shapeOf(link), base, 11), [S.darkRoof ||= new THREE.MeshLambertMaterial({ color: 0x5b6168 }), S.wall]);
    lm.castShadow = lm.receiveShadow = true; lm.userData.bid = bid; pickables.push(lm); grp.add(lm);
  }
  if (bid === 'law') {
    // SOSS and Law stand ~12 m apart: only an enclosed bridge with a canopy over it crosses the gap;
    // the two roofs stay separate (gap measured on the terrain-corrected 2025 imagery, tools/footprints.py)
    const ex = 0.848, ey = -0.53, nx = -ey, ny = ex;           // along SOSS's north-east face / across the gap (towards Law)
    const cx = -172.8, cy = -192.6, L = 15, Wd = 4, z0 = GEO.soss.levels.find(l => l.l === 'L3').z;
    const ang = Math.atan2(ny, nx);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(L, 3.3, Wd), S.glassWall ||= new THREE.MeshPhongMaterial({ color: 0x6f8f99, specular: 0xd0e0e6, shininess: 70, transparent: true, opacity: 0.85 }));
    deck.position.set(cx, z0 + 1.65, -cy); deck.rotation.y = ang; deck.castShadow = true; lawLink.add(deck);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(L, 0.4, Wd + 0.4), S.soffit); slab.position.set(cx, z0 - 0.2, -cy); slab.rotation.y = ang; lawLink.add(slab);
    const cover = new THREE.Mesh(new THREE.BoxGeometry(L + 1, 0.3, Wd + 2.2), S.darkRoof ||= new THREE.MeshLambertMaterial({ color: 0x5b6168 })); cover.position.set(cx, z0 + 3.6, -cy); cover.rotation.y = ang; cover.castShadow = true; lawLink.add(cover); scene.add(lawLink);
  }
  if (bid === 'conx') {
    // floating roof with photovoltaics, and the full-height screen of slender yellow fins
    // the solar roof over Connexion and the walkway beside it, as in the 28 May 2025 imagery: a plain
    // five-sided plate, its west point over the lawn, its straight east edge along SOA's west face
    const roofShape = CONX_ROOF;
    const H = top, rs = shapeOf(roofShape), RZ = base + H + 0.6;   // the roof plate sits just over the body, on a shallow fascia
    const roof = new THREE.Mesh(prism(rs, RZ, 0.7), [S.pv, S.soffit]); roof.castShadow = roof.receiveShadow = true; grp.add(roof);
    for (const q of mx.roofOver.filter((q, i) => i % 3 === 0 && inPoly(q[0], q[1], roofShape))) { const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, RZ - base - H, 6), S.fin); col.position.set(q[0], (base + H + RZ) / 2, -q[1]); grp.add(col); }
    const pts = mx.screen, fins = [];
    let acc = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
      for (let t = (1.8 - acc) % 1.8; t < L; t += 1.8) fins.push([a[0] + (c[0] - a[0]) * t / L, a[1] + (c[1] - a[1]) * t / L, ang]);
      acc = (acc + L) % 1.8;
    }
    const fm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1, 0.7), S.fin, fins.length), m4 = new THREE.Matrix4();
    fins.forEach(([x, y, a], i) => fm.setMatrixAt(i, m4.compose(new THREE.Vector3(x, base + st.sh + (H - st.sh + 1) / 2, -y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a + Math.PI / 2), new THREE.Vector3(1, H - st.sh + 1, 1))));
    fm.castShadow = true; grp.add(fm);
    // yellow timber volumes inserted into the frame, stacked and cantilevered out past it
    const timber = S.timber ||= new THREE.MeshLambertMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.fillStyle = st.trim; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(120,80,10,0.22)'; for (let x = 0; x < 64; x += 6) g.fillRect(x, 0, 1.5, 64);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(0.25, 0.25); return t; })() });
    const ring = mx.screen, per = []; let tot = 0;
    const orient = ring.reduce((s, p, i) => s + p[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * p[1], 0) > 0 ? 1 : -1;
    for (let i = 0; i < ring.length; i++) { const a = ring[i], c = ring[(i + 1) % ring.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); per.push([a, c, L, tot]); tot += L; }
    const at = s => { for (const [a, c, L, t0] of per) if (s < t0 + L) { const f = (s - t0) / L; return [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f, Math.atan2(c[1] - a[1], c[0] - a[0])]; } return [...ring[0], 0]; };
    [[0.04, 1, 1, 9], [0.13, 2, 2, 12], [0.24, 1, 1, 7], [0.31, 3, 1, 10], [0.42, 2, 2, 8], [0.55, 1, 1, 11], [0.63, 3, 2, 9], [0.74, 2, 1, 12], [0.86, 1, 2, 8], [0.93, 3, 1, 7]].forEach(([f, lv, n, w]) => {
      const [x, y, ang] = at(f * tot), hgt = n * st.sh - 0.6, out = 1.6 + (lv % 2) * 1.2;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, 5 + out), timber);
      const nx = Math.sin(ang) * orient, ny = -Math.cos(ang) * orient;   // outward normal
      box.position.set(x + nx * (out - 5) / 2, base + lv * st.sh + hgt / 2 + 0.3, -(y + ny * (out - 5) / 2));
      box.rotation.y = ang; box.castShadow = box.receiveShadow = true; grp.add(box);
      grp.add(lines(new THREE.EdgesGeometry(box.geometry).applyMatrix4(box.updateMatrix() || box.matrix).attributes.position.array, M.edge));
    });
    // between Connexion and SOA is an open walkway (covered by the roof above); one bridge crosses it on level 3
    const bx = [-98.3, -99.7], by = [-82.6, -95.0], bl = Math.hypot(by[0] - bx[0], by[1] - bx[1]) + 3;   // Connexion's face to SOA's tall block, bedded 1.5 m into each
    const br = new THREE.Mesh(new THREE.BoxGeometry(bl, 4, 6), S.wall);
    br.position.set((bx[0] + by[0]) / 2, base + 2 * st.sh + 2, -(bx[1] + by[1]) / 2); br.rotation.y = Math.atan2(by[1] - bx[1], by[0] - bx[0]); br.castShadow = true; grp.add(br);
    top += 3.6;
  }
  scene.add(grp);
  (shells[bid] ||= []).push(grp);
  const I = (bInfo[bid] ||= { box: new THREE.Box3(), top: 0, base });
  I.box.expandByObject(grp); I.top = Math.max(I.top, base + top);
}
for (const bid in MX) smuBuilding(bid, MX[bid]);
// both SOE exteriors are nudged 5 m toward the building's own east side (50.5 deg anticlockwise from map east), by eye
const SOE_SHIFT = new THREE.Vector3(5 * 0.636, 0, -5 * 0.772 - 2);   // plus 2 m north
for (const g of shells.soe || []) g.position.add(SOE_SHIFT);
bInfo.soe?.box.translate(SOE_SHIFT);
// its ground outline moves with it (the floor plans are already in place, see tools/place.py)
{
  const dx = SOE_SHIFT.x, dy = -SOE_SHIFT.z;
  for (const c of CAMPUS) if (c.id === 'soe') for (const ring of [c.f, ...(c.h || [])]) for (const p of ring) { p[0] += dx; p[1] += dy; }
}
const extraGroups = [lawLink];
// plain map blocks that a detailed model already contains, by a point inside each: hidden while that model is shown
const COVERED_AT = { lkcsb: [40.7, -120.45],   // the service block in LKCSB's court
  admin: [212, 35] };                          // the podium with the pool deck, beside the Admin tower
const COVERED = {};
// the detailed Connexion brings its own box over the road, where the plain Innovation Bridge starts: with it on
// screen only the far end of that bridge is drawn, from the box's end to Law
const BRIDGE_END = [[-133.2, -137.7], [-140.08, -148.53], [-123.48, -158.93], [-117.1, -149.0]];
const SHOWN_WITH = {};
const FILLER_H = 1;     // surrounding (non-SMU) blocks: built full height, then scaled by the settings (pale and low by default)
for (const b of CAMPUS) {
  if (b.id && MX[b.id]) continue;
  if (!b.id && !b.n && Math.abs(b.t - 31.1) < 0.05 && inPoly(-86.9, -98.8, b.f)) continue;   // the open walkway between Connexion and SOA, not a building
  const uni = !!b.id, h = Math.max(3, (b.t - b.b) * (uni || b.n === 'Innovation Bridge' ? 1 : FILLER_H));
  const g = prism(shapeOf(b.f, b.h || []), b.b, h);
  if (!uni && b.n === 'Innovation Bridge') {
    // two-storey link bridge over the Fort Canning Tunnel entry: yellow timber lower storey,
    // glazing in the dark steel frame above
    const C = bmat('conx'), half = (b.t - b.b) / 2;
    const bridge = f => {
      const grp = new THREE.Group();
      const lo = new THREE.Mesh(prism(shapeOf(f), b.b, half), [C.soffit, C.timber || (C.timber = new THREE.MeshLambertMaterial({ color: C.st.trim }))]);
      const hi = new THREE.Mesh(prism(shapeOf(f), b.b + half, half), [C.roof, C.wall]);
      for (const m of [lo, hi]) { m.castShadow = m.receiveShadow = true; grp.add(m); }
      grp.add(lines(new THREE.EdgesGeometry(prism(shapeOf(f), b.b, h), 30).attributes.position.array, M.edge));
      scene.add(grp); extraGroups.push(grp); return grp;
    };
    (COVERED.conx ||= []).push(bridge(b.f));
    const end = bridge(BRIDGE_END); end.visible = false; (SHOWN_WITH.conx ||= []).push(end);
    continue;
  }
  const S = uni ? bmat(b.id) : null;
  const mesh = new THREE.Mesh(g, uni ? [S.roof, S.wall] : [M.ctx, M.ctxWall]);
  mesh.castShadow = mesh.receiveShadow = true;
  const grp = new THREE.Group(); grp.add(mesh); scene.add(grp);
  if (!uni) {
    grp.userData.b0 = b.b; grp.userData.src = b; ctxGroups.push(grp);
    if (!b.n) for (const [bid, [x, y]] of Object.entries(COVERED_AT)) if (inPoly(x, y, b.f)) (COVERED[bid] ||= []).push(grp);
    continue;
  }
  grp.add(lines(new THREE.EdgesGeometry(g, 30).attributes.position.array, M.edge));
  (shells[b.id] ||= []).push(grp);
  mesh.userData.bid = b.id; pickables.push(mesh);
  const I = (bInfo[b.id] ||= { box: new THREE.Box3(), top: 0, base: b.b });
  I.box.expandByObject(mesh); I.top = Math.max(I.top, b.t);
}

/* ---------- floors ---------- */
// buildings without traced plans: one plate per storey from the OpenStreetMap outline, so a click
// still opens the building floor by floor (marked as not traced)
for (const b of BLD) {
  if (GEO[b.id] || !b.levels.length) continue;
  const parts = CAMPUS.filter(c => c.id === b.id);
  if (!parts.length) continue;
  const above = b.levels.filter(l => !/^B/.test(l)), below = b.levels.filter(l => /^B/.test(l));
  const top = Math.max(...parts.map(p => p.t - p.b)), fh = Math.min(5, top / Math.max(1, above.length));
  const flatOf = f => { const o = []; for (const [x, y] of f.slice(0, -1)) o.push(x, y); return o; };
  const levels = b.levels.map(l => {
    const bi = below.indexOf(l), ai = above.indexOf(l);
    const base0 = MX[b.id] ? MX[b.id].base : Math.min(...parts.map(p => p.b));
    const z = base0 + (bi >= 0 ? -(below.length - bi) * fh : ai * fh);
    const plate = parts.filter(p => z < p.t - 1).map(p => ({ p: flatOf(p.f), h: (p.h || []).map(flatOf) }));
    return { l, z, plate: plate.length ? plate : [{ p: flatOf(parts[0].f), h: [] }], rooms: [] };
  });
  GEO[b.id] = { base: MX[b.id] ? MX[b.id].base : Math.min(...parts.map(p => p.b)), fh, levels, syn: true };
}
for (const b of BLD) if (b.of && GEO[b.id]) {                // the joined basements: as wide as their floor
  const lv = GEO[b.id].levels[0], I = bInfo[b.id] = { box: new THREE.Box3(), top: lv.z + 4, base: lv.z };
  for (const pl of lv.plate) for (let i = 0; i < pl.p.length; i += 2) for (const z of [lv.z, lv.z + 4]) I.box.expandByPoint(new THREE.Vector3(pl.p[i], z, -pl.p[i + 1]));
}
const floorCache = {};
function relZ(bid, lv) { return lv.z; }          // absolute height, same datum as the terrain
function levelsOf(bid) {
  const g = GEO[bid];
  if (g) return g.levels;
  return BY[bid].levels.map(l => ({ l, missing: true, untraced: true }));
}
const roomMeshes = [], slabMeshes = [];
/* Every plan is a group that can fade. Its materials are its own (copies of the shared ones, whose colours they follow, see
   paintRooms), always drawn blended, so nothing about it changes when a fade starts or ends. */
const SRC = new WeakMap();
// lower floors are drawn first, so a floor fading in lies over the ones under it; of one level's two looks, the chosen one last
const orderOf = (li, role) => role === 'above' ? null : 0.1 + li * 0.01 + (role === 'sel' ? 0.005 : 0);
function blended(m) {
  m.userData.op = m.transparent ? m.opacity : 1; m.transparent = false; m.depthWrite = true;
  m.blending = THREE.CustomBlending; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlpha;
  return m;
}
/* The plans look the same whatever the settings: they are drawn in a scene of their own, over the finished picture (drawPlans), in
   the colours of the panel's plan. No sun, shadows, clouds, haze or grading; the walls get a fixed shade so they read as walls, and
   the night only dims it all. One look also means one set of shaders, so a floor costs nothing until it is opened (freeFloors). */
const planScene = new THREE.Scene(); planScene.matrixWorldAutoUpdate = true;
function planLook(m) {
  m.toneMapped = false; const mesh = !!m.isMeshBasicMaterial;
  m.onBeforeCompile = sh => { sh.uniforms.uPlanN = NU.uNk;
    if (mesh) sh.vertexShader = 'varying vec3 vPlan;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlan = normal;');
    sh.fragmentShader = `uniform float uPlanN;\n${mesh ? 'varying vec3 vPlan;\n' : ''}` + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      ${mesh ? 'vec3 pn = normalize(vPlan); gl_FragColor.rgb *= mix(0.66 + 0.12 * dot(pn.xz, vec2(-0.6, 0.8)), 1.0, smoothstep(0.2, 0.9, pn.y));' : ''}
      gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.55, 0.70), uPlanN);`); };
  m.customProgramCacheKey = () => mesh ? 'plan' : 'planLine'; return m;
}
function ownMat(grp, src, role) {
  const mine = grp.userData.mats ||= new Map(); if (mine.has(src)) return mine.get(src);
  const c = planLook(src.isLineBasicMaterial ? new THREE.LineBasicMaterial() : new THREE.MeshBasicMaterial());
  c.color.copy(src.color); c.opacity = src.opacity; c.transparent = src.transparent; c.depthWrite = src.depthWrite; c.side = src.side; SRC.set(c, src);
  if (role === 'above') c.userData.op = c.opacity; else blended(c);
  mine.set(src, c); return c;
}
const roomMat = () => blended(planLook(new THREE.MeshBasicMaterial()));
function drawPlans() {                 // last of all, straight onto the canvas
  if (!planScene.children.length) return;
  const auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null); renderer.clearDepth();
  renderer.render(planScene, camera); renderer.autoClear = auto;
}
// a building's floors stay while it is open; once it has closed and they have faded, they are given back
const KEPT = new Set(); let floorsDue = false;       // KEPT: one small floor in each part, which holds on to the shaders
function freeFloors() {
  floorsDue = false;
  for (const k in floorCache) {
    const g = floorCache[k]; if (g.visible || KEPT.has(k) || g.userData.bid === state.b) continue;
    delete floorCache[k]; g.removeFromParent();
    g.traverse(o => { if (o.userData.twin) return; o.geometry?.dispose(); for (const m of o.material ? [].concat(o.material) : []) { m.map?.dispose(); m.dispose(); } });
    for (const list of [roomMeshes, slabMeshes]) { let n = 0; for (const m of list) if (m.parent !== g) list[n++] = m; list.length = n; }
    if (hover && hover.parent === g) hover = null;
  }
}
// what is under a floor first, then the floor, then its lines
function sorted(g, at) { g.traverse(o => { if (o.isMesh) o.renderOrder = at + 0.001; else if (o.isLine) o.renderOrder = at + 0.002; }); }
function buildLevel(bid, li, role) {           // role: 'sel' | 'below' | 'above'
  const key = `${bid}|${li}|${role}`;
  if (floorCache[key]) return floorCache[key];
  const lv = GEO[bid].levels[li], y = relZ(bid, lv), grp = new THREE.Group(), own = m => ownMat(grp, m, role);
  grp.userData = { rooms: [], f: 0, goal: 0, parts: [], order: orderOf(li, role), bid };
  const edges = [];
  for (const pl of lv.plate) {
    if (pl.off) continue;                            // drawn on the sign only (paving outside the building)
    const m = new THREE.Mesh(prism(shapeOf(pl.p, pl.h), y - 0.35, 0.35), own(role === 'sel' ? M.slab : role === 'above' ? M.ghost : M.slabBelow));
    grp.add(m);
    if (role !== 'sel') { m.userData = { bid, level: li }; slabMeshes.push(m); }
    edges.push(...ring(role === 'sel' && pl.o || pl.p, y + 0.01)); for (const h of pl.h) edges.push(...ring(h, y + 0.01));
    if (role === 'sel' && pl.i && !GEO[bid].syn && (!pl.w || pl.w.length)) {
      const w = new THREE.Mesh(pl.w ? pieces(pl.w, y, 1.5) : prism(shapeOf(pl.p, [pl.i]), y, 1.5), own(M.planWall));
      grp.add(w);
      if (!pl.w) edges.push(...ring(pl.p, y + 1.5), ...ring(pl.i, y + 1.5));
    }
  }
  grp.add(lines(edges, own(role === 'sel' ? M.slabEdge : role === 'above' ? M.ghostEdge : M.belowEdge)));
  if (role !== 'sel') {
    const r = [];
    for (const rm of lv.rooms) {
      if (rm.off) continue;
      r.push(...ring(rm.p, y + 0.03));
      if (role === 'below') { const f = new THREE.Mesh(prism(shapeOf(rm.p, rm.h), y, 0.02), own(kindFill(kindOf(rm)))); grp.add(f); }
    }
    const le = own(role === 'above' ? M.ghostEdge : M.belowEdge); le.depthWrite = false;      // rooms that touch both draw the line between them: neither may hide the other, or it comes and goes
    grp.add(lines(r, le));
  } else {
    const wallEdges = [];
    lv.rooms.forEach((rm, ri) => {
      if (rm.off) return;
      const kind = kindOf(rm), wh = LOW.has(rm.k) ? 1.1 : 1.5;
      const fm = roomMat();
      const flight = rm.k === 'stair' || rm.k === 'esc';
      if (flight && !rm.fl) treadsOn(fm, rm.d || rm.p);
      const floor = new THREE.Mesh(rm.k === 'esc' ? rampGeo(rm.p, y, 1.4, rm.up, rm.d) : rm.s?.length ? pieces(rm.s, y, 0.04) : prism(shapeOf(rm.w ? rm.i : rm.p, rm.h), y, 0.04), fm);      // within its walls: under them its edge would show through their faces
            floor.userData = { bid, li, ri, kind, wh };
      grp.add(floor); roomMeshes.push(floor);
      // a stair drawn with its landings: treads on the flights only
      const extra = (rm.fl || []).map(f => { const m = new THREE.Mesh(prism(shapeOf(f.p, []), y + 0.04, 0.03), roomMat()); treadsOn(m.material, f.d); grp.add(m); return m; });
      let wall = null;
      const space = spaceOf(rm);
      if (rm.i && rm.i.length >= 6 && (!rm.w || rm.w.length)) {
        // learning rooms: walls in the room's kind colour (painted in paintRooms); other spaces: pale plan walls
        const y0 = y + (LOW.has(rm.k) ? 0.03 : 0);
        wall = new THREE.Mesh(rm.w ? pieces(rm.w, y0, wh) : prism(shapeOf(rm.p, [rm.i]), y0, wh), space ? own(M.planWall) : roomMat());
        grp.add(wall);
        if (!rm.w) wallEdges.push(...ring(rm.p, y + wh), ...ring(rm.i, y + wh));
      }
      grp.userData.rooms.push({ rm, floor, wall, extra, kind, space, y, c: rm.c || centroid(rm.p), a: area(rm.p) });
    });
    for (const m of lv.marks || []) if (!m.off) {          // lines painted on the floor: parking bays, arrows, steps
      const n = m.p.length / 2;
      for (let i = 0; i < (m.z ? n : n - 1); i++) { const j = (i + 1) % n; wallEdges.push(m.p[2 * i], y + 0.07, -m.p[2 * i + 1], m.p[2 * j], y + 0.07, -m.p[2 * j + 1]); }
    }
    for (const w of lv.walls || []) {                    // free-standing walls (walkways, corridors) from the sign
      if (w.off || (w.w && !w.w.length)) continue;
      const m = new THREE.Mesh(w.w ? pieces(w.w, y, 1.5) : prism(shapeOf(w.p, []), y, 1.5), own(M.planWall));
      grp.add(m);
      if (!w.w) wallEdges.push(...ring(w.p, y + 1.5));
    }
    // one outline round all the walls, just clear of their tops (level with them it breaks up into dashes)
    for (const c of lv.e || []) wallEdges.push(...along(c, y + 1.52));
    for (const c of lv.el || []) wallEdges.push(...along(c, y + 1.15));
    grp.add(lines(wallEdges, own(M.roomEdge)));
  }
  if (role !== 'above') sorted(grp, grp.userData.order); else grp.traverse(o => { if (o !== grp) o.renderOrder = 10 + orderOf(li, 'below') - 0.002; });      // (not the group itself: a group's order comes before its parts', and these would all be drawn last, behind floors that have nearly faded away)
       // the see-through floors take their turn by height too
  grp.visible = false;                 // stepStack puts it in the scene while it shows
  floorCache[key] = grp;
  paintRooms(grp);
  return grp;
}

/* ---------- fading the plans ---------- */
const smooth = t => t * t * (3 - 2 * t);
const FLOOR_MS = 450, MOVE_MS = 850, CLOSE_MS = 500;
function fadeFloor(g, goal, ms = FLOOR_MS, wait = 0) {
  const u = g.userData; if (u.goal === goal) return;
  u.goal = goal; u.fa = u.f; u.fp = 0; u.ms = ms; u.wait = wait; if (goal) g.visible = true;
}
function moveFloor(g, ty, from) {
  const u = g.userData; if (from != null) { g.position.y = from; u.ty = null; }
  if (u.ty === ty) return;
  u.ty = ty; u.ya = g.position.y; u.yp = 0;
}
// a part of a floor that comes and goes by itself (the line round the chosen room)
function fadePart(g, obj, goal, end) {
  const P = g.userData.parts; let p = P.find(q => q.obj === obj);
  if (!p) { if (goal && obj.visible && !end) return; const ms = []; obj.traverse(o => { if (o.material) ms.push(...[].concat(o.material)); }); P.push(p = { obj, mats: ms, f: goal ? 0 : 1 }); }
  p.goal = goal; p.end = end; obj.visible = true;
}
function stepParts(g, dt) {
  const u = g.userData;
  for (const p of [...u.parts]) {
    p.f = reduced || u.f <= 0 ? p.goal : p.f + Math.sign(p.goal - p.f) * Math.min(Math.abs(p.goal - p.f), dt / 320);
    for (const m of p.mats) m.userData.pf = smooth(p.f);
    if (p.f === p.goal) { u.parts.splice(u.parts.indexOf(p), 1); if (!p.goal) p.obj.visible = false; p.end?.(); }
  }
}
function stepFloor(g, dt) {               // true while it is still fading or moving
  const u = g.userData; let moving = false;
  if (u.parts.length) { stepParts(g, dt); moving = true; }
  if (u.f !== u.goal) {
    moving = true;
    if (reduced) u.f = u.goal;
    else if (u.wait > 0) u.wait -= dt;
    else { u.fp = Math.min(1, u.fp + dt / u.ms); u.f = u.fp >= 1 ? u.goal : u.fa + (u.goal - u.fa) * smooth(u.fp); }
    if (u.order) { depthTwins(g, u.f < 1); }
  }
  if (moving) g.traverse(o => { if (o.material && !o.userData.twin) for (const m of [].concat(o.material)) m.opacity = (m.userData.op ?? 1) * u.f * (m.userData.pf ?? 1); });
  if (g.position.y !== u.ty) {
    moving = true; u.yp = reduced ? 1 : Math.min(1, u.yp + dt / MOVE_MS);
    g.position.y = u.yp >= 1 ? u.ty : u.ya + (u.ty - u.ya) * smooth(u.yp);
  }
  if (!u.f && !u.goal) { while (u.parts.length) stepParts(g, dt); g.visible = false; }
  return moving;
}
// a fading thing's shadow thins out with it: the shadow map keeps a share of its dots, which the soft shadows blend together
const thinDepth = () => {
  const m = new THREE.MeshDepthMaterial(), k = m.userData.k = { value: 1 }, drop = m.userData.drop = { value: 0 };
  m.onBeforeCompile = sh => { sh.uniforms.uKeep = k; sh.uniforms.uDrop = drop;
    sh.vertexShader = 'uniform float uDrop;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y -= uDrop;');
    sh.fragmentShader = 'uniform float uKeep;\n' + sh.fragmentShader.replace('void main() {', `void main() {
    ivec2 q = ivec2(gl_FragCoord.xy) & 3, a = q & 1, b = q >> 1;
    if ((float(((a.x ^ a.y) * 2 + a.y) * 4 + (b.x ^ b.y) * 2 + b.y) + 0.5) / 16.0 >= uKeep) discard;`); };
  m.customProgramCacheKey = () => 'thin'; return m;
};
const THIN = new WeakMap();
function shadowFade(g, k, drop = 0) {
  if (!THIN.has(g)) THIN.set(g, thinDepth());
  if (k > 0.01 && k < 0.99) thinning = true;
  const d = THIN.get(g); d.userData.k.value = k; d.userData.drop.value = drop;
  g.traverse(o => {
    if (!o.isMesh || o.userData.twin || o.userData.cs === undefined) return;
    const holes = [].concat(o.material).some(m => m.alphaTest > 0);        // leaves and the like keep their own cut-out shadow
    o.castShadow = o.userData.cs && (holes ? k > 0.5 : k > 0.01);
    if ((k < 1 || drop) && !holes) o.customDepthMaterial = d; else delete o.customDepthMaterial;
  });
}

// treads: a light step with a dark nosing, one texture repeat per 0.55 m of flight
let _tread = null;
function treadTex() {
  if (_tread) return _tread;
  const c = document.createElement('canvas'); c.width = 8; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 64); g.fillStyle = '#9aa1a8'; g.fillRect(0, 0, 8, 9); g.fillStyle = '#d7dbdf'; g.fillRect(0, 9, 8, 8);
  _tread = new THREE.CanvasTexture(c); _tread.wrapS = _tread.wrapT = THREE.RepeatWrapping; _tread.colorSpace = THREE.SRGBColorSpace;
  return _tread;
}
// a flight runs along its line d (foot to head, from the plan): rotate the texture so the treads cross it. Without one, along the longest edge
function flightAxis(p) {
  let best = 0, ang = 0; const n = p.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = p[2 * j] - p[2 * i], dy = p[2 * j + 1] - p[2 * i + 1], L = Math.hypot(dx, dy); if (L > best) { best = L; ang = Math.atan2(dy, dx); } }
  return ang;
}
// (three.js rotates UVs so the texture's constant-v lines run at +rotation: treads cross the flight at axis + 90)
const treadsOn = (m, d) => { m.map = treadTex().clone(); m.map.needsUpdate = true; alignTreads(m.map, d); };
function alignTreads(t, p) { t.repeat.set(1, 1 / 0.55); t.rotation = flightAxis(p) + Math.PI / 2; t.center.set(0, 0); }
// an escalator: its outline as a slab rising `rise` metres along the flight
// rising towards `up` (the flight's upper end, as the sign draws it), or along the axis if that is unknown
function rampGeo(p, y, rise, up, d) {
  let ang = flightAxis(d || p); const n = p.length / 2;
  if (up) { let cx = 0, cy = 0; for (let i = 0; i < n; i++) { cx += p[2 * i] / n; cy += p[2 * i + 1] / n; } if ((up[0] - cx) * Math.cos(ang) + (up[1] - cy) * Math.sin(ang) < 0) ang += Math.PI; }
  const ux = Math.cos(ang), uy = Math.sin(ang);
  let s0 = Infinity, s1 = -Infinity; for (let i = 0; i < n; i++) { const s = p[2 * i] * ux + p[2 * i + 1] * uy; s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
  const g = prism(shapeOf(p, []), y, 0.12), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), s = x * ux + -z * uy;          // world (x, -y) -> map (x, y)
    pos.setY(i, pos.getY(i) + rise * (s - s0) / Math.max(1e-6, s1 - s0));
  }
  pos.needsUpdate = true; g.computeVertexNormals();
  return g;
}
// a room's wall colour (its kind, or its space tint) and floor colour (paler, towards the slab)
const isSel = r => state.room && state.room.ri === r.floor.userData.ri && state.room.bid === r.floor.userData.bid && state.room.li === r.floor.userData.li;
function roomColors(r, hov) {
  const p = P(), slab = new THREE.Color(p.slab);
  if (isSel(r)) { const a = new THREE.Color(p.accent); return { wall: a, floor: a.clone().lerp(new THREE.Color(0xffffff), 0.72) }; }
  const wall = new THREE.Color(r.space ? SPACE[r.space] : KIND[r.kind][mode]);
  if (hov) wall.lerp(new THREE.Color(0xffffff), 0.3);
  return { wall, floor: r.space ? wall.clone() : wall.clone().lerp(slab, r.kind === 'pool' ? 0.1 : 0.6) };
}
function roomColor(r, hov) { return roomColors(r, hov).floor; }
function paintRooms(grp) {
  touch();
  for (const c of grp.userData.mats?.values() || []) c.color.copy(SRC.get(c).color);
  for (const r of grp.userData.rooms || []) {
    const c = roomColors(r, hover === r.floor);
    r.floor.material.color.copy(c.floor);
    for (const m of r.extra) m.material.color.copy(c.floor);
    if (r.wall && !r.space) r.wall.material.color.copy(c.wall);
  }
}

/* ---------- the chosen room: its walls and floor take the accent colour (roomColors), with a line round their top ---------- */
let picked = null;                     // { key, line, sel }
function pickRoom(sel, r) {
  const key = r ? `${r.floor.userData.bid}|${r.floor.userData.li}|${r.floor.userData.ri}` : null;
  if ((picked?.key ?? null) === key) return;
  if (picked) { const { line, sel: g } = picked; fadePart(g, line, 0, () => { line.removeFromParent(); line.geometry.dispose(); line.material.dispose(); }); }
  picked = null; if (!r) return;
  const line = lines(ring(r.rm.p, r.y + (r.wall ? r.floor.userData.wh : 0.04) + 0.03), ownMat({ userData: {} }, M.sel, 'sel'));
  line.material.userData.pf = 0; line.material.opacity = 0; line.renderOrder = sel.userData.order + 0.003; sel.add(line);
  picked = { key, line, sel }; fadePart(sel, line, 1, () => {});
}

/* ---------- cut-away: the open building keeps its walls up to just above the open floor ----------
   (campus-world-model draws the open floor inside its building this way: the storeys below solid with their
   facades, the storeys above gone, the outer walls cut at the height of the rooms.) */
const CUT_H = -0.36;   // cut at the underside of the open slab: the floor's own low outer walls stand in for the cut walls
                       // (cutting higher leaves the roofs of lower blocks lying over the rooms)
// each building gets its own plane, which slides down from the roof to the open floor (and back up on closing)
const CUTS = {};               // bid -> { plane (keeps y <= constant), cur, goal, closing }
let cutBid = null;
// time since the last frame, capped: every motion runs at the same speed at 60 or 120 Hz, and a slow frame stretches it, never skips it
let frameDt = 16.7, lastFrame = 0;
const eased = k => 1 - (1 - k) ** (frameDt / 16.667);      // k: the share of the way covered in one 60 Hz frame
function cutTop(bid) { return (bInfo[bid] ? bInfo[bid].top : 60) + 3; }
function openCut(bid, goal) {
  const c = CUTS[bid] ||= { plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), cur: cutTop(bid), on: false };
  if (!c.on) { c.cur = reduced ? goal : cutTop(bid); cutShell(bid, true); c.on = true; }
  c.goal = goal; c.closing = false; c.plane.constant = c.cur;
}
// closing: the whole building fades in over its cut walls and open floor, which stay underneath until it is solid
const LEAVING = [];            // { bid, meshes }
const noRay = () => {};
function closeCut(bid) {
  const c = CUTS[bid]; if (!c || !c.on) return;
  const L = { bid, meshes: [] }, cut = [];
  if (!reduced) for (const g of shells[bid] || []) g.traverse(o => { if (o.isMesh && o.userData.pre) cut.push(o); });
  for (const o of cut) {
    const m = new THREE.Mesh(o.geometry, o.material); o.updateMatrix(); m.matrix.copy(o.matrix); m.matrixAutoUpdate = false;
    m.castShadow = o.castShadow; m.receiveShadow = true; m.raycast = noRay; m.userData.twin = true; o.parent.add(m); L.meshes.push(m);
  }
  cutShell(bid, false); c.on = false; c.closing = false;
  if (reduced) return;
  for (const g of shells[bid] || []) fadeFrom(g, 0);
  LEAVING.push(L);
}
function endLeaving(L) {
  for (const m of L.meshes) m.removeFromParent();
  LEAVING.splice(LEAVING.indexOf(L), 1);
}
function fadeFrom(g, f) { g.userData.fade = f; g.userData.ft = null; }
// while something fades, an unseen twin of each mesh fills the depth buffer first, so only its outer surface shows through
// the fade, evenly, and nothing jumps when it turns solid
const twinMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 2 });      // (a slope factor would let a roof show through the panels lying on it)
const twinOver = twinMat.clone(); twinOver.transparent = true;      // drawn after the see-through ground (order -2, groundDepth), so trees and buildings fade against it and don't cut holes in it
// leaves are pictures on cards: their twin must have the same gaps and sway with them, or the ground shows through the crowns
const leafTwins = new WeakMap();
function leafTwin(m, tm) {
  let c = leafTwins.get(m); if (c) return c; c = m.clone(); if (HOOKS.has(m)) { HOOKS.set(c, [...HOOKS.get(m)]); hookUp(c, HOOKS.get(c)); }
  Object.assign(c, { colorWrite: false, depthWrite: true, opacity: 1, transparent: tm.transparent, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 2 }); leafTwins.set(m, c); return c;
}
function depthTwins(g, on) {
  if (!!g.userData.twinsOn === on) return;
  g.userData.twinsOn = on;
  if (!on) { for (const [, t] of g.userData.twins) t.removeFromParent(); return; }
  if (!g.userData.twins) {
    const tw = g.userData.twins = [], tm = g.userData.order == null ? twinOver : twinMat, tree = TREES.includes(g);      // trees come after the buildings, so they fade against those too
    g.traverse(o => {
      if (!o.isMesh || o.userData.twin || [].concat(o.material).every(m => m.userData.tr ?? m.transparent)) return;
      const mt = o.userData.leaves ? leafTwin(o.material, tm) : tm, t = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, mt, o.count) : new THREE.Mesh(o.geometry, mt);
      if (o.isInstancedMesh) { t.instanceMatrix = o.instanceMatrix; t.frustumCulled = o.frustumCulled; }
      t.renderOrder = g.userData.order ?? (tree ? 1 : -1); if (tree) o.renderOrder = 2; t.raycast = noRay; t.userData.twin = true; tw.push([o, t]);
    });
  }
  for (const [o, t] of g.userData.twins) o.add(t);
}
function stepCuts() {
  let moving = false;
  for (const bid in CUTS) {
    const c = CUTS[bid]; if (!c.on) continue;
    const d = c.goal - c.cur;
    c.cur = Math.abs(d) < 0.05 || reduced ? c.goal : c.cur + d * eased(0.085);
    c.plane.constant = c.cur;
    if (c.cur !== c.goal) moving = true;
    else if (c.closing) { cutShell(bid, false); c.on = false; }
  }
  return moving;
}
function setFade(m, f) {           // f 1 = as made, GHOST = see-through
  m.userData.op ??= m.transparent ? m.opacity : 1; m.userData.tr ??= m.transparent;
  m.opacity = m.userData.op * f;
  const see = f < 0.999 || m.userData.tr;
  if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
  m.depthWrite = f > 0.999 && !m.userData.tr;
  if (!m.userData.tr) m.forceSinglePass = true;      // two-pass drawing rebuilds the material twice a frame
}
function cutShell(bid, on) {
  const cutPlane = CUTS[bid].plane;
  for (const g of shells[bid] || []) g.traverse(o => {
    if (!o.material || o.userData.twin) return;
    if (!on) { if (o.userData.pre) { o.material = o.userData.pre; o.userData.pre = null; } return; }
    o.userData.pre = o.material;
    o.material = o.userData.cutMat ||= [].concat(o.userData.orig || o.material).map(mt => {
      const c = mt.clone();
      const hs = (HOOKS.get(mt) || []).filter(h => h.name !== 'wash');
      if (o.isMesh) hs.push({ name: 'inside', fn: sh => {      // the inside of a cut wall: plain pale wall, not the dark facade
        sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          if (!gl_FrontFacing) gl_FragColor.rgb = mix(vec3(0.86, 0.84, 0.80), vec3(0.30, 0.33, 0.42), uInN);`);
        sh.uniforms.uInN = NU.uNk; sh.fragmentShader = 'uniform float uInN;\n' + sh.fragmentShader;
      } });
      if (hs.length) { HOOKS.set(c, hs); hookUp(c, hs); }
      c.clippingPlanes = [cutPlane]; c.clipShadows = true;
      if (o.isMesh) c.side = THREE.DoubleSide;           // the inside of the cut walls shows
      return c;
    });
    if (o.isMesh) for (const m of o.userData.cutMat) setFade(m, g.userData.fade ?? 1);   // reopened part-way through a fade
    if (o.userData.cutMat.length === 1) o.material = o.userData.cutMat[0];
  });
}

/* ---------- state + view ---------- */
const state = { b: null, li: null, room: null };
let hover = null;

const GAP = 4, LIFT = 30;
/* the floors above the chosen one hang clear of it: just high enough that, from where the camera stands, none is drawn over it.
   That height follows the view as it turns and tilts (stepRaise) */
const _deep = {}, TURN = 36;        // per floor and direction of view: how far each floor above reaches over it, in metres of ground
function deepOf(bid, li, k) {
  return _deep[`${bid}|${li}|${k}`] ??= (() => {
    const a = k / TURN * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), levels = GEO[bid].levels;
    const walk = (lv, f) => { for (const { p } of lv.plate) for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], n = Math.ceil(Math.hypot(dx, dy) / 2) || 1;
      for (let q = 0; q < n; q++) { const x = p[i] + dx * q / n, y = p[i + 1] + dy * q / n; f(Math.round((x * c + y * s) / 3), y * c - x * s); }
    } };                                                      // (column across the view, distance away from the camera)
    const far = new Map(); walk(levels[li], (u, v) => { if (!(far.get(u) >= v)) far.set(u, v); });
    return levels.map((lv, i) => { let d = 0; if (i > li && !lv.missing) walk(lv, (u, v) => { if (far.has(u)) d = Math.max(d, far.get(u) - v); }); return d; });
  })();
}
function raiseFor(bid, li, theta, phi) {
  const levels = GEO[bid].levels, t = THREE.MathUtils.euclideanModulo(theta / (2 * Math.PI) * TURN, TURN), k = Math.floor(t), f = t - k;
  const A = deepOf(bid, li, k % TURN), B = deepOf(bid, li, (k + 1) % TURN), cot = 1 / Math.tan(Math.max(phi, 0.56));      // from straight overhead no height would do: it stops growing at 32 degrees
  let r = LIFT;
  for (let i = li + 1; i < levels.length; i++) if (!levels[i].missing) r = Math.max(r, (A[i] + (B[i] - A[i]) * f + 3) * cot + 2 - (levels[i].z - levels[li].z) - (i - li) * GAP);
  return r;
}
let raise = LIFT, raiseOf = null;      // the height now, and the floor it is for
const _view = new THREE.Spherical(), _viewV = new THREE.Vector3();
const viewNow = () => flight ? flight.s1 : _view.setFromVector3(_viewV.copy(camera.position).sub(controls.target));      // on a flight: where it is going
function stepRaise(dt) {
  if (!SET.explode || !state.b || !GEO[state.b] || state.li == null || GEO[state.b].levels[state.li].missing) { raiseOf = null; return false; }
  const key = `${state.b}|${state.li}`, v = viewNow(), want = raiseFor(state.b, state.li, v.theta, v.phi), d = want - raise;
  if (raiseOf === key && Math.abs(d) < 0.02) return false;
  const by = raiseOf !== key || reduced ? d : d * (1 - Math.exp(-dt / 140));
  raiseOf = key; raise += by;
  for (let i = state.li + 1; i < GEO[state.b].levels.length; i++) for (const role of ['sel', 'below', 'above']) {
    const g = floorCache[`${key.split('|')[0]}|${i}|${role}`]; if (!g || !g.visible) continue;
    const u = g.userData, still = g.position.y === u.ty; u.ty += by; if (still) g.position.y = u.ty;
  }
  return true;
}
// a floor at or below the ground (L1 on a slope, the basements) would be drawn inside the terrain: the whole
// exploded stack is lifted so the chosen floor sits just above the highest ground under it
let stackLift = 0;
const surfAt = (x, y) => hAt(x, y) + greenLift(x, y);   // the top of the ground: terrain, or Campus Green's raised lawn
const lawZone = (x, y) => { const [u, v] = lawUV(x, y); return u > -72 && u < 64 && v > -35 && v < 33; };
const surfUnder = (bid, x, y) => bid === 'law' && FINE && lawZone(x, y) ? Math.min(surfAt(x, y), 5.4) : surfAt(x, y);
function liftFor(bid, li) {
  const lv = GEO[bid] && GEO[bid].levels[li];
  if (!lv || lv.missing) return 0;
  if (bid === 'scis1' && lv.l === 'MEZZ') return Math.max(0, 5.2 - lv.z);      // only up to the rim of Campus Green's bowl, so the plan's amphitheatre covers the real one from any side
  let tmax = -1e9, n = 0, cx = 0, cy = 0;
  for (const pl of lv.plate) for (let i = 0; i < pl.p.length; i += 2) { tmax = Math.max(tmax, surfUnder(bid, pl.p[i], pl.p[i + 1])); cx += pl.p[i]; cy += pl.p[i + 1]; n++; }
  if (n) tmax = Math.max(tmax, surfUnder(bid, cx / n, cy / n));
  return Math.max(0, tmax + 0.8 - lv.z);
}
const feet = [];                  // { bid, line, f }: the dashed outline of the building on the ground while it is open
function footprint(bid) {
  for (const q of feet) q.goal = q.bid === bid ? 1 : 0;
  if (!bid || feet.some(q => q.bid === bid)) return;
  const v = [];
  for (const c of CAMPUS) if (c.id && (c.id === bid || BY[bid].of?.includes(c.id))) { const f = []; for (const [x, y] of c.f.slice(0, -1)) f.push(x, y); v.push(...ring(f, 0.06)); }
  const line = lines(v, M.footEdge.clone()); line.computeLineDistances(); line.material.opacity = 0; scene.add(line); feet.push({ bid, line, f: 0, goal: 1 });
}
// see-through things leave no depth behind, but the corner shading, haze and edge blur go by it: a see-through ground would drop
// out of them the moment it starts to fade, and jump back in when it is solid. An unseen copy, drawn last, fills it in
let soilDepth = null;
function groundDepth(on) {
  if (on && !soilDepth) {
    soilDepth = []; const own = new Set([ground.material, M.lawn, M.lawnG].filter(Boolean)), mt = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    const at = []; scene.traverse(o => { if (o.isMesh && !o.userData.twin && own.has(o.material)) at.push(o); });
    for (const o of at) { const t = new THREE.Mesh(o.geometry, mt); t.renderOrder = 99; t.raycast = noRay; t.userData.twin = true; o.add(t); soilDepth.push(t); }
  }
  for (const t of soilDepth || []) { t.visible = on; t.parent.renderOrder = on ? -2 : 0; }
}
const soil = { k: 1, goal: 1 };   // the ground's opacity: see-through while an open floor lies in it
function stepGround(dt) {
  let moving = false;
  for (const q of [...feet]) if (q.f !== q.goal) {
    moving = true; q.f = reduced ? q.goal : q.f + Math.sign(q.goal - q.f) * Math.min(Math.abs(q.goal - q.f), dt / FLOOR_MS);
    q.line.material.opacity = M.footEdge.opacity * q.f; q.line.material.color.copy(M.footEdge.color);
    if (!q.f) { q.line.removeFromParent(); q.line.geometry.dispose(); q.line.material.dispose(); feet.splice(feet.indexOf(q), 1); }
  }
  if (soil.k !== soil.goal) {
    moving = true; const d = soil.goal - soil.k; soil.k = reduced || Math.abs(d) < 0.004 ? soil.goal : soil.k + Math.sign(d) * Math.min(Math.abs(d), dt * 0.55 / FLOOR_MS);
    for (const m of [ground.material, M.lawn, M.lawnG]) if (m) { const see = soil.k < 1; if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; } m.opacity = soil.k; m.depthWrite = !see; }
    groundDepth(soil.k < 1);
  }
  return moving;
}
const _bb = new THREE.Box3();
let _sink = null, _detailsReady = false;
const sinkers = () => _sink ||= [...Object.values(shells).flat(), ...ctxGroups, ...extraGroups];
// while a building is open the others stay where they are and turn faintly see-through. They share materials
// with each other, so each gets its own copies the first time (the copies keep the same textures).
const GHOST = 0.28, SEE = 0.45;      // SEE: the neighbours round the campus while no building is open (Settings > See-through neighbours)
function ghostMats(g) {
  if (g.userData.mats && g.userData.kids === g.children.length) return g.userData.mats;
  const mats = g.userData.mats || []; g.userData.kids = g.children.length;
  g.traverse(o => {
    if (!o.isMesh || o.userData.twin || o.userData.mine) return;
    o.userData.mine = true; o.userData.cs = o.castShadow;
    // a building left for its neighbour is still cut when it starts to fade: copy its own materials (kept in pre),
    // not the cut ones it is wearing, or closing the cut would put the solid originals back for good
    const own = o.userData.pre || o.material;
    o.userData.orig ||= own;               // cutShell starts from the unwashed originals
    const one = m => { const c = m.clone(); if (HOOKS.has(m)) { HOOKS.set(c, [...HOOKS.get(m)]); hookUp(c, HOOKS.get(c)); } if (!c.isMeshBasicMaterial) washOut(c); const solid = m === M.ground || m === M.lawn || m === M.lawnG;      // these are only see-through for the plan that is open now
      c.userData.op = m.transparent && !solid ? m.opacity : 1; c.userData.tr = m.transparent && !solid; mats.push(c); return c; };
    const mine = Array.isArray(own) ? own.map(one) : one(own);
    if (o.userData.pre) o.userData.pre = mine; else o.material = mine;
  });
  return g.userData.mats = mats;
}
const FADE_MS = 750;
let treeMats = null, stackMoving = false, shadowSkip = 0, shadowEvery = 3, thinning = false;
function stepStack() {             // ease floors to their exploded heights, fade / restore the other buildings
  let moving = false, crowd = false;      // crowd: whole buildings are fading
  const dt = frameDt;
  for (const g of sinkers()) {
    const u = g.userData, t = u.hide ? 0 : state.b && !u.keep ? GHOST : SET.see && u.src ? SEE : 1, f = u.fade ?? 1;      // src: a neighbour, not one of SMU's buildings
    if (u.mats && u.kids !== g.children.length) {      // finer parts came in after it was made see-through (High detail): they join in
      for (const m of ghostMats(g)) setFade(m, f);
      depthTwins(g, false); u.twins = null; depthTwins(g, f < 1); shadowFade(g, Math.max(0, (f - GHOST) / (1 - GHOST))); moving = true;
    }
    if (f === t) { u.ft = t; if (u.hide) { u.hide = false; g.visible = false; } continue; }
    if (u.ft !== t) { u.ft = t; u.fa = f; u.fp = 0; }
    u.fp = reduced ? 1 : Math.min(1, u.fp + dt / FADE_MS);
    const nf = u.fp >= 1 ? t : u.fa + (t - u.fa) * u.fp * u.fp * (3 - 2 * u.fp);
    u.fade = nf; moving = crowd = true;
    for (const m of ghostMats(g)) setFade(m, nf);
    depthTwins(g, nf < 1);             // also at rest, so nothing changes when the fade ends
    g.traverse(o => {
      if (!o.isMesh || o.userData.twin) return;
      if (o.userData.pre) for (const m of o.userData.cutMat) setFade(m, nf);          // still cut: fade what shows
    });
    shadowFade(g, Math.max(0, (nf - GHOST) / (1 - GHOST)));
  }
  for (const L of [...LEAVING]) {
    const gs = shells[L.bid] || [], f = Math.min(...gs.map(g => g.userData.fade ?? 1));
    if (state.b) for (const m of L.meshes) for (const mt of [].concat(m.material)) setFade(mt, Math.max(0, 1 - f / GHOST));   // on to another building: the cut walls go too
    if (gs.every(g => (g.userData.fade ?? 1) === g.userData.ft)) endLeaving(L);
  }
  { const t = state.b ? 1 : 0, d = t - washU.value;
    if (d) {
      washU.value = Math.abs(d) < 0.01 || reduced ? t : washU.value + Math.sign(d) * Math.min(Math.abs(d), dt / FADE_MS); moving = true;
      const f = 1 - washU.value;                   // the trees fade against the wash
      treeMats ||= new Set(TREES.flatMap(tr => { const l = []; tr.traverse(o => { if (o.isMesh && !o.userData.twin) l.push(...[].concat(o.material)); }); return l; }));
      for (const m of treeMats) setFade(m, f);
      for (const tr of TREES) { tr.visible = treeShows(tr); depthTwins(tr, f > 0 && f < 1); tr.traverse(o => { if (o.isMesh && !o.userData.twin) o.userData.cs ??= o.castShadow; }); shadowFade(tr, f); }
    } }
  if (lawGround && lawGround.step(dt)) moving = true;
  for (const k in floorCache) if (floorCache[k].visible && stepFloor(floorCache[k], dt)) moving = true;
  if (stepGround(dt)) moving = true;
  if (stepRaise(dt)) touch();                    // (they cast no shadow: nothing else to redraw)
  if (stepCuts()) moving = true;
  for (const k in floorCache) { const g = floorCache[k]; if (g.visible !== !!g.parent) g.visible ? planScene.add(g) : g.removeFromParent(); }   // floors out of sight cost nothing
  if (floorsDue && !moving) freeFloors();
  // the shadows follow every third frame, or every frame while only plans move: a floor sliding under shadows that lag flickers
  shadowEvery = !crowd && frameDt < 24 ? 1 : 3;
  { const want = thinning ? 2.2 : 1, d = want - sun.shadow.radius; thinning = false;
    if (Math.abs(d) > 0.001) { sun.shadow.radius = reduced ? 1 : sun.shadow.radius + Math.sign(d) * Math.min(Math.abs(d), dt / 120); moving = true; } }      // softer while shadows thin out
  if (moving ? ++shadowSkip % shadowEvery === shadowEvery - 1 : stackMoving) renderer.shadowMap.needsUpdate = true;
  if (!moving) shadowSkip = 0;
  stackMoving = moving;
}
const cutaway0 = () => !SET.explode && state.b && !BY[state.b].of && GEO[state.b] && state.li != null && !GEO[state.b].levels[state.li].missing;
let settleT = 0, floorShown = null;
function showBuilding() {
  if (typeof hoverBuilding === 'function') hoverBuilding(null);
  const floorNow = `${state.b}|${state.li}`, newFloor = floorNow !== floorShown; floorShown = floorNow;
  if (!reduced && newFloor) { labelsEl.classList.add('settle'); clearTimeout(settleT); settleT = setTimeout(() => labelsEl.classList.remove('settle'), 480); }
  for (const L of [...LEAVING]) endLeaving(L);
  floorsDue = true;
  const were = new Map(Object.entries(floorCache).filter(([, g]) => g.visible && g.userData.goal)), stay = new Set();      // the plans on show until now
  footprint(state.b && GEO[state.b] && state.li != null ? state.b : null);
  if (!state.room || newFloor) pickRoom(null, null);
  if (cutBid && !(cutaway0() && cutBid === state.b)) { closeCut(cutBid); cutBid = null; }
  const cutaway = cutaway0();
  for (const id in shells) for (const g of shells[id]) {
    const show = !isOpen(id) || !GEO[id] || cutaway;
    if (!show && g.visible && !reduced) { g.userData.hide = true; g.userData.keep = true; continue; }      // exploded: the outside fades off the floors (stepStack hides it)
    if (show && !g.visible && !reduced) fadeFrom(g, 0);      // back from the exploded floors
    g.visible = show; g.userData.hide = false;
    g.userData.keep = isOpen(id);     // the others fade to see-through (stepStack)
  }
  soil.goal = 1;
  if (state.b && GEO[state.b] && state.li != null) {
    const levels = GEO[state.b].levels;
    stackLift = liftFor(state.b, state.li);        // a floor in the ground (basements, L1 on the hill) is lifted clear of it
    if (cutaway) { openCut(state.b, relZ(state.b, levels[state.li]) + CUT_H); cutBid = state.b; }
    for (let i = 0; i < levels.length; i++) {
      if (levels[i].missing || (cutaway && i !== state.li)) continue;
      const role = i === state.li ? 'sel' : i < state.li ? 'below' : 'above';
      const g = buildLevel(state.b, i, role), key = `${state.b}|${i}|`, fresh = !g.visible;
      // exploded stack: floors below spread a little, floors above lifted clear of the chosen one
      const d = i - state.li, ty = stackLift + (d < 0 ? d * GAP : d > 0 ? raise + d * GAP : 0);
      stay.add(key + role);
      // a floor already on show in another part (chosen, below, above) carries on from where it is: the new look fades in over
      // the old one while both move. Chosen and below share their slab, so there the plainer one stays solid underneath
      const was = ['sel', 'below', 'above'].filter(q => q !== role && were.has(key + q)), old = was.length ? floorCache[key + was[0]] : null;
      // (a chosen floor that lay in the ground fades in where it ends up, clear of it, instead of rising through the lawn)
      const buried = role === 'sel' && stackLift > 0.5 && (old ? old.position.y : 0) < stackLift - 0.5;
      moveFloor(g, ty, !fresh ? null : buried ? ty : old ? old.position.y : cutaway ? ty + 5 : 0);
      for (const q of was) { const o = floorCache[key + q]; if (!buried) moveFloor(o, ty); if (role === 'sel' && q === 'below') fadeFloor(o, 0, 1, FLOOR_MS); else fadeFloor(o, 0); stay.add(key + q); }
      if (role === 'below' && was[0] === 'sel' && old.userData.f > 0.9) Object.assign(g.userData, { f: 0.999, goal: 0 });
      fadeFloor(g, 1);
    }
    const sel = floorCache[`${state.b}|${state.li}|sel`];
    if (sel) {
      const r = state.room && sel.userData.rooms.find(q => q.floor.userData.ri === state.room.ri);
      if (r) pickRoom(sel, r);
      paintRooms(sel);
    }
    // the ground is see-through under every stack of plans, whichever floor is chosen: basements show through it, and the
    // background keeps its colour from one floor to the next
    if (!cutaway && !levels[state.li].missing) soil.goal = 0.45;
  }
  // the plans that go: with the building closing they sink back into place and fade as its outside returns over them
  for (const [k, g] of were) if (!stay.has(k)) {
    const above = k.endsWith('above');
    if (!cutaway0() && !state.b) moveFloor(g, 0);
    if (state.b || above) fadeFloor(g, 0); else fadeFloor(g, 0, CLOSE_MS, 220);
  }
  if (_detailsReady) showLawHill();
  if (lawGround) lawGround.press(state.b === 'law' && state.li != null && !GEO.law.levels[state.li].missing ? relZ('law', GEO.law.levels[state.li]) + stackLift - 0.6 : Infinity);
  renderer.shadowMap.needsUpdate = true;
  buildLabels();
  ui();
}

/* camera flights: target, zoom (log-space), polar angle */
let flight = null;
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// the opening view, and the one closing a building returns to: over Connexion and SOA, looking west across the
// campus towards Fort Canning (pitch 26.1 deg, bearing 279.5 deg), picked by eye
const HOME = { x: -88.7, y: -45.8, zoom: 3.49, polar: 63.9, theta: 80.5 };
function flyTo(target, zoom, polarDeg, thetaDeg) {
  const off = camera.position.clone().sub(controls.target);
  const s0 = new THREE.Spherical().setFromVector3(off);
  const s1 = s0.clone(); s1.radius = CAM_DIST;
  if (polarDeg != null) s1.phi = THREE.MathUtils.degToRad(polarDeg);
  if (thetaDeg != null) {                // turn the short way round
    s1.theta = THREE.MathUtils.degToRad(thetaDeg);
    s1.theta = s0.theta + THREE.MathUtils.euclideanModulo(s1.theta - s0.theta + Math.PI, 2 * Math.PI) - Math.PI;
  }
  const dist = controls.target.distanceTo(target);
  const ms = reduced ? 0 : Math.min(1700, 900 + dist * 0.9);
  flight = { el: 0, ms, a: controls.target.clone(), b: target.clone(), z0: Math.log(camera.zoom), z1: Math.log(Math.min(zoom, MAX_ZOOM)), s0, s1 };
}
function stepFlight() {
  if (!flight) return;
  const f = flight; f.el += frameDt;
  const t = f.ms ? Math.min(1, f.el / f.ms) : 1, k = ease(t);
  controls.target.lerpVectors(f.a, f.b, k);
  const s = new THREE.Spherical(THREE.MathUtils.lerp(f.s0.radius, f.s1.radius, k), THREE.MathUtils.lerp(f.s0.phi, f.s1.phi, k), THREE.MathUtils.lerp(f.s0.theta, f.s1.theta, k));
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
  camera.lookAt(controls.target);      // controls.update() is skipped mid-flight: without this the view slides off and snaps back
  camera.zoom = Math.exp(THREE.MathUtils.lerp(f.z0, f.z1, k)); camera.updateProjectionMatrix();
  if (t >= 1) flight = null;
}
function zoomFor(box) {
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.z) * 1.25 + 20, f = freeArea(), H = innerHeight;
  return THREE.MathUtils.clamp(Math.min(VIEW_H * f.w / H / span, VIEW_H * f.h / H / span), MIN_ZOOM, MAX_ZOOM);
}
let framed = false;                    // the camera is where focusBuilding put it: nobody has moved it since
function focusBuilding(bid) {
  const I = bInfo[bid]; if (!I) return; framed = true;
  const c = I.box.getCenter(new THREE.Vector3());
  const lv = state.li != null && GEO[bid] ? GEO[bid].levels[state.li] : null;
  c.y = (lv && !lv.missing ? relZ(bid, lv) + liftFor(bid, state.li) : I.base);
  let box = I.box, k = 0.85;
  if (lv && !lv.missing && (!SET.explode || BY[bid].of)) {          // cut-away: frame the open floor itself, large
    box = new THREE.Box3();
    for (const pl of lv.plate) for (let i = 0; i < pl.p.length; i += 2) box.expandByPoint(new THREE.Vector3(pl.p[i], c.y, -pl.p[i + 1]));
    c.x = (box.min.x + box.max.x) / 2; c.z = (box.min.z + box.max.z) / 2; k = 1.25;
  }
  if (PHONE.matches && k < 1) k = 1.15;             // a small window: let the open floor fill it, the see-through ones may run over
  flyTo(c, zoomFor(box) * k, 40);   // floors are plans: look from nearer overhead
}
// the second view, the compass's: looking north, with every campus building in the window
const NORTH = { polar: 58, theta: 0 };
let facing = HOME;                     // which of the two is on: closing a building returns to it
function northView() {
  const p = THREE.MathUtils.degToRad(NORTH.polar), s = Math.sin(p), c = Math.cos(p); let l = 1e9, r = -1e9, d = 1e9, u = -1e9;
  for (const id in bInfo) { const b = bInfo[id].box; l = Math.min(l, b.min.x); r = Math.max(r, b.max.x); d = Math.min(d, b.min.y * s - b.max.z * c); u = Math.max(u, b.max.y * s - b.min.z * c); }
  const m = 0.06 * (r - l), w = r - l + 2 * m, h = (u - d) * 1.22;            // room round the edge, and at the top for the names and buttons
  return { at: new THREE.Vector3((l + r) / 2, 4, (4 * s - (d + u) / 2 - (u - d) * 0.04) / c), zoom: Math.max(MIN_ZOOM, Math.min(VIEW_H * camera.right / camera.top / w, VIEW_H / h)) };
}
function faceView() {
  if (facing === HOME) return flyTo(new THREE.Vector3(HOME.x, 4, -HOME.y), HOME.zoom, HOME.polar, HOME.theta);
  const v = northView(); flyTo(v.at, v.zoom, NORTH.polar, NORTH.theta);
}
function turnView() {                  // the compass: the other view of the campus, or of the open floor
  facing = facing === HOME ? NORTH : HOME;
  if (!state.b) faceView(); else { const f = flight; flyTo(f ? f.b : controls.target.clone(), f ? Math.exp(f.z1) : camera.zoom, f ? THREE.MathUtils.radToDeg(f.s1.phi) : null, facing.theta); }
  const t = facing === HOME ? 'Look north' : 'Back to the first view', el = $('#compass'); el.title = t; el.setAttribute('aria-label', 'Compass: ' + t.toLowerCase());
}
function home() {
  state.b = null; state.li = null; state.room = null;
  faceView();
  showBuilding(); syncHash();
}
const LOCKED = new Set();   // buildings not open for browsing: no click, no menu entry (hovering still highlights them)
function selectBuilding(bid, lvl) {
  if (LOCKED.has(bid)) return;
  state.b = bid; state.room = null;
  const levels = levelsOf(bid);
  let li = lvl != null ? levels.findIndex(l => l.l === lvl) : -1;
  if (li < 0) li = levels.findIndex(l => l.l === 'L1' && !l.missing);
  if (li < 0) li = levels.findIndex(l => !l.missing);
  state.li = GEO[bid] && li >= 0 ? li : null;
  showBuilding(); focusBuilding(bid); syncHash();
}
function selectLevel(li) {
  if (!GEO[state.b] || GEO[state.b].levels[li].missing) return;
  state.li = li; state.room = null; showBuilding(); focusBuilding(state.b); syncHash();
}
function selectRoom(bid, li, ri, fly = true) {
  if (state.b !== bid || state.li !== li) { state.b = bid; state.li = li; }
  state.room = { bid, li, ri };
  showBuilding(); syncHash();
  if (fly) {
    const rm = GEO[bid].levels[li].rooms[ri], [x, y] = rm.c || centroid(rm.p);
    framed = false; flyTo(new THREE.Vector3(x, relZ(bid, GEO[bid].levels[li]) + liftFor(bid, li), -y), Math.max(camera.zoom, zoomFor(bInfo[bid].box) * 1.6), 34);
  }
}

/* ---------- UI ---------- */
const X_BTN = '<button class="btn ghost square x" data-close title="Back to the campus (Esc)" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
function ui() {
  const card = $('#plan'), foot = card.hidden ? null : card.getBoundingClientRect().bottom;
  // floors
  const fl = $('#floors');
  if (!state.b) { fl.hidden = true; } else {
    const levels = levelsOf(state.b);
    let h = '';
    for (let i = levels.length - 1; i >= 0; i--) {
      const lv = levels[i];
      h += `<button data-li="${i}" class="${i === state.li ? 'on' : ''} ${lv.missing ? 'none' : ''} ${lv.l.length > 3 ? 'long' : ''}" title="${lv.missing ? 'Not photographed yet' : ''}">${lv.l}</button>`;
      if (lv.l === 'L1') h += '<div class="ground">ground</div>';
    }
    if (fl.dataset.b !== state.b) { fl.innerHTML = h; fl.dataset.b = state.b; }
    else for (const q of fl.querySelectorAll('button')) q.classList.toggle('on', +q.dataset.li === state.li);      // same buttons, so the mark fades across
    fl.hidden = !levels.length;
    const on = fl.querySelector('.on');                                   // a long list (Admin) scrolls: keep the open floor in sight
    if (on && !fl.hidden) { const a = fl.getBoundingClientRect(), b = on.getBoundingClientRect();
      if (b.top < a.top + 5 || b.bottom > a.bottom - 5) fl.scrollTop += (b.top + b.bottom - a.top - a.bottom) / 2;
      if (b.left < a.left + 5 || b.right > a.right - 5) fl.scrollLeft += (b.left + b.right - a.left - a.right) / 2; }
  }
  // building bar: only where there is no plan to show (the plan's card carries the building's name)
  const bbar = $('#bbar'), g = state.b && GEO[state.b], lv = g && state.li != null ? g.levels[state.li] : null;
  if (!state.b || (lv && !lv.missing)) bbar.hidden = true; else {
    bbar.innerHTML = `<div class="brow"><div class="grow"><div class="bname">${BY[state.b].name}</div><div class="bmeta">Floor plans not traced yet</div></div>${X_BTN}</div>`;
    bbar.hidden = false;
  }
  fillSheet();
  drawPlan();
  // room card
  const rc = $('#rcard');
  if (!state.room) rc.hidden = true; else {
    const { bid, li, ri } = state.room, rm = GEO[bid].levels[li].rooms[ri], c = catOf(rm);
    rc.style.setProperty('--kc', c.hex);
    rc.innerHTML = `<div class="brow"><div class="grow"><span class="kind"><i style="background:${c.hex}"></i>${c.n}</span>
      <div class="rtitle">${rm.t || 'Unnamed space'}</div><div class="bmeta">${rm.b ? esc(BY[rm.b].short) + ' · ' : ''}About ${Math.round(area(rm.p))} m²</div></div>
      ${X_BTN.replace('data-close title="Back to the campus (Esc)"', 'id="rclose" title="Close the room (Esc)"')}</div>`;
    rc.hidden = false;
  }
  // the plan slides up or down to make room for the room's card
  const d = foot == null || card.hidden || reduced || PHONE.matches ? 0 : foot - card.getBoundingClientRect().bottom;
  if (Math.abs(d) > 1) card.animate({ translate: [`0 ${d}px`, '0 0'] }, { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
}
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'btnMenu') { toggleMenu(); return; }
  if (t.id === 'btnSet') { toggleSettings(); return; }
  if (t.id === 'btnSearch') { search.toggle(); return; }
  if (t.id === 'shSize') { sizeSheet((sheet.size + 1) % 3); return; }
  if (t.id === 'shX') { if (state.room) { state.room = null; showBuilding(); syncHash(); } else home(); return; }
  if (t.dataset.b) { toggleMenu(false); selectBuilding(t.dataset.b); }
  else if (t.dataset.li != null) selectLevel(+t.dataset.li);
  else if (t.dataset.close != null || t.id === 'planX') home();
  else if (t.id === 'rclose') { state.room = null; showBuilding(); syncHash(); }
});
/* ---------- phones: the open building in a panel at the bottom ----------
   #dock is that panel: a head to drag it by (#shead: floor, building, room), the floor buttons, and the plan under them, which
   the small size leaves out. Three sizes; the button in the head goes through the same three. On its side a phone is too low
   for that, so the panel keeps to the left half there. Wide screens keep their separate cards */
const dock = $('#dock'), SIZES = ['small', 'half', 'full'];
let bodyPad = 0;
function layoutSheet() {
  const phone = PHONE.matches, fl = $('#floors');
  if (phone !== (fl.parentNode === dock)) phone ? $('#shead').after(fl) : dock.before(fl);
  if (!phone) { dock.style.height = ''; $('#app').style.removeProperty('--sheet'); return; }
  const w = innerWidth, h = innerHeight, cs = getComputedStyle(dock), foot = parseFloat(cs.paddingBottom) || 0, notch = parseFloat(cs.scrollMarginTop) || 0;
  sheet.side = w > h && h <= 500; sheet.w = dock.offsetWidth; sheet.top = notch + 60;
  bodyPad = 13 + 64 + 48 + foot;                           // the head, the floor buttons, and the strip over the home bar: as in style.css
  const full = h - notch - (sheet.side ? 8 : 62);
  sheet.h = [bodyPad, Math.min(full, Math.max(bodyPad + 150, Math.round(h * (sheet.side ? 0.82 : 0.47)))), full];
  const px = sheet.h[sheet.size] + 'px'; dock.style.height = px; $('#app').style.setProperty('--sheet', px);
  dock.dataset.size = SIZES[sheet.size];
  const next = SIZES[(sheet.size + 1) % 3], b = $('#shSize'); b.title = `Make the panel ${next}`; b.setAttribute('aria-label', `Panel size: ${SIZES[sheet.size]}. Make it ${next}`);
}
function sizeSheet(n) {
  const was = sheet.size; sheet.size = n; layoutSheet(); if (!state.b || !PHONE.matches) return;
  if (was !== n) drawPlan();
  if (Math.min(was, 1) !== Math.min(n, 1)) { if (framed) focusBuilding(state.b); slideOffset(); }
}
function fillSheet() {
  dock.classList.toggle('open', !!state.b); if (!state.b) { if (sheet.size === 2) sheet.size = 1; return; }      // (the words stay while the panel slides away)
  const b = BY[state.b], lv = levelsOf(state.b)[state.li], rm = state.room && GEO[state.b].levels[state.li].rooms[state.room.ri], put = (id, t) => { const el = $(id); if (el.textContent !== t) el.textContent = t; el.hidden = !t; };
  put('#shLv', lv ? lv.l : ''); put('#shOf', rm ? b.name : ''); put('#shName', rm ? rm.t || 'Unnamed space' : b.name); put('#shMore', rm ? `About ${Math.round(area(rm.p))} m² · ${catOf(rm).n}` : '');
  const x = $('#shX'), t = rm ? 'Close the room' : 'Back to the campus'; x.title = t; x.setAttribute('aria-label', t);
  layoutSheet();
}
{ // dragging: the panel follows the finger, then settles at the nearest size, or the next one after a flick
  const head = $('#shead'); let d = null;
  head.addEventListener('pointerdown', e => { if (!PHONE.matches || d || e.button || e.target.closest('button')) return; d = { id: e.pointerId, y: e.clientY, h: dock.offsetHeight, t: e.timeStamp, last: e.clientY, v: 0, far: 0 }; head.setPointerCapture(e.pointerId); dock.classList.add('drag'); });
  head.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    const dt = Math.max(1, e.timeStamp - d.t); d.v = d.v * 0.6 + (d.last - e.clientY) / dt * 0.4; d.t = e.timeStamp; d.last = e.clientY; d.far = Math.max(d.far, Math.abs(e.clientY - d.y));
    d.now = Math.max(sheet.h[0], Math.min(sheet.h[2], d.h + d.y - e.clientY)); dock.style.height = d.now + 'px';
  });
  const end = e => {
    if (!d || e.pointerId !== d.id) return; const q = d; d = null; dock.classList.remove('drag'); void dock.offsetHeight;
    if (e.type === 'pointercancel' || q.now == null || q.far < 6) { layoutSheet(); return; }
    const v = e.timeStamp - q.t > 90 ? 0 : q.v, to = q.now + v * 160; let n = 0; for (let i = 1; i < 3; i++) if (Math.abs(sheet.h[i] - to) < Math.abs(sheet.h[n] - to)) n = i;
    sizeSheet(n);
  };
  head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
}
{ let was = PHONE.matches, w0 = innerWidth;
  addEventListener('resize', () => {                       // turned, or a window made narrower
    const now = PHONE.matches; if (!now && !was) return;
    layoutSheet(); applyOffset(); if (state.b && (now !== was || innerWidth !== w0)) { drawPlan(); if (framed) focusBuilding(state.b); }
    was = now; w0 = innerWidth;
  });
}

/* top-down plan of the open floor (left panel): drawn exactly as the kiosk sign draws it, in the sign's
   own frame (the traced shapes before they are fitted to the map), in the 3D floor's colours,
   every room a raised block: its top over a darker wall face, as on the kiosk */
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const planFill = c => c.space ? c.hex : lift(c.hex, 0.28);     // a little paler than the 3D walls, so the room codes read
const lift = (hex, t) => '#' + new THREE.Color(hex).lerp(new THREE.Color(0xffffff), t).getHexString();
let planSerial = 0, planKey = null;
function drawPlan() {
  const g = state.b && GEO[state.b], lv = g && state.li != null ? g.levels[state.li] : null, el = $('#plan');
  const open = !!(lv && !lv.missing);
  if (open !== planOpen || el.classList.contains('wide') !== !!(open && lv.tags)) { planOpen = open; slideOffset(); }
  if (!open) { el.hidden = true; planKey = null; return; }
  const newKey = `${state.b}|${state.li}`, turn = planKey && planKey !== newKey && !reduced, h0 = turn ? el.offsetHeight : 0; planKey = newKey;      // turn: another floor in an open panel
  el.hidden = false;
  const K = q => q.kp || q.p, KH = q => q.kh || q.h || [];
  const xs = [], ys = [];
  for (const pl of lv.plate) for (let i = 0; i < K(pl).length; i += 2) { xs.push(K(pl)[i]); ys.push(K(pl)[i + 1]); }
  const kiosk = lv.plate.every(q => q.kp);
  const flipY = kiosk ? 1 : -1;            // the sign's frame is y-down; map metres are y-up
  const wall = lv.wall || (kiosk ? (Math.max(...xs) - Math.min(...xs)) / 110 : 0.9);   // height of the raised walls, in plan units
  const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, y0 = Math.min(...ys.map(y => y * flipY)) - (lv.tags ? 14 : 4), y1 = Math.max(...ys.map(y => y * flipY)) + wall * 2 + (lv.tags ? 24 : 4);
  const path = (f, dy = 0) => { let d = ''; for (let i = 0; i < f.length; i += 2) d += (i ? 'L' : 'M') + f[i].toFixed(1) + ' ' + (f[i + 1] * flipY + dy).toFixed(1); return d + 'Z'; };
  const shape = (q, dy = 0) => path(K(q), dy) + KH(q).map(f => path(f, dy)).join('');
  const floor = '#f4f0e6';                  // the 3D floor's own pale slab; rooms take the 3D floor's colours too, so one legend serves both
  let h = '';
  // as on the sign: a pale slab with its edge showing; rooms sunk to the slab inside raised pale walls, the far
  // walls' inner faces and the near walls' outer faces both visible; stairs, service rooms, toilets and lifts
  // solid blocks; escalators striped; an icon in a white disc on toilets, lifts and escalators
  const WT = '#eef0f2', WF = '#a3a7ad', wt = wall * 0.42;
  // the floor at slab level (one wall height down, like the rooms' floors), its edge showing below, inside raised
  // exterior walls: the far walls' inner faces over the floor, the near walls' outer faces, pale tops
  lv.plate.forEach((pl, pi) => {
    h += `<path fill="${shade(floor, 0.62)}" fill-rule="evenodd" d="${shape(pl, wall * 1.8)}"/>`;
    h += `<path class="pl" fill="${floor}" fill-rule="evenodd" d="${shape(pl, wall)}"/>`;
    h += `<clipPath id="pp${pi}"><path fill-rule="evenodd" d="${shape(pl, wall)}"/></clipPath><path fill="${shade(floor, 0.82)}" d="${bridge(K(pl), wall, flipY, true)}" clip-path="url(#pp${pi})"/>`;
  });
  const exterior = () => lv.plate.map(pl => `<path fill="#9a9fa5" d="${bridge(K(pl), wall, flipY)}"/><path d="${path(K(pl))}" fill="none" stroke="#d9dcdf" stroke-width="${(wall * 0.5).toFixed(2)}" stroke-linejoin="miter"/>`).join('');
  const labels = [], icons = [];
  const SOLID = new Set(['stair', 'service', 'wc', 'lift', 'store']);
  // rooms and free-standing walls back to front, so nearer ones overlap those behind, as on the sign
  const FLAT = new Set(['open', 'green', 'park']);          // areas of floor: under everything that stands on them
  const front = q => FLAT.has(q.k) || q.bare ? -1e9 : Math.max(...K(q).filter((_, i) => i % 2).map(y => y * flipY));
  const order = [...lv.rooms.map((rm, ri) => [ri, front(rm)]), ...(lv.walls || []).map((w, wi) => [-1 - wi, front(w)])].sort((a, b) => a[1] - b[1]);
  let marks = (lv.marks || []).map(m => { const p = path(K(m), wall); return m.z ? p : p.slice(0, -1); }).join('');
  const paint = () => { if (marks) h += `<path d="${marks}" fill="none" stroke="#7d848b" stroke-width="${(wall * 0.12).toFixed(2)}" pointer-events="none"/>`; marks = ''; };
  for (const [ri, f0] of order) {
    if (f0 > -1e9) paint();
    if (ri < 0) {                                          // a wall: a solid grey bar, its top over its face
      const w = lv.walls[-1 - ri], wf = K(w);
      h += `<path fill="#6c7177" d="${path(wf, wall)}"/><path fill="#6c7177" d="${bridge(wf, wall, flipY)}"/><path fill="#9da2a8" d="${path(wf)}"/>`;
      continue;
    }
    const rm = lv.rooms[ri], c = planFill(catOf(rm)), f = K(rm);
    const on = state.room && state.room.bid === state.b && state.room.li === state.li && state.room.ri === ri;
    let cx = 0, cy = 0; for (let i = 0; i < f.length; i += 2) { cx += f[i]; cy += f[i + 1]; } cx /= f.length / 2; cy = cy / (f.length / 2) * flipY;
    if (rm.kc) { cx = rm.kc[0]; cy = rm.kc[1] * flipY; }
    h += `<g class="rm${on ? ' on' : ''}" data-ri="${ri}">`;
    if (rm.k === 'esc') {                                    // escalator: a straight flight rising along its length
      const T = treads(f, flipY, wall * 0.55, rm.kd), [g0, g1] = T.ends;
      h += `<defs><linearGradient id="eg${ri}" gradientUnits="userSpaceOnUse" x1="${g0[0].toFixed(1)}" y1="${g0[1].toFixed(1)}" x2="${g1[0].toFixed(1)}" y2="${g1[1].toFixed(1)}"><stop offset="0" stop-color="#c9ced3"/><stop offset="1" stop-color="#fbfbfc"/></linearGradient><clipPath id="pc${ri}"><path d="${shape(rm)}"/></clipPath></defs>`;
      h += `<path fill="#8e959c" d="${bridge(f, wall * 0.7, flipY)}"/>`;
      h += `<path class="tp" fill="url(#eg${ri})" d="${shape(rm)}"/>`;
      h += `<path d="${T.d}" stroke="#8e959c" stroke-width="${(wall * 0.1).toFixed(2)}" clip-path="url(#pc${ri})"/>`;
      h += `<path d="${T.rails}" stroke="#6d747b" stroke-width="${(wall * 0.22).toFixed(2)}" fill="none"/>`;
    } else if (rm.k === 'open' || rm.k === 'green' || rm.k === 'park') {
      h += `<path class="tp" fill="${c}" fill-opacity="${kindOf(rm) === 'pool' ? 1 : 0.55}" fill-rule="evenodd" d="${shape(rm, wall)}"/>`;
    } else if (rm.bare) {                                     // one office of several on an open floor: a thin line, no wall
      h += `<path class="tp" fill="${c}" fill-rule="evenodd" stroke="${shade(c, 0.86)}" stroke-width="${(wall * 0.1).toFixed(2)}" d="${shape(rm, wall)}"/>`;
    } else if (SOLID.has(rm.k)) {                            // a solid block: its top over its front faces
      h += `<path fill="${shade(c, 0.6)}" fill-rule="evenodd" d="${shape(rm, wall)}"/><path fill="${shade(c, 0.6)}" d="${bridge(f, wall, flipY)}"/>`;
      h += `<path class="tp" fill="${c}" fill-rule="evenodd" d="${shape(rm)}"/>`;
      if (rm.k === 'stair') {                              // the flights' treads
        const F = rm.fl || [rm];                            // the whole stair, or each flight between its landings
        F.forEach((q, i) => { h += `<clipPath id="pc${ri}_${i}"><path d="${path(K(q))}"/></clipPath><path d="${treads(K(q), flipY, wall * 0.5, q.kd).d}" stroke="${shade(c, 0.78)}" stroke-width="${(wall * 0.09).toFixed(2)}" clip-path="url(#pc${ri}_${i})"/>`; });
      }
    } else {                                                 // a room: floor at slab level inside raised walls
      h += `<path class="tp" fill="${c}" fill-rule="evenodd" d="${shape(rm, wall)}"/>`;
      h += `<path fill="${shade(c, 0.8)}" d="${bridge(f, wall, flipY, true)}" clip-path="url(#pc${ri})"/><clipPath id="pc${ri}"><path d="${shape(rm, wall)}"/></clipPath>`;
      h += `<path fill="${WF}" d="${bridge(f, wall, flipY)}"/>`;
      h += `<path d="${shape(rm)}" fill="none" stroke="${WT}" stroke-width="${wt.toFixed(2)}" stroke-linejoin="miter"/>`;
    }
    if (SIGN[rm.k]) icons.push([cx, cy, SIGN[rm.k]]);
    h += '</g>';
    const sn = shortName(rm.t);
    if (sn) {                                  // room width at its middle height, for the label to fit inside
      const xs2 = [], ys2 = []; for (let i = 0; i < f.length; i += 2) { xs2.push(f[i]); ys2.push(f[i + 1] * flipY); }
      labels.push([cx, cy + (SOLID.has(rm.k) ? 0 : wall * 0.5), sn, Math.max(...xs2) - Math.min(...xs2), Math.max(...ys2) - Math.min(...ys2)]);
    }
  }
  paint();
  h += exterior();
  el.classList.toggle('wide', !!lv.tags);      // the joined basements: a wider card
  const sv = $('#planSvg'), sw = sv.clientWidth || 520;
  if (turn) {                              // the old drawing, legend and note fade out over the new ones
    const box = el.getBoundingClientRect(); for (const q of el.querySelectorAll('.planOld, .legendOld, .noteOld')) q.remove();
    for (const [q, cls] of [[sv, 'planOld'], [$('#planLegend'), 'legendOld'], [$('#planNote'), 'noteOld']]) {
      if (q.hidden) continue;
      const o = q.cloneNode(true), at = q.getBoundingClientRect(); o.removeAttribute('id'); o.setAttribute('class', cls); o.setAttribute('aria-hidden', 'true');
      Object.assign(o.style, { top: at.top - box.top - el.clientTop + 'px', left: at.left - box.left - el.clientLeft + 'px', width: at.width + 'px' });
      q.after(o); o.animate({ opacity: [getComputedStyle(q).opacity, 0] }, { duration: 380, easing: 'ease-in-out', fill: 'forwards' }).onfinish = () => o.remove();
    }
  }
  const room = PHONE.matches ? sheet.h[Math.max(1, sheet.size)] - bodyPad - (sheet.size === 2 && !sheet.side ? 96 : 12) : innerHeight * 0.52;      // (full: the legend fits under it)
  const tall = Math.round(Math.min(room, sw * (y1 - y0) / (x1 - x0))); sv.style.height = tall + 'px';   // the sign's proportions
  const ppu = Math.min(sw / (x1 - x0), tall / (y1 - y0));
  const ir = lv.tags ? Math.min(wall * 1.7, 5.5 / ppu) : wall * 1.7;
  const put = [];
  for (const [x, y, k] of icons) { if (lv.tags && put.some(q => Math.hypot(q[0] - x, q[1] - y) < ir * 2)) continue; put.push([x, y]); h += planIcon(x, y, ir, k); }      // small as it is, that plan keeps only signs that stand clear of each other
  for (const [t, x, y, up, to] of lv.tags || []) h += `<text class="tag" data-to="${to}" x="${x}" y="${(up ? y - 8 / ppu : y + wall + 9 / ppu).toFixed(1)}" style="font-size:${(11 / ppu).toFixed(2)}px">${esc(t)}</text>`;      // which building each part lies under
  const fs = 10 / ppu;           // about 10 px on screen, the same for every code
  for (const [u, v, t, w, hh] of labels) {
    // each code shrinks to fit inside its room (down to 70%); smaller rooms show theirs on hover only
    const f2 = Math.min(fs, (w - wall) / (t.length * 0.6), (hh - wall) / 1.25);
    if (f2 < fs * 0.7) continue;
    h += `<text x="${u.toFixed(1)}" y="${v.toFixed(1)}" style="font-size:${f2.toFixed(2)}px">${esc(t)}</text>`;
  }
  sv.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  planSerial++; sv.innerHTML = h.replace(/(id="|url\(#)(?=p|eg)/g, `$1v${planSerial}`);      // each drawing its own ids: two are on the page during a change
  $('#planLv').textContent = lv.l; $('#planName').textContent = BY[state.b].name;
  const swap = $('#b1Swap'), joined = !!BY[state.b].of; swap.hidden = !(joined || (lv.l === 'B1' && JOINED.of.includes(state.b)));
  swap.textContent = joined ? `Show only ${BY[b1Alone()].code} B1` : 'Show the connected B1';
  // legend: only what is on this floor
  const cats = new Map(); for (const rm of lv.rooms) { const c = catOf(rm); cats.set(c.key, c); }
  $('#planLegend').innerHTML = CAT_ORDER.filter(k => cats.has(k) && k !== 's-toilet' && k !== 's-stairs').map(k => { const c = cats.get(k); return `<li><i style="background:${planFill(c)};border-color:${shade(c.hex, 0.82)}"></i>${c.n}</li>`; }).join('')
    + Object.keys(SIGN_N).filter(k => lv.rooms.some(rm => SIGN[rm.k] === k)).map(k => `<li><span class="chip sign-${k}"><svg viewBox="0 0 24 24">${GLYPH[k]}</svg></span>${SIGN_N[k]}</li>`).join('');
  const names = f => g.levels.filter(f).map(l => l.l).join(', '), un = names(l => l.missing && l.photo), off = names(l => l.missing && !l.photo);
  const note = [g.syn && 'Floor plans not traced yet.', un && `${un}: not traced yet.`, off && `${off}: not shown on the kiosk, not drawn.`].filter(Boolean).join(' ');
  $('#planNote').textContent = note; $('#planNote').hidden = !note;
  if (turn) {
    const t = { duration: 380, easing: 'ease-in-out' }, h1 = el.offsetHeight;
    for (const q of [sv, $('#planLegend'), $('#planNote')]) q.animate({ opacity: [0, 1] }, t);
    if (h1 !== h0) el.animate({ height: [h0 + 'px', h1 + 'px'], overflow: ['clip', 'clip'] }, t);
  }
}
// the same chip as on the 3D model, on the plan
const planIcon = (x, y, r, k) => `<svg class="ic sign-${k}" x="${(x - r).toFixed(2)}" y="${(y - r).toFixed(2)}" width="${(2 * r).toFixed(2)}" height="${(2 * r).toFixed(2)}" viewBox="0 0 24 24"><rect width="24" height="24" rx="7"/><g transform="translate(4 4) scale(.6667)">${GLYPH[k]}</g></svg>`;
// treads of a flight (screen frame), one every `step` along it. A four-sided flight (the sign draws escalators
// as parallelograms in its own perspective) gets treads parallel to its short ends, joining matching points of
// its two long sides; any other shape gets treads square to its longest edge. ends: bottom and top of the flight.
function treads(f, flipY, step, kd) {
  if (kd) return treadsAlong(f, flipY, step, kd);
  const n = f.length / 2, P = i => [f[2 * (i % n)], f[2 * (i % n) + 1] * flipY], L = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const seg = (a, b) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  let d = '';
  if (n === 4) {
    const k = L(P(0), P(1)) + L(P(2), P(3)) >= L(P(1), P(2)) + L(P(3), P(0)) ? 0 : 1;   // edges k-(k+1) and (k+2)-(k+3) are the long sides
    const a = P(k), b = P(k + 1), c = P(k + 2), e = P(k + 3), len = (L(a, b) + L(e, c)) / 2, m = Math.max(3, Math.round(len / step));
    const at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let i = 1; i < m; i++) d += seg(at(a, b, i / m), at(e, c, i / m));
    return { d, rails: seg(a, b) + seg(e, c), ends: [at(a, e, 0.5), at(b, c, 0.5)] };
  }
  const E = longEdge(f, flipY), m = Math.max(3, Math.round(E.len / step));
  for (let i = 1; i < m; i++) { const t = i / m, px = E.a[0] + (E.b[0] - E.a[0]) * t, py = E.a[1] + (E.b[1] - E.a[1]) * t; d += seg([px - E.nx * E.w, py - E.ny * E.w], [px + E.nx * E.w, py + E.ny * E.w]); }
  return { d, rails: seg(E.a, E.b), ends: [E.a, E.b] };
}
// treads square to a flight's own line kd (foot to head). Square on the floor, that is: the sign looks down at a slant,
// which shortens depth by KIOSK_TILT (tools/kiosk.py). The caller clips them to the flight's outline
const KIOSK_TILT = 1.318;
function treadsAlong(f, flipY, step, kd) {
  const a = [kd[0], kd[1] * flipY], b = [kd[2], kd[3] * flipY], dx = b[0] - a[0], dy = (b[1] - a[1]) * KIOSK_TILT, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len / KIOSK_TILT, L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(3, Math.round(L / step)), n = f.length / 2;
  let lo = 0, hi = 0;                                      // how far the outline reaches to either side of the line
  for (let i = 0; i < n; i++) { const s = (f[2 * i] - a[0]) * nx + (f[2 * i + 1] * flipY - a[1]) * KIOSK_TILT * KIOSK_TILT * ny; lo = Math.min(lo, s); hi = Math.max(hi, s); }
  const seg = (x0, y0, x1, y1) => `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
  let d = '';
  for (let i = 1; i < m; i++) { const t = i / m, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; d += seg(x + nx * lo, y + ny * lo, x + nx * hi, y + ny * hi); }
  return { d, rails: [lo, hi].map(s => seg(a[0] + nx * s, a[1] + ny * s, b[0] + nx * s, b[1] + ny * s)).join(''), ends: [a, b] };
}
// the longest edge of a shape (screen frame): where an escalator's steps run
function longEdge(f, flipY) {
  let best = null; const n = f.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = [f[2 * i], f[2 * i + 1] * flipY], b = [f[2 * j], f[2 * j + 1] * flipY], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!best || len > best.len) best = { a, b, len }; }
  let w = 0; const ux = (best.b[0] - best.a[0]) / best.len, uy = (best.b[1] - best.a[1]) / best.len;
  for (let i = 0; i < n; i++) w = Math.max(w, Math.abs((f[2 * i] - best.a[0]) * -uy + (f[2 * i + 1] * flipY - best.a[1]) * ux));
  // steps run across the long edge, as wide as the escalator, starting from that edge
  return { ...best, nx: -uy, ny: ux, w: w * 2 };
}
// the wall faces between a room's top and its foot: each edge whose outward side faces down the sign (or, with
// inner, up the sign: the far walls, whose inside faces show over the room's floor)
function bridge(f, wall, flipY, inner = false) {
  let d = ''; const n = f.length / 2;
  let a2 = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[2 * i] * f[2 * j + 1] * flipY - f[2 * j] * f[2 * i + 1] * flipY; }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = f[2 * i], ay = f[2 * i + 1] * flipY, bx = f[2 * j], by = f[2 * j + 1] * flipY;
    const ny = (a2 > 0 ? -1 : 1) * (bx - ax);          // y part of the outward normal (screen, y down)
    if (inner ? ny >= 0 : ny <= 0) continue;
    d += `M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}L${bx.toFixed(1)} ${(by + wall).toFixed(1)}L${ax.toFixed(1)} ${(ay + wall).toFixed(1)}Z`;
  }
  return d || 'M0 0';
}
$('#planSvg').addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;                   // a finger has no hover: the tap itself opens the room
  const p = e.target.closest('.rm'), tip = $('#planTip');
  if (!p) { tip.hidden = true; setHover(null); return; }
  const rm = GEO[state.b].levels[state.li].rooms[+p.dataset.ri], col = '#' + new THREE.Color(KIND[kindOf(rm)][mode]).getHexString();
  tip.innerHTML = `<i style="background:${col}"></i>${esc(rm.t || catOf(rm).n)}`;
  tip.hidden = false;
  const box = $('#plan').getBoundingClientRect();
  tip.style.transform = `translate(${Math.min(e.clientX - box.left + 12, box.width - tip.offsetWidth - 6)}px, ${e.clientY - box.top - 30}px)`;
  setHover(roomMesh(+p.dataset.ri));
});
$('#planSvg').addEventListener('pointerleave', () => { $('#planTip').hidden = true; setHover(null); });
// B1 of one building, or the joined plan of all five: the button under the plan swaps them, and an open room stays open
const JOINED = BLD.find(b => b.of);
let b1Last = 'lks';                    // the building the joined plan was opened from
const b1Alone = () => (state.room && GEO[JOINED.id].levels[0].rooms[state.room.ri]?.b) || b1Last;
function swapB1(to = state.b === JOINED.id ? b1Alone() : JOINED.id) {
  const rm = state.room && GEO[state.b].levels[state.li].rooms[state.room.ri]; if (to === JOINED.id) b1Last = state.b; else b1Last = to;
  const li = GEO[to].levels.findIndex(l => l.l === 'B1'), c = rm && centroid(rm.p);
  const ri = rm ? GEO[to].levels[li].rooms.findIndex(r => { const q = centroid(r.p); return r.t === rm.t && r.k === rm.k && Math.hypot(q[0] - c[0], q[1] - c[1]) < 1; }) : -1;
  selectBuilding(to, 'B1'); if (ri >= 0) selectRoom(to, li, ri);
}
$('#b1Swap').addEventListener('click', () => swapB1());
$('#planSvg').addEventListener('click', e => {
  const tag = e.target.closest('.tag'); if (tag) { state.room = null; swapB1(tag.dataset.to); return; }
  const p = e.target.closest('.rm'); if (!p) return;
  selectRoom(state.b, state.li, +p.dataset.ri, false);
});
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !LOADER?.up) { e.preventDefault(); toggleSettings(false); toggleMenu(false); search.toggle(true); return; }
  if (e.key === 'Escape') { if (!$('#settings').hidden) toggleSettings(false); else if (!menu.hidden) toggleMenu(false); else if (state.room) { state.room = null; showBuilding(); } else if (state.b) home(); }
  else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown') && state.b && GEO[state.b]) {
    const lv = GEO[state.b].levels, d = /Up/.test(e.key) ? 1 : -1;
    for (let i = state.li + d; i >= 0 && i < lv.length; i += d) if (!lv[i].missing) { selectLevel(i); break; }
  }
});

/* day / night */
// walls darken towards the ground (as if the paving and the neighbours shade them) and lift slightly towards
// the roof: a small shader added to the building materials, keyed on world height
const shadeU = { value: 1 }, washU = { value: 0 };
// several small shader hooks can sit on one material; ghostMats() copies them onto its clones
const HOOKS = new WeakMap();
function addHook(mat, name, fn) {
  if (!mat) return;
  const hs = HOOKS.get(mat) || [];
  if (hs.some(h => h.name === name)) return;
  hs.push({ name, fn }); HOOKS.set(mat, hs); hookUp(mat, hs);
}
function hookUp(mat, hs) {
  mat.onBeforeCompile = sh => { for (const h of hs) h.fn(sh); };
  const key = hs.map(h => h.name).join('+');
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}
const VWY = sh => {
  if (sh.vertexShader.includes('vWy')) return;
  sh.vertexShader = 'varying float vWy;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    #ifdef USE_INSTANCING
      vWy = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;
    #else
      vWy = (modelMatrix * vec4(transformed, 1.0)).y;
    #endif`);
  sh.fragmentShader = 'varying float vWy;\n' + sh.fragmentShader;
};
// walls darken towards the ground (as if the paving and the neighbours shade them) and lift slightly
// towards the roof, keyed on world height
function groundShade(mat, k = 0.3) {
  addHook(mat, 'shade' + k, sh => {
    VWY(sh); sh.uniforms.uShade = shadeU;
    sh.fragmentShader = 'uniform float uShade;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      gl_FragColor.rgb *= mix(1.0, mix(${(1 - k).toFixed(2)}, 1.0, smoothstep(-1.0, 9.0, vWy)) * mix(1.0, 1.04, smoothstep(12.0, 30.0, vWy)), uShade);`);
  });
}
// with a building open, the landscape fades to a pale cool grey (keeping its light and shade) so the
// floor plans are the only colour on the map
function washOut(mat) {
  addHook(mat, 'wash', sh => {
    sh.uniforms.uWash = washU; sh.uniforms.uWshN = NU.uNk;             // by night the grey is a dark slate blue
    sh.fragmentShader = 'uniform float uWash, uWshN;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      { float l = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 w = mix(vec3(0.80, 0.83, 0.87), vec3(0.965, 0.97, 0.975), smoothstep(0.25, 0.95, l));
        w = mix(w, mix(vec3(0.075, 0.10, 0.155), vec3(0.24, 0.29, 0.39), smoothstep(0.02, 0.6, l)), uWshN);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, w, uWash * 0.85); }`);
  });
}
const TREES = [];
function markLandscape() {
  // everything on the map that is not an SMU building or a floor plan: ground, roads, lawns, steps,
  // the tunnel, the neighbours, the Innovation Bridge; trees are hidden instead
  const smu = new Set(Object.values(shells).flat());
  for (const o of scene.children) {
    if (smu.has(o) || o.isLight || o.isLine || o.isLineSegments) continue;
    if (o.userData.tree || (o.isInstancedMesh && (o.material === treeMat || o.material === trunkMat))) { TREES.push(o); continue; }
    o.traverse(m => { if (!m.isMesh) return; for (const mt of [].concat(m.material)) if (mt && !mt.isMeshBasicMaterial) washOut(mt); });
  }
}
function setMode(m) {
  mode = m; const p = P();
  document.body.classList.toggle('night', m === 'night');
  renderer.setClearColor(p.sky);
  M.ground.color.set(m === 'night' ? 0x4a5d78 : 0xffffff); M.skirt.color.set(m === 'night' ? 0x2a3646 : 0xb9ae98);
  treeMat.color.set(m === 'night' ? 0x6f8fa8 : 0xffffff); M.wall.color.set(p.wall); M.roof.color.set(p.roof); M.ctxWall.color.set(p.ctxWall); M.ctx.color.set(p.ctx);
  M.edge.color.set(p.edge); M.ctxEdge.color.set(p.edge); M.slab.color.set(p.slab); M.slabBelow.color.set(p.slabBelow);
  M.slabEdge.color.set(p.roomEdge); M.belowEdge.color.set(p.roomEdge); M.planWall.color.set(p.planWall); M.roomEdge.color.set(p.roomEdge); M.sel.color.set(p.accent);
  M.wall.emissiveIntensity = p.win;
  for (const id in BM) { BM[id].wall.emissiveIntensity = BM[id].ground.emissiveIntensity = p.win;
    for (const k of ['wall', 'ground', 'roof']) BM[id][k].color.set(m === 'night' ? 0x8a9cbc : 0xffffff); } M.ghost.color.set(p.ghost); M.ghostEdge.color.set(p.roomEdge); M.footEdge.color.set(p.accent);
  for (const k in kindMat) kindMat[k].color.set(KIND[k][mode]).lerp(new THREE.Color(p.slabBelow), 0.45);
  hemi.intensity = p.hemi; amb.intensity = 0.2 + (m === 'night' ? 0.25 : 0);
  hemi.color.set(m === 'night' ? 0x9fb4d8 : 0xdde9ff); hemi.groundColor.set(m === 'night' ? 0x192639 : 0xc8b391);   // blue sky above, warm bounce from the paving
  placeSun();
  for (const k in floorCache) paintRooms(floorCache[k]);
  groundShade(M.ctxWall, 0.22); groundShade(M.wall); washOut(M.ctxWall); washOut(M.ctx);
  for (const id in BM) for (const k of ['wall', 'ground']) groundShade(BM[id][k]);
  renderer.shadowMap.needsUpdate = true;
  ui();
}


/* ---------- labels ---------- */
// After campus-world-model: a label stays on screen only for a room with a short code ("SR 2-3",
// "GSR 2-14"); named spaces (Collaboration Zone, Toilets, institutes ...) show their name on hover.
const ABBR = { 'seminar room': 'SR', 'classroom': 'CR', 'study booth': 'SB', 'meeting pod': 'MP', 'meeting room': 'MR',
  'active learning classroom': 'ALC', 'lecture theatre': 'LT', 'group study room': 'GSR', 'computer lab': 'Lab',
  'study lounge': 'SL', 'student study lounge': 'SSL' };
function shortName(t) {
  if (!t) return null;
  const p = t.match(/\(([A-Z]{1,5}[ -]?\d[\w.-]*)\)\s*$/);          // "Student Study Lounge (SSL 1-2)"
  if (p) return p[1];
  if (/^[A-Z]{1,5}[ -]?\d[\w.-]*$/.test(t)) return t;                  // already a code: "LT 3", "GSR 2-14"
  const m = t.match(/^(.*?)\s+(\d+(?:[-.]\d+)*[A-Z]?)$/);
  if (!m || /[\d()]/.test(m[1])) return null;
  const w = m[1].trim(), k = w.toLowerCase();
  const a = ABBR[k] || (w.length <= 4 ? w : w.split(/\s+/).length > 1 ? w.split(/\s+/).map(x => x[0].toUpperCase()).join('') : null);
  return a ? `${a} ${m[2]}` : null;
}
let labels = [];
const v3 = new THREE.Vector3();
// where a building's name sits (map x, y) when the middle of its box falls on the wrong block
const LABEL_AT = { law: [-109.6, -177.7] };   // the Law school's green-roofed front block with the SMU sign, clear of SOSS
// building names on the map: on by default, remembered between visits
let showNames = true;   // set from the settings
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const goneLabels = new Set();         // fading out: they keep their place on the map until they are gone
function buildLabels() {               // labels that stay keep their element, so only what changes fades
  touch();
  const old = new Map(labels.map(l => [l.key, l])); labels = [];
  const add = (key, html, cls, pos, pri, tag = 'div') => {
    let l = old.get(key); old.delete(key);
    if (!l) { const el = document.createElement(tag); el.className = 'lbl hide'; labelsEl.appendChild(el); l = { key, el }; }
    const hid = l.el.classList.contains('hide'); l.el.className = 'lbl ' + cls + (hid ? ' hide' : '');
    if (l.html !== html || l.cls !== cls) { l.el.innerHTML = l.html = html; l.cls = cls; l.w = 0; }
    l.pos = pos; l.pri = pri; labels.push(l); return l.el;
  };
  if (showNames) for (const b of BLD) {
    const I = bInfo[b.id]; if (!I || b.of || b.id === state.b) continue;
    const c = I.box.getCenter(new THREE.Vector3()); c.y = I.top + 3;
    const at = LABEL_AT[b.id]; if (at) { c.x = at[0]; c.z = -at[1]; }
    const off = LOCKED.has(b.id), el = add('b' + b.id, esc(b.name), off ? 'bld off' : 'bld', c, 1, off ? 'div' : 'button'); el.dataset.b = b.id; if (!off) el.title = b.name;
  }
  const sel = state.b && state.li != null && floorCache[`${state.b}|${state.li}|sel`];
  const floorNow = `${state.b}|${state.li}`;
  if (sel && sel.visible) {
    for (const r of sel.userData.rooms) {
      const ri = r.floor.userData.ri, on = state.room && state.room.ri === ri, hv = hover === r.floor;
      const short = shortName(r.rm.t);
      if (!on && !hv && !short) continue;                       // long names: hover only
      const col = '#' + new THREE.Color(KIND[r.kind][mode]).getHexString();
      const text = on || hv ? (r.rm.t || catOf(r.rm).n) : short;
      add(`r${floorNow}|${ri}`, `<i style="background:${col}"></i>${esc(text)}`, 'room' + (on ? ' sel' : hv ? ' hot' : ''),
        new THREE.Vector3(r.c[0], r.y + stackLift + (on ? 3.2 : 1.7), -r.c[1]), on ? 1e9 : hv ? 2e9 : r.a + 1000);
    }
    for (const r of sel.userData.rooms) {          // signs: stairs, lifts and toilets give way to every room label
      const sg = SIGN[r.rm.k]; if (!sg) continue;
      add(`s${floorNow}|${r.floor.userData.ri}`, `<svg viewBox="0 0 24 24">${GLYPH[sg]}</svg>`, 'sign sign-' + sg, new THREE.Vector3(r.c[0], r.y + stackLift + 1.4, -r.c[1]), sg === 'toilet' ? 0.2 : 0.3);
    }
    const lv = GEO[state.b].levels[state.li];   // floors are picked from the side panel; no level tags on the model
  }
  for (const l of old.values()) {
    if (l.el.classList.contains('hide') || reduced) { l.el.remove(); continue; }
    l.el.classList.add('out'); goneLabels.add(l); setTimeout(() => { l.el.remove(); goneLabels.delete(l); }, 260);
  }
  for (const l of labels) if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
  labels.sort((a, b) => b.pri - a.pri);
  void labelsEl.offsetWidth;             // new ones start unseen: let the page take that in, then they fade in where they belong
  placeLabels();
}
function placeLabels() {
  const W = innerWidth, H = innerHeight, taken = [];
  for (const l of goneLabels) { v3.copy(l.pos).project(camera); l.el.style.transform = `translate(${((v3.x + 1) / 2 * W - l.w / 2 + (l.dx || 0)).toFixed(1)}px, ${((1 - v3.y) / 2 * H - l.h / 2 + (l.dy || 0)).toFixed(1)}px)`; }
  for (const l of labels) {
    v3.copy(l.pos).project(camera);
    const x0 = (v3.x + 1) / 2 * W - l.w / 2, y0 = (1 - v3.y) / 2 * H - l.h / 2;
    const free = (x, y) => !taken.some(t => x < t[2] + 3 && x + l.w + 3 > t[0] && y < t[3] + 2 && y + l.h + 2 > t[1]);
    let x = x0, y = y0, ok = v3.z < 1 && x0 > -l.w && x0 < W && y0 > -l.h && y0 < H;
    if (ok && !free(x, y)) {
      ok = false;
      // a room tag that would cover another is nudged above, below or beside its spot before it is dropped
      // (building names stay put on their buildings)
      if (l.el.classList.contains('room')) for (const [dx, dy] of [[0, -(l.h + 3)], [0, l.h + 3], [l.w / 2 + 3, 0], [-(l.w / 2 + 3), 0], [0, -2 * (l.h + 3)], [0, 2 * (l.h + 3)]]) {
        if (free(x0 + dx, y0 + dy)) { x = x0 + dx; y = y0 + dy; ok = true; break; }
      }
    }
    if (ok) taken.push([x, y, x + l.w, y + l.h]);
    l.el.classList.toggle('hide', !ok);
    if (ok) { l.dx = x - x0; l.dy = y - y0; }
    if (ok) l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}

/* ---------- settings (gear, top right): names, neighbours, time of day, haze, wall shading ---------- */
/* ---------- detailed Blender models (models/<bid>_detailed.glb) in place of the code-built SOE, SCIS1, LKS, Admin, LKCSB, SOA, Connexion, Law and SOSS ---------- */
// SOE (soe_refresh_v1_web_map.blend) is exported north-up about its own origin at true scale with its ground at 0; here it is
// moved onto the nudged outline and the L4 plate together (best fit, outline IoU 0.93). Its storeys are as built: the floor
// plans are set to them instead (SOE_BASE)
// SCIS1 (scis1_refresh_v1_web_map.blend) is exported the same way at true scale. Its place is the roof edges matched to the 2025
// satellite image; the OpenStreetMap outline and the L3-L5 plates each fit within about 1 m of it, so the plans need no nudge
// LKS (lks_refresh_v1_web_map.blend) is exported the same way at true scale and placed by the 2025 satellite image (LKS_AT);
// the floor plans are set to its storeys
// Admin is exported north-up about its own origin at true scale (tower + podium with the pod and pool); here it is
// turned 1.25 deg anticlockwise and moved onto the OSM tower and podium outlines together (best fit, IoU 0.91),
// at the building's base height. It has no floor plans, so its storeys are left as modelled.
// LKCSB is exported north-up about its own origin at true scale, with its storeys stretched to the floor plans' levels
// in Blender (business_v2_web_map.blend); here it is turned 2.78 deg clockwise and moved onto the traced footprint and
// the L4/L5 plates together (best fit, mean IoU 0.88), its street level at 0.1 m so the front steps clear the terrain.
// SOA and Connexion are one Blender model (soa_connex_v3_web_map.blend) exported as two files at true scale, storeys
// stretched to the floor plans' levels. Both take the same shift and turn (best fit to their outlines, roofs and
// L4/L5 plates together), so the roof and the footbridge between them stay joined; both belong to Connexion's file.
// Law (law_v8_web_map.blend) stands on the map's ground and brings the open end of the Innovation Bridge, storeys stretched to the
// floor plans' levels (the bridge to Connexion's). Its place (LAW_AT) is the one that joins that bridge to Connexion's; it
// also puts the library dome within 1.2 m of the one traced from the 2025 satellite image.
// SOSS / CIS (soss_v2_web_map.blend) has its storeys at the floor plans' levels in absolute map heights, and brings its own
// covered bridge to Law's L2, so the plain one (lawLink) is hidden with it.
const SOA_CONX = { shift: new THREE.Vector3(-90.51, 0.4, 102.89), rot: -1.49 * Math.PI / 180 };
const DETAILED = {
  soe: { url: 'models/soe_detailed_foliage.glb', shift: new THREE.Vector3(-163.85, SOE_BASE, -152.85), rot: -0.41 * Math.PI / 180, orig: null, detail: null, loading: false, shown: 'orig' },
  scis1: { url: 'models/scis1_detailed_foliage.glb', shift: new THREE.Vector3(SCIS1_AT.x, SCIS1_BASE, -SCIS1_AT.y), rot: SCIS1_AT.rot, orig: null, detail: null, loading: false, shown: 'orig' },
  lks: { url: 'models/lks_detailed_foliage.glb', shift: new THREE.Vector3(LKS_AT.x, LKS_BASE, -LKS_AT.y), rot: LKS_AT.rot, orig: null, detail: null, loading: false, shown: 'orig' },
  admin: { url: 'models/admin_detailed_foliage.glb', shift: new THREE.Vector3(198.77, 1.5, -12.13), rot: 1.25 * Math.PI / 180, orig: null, detail: null, loading: false, shown: 'orig' },
  lkcsb: { url: 'models/lkcsb_detailed_foliage.glb', shift: new THREE.Vector3(21.1, 0.1, 155.47), rot: -2.784 * Math.PI / 180, orig: null, detail: null, loading: false, shown: 'orig' },
  soa: { url: 'models/soa_detailed_foliage.glb', ...SOA_CONX, orig: null, detail: null, loading: false, shown: 'orig' },
  conx: { url: 'models/conx_detailed_foliage.glb', ...SOA_CONX, orig: null, detail: null, loading: false, shown: 'orig' },
  law: { url: 'models/law_detailed_foliage.glb', shift: new THREE.Vector3(LAW_AT.x, 0.78, -LAW_AT.y), rot: LAW_AT.rot, orig: null, detail: null, loading: false, shown: 'orig' },
  soss: { url: 'models/soss_detailed_foliage.glb', shift: new THREE.Vector3(SOSS_AT.x, 0, -SOSS_AT.y), rot: SOSS_AT.rot, orig: null, detail: null, loading: false, shown: 'orig' },
};
// SCIS1's big steps go down from the west plaza to B1: the map's ground is left out over them while the detailed model shows
const pitU = { value: 0 };
addHook(M.ground, 'pit', sh => {
  sh.uniforms.uPit = pitU;
  sh.vertexShader = 'varying vec3 vPit;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPit = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  const a = 50.6 * Math.PI / 180 + SCIS1_AT.rot, c = Math.cos(a).toFixed(5), s = Math.sin(a).toFixed(5);
  sh.fragmentShader = 'uniform float uPit; varying vec3 vPit;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    if (uPit > 0.5) { vec2 d = vec2(vPit.x + 81.61, -vPit.z - ${(85.257 + SCIS1_NORTH).toFixed(3)}), q = vec2(d.x * ${c} + d.y * ${s}, d.y * ${c} - d.x * ${s});
      if (q.x > -25.5 && q.x < -4.2 && q.y > -3.35 && q.y < 8.0) discard; }`);
});
// LKS's courtyard is sunk to B1, with a stair down beside the shops and an escalator: the ground is left out over them the same way
const pitLksU = { value: 0 };
addHook(M.ground, 'pitLks', sh => {
  sh.uniforms.uPitLks = pitLksU;
  sh.vertexShader = 'varying vec3 vPitL;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPitL = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  const a = -39.4 * Math.PI / 180 + LKS_AT.rot, c = Math.cos(a).toFixed(5), s = Math.sin(a).toFixed(5);
  sh.fragmentShader = 'uniform float uPitLks; varying vec3 vPitL;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    if (uPitLks > 0.5) { vec2 d = vec2(vPitL.x - (${LKS_AT.x.toFixed(3)}), -vPitL.z - (${LKS_AT.y.toFixed(3)})), q = vec2(d.x * ${c} + d.y * ${s}, d.y * ${c} - d.x * ${s});
      // each edge runs along the middle of the pit's walls
      if ((q.x > -8.4 && q.x < 5.5 && q.y > 5.37 && q.y < 22.95) || (q.x > -2.34 && q.x < 5.5 && q.y > 2.73 && q.y < 5.4)
        || (q.x > -21.73 && q.x < -8.3 && q.y > 12.95 && q.y < 19.8) || (q.x > -8.8 && q.x < -8.3 && q.y > 5.37 && q.y < 13.0)
        || (q.x > -2.34 && q.x < -0.25 && q.y > -6.57 && q.y < 2.75)) discard; }`);
});
function webMaterial(m, shaded = false) {      // shaded: the finer models carry soft shading in their vertex colours
  const src = m.material, name = src.name.replace(/^W_/, '').replace(/\.\d+$/, ''), glass = /glass/.test(name);
  const tint = !!(m.geometry.attributes.color && (shaded ? !glass : /^(leaf|bark)/.test(name)));                 // the foliage kit carries its colours itself
  const mat = glass ? new THREE.MeshPhongMaterial({ color: src.color, map: src.map, specular: 0x9fc4c8, shininess: 80 })
    : new THREE.MeshLambertMaterial({ color: src.color, map: src.map, vertexColors: tint });
  mat.side = THREE.DoubleSide;
  const clear = src.transparent && src.opacity < 1;                  // see-through glass (SOA's auditorium stair)
  if (clear) { mat.transparent = true; mat.opacity = src.opacity; mat.depthWrite = false; }
  if (mat.map) mat.map.anisotropy = 8;
  if (/white|cream|stone|bands|glass/.test(name)) groundShade(mat, 0.22);
  m.material = mat; m.receiveShadow = true; m.castShadow = !clear;
  m.userData.noEdge = !/white|cream|stone|bands|terracotta/.test(name);   // hover outline: main forms only
  m.userData.edgeMin = 3;                                            // and only edges 3 m or longer: no frames, fins or trims
  if (name === 'site_grass') {                                       // Law's lawns wear the painted map, like the land they run into
    const c = Math.cos(LAW_AT.rot), s = Math.sin(LAW_AT.rot), P = m.geometry.attributes.position, uv = new Float32Array(P.count * 2), [tx0, ty0, tx1, ty1] = GR.tex;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = -P.getZ(i); uv[i * 2] = (x * c - y * s + LAW_AT.x - tx0) / (tx1 - tx0); uv[i * 2 + 1] = (x * s + y * c + LAW_AT.y - ty0) / (ty1 - ty0); }
    m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); m.material = M.ground; m.castShadow = false;
  }
}
// the Fort Canning Tunnel mouth with its planted banks, and the covered walkway over it from Connexion's L3 patio to the
// Law library's hill entrance (law_v8_web_map.blend): part of the landscape, so it shows whichever building models are on
night = createNight({ renderer, scene, camera, GR, CAMPUS, addHook, DETAILED, shells, CUTS, state, washU });
night.setGreen(() => greenSite.on);
night.blocks(M.ctxWall); M.ctx.userData.dim = 0.5; treeMat.userData.dim = 0.8; treeMat.userData.reach = 9; M.sel.userData.keepLit = M.footEdge.userData.keepLit = true;
for (const id in BM) night.plain(id, [BM[id].wall, BM[id].ground]);
const lawHill = new THREE.Group();
// Law's entrance steps, ramps, planters and hill lawn: only with its detailed model, and out of the way of its lower floor plans
function showLawHill() {
  const lv = state.b === 'law' && state.li != null ? GEO.law.levels[state.li] : null;
  const was = lawHill.visible;
  const show = DETAILED.law.shown === 'detail' && !(lv && !lv.missing && lv.z < 14), u = lawHill.userData;
  u.hide = !show && was && !reduced; u.keep = u.hide;                 // it fades away (stepStack), then is hidden
  lawHill.visible = show || u.hide;
  if (!was && lawHill.visible && lawHill.children.length) fadeFrom(lawHill, 0);
}
async function loadLawSite() {
  try {
    const gltf = await loadGLB('models/law_site_foliage.glb'), meshes = [], grp = new THREE.Group();
    gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const m of meshes) { webMaterial(m); (/^LAWSITE/.test(m.name) ? lawHill : grp).add(m); }
    for (const g of [grp, lawHill]) { g.position.set(LAW_AT.x, 0.78, -LAW_AT.y); g.rotation.y = LAW_AT.rot; scene.add(g); extraGroups.push(g); }
    _sink = null; showLawHill();
    renderer.shadowMap.needsUpdate = true;
  } catch (e) { console.warn('The tunnel and walkway by Law did not load.', e); }
}
_detailsReady = true;
const arriving = [];                   // the models of the first load; the loading screen waits for them
if (FINE) arriving.push(loadLawSite());
// Campus Green (exteriors/campus green: campus_green_v5_web.blend -> models/campus_green_detailed.glb, its foliage by tools/foliage_models.py -> ..._foliage.glb): lawn, sunken
// amphitheatre and pavilion, raised path and stairs, track, Bodhi ring, sculpture and trees as one landscape model,
// north-up at true scale about GREEN_AT. While the detailed models are on it replaces the code-built green (greenOrig)
// and the map trees it stands on. At load its height is fitted to the map's terrain round the lawn's edge, the map's
// ground is pressed to just under it (given back when it is off) and a granite edge wall closes any step at the edge.
// Its lawn is plain turf in the map's greens, its trees and paths the map's colours, so it reads as part of the map.
const greenSite = { grp: null, wall: null, press: null, on: false, G: null, y: 0 };
// the model's near-black granite, plinths and slabs, in the map's warm stone greys so they sit in its pale streets
const GREEN_TONE = { granite: 0x8c877d, granite_grey: 0xb8b2a6, concrete: 0xcac4b6, dark: 0x625e58 };
// The waterfront's water: the layers stylized-water shaders use (Uber Stylized Water, cozywater): colour that deepens away from
// the coping, two panning ripple layers lighting tight sun glints, a Fresnel sky sheen, moving caustics in the shallows, a foam
// line along the edges and white water running down the weirs. Edge distance comes from a 0.2 m field baked from the flat
// water at load; ripples bend the normal before lighting, so the map's sun, shadows and the cinematic hook all see them.
const WATERS = [];
function greenWater(m, pool = false) {      // pool: the clear blue of a swimming pool, not the waterfront's green
  WATERS.push(m);
  const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, T = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let t = 0; t < n; t += 3) {
    a.fromBufferAttribute(P, I ? I.getX(t) : t); b.fromBufferAttribute(P, I ? I.getX(t + 1) : t + 1); c.fromBufferAttribute(P, I ? I.getX(t + 2) : t + 2);
    const nm = e1.subVectors(b, a).cross(e2.subVectors(c, a)).normalize();
    if (Math.abs(nm.y) < 0.97) continue;                                       // flat water only: the weirs are edges to it
    T.push(a.x, a.z, b.x, b.z, c.x, c.z);
    x0 = Math.min(x0, a.x, b.x, c.x); x1 = Math.max(x1, a.x, b.x, c.x); z0 = Math.min(z0, a.z, b.z, c.z); z1 = Math.max(z1, a.z, b.z, c.z);
  }
  const R = 0.2, M = 1; x0 -= M; z0 -= M; x1 += M; z1 += M;
  const W = Math.ceil((x1 - x0) / R), H = Math.ceil((z1 - z0) / R), D = new Float32Array(W * H);
  for (let t = 0; t < T.length; t += 6) {                                       // rasterise: inside = far, outside = 0
    const [ax, az, bx, bz, cx, cz] = T.slice(t, t + 6), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-9) continue;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / R)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx, cx) - x0) / R));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / R)), j1 = Math.min(H - 1, Math.ceil((Math.max(az, bz, cz) - z0) / R));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * R, z = z0 + (j + 0.5) * R, l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (l1 >= -1e-4 && l2 >= -1e-4 && 1 - l1 - l2 >= -1e-4) D[j * W + i] = 1e6;
    }
  }
  const S2 = Math.SQRT2, pass = (j, i, dj, di, w) => { const jj = j + dj, ii = i + di; if (jj >= 0 && ii >= 0 && jj < H && ii < W) D[j * W + i] = Math.min(D[j * W + i], D[jj * W + ii] + w); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (D[j * W + i]) { pass(j, i, 0, -1, 1); pass(j, i, -1, 0, 1); pass(j, i, -1, -1, S2); pass(j, i, -1, 1, S2); }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) if (D[j * W + i]) { pass(j, i, 0, 1, 1); pass(j, i, 1, 0, 1); pass(j, i, 1, 1, S2); pass(j, i, 1, -1, S2); }
  const px = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) px[k] = Math.round(Math.min(1, D[k] * R / 4) * 255);   // metres to the edge, 0..4 m
  const sdf = new THREE.DataTexture(px, W, H, THREE.RedFormat); sdf.magFilter = sdf.minFilter = THREE.LinearFilter; sdf.unpackAlignment = 1; sdf.needsUpdate = true;
  const U = { uWNear: { value: new THREE.Color(...(pool ? [0.05, 0.40, 0.82] : [0.10, 0.52, 0.55])) }, uWFar: { value: new THREE.Color(...(pool ? [0.015, 0.20, 0.60] : [0.012, 0.16, 0.24])) }, uWTime: { value: 0 }, uWSdf: { value: sdf }, uWBox: { value: new THREE.Vector4(x0, z0, W * R, H * R) } };
  const mat = new THREE.MeshPhongMaterial({ color: 0x0e6f8c, specular: 0x5c6e74, shininess: 420, side: THREE.DoubleSide });
  addHook(mat, 'water', sh => {
    Object.assign(sh.uniforms, U, { uWNk: NU.uNk, uWLit: NU.uLit, uWUnder: NU.uWUnder, uWLo: NU.uNSkyLo, uWHi: NU.uNSkyHi });
    sh.vertexShader = 'varying vec3 vWL, vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWL = position; vWN = normal;');
    sh.fragmentShader = `uniform float uWTime, uWNk, uWLit, uWUnder; uniform vec3 uWLo, uWHi, uWNear, uWFar; uniform sampler2D uWSdf; uniform vec4 uWBox; varying vec3 vWL, vWN;
      float wH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wN(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
        return mix(mix(wH(i), wH(i + vec2(1, 0)), u.x), mix(wH(i + vec2(0, 1)), wH(i + vec2(1, 1)), u.x), u.y); }
      float wRip(vec2 p) {                                    // two ripple layers panning across each other
        float t = uWTime;
        return wN(p * 1.6 + vec2(t * 0.35, t * 0.12)) * 0.6 + wN(mat2(0.8, -0.6, 0.6, 0.8) * p * 3.1 - vec2(t * 0.22, -t * 0.4)) * 0.3
             + wN(p * 7.0 + vec2(-t * 0.5, t * 0.6)) * 0.1; }
      float wCell(vec2 p, float t) {                          // animated cells: distance to the nearest edge between them
        vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(wH(i + g), wH(i + g + 17.0));
          o = 0.5 + 0.45 * sin(t + 6.2831 * o); float d = length(g + o - f);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        return d2 - d1; }
      float wCaustic(vec2 p) { float t = uWTime * 0.9;
        float c = min(wCell(p * 0.42, t), wCell(p * 0.6 + 3.7, t * 1.3));
        return pow(1.0 - smoothstep(0.0, 0.12, c), 2.0); }
      float wEdge() { vec2 uv = (vWL.xz - uWBox.xy) / uWBox.zw; return texture2D(uWSdf, uv).r * 4.0; }
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wD = wEdge(); bool wFlat = abs(vWN.y) > 0.97;
        vec3 wShallow = uWNear, wDeep = uWFar;
        vec3 wCol = mix(wShallow, wDeep, smoothstep(0.0, 3.0, wD));
        if (wFlat) {
          wCol += vec3(0.55, 0.75, 0.7) * wCaustic(vWL.xz) * mix(0.3, 0.05, smoothstep(0.0, 3.5, wD));
          float lace = smoothstep(0.55, 0.0, wD) * (0.55 + 0.45 * wN(vWL.xz * 4.0 + uWTime * 0.6));
          wCol = mix(wCol, vec3(0.86, 0.94, 0.95), clamp(lace * 0.9, 0.0, 1.0));
        } else {                                              // a weir: white water streaming down the slope
          vec2 fd = normalize(vWN.xz + 1e-5), ac = vec2(-fd.y, fd.x);
          float s = vWL.y * 5.0 + uWTime * 2.2, across = dot(vWL.xz, ac);
          float st = smoothstep(0.5, 0.95, wN(vec2(across * 3.0, s)) * 0.7 + wN(vec2(across * 9.0, s * 2.3)) * 0.4);
          wCol = mix(vec3(0.07, 0.42, 0.48), vec3(0.85, 0.94, 0.95), st * 0.8);
        }
        diffuseColor.rgb = wCol;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (wFlat) {
          vec2 p = vWL.xz; float e = 0.06, h0 = wRip(p);
          vec3 nW = normalize(vec3(-(wRip(p + vec2(e, 0.0)) - h0) / e * 0.045, 1.0, -(wRip(p + vec2(0.0, e)) - h0) / e * 0.045));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`)
      .replace('#include <opaque_fragment>', `
        { vec3 V = -geometryViewDir; float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, -V), 0.0, 1.0), 5.0);   // ortho-safe
          vec3 Rv = reflect(V, normal), Rw = normalize((vec4(Rv, 0.0) * viewMatrix).xyz);
          vec3 sky = mix(vec3(0.80, 0.88, 0.93), vec3(0.42, 0.62, 0.82), pow(clamp(Rw.y, 0.0, 1.0), 0.6));
          sky = mix(sky, mix(uWLo, uWHi, 0.4), uWNk);
          if (wFlat) outgoingLight += diffuseColor.rgb * vec3(0.42, 0.95, 1.0) * uWLit * uWUnder * (mix(1.5, 0.42, smoothstep(0.0, 3.2, wEdge())) + 0.22 * wCaustic(vWL.xz));   // lamps under the coping
          else outgoingLight += diffuseColor.rgb * vec3(0.8, 0.95, 1.0) * 0.8 * uWLit * uWUnder;      // the weirs, lit from below
          outgoingLight = mix(outgoingLight, sky, wFlat ? clamp(F * 0.85, 0.0, 0.6) : 0.0); }
        #include <opaque_fragment>`);
  });
  m.material = mat; m.receiveShadow = true; m.castShadow = false;
  m.onBeforeRender = () => { U.uWTime.value = performance.now() / 1000; };
}
async function loadGreenSite() {
  try {
    const gltf = await loadGLB('models/campus_green_detailed_foliage.glb'), meshes = [], grp = new THREE.Group();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    const kind = m => m.material.name.replace(/^W_/, '').replace(/\.\d+$/, '');
    // the model's ground: highest and lowest surface on a 1 m grid in its own frame, from its ground meshes' triangles
    const G = { x0: -50, y0: -52, st: 1, C: 186, R: 101 }, N = G.C * G.R;
    const GROUNDS = /^(lawn|bank|soil|mulch|paving|path|slab|plaza|edge|track|granite|ring_stone|granite_grey|wf_stone|wf_bed|wf_shallow|wf_wet|coping|concrete|seat|white|teal|grate|water)$/, v = new THREE.Vector3();
    const rasterGround = (G, re) => {
    G.top = new Float32Array(G.C * G.R).fill(NaN); G.low = new Float32Array(G.C * G.R).fill(NaN);
    for (const m of meshes) {
      if (!re.test(kind(m))) continue;
      const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, W = [];
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld); W.push(v.x, -v.z, v.y); }
      for (let t = 0; t < n; t += 3) {
        const a = (I ? I.getX(t) : t) * 3, b = (I ? I.getX(t + 1) : t + 1) * 3, c = (I ? I.getX(t + 2) : t + 2) * 3;
        const ax = W[a], ay = W[a + 1], bx = W[b], by = W[b + 1], cx = W[c], cy = W[c + 1], d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (Math.abs(d) < 1e-9) continue;
        const c0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - G.x0) / G.st)), c1 = Math.min(G.C - 1, Math.floor((Math.max(ax, bx, cx) - G.x0) / G.st));
        const r0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - G.y0) / G.st)), r1 = Math.min(G.R - 1, Math.floor((Math.max(ay, by, cy) - G.y0) / G.st));
        for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) {
          const x = G.x0 + q * G.st, y = G.y0 + r * G.st, l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
          const z = l1 * W[a + 2] + l2 * W[b + 2] + l3 * W[c + 2], i = r * G.C + q;
          if (!(G.top[i] >= z)) G.top[i] = z;
          if (!(G.low[i] <= z)) G.low[i] = z;
        }
      }
    }
    };
    rasterGround(G, GROUNDS);
    // the model is built level but the map's terrain is not (it falls ~5 m from the green to the waterfront): a smooth
    // quadratic fitted to (terrain - model ground) round the model's outer edge bends it onto the map, so its edges meet
    // the streets instead of floating over them. Added to every vertex and to the ground grid.
    {
      const E = [], s = 0.01;
      for (let r = 0; r < G.R; r++) for (let q = 0; q < G.C; q++) {
        const i = r * G.C + q; if (isNaN(G.top[i])) continue;
        let e = false;
        for (const [dq, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const qq = q + dq, rr = r + dr; if (qq < 0 || rr < 0 || qq >= G.C || rr >= G.R || isNaN(G.top[rr * G.C + qq])) e = true; }
        if (!e) continue;
        const x = G.x0 + q * G.st, y = G.y0 + r * G.st, h = hAt(x + GREEN_AT.x, y + GREEN_AT.y);
        if (!isNaN(h)) E.push([x * s, y * s, h - G.top[i]]);
      }
      const B = (x, y) => [1, x, y, x * x, x * y, y * y], A = Array.from({ length: 6 }, () => new Array(7).fill(0));
      for (const [x, y, d] of E) { const b = B(x, y); for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) A[i][j] += b[i] * b[j]; A[i][6] += b[i] * d; } }
      for (let i = 0; i < 6; i++) A[i][i] += 1e-6;
      for (let c = 0; c < 6; c++) {                                   // Gauss-Jordan
        let p = c; for (let r = c + 1; r < 6; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
        [A[c], A[p]] = [A[p], A[c]];
        for (let r = 0; r < 6; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 7; k++) A[r][k] -= f * A[c][k]; }
      }
      const w = A.map((row, i) => row[6] / row[i]), quad = (x, y) => B(x * s, y * s).reduce((t, b, i) => t + b * w[i], 0);
      // then what the quadratic leaves at the edge, spread inwards by a gaussian (sigma 8 m) that fades away from the edge
      const SG = 8, BIN = 10, bins = new Map(), key = (x, y) => Math.floor(x / BIN) + ',' + Math.floor(y / BIN);
      for (const [xs, ys, d] of E) { const x = xs / s, y = ys / s, k = key(x, y); if (!bins.has(k)) bins.set(k, []); bins.get(k).push([x, y, d - quad(x, y)]); }
      const fit = (x, y) => {
        let sw = 0, sr = 0; const bx = Math.floor(x / BIN), by = Math.floor(y / BIN);
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const L = bins.get((bx + i) + ',' + (by + j)); if (!L) continue;
          for (const [px, py, r] of L) { const wt = Math.exp(-((px - x) ** 2 + (py - y) ** 2) / (2 * SG * SG)); sw += wt; sr += wt * r; } }
        return quad(x, y) + (sw > 0 ? sr / Math.max(sw, 1) : 0);
      };
      greenSite.fit = fit;
      const inv = new THREE.Matrix4();
      for (const m of meshes) {
        const P = m.geometry.attributes.position; inv.copy(m.matrixWorld).invert();
        for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld); v.y += fit(v.x, -v.z); v.applyMatrix4(inv); P.setXYZ(k, v.x, v.y, v.z); }
        P.needsUpdate = true; m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
      }
      for (let r = 0; r < G.R; r++) for (let q = 0; q < G.C; q++) { const i = r * G.C + q, f = fit(G.x0 + q * G.st, G.y0 + r * G.st); G.top[i] += f; G.low[i] += f; }
    }
    // the tree beside SCIS1 grows into its drum: its leaves and branches inside the building's upper floors are left out
    {
      const up = (GEO.scis1?.levels || []).filter(l => /^L[345]$/.test(l.l)).flatMap(l => l.plate || []).map(o => { const f = []; for (let i = 0; i + 1 < o.p.length; i += 2) f.push([o.p[i], o.p[i + 1]]); return f; });
      for (const m of meshes) {
        if (!/^(leaf|bark)/.test(kind(m))) continue;
        const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, keep = [];
        for (let t = 0; t < n; t += 3) {
          let x = 0, y = 0; const q = [0, 1, 2].map(k => I ? I.getX(t + k) : t + k);
          for (const k of q) { v.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld); x += v.x / 3; y -= v.z / 3; }
          if (!up.some(f => inPoly(x + GREEN_AT.x, y + GREEN_AT.y, f))) keep.push(...q);
        }
        if (keep.length < n) m.geometry.setIndex(keep);
      }
    }
    // the lowest ground within 5 m of each cell (the edge wall's foot)
    const lowD = new Float32Array(N).fill(NaN), tmp = new Float32Array(N).fill(NaN), K = 5;
    const mn = (a, b) => isNaN(a) ? b : isNaN(b) ? a : Math.min(a, b);
    for (let r = 0; r < G.R; r++) for (let q = 0; q < G.C; q++) { let m = NaN; for (let k = -K; k <= K; k++) if (q + k >= 0 && q + k < G.C) m = mn(m, G.low[r * G.C + q + k]); tmp[r * G.C + q] = m; }
    for (let r = 0; r < G.R; r++) for (let q = 0; q < G.C; q++) { let m = NaN; for (let k = -K; k <= K; k++) if (r + k >= 0 && r + k < G.R) m = mn(m, tmp[(r + k) * G.C + q]); lowD[r * G.C + q] = m; }
    const at = (A, x, y) => { const q = Math.round((x - GREEN_AT.x - G.x0) / G.st), r = Math.round((y - GREEN_AT.y - G.y0) / G.st); return q < 0 || r < 0 || q >= G.C || r >= G.R ? NaN : A[r * G.C + q]; };
    // height: the lawn's edge onto the map's terrain (median step round the green, 0.8 m in from its edge)
    const n = GREEN.length, cxm = GREEN.reduce((s, p) => s + p[0], 0) / n, cym = GREEN.reduce((s, p) => s + p[1], 0) / n, dz = [];
    const inset = (x, y, k) => { const L = Math.hypot(cxm - x, cym - y) || 1; return [x + (cxm - x) / L * k, y + (cym - y) / L * k]; };
    for (let i = 0; i < n; i++) {
      const [ax, ay] = GREEN[i], [bx, by] = GREEN[(i + 1) % n], L = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.ceil(L / 2));
      for (let s = 0; s < k; s++) { const [x, y] = inset(ax + (bx - ax) * s / k, ay + (by - ay) * s / k, 0.8), t = at(G.top, x, y); if (!isNaN(t)) dz.push(hAt(x, y) - t); }
    }
    dz.sort((a, b) => a - b);
    // the terrain fit above already sets the height; only a hair's lift so the edges sit on, not in, the ground
    const Y = greenSite.fit ? 0.05 : dz.length ? dz[dz.length >> 1] : 0;
    greenSite.G = G; greenSite.y = Y;
    // materials: the web ones, then the map's lawn stripes, tree and path colours
    const xs = GREEN.map(p => p[0]), ys = GREEN.map(p => p[1]), mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
    let sxx = 0, syy = 0, sxy = 0; GREEN.forEach(([x, y]) => { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); });
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), cu = Math.cos(th), su = Math.sin(th);
    const LEAF = { leaf_mid: [0.28, 0.40, 0.34], leaf_dark: [0.29, 0.40, 0.28], leaf_light: [0.27, 0.40, 0.40] }, leafMat = {};
    for (const m of meshes) {
      const k = m.userData.kind = kind(m);
      webMaterial(m); m.userData.noEdge = true;
      if ((k === 'lawn' || k === 'bank') && M.lawn) {
        const P = m.geometry.attributes.position, uv = new Float32Array(P.count * 2);
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); uv[i * 2] = v.x / 16; uv[i * 2 + 1] = -v.z / 16; }
        m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); m.castShadow = false;
        if (!M.lawnG) {                                              // plain turf: soft patches of lighter and darker green, no mowing stripes or dots
          const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
          const h = (i, j, s) => { const q = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); };
          const noise = (x, y, f, s) => { const X = x / n * f, Y = y / n * f, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b), k = (p, q) => h(p % f, q % f, s);
            return (k(i, j) * (1 - u) + k(i + 1, j) * u) * (1 - w) + (k(i, j + 1) * (1 - u) + k(i + 1, j + 1) * u) * w; };   // wraps, so the tile has no seam
          for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const t = noise(x, y, 4, 1) * 0.5 + noise(x, y, 9, 2) * 0.3 + noise(x, y, 40, 3) * 0.2, k = (y * n + x) * 4;
            im.data[k] = 118 + 22 * t; im.data[k + 1] = 168 + 20 * t; im.data[k + 2] = 86 + 14 * t; im.data[k + 3] = 255;
          }
          g.putImageData(im, 0, 0);
          const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
          M.lawnG = M.lawn.clone(); M.lawnG.map = t; M.lawnG.polygonOffset = false;   // no depth offset: the paths and steps lie just above it
        }
        m.material = M.lawnG;
      } else if ((LEAF[k] || k === 'bark') && m.geometry.attributes.color) {      // the foliage kit (tools/foliage_models.py): the map trees' look, but it stays when they fade out
        m.material = M.greenTree ||= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); M.greenTree.color = treeMat.color; Object.assign(M.greenTree.userData, { dim: treeMat.userData.dim, reach: treeMat.userData.reach });
      } else if (LEAF[k]) {
        m.material = leafMat[k] ||= new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(...LEAF[k]), flatShading: true });
      } else if (k === 'bark') m.material = trunkMat;
      else if (k === 'path') {                                       // two-tone checker pavers, 0.45 m, along the path's chord
        const P = m.geometry.attributes.position, uv = new Float32Array(P.count * 2), c = Math.cos(-55 * Math.PI / 180), s = Math.sin(-55 * Math.PI / 180);
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); uv[i * 2] = (v.x * c - v.z * s) / 0.9; uv[i * 2 + 1] = (-v.z * c - v.x * s) / 0.9; }
        m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        if (!M.checkG) {
          const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
          g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#c9c0ae'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
          const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; M.checkG = t;
        }
        m.material.map = M.checkG; m.material.color.set(0xffffff); m.material.needsUpdate = true;
      }
      else if (k === 'plaza') {                                      // LKS courtyard: small pale grey pavers with a few beige ones, square to the pools
        const P = m.geometry.attributes.position, uv = new Float32Array(P.count * 2), F = WF_FRAME;
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); const x = v.x - F.x, y = -v.z - F.y; uv[i * 2] = (x * F.ux + y * F.uy) / 4; uv[i * 2 + 1] = (-x * F.uy + y * F.ux) / 4; }
        m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        if (!M.plazaG) {                                              // 10 x 10 pavers of 0.4 m
          const c = document.createElement('canvas'); c.width = c.height = 320; const g = c.getContext('2d'), grey = ['#cfccc4', '#c8c5bd', '#d4d1c9', '#c3c1ba'];
          for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) { const h = (i * 7 + j * 13 + i * j * 3) % 17; g.fillStyle = h === 0 || h === 5 ? '#e2d7bd' : grey[h % 4]; g.fillRect(i * 32, j * 32, 32, 32); }
          g.fillStyle = '#b0ada5'; for (let k = 0; k < 320; k += 32) { g.fillRect(k, 0, 1.5, 320); g.fillRect(0, k, 320, 1.5); }
          const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; M.plazaG = t;
        }
        m.material.map = M.plazaG; m.material.color.set(0xffffff); m.material.needsUpdate = true;
      }
      else if (k === 'water') { greenWater(m); m.material.specular.set(0x080a0b); }   // same water as Admin's pool; a sheet this size would glare white at the sun's angle
      else if (GREEN_TONE[k]) { m.material.color.set(GREEN_TONE[k]); groundShade(m.material, 0.22); }
      else if (k === 'paving' || k === 'slab') {                                     // light granite pavers, 1.2 m joints, in metres
        const P = m.geometry.attributes.position, uv = new Float32Array(P.count * 2);
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); uv[i * 2] = v.x; uv[i * 2 + 1] = -v.z; }
        m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        if (!M.paveG) {                                              // 2 x 2 pavers of 1.2 m per tile, toned, with clear joints
          const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
          const tones = ['#ddd6c7', '#d3ccbc', '#e4ddcf', '#d8d1c1'];
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = tones[i * 2 + j]; g.fillRect(i * 64, j * 64, 64, 64); }
          g.fillStyle = '#b3ab9b'; for (let k = 0; k < 128; k += 64) { g.fillRect(k, 0, 2.5, 128); g.fillRect(0, k, 128, 2.5); }
          const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 2.4, 1 / 2.4);
          t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; M.paveG = t;
        }
        m.material.map = M.paveG; m.material.color.set(0xffffff); m.material.needsUpdate = true;
      }
      grp.add(m);
    }
    grp.position.set(GREEN_AT.x, Y, -GREEN_AT.y);
    grp.visible = false; scene.add(grp); extraGroups.push(grp);
    // The map's ground is a 4 m grid, so pressing its corners under the model dipped whole 4 m cells that never matched the
    // waterfront's outline: the sunken ground showed past its edges and through the gaps. Instead the 4 m cells under the
    // model are cut out of the map ground (only while the model is shown) and a 0.5 m patch fills them. The patch lies on the
    // map ground's own triangles, so it meets the cells round it exactly; only where the model covers it does it drop: just
    // under the model's surface along the model's edges, 0.25 m under its lowest surface within 1 m inside.
    {
      const F = { x0: -50, y0: -52, st: 0.5, C: 371, R: 201 }, NF = F.C * F.R;
      rasterGround(F, /^(?!leaf|bark|lamp|glass|rail|steel|frame)/);         // anything that floors the model covers the ground
      const fl = new Float32Array(NF).fill(NaN), ft = new Float32Array(NF).fill(NaN), K2 = 2;
      for (let r = 0; r < F.R; r++) for (let q = 0; q < F.C; q++) { let m = NaN; for (let k = -K2; k <= K2; k++) if (q + k >= 0 && q + k < F.C) m = mn(m, F.low[r * F.C + q + k]); ft[r * F.C + q] = m; }
      for (let r = 0; r < F.R; r++) for (let q = 0; q < F.C; q++) { let m = NaN; for (let k = -K2; k <= K2; k++) if (r + k >= 0 && r + k < F.R) m = mn(m, ft[(r + k) * F.C + q]); fl[r * F.C + q] = m; }
      const fi = (x, y) => { const q = Math.round((x - GREEN_AT.x - F.x0) / F.st), r = Math.round((y - GREEN_AT.y - F.y0) / F.st); return q < 0 || r < 0 || q >= F.C || r >= F.R ? -1 : r * F.C + q; };
      const cov = i => i >= 0 && !isNaN(F.top[i]);
      const { cols: GC, rows: GRw, x0: gx0, y0: gy0, cell } = GR, gp = ground.geometry.attributes.position;
      // the 4 m cells the model touches, grown by one so the patch's rim is plain map ground
      const mark = new Uint8Array(GC * GRw);
      for (let r = 0; r < F.R; r++) for (let q = 0; q < F.C; q++) {
        if (isNaN(F.top[r * F.C + q])) continue;
        const c = Math.floor((GREEN_AT.x + F.x0 + q * F.st - gx0) / cell), rr = Math.floor((GREEN_AT.y + F.y0 + r * F.st - gy0) / cell);
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const a = rr + dr, b = c + dc; if (a >= 0 && b >= 0 && a < GRw - 1 && b < GC - 1) mark[a * GC + b] = 1; }
      }
      if (FINE) for (let r = FINE.r0; r < FINE.r1; r++) for (let c = FINE.c0; c < FINE.c1; c++) mark[r * GC + c] = 0;   // Law's fine ground has its own
      // the map ground's surface, triangle for triangle (a b d / b e d per cell), with whatever presses it already has
      const terrain = (x, y) => {
        const fx = (x - gx0) / cell, fy = (y - gy0) / cell, c = Math.min(GC - 2, Math.floor(fx)), r = Math.min(GRw - 2, Math.floor(fy)), u = fx - c, w = fy - r, i = r * GC + c;
        const za = gp.getY(i), zb = gp.getY(i + 1), zd = gp.getY(i + GC), ze = gp.getY(i + GC + 1);
        return u + w <= 1 ? za + (zb - za) * u + (zd - za) * w : ze + (zd - ze) * (1 - u) + (zb - ze) * (1 - w);
      };
      const full = ground.geometry.index, cutIdx = [];
      for (let t = 0; t < full.count; t += 3) {
        let sx = 0, sy = 0; for (let k = 0; k < 3; k++) { const j = full.getX(t + k); sx += gp.getX(j); sy -= gp.getZ(j); }
        const c = Math.floor((sx / 3 - gx0) / cell), r = Math.floor((sy / 3 - gy0) / cell);
        if (!mark[r * GC + c]) cutIdx.push(full.getX(t), full.getX(t + 1), full.getX(t + 2));
      }
      // the patch: a 0.5 m grid over the marked cells
      const S = Math.round(cell / F.st), [tx0, ty0, tx1, ty1] = GR.tex;
      let c0 = Infinity, c1 = -1, r0 = Infinity, r1 = -1;
      for (let r = 0; r < GRw - 1; r++) for (let c = 0; c < GC - 1; c++) if (mark[r * GC + c]) { c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
      const PC = (c1 - c0 + 1) * S + 1, PR = (r1 - r0 + 1) * S + 1, pp = new Float32Array(PC * PR * 3), pu = new Float32Array(PC * PR * 2), pi = [];
      for (let r = 0; r < PR; r++) for (let q = 0; q < PC; q++) {
        const x = gx0 + c0 * cell + q * F.st, y = gy0 + r0 * cell + r * F.st, k = r * PC + q, i = fi(x, y);
        let z = terrain(x, y);
        if (cov(i)) {
          const gq = i % F.C, gr = (i - gq) / F.C;
          let edge = false;
          for (let dr = -1; dr <= 1 && !edge; dr++) for (let dq = -1; dq <= 1; dq++) { const a = gr + dr, b = gq + dq; if (a < 0 || b < 0 || a >= F.R || b >= F.C || isNaN(F.top[a * F.C + b])) { edge = true; break; } }
          z = Math.min(z, edge ? Y + F.low[i] - 0.05 : Y + fl[i] - 0.25);
        } else if (i >= 0) {                                         // just outside: tuck under the model's rim, no saw-tooth
          const gq = i % F.C, gr = (i - gq) / F.C; let lo = NaN;
          for (let dr = -1; dr <= 1; dr++) for (let dq = -1; dq <= 1; dq++) { const a = gr + dr, b = gq + dq; if (a >= 0 && b >= 0 && a < F.R && b < F.C) lo = mn(lo, F.low[a * F.C + b]); }
          if (!isNaN(lo)) z = Math.min(z, Y + lo - 0.05);
        }
        pp.set([x, z, -y], k * 3); pu.set([(x - tx0) / (tx1 - tx0), (y - ty0) / (ty1 - ty0)], k * 2);
        if (r < PR - 1 && q < PC - 1 && mark[(r0 + Math.floor(r / S)) * GC + c0 + Math.floor(q / S)]) pi.push(k, k + 1, k + PC, k + 1, k + PC + 1, k + PC);
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('uv', new THREE.BufferAttribute(pu, 2)); pg.setIndex(pi); pg.computeVertexNormals();
      const patch = new THREE.Mesh(pg, M.ground); patch.receiveShadow = true; patch.visible = false; scene.add(patch);
      greenSite.cut = { full, cut: new THREE.BufferAttribute(new Uint32Array(cutIdx), 1), patch };
    }
    // granite edge wall round the lawn, from the (pressed) ground up to the lawn's edge, with a light coping
    const wp = [], cp = [];
    const out = (x, y) => { const L = Math.hypot(x - cxm, y - cym) || 1; return [x + (x - cxm) / L * 0.06, y + (y - cym) / L * 0.06]; };
    const zTop = (x, y) => { const [ix, iy] = inset(x, y, 0.4), t = at(G.top, ix, iy); return isNaN(t) ? NaN : Y + t; };
    const zBot = (x, y, top) => { const l = at(lowD, x, y); return Math.min(hAt(x, y), isNaN(l) ? Infinity : Y + l - 0.25, top) - 0.3; };
    for (let i = 0; i < n; i++) {
      const [ax, ay] = GREEN[i], [bx, by] = GREEN[(i + 1) % n], L = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.ceil(L / 1.5));
      for (let s = 0; s < k; s++) {
        const p0 = out(ax + (bx - ax) * s / k, ay + (by - ay) * s / k), p1 = out(ax + (bx - ax) * (s + 1) / k, ay + (by - ay) * (s + 1) / k);
        const t0 = zTop(...p0), t1 = zTop(...p1);
        if (isNaN(t0) || isNaN(t1)) continue;
        const b0 = zBot(...p0, t0), b1 = zBot(...p1, t1);
        wp.push(p0[0], b0, -p0[1], p1[0], b1, -p1[1], p1[0], t1, -p1[1], p0[0], b0, -p0[1], p1[0], t1, -p1[1], p0[0], t0, -p0[1]);
        cp.push(p0[0], t0 + 0.01, -p0[1], p1[0], t1 + 0.01, -p1[1]);
      }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.computeVertexNormals();
    const wall = new THREE.Group(), wm = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ color: 0xcfcac0, side: THREE.DoubleSide }));
    wm.castShadow = wm.receiveShadow = true; wall.add(wm, lines(cp, new THREE.LineBasicMaterial({ color: 0xf3f0e8 })));
    wall.visible = false; scene.add(wall); extraGroups.push(wall);
    night.green(meshes, m => m.userData.kind, GREEN_AT, Y, WF_FRAME);
    await warmFirst(grp);
    greenSite.grp = grp; greenSite.wall = wall; _sink = null;
    showGreenSite();
  } catch (e) { console.warn('The detailed Campus Green did not load; showing the original.', e); }
}
// a map tree shows unless a building is open (the trees fade out) or it stands on the old green while the detailed one is shown
const treeShows = tr => washU.value < 1 && !(greenSite.on && greenOrig.includes(tr));
function showGreenSite() {
  const on = !!(greenSite.grp && SET.soeNew), was = greenSite.on;
  // the edge wall followed the map's own green outline; the model is now fitted to the terrain and ends at the track, so it stays off
  if (greenSite.grp) { greenSite.grp.visible = on; greenSite.wall.visible = false; }
  greenSite.on = on;
  for (const o of greenOrig) o.visible = TREES.includes(o) ? treeShows(o) : !on;
  const P = greenSite.cut;                     // the map ground's cells under the model swapped for the fine patch
  if (P && was !== on) { ground.geometry.setIndex(on ? P.cut : P.full); P.patch.visible = on; }
  if (greenTreeSwap) {
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const [mesh, i, m] of greenTreeSwap.hide) { mesh.setMatrixAt(i, on ? z : m); mesh.instanceMatrix.needsUpdate = true; }
  }
  renderer.shadowMap.needsUpdate = true;
}
arriving.push(loadGreenSite());
// The plain-coloured parts of a building (no picture on them, not glass) become one mesh: one thing to draw instead of ten or
// more, for the picture and again for the shadows. Each vertex keeps the number of its part (night.js, joinHook)
const isRoad = m => /^asphalt/.test(m.userData.matName);
function joinParts(bid, meshes) {
  const parts = [], keys = new Map(), take = [];
  for (const m of meshes) {
    const mt = m.material, name = m.userData.matName; m.updateMatrix();
    if (!mt.isMeshLambertMaterial || mt.map || mt.transparent || /glass|skylight|water|site_grass/.test(name) || !m.geometry.index || !m.castShadow || !m.matrix.equals(_id)) continue;
    const shade = HOOKS.get(mt)?.some(h => h.name.startsWith('shade')) ? 0.22 : 0, key = [name, mt.color.r, mt.color.g, mt.color.b].join();
    if (!keys.has(key)) { if (parts.length === PARTS_MAX) continue; keys.set(key, parts.length); parts.push({ name, colour: mt.color, shade }); }
    take.push([m, keys.get(key)]);
  }
  if (take.length < 2) return meshes;
  take.sort(([a], [b]) => isRoad(a) - isRoad(b));           // the driveway last, so the hover highlight can stop before it (outlineOf)
  const nv = take.reduce((n, [m]) => n + m.geometry.attributes.position.count, 0), ni = take.reduce((n, [m]) => n + m.geometry.index.count, 0);
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), A = new Float32Array(nv), T = new Uint8Array(nv * 3).fill(255), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni); let v = 0, k = 0;
  for (const [m, part] of take) {
    const g = m.geometry, c = g.attributes.position.count; P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); A.fill(part, v, v + c);
    if (m.material.vertexColors) { const col = g.attributes.color; for (let i = 0; i < c; i++) { T[(v + i) * 3] = Math.round(col.getX(i) * 255); T[(v + i) * 3 + 1] = Math.round(col.getY(i) * 255); T[(v + i) * 3 + 2] = Math.round(col.getZ(i) * 255); } }
    for (const i of g.index.array) I[k++] = i + v; v += c;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(A, 1)); g.setAttribute('aTint', new THREE.BufferAttribute(T, 3, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const one = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })); one.castShadow = one.receiveShadow = true; one.userData.matName = 'joined';
  one.userData.solid = take.reduce((n, [m]) => n + (isRoad(m) ? 0 : m.geometry.index.count), 0);
  one.material.userData.parts = parts.map(p => p.name); night.joined(bid, one.material, parts, shadeU);
  const gone = new Set(take.map(([m]) => m)); return [one, ...meshes.filter(m => !gone.has(m))];
}
const _id = new THREE.Matrix4();
// two sets of each: the usual one, and with High detail on the finer copy (tools/hd_models.py), each fetched when first wanted.
// D.detail is the one in use; a finer copy that does not load leaves the usual one in its place
const modelSet = D => SET.hd && !D.noHd ? 'hd' : 'std';
async function loadDetailed(bid) {
  const D = DETAILED[bid], set = modelSet(D), fine = set === 'hd'; let again = false;
  if (D.loading) return;
  D.loading = true;
  try {
    const gltf = await loadGLB(fine ? D.url.replace('_foliage', '_hd') : D.url);
    const parts = [], grp = new THREE.Group();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if (o.isMesh) parts.push(o); });
    for (const m of parts) {                    // already in map coordinates: only the materials change
      m.userData.matName = m.material.name.replace(/^W_/, '').replace(/\.\d+$/, ''); webMaterial(m, fine);
      if (bid === 'admin' && m.userData.matName === 'water') greenWater(m, true);    // Admin's pool: the waterfront's water, in blue
    }
    const meshes = joinParts(bid, parts);
    for (const m of meshes) { m.userData.bid = bid; grp.add(m); if (m.userData.matName !== 'joined') night.building(bid, m, m.userData.matName); }
    grp.position.copy(D.shift);
    grp.rotation.y = D.rot || 0;
    grp.visible = false; scene.add(grp); if (!D.lamps) { D.lamps = true; night.overlays(bid, parts, m => m.userData.matName); }
    grp.updateMatrixWorld(true); const box = new THREE.Box3(), part = new THREE.Box3();         // measured part by part, joined or not: the views and labels are placed by it
    for (const m of parts) { m.geometry.computeBoundingBox(); box.union(part.copy(m.geometry.boundingBox).applyMatrix4(grp.matrixWorld)); }
    await warmFirst(grp);
    (D.sets ||= {})[set] = { groups: [grp], picks: meshes, info: { box, top: box.max.y, base: (D.orig?.info || bInfo[bid]).base } };
    D.loading = false; useDetailed(bid);
  } catch (e) {
    console.warn(`Detailed ${bid} model did not load; showing the ${fine ? 'usual one' : 'original'}.`, e); if (fine) D.noHd = again = true;
  }
  D.loading = false; if (again) await loadDetailed(bid);
}
function useDetailed(bid) {
  if (!bid) { for (const k in DETAILED) useDetailed(k); if (_detailsReady) showGreenSite(); return; }
  const D = DETAILED[bid];
  if (!bInfo[bid] && !D.orig) return;
  const want = SET.soeNew ? 'detail' : 'orig';
  D.orig ||= { groups: shells[bid] || [], picks: pickables.filter(m => m.userData.bid === bid), info: bInfo[bid] };
  if (want === 'detail') {
    if (!D.sets?.[modelSet(D)]) { const p = loadDetailed(bid); arriving.push(p); hdMode.models.push(p); return; }      // (what is there now stays until it has come)
    D.detail = D.sets[modelSet(D)];
  }
  const use = D[want], from = D.now || D.orig; if (use === from) return;
  // drop whatever was built from the model on screen: its cut, hover outline and fade list
  const c = CUTS[bid];
  if (c && c.on) { cutShell(bid, false); c.on = false; }
  if (cutBid === bid) cutBid = null;
  hoverBuilding(null);
  if (outlines[bid]) { scene.remove(outlines[bid]); delete outlines[bid]; }
  if (hoverShown === bid) { hoverShown = null; HOV.value = 0; washMat.opacity = 0; }
  for (const g of from.groups) g.visible = false;
  D.shown = want; D.now = use;
  pitU.value = DETAILED.scis1.shown === 'detail' ? 1 : 0;
  pitLksU.value = DETAILED.lks.shown === 'detail' ? 1 : 0;
  shells[bid] = use.groups; bInfo[bid] = use.info;
  for (let i = pickables.length - 1; i >= 0; i--) if (pickables[i].userData.bid === bid) pickables.splice(i, 1);
  pickables.push(...use.picks);
  for (const g of use.groups) g.visible = true;
  for (const g of COVERED[bid] || []) g.visible = want !== 'detail';
  // the plain end of the Innovation Bridge fills in only while Law's own model, which has the real one, is not shown
  if (lawGround) lawGround.press(undefined, DETAILED.law.shown !== 'detail');
  showLawHill();
  lawLink.visible = DETAILED.soss.shown !== 'detail';
  for (const g of SHOWN_WITH.conx || []) g.visible = DETAILED.conx.shown === 'detail' && DETAILED.law.shown !== 'detail';
  _sink = null;
  showBuilding(); buildLabels();
  renderer.shadowMap.needsUpdate = true;
}

// sun: the time of day, 0 = 7 am .. 1 = 7 am the next day. (Up to v 2 the scale ended at 7 pm: saved times are halved once.)
const DEFAULTS = { soeNew: true, names: true, compass: true, nb: 0.45, sun: 0.4, explode: true, see: true, cine: true, cineT: 'afternoon', fx: true, dofAmt: 0.1, hd: true, life: true, v: 5 };      // fx: haze, shading at the foot of walls and the blurred edges, in one
const saved = JSON.parse(localStorage.getItem('smu.settings') || '{}');
if (!(saved.v >= 2)) delete saved.explode;      // saved while exploded floors were off by default: take the new default once, later choices stick
if (!(saved.v >= 3) && saved.sun != null) saved.sun /= 2;
if (!(saved.v >= 4) && saved.v) saved.fx = [saved.haze !== false, saved.shade !== false, !!saved.dof].filter(Boolean).length > 1;      // three switches before: as most of them were
for (const k of ['haze', 'shade', 'dof']) delete saved[k];
if (!(saved.v >= 5)) { delete saved.hd; delete saved.cine; delete saved.dofAmt; }      // high detail, the cinematic picture and a light edge blur became the usual ones: take them once, later choices stick
const SET = Object.assign({}, DEFAULTS, saved, { v: 5 });
// high detail and the cinematic picture come in after the base map (the loading screen, near the end). pending: those that are chosen
// but not on the screen, because they are still coming or because the map was opened without them: they stay chosen for the next visit
let pending = null; if (window.LOADER?.up) { pending = LOADER.want; SET.hd = SET.cine = false; }
const keepSettings = () => localStorage.setItem('smu.settings', JSON.stringify({ ...SET, ...pending }));
// cinematic mode has four times of day, each with its own light, instead of the slider (7 am is 0, a day is 1)
const CINE_TIMES = { morning: 1.5 / 24, afternoon: 9.5 / 24, golden: 11.2 / 24, night: 14 / 24 };      // 8:30 am, 4:30 pm, 6:12 pm, 9 pm
if (!CINE_TIMES[SET.cineT]) SET.cineT = DEFAULTS.cineT;
const timeNow = () => SET.cine ? CINE_TIMES[SET.cineT] : SET.sun;
const HAZE = new THREE.Fog(0xdce7ef, 3200, 4250);
const DAY = { sky: new THREE.Color(0xdce7ef), hemi: new THREE.Color(0xdde9ff), ground: new THREE.Color(0xc8b391), sun: new THREE.Color(), amb: 0.2 }, LOW_SUN = new THREE.Color(0xffc98e);
function placeSun(t = timeNow()) {
  sunDue = false; touch();
  // by day the sun rises in the east, stands high at noon, sets in the west; low sun is warmer. After dusk night.js takes over
  const hour = 7 + 24 * t, d = hour < 24 ? (hour - 7) / 12 : (hour - 31) / 12;           // d: 0 = 7 am .. 1 = 7 pm, a little beyond at both ends
  const el = 10 + 62 * Math.sin(Math.PI * Math.max(-0.1, Math.min(1.1, d))), warm = 1 - Math.max(0, Math.min(1, (el - 10) / 50));
  DAY.sun.set(0xfff6ea).lerp(LOW_SUN, warm * 0.85);
  Object.assign(DAY, { sunI: 2.5 + 0.5 * warm, hemiI: 1.4 - 0.45 * warm, exposure: 1.06 + 0.08 * warm, el, az: 90 + 180 * d });     // low sun: a brighter key, a dimmer sky, so the shadows read
  const L = night.setHour(hour, DAY), a = THREE.MathUtils.degToRad(L.az), e = THREE.MathUtils.degToRad(L.el);
  const dark = L.dusk > 0.35; if (SET.cine && !dark) night.off();
  sun.color.copy(L.sun); sun.intensity = L.sunI;
  hemi.intensity = L.hemiI; hemi.color.copy(L.hemi); hemi.groundColor.copy(L.ground); renderer.toneMappingExposure = L.exposure;
  HAZE.color.copy(SET.cine && !dark ? DAY.sky : L.sky);
  if (!SET.cine) { amb.intensity = L.amb; renderer.setClearColor(L.sky); }
  document.body.classList.toggle('night', dark);
  sun.target.position.set(CENTER.x, 0, -CENTER.y);
  sun.position.set(CENTER.x + 1500 * Math.cos(e) * Math.sin(a), 1500 * Math.sin(e), -CENTER.y - 1500 * Math.cos(e) * Math.cos(a));
  if (SET.cine) cine.setTime(t, dark ? L : null);   // cinematic: the real sun for this time, lit through the atmosphere, or the moon (last: it moves the sun)
  hd?.light(dark, L.sky);
  renderer.shadowMap.needsUpdate = true;
}
const SUN_N = 288;                                  // the slider's steps: 5 minutes each
let sunDue = false;
const clock = t => { const m = Math.round((7 + 24 * t) * 12) * 5, h = Math.floor(m / 60) % 24; return `${(h + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
/* haze, shading at the foot of walls and the blurred edges: one switch. Haze is part of every material's shader, so the first
   time each way (in the plain and in the cinematic picture) they are all built again: behind the loading screen, in the background */
const fx = { on: null, busy: false, seen: new Set() };
function useFx() {
  const key = `${SET.cine}|${SET.fx}`, on = SET.fx; if (fx.on === on && fx.seen.has(key)) return;
  const title = fx.on === on ? 'Cinematic mode' : 'Haze, shading and blur', known = fx.on === null || LOADER?.up || fx.seen.has(key);
  const put = () => { fx.on = on; fx.seen.add(key); scene.fog = on ? HAZE : null; shadeU.value = on ? 1 : 0; touch(); };
  if (known || !LOADER) { put(); return; }
  LOADER.show(title, on ? 'Preparing haze, shading and blur' : 'Preparing the plain picture', true);
  (async () => {
    await new Promise(r => setTimeout(r, 80));                 // let that be painted
    fx.busy = true; put();                                     // the last picture stays until the new shaders are there
    const objs = [], progs = []; scene.traverseVisible(o => { if (o.isMesh || o.isLine || o.isPoints) objs.push(o); });
    progs.push(...warmCompile(objs));
    for (const t = performance.now(); !progs.every(q => q.isReady()) && performance.now() - t < 8000;) { renderer.getContext().getError(); await new Promise(r => setTimeout(r, 16)); }      // getError: a round trip to the graphics process; while nothing is drawn, the last few are never reported ready without it
    fx.busy = false; touch();
    for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r));
  })().catch(e => console.warn(e)).finally(() => { fx.busy = false; touch(); LOADER.hide(); });
}
// High detail. Each material's shader is built again the first time: in the background, behind the loading screen
function useHd() {
  if (!SET.hd) { if (hd?.on) { hd.enable(false); placeSun(); } return; }
  if (hd) { if (!hd.on) { hd.enable(true); placeSun(); } return; }
  if (hdMode.loading) return;
  const first = LOADER?.first && LOADER.up, own = !first && LOADER && !LOADER.up, say = (t, p) => { if (first && LOADER.up && LOADER.first && LOADER.stage === 'hd') { LOADER.busy = true; LOADER.say(t, p); } }; if (own) LOADER.show('High detail', 'Downloading textures and models', true);
  hdMode.loading = (async () => {
    await fresh('hd_blocks.js').catch(() => {}); delete window.FRESH['hd_blocks.js'];      // (hd.js imports it: never an old copy)
    const m = await mine('hd.js');
    const h = await m.createHD({ renderer, scene, camera, controls, addHook, get: async u => { const d = await fresh(u); delete window.FRESH[u]; return d; }, DETAILED, CAMPUS, GR, FINE, SET, M, sun, hemi, amb, shells, hAt, touch, state, ctxGroups, treeMat, reduced, washOut, washU, greenSite, closest: z => { MAX_ZOOM = controls.maxZoom = z; }, redraw: () => { dirty ||= 1; }, cine, film: () => SET.cine && !!cine.real?.isReady() });
    await Promise.allSettled(arriving.length ? [...arriving] : []);
    if (own) LOADER.say('Preparing the surfaces', null);
    await new Promise(r => setTimeout(r, 80));
    say('Preparing the high detail map', 0.75);
    fx.busy = true;                                            // the last picture stays until the new shaders are there
    hd = h; hd.enable(SET.hd); placeSun();
    {
      const objs = []; scene.traverseVisible(o => { if (o.isMesh || o.isLine || o.isPoints) objs.push(o); });
      const progs = warmCompile(objs);
      for (const t = performance.now(); !progs.every(q => q.isReady()) && performance.now() - t < 15000;) { say('Preparing the high detail map', 0.8 + 0.2 * progs.filter(q => q.isReady()).length / progs.length); renderer.getContext().getError(); await new Promise(r => setTimeout(r, 16)); }
    }
    fx.busy = false; touch(); for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r));
  })().catch(e => { console.warn('High detail did not load.', e); hdMode.loading = null; SET.hd = false; $('#settings').hd.checked = false; $('#lifeRow').hidden = true; useDetailed(); }).finally(() => { fx.busy = false; touch(); if (own) LOADER.hide(); });
}
function applySettings(save = true) {
  touch();
  showNames = SET.names;
  for (const g of ctxGroups) { g.scale.y = SET.nb; g.position.y = g.userData.b0 * (1 - SET.nb); }
  placeSun();
  const f = $('#settings');
  $('#compass').hidden = !SET.compass; f.compass.checked = SET.compass;
  f.names.checked = SET.names; f.explode.checked = SET.explode; f.see.checked = SET.see; f.soeNew.checked = SET.soeNew; f.cine.checked = SET.cine; f.fx.checked = SET.fx; f.hd.checked = SET.hd; f.life.checked = SET.life; $('#lifeRow').hidden = !SET.hd; f.cineT.value = SET.cineT;
  $('#sunRow').hidden = SET.cine; $('#cineRow').hidden = !SET.cine;
  f.dofAmt.value = Math.round(SET.dofAmt * 100); $('#dofOut').textContent = `${Math.round(SET.dofAmt * 100)}%`; $('#dofRow').hidden = !SET.fx;
  cine.enable(SET.cine); useFx();
  useDetailed(); useHd();
  if (state.b && (applySettings.ex ?? SET.explode) !== SET.explode) { showBuilding(); focusBuilding(state.b); }
  applySettings.ex = SET.explode;
  f.nb.value = Math.round(SET.nb * 100);
  $('#nbOut').textContent = `${Math.round(SET.nb * 100)}%`;
  f.sun.value = Math.round(SET.sun * SUN_N); $('#sunOut').textContent = clock(SET.sun);
  if (save) keepSettings();
  buildLabels();
}
$('#settings').addEventListener('input', e => {
  const f = e.currentTarget, n = e.target.name;
  if (n === 'names' || n === 'compass' || n === 'see' || n === 'explode' || n === 'soeNew' || n === 'cine' || n === 'fx' || n === 'hd' || n === 'life') { SET[n] = e.target.checked; if (pending) delete pending[n]; }
  else if (n === 'cineT') SET.cineT = e.target.value;
  else if (n === 'sun') {                              // dragging it moves nothing but the light: placed once a frame, however many steps came in
    SET.sun = +e.target.value / SUN_N; sunDue = true; $('#sunOut').textContent = clock(SET.sun);
    keepSettings(); return;
  }
  else if (n === 'nb' || n === 'dofAmt') SET[n] = +e.target.value / 100;
  applySettings();
});
$('#setReset').addEventListener('click', () => {
  Object.assign(SET, DEFAULTS); pending = null;
  if (LOADER && (!hd || !cine.real)) { keepSettings(); location.reload(); return; }      // not here yet: the loading screen brings them in, one after the other
  applySettings();
});
// compass, beside the settings button: with the camera turned theta anticlockwise from looking north, north is theta clockwise on screen
const compass = { dial: $('#compassDial'), deg: null };
$('#compass').addEventListener('click', turnView);
function stepCompass() {
  if (!SET.compass) return;
  const d = Math.round(THREE.MathUtils.radToDeg(Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z)) * 10) / 10;
  if (d === compass.deg) return;
  compass.deg = d; compass.dial.style.transform = `rotate(${d}deg)`;
}
function toggleSettings(open = $('#settings').hidden) { $('#settings').hidden = !open; $('#btnSet').setAttribute('aria-expanded', String(open)); }
document.addEventListener('pointerdown', e => { if (!$('#settings').hidden && !e.target.closest('#settings, #btnSet')) toggleSettings(false); });

/* ---------- building menu (from the down arrow, top right) and the names switch ---------- */
const menu = $('#bmenu'), menuBtn = $('#btnMenu');
menu.innerHTML = BLD.filter(b => !LOCKED.has(b.id)).map(b => `<button role="menuitem" data-b="${b.id}"><span class="mc">${esc(b.code)}</span><span class="mn">${esc(b.name)}</span></button>`).join('');
function toggleMenu(open = menu.hidden) {
  menu.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open));
  if (open) { for (const x of menu.children) x.classList.toggle('on', x.dataset.b === state.b); menu.querySelector('.on, button')?.focus({ preventScroll: true }); }
}
document.addEventListener('pointerdown', e => { if (!menu.hidden && !e.target.closest('#bmenu, #btnMenu')) toggleMenu(false); });
menu.addEventListener('keydown', e => {
  const items = [...menu.children], i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
  else if (e.key === 'Escape') { e.stopPropagation(); toggleMenu(false); menuBtn.focus(); }
});

/* ---------- search (search.js): a result opens its building and floor, flies there and marks the room ---------- */
const search = createSearch({ GEO, BLD: BLD.filter(b => !LOCKED.has(b.id)), BY, esc, colour: catOf, openNow: () => state.b, go(h) {
  if (sheet.size === 2) sheet.size = 1;                    // a full panel would hide what was looked for
  if (h.rm) selectRoom(h.bid, h.li, h.ri); else selectBuilding(h.bid, h.level);
  $('#said').textContent = `Opened ${h.rm ? h.name + ', ' : ''}${BY[h.bid].name}${h.level ? ', ' + h.level : ''}`;
} });

/* ---------- picking ---------- */
function setHover(h) {                // a room floor mesh, or null; shared by the 3D view and the plan
  if (h === hover) return;
  const prev = hover; hover = h;
  for (const m of [prev, h]) if (m) paintRooms(m.parent);
  for (const el of document.querySelectorAll('#planSvg .rm.hv')) el.classList.remove('hv');
  if (h && h.userData.bid === state.b && h.userData.li === state.li) document.querySelector(`#planSvg .rm[data-ri="${h.userData.ri}"]`)?.classList.add('hv');
  buildLabels();
}
function roomMesh(ri) {
  const sel = floorCache[`${state.b}|${state.li}|sel`];
  return sel && sel.userData.rooms.find(r => r.floor.userData.ri === ri)?.floor || null;
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // the open floor's rooms come first, straight through the exploded floors drawn over them
  const room = ray.intersectObjects(roomMeshes.filter(m => m.parent.visible && m.parent.userData.goal && m.userData.bid === state.b && m.userData.li === state.li), false)[0];
  if (room) return room.object;
  // the other floors are only to look at: they do nothing, and keep a click from reaching a building behind them. The open building's cut shell never catches a click
  const o = ray.intersectObjects(slabMeshes.concat(pickables.filter(m => m.userData.bid !== state.b)).filter(m => m.parent.visible && m.parent.userData.goal !== 0), false)[0]?.object;
  return o && o.userData.level == null ? o : null;
}
let down = null;
canvas.addEventListener('pointerdown', e => { down = e.isPrimary ? [e.clientX, e.clientY] : null; flight = null; framed = false; });      // (a second finger: a pinch, not a tap)
canvas.addEventListener('wheel', () => { framed = false; }, { passive: true });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > (e.pointerType === 'touch' ? 10 : 5)) return;
  const o = pick(e);
  if (!o) return;
  if (o.userData.ri != null) selectRoom(o.userData.bid, o.userData.li, o.userData.ri, false);
  else if (o.userData.bid) selectBuilding(o.userData.bid);
});
canvas.addEventListener('pointerleave', () => { setHover(null); hoverBuilding(null); });
canvas.addEventListener('pointermove', e => {
  if (e.buttons) return;
  const o = pick(e);
  setHover(o && o.userData.ri != null ? o : null);
  hoverBuilding(o && o.userData.ri == null ? o.userData.bid : null);
  canvas.style.cursor = o && !LOCKED.has(o.userData.bid) ? 'pointer' : '';
});
// hovering a name on the map outlines its building too
labelsEl.addEventListener('pointerover', e => { const b = e.target.closest('.lbl.bld[data-b]'); if (b) hoverBuilding(b.dataset.b); });
labelsEl.addEventListener('pointerout', e => { if (e.target.closest('.lbl.bld[data-b]')) hoverBuilding(null); });

/* ---------- hover highlight: a soft blue wash over the building and one soft outline wrapping its visible shape ----------
   The outline is drawn in screen space. While a building is hovered, every frame: (1) the rest of the scene is drawn
   into a hidden mask target as depth only, (2) the hovered building is drawn on top in white with the depth test on,
   so the mask holds exactly the part of it that can be seen (whatever trees or other buildings hide drops out), and
   (3) a full-screen pass draws a feathered line just outside the mask's edge. One line, the building as one shape. */
const HOV = { value: 0 };
const outlines = {};
const washMat = new THREE.MeshBasicMaterial({ color: 0x5aa9ff, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
const maskRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
// mask channels: green = the building's whole silhouette, ignoring what is in front of it; red = the part of it that is seen
const maskAll = new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
const maskSeen = new THREE.MeshBasicMaterial({ color: 0xffff00, side: THREE.DoubleSide, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
const ringMat = new THREE.ShaderMaterial({
  uniforms: { tMask: { value: maskRT.texture }, uPx: { value: new THREE.Vector2() }, uW: { value: 3.5 }, uC: { value: new THREE.Color() }, uF: HOV },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tMask; uniform vec2 uPx; uniform float uW; uniform vec3 uC; uniform float uF; varying vec2 vUv;
    void main() {
      // only outside the whole silhouette (so nothing that stands in front of the building gets a ring of its own),
      // and only next to a part of the building that is seen (so where a tree hides its edge, there is no line)
      if (texture2D(tMask, vUv).g > 0.5) discard;
      float near = 0.0;
      for (int i = 0; i < 16; i++) {
        float a = float(i) * 0.3926991;
        for (int j = 1; j <= 3; j++) {
          float r = uW * float(j) / 3.0;
          float m = texture2D(tMask, vUv + vec2(cos(a), sin(a)) * r * uPx).r;
          near = max(near, m * (1.0 - (r - uW / 3.0) / uW * 0.55));
        }
      }
      if (near < 0.01) discard;
      gl_FragColor = vec4(uC, 0.95 * near * uF);
    }`,
  transparent: true, depthTest: false, depthWrite: false,
});
const ringScene = new THREE.Scene(), ringCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{ const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ringMat); q.frustumCulled = false; ringScene.add(q); }
function outlineOf(bid) {               // the wash over the building plus a scene of white stand-ins for its mask
  if (outlines[bid]) return outlines[bid];
  const grp = new THREE.Group(), mask = new THREE.Scene();
  for (const m of pickables) {
    if (m.userData.bid !== bid) continue;
    if (isRoad(m)) continue;                               // a driveway belongs to the ground: not highlighted
    m.updateWorldMatrix(true, false);
    let geo = m.geometry;
    if (m.userData.solid < geo.index?.count) { geo = new THREE.BufferGeometry(); geo.setAttribute('position', m.geometry.attributes.position); geo.setIndex(m.geometry.index); geo.setDrawRange(0, m.userData.solid); geo.boundingSphere = m.geometry.boundingSphere; }
    for (const [mat, parent, order] of [[washMat, grp, 997], [maskAll, mask, 0], [maskSeen, mask, 1]]) {
      const w = new THREE.Mesh(geo, mat);
      w.matrixAutoUpdate = false; w.matrix.copy(m.matrixWorld); w.renderOrder = order; w.userData.noPick = true; parent.add(w);
    }
  }
  grp.userData.mask = mask;
  grp.visible = false; scene.add(grp);
  return outlines[bid] = grp;
}
const _sz = new THREE.Vector2();
function drawOutline(sameMask) {        // after the main render: mask the visible building, then draw the line round it (sameMask: nothing has moved, the last mask still holds)
  if (!hoverShown || !HOV.value || !outlines[hoverShown]) return;
  renderer.getDrawingBufferSize(_sz);
  if (maskRT.width !== _sz.x || maskRT.height !== _sz.y) maskRT.setSize(_sz.x, _sz.y);
  const ac = renderer.autoClear;
  if (!sameMask) {
  const grp = outlines[hoverShown], bg = scene.background, fog = scene.fog, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  grp.visible = false; scene.background = null; scene.fog = null; scene.overrideMaterial = depthOnly;
  renderer.setRenderTarget(maskRT); renderer.setClearColor(0x000000, 1); renderer.clear();
  renderer.render(scene, camera);                       // depth of everything (the building included)
  renderer.autoClear = false;
  renderer.render(grp.userData.mask, camera);           // its whole silhouette in green, then in yellow where it is the nearest thing
  scene.overrideMaterial = null; scene.background = bg; scene.fog = fog; grp.visible = true;
  renderer.setRenderTarget(null); renderer.setClearColor(cc, ca);
  }
  renderer.autoClear = false;
  ringMat.uniforms.uPx.value.set(1 / _sz.x, 1 / _sz.y);
  ringMat.uniforms.uW.value = 3.5 * renderer.getPixelRatio();
  ringMat.uniforms.uC.value.set(P().accent);
  renderer.render(ringScene, ringCam);
  renderer.autoClear = ac;
}
function showOutline(bid, on) {
  if (on) outlineOf(bid).visible = true;
  else if (outlines[bid]) outlines[bid].visible = false;
}
let hoverShown = null;                // the outline on screen (it may still be fading out)
function stepHover() {                 // true while the highlight is fading in or out
  const t = hoverB ? 1 : 0, d = t - HOV.value;
  if (hoverShown && hoverShown !== hoverB && hoverB) { showOutline(hoverShown, false); hoverShown = hoverB; showOutline(hoverB, true); HOV.value = 0; }
  if (!d) {                           // switched buildings and let go at once: nothing left to fade, so just clear it
    if (!t && hoverShown) { showOutline(hoverShown, false); hoverShown = null; washMat.opacity = 0; }
    return false;
  }
  HOV.value = reduced || Math.abs(d) < 0.02 ? t : HOV.value + d * eased(0.22);
  washMat.opacity = 0.16 * HOV.value;
  if (!HOV.value && hoverShown) { showOutline(hoverShown, false); hoverShown = null; }
  return true;
}
let hoverB = null;
function hoverBuilding(bid) {
  if (bid && (!BY[bid] || bid === state.b)) bid = null;
  if (bid === hoverB) return;
  if (hoverB) document.querySelector(`.lbl.bld[data-b="${hoverB}"]`)?.classList.remove('hot');
  hoverB = bid; touch();
  if (bid) {
    document.querySelector(`.lbl.bld[data-b="${bid}"]`)?.classList.add('hot');
    if (!hoverShown) { hoverShown = bid; showOutline(bid, true); }
  }
}

/* ---------- URL state ---------- */
function syncHash() {
  const p = new URLSearchParams();
  if (state.b) p.set('b', state.b);
  if (state.b && GEO[state.b] && state.li != null) p.set('l', GEO[state.b].levels[state.li].l);
  if (state.room) p.set('r', state.room.ri);
  history.replaceState(null, '', p.toString() ? '#' + p : location.pathname);
}
function fromHash() {
  const p = new URLSearchParams(location.hash.slice(1)), b = p.get('b');
  if (b && BY[b]) {
    selectBuilding(b, p.get('l'));
    if (p.get('r') != null && GEO[b]) selectRoom(b, state.li, +p.get('r'));
    return true;
  }
  return false;
}

/* ---------- go ---------- */
{
  const s = new THREE.Spherical(CAM_DIST, THREE.MathUtils.degToRad(HOME.polar), THREE.MathUtils.degToRad(HOME.theta));
  controls.target.set(HOME.x, 0, -HOME.y);
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
  camera.zoom = HOME.zoom; camera.updateProjectionMatrix();
}
markLandscape();
setMode('day');
applySettings(false);
if (!fromHash()) { showBuilding(); }
started = true;
if (LOADER?.up) {
  // three parts, one after another, each with its stretch of the bar: the base map, high detail, the cinematic picture. After each
  // of the first two the map can be opened as it is; when the last is in, it opens by itself. The switches on the loading screen
  // (LOADER.want) can leave a part out at any moment, also the one that is coming in
  const want = LOADER.want, has = { hd: false, cine: false }, tried = { hd: false, cine: false }; let opened = false, changed = null;
  const open = () => { if (opened) return; opened = true; clearTimeout(skip); LOADER.onwant = null; LOADER.first = false; LOADER.hide(); if (has.hd === !!want.hd && has.cine === !!want.cine) pending = null; };
  // open now, with what is there; the rest stays chosen for the next visit, and Settings can bring it in before that
  const leave = () => { const rest = { ...want }; for (const k in has) { SET[k] = has[k]; if (has[k] || !want[k]) delete rest[k]; } pending = rest; open(); applySettings(); };
  const skip = setTimeout(() => LOADER.offerOpen(leave), Math.max(0, 12000 - performance.now()));      // a slow connection: the map itself can be used by now
  LOADER.onwant = () => { keepSettings(); for (const k in tried) if (!want[k]) tried[k] = false; changed?.(); };
  const until = p => Promise.race([p, new Promise(r => { changed = r; })]);
  const painted = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const all = arriving.splice(0); for (const p of all) p.then(() => { LOADER.placed += 1 / all.length; LOADER.progress(); });
  (async () => {
    await Promise.allSettled(all); await painted(); if (opened) return; clearTimeout(skip);
    while (!opened) {
      for (const k in has) if (!want[k] && SET[k]) { SET[k] = has[k] = false; applySettings(false); }      // switched off again
      const next = ['hd', 'cine'].find(k => want[k] && !has[k] && !tried[k]); if (!next) break;
      LOADER.offer(has.hd ? 'Open High Detail Map' : 'Open Base Map', leave);
      LOADER.busy = false; LOADER.enter(next, next === 'hd' ? 'Base map ready. Downloading high detail' : `${has.hd ? 'High detail' : 'Base'} map ready. Loading cinematic`); if (next === 'cine') LOADER.say(`${has.hd ? 'High detail' : 'Base'} map ready. Loading cinematic`, 0.08);
      SET[next] = true; applySettings(false);
      await until(next === 'hd' ? hdMode.loading : cine.wait); if (opened) return;
      if (!want[next]) continue;
      if (next === 'hd' ? hd?.on : SET.cine && cine.real?.isReady()) has[next] = true; else if (!(next === 'hd' ? hdMode.loading && !hd : cine.wait)) { tried[next] = true; want[next] = false; pending = { ...want, [next]: true }; LOADER.plan(); }      // did not load: go on without it, this once
    }
    if (opened) return;
    // everything chosen is in: the floor plans of this picture, then the map opens
    const last = LOADER.stage === 'cine' && has.cine ? 0.5 : 0.8; if (LOADER.stage === 'base' || !has[LOADER.stage]) LOADER.enter(LOADER.list[LOADER.list.length - 1], 'Preparing the floor plans');
    LOADER.offerOpen(leave); await warmNow(p => { if (LOADER.up && LOADER.first) LOADER.say('Preparing the floor plans', last + (1 - last) * p); }); await painted(); open();
  })().catch(e => { console.warn(e); open(); });
}
// a link pasted into the address bar (or edited by hand) changes only the hash: follow it
// (syncHash uses replaceState, which fires no hashchange, so this does not loop)
addEventListener('hashchange', fromHash);
for (const t of ['pointerdown', 'pointerup', 'keydown', 'click', 'visibilitychange', 'pageshow']) addEventListener(t, touch, { passive: true, capture: true });
// with a building open the view stays on it: the target cannot leave its box (plus a margin) and
// zooming out stops at a little wider than the framing
/* ---------- warm-up ----------
   The first click on anything used to stall while its shaders compiled and its floor was built. Once the page has loaded
   and nothing is moving, that work is done ahead in slices of a few ms: each thing is drawn once, in the state it will
   be shown in, to a single pixel that the real frame then paints over. */
// (after the first frame: the very first shadow pass runs before the lights are counted and gets other shaders)
setTimeout(() => {
  const os = [null, treadTex()].map(map => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)], clipShadows: true }));
    o.position.set(CENTER.x, -30, -CENTER.y); o.castShadow = true; o.raycast = noRay; scene.add(o); return o;
  });
  for (const o of [...os]) { const t = o.clone(); t.material = o.material.clone(); t.position.x += 1; t.customDepthMaterial = thinDepth(); scene.add(t); os.push(t); const n = t.clone(); n.material = new THREE.MeshLambertMaterial(); n.customDepthMaterial = thinDepth(); scene.add(n); os.push(n); }
  renderer.shadowMap.needsUpdate = true;
  setTimeout(() => os.forEach(o => o.removeFromParent()), 1500);
}, 200);
const WARM = 5, warmCam = new THREE.OrthographicCamera(-4000, 4000, 4000, -4000, 1, 9000);
warmCam.position.set(CENTER.x, 4000, -CENTER.y); warmCam.lookAt(CENTER.x, 0, -CENTER.y); warmCam.layers.set(WARM); warmCam.updateMatrixWorld();
let warmJobs = null, warmDone = false, lastInput = 0, held = false;
for (const t of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(t, () => { lastInput = performance.now(); if (t === 'pointerdown') held = true; }, { passive: true, capture: true });
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { held = false; }, { capture: true });
const _vp = new THREE.Vector4();
// the cinematic picture is drawn off the screen first, which takes other shaders than the canvas: prepare for the one in use
let filmRT = null;
const warmTo = () => renderer.setRenderTarget(SET.cine && cine.real?.isReady() ? filmRT ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, stencilBuffer: true }) : null);
function warmDraw(objs) {
  touch();                                 // it draws over a pixel of the picture
  const shown = [];
  for (const o of objs) { o.layers.enable(WARM); for (let q = o; q && q !== scene; q = q.parent) if (!q.visible) { q.visible = true; shown.push(q); } }
  scene.traverse(o => { if (o.isLight) o.layers.enable(WARM); });
  cineMaterials();
  const due = renderer.shadowMap.needsUpdate;
  renderer.shadowMap.needsUpdate = false;
  warmTo(); renderer.getViewport(_vp); renderer.setViewport(0, 0, 1, 1);
  renderer.render(scene, warmCam);
  renderer.setRenderTarget(null); renderer.setViewport(_vp);
  renderer.shadowMap.needsUpdate = due;
  for (const o of objs) o.layers.disable(WARM);
  for (const q of shown) q.visible = false;
}
// start the shaders a list needs without waiting for them; returns the new ones. Clip: compile for one cutting plane
function warmCompile(objs, clip) {
  cineMaterials();
  const had = new Set(renderer.info.programs), planes = renderer.clippingPlanes;
  if (clip) renderer.clippingPlanes = [clip];
  const to = renderer.getRenderTarget(); if (!to) warmTo();
  renderer.compile({ traverse: f => objs.forEach(f), traverseVisible() {} }, camera, scene);
  renderer.setRenderTarget(to);
  renderer.clippingPlanes = planes;
  return renderer.info.programs.filter(q => !had.has(q));
}
// a model that has just arrived: have its shaders compiled in the background before it is shown, so the map does not freeze for them
async function warmFirst(...objs) {
  const progs = warmCompile(objs.flatMap(g => drawn(g))), t = performance.now();
  while (!progs.every(q => q.isReady()) && performance.now() - t < 5000) { renderer.getContext().getError(); await new Promise(r => setTimeout(r, 16)); }      // (getError: see useFx)
}
function* warmReady(progs) { while (!progs.every(q => q.isReady())) { renderer.getContext().getError(); yield 'wait'; } }
// compile a list in the background, then draw it a few at a time, more while it is quick
function* warmList(objs, before, after, clip) {
  const progs = [];
  for (let i = 0; i < objs.length; i += 16) {
    const part = objs.slice(i, i + 16);
    before && before(part); progs.push(...warmCompile(part, clip)); after && after(part);
    yield;
  }
  yield* warmReady(progs);
  for (let i = 0, n = 1; i < objs.length;) {
    const part = objs.slice(i, i + n), t = performance.now();
    before && before(part); warmDraw(part); after && after(part);
    i += n; n = performance.now() - t < 3 ? Math.min(32, n * 2) : 1;
    yield;
  }
}
const drawn = (g, twins = false) => { const l = []; g.traverse(o => { if ((o.isMesh || o.isLine) && !!o.userData.twin === twins) l.push(o); }); return l; };
const matsOf = objs => new Set(objs.flatMap(o => [].concat(o.material)));
const warmPart = { n: 0, of: 1 };      // how far along: pieces done, pieces in all
const WARM_PLAN = (() => { let best = null, n = 1e9; for (const bid in GEO) GEO[bid].levels.forEach((l, i) => { if (!l.missing && l.rooms.length < n && l.rooms.some(r => r.k === 'stair' && !r.off)) { n = l.rooms.length; best = `${bid}|${i}`; } }); return best; })();
function* warmAll() {
  warmPart.n = 0; warmPart.of = Object.keys(shells).length * 3 + sinkers().length;
  const fadeTo = f => part => { for (const m of matsOf(part)) setFade(m, f); };
  for (const bid in shells) {                                  // each building cut open, solid and fading
    warmPart.n += 3; if (!GEO[bid]) continue;
    const c = CUTS[bid] ||= { plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), cur: cutTop(bid), on: false };
    for (const g of shells[bid]) for (const f of [1, 0.5]) {
      if (c.on || !g.visible) break;
      yield* warmList(drawn(g).filter(o => o.isMesh), part => { cutShell(bid, true); fadeTo(f)(part); }, part => { fadeTo(1)(part); cutShell(bid, false); }, c.plane);
      if (c.on) break;
    }
  }
  for (const g of sinkers()) {                                 // the others, see-through
    warmPart.n++;
    if (g.userData.keep && state.b) continue;
    ghostMats(g); yield;
    const on = !!g.userData.twinsOn;
    for (const f of [0.5, 1]) yield* warmList(drawn(g).filter(o => o.isMesh), fadeTo(f), part => fadeTo(g.userData.fade ?? 1)(part));      // on the way, and solid again
    if (!on && !g.userData.twinsOn) { depthTwins(g, true); const tw = drawn(g, true).slice(0, 12), progs = warmCompile(tw); depthTwins(g, (g.userData.fade ?? 1) < 1); yield* warmReady(progs); depthTwins(g, true); warmDraw(tw); depthTwins(g, (g.userData.fade ?? 1) < 1); yield; }
  }
  for (const tr of TREES) {
    const f = 1 - washU.value;
    yield* warmList(drawn(tr).filter(o => o.isMesh), fadeTo(0.5), fadeTo(f));
    if (!tr.userData.twinsOn) { depthTwins(tr, true); const tw = drawn(tr, true), progs = warmCompile(tw); depthTwins(tr, false); yield* warmReady(progs); if (!state.b) { depthTwins(tr, true); warmDraw(tw); depthTwins(tr, false); } yield; }
  }
  if (!KEPT.size) {                                            // the plans' own few shaders: one small floor, in its three parts, has them all
    const gs = ['sel', 'below', 'above'].map(role => { const k = `${WARM_PLAN}|${role}`; KEPT.add(k); return buildLevel(...WARM_PLAN.split('|').map((v, i) => i ? +v : v), role); });
    const had = new Set(renderer.info.programs), to = renderer.getRenderTarget(), show = new THREE.Scene();
    for (const g of gs) if (!g.parent) show.add(g);
    renderer.setRenderTarget(null); renderer.compile(show, camera); renderer.setRenderTarget(to);
    for (const g of [...show.children]) g.removeFromParent();
    yield* warmReady(renderer.info.programs.filter(q => !had.has(q)));
  }
  yield* warmReady(warmCompile([M.footEdge].map(m => lines([0, 0, 0, 1, 0, 0], m))));
  for (const b of BLD) if (bInfo[b.id] && !b.of && !outlines[b.id]) { outlineOf(b.id).visible = false; yield; }       // hover outlines
  const ob = BLD.find(b => outlines[b.id] && outlines[b.id].children.length);
  if (ob) {
    const grp = outlines[ob.id], mesh = grp.children[0], inst = TREES.flatMap(tr => drawn(tr)).find(o => o.isInstancedMesh);
    const fog = scene.fog, as = (o, m) => { const c = Object.create(o); Object.defineProperty(c, 'material', { value: m }); return c; };
    scene.fog = null; renderer.setRenderTarget(maskRT);
    const progs = warmCompile([as(mesh, depthOnly), ...(inst ? [as(inst, depthOnly)] : []), ...grp.userData.mask.children]);
    scene.fog = fog; renderer.setRenderTarget(null);
    progs.push(...warmCompile([mesh, ...ringScene.children]));
    yield* warmReady(progs);
    if (!hoverShown) { const v = HOV.value; hoverShown = ob.id; HOV.value = 0.001; touch(); drawOutline(); hoverShown = null; HOV.value = v; grp.visible = false; }
  }
}
// budget: ms of work per frame, until done; returns true once there is nothing left
function warmStep(budget) {
  warmJobs ||= warmAll(); const t = performance.now();
  do {
    const r = warmJobs.next();
    if (r.done) { warmJobs = null; warmed.add(warmKey()); return warmDone = true; }
    if (r.value === 'wait') return false;
  } while (performance.now() - t < budget);
  return false;
}
function warmUp() {                    // in spare moments, for whatever the loading screen did not get to
  warmFor();
  if (warmDone || warming || document.hidden || held || flight || stackMoving || LEAVING.length || performance.now() - lastInput < 250 || SET.cine && !cine.real?.isReady()) return;
  if (!warmJobs && (!_detailsReady || performance.now() < 2500 || Object.values(DETAILED).some(D => D.loading))) return;
  warmStep(4);
}
// cinematic on or off and haze on or off each take their own shaders: prepared once for each
const warmed = new Set(), warmKey = () => `${SET.cine}|${SET.fx}`; let warmedFor = null;
function warmFor() { const k = warmKey(); if (k === warmedFor) return; warmedFor = k; warmDone = warmed.has(k); warmJobs = null; }
// behind the loading screen: everything at once, with a way past it
let warming = false;
async function warmNow(part) {
  warmFor(); if (warmDone || document.hidden) return;
  warming = true;
  try { while (!warmStep(40)) { part?.(Math.min(1, warmPart.n / warmPart.of)); await new Promise(r => setTimeout(r, warmDone ? 0 : 4)); if (!LOADER?.up || document.hidden) break; } }
  catch (e) { console.warn(e); warmDone = true; } finally { warming = false; touch(); }
}

const _c = new THREE.Vector3();
let MAX_POLAR = null;
function keepNear() {
  if (MAX_POLAR == null) MAX_POLAR = controls.maxPolarAngle;
  const I = state.b && bInfo[state.b];
  if (!I) { controls.minZoom = MIN_ZOOM; controls.maxPolarAngle = MAX_POLAR; return; }
  controls.maxPolarAngle = THREE.MathUtils.degToRad(55);   // inside a building, never tip toward the horizon
  controls.minZoom = Math.min(zoomFor(I.box) * 0.75, MAX_ZOOM);           // a little wider than the fly-in view, never the whole campus
  const size = I.box.getSize(_c), m = Math.max(size.x, size.z) * 0.12 + 8;
  const t = controls.target, x = THREE.MathUtils.clamp(t.x, I.box.min.x - m, I.box.max.x + m), z = THREE.MathUtils.clamp(t.z, I.box.min.z - m, I.box.max.z + m);
  if (x !== t.x || z !== t.z) { camera.position.x += x - t.x; camera.position.z += z - t.z; t.x = x; t.z = z; }
  if (camera.zoom < controls.minZoom) { camera.zoom = controls.minZoom; camera.updateProjectionMatrix(); }
}
// has the view moved since the last picture? (by more than a thousandth of a pixel: the glide after a drag never quite ends)
const seenView = new Float64Array(32).fill(NaN);
function viewMoved() {
  camera.updateMatrixWorld();
  const w = camera.matrixWorld.elements, p = camera.projectionMatrix.elements; let moved = false;
  for (let i = 0; i < 16; i++) if (!(Math.abs(w[i] - seenView[i]) <= (i > 11 ? 1e-5 : 1e-9)) || !(Math.abs(p[i] - seenView[i + 16]) <= 1e-10)) { moved = true; break; }
  if (moved) for (let i = 0; i < 16; i++) { seenView[i] = w[i]; seenView[i + 16] = p[i]; }
  return moved;
}
// the pools ripple all the time: is any of that water on screen?
const _vf = new THREE.Frustum(), _vm = new THREE.Matrix4();
function watersSeen() {
  _vf.setFromProjectionMatrix(_vm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return WATERS.filter(m => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return _vf.intersectsObject(m); });
}
// While only the water moves, the last picture is kept and just the rectangles round the pools are drawn again, with only
// the things that reach into them (put on a layer of their own); the camera and every shader stay as they are, so the result
// is the same as drawing it all
const PATCH = 6;                     // first of the layers used (WARM is 5)
let still = null;                    // { patches, marked: [[object, layer], ...] } once the kept picture is there
const _p = new THREE.Vector3(), _sp = new THREE.Sphere();
function endStill() { if (still) for (const [o, l] of still.marked) o.layers.disable(l); still = null; }
function makeStill(waters) {
  endStill(); renderer.getDrawingBufferSize(_sz);
  const s = still = { patches: [], marked: [] }, W = _sz.x, H = _sz.y, P = camera.projectionMatrix.elements;
  waters.slice(0, 32 - PATCH).forEach((m, i) => {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let k = 0; k < 8; k++) { _p.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(m.matrixWorld).project(camera); x0 = Math.min(x0, _p.x); x1 = Math.max(x1, _p.x); y0 = Math.min(y0, _p.y); y1 = Math.max(y1, _p.y); }
    const px = (v, n, d) => Math.max(0, Math.min(n, (d < 0 ? Math.floor : Math.ceil)((v + 1) / 2 * n) + 2 * d));
    const x = px(x0, W, -1), y = px(y0, H, -1), w = px(x1, W, 1) - x, h = px(y1, H, 1) - y; if (w < 1 || h < 1) return;
    const layer = PATCH + i, X0 = x / W * 2 - 1, X1 = (x + w) / W * 2 - 1, Y0 = y / H * 2 - 1, Y1 = (y + h) / H * 2 - 1;
    s.patches.push({ x, y, w, h, layer });
    scene.traverse(o => {
      if (o.isLight) { o.layers.enable(layer); s.marked.push([o, layer]); return; }
      if (!(o.isMesh || o.isLine || o.isPoints)) return;
      if (o.frustumCulled) {
        if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); _sp.copy(o.boundingSphere); }
        else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); _sp.copy(o.geometry.boundingSphere); }
        _sp.applyMatrix4(o.matrixWorld); const r = _sp.radius + (o.isPoints ? 8 : 0.5), rx = r * Math.abs(P[0]), ry = r * Math.abs(P[5]); _p.copy(_sp.center).project(camera);
        if (_p.x + rx < X0 || _p.x - rx > X1 || _p.y + ry < Y0 || _p.y - ry > Y1) return;
      }
      o.layers.enable(layer); s.marked.push([o, layer]);
    });
  });
}
/* ---------- slow devices: a coarser picture while the map is moving, the full one as soon as it rests ----------
   Only when moving frames really are slow, one step at a time; and if a step does not make them faster (the processor or the
   screen sets the pace, not the graphics) it is taken back. A fast device never gets here. */
const COARSE = { slow: 25, steps: [1, 0.75, 0.55], frames: 16, rest: 160, retry: 60000 };      // slow: ms a frame, under 40 a second; steps: share of the full pixel density
const coarse = { level: 0, max: COARSE.steps.length - 1, on: 0, share: 1, times: [], was: 0, since: 0, moved: -1e9, px: [] };
const _q = new THREE.Vector3();
function stepCoarse(now) {
  const c = coarse, h = innerHeight / 2, px = [[0, 0], [200, 100]].flatMap(([x, z]) => { _q.set(x, 0, z).project(camera); return [_q.x * h * camera.right / camera.top, _q.y * h]; });
  const moving = px.some((v, i) => Math.abs(v - c.px[i]) > 0.4), going = now - c.moved < 60; c.px = px;      // the last crawl of a glide counts as rest
  if (moving) {
    if (going && !SET.cine && !document.hidden && !LOADER?.up) c.times.push(now - c.last);
    c.moved = now;
    if (c.times.length >= COARSE.frames) {
      const t = c.times.sort((a, b) => a - b)[c.times.length >> 1]; c.times = [];
      if (c.was && t > c.was * 0.9) { c.level--; c.max = c.level; c.was = 0; c.since = now; }                 // that step did not help
      else if (t > COARSE.slow && c.level < c.max) { c.was = t; c.level++; c.since = now; }
      else c.was = 0;
    }
  }
  c.last = now;
  if (c.since && now - c.since > COARSE.retry && !moving) { c.level = Math.max(0, c.level - 1); c.max = COARSE.steps.length - 1; c.was = 0; c.since = c.level ? now : 0; }      // it may only have been busy: try again
  const want = now - c.moved < COARSE.rest && !SET.cine ? c.level : 0;       // (the cinematic picture has its own chain of buffers: left alone)
  if (want !== c.on) { c.on = want; c.times = []; const pr = renderer.getPixelRatio(); c.share = want ? Math.min(1, Math.max(1 / pr, COARSE.steps[want])) : 1; touch(); }      // never coarser than one pixel per screen point
}
renderer.setAnimationLoop(now => {
  frameDt = Math.min(40, now - lastFrame); lastFrame = now;
  stepOffset(); stepFlight(); stepStack(); const hovering = stepHover(); warmUp();
  // limits first: they change the moment a building closes, and controls.update() clamps the zoom to them
  if (!flight) { keepNear(); controls.update(); keepNear(); }
  stepCoarse(now); stepCompass();
  if (sunDue && !SET.cine) placeSun();
  hd?.step(now, frameDt);
  const lamps = night.step(frameDt, coarse.share); if (fx.busy || warming) return;
  // until the cinematic mode is ready the plain map shows, drawn only when needed: its light is worked out in the browser's
  // spare time, which constant redrawing would leave none of
  const film = SET.cine && !!cine.real?.isReady(); if (cine.wait && cine.real?.isFailed()) cine.settled();
  const went = viewMoved();
  // that spare time has to be there: behind the loading screen nothing is drawn meanwhile, and on the open map the cars, people and water alone get a few pictures a second
  if (cine.wait && !film && cine.real) { if (LOADER?.up) return; if (!flight && !stackMoving && !hovering && !went && now - (cine.drew || 0) < 200) return; cine.drew = now; }
  let only = null;                                             // the pools, when nothing but their water moves
  if (film || dirty || flight || stackMoving || LEAVING.length || lamps || hovering || renderer.shadowMap.needsUpdate || went) endStill();
  else if (!(only = watersSeen()).length) return;              // nothing moves: the last picture stays
  if (still) {
    night.render(true, still.patches);
    if (fx.on) dof(SET.dofAmt, true, true);
    drawOutline(true); drawPlans();
    return;
  }
  if (dirty || stackMoving || LEAVING.length) cineMaterials();   // in both modes: new materials get the hook before their first compile, so they compile once
  if (dirty) dirty--;
  if (film) cine.render(now); else night.render(!!only, null, coarse.share);
  if (fx.on) dof(SET.dofAmt, false, !film);
  drawOutline(); drawPlans();
  placeLabels();
  if (only) makeStill(only);
});

