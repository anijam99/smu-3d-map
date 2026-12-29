// Room search: the button in the top bar, or the / key. The first half finds, the second half is the box and its list.
// Everything is compared in one plain form (plain, below), so capitals, accents, dashes, dots and spaces do not matter

/* ---------- finding ---------- */
export function plain(t) {
  return String(t).toLowerCase().replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f'’‘`]/g, '')
    .replace(/([a-z]{2,})(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ').trim()      // gsr2-13 -> gsr 2 13, but B1 stays b1
    .replace(/\b(?:level|floor) (\d)\b/g, 'l$1').replace(/\bbasement (\d)\b/g, 'b$1').replace(/\brm(s?)\b/g, 'room$1')
    .replace(/\b0+(\d)/g, '$1');                                                                                    // 2-08 is also 2-8
}
// short names and what they stand for, both ways
const SHORT = [['seminar room', 'sr'], ['classroom', 'cr'], ['group study room', 'gsr'], ['study booth', 'sb'], ['meeting pod', 'mp'], ['meeting room', 'mr'], ['project room', 'pr'],
  ['active learning classroom', 'alc'], ['student study lounge', 'ssl']];
const TOILET = ['toilet', 'wc', 'washroom', 'restroom', 'bathroom'];
const ALSO = {                       // what people call the buildings, beside their names and codes in app.js
  soe: ['soe', 'economics', 'scis 2', 'scis', 'sis 2'], lks: ['lks', 'lksl', 'li ka shing', 'library'], scis1: ['scis 1', 'scis', 'sis', 'sis 1', 'computing'], soss: ['soss', 'cis', 'social sciences', 'social science'],
  lkcsb: ['lkcsb', 'lkc', 'business'], soa: ['soa', 'accountancy'], conx: ['connexion', 'conx', 'connex'], law: ['law', 'yphsl', 'yong pung how'], b1: ['basement', 'concourse', 'underground'],
};
// left out: unnamed rooms, stairs, lifts, escalators, service rooms and stores. The plans file printing rooms under service and the
// food stalls under stores: those stay in
const searchable = rm => !!rm.t && !['stair', 'lift', 'esc'].includes(rm.k) && !/\blift$/i.test(rm.t)
  && (rm.k !== 'service' || /print/i.test(rm.t)) && !/^(store|service (room|corridor))$/i.test(rm.t);

const form = t => { const s = plain(t); return { s, c: s.replace(/ /g, (_, i) => /\d/.test(s[i - 1]) && /\d/.test(s[i + 1]) ? '-' : ''), cc: s.replace(/ /g, '') }; };      // c: without its spaces (gsr2-13), cc: without anything (gsr213)
function formsOf(t, kind) {
  const all = new Set([t, ...t.split(' / ')]);
  for (const p of [...all]) {
    const inside = p.match(/\(([^)]*\d[^)]*)\)\s*$/); if (inside) all.add(inside[1]);                              // Student Study Lounge (SSL 1-2)
    const r = p.match(/^(.*?)((?:[A-Z]?\d+[.-])?)(\d+) (?:to|-) ([A-Z]?\d+[.-])?(\d+)$/);                          // Meeting Room B1.5 to B1.7: each of them
    if (r && +r[5] > +r[3] && +r[5] - +r[3] < 20) for (let i = +r[3]; i <= +r[5]; i++) all.add(r[1] + r[2] + i);
  }
  const s = new Set([...all].map(plain));
  for (const p of [...s]) for (const [long, short] of SHORT) { if (p.startsWith(long)) s.add(short + p.slice(long.length)); if (p.startsWith(short + ' ')) s.add(long + p.slice(short.length)); }
  if (kind === 'wc') TOILET.forEach(w => s.add(w));
  return [...s].map(form);
}
// 0 the same, 1 starts with it, 2 a later word starts with it, 3 every part of it is there; null: no match
function rank(f, q) {
  const run = !q.c.includes('-');
  if (f.s === q.s || f.c === q.c || (run && f.cc === q.cc)) return 0;
  if (f.s.startsWith(q.s) || f.c.startsWith(q.c) || (run && f.cc.startsWith(q.cc))) return 1;
  const s = ' ' + f.s;
  if (s.includes(' ' + q.s)) return 2;
  const words = f.s.split(' ');
  return q.parts.every(p => /\d/.test(p) ? s.includes(' ' + p) : words.some(w => w.startsWith(p) || p === w + 's')) ? 3 : null;
}
function query(words) {
  const parts = []; let num = false;                       // numbers that follow each other stay together: 2 13 is not 13 2
  for (const w of words) { const n = /\d/.test(w); if (n && num && !/^[a-z]/.test(w)) parts[parts.length - 1] += ' ' + w; else parts.push(w); num = n; }
  return { ...form(words.join(' ')), parts };
}

export function makeIndex(GEO, BLD) {
  const rooms = [], blds = BLD.filter(b => GEO[b.id]).map((b, at) => ({ bid: b.id, at, forms: [b.name, b.short, b.code, ...(ALSO[b.id] || [])].flatMap(t => [t, ...t.split(' / ')]).map(form), levels: GEO[b.id].levels }));
  for (const b of blds) b.levels.forEach((lv, li) => {
    if (lv.missing || BLD.find(q => q.id === b.bid).of) return;      // (the joined basements: their rooms are already there, under each building)
    const n = {}; lv.rooms.forEach((rm, ri) => { if (searchable(rm)) { const it = { bid: b.bid, at: b.at, li, ri, rm, level: lv.l, name: rm.t, nth: (n[rm.t] = (n[rm.t] || 0) + 1), forms: formsOf(rm.t, rm.k) }; rooms.push(it); it.of = () => n[rm.t]; } });
  });
  const alias = blds.flatMap(b => [...new Set((ALSO[b.bid] || []).map(plain))].map(a => ({ a: a.split(' '), bid: b.bid })));
  // the ways to read what was typed: as a name; as a building and a name; with a floor
  function readings(words) {
    const out = [{ words, bid: null, floor: null }];
    for (const { a, bid } of alias) for (let i = 0; i + a.length <= words.length; i++) if (a.every((w, k) => words[i + k] === w)) { out.push({ words: [...words.slice(0, i), ...words.slice(i + a.length)], bid, floor: null }); break; }
    for (const r of [...out]) {
      const i = r.words.findIndex(w => /^[bl]\d$|^mezz(anine)?$/.test(w)); if (i < 0) continue;
      const rest = r.words.filter((_, k) => k !== i); if (rest.length && !rest.some(w => /^[a-z]{2,}/.test(w))) continue;      // b1 4 is a room's number, not a floor
      out.push({ words: rest, bid: r.bid, floor: r.words[i].slice(0, 4) });
    }
    return out;
  }
  function find(text, open = null) {
    const p = plain(text.slice(0, 80)); if (!p) return [];
    const best = new Map(), put = (key, it, r) => { const o = best.get(key); if (!o || r < o.r) best.set(key, { it, r }); };
    for (const { words, bid, floor } of readings(p.split(' '))) {
      const q = words.length ? query(words) : null, all = q && !bid && !floor;
      for (const b of blds) {
        if (bid && bid !== b.bid) continue;
        const li = floor ? b.levels.findIndex(l => !l.missing && plain(l.l) === floor) : null; if (li === -1) continue;
        if (!q || all || (floor && !bid)) {                // the building itself, or one of its floors
          let r = q ? null : 0; if (q) for (const f of b.forms) { const k = rank(f, q); if (k != null && (r == null || k < r)) r = k; }
          if (r != null) put(b.bid + '|' + li, { bid: b.bid, at: b.at, li, level: li == null ? null : b.levels[li].l }, r);
        }
      }
      if (!q && !floor) continue;
      for (const it of rooms) {
        if ((bid && it.bid !== bid) || (floor && plain(it.level) !== floor)) continue;
        let r = q ? null : bid ? 3 : null;                 // a building and a floor alone: every room there
        if (q) for (const f of it.forms) { const k = rank(f, q); if (k != null && (r == null || k < r)) r = k; }
        if (r != null) put(`${it.bid}|${it.li}|${it.ri}`, it, r);
      }
    }
    const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;
    return [...best.values()].sort((a, b) => a.r - b.r || !!a.it.rm - !!b.it.rm || (b.it.bid === open) - (a.it.bid === open)
      || (a.it.rm ? byName(a.it.forms[0].s, b.it.forms[0].s) : 0) || a.it.at - b.it.at || a.it.li - b.it.li || a.it.ri - b.it.ri).map(o => o.it);
  }
  return { find, rooms };
}

/* ---------- the box ---------- */
const MOST = 300;                    // rows in the list; past that, typing more is quicker than scrolling
const HINT = 'Type a room or a building, such as GSR 2-13, SR 3-1 or SOE GSR 2-13.';
export function createSearch({ GEO, BLD, BY, esc, colour, openNow, go }) {
  const $ = s => document.querySelector(s), btn = $('#btnSearch'), box = $('#search'), input = $('#sInput'), list = $('#sList'), said = $('#sSaid');
  const index = makeIndex(GEO, BLD);
  let hits = [], at = -1, timer = 0;
  const say = t => { said.textContent = t; };
  const rowOf = (h, i) => {
    const b = BY[h.bid], c = h.rm && colour(h.rm);
    const title = h.rm ? h.name : h.level ? `${b.name}, ${h.level}` : b.name;
    const about = h.rm ? [b.short, h.of() > 1 && `${h.nth} of ${h.of()}`, c.n].filter(Boolean).join(' · ') : b.of ? `${b.of.length} buildings on one plan` : h.level ? 'Floor' : 'Building';
    return `<li role="option" id="sr${i}" data-i="${i}" aria-selected="false"><i style="background:${c ? c.hex : 'var(--ink)'}"></i><span class="st"><b>${esc(title)}</b><span>${esc(about)}</span></span>${h.level ? `<span class="bid">${esc(h.level)}</span>` : ''}</li>`;
  };
  function mark(i, scroll = true) {
    list.children[at]?.setAttribute('aria-selected', 'false'); at = i; const el = list.children[i];
    if (!el) { input.removeAttribute('aria-activedescendant'); return; }
    el.setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', el.id); if (scroll) el.scrollIntoView({ block: 'nearest' });
  }
  function update() {
    const text = input.value.trim(); hits = text ? index.find(text, openNow()) : [];
    const n = hits.length; hits = hits.slice(0, MOST);
    list.innerHTML = hits.map(rowOf).join(''); list.hidden = !hits.length; list.scrollTop = 0; input.setAttribute('aria-expanded', String(!!hits.length));
    at = -1; mark(hits.length ? 0 : -1, false);
    clearTimeout(timer);                                   // the count is read out once the typing pauses
    const line = !text ? HINT : !n ? `Nothing on the map matches “${text}”. Try a shorter name, or only the number.` : n > MOST ? `${n} results, the first ${MOST} shown. Type more to narrow it down.` : `${n} result${n > 1 ? 's' : ''}`;
    if (!n) say(line); else timer = setTimeout(say, 250, line);
  }
  // the on-screen keyboard covers the page without changing its size: keep to the part that is left
  const fit = () => { const v = window.visualViewport; if (v && !box.hidden) { box.style.setProperty('--vh', v.height + 'px'); box.style.setProperty('--vy', v.offsetTop + 'px'); } };
  window.visualViewport?.addEventListener('resize', fit); window.visualViewport?.addEventListener('scroll', fit);
  function toggle(open = box.hidden, back = false) {
    if (open === !box.hidden) { if (open) input.select(); return; }
    box.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    if (open) { fit(); input.focus({ preventScroll: true }); input.select(); update(); }
    else { clearTimeout(timer); input.blur(); if (back) btn.focus({ preventScroll: true }); }
  }
  function choose(i) { const h = hits[i]; if (!h) return; toggle(false, true); go(h); }
  input.addEventListener('input', update);
  box.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggle(false, true); return; }
    if (e.target !== input) return;
    const n = hits.length, to = { ArrowDown: (at + 1) % n, ArrowUp: (at - 1 + n) % n, PageDown: Math.min(n - 1, at + 6), PageUp: Math.max(0, at - 6) }[e.key];
    if (to != null) { e.preventDefault(); if (n) mark(to); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(at); }
  });
  list.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') e.preventDefault(); });      // the typing stays in the box
  list.addEventListener('pointermove', e => { const li = e.target.closest('li'); if (li && e.pointerType === 'mouse' && +li.dataset.i !== at) mark(+li.dataset.i, false); });
  list.addEventListener('click', e => { const li = e.target.closest('li'); if (li) choose(+li.dataset.i); });
  $('#sClose').addEventListener('click', () => toggle(false, true));
  document.addEventListener('pointerdown', e => { if (!box.hidden && !e.target.closest('#search, #btnSearch')) toggle(false); });
  box.addEventListener('focusout', e => { if (e.relatedTarget && !box.contains(e.relatedTarget) && e.relatedTarget !== btn) toggle(false); });
  return { toggle, index };
}
