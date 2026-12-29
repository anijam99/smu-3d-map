/* High detail: the buildings round the campus in their own shapes, in place of the plain blocks of campus.js.

   Each site has its own axes: `at` is its origin on the map (m), `turn` the direction of its u axis (degrees), `of` the outlines
   of campus.js it stands for (their first corner, so a rebuilt campus.js cannot put it on the wrong one), `foot` a place on the
   ground from which its heights count. Measured by eye, to a metre or so; what is not visible from above is a guess. See sources.md.

   Colours are linear. Walls: k = the kind of facade in hd.js (0 bands of windows, 1 windows one by one, 2 glass, 3 old and
   plastered with round heads, 4 shophouse, 5 podium, 6 blank, 7 tall church windows). */

const WHITE = [0.93, 0.92, 0.89], CREAM = [0.88, 0.82, 0.68], PALE = [0.70, 0.69, 0.66], GREY = [0.44, 0.44, 0.43], DARK = [0.11, 0.115, 0.125], CLAY = [0.50, 0.235, 0.145], PINKROOF = [0.62, 0.30, 0.22], RED = [0.55, 0.10, 0.07], BARRACKS = [0.36, 0.135, 0.09],
  SLATE = [0.13, 0.155, 0.185], LEAD = [0.43, 0.45, 0.47], ZINC = [0.50, 0.55, 0.62], TEAL = [0.09, 0.22, 0.23], GLASSROOF = [0.085, 0.115, 0.155], GRANITE = [0.42, 0.37, 0.31], BROWN = [0.33, 0.205, 0.155], TAUPE = [0.46, 0.39, 0.33],
  OLIVE = [0.29, 0.31, 0.27], LAWN = [0.16, 0.27, 0.10], CONC = [0.50, 0.49, 0.46], SOLAR = [0.02, 0.035, 0.08], POOL = [0.06, 0.42, 0.52], PALEGREEN = [0.64, 0.78, 0.68], NAVY = [0.10, 0.14, 0.20], TEALGLASS = [0.12, 0.30, 0.27], IVORY = [0.86, 0.82, 0.73];

// ---------- the builder ----------
class Site {
  constructor(s, Heap) { this.s = s; this.wall = new Heap(); this.tile = new Heap(); this.top = new Heap(); this.bld = []; this.wal = []; this.planes = []; const a = s.turn * Math.PI / 180; this.c = Math.cos(a); this.n = Math.sin(a); this.seed = 0.37; }
  // what stands on a tall building keeps its own proportions when the height slider presses the building down (see squash)
  on(z, make) { const H = [this.wall, this.tile, this.top], a = H.map(h => h.P.length / 3); make(); H.forEach((h, i) => { if (h.P.length / 3 > a[i]) (h.rides ||= []).push([a[i], h.P.length / 3, z]); }); return this; }
  at(u, v, z = 0) { return [this.s.at[0] + u * this.c - v * this.n, this.s.at[1] + u * this.n + v * this.c, z]; }
  heap(col) { return col === CLAY || col === PINKROOF || col === BARRACKS ? this.tile : this.top; }
  // one piece of wall, seen from its right-hand side going p -> q
  face(p, q, z0, z1, { k = 1, w = WHITE } = {}) {
    const a = this.at(...p), b = this.at(...q), L = Math.hypot(p[0] - q[0], p[1] - q[1]); if (L < 0.05) return; const lift = z0 > 0.5 ? 10 : 0, zb = z0 > 0.5 ? z0 : -7;
    // two parts of a building that end in one plane would flicker through each other: the later one stands 6 cm proud
    const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s0 = a[0] * d[0] + a[1] * d[1]; let off = a[0] * d[1] - a[1] * d[0], out = 0;
    for (let hit = true; hit;) { hit = false; for (const w of this.planes) if (w.d[0] * d[0] + w.d[1] * d[1] > 0.99999 && Math.abs(w.off - off) < 0.03 && Math.min(w.s1, s0 + L) - Math.max(w.s0, s0) > 0.05 && Math.min(w.z1, z1) - Math.max(w.z0, zb) > 0.05) { off += 0.06; out += 0.06; hit = true; break; } }
    this.planes.push({ d, off, s0, s1: s0 + L, z0: zb, z1 }); if (out) for (const p of [a, b]) { p[0] += d[1] * out; p[1] -= d[0] * out; }
    this.wall.quad([a[0], a[1], zb], [b[0], b[1], zb], [b[0], b[1], z1], [a[0], a[1], z1], w);
    for (let i = 0; i < 6; i++) this.bld.push(this.seed, k + lift, Math.max(0, z0), z1); this.wal.push(0, L, L, L, L, L, 0, L, L, L, 0, L);
  }
  ring(poly, z0, z1, o = {}) { const f = ccw(poly); f.forEach((p, i) => { const q = f[(i + 1) % f.length]; this.face(p, q, z0, z1, o.blank?.includes(i) ? { ...o, k: 6 } : o); }); return f; }
  flat(poly, z, col) { const f = ccw(poly), h = this.heap(col); for (const [a, b, c] of ears(f)) h.tri(this.at(...a, z), this.at(...b, z), this.at(...c, z), col); }
  edge(poly, z, t = 0.3, hgt = 0.8, col = PALE) {      // a parapet
    const f = ccw(poly), n = f.length, off = f.map((p, i) => { const a = f[(i + n - 1) % n], b = f[(i + 1) % n], d1 = unit(a, p), d2 = unit(p, b), nx = -(d1[1] + d2[1]), ny = d1[0] + d2[0], l = Math.hypot(nx, ny) || 1, m = t / Math.max(0.35, (nx * -d1[1] + ny * d1[0]) / l); return [p[0] + nx / l * m, p[1] + ny / l * m]; });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, [p, q, e, a] = [f[i], f[j], off[j], off[i]], h = this.top; const P = (x, zz) => this.at(...x, zz);
      h.quad(P(p, z), P(q, z), P(q, z + hgt), P(p, z + hgt), col); h.quad(P(e, z), P(a, z), P(a, z + hgt), P(e, z + hgt), col); h.quad(P(p, z + hgt), P(q, z + hgt), P(e, z + hgt), P(a, z + hgt), col); }
  }
  P(poly, h, o = {}) { const z = o.z || 0; this.ring(poly, z, h, o); this.flat(poly, h + 0.02, o.r || CONC); if (o.par !== 0) this.edge(poly, h, 0.3, o.par ?? 0.8, o.pw || o.w || PALE); return this; }
  // a box from (u0,v0) to (u1,v1); roof: r its colour, rise its height, ax the way of the ridge, ends '11' = a gable (1) or a hip (0) at each end
  B(u0, v0, u1, v1, h, o = {}) {
    const q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; if (!o.rise) return this.P(q, h, o);
    this.ring(q, o.z || 0, h, o); return this.R(u0, v0, u1, v1, h, o.rise, o);
  }
  // a pitched roof over a rectangle. over: eaves; ped: the gable ends stand up as white pediments; inset: a flat top left in the slope
  R(u0, v0, u1, v1, z, rise, { ax, ends = '00', r = CLAY, w = WHITE, over = 0.6, ped = 1, inset = 0, mon } = {}) {
    ax ||= u1 - u0 >= v1 - v0 ? 'u' : 'v'; const t = ax === 'v', [a0, a1, b0, b1] = t ? [v0, v1, u0, u1] : [u0, u1, v0, v1], G = (a, b, zz) => t ? this.at(b, a, zz) : this.at(a, b, zz), h = this.heap(r);
    const put = (H, k, ...p) => { if (t) p.reverse(); p.length === 3 ? H.tri(...p, k) : H.quad(...p, k); }, hw = (b1 - b0) / 2, bm = (b0 + b1) / 2, e0 = +ends[0], e1 = +ends[1], o0 = e0 ? 0 : over, o1 = e1 ? 0 : over, B0 = b0 - over, B1 = b1 + over, dz = -over * rise / (inset || hw), A0 = a0 - o0, A1 = a1 + o1, zz = z + rise;
    if (inset) { const i = inset, p = [[A0, B0], [A1, B0], [A1, B1], [A0, B1]], q = [[a0 + i, b0 + i], [a1 - i, b0 + i], [a1 - i, b1 - i], [a0 + i, b1 - i]]; for (let j = 0; j < 4; j++) { const m = (j + 1) % 4; put(h, r, G(...p[j], z + dz), G(...p[m], z + dz), G(...q[m], zz), G(...q[j], zz)); } put(this.top, CONC, ...q.map(x => G(...x, zz))); return this; }
    const hip = Math.min(hw, (a1 - a0) / (2 - e0 - e1 || 1) - 0.05), r0 = e0 ? a0 : a0 + hip, r1 = e1 ? a1 : a1 - hip;
    put(h, r, G(A0, B0, z + dz), G(A1, B0, z + dz), G(r1, bm, zz), G(r0, bm, zz)); put(h, r, G(A1, B1, z + dz), G(A0, B1, z + dz), G(r0, bm, zz), G(r1, bm, zz));
    if (!e0) put(h, r, G(A0, B1, z + dz), G(A0, B0, z + dz), G(r0, bm, zz)); if (!e1) put(h, r, G(A1, B0, z + dz), G(A1, B1, z + dz), G(r1, bm, zz));
    for (const [e, a, s] of [[e0, a0, -1], [e1, a1, 1]]) if (e) {      // gable ends
      const T = this.top, u = ped ? 0.35 : 0.02, d = ped ? 0.45 : 0.05, B = [b0 - (ped ? 0.35 : 0), b1 + (ped ? 0.35 : 0)], out = a + s * (ped ? 0.12 : 0.01), inn = out - s * d, tri = (x, up) => [G(x, B[0], z - 0.15 + up), G(x, B[1], z - 0.15 + up), G(x, bm, zz + u + up)];
      const o = tri(out, 0), i = tri(inn, 0); s > 0 ? put(T, w, o[0], o[1], o[2]) : put(T, w, o[1], o[0], o[2]); s > 0 ? put(T, w, i[1], i[0], i[2]) : put(T, w, i[0], i[1], i[2]);
      for (const [j, m] of s > 0 ? [[1, 2], [2, 0]] : [[2, 1], [0, 2]]) put(T, w, o[j], i[j], i[m], o[m]);
    }
    if (mon) { const [mw, mh] = mon, zc = zz - rise * mw / 2 / hw, m0 = r0 + (e0 ? 0.5 : 0), m1 = r1 - (e1 ? 0.5 : 0), O = { r, w, ax, ends: '11', ped: 0, over: 0.25 }; t ? this.lift(bm - mw / 2, m0, bm + mw / 2, m1, zc, mh, rise * mw / 2 / hw, O) : this.lift(m0, bm - mw / 2, m1, bm + mw / 2, zc, mh, rise * mw / 2 / hw, O); }
    return this;
  }
  lift(u0, v0, u1, v1, z, h, rise, o) { this.box(u0, v0, u1, v1, z, z + h, o.w, 0); return this.R(u0, v0, u1, v1, z + h, rise, o); }      // the raised strip along a ridge
  // a lean-to: low on side `lo` (u0 u1 v0 v1)
  L(u0, v0, u1, v1, h0, h1, lo, { r = CLAY, w = WHITE, k = 3, over = 0.4 } = {}) {
    this.ring([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], 0, h0, { w, k }); const H = (u, v) => { const f = lo[0] === 'u' ? (u - u0) / (u1 - u0) : (v - v0) / (v1 - v0); return h0 + (h1 - h0) * (lo[1] === '0' ? f : 1 - f); };
    const q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], T = this.top; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; T.quad(this.at(...a, h0), this.at(...b, h0), this.at(...b, H(...b)), this.at(...a, H(...a)), w); }
    const [U0, U1, V0, V1] = [lo === 'u0' ? u0 - over : u0, lo === 'u1' ? u1 + over : u1, lo === 'v0' ? v0 - over : v0, lo === 'v1' ? v1 + over : v1]; this.heap(r).quad(...[[U0, V0], [U1, V0], [U1, V1], [U0, V1]].map(p => this.at(...p, H(...p) + 0.06)), r); return this;
  }
  box(u0, v0, u1, v1, z0, z1, col, cap = col, turn = 0) { const c = this.at((u0 + u1) / 2, (v0 + v1) / 2); this.top.box(c[0], c[1], z0, u1 - u0, v1 - v0, z1 - z0, (this.s.turn + turn) * Math.PI / 180, col, cap || col); return this; }
  // a square tower on its own angle with a pyramid
  Q(u, v, size, z0, h, rise, { turn = 0, r = CLAY, w = WHITE, k = 6, over = 0.5 } = {}) {
    const a = turn * Math.PI / 180, C = s => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [u + s / 2 * (x * Math.cos(a) - y * Math.sin(a)), v + s / 2 * (x * Math.sin(a) + y * Math.cos(a))]); this.ring(C(size), z0, h, { w, k });
    const e = C(size + 2 * over); if (rise) for (let i = 0; i < 4; i++) this.heap(r).tri(this.at(...e[i], h), this.at(...e[(i + 1) % 4], h), this.at(u, v, h + rise), r); else this.flat(e, h + 0.02, r); return this;
  }
  // turned shapes: domes, drums, spires. prof: [radius, height] from the bottom up; n sides, smooth from 14 up
  T(u, v, prof, n, col, turn = 0) {
    const H = this.heap(col), ph = turn * Math.PI / 180, pt = (r, i, z) => this.at(u + r * Math.cos(ph + i / n * 6.28318), v + r * Math.sin(ph + i / n * 6.28318), z);
    for (let j = 0; j + 1 < prof.length; j++) { const [r0, z0] = prof[j], [r1, z1] = prof[j + 1]; for (let i = 0; i < n; i++) { const at = H.N.length; if (r1 < 0.01) H.tri(pt(r0, i, z0), pt(r0, i + 1, z0), pt(0, 0, z1), col); else if (r0 < 0.01) H.tri(pt(0, 0, z0), pt(r1, i + 1, z1), pt(r1, i, z1), col); else H.quad(pt(r0, i, z0), pt(r0, i + 1, z0), pt(r1, i + 1, z1), pt(r1, i, z1), col);
      if (n >= 14) { const c = this.at(u, v), dr = r0 - r1, dz = z1 - z0, l = Math.hypot(dr, dz) || 1; for (let q = at; q < H.N.length; q += 3) { const x = H.P[q] - c[0], z = H.P[q + 2] + c[1], m = Math.hypot(x, z); if (m < 1e-3) continue; H.N[q] = x / m * dz / l; H.N[q + 1] = dr / l; H.N[q + 2] = z / m * dz / l; } } } }
    return this;
  }
  drum(u, v, r, z0, z1, n, o = {}) { this.ring(circle(u, v, r, n, o.turn), z0, z1, o); return this; }
  dome(u, v, r, z, hgt, n, col) { return this.T(u, v, Array.from({ length: 9 }, (_, i) => [r * Math.cos(i / 8 * 1.5708), z + hgt * Math.sin(i / 8 * 1.5708)]), n, col); }
  cols(u0, v0, u1, v1, n, r, z0, z1, col = WHITE) { for (let i = 0; i < n; i++) { const f = n > 1 ? i / (n - 1) : 0, p = this.at(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f); this.top.tube(p[0], p[1], z0 - (z0 < 0.5 ? 5 : 0), r, z1 - z0 + (z0 < 0.5 ? 5 : 0), col, 10); } return this; }
  // a wing along a path; rise 0 = a flat roof
  S(path, wd, h, rise, { r = CLAY, w = WHITE, k = 3, over = 0.6, ends = '00', z = 0, par = 0.8 } = {}) {
    const n = path.length, nor = path.map((p, i) => { const a = i ? unit(path[i - 1], p) : unit(p, path[1]), b = i < n - 1 ? unit(p, path[i + 1]) : a, x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y), m = 1 / Math.max(0.4, (x * a[0] + y * a[1]) / l); return [-y / l * m, x / l * m]; }), side = (i, d) => [path[i][0] + nor[i][0] * d, path[i][1] + nor[i][1] * d], hw = wd / 2;
    const poly = [...path.map((_, i) => side(i, -hw)), ...path.map((_, i) => side(n - 1 - i, hw))]; if (!rise) return this.P(poly, h, { r, w, k, z, par }); this.ring(poly, z, h, { w, k });
    const H = this.heap(r), dz = -over * rise / hw, ridge = path.map(p => p), pull = (i, j) => { const d = unit(path[j], path[i]), l = Math.min(hw, Math.hypot(path[i][0] - path[j][0], path[i][1] - path[j][1]) * 0.9); return [path[i][0] - d[0] * l, path[i][1] - d[1] * l]; };
    if (ends[0] === '0') ridge[0] = pull(0, 1); if (ends[1] === '0') ridge[n - 1] = pull(n - 1, n - 2); const P = (p, zz) => this.at(...p, zz), o = hw + over;
    for (let i = 0; i + 1 < n; i++) { H.quad(P(side(i, -o), h + dz), P(side(i + 1, -o), h + dz), P(ridge[i + 1], h + rise), P(ridge[i], h + rise), r); H.quad(P(side(i + 1, o), h + dz), P(side(i, o), h + dz), P(ridge[i], h + rise), P(ridge[i + 1], h + rise), r); }
    for (const [i, s] of [[0, 1], [n - 1, -1]]) (ends[i ? 1 : 0] === '1' ? this.top : H).tri(P(side(i, o * s), h + dz), P(side(i, -o * s), h + dz), P(ridge[i], h + rise), ends[i ? 1 : 0] === '1' ? w : r);
    return this;
  }
  plant(u0, v0, u1, v1, z, n = 5) { const R = i => { const x = Math.sin((u0 * 13 + v1 * 7 + i * 41.7)) * 43758.5; return x - Math.floor(x); }; for (let i = 0; i < n; i++) { const w = 1.6 + R(i) * 2, d = 1.4 + R(i + 50) * 1.4, u = u0 + (u1 - u0 - w) * R(i + 9), v = v0 + (v1 - v0 - d) * R(i + 23); this.box(u, v, u + w, v + d, z, z + 1 + R(i + 77) * 1.1, [0.55, 0.55, 0.54]); } return this; }
  portico(u0, v0, u1, v1, h, face, n, col = WHITE) { const m = 0.55; face[0] === 'v' ? this.cols(u0 + m, face === 'v0' ? v0 + m : v1 - m, u1 - m, face === 'v0' ? v0 + m : v1 - m, n, 0.42, 0, h, col) : this.cols(face === 'u0' ? u0 + m : u1 - m, v0 + m, face === 'u0' ? u0 + m : u1 - m, v1 - m, n, 0.42, 0, h, col); return this.box(u0, v0, u1, v1, h - 0.9, h, col); }
}
const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const area = f => f.reduce((s, p, i) => { const q = f[(i + 1) % f.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const ccw = f => area(f) > 0 ? f : [...f].reverse();
const circle = (u, v, r, n, turn = 0) => Array.from({ length: n }, (_, i) => [u + r * Math.cos(turn * Math.PI / 180 + i / n * 6.28318), v + r * Math.sin(turn * Math.PI / 180 + i / n * 6.28318)]);
function ears(f) {                        // a polygon cut into triangles
  const out = [], q = [...f], x = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = 999;
  while (q.length > 3 && guard--) for (let i = 0; i < q.length; i++) { const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length]; if (x(a, b, c) <= 1e-9) { if (Math.abs(x(a, b, c)) < 1e-9) { q.splice(i, 1); break; } continue; }
    if (q.some(p => p !== a && p !== b && p !== c && x(a, b, p) > 1e-9 && x(b, c, p) > 1e-9 && x(c, a, p) > 1e-9)) continue; out.push([a, b, c]); q.splice(i, 1); break; }
  if (q.length === 3) out.push(q); return out;
}

// ---------- the sites ----------
const H3 = { k: 3, w: WHITE }, clay = (rise, ends, more) => ({ k: 3, w: WHITE, rise, ends, ...more });
const SITES = [
{ n: 'National Museum of Singapore', whole: 2, at: [-200, 1], turn: -50.2, of: [0, 1, 2, 3, 4, 5, 6, 7, 9], foot: [-22, 14], down: 1.8, make(s) {
  // the back wing in two halves, its pavilions, and the front wing with the dome
  s.B(-83, -6.5, -3, 6.5, 12.6, clay(2.9, '01', { mon: [3, 0.5] })).B(3, -6.5, 83, 6.5, 12.6, clay(2.9, '10', { mon: [3, 0.5] }));
  s.B(-60, 2, -48.5, 13.5, 12.6, clay(2.7, '01', { ax: 'v' })).B(-36.5, 1, -25, 7.6, 12.6, clay(2.4, '01', { ax: 'v' })).B(25.5, 1, 36, 7.6, 12.6, clay(2.4, '01', { ax: 'v' })).B(-83, 1, -71.5, 7.8, 12.6, clay(2.4, '01', { ax: 'v' })).B(71.5, 1, 83, 7.6, 12.6, clay(2.4, '01', { ax: 'v' }));
  for (const [a, b, c, d] of [[-36.6, -25.2, -26, -10], [24.8, 36.8, 10, 26]]) s.B(c, 22.3, d, 33.4, 12.6, clay(2.4, '00', { mon: [2.4, 0.4] })).B(a, 20.6, b, 35.4, 12.6, clay(2.8, '11', { ax: 'v' }));
  s.B(-11, 17.5, 11, 38.6, 12.9, { ...H3, r: PALE, par: 1 }).B(-7.4, 37, 7, 45.2, 12.4, clay(2.5, '01', { ax: 'v' })).portico(-6.6, 45.2, 6.2, 48.6, 5.2, 'v1', 4);
  s.T(0, 28.2, [[7.7, 12.9], [7.7, 14.2], [7.2, 14.2]], 32, WHITE).drum(0, 28.2, 6.9, 14.2, 18.6, 16, { k: 3, w: WHITE }).T(0, 28.2, [[7.5, 18.4], [7.5, 19.2], [6.7, 19.4]], 32, WHITE).dome(0, 28.2, 6.6, 19.3, 5.4, 32, [0.47, 0.50, 0.50]).T(0, 28.2, [[1.1, 24.4], [1.1, 25.6], [0.9, 25.7], [0, 27]], 12, PALE);
  // the glass link, the glazed hall, the round glass gallery, the white box
  s.B(-3, 6, 3, 17.8, 13.4, { k: 2, w: TEALGLASS, rise: 1.3, ends: '11', ax: 'v', r: TEAL, ped: 0, over: 0.2 }).lift(-3, -6.4, 3, 6, 13.6, 1.2, 1.3, { r: TEAL, w: TEAL, ax: 'v', ends: '11', ped: 0, over: 0.2 });
  s.P([[-36.5, -6.6], [36, -6.6], [36, -35.4], [-36.5, -35.4]], 15, { k: 2, w: NAVY, r: GLASSROOF, par: 0.3, pw: GREY }); for (let u = -33; u < 36; u += 3) s.box(u - 0.07, -35, u + 0.07, -7, 15, 15.16, [0.24, 0.27, 0.32]); for (let u = -27; u < 24; u += 6) for (const v of [-16.4, -24]) s.box(u - 0.8, v - 0.8, u + 0.8, v + 0.8, 15, 15.4, PALE, [0.25, 0.3, 0.33]);
  s.drum(35.6, -28, 12.5, 0, 17.6, 32, { k: 2, w: [0.11, 0.24, 0.20] }).T(35.6, -28, [[12.8, 17.5], [12.8, 18], [0, 18.8]], 32, [0.13, 0.135, 0.16]); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; s.box(35.6 + 6.6 * Math.cos(a) - 5.8, -28 + 6.6 * Math.sin(a) - 0.09, 35.6 + 6.6 * Math.cos(a) + 5.8, -28 + 6.6 * Math.sin(a) + 0.09, 18.05, 18.62, [0.24, 0.24, 0.28], null, i * 22.5); }
  s.B(-70, -39.5, -10.4, -20, 19.6, { k: 6, w: [0.68, 0.62, 0.50], r: WHITE, par: 0.3 }).box(-40, -32, -25, -24.6, 19.6, 19.85, SOLAR).B(-64, -20, -37, -13, 14.6, { k: 6, w: PALE, r: GREY }).B(-81, -17, -64, -12.6, 18.4, { k: 6, w: PALE });
} },
{ n: 'Cathedral of the Good Shepherd', tiles: [0.34, 0.145, 0.10], whole: 1, at: [101, -55], turn: -37.2, of: [55], foot: [0, -22], make(s) {
  const W = { k: 7, w: CREAM }, P = { r: CLAY, w: WHITE };
  s.ring([[-23, -8.6], [27, -8.6], [27, 9.6], [-23, 9.6]], 0, 9.2, W); s.R(-31, -9, -22.8, 10, 9.4, 5.3, { ...P, ax: 'u', ends: '11' }).R(-22.8, -9, 30.4, 10, 9.4, 5.3, { ...P, ax: 'u', ends: '11', mon: [6, 0.6] }).portico(-31, -9, -22.8, 10, 9.4, 'u0', 6).portico(26.8, -9, 30.4, 10, 9.4, 'u1', 6);
  s.ring([[4.9, -14.6], [20.3, -14.6], [20.3, 15.4], [4.9, 15.4]], 0, 9.2, W); s.R(4.7, -18, 20.5, 0, 9.4, 4, { ...P, ax: 'v', ends: '10' }).R(4.7, 0, 20.5, 19, 9.4, 4, { ...P, ax: 'v', ends: '01' }).portico(4.7, -18, 20.5, -14.6, 9.4, 'v0', 5).portico(4.7, 15.4, 20.5, 19, 9.4, 'v1', 5);
  for (const [a, b, f] of [[-13.6, -8.4, 'v0'], [9.4, 14.6, 'v1']]) s.R(-12, f === 'v0' ? a : 2, -4, f === 'v0' ? -2 : b, 9.2, 2.7, { ...P, ax: 'v', ends: f === 'v0' ? '10' : '01' }).portico(-12, a, -4, b, 9.2, f, 3);
  // the steeple: a square base, an eight-sided lantern, a sharp spire
  s.box(20.2, -3.6, 27.6, 4.4, 8, 16.4, IVORY).box(19.9, -3.9, 27.9, 4.7, 16.4, 17, IVORY).Q(24, 0.4, 5.6, 17, 22.2, 0, { w: IVORY, k: 3, r: IVORY, over: 0.4 }).T(24, 0.4, [[2.6, 22.2], [2.4, 27], [2.8, 27], [2.8, 27.5]], 8, IVORY, 22.5).T(24, 0.4, [[2.35, 27.5], [0, 37]], 8, [0.62, 0.57, 0.47], 22.5).box(23.93, 0.33, 24.07, 0.47, 36.6, 39, GREY).box(23.4, 0.33, 24.6, 0.47, 38, 38.15, GREY);
} },
{ n: 'Old St Joseph’s Institution', whole: 1, at: [70, 88], turn: 49.9, of: [45, 53], foot: [-20, -8], make(s) {
  s.B(-6, -36.5, 20.4, 17.6, 8.8, clay(7, '00', { ax: 'v' }));
  s.S([[-32.5, -45], [-24, -44], [-16.5, -40], [-9.5, -34], [-1, -27]], 13.4, 9, 3.5).S([[-33, 26.5], [-24.5, 25], [-17, 20.8], [-9.5, 14], [-1, 7.5]], 13.4, 9, 3.5);
  s.B(-13, -13.4, 2, -4, 9.8, clay(2.6, '10', { ax: 'u' }));
  s.Q(7.4, -8.6, 7, 12, 16.6, 0, { r: WHITE }).drum(7.4, -8.6, 3.5, 16.6, 20.3, 8, { k: 3, w: WHITE, turn: 22.5 }).T(7.4, -8.6, [[4.1, 20.2], [4.1, 20.7]], 8, WHITE, 22.5).dome(7.4, -8.6, 3.9, 20.7, 3.7, 16, ZINC).T(7.4, -8.6, [[0.35, 24.2], [0.2, 25.4], [0, 26.6]], 6, WHITE);
  s.B(20, -15.4, 46.4, -1.2, 9.4, clay(3.2, '01', { ax: 'u' })).B(5.6, 22.4, 45.4, 35.6, 13, clay(3.4, '00', { mon: [6, 0.5] }));
  s.B(7.4, -54, 47, -38.4, 14.4, { ...H3, rise: 3.4, inset: 4 }).box(12.6, -47.8, 40.6, -43.4, 17.4, 17.9, GREY, DARK).plant(13, -47.6, 40, -43.6, 17.9, 9);
  s.B(33.4, 0, 44.6, 21, 8.8, { ...H3, r: PALE, par: 0.6 }).R(36, 2.4, 43.6, 19.4, 9, 2.6, { ends: '00' }).B(33.4, -37, 45.4, -16, 9, { ...H3, r: PALE, par: 0.6 }).R(36, -35.4, 44.4, -18, 9.2, 2.6, { ends: '00' });
} },
{ n: 'Cathedral rectory and archdiocese', at: [71, -86], turn: 51.1, of: [35, 42, 59], foot: [16, 0], make(s) {
  s.B(-11.5, 22.4, 15.4, 40, 9.2, clay(3.7, '00')).B(-7, 34, 9, 42.4, 9.2, clay(2.6, '00', { ax: 'u' })).Q(-10.6, 29, 4.6, 0, 9.8, 1.5, { r: WHITE, k: 3 });
  s.box(-24, 17, 15, 22, 3.1, 3.4, [0.50, 0.60, 0.56]).box(11.6, 0, 16, 17, 3.1, 3.4, [0.50, 0.60, 0.56]).cols(-22, 17.4, 14, 17.4, 9, 0.12, 0, 3.1);
  s.S([[-17.4, -2.4], [-17.4, 12.4], [8.4, 12.4], [8.4, -3.8]], 6.6, 3.2, 1.6, { r: [0.50, 0.51, 0.47] }).B(-17, -35.6, 6.6, -14.6, 8.4, clay(5.2, '00', { ax: 'v' })).B(-9.4, -43, -0.4, -30, 8.4, clay(2.9, '00', { ax: 'v' }));
} },
{ n: 'CHIJMES Hall', whole: 1, at: [206, -158], turn: -34.6, of: [110], foot: [-60, -13], make(s) {
  const W = { k: 7, w: PALE }, R = { r: LEAD, w: PALE }, v = -13;
  s.B(-48, v - 5.6, -12.5, v + 5.6, 14, { ...W, ...R, rise: 4.6, ends: '10', ax: 'u' }); s.L(-47.6, v - 9.2, -17, v - 5.6, 7.4, 9.6, 'v0', { ...W, ...R }).L(-47.6, v + 5.6, -17, v + 9.2, 7.4, 9.6, 'v1', { ...W, ...R });
  s.drum(-12.8, v, 5.4, 0, 13.8, 10, W).T(-12.8, v, [[5.8, 13.6], [0, 17.8]], 10, LEAD).drum(-11.6, v, 8.4, 0, 5.4, 14, { k: 3, w: PALE }).T(-11.6, v, [[8.7, 5.3], [5.2, 7]], 14, TEAL);
  for (const f of [-1, 1]) for (let i = 0; i < 6; i++) { const u = -44 + i * 5.2; s.box(u - 0.35, v + f * 9.4 - 0.5, u + 0.35, v + f * 9.4 + 0.5, -4, 8.8, WHITE).T(u, v + f * 9.4, [[0.42, 8.8], [0, 11]], 4, WHITE, 45); s.box(u - 0.2, v + f * 7.4 - 2, u + 0.2, v + f * 7.4 + 2, 9.6, 10.3, WHITE); }      // buttresses
  // the front with its steeple
  s.Q(-50, v, 5.8, 0, 19.4, 0, { w: WHITE, k: 7, r: WHITE, over: 0.3 }); for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(-50 + a * 2.8 - 0.5, v + b * 2.8 - 0.5, -50 + a * 2.8 + 0.5, v + b * 2.8 + 0.5, 14, 21, WHITE).T(-50 + a * 2.8, v + b * 2.8, [[0.65, 21], [0, 24.6]], 4, WHITE, 45);
  s.drum(-50, v, 2.5, 19.4, 24.4, 8, { k: 7, w: WHITE, turn: 22.5 }).T(-50, v, [[2.9, 24.2], [2.9, 24.7], [2.3, 24.8], [0, 37]], 8, [0.36, 0.41, 0.46], 22.5); for (const b of [-1, 1]) s.Q(-48.6, v + b * 6.9, 2.4, 0, 13, 0, { w: WHITE, k: 7, r: WHITE }).T(-48.6, v + b * 6.9, [[1.5, 13], [0, 19]], 8, [0.40, 0.45, 0.49]);
} },
{ n: 'Caldwell House', at: [206, -158], turn: -34.6, of: [106], foot: [-55, 20], make(s) {
  s.B(-48, 10, -30, 32.6, 8.8, { ...H3, rise: 2.8, inset: 5.6 }).B(-42, 16, -36, 26.6, 12.4, clay(2.2, '00', { z: 11.4 })).P(ccw([[-48, 15], [-52, 18], [-52, 24.6], [-48, 27.6]]), 8, { ...H3, r: PALE }).B(-30, 8.4, -24.6, 43, 8.6, { ...H3, r: [0.36, 0.48, 0.41] }).B(-34, 32, -29, 43, 8.4, clay(1.6, '01', { ax: 'v' }));
  s.B(-47.2, -3.6, -43, 10, 7.4, { k: 3, w: WHITE, rise: 1.2, ends: '00', ax: 'v', r: [0.36, 0.48, 0.41] }).B(-47.2, -46, -43, -22.4, 7.4, { k: 3, w: WHITE, rise: 1.2, ends: '00', ax: 'v', r: [0.36, 0.48, 0.41] });
} },
{ n: 'CHIJMES, the old dormitories', at: [206, -158], turn: -34.6, of: [145], foot: [20, 5], make(s) {
  s.B(-16.4, 23.6, 57, 39.2, 11, clay(3.5, '00')).B(40.6, -36, 56.6, 38, 11.2, clay(3.4, '00', { ax: 'v' })).B(3.4, 18, 11.6, 31, 11, clay(2.2, '00', { ax: 'v' }));
  for (const [a, b] of [[10, 18.4], [-17.4, -7.4]]) s.B(38.4, a, 58.6, b, 11.2, clay(2.3, '00', { ax: 'u' })); s.box(20, 10, 38, 11, 3, 3.3, WHITE).box(28, 8, 38, 20, 4.2, 4.5, WHITE, [0.55, 0.60, 0.62]).box(29, -22, 37, -4, 4.2, 4.5, WHITE, [0.55, 0.60, 0.62]);
  s.drum(31.6, -30, 7, 0, 3.6, 18, { k: 3, w: PALE }).T(31.6, -30, [[7.3, 3.5], [4.4, 4.4], [4.4, 3.8], [0, 3.8]], 18, [0.36, 0.48, 0.41]);
} },
{ n: 'CHIJMES, the arcade on Victoria Street', at: [206, -158], turn: -34.6, of: [147], foot: [80, 0], make(s) { s.B(68, -36, 76.4, 50, 4.2, clay(1.7, '00', { ax: 'v' })).B(-22, 43.6, 68, 48.6, 3.8, clay(1.2, '00', { ax: 'u' })); } },
{ n: 'CHIJMES, the gate wing', at: [206, -158], turn: -34.6, of: [95], foot: [-60, -36], make(s) { s.B(-76, -53, -65.6, -30, 5.2, clay(2.2, '00', { ax: 'v' })).B(-67, -52.6, 3, -43.6, 4.2, clay(1.8, '01', { ax: 'u' })); for (const [a, b] of [[-40, -13.6], [-11, 7]]) s.box(a, -40, b, -31.6, 4, 4.3, WHITE, [0.55, 0.60, 0.62]).cols(a + 0.4, -32, b - 0.4, -32, 5, 0.12, 0, 4); } },
{ n: 'SMRT Headquarters', at: [149, -233], turn: -29.4, of: [123], foot: [0, 0], make(s) {
  const G = (rise, ends, more) => ({ k: 0, w: GRANITE, rise, ends, ...more });
  s.S([[-67, -22], [-60.6, 5], [-54.4, 30.4]], 15, 14.5, 3.5, { k: 0, w: GRANITE }).B(-54, 7.4, -9.6, 20, 14.5, G(3.2, '10', { ped: 0 })).B(-69, -29.6, 14, -16.6, 14.5, G(3.5, '01', { ped: 0 })).B(11.4, -29.6, 66, -4.6, 14.5, G(7.2, '00')).B(11.6, -12, 19.6, 7.4, 14.5, G(3.2, '01', { ax: 'v', ped: 0 })).B(43.4, -12, 51.6, 6, 14.5, G(3.2, '00', { ax: 'v' })).B(58, -20, 76, -2, 14, G(3.6, '00'));
  s.drum(60.4, -14.4, 7.6, 0, 21.4, 8, { k: 0, w: GRANITE, turn: 22.5 }).T(60.4, -14.4, [[7.9, 21.2], [7.9, 22], [7, 22], [7, 21.6], [0, 21.6]], 8, PALE, 22.5).dome(60.4, -14.4, 4, 21.6, 2.6, 18, [0.60, 0.66, 0.72]); s.box(-5, -22, 11, -18, 17.2, 18.4, GREY).box(-57.6, 14, -51.6, 23, 17, 18.4, GREY); for (let i = 0; i < 4; i++) s.box(-45 + i * 9, 20.6, -37.4 + i * 9, 29.6, 0, 3.4, GREY, DARK);
} },
{ n: 'CHIJMES, the south block', at: [149, -233], turn: -29.4, of: [140], foot: [34, 5], make(s) { s.B(13, 30, 54.6, 51.6, 15, clay(5.4, '11', { ax: 'u', ped: 0 })).B(13.2, 14, 22.6, 36, 15, clay(3, '00', { ax: 'v' })).B(31, 20, 40, 36, 15, clay(3, '00', { ax: 'v' })).B(45, 13.6, 54.4, 36, 15, clay(3, '00', { ax: 'v' })); } },
{ n: '', at: [149, -233], turn: -29.4, of: [163], foot: [66, 30], make(s) { s.B(68, 19, 80.6, 49, 14.6, { k: 0, w: GRANITE, rise: 4, ends: '00', ax: 'v' }).box(55, 21, 68, 23.4, 13, 14.2, PALE); } },
{ n: 'YMCA', at: [-244, 121], turn: -38.5, of: [17, 20], foot: [0, 13], make(s) {
  const W = { k: 1, w: WHITE };
  s.P([[-23.6, -31], [-11.6, -26], [24, -9], [28.4, -6], [28.4, 9.4], [-23.6, 9.4]], 9.6, { k: 5, w: WHITE, r: GREY }).B(-23.6, 5.4, 28.4, 9.4, 14.6, { k: 0, w: WHITE, r: GREY }).B(-23.6, -8, 28.4, 5.5, 33, { ...W, z: 9, par: 1.4, r: CONC });
  s.box(1, -5.4, 26.6, 3.4, 33, 33.5, [0.62, 0.56, 0.46]).box(2.4, -4.4, 25, 2.4, 33.4, 33.6, POOL).B(-11.6, 0, -1, 7, 36.4, { k: 6, w: WHITE, z: 9, r: GREY }).box(-7.4, 6.9, -6, 7.1, 13, 33, DARK).box(-16.6, -8.2, -0.6, -0.4, 35.2, 35.5, GREY, SOLAR).box(-23.4, -8.2, -16.6, -0.4, 35.2, 35.5, GREY, [0.30, 0.22, 0.18]);
  s.B(-23.6, -26, -11.6, -8, 28.6, { ...W, z: 9 }).box(-21, -17.6, -13, -10, 28.6, 31, WHITE).box(-17, -24, -13, -21, 28.6, 32, GREY).B(-23.6, -30, -20.4, -25, 31.6, { k: 6, w: WHITE }).B(-4, -17, 12.6, -8, 18, { k: 6, w: WHITE, z: 9, r: [0.58, 0.61, 0.63], par: 0.2 }).B(-11.6, -20, -4, -8, 14.8, { k: 6, w: PALE, z: 9, r: BROWN, par: 0.2 });
  s.B(28.4, -1.4, 35.4, 2, 35, { k: 6, w: WHITE, r: PALE }).P([[29.4, 2], [34.6, 2], [34.6, 5], [32.6, 7.6], [29.4, 7.6]], 20.6, { k: 6, w: WHITE, r: BROWN }).box(-11, 9.4, 4, 11.6, 5.4, 6.4, TEAL);
} },
{ n: 'Orchard Road Presbyterian Church', tiles: [0.34, 0.145, 0.10], whole: 1, at: [-318, 141], turn: -38.4, of: [43, 46], foot: [-5, 27], make(s) {
  s.B(-11, -18.4, 0, 19, 9, { k: 7, w: WHITE, rise: 3.8, ends: '11', ax: 'v' }).L(0, -18.4, 5.8, 19, 5, 8.4, 'u1', { k: 3 }).L(-16.8, 0.6, -11, 19, 5, 8.4, 'u0', { k: 3 }).L(-13.6, -18.4, -11, 0.6, 6.6, 8.4, 'u0', { k: 3 });
  s.B(-9.8, 17, -1.2, 23.4, 5, { k: 3, w: WHITE, rise: 2.6, ends: '01', ax: 'v' }).box(-8, 17.4, -3, 19.6, 9, 14, WHITE).T(-5.5, 18.5, [[1.6, 14], [1.3, 15.6]], 4, WHITE, 45).T(-5.5, 18.5, [[1.2, 15.6], [0, 20]], 4, WHITE, 45);
} },
{ n: 'Orchard Road Presbyterian Church, the hall', tiles: [0.34, 0.145, 0.10], at: [-318, 141], turn: -38.4, of: [31, 33, 34, 36], foot: [10, 20], make(s) {
  s.B(13, 20, 36, 31.4, 4, { k: 5, w: WHITE, rise: 2, inset: 3 }).B(14.4, 13, 35.6, 22, 9.6, { k: 1, w: WHITE, rise: 2.6, ends: '01', ax: 'v' }).P([[14.4, 14.2], [36, 14.2], [36, -2], [16, -10], [14.4, -9]], 12.4, { k: 1, w: WHITE, par: 0, r: CLAY }).R(14.4, -4, 36, 14.2, 12.4, 3.4, { ax: 'v', ends: '01' }).B(5.6, -7, 15, 3.4, 9.6, { k: 1, w: WHITE, rise: 3, ends: '00', ax: 'u' });
} },
{ n: '', tiles: [0.34, 0.145, 0.10], at: [-318, 141], turn: -38.4, of: [51, 52, 57], foot: [-22, -8], make(s) { s.P([[-30.4, -31], [-13.6, -31], [-13.6, -11.6], [-30.4, -11.6]], 3.8, { k: 3, w: WHITE, r: PALE }).B(-29, -30, -13.6, -20, 6, clay(2.6, '00')).B(-26, -24, -16.4, -15, 6, clay(2.6, '01', { ax: 'v' })).B(-37, -38, -30.4, -20.6, 3.8, clay(1.6, '00', { ax: 'v' })).B(-27, -37, -15, -31.4, 6.6, { k: 6, w: PALE, rise: 0.8, ends: '11', r: PALE, ped: 0 }); } },
{ n: 'Wesley Methodist Church', at: [-315, 60], turn: -33.4, of: [19, 22, 23, 25, 26, 28, 32], foot: [0, 24], make(s) {
  const br = [0.42, 0.17, 0.125], W = { k: 7, w: br };
  s.B(-7, 2.4, 27, 13.6, 7.4, { ...W, rise: 4.6, ends: '10', ax: 'u' }).B(17, -1, 29, 29.4, 7.6, { ...W, rise: 4, ends: '01', ax: 'v' }).B(-6, 13.6, 17, 20, 2.8, { k: 3, w: br, rise: 0.8, r: PINKROOF, ends: '11', ped: 0 }).B(29, 4, 36.4, 23, 2.4, { k: 3, w: br, r: PINKROOF });
  s.Q(29, 13.6, 4.6, 0, 15.6, 0, { w: br, k: 7, r: [0.46, 0.60, 0.50], over: 0.3 }).box(26.4, 11, 31.6, 16.2, 15.6, 16.4, WHITE, [0.46, 0.60, 0.50]).box(26.5, 11.1, 31.5, 16.1, 9.4, 9.9, WHITE).Q(-4.6, 15.4, 3.8, 0, 11, 0, { w: WHITE, k: 7, r: PALEGREEN });
  s.B(-21, -17.6, 28, 1.6, 9.6, { k: 0, w: WHITE, r: PALE }).B(-18, -15, -6, 17.4, 12.6, { k: 0, w: WHITE, r: TEAL, rise: 1.6, ends: '11', ax: 'v', ped: 0 }).B(31, -10, 38, 4, 13.4, { k: 1, w: WHITE, r: PALE });
} },
{ n: 'Wesley Methodist Church, the new block', at: [-315, 60], turn: -33.4, of: [38], foot: [-20, 26], make(s) {
  const g = [0.42, 0.60, 0.42]; s.P([[-44, 1], [-30, 9], [-19, -4], [-27, -17], [-44, -17]], 18.6, { k: 0, w: [0.62, 0.42, 0.38], r: g, pw: WHITE }).P([[-27, -9], [-20, -11], [-16, -3.6], [-23, -0.6]], 22, { k: 6, w: WHITE, r: [0.50, 0.70, 0.44] }).B(-47, -6, -41, 0, 21, { k: 6, w: WHITE, r: [0.50, 0.70, 0.44] }).drum(-46, -8, 6, 0, 7, 20, { k: 0, w: WHITE }).T(-46, -8, [[6, 7], [0, 7]], 20, PALE).P([[-31, 7], [-22, 13], [-18, 11], [-18, 0], [-23, -1]], 13, { k: 0, w: WHITE, r: CONC });
} },
{ n: 'Peranakan Museum', at: [-122, -237], turn: -30, of: [56], foot: [18, -20], make(s) {
  const W = { k: 3, w: PALEGREEN }; s.B(-16, -35.6, 11.4, -7.4, 14, { ...W, rise: 3.4, inset: 8.6 }).box(-6, -24, -0.6, -18.4, 17, 18.6, PALE, [0.42, 0.41, 0.36]); for (const v of [-11.4, -31.4]) s.drum(11.4, v, 4.6, 0, 14, 8, { ...W, turn: 22.5 }).T(11.4, v, [[5.2, 13.8], [0, 17]], 8, CLAY, 22.5); s.cols(13.4, -26, 13.4, -17, 4, 0.3, 0, 13, PALEGREEN).box(11.4, -27, 14, -16, 8.6, 9.2, PALEGREEN).box(11.4, -27, 14, -16, 4.2, 4.8, PALEGREEN);
  s.B(-31, -37, -17.4, -6.6, 13.6, { ...W, rise: 3, ends: '00', ax: 'v' }).box(-24.6, -29, -16.4, -13.6, 15, 17.2, WHITE, [0.62, 0.65, 0.67]);
} },
{ n: 'The Substation', at: [-122, -237], turn: -30, of: [47], foot: [19, 4], make(s) { s.B(4.6, -2.4, 16.4, 11.8, 11, { k: 4, w: IVORY, rise: 3.4, ends: '11', ax: 'v' }).B(-23, -3, 4.6, 7, 8.8, { k: 6, w: PALE, rise: 1.8, ends: '11', ax: 'u', r: GREY, ped: 0 }).box(-2, -2.8, 4.6, 6.8, 9.4, 10.4, WHITE).B(-28, -3, -23, 10, 7.6, { k: 6, w: PALE, r: GREY }).B(-3.6, 7, 4.6, 11.8, 8.4, { k: 4, w: IVORY, rise: 1.6, ends: '10', ax: 'u' }).B(-23, 7, -3.6, 11, 5, { k: 6, w: PALE, r: BROWN }); } },
{ n: 'Shophouses on Armenian Street', at: [-122, -237], turn: -30, of: [37], foot: [19, 28], make(s) {
  s.B(3, 12.2, 16.4, 22, 7.2, { k: 4, w: WHITE, rise: 2.6, ends: '11', ax: 'v', ped: 0 }).B(-7, 12.2, 3, 22, 6, { k: 4, w: WHITE, rise: 1.8, ends: '11', ax: 'v', ped: 0 }).box(0, 15, 3, 19, 7, 7.8, [0.45, 0.55, 0.55]); for (const [a, b, h] of [[22.4, 29.2, 8.4], [29.2, 36, 8]]) s.B(-2, a, 16.4, b, h, { k: 4, w: [0.72, 0.56, 0.38], rise: 3.2, ends: '11', ax: 'v' }); s.B(-9, 30, -2, 36, 5.4, { k: 4, w: WHITE, rise: 1.6, ends: '10', ax: 'u' });
  s.B(-28, 27, -13, 35, 4, { k: 6, w: RED, r: [0.62, 0.12, 0.12], par: 0.2 }).B(-22.6, 15, -15.6, 26, 4.2, { k: 6, w: PALE, rise: 1.4, ends: '11', r: [0.28, 0.04, 0.06], ped: 0 });
} },
{ n: 'Vanguard Building', at: [-48, -253], turn: -28.6, of: [41], foot: [-38, 30], make(s) {
  const f = [[-34.4, 14], [-12.4, 14], [-12.4, 52], [-27, 52], [-31.4, 49.8], [-34, 46], [-34.4, 42]]; s.P(f, 14.6, { k: 1, w: CREAM, r: [0.10, 0.115, 0.10] }); for (const z of [9.2, 4.6]) s.ring(f.map(([u, v]) => [u + (u < -23 ? -0.12 : 0.12), v + (v > 33 ? 0.12 : -0.12)]), z, z + 0.6, { k: 6, w: [0.52, 0.10, 0.09] });
  s.B(-19.4, 14.4, -12.6, 39, 16.6, { z: 14, k: 6, w: PALE, rise: 1, ends: '11', ax: 'v', r: [0.27, 0.38, 0.29], ped: 0 }).box(-32, 20, -24, 25, 14.6, 17.4, [0.62, 0.32, 0.27]).box(-30, 14.6, -21, 18, 14.6, 17.6, PALE, [0.27, 0.38, 0.29]);
} },
{ n: 'Wilmer Place', at: [-48, -253], turn: -28.6, of: [54], foot: [-38, 0], make(s) { s.P([[-34.4, -16.6], [-12.4, -16.6], [-12.4, 13.2], [-34.4, 13.2]], 14.4, { k: 1, w: CREAM, r: PALE }).R(-33.4, 2.6, -13.2, 12.4, 14.5, 2.9).R(-33.4, -16, -13.2, -6.2, 14.5, 2.9).drum(-28.8, -1.8, 3.7, 14.4, 17, 12, { k: 6, w: WHITE }).dome(-28.8, -1.8, 3.8, 17, 1.4, 16, [0.55, 0.66, 0.72]).box(-24.4, -6, -13, 2.4, 14.4, 18.2, WHITE, [0.45, 0.45, 0.43]); } },
{ n: 'The block south of Wilmer Place', at: [-48, -253], turn: -28.6, of: [74], foot: [-38, -30], make(s) {
  const W = { k: 1, w: WHITE }; s.B(-34.4, -36.4, -24, -16.8, 15.4, { ...W, rise: 2.2, ends: '11', ax: 'v' }).B(-24, -22.4, -12.4, -16.8, 15, { ...W, r: PALE }).B(-26.6, -36.4, 20.6, -26.8, 26.6, { k: 0, w: [0.40, 0.42, 0.42], rise: 1.6, ends: '11', ax: 'u', r: [0.52, 0.51, 0.49], ped: 0 });
  s.P([[-34.4, -49], [-31, -52], [-12.4, -52], [-12.4, -36.4], [-34.4, -36.4]], 17.4, { ...W, r: PALE }).R(-34, -47, -22.4, -36.6, 17.6, 4.6, { ax: 'v', ends: '11' }).R(-33, -51.8, -12.6, -47, 17.4, 1.8).box(-21, -46, -13, -39.6, 17.4, 20, PALE, GREY); for (let i = 0; i < 5; i++) s.B(-7.6 + i * 5.84, -52, -1.76 + i * 5.84, -39.6, 17.4, { ...W, rise: 5, ends: '11', ax: 'u', over: 0.3 });
} },
{ n: 'Stamford Place', at: [-48, -253], turn: -28.6, of: [69], foot: [40, 0], make(s) {
  const W = { k: 0, w: BROWN }; s.P([[-4, 19], [-1, 16.4], [26.8, 16.4], [36, 16.4], [36, 45], [31, 51], [-1, 51], [-4, 48]], 17, { ...W, r: GREY, par: 0 }).P([[26.8, 17], [26.8, -50.6], [34, -50.6], [38, -45], [36, -26], [36, 17]], 17, { ...W, r: GREY, par: 0 });
  s.R(-3.4, 44.8, 33, 50.8, 17, 2.2).R(-3.8, 16.6, 2.2, 49, 17, 2.2, { ax: 'v' }).R(26.8, -46, 36, 48, 17, 3, { ax: 'v' }).R(-3, 16.6, 10.6, 22, 17, 2.2).R(20.6, 16.6, 32, 22, 17, 2.2).B(4, 26, 29, 44.4, 18.6, { z: 17, k: 6, w: BROWN, r: [0.38, 0.17, 0.12], rise: 1.2, inset: 5 }).box(8, 33, 12.4, 38, 19, 21, PALE, WHITE).box(14, 32, 21.4, 38.4, 19, 21.6, GREY, DARK);
  s.Q(30.4, 44.6, 8, 0, 25, 5.4, { turn: 45, w: BROWN, k: 0 }).Q(32.4, -44.8, 7.6, 0, 22, 5, { turn: 45, w: BROWN, k: 0 }); for (const [u, v, z, d] of [[30.4, 44.6, 22.6, 4.1], [32.4, -44.8, 19.6, 3.9]]) for (let i = 0; i < 4; i++) { const a = (i * 90) * Math.PI / 180 + 0.7854, x = u + Math.cos(a) * d, y = v + Math.sin(a) * d; s.box(x - 0.06, y - 1.3, x + 0.06, y + 1.3, z - 1.3, z + 1.3, WHITE, null, i * 90 + 45); }      // the clock faces
} },
{ n: 'The block behind Stamford Place', at: [-48, -253], turn: -28.6, of: [68], foot: [-6, -7], make(s) { s.B(-2.6, -22, 22, 7.4, 32.4, { k: 6, w: CREAM, r: [0.60, 0.25, 0.24] }).box(-2.4, -21.6, 4.6, 7, 32.4, 33, GREY).box(-0.4, -19, 4, -10, 33, 36.4, [0.48, 0.52, 0.54]).box(-0.4, -7, 4, 1.4, 33, 36.4, GREY); for (const z of [28, 18, 9]) s.ring([[-2.7, -22.1], [22.1, -22.1], [22.1, 7.5], [-2.7, 7.5]], z, z + (z === 18 ? 1.8 : 0.7), { k: 6, w: [0.45, 0.05, 0.06] }); } },
{ n: 'The Capitol Kempinski Hotel', at: [99, -314], turn: -32.2, of: [102], foot: [-50, 32], make(s) {
  s.P([[-81, -6.4], [-46.6, -6.4], [-46.6, 29], [-76, 29], [-79.6, 27.4], [-81, 24]], 15.6, { ...H3, r: PALE, par: 0.5 }).R(-80, -5.6, -47, 27.6, 15.8, 3.2, { inset: 11 }).B(-69.6, 4.6, -56.6, 17, 18.6, clay(2.8, '00', { z: 18, over: 0.4 }));
  s.B(-46.6, 10.4, -20, 29, 15.6, { ...H3, r: PALE, par: 0.4 }); for (let i = 0; i < 5; i++) s.R(-46.6 + i * 5.32, 10.6, -41.28 + i * 5.32, 28.6, 15.7, 4.6, { ax: 'u', ends: '11', over: 0.2 }); s.B(-45, -7.6, -19.4, 9.6, 26.6, { k: 2, w: [0.55, 0.60, 0.60], r: [0.58, 0.60, 0.57], par: 0.4 }); for (let i = 1; i < 8; i++) s.box(-45 + i * 3.2 - 0.12, -7.4, -45 + i * 3.2 + 0.12, 9.4, 26.6, 26.9, WHITE);
} },
{ n: 'Capitol Building', at: [99, -314], turn: -32.2, of: [155], foot: [20, 33], make(s) { s.S([[-14, 21.4], [50, 19.4], [60, 15.4], [67.4, 8.4], [71, -4], [72, -33]], 13.6, 15.6, 5.4, { ends: '11' }).S([[-14, 28.6], [52, 26.6]], 1.2, 12, 0, { k: 6, w: WHITE, r: LAWN, z: 11, par: 0.2 }); } },
{ n: 'Capitol galleria', at: [99, -314], turn: -32.2, of: [150], foot: [-16, 0], make(s) { s.P([[-8, 13.6], [52, 12], [62, 2], [64.4, -28], [43, -33], [42, -16], [36, -10], [-8, -11]], 21.6, { k: 2, w: NAVY, r: GLASSROOF, par: 0.3, pw: PALE }); for (let u = -5; u < 40; u += 3) s.box(u - 0.08, -10, u + 0.08, 12.6, 21.6, 21.8, [0.40, 0.46, 0.52]); for (let v = -29; v < -12; v += 3) s.box(43.4, v - 0.08, 63, v + 0.08, 21.6, 21.8, [0.40, 0.46, 0.52]); } },
{ n: 'Capitol Theatre', at: [99, -314], turn: -32.2, of: [149], foot: [-16, -20], make(s) { s.B(-13, -36, 1, -12, 30, clay(4, '00', { ax: 'v', k: 6 })).P([[1, -35], [42, -33], [42, -16], [36, -11], [1, -12]], 22, { k: 6, w: WHITE, r: DARK }).box(14, -26, 18.6, -21, 22, 24, WHITE); } },
{ n: 'Pullman Singapore Hill Street', at: [99, -314], turn: -32.2, of: [113], foot: [-70, -12], make(s) { s.B(-64, -40, -37, -12, 71, { k: 0, w: [0.42, 0.44, 0.46], r: PALE, par: 1.6 }).box(-49.6, -40.3, -46.4, -11.7, 6, 73, [0.35, 0.07, 0.07]).box(-60, -36, -41, -16, 71, 75, WHITE).B(-37, -50, -18.6, -12, 14, { k: 5, w: PALE, r: GREY }).B(-79, -58, -66, -32, 21.6, { k: 0, w: WHITE, r: PALE }); } },
{ n: 'The L-shaped block on Queen Street', at: [164, 42], turn: -40.6, of: [99], foot: [-35, 45], make(s) { s.S([[-29.4, 29.6], [7.2, 29.6], [7.2, 61]], 11.4, 14.4, 3, { k: 0, w: WHITE }).B(-5.4, 53.4, 0.4, 60, 20, { k: 6, w: [0.72, 0.42, 0.13], r: BROWN }).box(-21, 52, -6, 60, 3.6, 5, [0.48, 0.08, 0.06]).cols(-20, 52.6, -7, 52.6, 3, 0.15, 0, 3.6).T(-10.4, 45, [[7.4, 3.4], [3.2, 5], [0.3, 8]], 6, WHITE).box(-30, 26, -29.6, 33, 5, 12, [0.72, 0.55, 0.05]); } },
{ n: 'Kum Yan Methodist Church', at: [164, 42], turn: -40.6, of: [84], foot: [-34, 5], make(s) {
  const W = { k: 0, w: CREAM }; s.B(-12.6, -7.6, 13.6, 8.6, 20.4, { ...W, r: [0.05, 0.27, 0.62], par: 1.2 }); for (const a of [-11.6, 6.4]) s.box(a, -1.8, a + 6.2, 2.4, 20.42, 20.5, [0.42, 0.06, 0.07]); s.T(0.4, 0.4, [[1.6, 20.52], [0, 20.53]], 18, [0.42, 0.06, 0.07]); for (const [a, b, c, d] of [[-12, -6.8, 13, -6.6], [-12, 7.6, 13, 7.8], [0.3, -6.8, 0.5, 7.8]]) s.box(a, b, c, d, 20.42, 20.51, WHITE);
  s.B(-6, 8.6, 7.4, 19.6, 22.6, { ...W, rise: 1.8, ends: '11', ax: 'u', r: [0.60, 0.65, 0.70], ped: 0 }).B(-9.4, 8.6, -6, 19.6, 25.4, { ...W, r: GREY }).B(-21, 8.6, -9.4, 19.6, 20, { ...W, r: CONC }).B(7.4, 8.6, 13.6, 14, 23, { ...W, r: PALE }).B(-27, -8, -12.6, 20.6, 12, { ...W, r: LAWN }).B(-20.6, -4, -14, 8, 15.6, { k: 0, w: IVORY, r: WHITE }).B(-25.4, 9.6, -19.4, 14.4, 27, { k: 6, w: CREAM, r: GREY }).B(-19, -8, -13, -4, 23, { k: 6, w: CREAM, r: PALE });
} },
{ n: 'NTUC Trade Union House', at: [164, 42], turn: -40.6, of: [65], foot: [-30, -20], make(s) {
  const D = [0.115, 0.125, 0.15]; s.P([[-24.4, -47], [-14.6, -56.8], [-6.4, -56.8], [-6.4, -28.6], [-24.4, -28.6]], 31, { k: 2, w: TEALGLASS, r: [0.52, 0.46, 0.38], pw: D }).P([[-24.4, -28.6], [-24.4, -20], [-21.6, -17], [3.6, -17], [3.6, -40], [-6.4, -40], [-6.4, -28.6]], 39.6, { k: 2, w: D, r: [0.20, 0.21, 0.24], pw: D }).B(-6.4, -52.6, 3.6, -40, 35, { k: 6, w: D, r: GREY }).plant(-5.6, -51, 3, -41, 35, 7).B(-6.4, -56.8, 3.6, -52.6, 6, { k: 2, w: TEALGLASS, r: TEAL });
  s.box(-20.6, -51.3, -18.4, -51.1, 22, 28, WHITE, null, -45).box(-22.4, -48.6, -21.2, -48.4, 22, 28, WHITE, null, -45);
} },
{ n: '', at: [189, 21], turn: -38.7, of: [78], foot: [-12, -60], make(s) {      // the grey block between the Union House and the Admin tower
  const G = [0.30, 0.31, 0.32]; s.B(-28.4, -52.6, 3, -16.6, 38, { k: 0, w: [0.26, 0.28, 0.30], r: GREY, par: 0 }).P([[-28.4, -16.6], [3, -16.6], [3, -52], [-18, -52], [-18, -41.4], [-28.4, -41.4]], 43.6, { z: 38, k: 2, w: NAVY, r: G, par: 0.3, pw: G }).B(-28.4, -56.6, 3, -52.6, 34.6, { k: 0, w: [0.26, 0.28, 0.30], r: BROWN });
  for (const [a, b, c, d] of [[-28.4, -56.6, 3, -55.8], [-28.4, -56.6, -27.6, -41], [-23.6, -56, -23, -41.4], [-28, -49, -18, -48.4], [-28, -45, -18, -44.4]]) s.box(a, b, c, d, 42.8, 43.8, [0.60, 0.61, 0.60]); for (const u of [-28, -18, -7.6, 2.6]) s.box(u - 0.4, -56.6, u + 0.4, -55.8, 34, 43, [0.60, 0.61, 0.60]); for (let i = 1; i < 6; i++) s.box(-28 + i * 5.2 - 0.06, -41 + (i > 1 ? -10.6 : 0), -28 + i * 5.2 + 0.06, -17, 43.6, 43.72, [0.42, 0.43, 0.44]);
} },
{ n: '', at: [164, 42], turn: -40.6, of: [58], foot: [-31, -44], make(s) { s.B(-35, -56, -28, -31.6, 3.8, { k: 5, w: GREY, r: CONC, par: 0.2 }); } },
{ n: 'Rendezvous Hotel', at: [-108, 228], turn: -38.8, of: [49], foot: [0, -36], make(s) {
  s.P([[-40, -21], [-29, -32], [2, -32], [2, 10], [-25, 18], [-40, 18]], 13.4, { k: 3, w: IVORY, r: [0.17, 0.20, 0.15] }).box(-37, -20, -32, -10, 13.4, 15.4, WHITE).box(-20, -30, -12, -26, 13.4, 15, WHITE).B(-39.4, 18, -31.6, 34, 13.6, { k: 3, w: IVORY, r: TEAL, par: 0.4 });
  s.P([[-25.6, 8.6], [-12, 8.6], [-4, 2], [1, -6], [1, -17.4], [-11, -17.6], [-26.6, -2]], 31.4, { z: 13, k: 2, w: [0.40, 0.43, 0.42], r: [0.18, 0.31, 0.32], pw: WHITE }).box(-29.6, -11, -8, -9.4, 18, 32, WHITE, null, -45).on(31.4, () => s.dome(-11.4, -3.2, 6.3, 31.6, 6.4, 24, [0.16, 0.30, 0.31]).T(-11.4, -3.2, [[6.6, 31.4], [6.6, 32]], 24, WHITE));
  s.S([[-25.4, 12.8], [-17, 12.6], [-9.4, 9.8], [-2.8, 4.6], [2.4, -3], [5.4, -12]], 9.2, 47.6, 0, { k: 1, w: WHITE, r: CONC, par: 1.2 }).P([[1, -27.6], [46, -27.6], [49.6, -24], [49.6, 5], [46, 8.6], [32.6, 8.6], [32.6, -10], [1, -10]], 47.6, { k: 1, w: WHITE, r: CONC, par: 1.2 }).box(32, 2.6, 42, 8.4, 47.6, 50.4, WHITE).box(1.4, -27, 6, -11, 47.6, 50, WHITE);
  for (let i = 0; i < 10; i++) s.box(8 + i * 4.2, -27, 8.25 + i * 4.2, -10.6, 48.6, 48.9, WHITE); for (let i = 0; i < 4; i++) s.box(7, -26 + i * 4.6, 49, -25.75 + i * 4.6, 48.6, 48.9, WHITE);
  s.S([[-17, 21.6], [-8, 20.4], [0, 15.4], [4.4, 9]], 8, 7, 0, { k: 2, w: TEALGLASS, r: TEAL, par: 0.2 }).B(7.6, -10, 32.6, 8.6, 11, { k: 5, w: WHITE, r: LAWN }).box(12.6, -7.4, 27.4, 0, 11, 11.3, [0.55, 0.42, 0.33]).box(13.6, -6.6, 26.6, -0.8, 11.2, 11.4, [0.03, 0.27, 0.30]);
} },
{ n: '', at: [-108, 228], turn: -38.8, of: [27], foot: [50, -8], make(s) { s.B(51, -22.6, 58.6, 8, 5.6, { k: 2, w: NAVY, r: GREY, par: 0.3 }).B(52.4, 8, 57.4, 36, 6, { z: 5, k: 6, w: GREY, r: PALE, par: 0.2 }); } },
{ n: 'Lazada One', at: [-12, 156], turn: -34, of: [29], foot: [0, -38], make(s) {
  const f = [[-30, 6.4], [41, 0.8], [38.6, -36], [-32, -30]]; s.P(f, 41, { k: 2, w: [0.055, 0.075, 0.12], r: OLIVE, pw: PALE }).box(-17, -18, 25, -10, 41, 44.6, [0.62, 0.63, 0.58], [0.26, 0.27, 0.29]);
  f.forEach((p, i) => { const q = f[(i + 1) % 4], n = i % 2 ? 3 : 5; for (let j = 0; j < n; j++) s.cols(p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n, 0, 0, 1, 0.95, 0, 42.6, [0.68, 0.70, 0.72]); });      // the round white piers
  s.P([[-13, 5], [41, 1], [41, 13], [-4, 18], [-13, 14]], 22.6, { k: 0, w: PALE, r: CONC }).plant(-8, 4, 38, 12, 22.6, 9).P([[-38.6, -29], [-36, -30], [-32, -30], [-30, 6], [-28, 18], [-34, 18]], 4.6, { k: 5, w: DARK, r: GLASSROOF, par: 0 }).P([[41, 13], [46, 10], [46, -4], [42, -30], [38.6, -36], [41, 1]], 4.6, { k: 5, w: DARK, r: GLASSROOF, par: 0 });
} },
{ n: '', at: [-12, 156], turn: -34, of: [44], foot: [-20, 42], make(s) { s.B(-26, 17, -13, 38.4, 12.6, { k: 5, w: PALE, r: [0.22, 0.30, 0.27] }).B(-13, 17, -3.4, 38.4, 20.6, { k: 5, w: PALE, r: PALE }); for (let i = 0; i < 3; i++) s.box(-23, 19 + i * 6.4, -17, 23 + i * 6.4, 12.6, 16.4, GREY, DARK); s.box(-12, 32, -5, 37.6, 20.6, 22.6, WHITE); } },
{ n: '', at: [-12, 156], turn: -34, of: [50], foot: [22, 46], make(s) { s.B(9.4, 27.6, 35, 41.6, 26.4, { k: 1, w: [0.60, 0.51, 0.40], r: [0.55, 0.48, 0.40] }).R(21.6, 28.4, 33.4, 35.6, 27, 1.8).box(21.6, 28.4, 33.4, 35.6, 26.4, 27, BROWN); } },
{ n: 'Church of Saints Peter and Paul', whole: 1, at: [119, 133], turn: -41.7, of: [76], foot: [20, 6], make(s) {
  const W = { k: 7, w: WHITE }, R = { r: SLATE }; s.B(-36, 0, 6, 12.6, 10.4, { ...W, ...R, rise: 5.8, ends: '01', ax: 'u' }).B(-35, -5, -24.4, 6, 10.4, { ...W, ...R, rise: 5.6, ends: '10', ax: 'v' }).B(-35, 6, -24.4, 18.4, 10.4, { ...W, ...R, rise: 5.6, ends: '01', ax: 'v' });
  s.B(-39, 13.4, -35, 18, 8.4, { ...W, r: PALE }).B(-39, -5, -35, 0, 8.4, { ...W, r: PALE }).drum(-37, 6.3, 5.4, 0, 10, 10, W).T(-37, 6.3, [[5.8, 9.8], [0, 15.6]], 10, SLATE).B(6, 0, 10.6, 12.6, 6.6, { k: 3, w: WHITE, r: PALE });
  s.Q(3, 6.3, 5.2, 0, 19.4, 0, { ...W, r: WHITE, over: 0.3 }); for (const a of [-1, 1]) for (const b of [-1, 1]) s.T(3 + a * 2.4, 6.3 + b * 2.4, [[0.5, 19], [0.5, 20.4], [0, 22.6]], 4, WHITE, 45); s.drum(3, 6.3, 2.2, 19.4, 21, 8, { k: 6, w: WHITE, turn: 22.5 }).T(3, 6.3, [[2.5, 21], [1.3, 24], [0, 31]], 8, SLATE, 22.5).box(2.94, 5.6, 3.06, 7, 32, 32.12, GREY).box(2.94, 6.24, 3.06, 6.36, 30.6, 33, GREY); for (const v of [0.4, 12.2]) s.box(9.6, v - 0.6, 10.8, v + 0.6, 0, 9, WHITE).T(10.2, v, [[0.7, 9], [0, 12]], 4, WHITE, 45);
} },
{ n: 'Carlo Catholic Society', at: [119, 133], turn: -41.7, of: [70], foot: [0, -3], make(s) { s.B(-18.6, -12, 27, -5, 10, { k: 0, w: PALE, rise: 1.6, ends: '11', ax: 'u', r: [0.42, 0.44, 0.50], ped: 0 }).B(10, -16.6, 27, -12, 10, { k: 0, w: PALE, r: [0.42, 0.44, 0.50], par: 0.3 }).B(27, -15.6, 44, -5, 10.6, { k: 1, w: WHITE, r: GREY }).box(31.6, -15.6, 35, -5, 10.6, 13.6, WHITE).B(-20.6, -18, -10.4, -12, 10, { k: 1, w: WHITE, r: PALE }).box(-17, -17, -13.4, -13, 10, 10.6, SOLAR); } },
{ n: '', at: [119, 133], turn: -41.7, of: [93], foot: [40, 5], make(s) { s.B(35.6, 8, 46, 21.4, 3.4, clay(2.8, '00', { k: 5 })); } },
{ n: 'Registry of Marriages', at: [-267, -249], turn: 14, of: [64], foot: [12, -12], make(s) {
  s.L(-15, 10, 5.6, 30, 5.6, 15.6, 'v1', { k: 0, w: WHITE }).L(-15, -17, 5.6, 2.6, 6, 15.6, 'v0', { k: 0, w: WHITE }).B(-24, 2.6, 5.6, 10, 10.4, { k: 6, w: WHITE, rise: 1.4, ends: '11', ax: 'u', r: [0.52, 0.12, 0.10], ped: 0 }).B(-24, -3, -15, 16, 10, { k: 6, w: WHITE, r: [0.52, 0.12, 0.10] });
  for (let i = 0; i < 5; i++) { const u = -15 + i * 5.15; for (const [a, b, h] of [[10, 30, 5.6], [2.6, -17, 6]]) { const q = [[u - 0.22, a, 15.85], [u + 0.22, a, 15.85], [u + 0.22, b, h + 0.3], [u - 0.22, b, h + 0.3]].map(p => s.at(...p)); s.top.quad(...q, WHITE); } }
  s.B(5.6, -8, 10.6, 21, 9.6, { k: 2, w: [0.45, 0.52, 0.55], r: GREY, par: 0.3 }).B(10.6, 1, 22, 10, 6, { k: 2, w: [0.45, 0.52, 0.55], r: [0.40, 0.47, 0.42] });
} },
{ n: 'School of the Arts', at: [-176, 312], turn: 21.8, of: [79], foot: [20, -48], make(s) {
  const g = [0.13, 0.14, 0.17], top = [0.60, 0.57, 0.44]; s.P([[-46, -20], [-32, -33], [-22, -55], [58, -9], [38, 32], [22, 55], [-40, 55], [-40, 40], [-32, 26], [-53, 12]], 15, { k: 0, w: g, r: [0.10, 0.19, 0.155] });
  for (const [a, b, w, h] of [[[-19, -47], [53, -5.6], 11, 51], [[-25, -30.6], [44, 9], 12, 46.6], [[-42, -20], [32, 22.6], 12, 51]]) { s.S([a, b], w, h, 0, { k: 0, w: g, r: top, z: 14, par: 0.8 }); const d = unit(a, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let i = -2; i < 3; i++) { const m = [(a[0] + b[0]) / 2 - d[1] * i * 2, (a[1] + b[1]) / 2 + d[0] * i * 2]; s.box(m[0] - L / 2 + 1, m[1] - 0.3, m[0] + L / 2 - 1, m[1] + 0.3, h, h + 0.5, [0.68, 0.65, 0.52], null, Math.atan2(d[1], d[0]) * 57.29578); } }
} },
{ n: 'Carlton Hotel', at: [254, -52], turn: 53, of: [111, 129, 133], foot: [-42, 0], make(s) {
  s.P([[-39.6, 15], [-31, 29], [23, 21.4], [23, -39], [-39, -39]], 10.6, { k: 5, w: TAUPE, r: CONC }).drum(-32.4, 21.4, 7.5, 0, 17, 28, { k: 0, w: TAUPE }).T(-32.4, 21.4, [[7.8, 16.8], [7.8, 17.6], [0, 18]], 28, [0.50, 0.44, 0.40]).B(-25, -38, 20, -10, 15.4, { z: 10, k: 5, w: TAUPE, r: [0.25, 0.22, 0.20] }).box(-5.6, -33, 2.4, -19, 15.4, 15.8, WHITE).box(-4.8, -32.2, 1.6, -19.8, 15.6, 15.9, [0.03, 0.34, 0.30]);
  s.P([[-39, -1], [-34.4, -6.4], [17.4, -6.4], [22, -1], [22, 8], [17.4, 13], [-34.4, 13], [-39, 8]], 89, { k: 0, w: TAUPE, r: [0.55, 0.50, 0.46], par: 2 }).box(-32, 6, -20, 10.4, 89, 92, [0.50, 0.13, 0.17]).box(-18, 6, 14, 10.4, 89, 92, IVORY).box(-32, -3, -26, 2, 89, 92, [0.50, 0.13, 0.17]).box(-24, -3, 0, 2, 89, 92, IVORY); for (const [v, d] of [[-6.6, 1], [13.2, -1]]) s.box(-6, v - 0.25, 3, v + 0.25, 11, 90, [0.50, 0.42, 0.36]).box(-2.2, v - d * 0.3 - 0.1, -0.8, v - d * 0.3 + 0.1, 16, 86, DARK);
} },
{ n: 'Carlton Hotel, the annexe', at: [254, -52], turn: 53, of: [143], foot: [38, 24], make(s) { s.B(24, -1.6, 53, 18.6, 69.6, { k: 1, w: [0.56, 0.46, 0.37], r: [0.62, 0.54, 0.42], par: 1.6 }).box(28, 1.6, 49, 4, 69.6, 71, GREY); } },
{ n: 'Victoria Hotel', at: [244, 90], turn: -38.7, of: [128], foot: [32, -26], make(s) { s.B(-3.6, -33.6, 29, -18, 20.4, { k: 0, w: WHITE, r: [0.55, 0.60, 0.64], par: 0.8 }).R(-3, -31.4, 15, -25.6, 20.6, 1.8, { r: [0.55, 0.61, 0.66], ends: '11', ped: 0, w: PALE }).R(-3, -25.4, 15, -19.6, 20.6, 1.8, { r: [0.55, 0.61, 0.66], ends: '11', ped: 0, w: PALE }).B(-9, -33.6, -3.6, -18, 27.4, { k: 1, w: WHITE, r: PALE }).box(15, -30, 28, -20, 20.4, 22, [0.55, 0.60, 0.64]).box(29, -30, 29.3, -28.4, 4, 19, [0.10, 0.32, 0.45]).box(29, -23, 29.3, -21.4, 4, 19, [0.10, 0.32, 0.45]); } },
{ n: 'Hotel Grand Pacific', at: [244, 90], turn: -38.7, of: [131, 146, 126], foot: [-10, 20], make(s) {
  const m = [0.115, 0.06, 0.085]; s.B(-3, 4, 4.6, 43, 9, { k: 5, w: PALE, r: GREY }).B(4.6, -2, 23.4, 43, 56, { k: 0, w: m, r: [0.24, 0.27, 0.18], par: 1.4 }).B(-1, 29.6, 14, 37, 61, { k: 6, w: PALE, r: PALEGREEN }).B(-1, 3, 5, 9, 60, { k: 6, w: PALE, r: GREY }).box(13, 31, 22, 39, 56, 61, GREY).box(8, 0, 21, 8, 56, 60, GREY);
  s.B(-6, -18, 23.4, -2, 12.4, { k: 5, w: m, r: [0.50, 0.38, 0.29] }).box(-4.6, -17, 6, -10.6, 12.4, 12.7, PALE).box(-3.8, -16.2, 5.2, -11.4, 12.6, 12.8, POOL).B(15.4, -18, 23.4, -2, 18, { k: 5, w: m, r: GREY }).B(-20, -5, -6, -2, 16, { z: 11, k: 0, w: PALE, r: GREY });
} },
{ n: 'Hotel Royal @ Queens', at: [244, 90], turn: -38.7, of: [120], foot: [-15, 0], make(s) { s.B(-53.4, -21.6, -21, 17.6, 14, { k: 5, w: WHITE, r: [0.42, 0.33, 0.26] }).box(-49, -20.4, -28, -17.6, 14, 14.6, [0.02, 0.16, 0.48]).B(-51, -16.6, -23.6, 12, 57.6, { k: 1, w: [0.70, 0.69, 0.68], r: [0.17, 0.17, 0.16], par: 1.6, z: 13 }).box(-43, -10, -32, 11, 57.6, 63.4, PALE, GREY).box(-29.4, -7, -25, 0, 57.6, 60, [0.55, 0.27, 0.12]).box(-50, 2.6, -44.6, 11, 57.6, 60, [0.60, 0.53, 0.42]).plant(-50, -15, -44, 1, 57.6, 6); } },
{ n: 'Grace (Singapore Chinese Christian) Church', at: [244, 90], turn: -38.7, of: [138], foot: [-15, 33], make(s) { const r = [0.47, 0.19, 0.155]; s.B(-52, 24.6, -28.6, 36, 11.4, { k: 1, w: PALE, r }).B(-55, 36, -28.6, 43, 18, { k: 0, w: WHITE, rise: 1.4, ends: '11', ax: 'u', r, ped: 0 }).B(-28.6, 24.6, -19.6, 43, 18, { k: 0, w: WHITE, r }); } },
{ n: 'Fort Canning Centre', whole: 2, at: [-392, -148], turn: 101, of: [66, 67, 72, 83], foot: [0, -17], down: -2.2, make(s) {
  // a long hipped roof on verandas, a taller white centre, square pavilions at the ends, a terrace in front
  const W = { k: 1, w: WHITE }, C = BARRACKS;
  s.ring([[-44.6, -7], [46, -7], [46, 9.4], [-44.6, 9.4]], 0, 8.4, W); s.R(-45.4, -10, 46.6, 10.4, 8.6, 5.2, { r: C, ends: '00', ax: 'u', over: 0.8 }); for (const v of [-9.6, 10]) for (const [a, b] of [[-44.6, -11.4], [10.6, 45.8]]) s.cols(a, v, b, v, 11, 0.32, 0, 8.4).box(a - 0.4, v - 0.35, b + 0.4, v + 0.35, 7.7, 8.5, WHITE).box(a - 0.4, Math.min(v, v < 0 ? -7 : 9.4), b + 0.4, Math.max(v, v < 0 ? -7 : 9.4), 3.9, 4.25, WHITE).box(a, v - 0.08, b, v + 0.08, 4.25, 5.1, WHITE); s.cols(-45, -9.6, -45, 10, 5, 0.32, 0, 8.4).cols(46.2, -9.6, 46.2, 10, 5, 0.32, 0, 8.4);
  s.B(-10, -13.4, 9, 13.6, 12.4, { ...W, r: PALE, par: 0.9 }).ring([[-10.7, -14.1], [9.7, -14.1], [9.7, 14.3], [-10.7, 14.3]], 11.6, 12.4, { k: 6, w: WHITE }); s.flat([[-10.7, -14.1], [9.7, -14.1], [9.7, 14.3], [-10.7, 14.3]], 12.41, WHITE); for (const v of [-13.6, 13.8]) s.cols(-9.4, v, 8.4, v, 6, 0.38, 0, 11.6);
  s.B(-62, -10.6, -49.6, 8, 4.2, { k: 3, w: WHITE, rise: 3.6, ends: '00', ax: 'v', over: 0.8, r: C }).B(-50, -4, -44, 4, 4, { k: 3, w: WHITE, r: PALE }).B(47.4, -4.6, 56.4, 12, 4.2, { k: 3, w: WHITE, rise: 3, ends: '00', ax: 'v', over: 0.8, r: C }).B(63.6, -7.4, 72.4, 12.6, 4.2, { k: 3, w: WHITE, rise: 3, ends: '00', ax: 'v', over: 0.8, r: C });
  const t = [[-41, -16.4], [-14.6, -16.4], [-14.6, -25.6], [19, -25.6], [19, -16], [34, -16]]; for (let i = 0; i + 1 < t.length; i++) { const [a, b] = [t[i], t[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1)); if (Math.abs(a[0] - b[0]) < 0.1) s.box(a[0] - 0.25, Math.min(a[1], b[1]), a[0] + 0.25, Math.max(a[1], b[1]), -2, 0.9, WHITE); else s.box(a[0], a[1] - 0.25, b[0], a[1] + 0.25, -2, 0.9, WHITE); }
  // the old cemetery gate on the lawn
  for (const u of [-41.4, -36.6]) s.box(u - 1, -25.4, u + 1, -20.6, -3, 4.4, WHITE); s.box(-42.4, -25.4, -35.6, -20.6, 4.4, 5.8, WHITE); for (const u of [-41.8, -36.2]) for (const v of [-24.8, -21.2]) s.T(u, v, [[0.7, 5.8], [0.7, 6.6], [0, 8]], 4, WHITE, 45);
} },
];

/* The roofs of the other neighbours, the plain blocks of campus.js: the middle of the outline (mean of its corners) -> [clay tiles (1) or a flat roof (0),
   its colour (linear), clay-tiled wings on a flat roof: [x, y, length, width, colour]]. Each was looked up on the satellite image of
   28 May 2025 (sat2025.jpg) and on Esri World Imagery, which also covers the edges the first does not reach. Colours are measured
   (medians), with haze and shadow taken out by eye. A block that is not listed gets a plain grey roof, never an orange one. */
export const ROOFS = {
  '-81.6,-99.2': [0, 0.201, 0.213, 0.239],
  '-268.8,12.4': [0, 0.117, 0.195, 0.065],   // National Museum of Singapore: lawn
  '-252.3,-132.2': [0, 0.174, 0.194, 0.159],
  '-332.4,-62.2': [0, 0.195, 0.162, 0.133],   // brown
  '40.7,-120.4': [0, 0.122, 0.089, 0.076],   // dark brown canopy
  '11.1,215.3': [0, 0.155, 0.165, 0.192],   // Bayview Hotel
  '49.9,182.3': [1, 0.456, 0.225, 0.142],   // Maghain Aboth Synagogue
  '-300.6,-216.8': [0, 0.216, 0.15, 0.138],   // brown, among trees
  '-43.1,248.4': [0, 0.339, 0.339, 0.352],   // Bencoolen House
  '-95.5,276.9': [0, 0.342, 0.329, 0.332],   // Income Centre
  '58.2,205.3': [1, 0.262, 0.117, 0.093],   // Centre 42
  '-35.6,267.2': [0, 0.307, 0.307, 0.313],   // Hotel Mi
  '33.1,233.7': [0, 0.435, 0.435, 0.442],   // Nanyang Academy of Fine Arts Campus 2
  '64.5,221.8': [1, 0.405, 0.193, 0.137],   // Singapore Calligraphy Centre
  '-78.0,295.1': [0, 0.404, 0.38, 0.357],
  '-332.1,-242.4': [0, 0.262, 0.122, 0.089],   // Keramat Sultan Iskandar Shah: red-brown, mostly under trees
  '-371.9,210.5': [0, 0.575, 0.562, 0.533],
  '-453.2,-49.2': [0, 0.188, 0.175, 0.144],   // hidden by trees: a guess
  '122.3,171.1': [0, 0.235, 0.238, 0.251],
  '-16.8,285.7': [0, 0.316, 0.328, 0.328],   // Hotel Bencoolen
  '-71.8,309.2': [1, 0.402, 0.254, 0.188],   // (second picture)
  '-81.2,-317.9': [0, 0.348, 0.351, 0.348],
  '82.3,230.4': [1, 0.451, 0.267, 0.187],   // The Theatre Practice
  '-387.7,216.8': [0, 0.548, 0.535, 0.511],
  '52.8,272.9': [0, 0.327, 0.317, 0.317],   // V Hotel
  '161.8,136.3': [0, 0.169, 0.175, 0.196],
  '-171.5,-337.8': [0, 0.43, 0.433, 0.437],   // The Bible House
  '-52.6,325.9': [1, 0.402, 0.217, 0.155],   // (second picture)
  '132.5,195.0': [0, 0.321, 0.333, 0.356],   // Catholic Centre
  '97.2,247.6': [1, 0.305, 0.138, 0.098],   // Dance Ensemble Singapore
  '206.2,30.0': [0, 0.312, 0.328, 0.353],
  '5.0,310.2': [0, 0.137, 0.159, 0.153],   // Masjid Bencoolen (second picture)
  '-499.8,-28.1': [1, 0.342, 0.15, 0.084],   // METT Singapore (second picture)
  '175.1,158.5': [0, 0.253, 0.266, 0.277],   // Oxford Hotel
  '72.0,285.8': [0, 0.495, 0.483, 0.468],   // NAFA Campus 1 Tower Block
  '-385.5,272.8': [1, 0.456, 0.267, 0.176],   // Temasek Shophouse
  '-28.2,349.1': [1, 0.402, 0.232, 0.165],   // (second picture)
  '183.9,169.8': [0, 0.337, 0.34, 0.337],   // China Cultural Centre
  '-22.4,356.2': [1, 0.402, 0.208, 0.153],   // (second picture)
  '33.1,330.1': [1, 0.381, 0.188, 0.127],   // Somerset Bencoolen Singapore (second picture)
  '9.2,-350.2': [0, 0.265, 0.284, 0.299],   // Masjid Al-Burhani
  '-210.5,-376.5': [0, 0.361, 0.356, 0.347, [[-219, -395, 84, 12, 0.319, 0.19, 0.13]]],   // National Archives of Singapore: grey, with a long tiled wing
  '-320.0,339.2': [0, 0.246, 0.257, 0.255],   // The Cathay (second picture)
  '83.9,302.8': [0, 0.28, 0.272, 0.263],   // NAFA Campus 1 (second picture)
  '-100.9,-383.2': [1, 0.407, 0.257, 0.194],   // Armenian Church of Saint Gregory the Illuminator
  '-16.9,362.9': [1, 0.402, 0.208, 0.151],   // (second picture)
  '174.4,222.9': [0, 0.504, 0.461, 0.431],   // Waterloo Centre
  '36.6,348.0': [0, 0.73, 0.694, 0.631],   // white
  '-125.1,393.7': [0, 0.249, 0.249, 0.225],   // GR.ID (second picture)
  '3.1,-374.9': [0, 0.238, 0.27, 0.258],   // Singapore Chinese Chamber of Commerce: grey, with a green pyramid
  '-128.3,-398.4': [1, 0.381, 0.213, 0.173],   // Armenian Heritage Gallery
  '-52.9,389.5': [0, 0.197, 0.184, 0.166],   // Selegie Arts Centre (second picture)
  '-183.6,401.6': [0, 0.257, 0.276, 0.28],   // (second picture)
  '47.7,360.2': [0, 0.552, 0.527, 0.479, [[48.5, 361, 20, 14, 0.381, 0.188, 0.127]]],   // SPACE: white, tiled at the back
  '-169.7,-412.0': [1, 0.392, 0.233, 0.154],   // Children’s Museum Singapore
  '0.5,386.0': [0, 0.503, 0.552, 0.539],   // pale metal
  '200.7,232.1': [0, 0.454, 0.424, 0.41],   // Waterloo Centre
  '-27.6,-408.4': [0, 0.117, 0.195, 0.246],   // pool deck
  '283.5,4.6': [0, 0.552, 0.479, 0.392],   // cream
  '283.2,3.1': [0, 0.631, 0.552, 0.456],   // Carlton Hotel Singapore: cream
  '3.0,-408.5': [0, 0.352, 0.332, 0.314, [[4.8, -410.5, 31, 12, 0.415, 0.228, 0.15]]],   // two tiled halls in a grey block
  '222.2,231.6': [0, 0.495, 0.444, 0.419],   // Waterloo Centre
  '262.1,163.0': [0, 0.264, 0.295, 0.284],   // Wilby Central
  '-184.2,-441.3': [1, 0.359, 0.232, 0.159],
  '0.7,-423.8': [0, 0.332, 0.319, 0.305, [[-6.5, -421, 28, 10, 0.392, 0.225, 0.159]]],   // two tiled halls in a grey block
  '300.3,28.0': [0, 0.156, 0.175, 0.181],   // Siakson Building: in shadow
  '166.1,320.0': [1, 0.402, 0.161, 0.1],   // Singapore Council of Women’s Organisation (second picture)
  '286.0,-111.8': [0, 0.412, 0.395, 0.391],   // Carlton Hotel Singapore
  '301.6,-37.7': [0, 0.561, 0.54, 0.527],
  '-46.7,-440.6': [0, 0.345, 0.342, 0.317],   // Grand Park City Hall
  '294.8,-103.2': [0, 0.29, 0.299, 0.302],   // Carlton Hotel Singapore
  '-117.4,-451.4': [0, 0.331, 0.327, 0.309],   // Freemasons’ Hall
  '-157.5,-452.3': [0, 0.342, 0.323, 0.296, [[-150, -449, 15, 15, 0.448, 0.297, 0.212]]],   // Masonic Hall: grey, tiled in the middle
  '308.8,-28.2': [0, 0.162, 0.181, 0.188],   // in shadow
  '136.9,356.5': [0, 0.209, 0.215, 0.21],   // NAFA Campus 1 (second picture)
  '292.2,125.5': [0, 0.426, 0.387, 0.38],
  '303.1,-89.0': [0, 0.161, 0.187, 0.213],   // Carlton Hotel Singapore
  '101.4,-393.9': [0, 0.315, 0.343, 0.33],   // Capitol Singapore
  '226.9,271.7': [0, 0.566, 0.52, 0.488],   // Waterloo Centre
  '319.2,-14.5': [0, 0.158, 0.171, 0.193],
  '-208.8,-458.4': [1, 0.407, 0.235, 0.144],   // Flutes at the Fort
  '305.3,-105.0': [0, 0.352, 0.352, 0.332],   // Carlton Hotel Singapore: pale
  '306.4,-113.4': [0, 0.293, 0.296, 0.302],   // Carlton Hotel Singapore
  '307.5,-119.0': [0, 0.426, 0.423, 0.426],   // Carlton Hotel Singapore
  '181.2,339.0': [1, 0.381, 0.188, 0.127],   // (second picture)
  '314.7,-99.2': [0, 0.339, 0.336, 0.329],   // Carlton Hotel Singapore
  '28.8,-439.1': [0, 0.221, 0.234, 0.257],
  '-17.5,-457.8': [0, 0.296, 0.302, 0.314],   // Grand Park City Hall
  '305.7,147.8': [1, 0.426, 0.202, 0.143],
  '329.0,-35.5': [0, 0.162, 0.175, 0.188],   // in shadow
  '325.0,-105.1': [0, 0.525, 0.481, 0.454],   // Carlton Hotel Singapore
  '337.3,30.0': [0, 0.483, 0.46, 0.445],
  '-136.9,-488.5': [0, 0.564, 0.558, 0.556],   // Central Fire Station (second picture)
  '340.5,-50.1': [0, 0.185, 0.194, 0.215],
  '198.8,347.4': [0, 0.117, 0.144, 0.107],   // Sculpture: dark, under trees
  '11.1,-474.2': [0, 0.218, 0.228, 0.262],   // Grand Park City Hall
  '233.5,326.5': [0, 0.265, 0.25, 0.218],   // GSM Building (second picture)
  '122.7,-428.0': [0, 0.339, 0.329, 0.336],
  '318.5,199.7': [1, 0.451, 0.204, 0.135],   // Saint Joseph Church
  '59.2,-463.3': [0, 0.458, 0.436, 0.425],   // Peninsula Plaza
  '257.1,303.6': [0, 0.232, 0.232, 0.216],   // Bylands Building (second picture)
  '67.8,-462.7': [0, 0.394, 0.38, 0.367],   // Peninsula Plaza
  '304.1,249.4': [1, 0.394, 0.249, 0.174],   // JDMIS - Jewellery Design and Management International School
  '-53.9,-502.5': [0, 0.205, 0.277, 0.315],   // Excelsior Hotel (second picture)
  '192.7,-388.2': [0, 0.437, 0.415, 0.418],
  '365.9,-43.0': [0, 0.38, 0.404, 0.39],   // KH Kea Building (second picture)
  '50.1,-477.6': [0, 0.503, 0.491, 0.479],   // Peninsula Plaza
  '296.4,-264.9': [0, 0.246, 0.265, 0.276],   // Raffles City Tower
  '283.2,284.3': [0, 0.215, 0.21, 0.223],
  '184.0,-415.5': [0, 0.276, 0.273, 0.276],   // Cathedral Café
  '341.6,236.5': [1, 0.402, 0.21, 0.156],   // National Design Centre (second picture)
  '158.5,-458.6': [0, 0.127, 0.107, 0.102],   // dark brown
  '209.5,-420.8': [0, 0.314, 0.324, 0.324],   // Cathedral Café
  '-462.4,295.1': [0, 0.42, 0.398, 0.381],   // MacDonald House
  '381.3,280.8': [0, 0.325, 0.374, 0.328],   // (second picture)
  '218.5,-462.8': [0, 0.138, 0.144, 0.144],   // Saint Andrew’s Cathedral: slate
  '-372.2,356.3': [0, 0.131, 0.145, 0.139],   // (second picture)
  '-348.3,342.6': [0, 0.132, 0.146, 0.137],   // (second picture)
  '288.9,396.5': [1, 0.402, 0.186, 0.128],   // Stamford Arts Centre (second picture)
  '191.5,360.1': [1, 0.402, 0.238, 0.184],   // (second picture)
  '314.7,421.2': [0, 0.138, 0.15, 0.144],   // in shadow
  '303.0,-370.8': [0, 0.107, 0.162, 0.195],   // glass canopy
  '-263.7,421.6': [0, 0.505, 0.5, 0.492],   // (second picture)
  '394.3,270.1': [0, 0.294, 0.315, 0.281],   // (second picture)
  '368.5,291.3': [0, 0.328, 0.383, 0.312],   // 利佳大廈 Lee Kai House (second picture)
  '353.4,303.7': [0, 0.283, 0.299, 0.283],   // ICB Enterprise House 工商企業大廈 (second picture)
  '-519.8,199.0': [0, 0.262, 0.331, 0.233],   // (second picture)
  '313.2,339.8': [0, 0.127, 0.141, 0.147],   // Mercure (second picture)
  '-155.2,430.4': [0, 0.626, 0.593, 0.613],   // (second picture)
  '-501.0,198.0': [0, 0.61, 0.604, 0.617],   // (second picture)
  '73.4,435.0': [0, 0.188, 0.352, 0.342],   // Workshop: pool deck
  '-335.8,420.6': [0, 0.446, 0.452, 0.44],   // (second picture)
  '-305.0,407.4': [0, 0.581, 0.575, 0.561],   // (second picture)
  '-393.7,399.5': [0, 0.398, 0.428, 0.45],   // (second picture)
  '-417.6,363.4': [0, 0.161, 0.185, 0.161],   // (second picture)
  '-421.2,287.0': [0, 0.529, 0.454, 0.421],   // Temasek Shophouse
};
export const roofOf = b => { const n = b.f.length - 1, x = b.f.slice(0, n).reduce((s, p) => s + p[0], 0) / n, y = b.f.slice(0, n).reduce((s, p) => s + p[1], 0) / n; let best = null, d = 4; for (const k in ROOFS) { const [u, v] = k.split(',').map(Number), e = Math.hypot(u - x, v - y); if (e < d) { d = e; best = ROOFS[k]; } } return best; };      // (app.js moves a few by a metre or two)

// the first corner of each outline used above, by its place in campus.js when this was written
export const KEYS = {0: '-166.5,14.3', 1: '-174.8,31.6', 2: '-178.9,11.6', 3: '-162.9,17.3', 4: '-258.8,61.1', 5: '-207.6,42.5', 6: '-228.9,24.9', 7: '-211.2,-41.2', 9: '-239.1,16.4', 17: '-211.2,106.8', 19: '-289.4,51.1', 20: '-277.8,115.8', 22: '-313.5,76.7', 23: '-307.6,63.2', 25: '-318,70.2', 26: '-318,70.2', 27: '-72.6,186.5', 28: '-322.1,83.5', 29: '-9.8,174.5', 31: '-295.2,147.5', 32: '-322.1,83.5', 33: '-304.3,135.4', 34: '-289,155.6', 35: '52.7,-80.4', 36: '-310.6,141.1', 37: '-111.9,-201.9', 38: '-350.9,85.2', 41: '-32.8,-201.4', 42: '59.8,-102.8', 43: '-306.6,155.9', 44: '-28.9,189.6', 45: '85,67.6', 46: '-311.3,166', 47: '-148.9,-225.7', 49: '-120.5,276.1', 50: '13.1,176.3', 51: '-335.6,140.3', 52: '-359,133.4', 53: '70.4,144.7', 54: '-86.8,-250.9', 55: '129,-52.2', 56: '-154.4,-255', 57: '-370.1,133.7', 58: '122.2,36.7', 59: '71.8,-108.2', 64: '-266.2,-229.5', 65: '131.5,-5', 66: '-397.9,-91.6', 67: '-416.3,-87.9', 68: '-60.8,-271', 69: '-48.9,-310.4', 70: '130.6,101.2', 72: '-391.3,-197.8', 74: '-102.1,-279.4', 76: '92.3,161.9', 78: '155.8,-25.1', 79: '-179.5,250.6', 83: '-391.3,-197.8', 84: '156.8,76.6', 93: '159,122.6', 95: '113.4,-158.6', 99: '163.1,89.2', 102: '45.1,-248.7', 106: '171.7,-123.4', 110: '155,-149.7', 111: '215.2,-72.3', 113: '17.8,-279.1', 120: '196.6,113.5', 123: '191,-290.8', 126: '222.2,95.1', 128: '217.7,68', 129: '211.2,-59.6', 131: '227.4,80.6', 133: '259.7,-29.9', 138: '231.2,154.8', 140: '170.3,-227.2', 143: '265.2,-30.3', 145: '218.5,-210.3', 146: '245,96.2', 147: '248.7,-231.1', 149: '126,-349.9', 150: '124.8,-340.8', 155: '94.7,-295.5', 163: '219.9,-250.7'};

/* the height slider: up to 26 m a building keeps its true height from the usual setting (45 %) up, so churches and the museum are
   never squashed; what is higher grows with the slider, so towers do not hide the campus (whole: 1 spires and domes, always in proportion; 2 on the hill,
   where a lower wall would sink into the slope: always as built) */
export const squash = (h, nb, whole) => h <= 0 || whole === 2 ? h : whole ? h * Math.min(1, nb / 0.45) : Math.min(h, 26) * Math.min(1, nb / 0.45) + Math.max(0, h - 26) * Math.pow(nb, 1.6);

export function blocks(CAMPUS, KEYS, Heap, seedOf) {
  const list = CAMPUS.filter(b => !b.id), out = [];      // (app.js moves a few of them by a metre or two)
  const find = k => { const [x, y] = k.split(',').map(Number); let best = null, d = 8; for (const b of list) for (const p of [b.f[0]]) { const e = Math.hypot(p[0] - x, p[1] - y); if (e < d) { d = e; best = b; } } return best; };
  for (const s of SITES) { const of = s.of.map(i => find(KEYS[i])); if (of.some(b => !b)) { console.warn(`High detail: ${s.n || 'a block'} has moved in campus.js; its plain block stays.`); continue; } const S = new Site(s, Heap); S.seed = seedOf(of[0]); s.make(S); if (s.tiles) for (let i = 0, C = S.tile.C; i < C.length; i += 3) if (C[i] === CLAY[0] && C[i + 1] === CLAY[1]) [C[i], C[i + 1], C[i + 2]] = s.tiles;      // its own tone of clay
    out.push({ of, S, foot: S.at(...s.foot), n: s.n, whole: s.whole || 0, down: s.down || 0 }); }
  return out;
}
