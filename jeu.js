'use strict';
// Riviera Rodéo : petit jeu vu de dessus sur le vrai plan de Vevey.
// Carte © contributeurs OpenStreetMap (ODbL) + Cartoriviera (bâtiments, étages, bus, arbres ; usage non commercial).
// Icônes Maki (Mapbox, CC0). 1 unité = 1 mètre, y vers le sud.
const M = window.MAP, GW = M.width, GH = M.height, PTS = M.pts;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const xy = i => PTS[i];
// options du menu, gardées d'une partie à l'autre
const opts = Object.assign({ son: true, pas: true, bulles: true, difficile: false, zoomVitesse: true, relief: true, nuit: true },
  JSON.parse(localStorage.getItem('rr-options') || '{}'));
const saveOpts = () => localStorage.setItem('rr-options', JSON.stringify(opts));

function path(polys, close) {
  const p = new Path2D();
  for (const pts of polys) {
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    if (close) p.closePath();
  }
  return p;
}
const roadPath = r => path([r.p.map(xy)], false);

// ---------- grille de collision (1 case = 1 m) ----------
const BUILD = 1, WATER = 2, ROAD = 4, PIER = 8;
function mask(draw) {
  const c = document.createElement('canvas'); c.width = GW; c.height = GH;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.lineCap = x.lineJoin = 'round';
  draw(x);
  const d = x.getImageData(0, 0, GW, GH).data, m = new Uint8Array(GW * GH);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  return m;
}
const lakePath = path([M.lake], true);
const piers = M.areas.filter(a => a.k === 'pier');
const pierFill = path(piers.filter(a => !a.line).map(a => a.p), true);
const pierLine = path(piers.filter(a => a.line).map(a => a.p), false);
// ---------- nouvelle Place du Marché (d'après le plan du projet VWA « D'Amour et d'eau fraîche ») + travaux en cours ----------
const MARCHE = M.marche && (() => {
  const p = M.marche, n = p.length, cx = p.reduce((a, q) => a + q[0], 0) / n, cy = p.reduce((a, q) => a + q[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of p) { sxx += (x - cx) ** 2; syy += (y - cy) ** 2; sxy += (x - cx) * (y - cy); }
  let a = 0.5 * Math.atan2(2 * sxy, sxx - syy), u = [Math.cos(a), Math.sin(a)]; if (u[1] > 0) u = [-u[0], -u[1]]; // u : vers le nord (loin du lac)
  const v = [-u[1], u[0]]; // v : vers l'est
  const pr = ([x, y]) => [(x - cx) * u[0] + (y - cy) * u[1], (x - cx) * v[0] + (y - cy) * v[1]];
  const us = p.map(q => pr(q)[0]), vs = p.map(q => pr(q)[1]), U0 = Math.min(...us), U1 = Math.max(...us), V0 = Math.min(...vs), V1 = Math.max(...vs);
  // l'ancien parking disparaît : allées de service et surfaces de stationnement dans la place
  const inM = q => inPoly(q[0], q[1], p);
  M.roads = M.roads.filter(r => !(r.p.filter(i => inM(PTS[i])).length > r.p.length / 2 && !r.n?.startsWith?.('Rue') && !r.n?.startsWith?.('Quai')));
  M.areas = M.areas.filter(a => !(a.k === 'parking' && inM(a.p[0])));
  const at = (s, t) => [cx + u[0] * s + v[0] * t, cy + u[1] * s + v[1] * t], R = rng(4242), trees = [], works = [], engins = [];
  const plant = (x, y, r) => { if (inPoly(x, y, p)) trees.push([x, y, r]); };
  for (let s = U0 + 14; s < U1 - 22; s += 8) { plant(...at(s, V0 + 3), 3.2); plant(...at(s + 4, V1 - 3), 3); plant(...at(s, V1 - 8.5), 2.8); } // rangée ouest, double rangée est
  for (let k = 0; k < 14; k++) { const s = U1 - 4 - R() * 16, t = V0 + 6 + R() * (V1 - V0 - 12); if (Math.abs(t - (V0 + V1) / 2) > 5 || s < U1 - 14) plant(...at(s, t), 2.6 + R() * 1.2); } // bosquet nord
  const rect = (x, y, w, d, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a * c - b * s, y + a * s + b * c]); };
  const ang = Math.atan2(u[1], u[0]);
  for (const [s, t, w, d, e] of [[U0 + 30, V0 + 18, 10, 7, 'pelle'], [(U0 + U1) / 2, V1 - 20, 8, 6, 'rouleau'], [U1 - 30, V0 + 25, 9, 6, 'camion']]) {
    const [x, y] = at(s, t); works.push(rect(x, y, w, d, ang)); engins.push({ x, y, a: ang, k: e }); }
  // sur les rues autour : une voie mangée par le chantier, avec son engin
  let nroad = 0;
  for (const r of M.roads) if (r.car && !r.br && !r.tu) for (let i = 1; i < r.p.length && nroad < 4; i++) {
    const [ax, ay] = PTS[r.p[i - 1]], [bx, by] = PTS[r.p[i]], mx = (ax + bx) / 2, my = (ay + by) / 2, L = Math.hypot(bx - ax, by - ay);
    const d = Math.hypot(mx - cx, my - cy); if (L < 14 || d > 95 || inPoly(mx, my, p) || R() < 0.5) continue;
    const ra = Math.atan2(by - ay, bx - ax), ox = -Math.sin(ra) * r.w / 4, oy = Math.cos(ra) * r.w / 4;
    if (works.some(w => Math.hypot(w[0][0] - mx, w[0][1] - my) < 40)) continue;
    works.push(rect(mx + ox, my + oy, 9, r.w / 2, ra)); engins.push({ x: mx + ox, y: my + oy, a: ra, k: ['pelle', 'camion', 'rouleau'][nroad % 3] }); nroad++;
  }
  M.trees.push(...trees); M.chantiers = [...(M.chantiers || []), ...works];
  return { p, path: path([p], true), at, U0, U1, V0, V1, u, v, engins };
})();
const buildPath = path(M.buildings.map(b => b.p), true);
const trunks = new Path2D(); for (const [x, y] of M.trees) { trunks.moveTo(x + 0.5, y); trunks.arc(x, y, 0.5, 0, 7); }
const carRoads = M.roads.filter(r => r.car);
const inPz = (x, y) => (M.pz || []).some(p => inPoly(x, y, p));
for (const r of carRoads) { // tronçon surtout dans une zone piétonne (Cartoriviera) : interdit au trafic automatique
  let n = 0; for (let i = 1; i < r.p.length; i++) { const [ax, ay] = PTS[r.p[i - 1]], [bx, by] = PTS[r.p[i]]; if (inPz((ax + bx) / 2, (ay + by) / 2)) n++; }
  if (n * 2 >= r.p.length - 1) r.pz = 1;
}
const grid = new Uint8Array(GW * GH);
{
  const mr = mask(x => { for (const r of carRoads) { x.lineWidth = r.w; x.stroke(roadPath(r)); } });
  // murs du cadastre posés sur la chaussée (culées de ponts, bords mal calés) : on les retire
  const onR = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && mr[(y | 0) * GW + (x | 0)];
  M.walls = (M.walls || []).filter(p => { const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
    return !onR(cx, cy) && p.filter(q => onR(q[0], q[1])).length < p.length * 0.4; });
  const mt = mask(x => { for (const r of M.roads) if (r.tu) { x.lineWidth = r.w + 0.6; x.stroke(roadPath(r)); } }); // passages sous immeuble
  const mb = mask(x => { x.fill(buildPath); x.fill(trunks); x.fill(path(M.walls, true)); x.fill(path(M.chantiers || [], true)); }), mw = mask(x => x.fill(lakePath));
  for (let i = 0; i < mb.length; i++) if (mt[i]) mb[i] = 0;
  const mp = mask(x => { x.fill(pierFill); x.lineWidth = 4; x.stroke(pierLine); });
  for (let i = 0; i < grid.length; i++) grid[i] = mb[i] * BUILD | mw[i] * WATER | mr[i] * ROAD | mp[i] * PIER;
}
const cell = (x, y) => (x < 0 || y < 0 || x >= GW || y >= GH ? -1 : grid[(y | 0) * GW + (x | 0)]);
const walkable = (x, y) => { const c = cell(x, y); return c >= 0 && !(c & BUILD) && (!(c & WATER) || !!(c & PIER)); };
const sailable = (x, y) => { const c = cell(x, y); return c >= 0 && !!(c & WATER) && !(c & (BUILD | PIER)); };
const onRoad = (x, y) => walkable(x, y) && !!(cell(x, y) & ROAD);
function nearest(x, y, ok, rmax = 60) {
  if (ok(x, y)) return [x, y];
  for (let r = 1; r < rmax; r++) for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (ok(px, py)) return [px, py];
  }
  return null;
}

// ---------- sol pré-dessiné (2 px par mètre) ----------
const AREA = { stairs: '#b9ae98', green: '#7ba453', wood: '#4f7d3a', vine: '#93ad5c', cem: '#9fb08f', pitch: '#5f9b4b', beach: '#dcca98', parking: '#a3a19b', place: '#d6cab0', pier: '#9c7f58' };
// sol en vectoriel, redessiné à chaque image : net à tous les zooms. Rues regroupées par largeur et couleur.
function groups(roads, key) {
  const m = new Map();
  for (const r of roads) { const k = key(r); if (!m.has(k)) m.set(k, new Path2D()); m.get(k).addPath(roadPath(r)); }
  return [...m].map(([k, p]) => [...k.split('|'), p]);
}
const foot = M.roads.filter(r => !r.car), railBridges = path(M.railBridges || [], false);
const GROUND = {
  areas: ['place', 'parking', 'green', 'vine', 'cem', 'wood', 'pitch', 'beach', 'stairs'].map(k => [AREA[k], path(M.areas.filter(a => a.k === k && !a.line).map(a => a.p), true)]),
  shore: path([M.lake.slice(0, -2)], false),
  foot: groups(foot, r => (r.k === 'steps' ? '#a99c82' : '#dccfb2') + '|' + r.w),
  curb: groups(carRoads, r => '#d2cbbb|' + (r.w + 3)).sort((a, b) => b[1] - a[1]),
  // pavés des zones piétonnes d'abord, puis rues résidentielles, puis bitume : aux carrefours, la vraie route passe dessus
  road: groups(carRoads, r => (r.pz ? '#b9ad98' : r.k === 'living_street' ? '#7c766d' : '#505157') + '|' + r.w)
    .sort((a, b) => ['#b9ad98', '#7c766d', '#505157'].indexOf(a[0]) - ['#b9ad98', '#7c766d', '#505157'].indexOf(b[0]) || b[1] - a[1]),
  mid: groups(carRoads.filter(r => r.w >= 7 && !r.ow && !r.pz), () => 'x|0')[0]?.[2] || new Path2D(),
  steps: groups(foot.filter(r => r.k === 'steps'), () => 'x|0')[0]?.[2] || new Path2D(),
  rails: path(M.rails, false),
  water: path((M.water || []).map(w => w.p), true),
  streams: [7, 2.2].map(w => ['#3d82b3', w, path((M.streams || []).filter(r => r.w === w).map(r => r.p), false)]),
  fountains: (() => { const p = new Path2D(); for (const [x, y] of M.fountains) { p.moveTo(x + 1.6, y); p.arc(x, y, 1.6, 0, 7); } return p; })(),
  basins: (() => { const p = new Path2D(); for (const [x, y] of M.fountains) { p.moveTo(x + 1.1, y); p.arc(x, y, 1.1, 0, 7); } return p; })(),
};
const reliefTiles = (M.relief || []).map(([f, x0, y0, x1, y1]) => { const im = new Image(); im.src = 'relief/' + f; return { im, x0, y0, x1, y1 }; });
function paintRelief(g) {
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.4;
  for (const t of reliefTiles) if (t.im.complete && t.im.naturalWidth) g.drawImage(t.im, t.x0, t.y0, t.x1 - t.x0, t.y1 - t.y0);
  g.restore();
}
const vertSat = new Image(); vertSat.src = 'vert_sat.png'; // masque de végétation tiré de l'orthophoto, outils/fetch_satellite.py
function paintMarche(g) { // pavés clairs, « frissons » rappelant la brise du lac, bande de plage côté lac
  const { at, U0, U1, V0, V1 } = MARCHE; g.save(); g.fillStyle = '#d9d4c9'; g.fill(MARCHE.path); g.clip(MARCHE.path);
  g.strokeStyle = 'rgba(120,115,105,0.22)'; g.lineWidth = 1.4; g.lineCap = 'round';
  for (let s = U0 + 4; s < U1 - 18; s += 5) { g.beginPath(); for (let t = V0; t <= V1; t += 2) { const [x, y] = at(s + Math.sin(t * 0.18 + s * 0.07) * 1.8, t); g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = '#c8b996'; g.beginPath(); for (const [s, t] of [[U1 - 20, V0], [U1, V0], [U1, V1], [U1 - 20, V1]]) g.lineTo(...at(s, t)); g.fill(); // bosquet nord (gravier)
  g.fillStyle = '#e8d6a6'; g.beginPath(); for (const [s, t] of [[U0, V0 + 15], [U0 + 7, V0 + 15], [U0 + 7, V1 - 20], [U0, V1 - 20]]) g.lineTo(...at(s, t)); g.fill(); // plage
  g.restore();
}
function paintGround(g, onWater) { // onWater : animation de l'eau, peinte avant les routes pour passer sous les ponts
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = '#c3bcab'; g.fillRect(0, 0, GW, GH);
  for (const [c, p] of GROUND.areas) { g.fillStyle = c; g.fill(p); }
  if (MARCHE) paintMarche(g);
  if (vertSat.complete && vertSat.naturalWidth) { g.globalAlpha = 0.9; g.drawImage(vertSat, 0, 0, GW, GH); g.globalAlpha = 1; } // jardins vus du ciel (SWISSIMAGE)
  g.fillStyle = '#2f6d9b'; g.fill(lakePath);
  g.fillStyle = '#3d82b3'; g.fill(GROUND.water); g.strokeStyle = '#2e6f9c'; g.lineWidth = 0.6; g.stroke(GROUND.water); // Veveyse, ruisseaux, bassins
  for (const [c, w, p] of GROUND.streams) { g.strokeStyle = c; g.lineWidth = +w; g.stroke(p); }
  if (onWater) onWater();
  g.strokeStyle = '#9cc3d9'; g.lineWidth = 1.2; g.stroke(GROUND.shore);
  g.fillStyle = g.strokeStyle = AREA.pier; g.fill(pierFill); g.lineWidth = 4; g.stroke(pierLine);
  for (const [c, w, p] of GROUND.foot) { g.strokeStyle = c; g.lineWidth = +w; g.stroke(p); }
  for (const [c, w, p] of GROUND.curb) { g.strokeStyle = c; g.lineWidth = +w; g.stroke(p); }
  for (const [c, w, p] of GROUND.road) { g.strokeStyle = c; g.lineWidth = +w; g.stroke(p); }
  g.setLineDash([3, 4]); g.lineWidth = 0.25; g.strokeStyle = '#ece6c8'; g.stroke(GROUND.mid);
  g.setLineDash([0.3, 0.5]); g.lineWidth = 1.8; g.strokeStyle = '#857463'; g.stroke(GROUND.steps);
  g.setLineDash([0.25, 0.65]); g.lineWidth = 2.6; g.strokeStyle = '#5a4a3a'; g.stroke(GROUND.rails); g.setLineDash([]);
  g.lineWidth = 2; g.strokeStyle = '#3b3b3e'; g.stroke(GROUND.rails);
  g.lineWidth = 1.5; g.strokeStyle = '#857b6d'; g.stroke(GROUND.rails);
  for (const r of carRoads) if (r.br) { // pont routier : parapets puis chaussée, par-dessus les voies
    g.lineCap = 'butt'; g.lineWidth = r.w + 2; g.strokeStyle = '#77736c'; g.stroke(roadPath(r));
    g.lineWidth = r.w; g.strokeStyle = '#505157'; g.stroke(roadPath(r)); g.lineCap = 'round';
  }
  if (opts.relief) paintRelief(g);
  g.fillStyle = '#9a9488'; g.fill(GROUND.fountains); g.fillStyle = '#5fa8d3'; g.fill(GROUND.basins);
}
// petite carte (1 px par mètre), toits en gris
const mapC = document.createElement('canvas');
mapC.width = GW; mapC.height = GH;
{ const g = mapC.getContext('2d'); paintGround(g); g.fillStyle = '#7a746c'; g.fill(buildPath); }

const WATER_FILETS = [[0, 0, 2.6, 0.7, 3.4, 0.38], [1.4, 0.7, 1.5, 1.2, 5, 0.25], [-1.3, -0.8, 3.6, 0.5, 4.2, 0.3], [0.6, -1.5, 2.1, 0.9, 6, 0.22], [-0.7, 1.4, 4.3, 0.4, 3, 0.2]];
// ---------- bâtiments (fausse 3D en perspective) ----------
const ROOFS = ['#b4532f', '#a3472c', '#c26a42', '#7e8087', '#8f8a83', '#5c5e64', '#c8beac'];
const WALLS = ['#e0d6c4', '#d4c6ad', '#cfc9bf', '#e6dccb'];
const LIGHT = [-0.55, -0.83];
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) * f | 0},${(n >> 8 & 255) * f | 0},${(n & 255) * f | 0})`;
}
// toits réels (swissBUILDINGS3D) : pans inclinés, murs redessinés depuis les bords libres des pans
const TILES = ['#b4532f', '#a3472c', '#c26a42', '#9a4a32', '#7e8087', '#6b6d73'], FLAT = ['#9b978f', '#a8a39a', '#8c8a86', '#b0aaa0'];
const SUN = [-0.4, -0.55, 0.73];
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
function inPoly(x, y, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < p[j][0] + (y - p[j][1]) * (p[i][0] - p[j][0]) / (p[i][1] - p[j][1])) c = !c; return c; }
function roofMesh(b, wall) {
  const R = rng(b.c * 7919 + (b.p[0][0] * 31 | 0) + (b.p[0][1] * 17 | 0)), tile = TILES[(R() * TILES.length) | 0], flat = FLAT[(R() * FLAT.length) | 0];
  const pans = b.r.map(r => {
    const n = r.slice(0, 3), pts = [];
    for (let i = 3; i < r.length; i += 3) pts.push([r[i], r[i + 1], r[i + 2]]);
    let area = 0; for (let i = 0; i < pts.length; i++) { const q = pts[i], w = pts[(i + 1) % pts.length]; area += q[0] * w[1] - w[0] * q[1]; }
    const isFlat = n[2] > 0.97, lit = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2];
    return { n, pts, sgn: Math.sign(area) || 1, area: Math.abs(area) / 2, flat: isFlat, z: pts.reduce((s, q) => s + q[2], 0) / pts.length,
      col: shade(isFlat ? flat : tile, clamp(0.45 + 0.65 * lit, 0.35, 1.08)) };
  });
  // bords partagés par deux pans (faîtages, noues) : pas de mur dessous
  const key = (a, c) => `${a[0].toFixed(1)},${a[1].toFixed(1)},${a[2].toFixed(0)}|${c[0].toFixed(1)},${c[1].toFixed(1)},${c[2].toFixed(0)}`, seen = new Map();
  for (const pn of pans) pn.pts.forEach((q, i) => { const k = key(q, pn.pts[(i + 1) % pn.pts.length]); seen.set(k, (seen.get(k) || 0) + 1); });
  const walls = [];
  for (const pn of pans) pn.pts.forEach((q, i) => {
    const r = pn.pts[(i + 1) % pn.pts.length];
    if (seen.has(key(r, q)) || q[2] + r[2] < 1) return;
    const dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1, nx = dy / l * pn.sgn, ny = -dx / l * pn.sgn;
    walls.push({ q, r, nx, ny, mx: (q[0] + r[0]) / 2, my: (q[1] + r[1]) / 2, col: shade(wall, 0.6 + 0.35 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1])) });
  });
  pans.sort((a, c) => a.z - c.z);
  // détails inventés mais plausibles : cheminées (fument parfois), velux, clims, paraboles
  const deco = [], zAt = (pn, x, y) => { const [a] = pn.pts; return a[2] - (pn.n[0] * (x - a[0]) + pn.n[1] * (y - a[1])) / pn.n[2]; };
  const spot = (pn, high) => {
    const xs = pn.pts.map(q => q[0]), ys = pn.pts.map(q => q[1]); let best = null;
    for (let k = 0; k < 12; k++) {
      const x = Math.min(...xs) + R() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + R() * (Math.max(...ys) - Math.min(...ys));
      if (inPoly(x, y, pn.pts) && inPoly(x + 0.8, y + 0.8, pn.pts) && inPoly(x - 0.8, y - 0.8, pn.pts) && (!best || !high || zAt(pn, x, y) > best[2])) best = [x, y, zAt(pn, x, y)];
      if (best && !high) break;
    }
    return best;
  };
  let chim = 0; const maxChim = pans.reduce((a, pn) => a + pn.area, 0) > 250 ? 2 : 1;
  for (const pn of [...pans].sort((a, b) => b.area - a.area)) {
    if (pn.flat) {
      if (pn.area > 25) for (let k = 0; k < 1 + R() * 3; k++) { const s = spot(pn); if (s) deco.push({ t: 'box', x: s[0], y: s[1], z: s[2], w: 1 + R() * 0.8, d: 0.7 + R() * 0.5, h: 0.6 + R() * 0.4, col: '#c9c9c4' }); }
      if (pn.area > 30 && R() < 0.35) { const s = spot(pn); if (s) deco.push({ t: 'dish', x: s[0], y: s[1], z: s[2] + 0.6 }); }
    } else if (pn.area > 10) {
      if (chim < maxChim && R() < 0.45) { const s = spot(pn, true); if (s) { chim++; deco.push({ t: 'box', x: s[0], y: s[1], z: s[2] - 0.3, w: 0.6 + R() * 0.5, d: 0.5 + R() * 0.3, h: 1.2 + R() * 0.6, rot: Math.atan2(pn.n[1], pn.n[0]), col: ['#8a4a3a', '#9a8f84', '#7d6a5c'][R() * 3 | 0], top: '#3a2a26', smoke: R() < 0.3, ph: R() }); } }
      if (pn.area > 18 && R() < 0.4) { const s = spot(pn); if (s) deco.push({ t: 'velux', pn, x: s[0], y: s[1] }); }
      if (R() < 0.08) { const s = spot(pn); if (s) deco.push({ t: 'dish', x: s[0], y: s[1], z: s[2] + 0.4 }); }
    }
  }
  return { pans, walls, deco, zAt };
}
const blds = M.buildings.map(b => {
  let p = b.p, area = 0;
  for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; area += x1 * y2 - x2 * y1; }
  if (area < 0) p = [...p].reverse();
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), wall = WALLS[b.c % WALLS.length];
  const edges = p.map((q, i) => {
    const r = p[(i + 1) % p.length], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1;
    const nx = dy / l, ny = -dx / l; // normale extérieure
    return { nx, ny, mx: (q[0] + r[0]) / 2, my: (q[1] + r[1]) / 2, col: shade(wall, 0.6 + 0.35 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1])) };
  });
  return { p, h: b.h, edges, roof: ROOFS[b.c], rim: shade(ROOFS[b.c], 0.7), mesh: b.r && roofMesh(b, wall),
    cx: xs.reduce((s, v) => s + v, 0) / xs.length, cy: ys.reduce((s, v) => s + v, 0) / ys.length,
    x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
});

// passages sous les immeubles : là où une rue `tu` coupe un mur, une ouverture sombre dans la façade
for (const r of M.roads) if (r.tu) for (let i = 1; i < r.p.length; i++) {
  const [ax, ay] = M.pts[r.p[i - 1]], [bx, by] = M.pts[r.p[i]];
  for (const b of blds) { if (Math.max(ax, bx) < b.x0 || Math.min(ax, bx) > b.x1 || Math.max(ay, by) < b.y0 || Math.min(ay, by) > b.y1) continue;
    b.p.forEach((q, k) => { const w = b.p[(k + 1) % b.p.length], ex = w[0] - q[0], ey = w[1] - q[1], dx = bx - ax, dy = by - ay, den = dx * ey - dy * ex; if (!den) return;
      const t = ((q[0] - ax) * ey - (q[1] - ay) * ex) / den, u = ((q[0] - ax) * dy - (q[1] - ay) * dx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) return; const L = Math.hypot(ex, ey) || 1, hw = Math.min(r.w / 2 + 0.4, L / 2) / L;
      (b.holes ||= []).push({ k, u0: Math.max(0, u - hw), u1: Math.min(1, u + hw), z: Math.min(3.4, b.h - 0.5) }); }); }
}
// ---------- graphes des rues (voitures) et des trottoirs (piétons) ----------
const carAdj = new Map(), busAdj = new Map(), footAdj = new Map(), edgeRoad = new Map();
const link = (adj, a, b) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); };
for (const r of M.roads) for (let i = 1; i < r.p.length; i++) {
  const a = r.p[i - 1], b = r.p[i];
  edgeRoad.set(a + ',' + b, r); edgeRoad.set(b + ',' + a, r);
  link(footAdj, a, b); link(footAdj, b, a);
  if (r.car) { link(busAdj, a, b); if (!r.ow) link(busAdj, b, a); }
  if (r.car && !r.pz && !r.nc) { link(carAdj, a, b); if (!r.ow) link(carAdj, b, a); }
}
const onMap = i => { const [x, y] = xy(i); return x > 5 && y > 5 && x < GW - 5 && y < GH - 5; };
function nextNode(adj, from, at, line) {
  const n = adj.get(at) || [], c = n.filter(k => k !== from && onMap(k));
  const l = line && c.filter(k => line.has(at + ',' + k));
  return l && l.length ? pick(l) : c.length ? pick(c) : null;
}
// lignes VMCV : tronçons de rue parcourus par chaque ligne (dans les deux sens)
// chaque tracé VMCV (aller, retour) est calé sur les rues : points tous les 8 m accrochés au carrefour le plus proche,
// reliés par le plus court chemin (sens uniques respectés) ; la boucle aller + retour se referme.
const busNodes = [...busAdj.keys()];
function snap(x, y) { let b = null, bd = 10; for (const n of busNodes) { const d = Math.hypot(PTS[n][0] - x, PTS[n][1] - y); if (d < bd) { bd = d; b = n; } } return b; }
function shortest(a, b) {
  const dist = new Map([[a, 0]]), prev = new Map(), heap = [[0, a]];
  while (heap.length) {
    let mi = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[mi][0]) mi = i;
    const [d, u] = heap.splice(mi, 1)[0];
    if (u === b) { const out = [b]; let k = b; while (k !== a) out.unshift(k = prev.get(k)); return [d, out]; }
    if (d > dist.get(u) || d > 1500) continue;
    for (const w of busAdj.get(u) || []) {
      const nd = d + Math.hypot(PTS[w][0] - PTS[u][0], PTS[w][1] - PTS[u][1]);
      if (nd < (dist.get(w) ?? Infinity)) { dist.set(w, nd); prev.set(w, u); heap.push([nd, w]); }
    }
  }
  return null;
}
function lineRoute(l) {
  const seq = [];
  // ponytail: seul le plus long tracé (souvent l'aller) est suivi ; le retour, haché par le bord de carte, ferait des détours
  const g = l.ls.reduce((a, b) => (b.length > a.length ? b : a));
  for (let i = 1; i < g.length; i++) {
    const [ax, ay] = g[i - 1], [bx, by] = g[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
    for (let k = 0; k <= n; k++) { const s = snap(ax + (bx - ax) * k / n, ay + (by - ay) * k / n); if (s !== null && s !== seq[seq.length - 1]) seq.push(s); }
  }
  if (seq.length < 3) return null;
  const route = [seq[0]];
  for (let i = 1; i < seq.length; i++) {
    const a = route[route.length - 1], r = shortest(a, seq[i]);
    if (!r) { if (route.length < 3) route.splice(0, route.length, seq[i]); continue; }
    const direct = Math.hypot(PTS[seq[i]][0] - PTS[a][0], PTS[seq[i]][1] - PTS[a][1]);
    if (r[0] > direct * 1.6 + 25) { // accroché à la mauvaise rue (ou à contresens) : on saute ce point
      if (route.length < 3) route.splice(0, route.length, seq[i]); // mauvais départ : on repart d'ici
      continue;
    }
    route.push(...r[1].slice(1));
  }
  // boucle pas refermable (ligne qui sort de la carte) : le bus repart du début quand il arrive au bout
  return route.length > 5 ? route : null;
}
const busLines = M.busLines.map(l => ({ n: l.n, route: lineRoute(l) })).filter(l => l.route);
const carEdges = [], footEdges = [];
for (const [a, ns] of carAdj) for (const b of ns) if (onMap(a) && onMap(b)) carEdges.push([a, b]);
for (const [a, ns] of footAdj) for (const b of ns) if (onMap(a) && onMap(b)) footEdges.push([a, b]);
// point visé quand on roule de a vers b, décalé à droite (on roule à droite en Suisse)
function lanePoint(a, b, off) {
  const [ax, ay] = xy(a), [bx, by] = xy(b), l = Math.hypot(bx - ax, by - ay) || 1;
  return [bx - (by - ay) / l * off, by + (bx - ax) / l * off];
}

// ---------- véhicules ----------
const TYPES = {
  car:  { l: 4.3, w: 1.9, acc: 12, brake: 26, max: 28, drag: 0.4, turn: 2.5, grip: 8, cruise: 9 },
  van:  { l: 5.3, w: 2.1, acc: 8, brake: 20, max: 23, drag: 0.45, turn: 2.1, grip: 7, cruise: 8 },
  bus:  { l: 11, w: 2.55, acc: 5, brake: 14, max: 17, drag: 0.5, turn: 1.4, grip: 6, cruise: 7 },
  bike: { l: 1.8, w: 0.6, acc: 9, brake: 18, max: 26, drag: 0.35, turn: 3.2, grip: 10, cruise: 8, prog: 1 },
  boat: { l: 6, w: 2.4, acc: 6, brake: 6, max: 16, drag: 0.5, turn: 1.3, grip: 1.5 },
};
const COLORS = ['#d8402f', '#2f6fd2', '#e8c42a', '#f0f0ec', '#26272b', '#3ba55c', '#8d4fd1', '#e07b28', '#7fb8d8', '#9a2a3c'];
const vehicles = [];
// ---------- garages : stations-service et garages pour les voitures, magasins de vélos pour les vélos ----------
const MOTIFS = { car: [['', 'Aucun'], ['bandes', 'Bandes'], ['flammes', 'Flammes'], ['damier', 'Damier'], ['pois', 'Pois'], ['eclair', 'Éclairs']],
  bike: [['', 'Aucun'], ['panier', 'Panier'], ['fanion', 'Fanion'], ['fluo', 'Pneus fluo']] };
const PAINT = ['#d8402f', '#e07b28', '#e8c42a', '#3ba55c', '#2f6fd2', '#7fb8d8', '#8d4fd1', '#e85aa8', '#f0f0ec', '#26272b', '#9a2a3c', '#c0c4c8'];
let garageDiv = null, garageAway = true;
function garageCheck(v) {
  const kind = v && (v.type === 'car' || v.type === 'van' ? 'car' : v.type === 'bike' ? 'bike' : null);
  const g = kind && places.find(p => (kind === 'car' ? /^(fuel|car_wash|shop:car_repair|shop:car)$/ : /^(shop:bicycle|bicycle_rental)$/).test(p.k) && Math.hypot(p.tx - v.x, p.ty - v.y) < 14);
  const sp = v ? Math.hypot(v.vx, v.vy) : 0;
  if (!g) garageAway = true;
  if (garageDiv && (!g || sp > 3)) { garageDiv.remove(); garageDiv = null; }
  if (g && !garageDiv && garageAway && sp < 1.5) { garageAway = false; openGarage(v, kind, g); }
}
function openGarage(v, kind, g) {
  const d = garageDiv = document.createElement('div'); document.body.appendChild(d);
  d.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(340px,92vw);background:rgba(18,20,26,.94);color:#eee;font:14px system-ui;border:1px solid #555;border-radius:12px;padding:14px;z-index:6;user-select:none;-webkit-user-select:none';
  d.addEventListener('pointerdown', e => e.stopPropagation()); d.addEventListener('keydown', e => e.stopPropagation());
  const sw = (cols, on, attr) => cols.map(c => `<span data-${attr}="${c}" style="display:inline-block;width:30px;height:30px;margin:3px;border-radius:50%;background:${c};cursor:pointer;border:3px solid ${c === on ? '#ffd23a' : '#0000'}"></span>`).join('');
  const draw = () => { d.innerHTML = `<div style="font-weight:bold;color:#ffd23a;font-size:16px">🔧 ${g.n}</div><div style="color:#aaa;font-size:12px;margin-bottom:8px">${kind === 'car' ? 'Peinture et déco de ta voiture' : 'Couleur et accessoires de ton vélo'} · gratuit</div>
    <div>Couleur</div><div>${sw(PAINT, v.color, 'c')}</div>
    <div style="margin-top:6px">${kind === 'car' ? 'Motif' : 'Accessoire'}</div><div>${MOTIFS[kind].map(([m, n]) => `<span data-m="${m}" style="display:inline-block;padding:6px 10px;margin:3px;border-radius:14px;cursor:pointer;background:${(v.motif || '') === m ? '#ffd23a' : '#333'};color:${(v.motif || '') === m ? '#111' : '#eee'}">${n}</span>`).join('')}</div>
    ${v.motif ? `<div style="margin-top:6px">Couleur du ${kind === 'car' ? 'motif' : 'détail'}</div><div>${sw(PAINT, v.motifCol, 'mc')}</div>` : ''}
    <div data-ok style="margin-top:10px;text-align:center;padding:10px;border-radius:8px;background:#ffd23a;color:#111;font-weight:bold;cursor:pointer">C'est parti !</div>`; };
  d.onclick = e => { const t = e.target.closest('[data-c],[data-m],[data-mc],[data-ok]'); if (!t) return;
    if (t.dataset.ok != null) { d.remove(); garageDiv = null; return; }
    if (t.dataset.c) v.color = t.dataset.c; if (t.dataset.mc) v.motifCol = t.dataset.mc;
    if (t.dataset.m != null) { v.motif = t.dataset.m || null; v.motifCol ||= '#f0f0ec'; }
    sound.pickup(); draw(); };
  draw(); banner(`Garage « ${g.n} » : choisis ta couleur et ta déco.`, 'Vélocité');
}
const newVehicle = (type, x, y, a, color) => ({ type, x, y, a, vx: 0, vy: 0, l: TYPES[type].l, w: TYPES[type].w, color: color || pick(COLORS), ai: null });
function fits(v, x, y, a) {
  const c = Math.cos(a), s = Math.sin(a), ok = v.type === 'boat' ? sailable : walkable;
  for (const [u, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const lx = u * v.l / 2, ly = w * v.w / 2;
    if (!ok(x + lx * c - ly * s, y + lx * s + ly * c)) return false;
  }
  return true;
}
const crowded = (x, y, r) => vehicles.some(o => Math.hypot(o.x - x, o.y - y) < r);
function park(r, t) {
  const i = Math.min(r.p.length - 2, (t * (r.p.length - 1)) | 0), [ax, ay] = xy(r.p[i]), [bx, by] = xy(r.p[i + 1]);
  const a = Math.atan2(by - ay, bx - ax), f = Math.random(), off = r.w / 2 - 1.1;
  const x = ax + (bx - ax) * f - Math.sin(a) * off, y = ay + (by - ay) * f + Math.cos(a) * off;
  const v = newVehicle(Math.random() < 0.2 ? 'van' : 'car', x, y, a);
  if (x < 5 || y < 5 || x > GW - 5 || y > GH - 5 || !fits(v, x, y, a) || crowded(x, y, 6)) return null;
  vehicles.push(v); return v;
}
const laneOff = (v, r) => r.ow && v.type !== 'bike' ? 0 : v.type === 'bike' ? r.w / 2 - 0.7 : Math.min(r.w / 4, 1.7);
function parkBike(r) { // vélo posé au bord du trottoir
  const i = (Math.random() * (r.p.length - 1)) | 0, [ax, ay] = xy(r.p[i]), [bx, by] = xy(r.p[i + 1]);
  const a = Math.atan2(by - ay, bx - ax), f = Math.random(), off = (r.w / 2 + 0.9) * (Math.random() < 0.5 ? 1 : -1);
  const x = ax + (bx - ax) * f - Math.sin(a) * off, y = ay + (by - ay) * f + Math.cos(a) * off;
  const v = newVehicle('bike', x, y, a + Math.PI / 2, pick(['#1f8a70', '#d8402f', '#2f6fd2', '#26272b', '#e8c42a']));
  if (x < 5 || y < 5 || x > GW - 5 || y > GH - 5 || !fits(v, x, y, v.a) || crowded(x, y, 2.5)) return null;
  vehicles.push(v); return v;
}
function placeAI(v, farFrom, start, near = farFrom) { // near : on reste autour du joueur (la ville est grande)
  for (let k = 0; k < 400; k++) {
    const ri = v.line ? (start ? Math.min(k >> 3, v.line.route.length - 2) : (Math.random() * (v.line.route.length - 1)) | 0) : 0;
    const [a, b] = v.line ? [v.line.route[ri], v.line.route[ri + 1]] : pick(carEdges);
    const r = edgeRoad.get(a + ',' + b);
    if (!r || !((v.line ? busAdj : carAdj).get(a) || []).includes(b) || !onMap(a) || !onMap(b)) continue;
    const [x, y] = lanePoint(b, a, -laneOff(v, r)); // départ au début du tronçon, côté droit
    if (farFrom && Math.hypot(x - farFrom.x, y - farFrom.y) < 110) continue;
    if (near && !v.line && k < 380 && Math.hypot(x - near.x, y - near.y) > 260) continue;
    if (vehicles.some(o => o !== v && Math.hypot(o.x - x, o.y - y) < 9)) continue;
    const [bx, by] = xy(b);
    Object.assign(v, { x, y, a: Math.atan2(by - y, bx - x), vx: 0, vy: 0 });
    v.ai = { a, b, i: ri, sp: 0, wait: 0, stuck: 0, ghost: 0, stop: 0 };
    return true;
  }
  return false;
}

// ---------- départ : devant l'Hôtel de Ville ----------
const [sx, sy] = nearest(M.start[0], M.start[1], onRoad, 120);
const player = { x: sx, y: sy, a: -Math.PI / 2, inV: null };

const parkRoads = carRoads.filter(r => r.w >= 5 && r.k !== 'primary');
const CITY = Math.min(8, GW * GH / 335000); // taille de la carte par rapport à la petite zone de test
for (let n = 0, t = 0; n < 40 * CITY && t < 40000; t++) if (park(pick(parkRoads), Math.random())) n++;
// une voiture garée tout près du départ
{
  const near = parkRoads.map(r => [Math.min(...r.p.map(i => Math.hypot(xy(i)[0] - sx, xy(i)[1] - sy))), r]).sort((a, b) => a[0] - b[0]);
  outer: for (const [, r] of near.slice(0, 10)) for (let k = 0; k < 30; k++) {
    const v = park(r, Math.random());
    if (v) { if (Math.hypot(v.x - sx, v.y - sy) < 40) { v.color = '#d8402f'; v.type = 'car'; v.l = TYPES.car.l; v.w = TYPES.car.w; break outer; } vehicles.pop(); }
  }
}
for (const l of busLines) { const v = newVehicle('bus', 0, 0, 0, '#2b8bc4'); v.line = l; if (placeAI(v, player)) vehicles.push(v); }
for (let n = 0; n < 10; n++) { const v = newVehicle('bike', 0, 0, 0, pick(['#1f8a70', '#d8402f', '#2f6fd2', '#e8c42a'])); if (placeAI(v, player)) vehicles.push(v); }
for (let n = 0, t = 0; n < 25 * CITY && t < 30000; t++) if (parkBike(pick(parkRoads))) n++;
// un vélo juste à côté du départ
for (let t = 0; t < 400; t++) { const r = pick(parkRoads); if (r.p.some(i => Math.hypot(xy(i)[0] - sx, xy(i)[1] - sy) < 40)) { const b = parkBike(r); if (b && Math.hypot(b.x - sx, b.y - sy) < 30) break; if (b) vehicles.pop(); } }
for (let n = 0; n < 18; n++) { const v = newVehicle(Math.random() < 0.15 ? 'van' : 'car', 0, 0, 0); if (placeAI(v, player)) vehicles.push(v); }
for (let n = 0, t = 0; n < 6 && t < 20000; t++) {
  const x = rnd(0, GW), y = rnd(0, GH), v = newVehicle('boat', x, y, rnd(0, 6.28), pick(['#f4f4f0', '#e8c42a', '#d8402f']));
  if (!fits(v, x, y, v.a) || crowded(x, y, 12)) continue;
  let shore = false;
  for (let k = 0; k < 12 && !shore; k++) shore = walkable(x + Math.cos(k * 0.52) * 9, y + Math.sin(k * 0.52) * 9);
  if (shore) { vehicles.push(v); n++; }
}

// ---------- piétons ----------
const SHIRTS = ['#d8402f', '#2f6fd2', '#e8c42a', '#3ba55c', '#8d4fd1', '#f0f0ec', '#26272b', '#e07b28', '#d86fa8'];
const SKINS = ['#f1c9a5', '#d9a77e', '#b07a52', '#7d5136'];
const peds = [];
function placePed(p, farFrom, near = farFrom) {
  for (let k = 0; k < 200; k++) {
    const [a, b] = pick(footEdges), [x, y] = lanePoint(b, a, -pedOff(p, a, b));
    if (farFrom && Math.hypot(x - farFrom.x, y - farFrom.y) < 90) continue;
    if (near && k < 190 && Math.hypot(x - near.x, y - near.y) > 220) continue;
    if (!walkable(x, y)) continue;
    Object.assign(p, { x, y, from: a, to: b, down: 0, dodge: 0 });
    return true;
  }
  return false;
}
function pedOff(p, a, b) { const r = edgeRoad.get(a + ',' + b); return r.car ? (r.w / 2 + 1.1) * p.side : p.lat; }
function newPed(x, y) {
  return { x, y, a: 0, side: Math.random() < 0.5 ? 1 : -1, lat: rnd(-0.6, 0.6), sp: rnd(1.1, 1.7), shirt: pick(SHIRTS), skin: pick(SKINS),
    down: 0, dodge: 0, dx: 0, dy: 0, spin: 0, say: '', sayT: 0, from: null, to: null };
}
for (let n = 0; n < 80; n++) { const p = newPed(0, 0); if (placePed(p, null, player)) peds.push(p); }
{ // devant Génio Délices (rue du Léman 3) : un gars qui dit salut à chaque passage
  const g = M.pois.find(p => /geniodelices/i.test(p.n));
  if (g) { g.n = 'Génio Délices'; // sur la rue, juste devant la porte : point de rue le plus proche, puis on recule vers la boutique
    // à l'angle rue du Léman / rue du Lac : sur le trottoir, dans le coin côté boutique
    const P = M.pts, ix = i => M.roads.filter(r => r.n === i).flatMap(r => r.p);
    const L = ix('Rue du Léman'), C = new Set(ix('Rue du Lac')), k = L.filter(i => C.has(i)).sort((a, b) => Math.hypot(P[a][0] - g.x, P[a][1] - g.y) - Math.hypot(P[b][0] - g.x, P[b][1] - g.y))[0];
    let s = null;
    if (k != null) { const [cx, cy] = P[k], u = (x, y) => { const d = Math.hypot(x - cx, y - cy) || 1; return [(x - cx) / d, (y - cy) / d]; };
      const dir = (pts) => pts.filter(i => i !== k && Math.hypot(P[i][0] - cx, P[i][1] - cy) < 60).map(i => u(...P[i])).sort((a, b) => (b[0] * (g.x - cx) + b[1] * (g.y - cy)) - (a[0] * (g.x - cx) + a[1] * (g.y - cy)))[0];
      const a = dir(L), b = dir([...C]);
      if (a && b) { const x = cx + a[0] * 4.5 + b[0] * 5, y = cy + a[1] * 4.5 + b[1] * 5; s = walkable(x, y) ? [x, y] : nearest(x, y, walkable, 6); } }
    s = s || nearest(g.x, g.y, onRoad, 30) || nearest(g.x, g.y, walkable, 15);
    if (s) { const d = k != null ? 0 : Math.hypot(g.x - s[0], g.y - s[1]) || 1; for (let k = 0.5; k < Math.min(d, 4); k += 0.5) { const x = s[0] + (g.x - s[0]) / d * k, y = s[1] + (g.y - s[1]) / d * k; if (!walkable(x, y)) break; s = [x, y]; }
      peds.push(Object.assign(newPed(s[0], s[1]), { fixed: true, home: s, shirt: '#e2462f', a: Math.PI / 2, near: false })); } }
}
const say = (p, t, d = 2.2) => { p.say = t; p.sayT = d; };
// ponytail: actualité tapée à la main (recherche du 18/12/2026, RTS, Le Courrier, Radio Lac, agendas) ; à rafraîchir de temps en temps
const NEWS = ['Le 2e tour de la Municipalité, c\'est le 20 !', 'Trois candidates pour un siège, t\'as voté ?', 'Pas de marché de Noël sur la Place du Marché…',
  'Ces travaux sur la Place du Marché…', 'On se fait une fondue au Village de Noël ?', 'Le Village de Noël est à Scanavin cette année.',
  '10 ans que la Fête des Vignerons est à l\'UNESCO !', 'Il caille au bord du lac !', 'T\'as vu la fourchette dans le lac ?',
  'Le service de la culture, quel feuilleton…', 'Vivement la prochaine Fête des Vignerons !', 'Il paraît qu\'il y a une patinoire ?',
  'J\'ai fait coucou à la statue de Chaplin.', 'On monte au Pèlerin en funi ?', 'Le marché du samedi, c\'est sacré.',
  'Tu vas au Rocking Chair ce soir ?', 'Encore un bus VMCV qui passe plein…', 'Ces pigeons du quai Perdonnet !',
  'Le lac est d\'huile aujourd\'hui.', 'On se baigne au Bout du Monde ? Non ? Bon.', 'T\'as vu les Dents du Midi ce matin ?',
  'Images, c\'était génial cette année.', 'Un café à la Grenette ?', 'La gare est encore en travaux ?'];
const ACTU = (window.ACTU || []).map(a => a.p).filter(Boolean); // actu reformulée par outils/fetch_actu.py, sans source
let newsBag = [];
const newsLine = () => { // pioche sans remise : toutes les phrases (actu + ville) passent avant qu'une revienne
  if (!newsBag.length) { newsBag = [...ACTU, ...NEWS]; for (let i = newsBag.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [newsBag[i], newsBag[j]] = [newsBag[j], newsBag[i]]; } }
  return newsBag.pop(); };
let newsT = 3, crowdT = 0;

// ---------- missions : livraisons entre vrais commerces ----------
// [motif, [objet, contrainte, cri]...] ; contraintes : renverse (jauge qui baisse dans les virages et les chocs),
// casse (un choc et c'est fini), presse (moins de temps), vivant (ça parle pendant le trajet)
const CARGO = [
  [/bakery|pastry/, [['une fournée de croissants'], ['un gâteau de mariage à cinq étages', 'casse'], ['une baguette de deux mètres'], ['une tresse encore tiède', 'presse']]],
  [/^restaurant$/, [['deux plats du jour', 'presse'], ['une tarte maison'], ['un plateau de desserts', 'casse'], ['une marmite de soupe du jour', 'renverse']]],
  [/fast_food/, [['un menu à emporter', 'presse'], ['un seau de frites', 'renverse']]],
  [/^cafe$/, [['un thermos de café bouillant', 'renverse'], ['une tour de tasses en porcelaine', 'casse'], ['le chat du café, qui a fugué', 'vivant', ['Miaou !', 'Mrrraou…', 'Pfffft !']]]],
  [/^(bar|pub)$/, [['un fût de bière', 'renverse'], ['36 verres à pied', 'casse'], ['un client endormi', 'vivant', ['Zzz…', 'Encore une petite…', 'On est où ?']]]],
  [/pharmacy|chemist/, [['des médicaments urgents', 'presse'], ['un squelette de démonstration', 'casse']]],
  [/florist/, [['un bouquet de roses', 'casse'], ['un cactus géant'], ['une plante carnivore affamée', 'vivant', ['Grrr…', 'J\'ai faim !', 'Miam ?']]]],
  [/books|library/, [['une pile de romans'], ['un dictionnaire de 12 kilos']]],
  [/clothes|boutique/, [['une robe de mariée', 'presse'], ['un costume de Père Noël', 'presse']]],
  [/hairdresser|beauty/, [['une perruque de concours'], ['un caniche fraîchement toiletté', 'vivant', ['Wouf !', 'Pas les cheveux !', 'Wouf wouf !']]]],
  [/^bank$/, [['une mallette scellée'], ['un sac de pièces de 5 centimes']]],
  [/supermarket|convenience|butcher/, [['des courses'], ['36 œufs bio', 'casse'], ['un aquarium avec un poisson rouge', 'renverse'], ['une meule de raclette']]],
  [/ice_cream/, [['des glaces qui fondent', 'presse']]],
  [/kiosk/, [['les journaux du jour', 'presse'], ['un billet de loto (gagnant ?)']]],
  [/post_office/, [['un colis qui fait tic-tac', 'casse'], ['une lettre d\'amour recommandée']]],
  [/hotel/, [['la valise d\'une star'], ['un plateau du room service', 'renverse']]],
  [/theatre|cinema/, [['des costumes de scène'], ['un acteur en retard', 'vivant', ['Plus vite, j\'entre en scène !', 'Mes répliques !', 'Être ou ne pas être…']]]],
  [/jewelry|watch/, [['une bague de fiançailles', 'casse']]],
  [/bicycle/, [['une roue de vélo']]],
  [/chocolate|confectionery/, [['des pralinés', 'presse'], ['une fontaine à chocolat pleine', 'renverse']]],
  [/wine|alcohol/, [['des caisses de chasselas', 'casse'], ['une bonbonne de vin chaud', 'renverse']]],
];
// restos : le plat dépend de la cuisine (tag OSM cuisine, sinon le nom) ; la fondue seulement chez les Suisses
const CUISINE = [
  [/pizz|italian|pasta|trattoria|osteria/, [['trois pizzas', 'presse'], ['une pizza de 60 centimètres'], ['des lasagnes brûlantes', 'renverse']]],
  [/kebab|döner|doner|turkish|kebap/, [['des kebabs encore chauds', 'presse'], ['une assiette de falafels'], ['un dürüm sauce blanche', 'renverse']]],
  [/lebanese|greek|syrian|middle_eastern|liban|damas|mezz/, [['un plateau de mezzés'], ['un seau de houmous', 'renverse'], ['des baklavas qui collent']]],
  [/indian|nepal|pakistan|curry|tandoor|himalaya|masala|bombay|delhi/, [['un butter chicken', 'renverse'], ['une pile de naans au fromage'], ['un curry très, très épicé', 'presse']]],
  [/japanese|sushi|ramen|japon|izakaya/, [['un plateau de sushis', 'casse'], ['un bol de ramen', 'renverse']]],
  [/chinese|asian|thai|vietnam|korean|wok|pho|bao|dim.?sum/, [['des nouilles sautées'], ['une soupe pho bouillante', 'renverse'], ['des raviolis vapeur', 'presse']]],
  [/burger|american|steak|grill|smash/, [['une tour de burgers', 'presse'], ['un seau de frites', 'renverse']]],
  [/regional|swiss|fondue|raclette|chalet|vaudois|caveau|carnotzet|french|brasserie/, [['une fondue moitié-moitié', 'renverse'], ['un caquelon de soupe aux pois', 'renverse'], ['un plateau de filets de perche'],
    ['une raclette pour huit'], ['un homard vivant', 'vivant', ['Clac clac !', 'Tu vas où là ?', 'Je pince !']]]],
  [/mexican|latin|brazil|tex|taco|burrito/, [['des tacos', 'presse'], ['un bol de guacamole', 'renverse']]],
  [/portuguese|spanish|tapas|paella/, [['une paella géante', 'renverse'], ['des pastéis de nata', 'casse']]],
  [/crepe|crêpe|galette/, [['une pile de crêpes'], ['des galettes complètes', 'presse']]],
  [/sandwich|salad|bagel|deli|poke/, [['des sandwichs pour tout un bureau'], ['un saladier géant', 'renverse']]],
  [/coffee|café/, [['un thermos de café bouillant', 'renverse'], ['des croissants pour une réunion']]],
];
const cargoFor = p => (/^(restaurant|fast_food)$/.test(p.k) && CUISINE.find(c => c[0].test((p.c || '') + ' ' + p.n.toLowerCase()))) || CARGO.find(c => c[0].test(p.k));
// point de collecte devant l'entrée : sur la rue de l'adresse, au droit du numéro (EGID), pas dans la cour intérieure
const ADDR = new Map(); for (const [x, y, a] of M.addr || []) { const k = a.replace(/\.\d+$/, ''); if (!ADDR.has(k)) ADDR.set(k, [x, y]); }
const STREETS = new Map(); for (const r of M.roads) if (r.n) (STREETS.get(r.n) || STREETS.set(r.n, []).get(r.n)).push(r);
function frontSpot(p) {
  const m = /^(.*?)\s+\d+\w?(\.\d+)?$/.exec(p.a || ''), rs = m && STREETS.get(m[1]); if (!rs) return null;
  let [ax, ay] = ADDR.get(p.a.replace(/\.\d+$/, '')) || [p.x, p.y]; if (Math.hypot(ax - p.x, ay - p.y) > 80) [ax, ay] = [p.x, p.y]; // adresse OSM douteuse : on garde le point du commerce
  let best = null, bd = 70;
  for (const r of rs) for (let i = 1; i < r.p.length; i++) {
    const [x1, y1] = xy(r.p[i - 1]), [x2, y2] = xy(r.p[i]), dx = x2 - x1, dy = y2 - y1, t = clamp(((ax - x1) * dx + (ay - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const qx = x1 + dx * t, qy = y1 + dy * t, d = Math.hypot(ax - qx, ay - qy); if (d < bd) { bd = d; best = [qx, qy, r.w]; }
  }
  if (!best || !walkable(best[0], best[1])) return null;
  let [qx, qy, w] = best; const d = Math.hypot(ax - qx, ay - qy) || 1; // on se pousse vers le bâtiment, jusqu'au trottoir
  for (let k = 0.5; k < Math.min(d, w / 2 + 1.5); k += 0.5) { const x = qx + (ax - qx) / d * k, y = qy + (ay - qy) / d * k; if (!walkable(x, y)) break; best = [x, y]; }
  return best;
}
// bord de la route carrossable la plus proche (rmax m) : on y ramasse les gens et les colis sans quitter la voiture
function curbSpot(x, y, rmax) {
  let best = null, bd = rmax;
  for (const r of carRoads) for (let i = 1; i < r.p.length; i++) {
    const [x1, y1] = xy(r.p[i - 1]), [x2, y2] = xy(r.p[i]); if (Math.min(x1, x2) - bd > x || Math.max(x1, x2) + bd < x || Math.min(y1, y2) - bd > y || Math.max(y1, y2) + bd < y) continue;
    const dx = x2 - x1, dy = y2 - y1, t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1), qx = x1 + dx * t, qy = y1 + dy * t, d = Math.hypot(x - qx, y - qy);
    if (d < bd && walkable(qx, qy)) { bd = d; best = [qx, qy, r.w]; }
  }
  if (!best) return null;
  const [qx, qy, w] = best, d = bd || 1; let out = [qx, qy]; // vers le trottoir côté adresse, en restant sur la chaussée
  for (let k = 0.5; k < Math.min(d, w / 2 - 0.5); k += 0.5) { const px = qx + (x - qx) / d * k, py = qy + (y - qy) / d * k; if (!onRoad(px, py)) break; out = [px, py]; }
  return out;
}
const places = M.pois.map(p => {
  let spot = frontSpot(p) || nearest(p.x, p.y, walkable, 40);
  let curb = false; if (spot) { const c = curbSpot(spot[0], spot[1], 45); if (c) { spot = c; curb = true; } } // une route à moins de 45 m : on livre au bord de la route
  return spot && { ...p, tx: spot[0], ty: spot[1], curb, cargo: cargoFor(p) };
}).filter(Boolean);
const sources = places.filter(p => p.cargo);
const recent = [];
let mission = null, money = 0, deliveries = 0, missionWait = 1.5;
const PAX = [ // [qui, contrainte, phrases]
  ['un touriste perdu', '', ['C\'est où, le Chaplin\'s World ?', 'Is this Montreux ?', 'Joli lac !']],
  ['une mariée en retard', 'presse', ['Plus vite, il va croire que je me dégonfle !', 'Attention à la robe !']],
  ['un vigneron de Lavaux', '', ['Le chasselas n\'attend pas !', 'Vous viendrez à la prochaine Fête ?']],
  ['le Père Noël (en avance)', 'presse', ['Ho ho ho !', 'Mon traîneau est au garage…']],
  ['une influenceuse', '', ['Attends, je fais une story !', 'Tu peux repasser devant le lac ?']],
  ['un coloc qui a raté le dernier bus', '', ['Merci, je te dois une bière !', 'On passe par le kebab ?']],
  ['un chef cuisinier', 'presse', ['Ma sauce va tourner !', 'Pas de virage, j\'ai un soufflé !']],
  ['une mamie qui va au loto', 'casse', ['Pas trop vite, mon petit !', 'J\'ai mes cartons porte-bonheur !']],
  ['un joueur de cor des Alpes', 'casse', ['Attention au cor !', 'Tuuuuut !']],
  ['un mime', '', ['…', '… !', '(il mime un virage)']],
];
function newTaxi() {
  const near = places.filter(p => { const d = Math.hypot(p.tx - player.x, p.ty - player.y); return d > 50 && d < 260 && p.curb; });
  if (!near.length) return false;
  const at = pick(near), [n, kind, cris] = pick(PAX);
  const tos = places.filter(p => { const d = Math.hypot(p.tx - at.tx, p.ty - at.ty); return d > 180 && d < 700 && p.curb; });
  if (!tos.length) return false;
  const ped = Object.assign(newPed(at.tx, at.ty), { hail: true, shirt: pick(SHIRTS) }); peds.push(ped);
  const from = { n: at.n, a: at.a, tx: at.tx, ty: at.ty, icon: 'taxi', col: '#e0a800' };
  mission = { from, to: pick(tos), item: n, kind, cris, taxi: ped, lvl: 100, stage: 0, time: 0, criT: 3,
    txt: [`Prends ${n} devant « ${at.n} »`, ''] };
  mission.txt[1] = `Dépose ${n} à « ${mission.to.n} »`;
  banner(`Taxi ! ${n[0].toUpperCase() + n.slice(1)} attend devant « ${at.n} ». Il te faut une voiture.`, 'Taxi');
  return true;
}
// ---------- ping-pong : tables de pingpongmap.net + OSM ; défis (mini-jeu à la touche Espace) et raquettes à livrer ----------
const tables = (M.pingpong || []).map(([x, y, n], i) => ({ x, y, tx: x, ty: y, n: 'la table de ping-pong', nb: n, rot: (i * 2.399) % Math.PI, icon: 'ping-pong', col: '#1f8a5b' }));
for (const tb of tables) { tb.ped = Object.assign(newPed(tb.x + Math.cos(tb.rot) * 2.1, tb.y + Math.sin(tb.rot) * 2.1), { hail: true, pong: true, table: tb, shirt: pick(SHIRTS) }); peds.push(tb.ped); }
function startMatch(tb) {
  const prev = mission && mission.kind !== 'pong' ? mission : null;
  mission = { from: tb, to: tb, item: 'un match', kind: 'pong', op: tb.ped, prev, lvl: 100, stage: 1, time: 0, match: { me: 0, op: 0, b: 0.5, dir: 1, sp: 0.8, wait: 1.5 },
    txt: ['', 'Ping-pong : toi 0 · 0  (Espace quand la balle arrive, E pour abandonner)'] };
  banner('Premier à 5 points. Espace quand la balle arrive de ton côté, au dernier moment pour smasher. E pour abandonner.', 'Ping-pong');
}
function pongNear() { // on passe à pied tout près d'une table : la partie commence
  if (player.inV || mission?.match) return;
  for (const tb of tables) if (Math.hypot(tb.x - player.x, tb.y - player.y) < 3.2 && !(tb.cool > performance.now())) return startMatch(tb);
}
function newPong(defi) {
  const near = tables.filter(t => { const d = Math.hypot(t.x - player.x, t.y - player.y); return d > 40 && d < 700; });
  if (!near.length) return false;
  const tb = pick(near); tb.a ||= currentStreet(tb.x, tb.y);
  if (defi || Math.random() < 0.6) { // défi : quelqu'un t'attend à la table
    const op = tb.ped;
    mission = { from: tb, to: tb, item: 'un match', kind: 'pong', op, lvl: 100, stage: 0, time: 0, txt: [`Défi ping-pong : rejoins ${tb.n}`, 'Match'] };
    banner(`Défi ping-pong ! On t'attend à ${tb.n}${tb.a ? ', ' + tb.a : ''}. Viens à pied.`, 'Ping-pong');
  } else {
    const from = pick(sources.filter(p => { const d = Math.hypot(p.tx - tb.x, p.ty - tb.y); return d > 150 && d < 650; })) || pick(sources);
    const it = pick(['une raquette oubliée', 'une boîte de balles neuves', 'un filet de rechange', 'des raquettes pour un tournoi']);
    mission = { from, to: tb, item: it, kind: '', lvl: 100, stage: 0, time: 0, criT: 4, txt: [`Va chercher ${it} chez « ${from.n} »`, `Livre ${it} à ${tb.n}`] };
    banner(`Nouvelle course : ${mission.txt[0][0].toLowerCase() + mission.txt[0].slice(1)}, pour ${tb.n}.`);
  }
  return true;
}
function pongStep(dt) { // balle : b va de 0 (ton côté) à 1 (l'adversaire)
  const m = mission.match, tb = mission.from, ax = Math.cos(tb.rot), ay = Math.sin(tb.rot);
  player.x = tb.x - ax * 2.1; player.y = tb.y - ay * 2.1; player.a = tb.rot; mission.op.a = tb.rot + Math.PI;
  if (m.wait > 0) { m.wait -= dt; return; }
  m.b += m.dir * m.sp * dt;
  if (m.dir > 0 && m.b >= 1) { // l'adversaire renvoie (de moins en moins bien quand ça va vite)
    if (Math.random() < 0.97 - (m.sp - 0.8) * 0.22) { m.dir = -1; m.b = 1; m.sp = Math.min(2.6, m.sp * 1.04); sound.step(); if (Math.random() < 0.3) say(mission.op, pick(['Ping !', 'Hop !', 'Tiens !'])); }
    else pongPoint(1);
  }
  if (m.dir < 0 && m.b < -0.12) pongPoint(0);
}
function pongHit() {
  const m = mission.match; if (m.wait > 0 || m.dir > 0) return;
  if (m.b > 0.25) return pongPoint(0, 'Trop tôt !');
  m.dir = 1; m.sp = Math.min(2.6, m.sp * (m.b < 0.1 ? 1.25 : 1.06)); sound.step(); if (m.b < 0.1) say(mission.op, 'Smash !?', 1);
}
function pongPoint(me, why) {
  const m = mission.match; me ? m.me++ : m.op++; Object.assign(m, { b: 0.5, dir: Math.random() < 0.5 ? 1 : -1, sp: 0.8, wait: 0.9 });
  mission.txt[1] = `Ping-pong : toi ${m.me} · ${m.op}  (Espace quand la balle arrive, E pour abandonner)`;
  if (why) say(mission.op, why, 1.2);
  if (m.me < 5 && m.op < 5) return;
  const win = m.me === 5, gain = win ? 80 + 10 * (5 - m.op) : 0; money += gain; if (win) deliveries++;
  pongEnd(win ? 'Bien joué, revanche un jour !' : 'Hé hé, entraîne-toi !', win ? `Gagné ${m.me}–${m.op} ! +${gain} CHF` : `Perdu ${m.me}–${m.op}. Pas de sous, mais l'honneur est sauf.`);
  win ? sound.win() : sound.fail();
}
function pongEnd(mot, notif) { // fin du match : on s'écarte de la table et on reprend la course en cours
  const tb = mission.from, prev = mission.prev; say(mission.op, mot, 2.5); banner(notif + (prev ? ' On reprend ta course.' : ''), 'Ping-pong');
  tb.cool = performance.now() + 20000; player.x -= Math.cos(tb.rot) * 2.5; player.y -= Math.sin(tb.rot) * 2.5;
  mission = prev; missionWait = 3;
}
// livraisons à domicile : une vraie adresse (registre des bâtiments) pas trop loin
function addrTarget(from, dmin = 150, dmax = 650) {
  for (let k = 0; k < 200; k++) { const [x, y, a] = pick(M.addr || []) || []; if (a === undefined) break; const d = Math.hypot(x - from.tx, y - from.ty);
    if (d < dmin || d > dmax) continue; const s = curbSpot(x, y, 45) || nearest(x, y, walkable, 25); if (s) return { n: a, a, tx: s[0], ty: s[1], x, y, icon: 'home', col: '#6b7280', home: true }; }
  return null;
}
const geoXY = (lat, lon) => { const [W, N, KX, KY] = M.geo; return [(lon - W) * KX, (N - lat) * KY]; };
const spotAt = (x, y, n, a, icon, col) => { const s = nearest(x, y, walkable, 60); return s && { x, y, tx: s[0], ty: s[1], n, a, icon, col }; };
const NESTLE = [spotAt(...(((M.addr || []).find(a => a[2] === 'Avenue Nestlé 55')) || geoXY(46.4636, 6.8366)), 'Nestlé (siège)', 'Avenue Nestlé 55', 'industry', '#5b6f82'),
  spotAt(...geoXY(46.45648, 6.85541), 'Nestlé (Entre-Deux-Villes)', 'La Tour-de-Peilz', 'industry', '#5b6f82')].filter(Boolean);
const garePt = () => { const [x, y] = GARE.split(',').map(Number); return spotAt(x, y + 10, 'la gare', 'Place de la Gare', 'rail', '#d8232a'); };
// Vélocité, les coursiers à vélo (rue Louis-Meyer 7) : une pause au bureau toutes les 3 livraisons
const VELO = (() => { const a = (M.addr || []).find(a => a[2] === 'Rue Louis-Meyer 7'); return a && spotAt(a[0], a[1], 'Vélocité', 'Rue Louis-Meyer 7', 'bicycle', '#ff8a1f'); })();
let pauseAt = 0;
const kinds = re => places.filter(p => re.test(p.k) || re.test(p.n));
function special(kind) { // missions à thème ; renvoie false si la ville n'a pas ce qu'il faut
  const pr = (from, to, it, k, txt, app = 'Vélocité') => { mission = { from, to, item: it, kind: k || '', lvl: 100, stage: 0, time: 0, criT: 4, txt }; banner(`Nouvelle course : ${txt[0][0].toLowerCase() + txt[0].slice(1)}.`, app); return true; };
  if (kind === 'nestle' && NESTLE.length) { const n = pick(NESTLE), g = garePt(), it = pick(['un petit sachet mystérieux', 'une enveloppe « top secret »', 'un échantillon de cacao très rare', 'une capsule prototype']);
    return g && pr(g, n, it, 'casse', [`${n.n} : va chercher ${it} à la gare, sans poser de questions`, `Rapporte ${it} à ${n.n}`], 'Nestlé'); }
  if (kind === 'art') { const m = kinds(/museum|gallery|^arts_centre$/); if (m.length < 2) return false; const a = pick(m), b = pick(m.filter(x => x.n !== a.n)), it = pick(['un tableau de maître', 'une sculpture en verre', 'une momie (prêtée)', 'une installation vidéo', 'un vase Ming (probablement)']);
    return pr(a, b, it, 'casse', [`Va chercher ${it} chez « ${a.n} »`, `Livre ${it} chez « ${b.n} », sans la moindre rayure`]); }
  if (kind === 'scene') { const v = kinds(/nightclub|events_venue|music_venue|concert|Rocking|Castillo|Salle/i), t = kinds(/^theatre$/); if (!v.length || !t.length) return false;
    const a = pick(v), b = pick(t.filter(x => x.n !== a.n)) || pick(t), it = pick(['une console de mixage', 'six projecteurs', 'une machine à fumée', 'un piano droit', 'des kilomètres de câbles']);
    return pr(a, b, it, it.includes('piano') || it.includes('console') ? 'casse' : 'presse', [`Va chercher ${it} chez « ${a.n} »`, `Apporte ${it} chez « ${b.n} », la générale commence bientôt`]); }
  if (kind === 'fleurs') { const f = kinds(/florist/), c = M.cemeteries || []; if (!f.length || !c.length) return false;
    const a = pick(f), [x, y, n] = pick(c), to = spotAt(x, y, n === 'le cimetière' ? 'le cimetière' : n, '', 'cemetery', '#6b7280'), it = pick(['une couronne de fleurs', 'des chrysanthèmes', 'un bouquet de roses blanches']);
    return to && pr(a, to, it, 'casse', [`Va chercher ${it} chez « ${a.n} »`, `Dépose ${it} au ${to.n.replace(/^le /, '')}`]); }
  return false;
}
function newMission(want) {
  if (!want && VELO && deliveries - pauseAt >= 3) { pauseAt = deliveries; mission = { from: VELO, to: VELO, item: '', kind: 'pause', lvl: 100, stage: 0, time: 0, txt: ['Pause au bureau Vélocité (rue Louis-Meyer 7)', ''] };
    return banner('Bien roulé ! Passe au bureau pour une pause, il y a du café.', 'Vélocité'); }
  if (!want) { const r = Math.random(); for (const [k, p] of [['nestle', 0.07], ['art', 0.07], ['scene', 0.07], ['fleurs', 0.06]]) { if (r < p) { if (special(k)) return; break; } } }
  if (want && want !== 'renverse') return special(want) || newMission();
  if (!want && Math.random() < 0.15 && newPong()) return;
  if (!want && Math.random() < 0.3 && newTaxi()) return;
  const ok = p => !want || p.cargo[1].some(i => i[1] === want);
  const here = sources.filter(p => ok(p) && Math.hypot(p.tx - player.x, p.ty - player.y) < 300), all = sources.filter(ok);
  let from, it, k = 0;
  do { from = pick(here.length > 3 ? here : all); it = pick(from.cargo[1]); } while ((recent.includes(it[0]) || want && it[1] !== want) && ++k < 60); // pas deux fois la même de suite
  recent.push(it[0]); if (recent.length > 8) recent.shift();
  const to = addrTarget(from) || pick(places.filter(p => { const d = Math.hypot(p.tx - from.tx, p.ty - from.ty); return d > 180 && d < 650 && p.n !== from.n; }));
  mission = { from, to, item: it[0], kind: it[1] || '', cris: it[2], lvl: 100, stage: 0, time: 0, criT: 4,
    txt: [`Va chercher ${it[0]} chez « ${from.n} »`, to.home ? `Livre ${it[0]} chez un·e client·e, ${to.a}` : `Livre ${it[0]} chez « ${to.n} »`] };
  banner(`Nouvelle course : ${mission.txt[0][0].toLowerCase() + mission.txt[0].slice(1)}.`);
}
function missionTarget() { return mission && (mission.stage ? mission.to : mission.from); }
function stepMission(dt) {
  if (!mission) { if ((missionWait -= dt) <= 0) newMission(); return; }
  if (mission.match) return pongStep(dt);
  if (mission.kind === 'pause') { if (Math.hypot(VELO.tx - player.x, VELO.ty - player.y) < 7) { money += 15; banner('☕ Pause au bureau : un café, les potins des collègues et +15 CHF de prime. On repart !', 'Vélocité'); sound.win(); mission = null; missionWait = 6; } return; }
  if (mission.kind === 'pong') return; // le match démarre quand on arrive à la table (pongNear)
  const t = missionTarget(), d = Math.hypot(t.tx - player.x, t.ty - player.y);
  if (mission.stage === 1) {
    mission.time -= dt;
    if (mission.time <= 0) return failMission(mission.taxi ? `Trop tard ! ${mission.item[0].toUpperCase() + mission.item.slice(1)} ne paiera pas.` : `Trop tard ! « ${mission.to.n} » ne veut plus ${mission.item}.`);
    if (mission.kind === 'renverse') { // ça déborde dans les virages et les coups de frein
      const v = player.inV, ax = v ? (v.vx - (mission.pvx ?? v.vx)) / dt : 0, ay = v ? (v.vy - (mission.pvy ?? v.vy)) / dt : 0;
      if (v) { mission.pvx = v.vx; mission.pvy = v.vy; }
      mission.lvl -= Math.max(0, Math.hypot(ax, ay) - 7) * dt * 3;
      if (mission.lvl <= 0) return failMission(`Tout renversé ! ${mission.item[0].toUpperCase() + mission.item.slice(1)}, c'est sur les sièges maintenant.`);
    }
    if (mission.cris && (mission.criT -= dt) <= 0) { mission.criT = rnd(4, 8); player.say = pick(mission.cris); player.sayT = 3; } // la bulle sort de la voiture
  }
  if (d > 7) return;
  if (mission.taxi) { // taxi : il faut une voiture, et s'arrêter
    const v = player.inV;
    if (!v || v.type === 'bike' || v.type === 'boat') { if (!mission.warned) { mission.warned = 1; banner('Pas à pied ni à vélo ! Viens avec une voiture.', 'Taxi'); } return; }
    if (Math.hypot(v.vx, v.vy) > 3) return;
  }
  if (mission.stage === 0) {
    if (mission.taxi) peds.splice(peds.indexOf(mission.taxi), 1);
    const dist = Math.hypot(mission.to.tx - mission.from.tx, mission.to.ty - mission.from.ty);
    mission.stage = 1; mission.time = Math.round((25 + dist / 6) * (hard ? 1.6 : 1) * (mission.kind === 'presse' ? 0.7 : 1)); mission.dist = dist;
    banner(`${mission.txt[1]}${hard && mission.to.a ? ', ' + mission.to.a : ''}${{ casse: ' (fragile !)', renverse: ' (ne renverse pas !)', presse: ' (vite !)' }[mission.kind] || ''}`, mission.taxi ? 'Taxi' : 'Vélocité');
    sound.pickup();
  } else {
    const gain = Math.round((40 + mission.dist / 8 + mission.time) * (mission.kind === 'renverse' ? mission.lvl / 100 : 1) * (mission.kind ? 1.3 : 1));
    money += gain; deliveries++;
    if (mission.taxi) { const p = newPed(mission.to.tx, mission.to.ty); p.shirt = mission.taxi.shirt; if (placePed(p)) { p.x = mission.to.tx; p.y = mission.to.ty; } peds.push(p); say(p, 'Merci !', 2); }
    banner(`${mission.taxi ? 'Course terminée' : 'Livré'} ! +${gain} CHF`, mission.taxi ? 'Taxi' : 'Vélocité'); sound.win();
    mission = null; missionWait = 3;
  }
}
function failMission(text) { if (mission.taxi && mission.stage) { const p = newPed(player.x, player.y); peds.push(p); say(p, 'Je descends ici !', 2); } banner(text, mission.taxi ? 'Taxi' : 'Vélocité'); sound.fail(); mission = null; missionWait = 3.5; }

// ---------- messages ----------
// notifications façon téléphone, sous la mission en haut
const notifs = [];
function banner(t, from = 'Vélocité') { notifs.unshift({ t, from, T: 5.5, age: 0 }); notifs.length = Math.min(notifs.length, 3); sound.ping?.(); }

// ---------- son (synthétisé, rien à télécharger) ----------
const sound = (() => {
  let ac = null, eng = null, muted = false;
  function start() {
    if (ac) return;
    ac = new AudioContext();
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
    o.connect(f).connect(g).connect(ac.destination); o.start(); eng = { o, g };
  }
  function tone(freqs, dur, type = 'square', vol = 0.05, step = 0) {
    if (!ac || muted) return;
    freqs.forEach((fq, i) => {
      const t = ac.currentTime + i * step, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = fq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
    });
  }
  function noise(dur, vol) {
    if (!ac || muted) return;
    const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = vol;
    s.buffer = b; s.connect(g).connect(ac.destination); s.start();
  }
  return {
    start, get muted() { return muted; }, toggle() { muted = !muted; }, set muted(m) { muted = m; },
    engine(on, speed, boat) {
      if (!eng) return;
      const t = ac.currentTime;
      eng.g.gain.setTargetAtTime(on && !muted ? 0.035 : 0, t, 0.1);
      eng.o.frequency.setTargetAtTime((boat ? 35 : 45) + (speed % 9) * 4 + speed * 2.5, t, 0.08);
    },
    horn: () => tone([392, 466], 0.4, 'square', 0.04),
    crash: v => noise(0.35, Math.min(0.4, v / 30)),
    step: () => noise(0.045, 0.05),
    pickup: () => tone([660, 880], 0.15, 'square', 0.04, 0.08),
    ping: () => tone([1320, 1760], 0.07, 'sine', 0.03, 0.06),
    win: () => tone([523, 659, 784, 1047], 0.18, 'square', 0.04, 0.09),
    fail: () => tone([330, 262, 196], 0.25, 'triangle', 0.06, 0.14),
  };
})();

// ---------- commandes ----------
const keys = new Set(), TOUCH = matchMedia('(pointer: coarse)').matches;
const ex = { on: false, x: 0, y: 0, z: 6 };
let showMap = false, showHelp = true, paused = false, hard = opts.difficile;
addEventListener('keydown', e => {
  sound.start();
  keys.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (showHelp) return menuKey(e.code);
  if (e.code === 'Space' && mission?.match) return pongHit();
  if (e.code === 'KeyE' && mission?.match) return pongEnd('Déjà ? Bon…', 'Match abandonné.');
  if (e.code === 'KeyX') return menuAct('difficile');
  if (e.code === 'KeyC') return menuAct('explore');
  if (ex.on) { if (e.code === 'Enter' || e.code === 'KeyE') teleport(); if (e.code === 'KeyH' || e.code === 'Escape') showHelp = true; return; }
  if (['KeyE', 'KeyF', 'Enter'].includes(e.code)) toggleVehicle();
  if (e.code === 'KeyM') showMap = !showMap;
  if (e.code === 'KeyH' || e.code === 'Escape' && !showMap) { showHelp = true; return; }
  if (e.code === 'KeyN') menuAct('son');
  if (e.code === 'KeyP') paused = !paused;
  if (e.code === 'Escape') showMap = false;
  if (e.code === 'KeyQ' && player.inV && player.inV.type !== 'boat') honk();
});
addEventListener('keyup', e => keys.delete(e.code));
let drag = null; const ptr = new Map();
addEventListener('pointerdown', e => { if (e.target.tagName !== 'CANVAS') return; sound.start(); if (showHelp) return menuClick(e.clientX, e.clientY); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ex.on) drag = [e.clientX, e.clientY]; });
addEventListener('pointerup', e => { ptr.delete(e.pointerId); drag = null; });
addEventListener('pointercancel', e => { ptr.delete(e.pointerId); drag = null; });
addEventListener('pointermove', e => {
  if (ptr.size === 2 && ptr.has(e.pointerId) && ex.on) { // pincer pour zoomer
    const [a, b] = [...ptr.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); ptr.set(e.pointerId, [e.clientX, e.clientY]);
    const [c, f] = [...ptr.values()]; ex.z = clamp(ex.z * Math.hypot(c[0] - f[0], c[1] - f[1]) / (d0 || 1), 1.5, 40); return; }
  if (ptr.has(e.pointerId)) ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (!drag) return; ex.x -= (e.clientX - drag[0]) / cam.z; ex.y -= (e.clientY - drag[1]) / cam.z; drag = [e.clientX, e.clientY]; });
addEventListener('wheel', e => { if (!ex.on) return; e.preventDefault(); ex.z = clamp(ex.z * Math.exp(-e.deltaY * 0.0015), 1.5, 40); }, { passive: false });
addEventListener('blur', () => keys.clear());
const down = (...c) => c.some(k => keys.has(k));
// ---------- commandes tactiles (téléphone) : joystick à gauche, boutons à droite ----------
const key = (code, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
let tc = null, stick = null; // stick : direction du joystick tactile {x, y, m} (écran = carte, nord en haut)
if (TOUCH) {
  tc = document.createElement('div'); document.body.appendChild(tc);
  tc.innerHTML = `<style>
    #tc{position:fixed;inset:0;pointer-events:none;z-index:4;font:600 15px system-ui;color:#fff}
    #tc .j{position:absolute;left:calc(18px + env(safe-area-inset-left));bottom:calc(22px + env(safe-area-inset-bottom));width:130px;height:130px;border-radius:50%;background:rgba(0,0,0,.25);border:2px solid rgba(255,255,255,.35);pointer-events:auto;touch-action:none}
    #tc .k{position:absolute;left:41px;top:41px;width:48px;height:48px;border-radius:50%;background:rgba(255,210,58,.75)}
    #tc .bs{position:absolute;right:calc(14px + env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(2,64px);gap:10px;pointer-events:auto}
    #tc button{width:64px;height:64px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(18,20,26,.6);color:#fff;font:600 13px system-ui;touch-action:none;-webkit-user-select:none;user-select:none}
    #tc .menu{position:absolute;left:calc(10px + env(safe-area-inset-left));top:calc(58px + env(safe-area-inset-top));width:44px;height:44px;pointer-events:auto}
    @media (orientation:portrait){#nouv{bottom:calc(190px + env(safe-area-inset-bottom)) !important;width:calc(100% - 24px) !important;max-height:calc(100% - 280px) !important}}
    #tc[data-ex="1"] .j,#tc[data-ex="1"] .jeu,#tc:not([data-ex="1"]) .exb{display:none}
  </style><div class="j"><div class="k"></div></div>
  <div class="bs"><button class="jeu" data-k="KeyE">Monter<br>sortir</button><button class="jeu" data-k="Space" data-h>Frein</button>
  <button class="jeu" data-k="KeyQ">Klaxon</button><button class="jeu" data-k="KeyM">Carte</button>
  <button class="exb" data-k="Enter">Aller<br>ici</button><button class="exb" data-k="KeyC">Retour</button></div>
  <button class="menu" data-k="KeyH">☰</button>`;
  tc.id = 'tc';
  tc.querySelectorAll('button').forEach(b => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sound.start(); key(b.dataset.k, true); if (b.dataset.h == null) key(b.dataset.k, false); });
    if (b.dataset.h != null) for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => key(b.dataset.k, false));
  });
  const J = tc.querySelector('.j'), K = tc.querySelector('.k'), DIRS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft'];
  const stickAt = e => {
    const r = J.getBoundingClientRect(), R = r.width / 2; let dx = e.clientX - r.left - R, dy = e.clientY - r.top - R; const m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; } K.style.transform = `translate(${dx}px,${dy}px)`;
    stick = { x: dx / R, y: dy / R, m: Math.min(1, m / R) };
    if (m > R * 0.95) keys.add('ShiftLeft'); else keys.delete('ShiftLeft');
  };
  let jid = null;
  J.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sound.start(); jid = e.pointerId; try { J.setPointerCapture(jid); } catch {} stickAt(e); });
  addEventListener('pointermove', e => { if (e.pointerId === jid) stickAt(e); });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (e.pointerId !== jid) return; jid = null; K.style.transform = ''; stick = null; for (const k of DIRS) keys.delete(k); });
}

function honk() {
  sound.horn();
  const v = player.inV;
  for (const p of peds) if (!p.down && Math.hypot(p.x - v.x, p.y - v.y) < 16) {
    const a = Math.atan2(p.y - v.y, p.x - v.x);
    p.dx = Math.cos(a) * 4; p.dy = Math.sin(a) * 4; p.dodge = 0.5;
    if (Math.random() < 0.5) say(p, pick(['Oh là !', 'Ça va, ça va…', 'Pas si fort !', '!']));
  }
}

function toggleVehicle() {
  const v = player.inV;
  if (v) {
    const c = Math.cos(v.a), s = Math.sin(v.a);
    for (let r = v.w / 2 + 0.8; r < 9; r += 0.6) for (const [dx, dy] of [[s, -c], [-s, c], [-c, -s], [c, s]]) {
      const x = v.x + dx * r, y = v.y + dy * r;
      if (walkable(x, y)) { player.x = x; player.y = y; player.inV = null; return; }
    }
    return banner('Impossible de sortir ici : approche-toi du bord');
  }
  let best = null, bd = Infinity;
  for (const o of vehicles) {
    const d = Math.hypot(o.x - player.x, o.y - player.y);
    if (d < o.l / 2 + (o.type === 'boat' ? 5 : 2.2) && d < bd) { best = o; bd = d; }
  }
  if (!best) return banner('Aucun véhicule à portée');
  if (best.ai) { // on emprunte une voiture qui roule : le conducteur descend
    const c = Math.cos(best.a), s = Math.sin(best.a), q = newPed(best.x - s * 2.2, best.y + c * 2.2);
    if (walkable(q.x, q.y)) {
      q.from = q.to = null; q.dx = -s * 5; q.dy = c * 5; q.down = 1.8; q.spin = 7; // éjecté, il roule par terre
      say(q, pick(['Hé ! Ma voiture !', 'Au voleur !', 'Non mais ça va pas ?!', 'Je vais le dire à la commune !']));
      peds.push(q);
    }
    best.ai = null;
  }
  player.inV = best;
}

function underCross() { return vehicles.find(o => Math.hypot(o.x - ex.x, o.y - ex.y) < o.l / 2 + 1.2); }
function teleport() { // exploration : Entrée sur un véhicule = on monte dedans ; ailleurs = on y va à pied
  const o = underCross();
  if (player.inV) player.inV = null;
  if (o) { player.x = o.x; player.y = o.y; toggleVehicle(); if (player.inV !== o) { o.ai = null; player.inV = o; } }
  else { const s = nearest(ex.x, ex.y, walkable, 30); if (!s) return banner('Rien où se poser ici'); player.x = s[0]; player.y = s[1]; }
  cam.x = player.x; cam.y = player.y; ex.on = false; banner(o ? 'Téléporté dans le véhicule, à toi de jouer !' : 'Téléporté à pied ici.');
}
// ---------- simulation ----------
function move(v, dt) {
  const nx = v.x + v.vx * dt, ny = v.y + v.vy * dt, sp = Math.hypot(v.vx, v.vy);
  if (fits(v, nx, ny, v.a)) { v.x = nx; v.y = ny; return; }
  if (fits(v, nx, v.y, v.a)) { v.x = nx; v.vy *= -0.25; }
  else if (fits(v, v.x, ny, v.a)) { v.y = ny; v.vx *= -0.25; }
  else { v.vx *= -0.3; v.vy *= -0.3; }
  if (sp > 5) hit(v, sp);
}
function hit(v, sp) {
  if (v !== player.inV) return;
  shake = Math.max(shake, Math.min(1, sp / 18)); sound.crash(sp);
  if (!mission || mission.stage !== 1) return;
  if (sp > 9 && mission.kind === 'casse') failMission(`Patatras ! ${mission.item[0].toUpperCase() + mission.item.slice(1)} : en miettes.`);
  if (mission.kind === 'renverse') mission.lvl -= sp * 2.5;
}
// joystick : le véhicule tourne vers la direction montrée et avance ; il freine pour faire demi-tour
function stickDrive(v) {
  const d = Math.atan2(Math.sin(Math.atan2(stick.y, stick.x) - v.a), Math.cos(Math.atan2(stick.y, stick.x) - v.a)), f = v.vx * Math.cos(v.a) + v.vy * Math.sin(v.a);
  return { up: Math.abs(d) < 1.6 || f < 3, down: Math.abs(d) > 1.6 && f > 6, steer: Math.abs(d) < 0.04 ? 0 : clamp(d * 2.5, -1, 1), hand: down('Space') };
}
function drive(v, dt, inp) {
  const T = TYPES[v.type], hx = Math.cos(v.a), hy = Math.sin(v.a);
  let f = v.vx * hx + v.vy * hy, s = -v.vx * hy + v.vy * hx;
  if (inp) {
    if (inp.up) f += (f < -0.5 ? T.brake : T.acc * (T.prog ? 1 - 0.6 * Math.max(0, f) / T.max : 1)) * dt; // vélo : démarre fort, plafonne en douceur
    if (inp.down) f -= (f > 0.5 ? T.brake : T.acc * 0.5) * dt;
    const a0 = v.a;
    v.a += inp.steer * T.turn * dt * clamp(f / 5, -1, 1) * (inp.hand ? 1.5 : 1);
    if (!fits(v, v.x, v.y, v.a)) v.a = a0;
  }
  const rough = v.type !== 'boat' && !(cell(v.x, v.y) & ROAD) ? (v.type === 'bike' ? 0.1 : 0.7) : 0;
  f *= Math.max(0, 1 - (T.drag + rough + (inp && inp.hand ? 1.2 : 0)) * dt);
  f = clamp(f, -T.max * 0.35, T.max);
  s *= Math.max(0, 1 - T.grip * (inp && inp.hand ? 0.12 : 1) * dt);
  v.vx = hx * f - hy * s; v.vy = hy * f + hx * s;
  move(v, dt);
}
function ahead(v, ox, oy, range, half) {
  const rx = ox - v.x, ry = oy - v.y, c = Math.cos(v.a), s = Math.sin(v.a), al = rx * c + ry * s;
  return al > 0 && al < range && Math.abs(-rx * s + ry * c) < half;
}
function aiStep(v, dt) {
  const ai = v.ai;
  if (ai.wait > 0) { ai.wait -= dt; drive(v, dt, null); ai.sp = 0; return; }
  const r = edgeRoad.get(ai.a + ',' + ai.b), [tx, ty] = lanePoint(ai.a, ai.b, laneOff(v, r));
  if (Math.hypot(tx - v.x, ty - v.y) < (v.type === 'bus' ? 5 : 3)) {
    const R = v.line && v.line.route;
    if (R && ++ai.i >= R.length - 1) { ai.i = 0; if (R[R.length - 1] !== R[0]) return placeAI(v, null, true); }
    const c = R ? R[ai.i + 1] : nextNode(carAdj, ai.a, ai.b);
    if (v.line && (ai.stop -= 1) <= 0 && M.stops.some(s => Math.hypot(s.x - v.x, s.y - v.y) < 14)) { ai.wait = 3; ai.stop = 6; }
    if (c === null) return placeAI(v, player);
    ai.a = ai.b; ai.b = c; return;
  }
  const da = angDiff(v.a, Math.atan2(ty - v.y, tx - v.x));
  v.a += clamp(da, -2.4 * dt, 2.4 * dt);
  let want = TYPES[v.type].cruise * (Math.abs(da) > 0.5 ? 0.4 : 1);
  const range = v.l / 2 + 5 + ai.sp * 0.7;
  let blocked = false;
  if (ai.ghost > 0) ai.ghost -= dt;
  else {
    for (const o of vehicles) if (o !== v && o.type !== 'boat' && ahead(v, o.x, o.y, range + o.l / 2, 2 + o.w / 2)) { blocked = true; break; }
    if (!blocked && !player.inV && ahead(v, player.x, player.y, range, 2)) blocked = true;
    if (!blocked) for (const p of peds) if (ahead(v, p.x, p.y, range, 1.8)) { blocked = true; break; }
  }
  if (blocked) { want = 0; if ((ai.stuck += dt) > 4) { ai.ghost = 2; ai.stuck = 0; } } else ai.stuck = 0;
  ai.sp += clamp(want - ai.sp, -14 * dt, 4 * dt);
  v.vx = Math.cos(v.a) * ai.sp; v.vy = Math.sin(v.a) * ai.sp;
  v.x += v.vx * dt; v.y += v.vy * dt;
}
// collisions entre véhicules : chaque véhicule = une rangée de cercles
function circles(v) {
  const n = Math.max(1, Math.round(v.l / v.w)), c = Math.cos(v.a), s = Math.sin(v.a), out = [];
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (v.l - v.w); out.push([v.x + c * t, v.y + s * t]); }
  return out;
}
function collideVehicles() {
  for (let i = 0; i < vehicles.length; i++) for (let j = i + 1; j < vehicles.length; j++) {
    const a = vehicles[i], b = vehicles[j];
    if ((a.type === 'boat') !== (b.type === 'boat') || Math.hypot(a.x - b.x, a.y - b.y) > (a.l + b.l) / 2 + 1) continue;
    const ra = a.w / 2, rb = b.w / 2;
    let best = null;
    for (const p of circles(a)) for (const q of circles(b)) {
      const dx = p[0] - q[0], dy = p[1] - q[1], d = Math.hypot(dx, dy), pen = ra + rb - d;
      if (pen > 0 && (!best || pen > best.pen)) best = { pen, nx: d ? dx / d : 1, ny: d ? dy / d : 0 };
    }
    if (!best) continue;
    const ma = a.l * a.w, mb = b.l * b.w, { pen, nx, ny } = best;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel < 0) {
      const jmp = -1.3 * rel / (1 / ma + 1 / mb);
      a.vx += nx * jmp / ma; a.vy += ny * jmp / ma; b.vx -= nx * jmp / mb; b.vy -= ny * jmp / mb;
      for (const o of [a, b]) if (o.ai && -rel > 2) { o.ai.wait = 1.5; }
      if (a === player.inV || b === player.inV) hit(player.inV, -rel);
    }
    const ka = mb / (ma + mb), kb = ma / (ma + mb);
    if (fits(a, a.x + nx * pen * ka, a.y + ny * pen * ka, a.a)) { a.x += nx * pen * ka; a.y += ny * pen * ka; }
    if (fits(b, b.x - nx * pen * kb, b.y - ny * pen * kb, b.a)) { b.x -= nx * pen * kb; b.y -= ny * pen * kb; }
  }
}
function pedStep(p, dt) {
  if (p.sayT > 0) p.sayT -= dt;
  if (p.hail && !p.down) {
    p.a = Math.atan2(player.y - p.y, player.x - p.x);
    const dP = Math.hypot(player.x - p.x, player.y - p.y);
    if (p.pong) { if (p.sayT <= 0 && !mission?.match && dP < 25 && !(p.table.cool > performance.now())) say(p, pick(['Psst, viens par ici !', 'Psst… une petite partie ?', 'Hé, toi ! Ping-pong ?', 'T\'as peur de perdre ?', 'Viens, j\'ai deux raquettes !']), 2.5), p.sayT += 5; }
    else if (p.sayT <= 0 && dP < 70) say(p, pick(['Taxi !', 'Taxiii !', 'Hé, taxi !']), 1.6), p.sayT += 1.5;
    return;
  }
  if (p.fixed && !p.down) {
    p.a = Math.atan2(player.y - p.y, player.x - p.x);
    [p.x, p.y] = p.home; // toujours à sa place devant la boutique
    const near = Math.hypot(player.x - p.x, player.y - p.y) < 10;
    if (near && !p.near) say(p, pick(['Salut, salut !', 'Bonjour, bonjour !', 'Salut, salut ! Bonjour, bonjour !']), 2.2); // à chaque passage
    p.near = near;
    return;
  }
  if (p.down > 0) {
    if (p.fixed) { p.down = 0; return; }
    p.down -= dt; p.spin *= 1 - 3 * dt; p.a += p.spin * dt;
    const nx = p.x + p.dx * dt, ny = p.y + p.dy * dt;
    if (walkable(nx, ny)) { p.x = nx; p.y = ny; } else { p.dx = p.dy = 0; }
    p.dx *= 1 - 4 * dt; p.dy *= 1 - 4 * dt;
    return;
  }
  // une voiture fonce dessus ? on saute de côté
  for (const v of vehicles) {
    const sp = Math.hypot(v.vx, v.vy);
    if (v.type === 'boat' || sp < 3) continue;
    const d = Math.hypot(p.x - v.x, p.y - v.y);
    if (d < v.l / 2 + 0.6 && sp > 2.5) { // touché : il tombe, rien de grave
      p.down = 2.5; p.dx = v.vx * 0.6; p.dy = v.vy * 0.6; p.spin = rnd(-10, 10);
      say(p, pick(['Aïe !', 'Ouille !', 'Chauffard !', 'Hé ho !']));
      if (v === player.inV) { money = Math.max(0, money - 20); banner('Piéton bousculé : amende de 20 CHF'); sound.crash(6); }
      return;
    }
    if (p.dodge <= 0 && d < 14 && ahead({ x: v.x, y: v.y, a: Math.atan2(v.vy, v.vx) }, p.x, p.y, 3 + sp * 0.8, 2.4) && Math.random() < dt * 8) {
      const side = (-(p.x - v.x) * v.vy + (p.y - v.y) * v.vx) > 0 ? 1 : -1, l = sp;
      p.dx = -v.vy / l * 5 * side; p.dy = v.vx / l * 5 * side; p.dodge = 0.45;
      if (Math.random() < 0.3) say(p, pick(['!', 'Attention !', 'Waouh !']));
    }
  }
  if (p.dodge > 0) {
    p.dodge -= dt;
    const nx = p.x + p.dx * dt, ny = p.y + p.dy * dt;
    if (walkable(nx, ny)) { p.x = nx; p.y = ny; p.a = Math.atan2(p.dy, p.dx); }
    return;
  }
  if (p.from === null) { // conducteur éjecté : il retrouve un trottoir
    let best = null, bd = Infinity;
    for (const [a, b] of footEdges) { const [x, y] = xy(b), d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; best = [a, b]; } }
    p.from = best[0]; p.to = best[1];
  }
  const [tx, ty] = lanePoint(p.from, p.to, pedOff(p, p.from, p.to));
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d < 0.8) {
    const n = nextNode(footAdj, p.from, p.to);
    if (n === null) { if (!placePed(p, player)) p.from = null; return; }
    p.from = p.to; p.to = n; return;
  }
  p.a = Math.atan2(dy, dx);
  const nx = p.x + dx / d * p.sp * dt, ny = p.y + dy / d * p.sp * dt;
  if (walkable(nx, ny) || !walkable(p.x, p.y)) { p.x = nx; p.y = ny; } else placePed(p, player);
}

let shake = 0, streetName = '', streetT = 0;
function currentStreet(px = player.x, py = player.y) {
  let best = '', bd = 9;
  for (const r of M.roads) if (r.n) for (let i = 1; i < r.p.length; i++) {
    const [ax, ay] = xy(r.p[i - 1]), [bx, by] = xy(r.p[i]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1), d = Math.hypot(ax + dx * t - px, ay + dy * t - py);
    if (d < bd) { bd = d; best = r.n; }
  }
  return best;
}

function update(dt) {
  if (ex.on) { // la caméra se promène, le joueur ne bouge plus
    const k = (down('ShiftLeft', 'ShiftRight') ? 900 : 350) / ex.z * dt;
    ex.x = clamp(ex.x + ((down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0)) * k, 0, GW);
    ex.y = clamp(ex.y + ((down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0)) * k, 0, GH);
  }
  const v = player.inV, ctl = !ex.on, steer = ctl ? (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) : 0;
  for (const o of vehicles) {
    if (o === v) drive(o, dt, !ctl ? null : stick && stick.m > 0.25 ? stickDrive(o) : { up: down('KeyW', 'ArrowUp'), down: down('KeyS', 'ArrowDown'), steer, hand: down('Space') });
    else if (o.ai) aiStep(o, dt);
    else if (o.vx || o.vy) drive(o, dt, null);
  }
  // les voitures qui sortent de la carte réapparaissent ailleurs
  for (const o of vehicles) if (o.ai && !o.line && (o.x < -30 || o.y < -30 || o.x > GW + 30 || o.y > GH + 30)) placeAI(o, player);
  if ((crowdT -= dt) <= 0) { crowdT = 0.5; // trafic et passant·es trop loin : ils reviennent autour du joueur
    for (const o of vehicles) if (o.ai && !o.line && o !== player.inV && Math.hypot(o.x - player.x, o.y - player.y) > 320) placeAI(o, player);
    for (const p of peds) if (!p.fixed && !p.hail && Math.hypot(p.x - player.x, p.y - player.y) > 280) placePed(p, player); }
  collideVehicles();
  garageCheck(v);
  if (v) { player.x = v.x; player.y = v.y; }
  else {
    const st = ctl && stick && stick.m > 0.2, mx = st ? stick.x : steer, my = st ? stick.y : ctl ? (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0) : 0;
    if (mx || my) {
      const sp = down('ShiftLeft', 'ShiftRight') ? 7 : 4, l = Math.hypot(mx, my);
      player.a = Math.atan2(my, mx);
      const nx = player.x + mx / l * sp * dt, ny = player.y + my / l * sp * dt;
      if (walkable(nx, player.y)) player.x = nx;
      if (walkable(player.x, ny)) player.y = ny;
      const st = player.step || 0; player.step = st + dt * sp;
      if (opts.pas && Math.floor(player.step / 1.4) !== Math.floor(st / 1.4)) sound.step(); // un pas tous les 1,4 m
    }
    for (const o of vehicles) for (const [cx, cy] of circles(o)) { // on ne traverse pas les voitures
      const dx = player.x - cx, dy = player.y - cy, d = Math.hypot(dx, dy), m = o.w / 2 + 0.35;
      if (d < m && d > 0 && walkable(cx + dx / d * m, cy + dy / d * m)) { player.x = cx + dx / d * m; player.y = cy + dy / d * m; }
    }
  }
  for (const p of peds) pedStep(p, dt);
  pongNear();
  if (opts.bulles && (newsT -= dt) <= 0) { // de temps en temps, un passant commente l'actualité
    newsT = rnd(14, 26);
    const near = peds.filter(p => !p.fixed && !p.down && p.sayT <= 0 && Math.hypot(p.x - player.x, p.y - player.y) < 30);
    if (near.length) { const l = newsLine(); say(pick(near), l, 3 + l.length / 20); }
  }
  stepMission(dt);
  const sp = v ? Math.hypot(v.vx, v.vy) : 0;
  sound.engine(!!v && v.type !== 'bike', sp, v && v.type === 'boat');
  if ((streetT -= dt) <= 0) { streetName = currentStreet(); streetT = 0.4; }
  if (player.sayT > 0) player.sayT -= dt;
  for (const n of notifs) { n.T -= dt; n.age += dt; } while (notifs.length && notifs.at(-1).T <= 0) notifs.pop(); shake *= 1 - 5 * dt;
  if (opts.nuit) dayT += dt;
}

// ---------- dessin ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let dpr = 1;
function resize() { dpr = devicePixelRatio || 1; cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; }
addEventListener('resize', resize); resize();
const cam = { x: player.x, y: player.y, z: 15 };

// pastilles rondes façon radar : couleur = famille, pictogramme Maki
const FOOD = '#e5533d', DRINK = '#8e44ad', SHOP = '#2f7fd8', HEALTH = '#24a35a', MONEY = '#d9a400', CULTURE = '#c0392b', SLEEP = '#3d5fc4', OTHER = '#6b7280';
const ICONS = [[/bakery|pastry/, 'bakery', FOOD], [/^restaurant$/, 'restaurant', FOOD], [/fast_food/, 'fast-food', FOOD], [/^cafe$/, 'cafe', DRINK],
  [/^(bar|pub|biergarten)$/, 'bar', DRINK], [/ice_cream/, 'ice-cream', FOOD], [/pharmacy|chemist/, 'pharmacy', HEALTH], [/^bank$/, 'bank', MONEY],
  [/post_office/, 'post', MONEY], [/supermarket|convenience|butcher/, 'grocery', SHOP], [/kiosk/, 'shop', SHOP], [/hotel|hostel/, 'lodging', SLEEP],
  [/theatre|arts_centre/, 'theatre', CULTURE], [/cinema/, 'cinema', CULTURE], [/museum/, 'museum', CULTURE], [/gallery/, 'art-gallery', CULTURE],
  [/place_of_worship/, 'place-of-worship', OTHER], [/school|kindergarten|college/, 'school', OTHER], [/books|library/, 'library', CULTURE],
  [/florist/, 'florist', SHOP], [/jewelry|watch/, 'jewelry-store', SHOP], [/shoes/, 'shoe', SHOP], [/optician/, 'optician', HEALTH],
  [/bicycle/, 'bicycle', SHOP], [/clothes|boutique/, 'clothing-store', SHOP], [/hairdresser|beauty/, 'hairdresser', SHOP],
  [/chocolate|confectionery/, 'confectionery', FOOD], [/wine|alcohol/, 'alcohol-shop', DRINK], [/doctors|clinic/, 'doctor', HEALTH],
  [/dentist/, 'dentist', HEALTH], [/townhall/, 'town-hall', OTHER], [/fuel/, 'fuel', OTHER], [/travel_agency/, 'suitcase', SHOP],
  [/mobile_phone/, 'mobile-phone', SHOP], [/music/, 'music', CULTURE], [/gift/, 'gift', SHOP], [/hardware|doityourself/, 'hardware', SHOP],
  [/furniture/, 'furniture', SHOP], [/^shop:/, 'shop', SHOP]];
for (const p of places) [, p.icon, p.col] = ICONS.find(i => i[0].test(p.k)) || [0, 'marker', OTHER];
const blipCache = new Map(), glyphs = {};
function blip(icon, col, px) { // canvas carré de px pixels (déjà multiplié par dpr)
  const key = icon + col + px;
  if (blipCache.has(key)) return blipCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'), r = px / 2;
  g.fillStyle = '#111'; g.beginPath(); g.arc(r, r, r - 0.5, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(r, r, r - px * 0.07, 0, 7); g.fill();
  g.fillStyle = col; g.beginPath(); g.arc(r, r, r - px * 0.15, 0, 7); g.fill();
  const k = px * 0.5 / 15; g.translate(r - 7.5 * k, r - 7.5 * k); g.scale(k, k);
  g.fillStyle = '#fff'; g.fill(glyphs[icon] ||= (window.ICONES24?.[icon] ? (q => (q.addPath(new Path2D(window.ICONES24[icon]), new DOMMatrix().scale(15 / 24)), q))(new Path2D()) : new Path2D(window.ICONES[icon] || window.ICONES.marker)));
  blipCache.set(key, c); return c;
}
function wrap(t, w) { const out = []; let l = ''; for (const m of t.split(' ')) { if (l && ctx.measureText(l + ' ' + m).width > w) { out.push(l); l = m; } else l = l ? l + ' ' + m : m; } return l ? [...out, l] : out; }
const drawBlip = (p, x, y, size) => ctx.drawImage(blip(p.icon, p.col, Math.round(size * dpr)), x - size / 2, y - size / 2, size, size);

// chantiers : OSM landuse=construction + travaux de la Place du Marché (clôturés, infranchissables)
const chantiers = (M.chantiers || []).map(p => { const xs = p.map(q => q[0]), ys = p.map(q => q[1]), a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)), R = rng(p.length * 7919 + (xs[0] | 0));
  const c = [xs.reduce((a, b) => a + b) / xs.length, ys.reduce((a, b) => a + b) / ys.length], tas = [];
  for (let k = 0; k < Math.min(8, a / 150); k++) { const x = Math.min(...xs) + R() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + R() * (Math.max(...ys) - Math.min(...ys)); if (inPoly(x, y, p)) tas.push([x, y, 1.5 + R() * 2.5]); }
  return { p, path: path([p], true), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), c, tas, big: a > 400 && inPoly(c[0], c[1], p) }; });
// ponts du cadastre que le train emprunte (allongés dans le sens des voies, pas un pont routier) : tablier dessiné par-dessus les routes
const railPonts = (M.ponts || []).map(p => {
  let L = 0, ang = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]); if (l > L) { L = l; ang = Math.atan2(r[1] - q[1], r[0] - q[0]); } }
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), bb = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let rail = false;
  for (const l of [...M.rails, ...(M.railBridges || [])]) for (let i = 1; i < l.length && !rail; i++) {
    const [ax, ay] = l[i - 1], [bx, by] = l[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2), da = Math.abs(Math.sin(Math.atan2(by - ay, bx - ax) - ang));
    if (da > 0.5) continue;
    for (let k = 0; k <= n && !rail; k++) { const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n; if (x > bb[0] && x < bb[1] && y > bb[2] && y < bb[3] && inPoly(x, y, p)) rail = true; }
  }
  const roadBr = carRoads.some(r => r.br && r.p.some(i => inPoly(...xy(i), p)));
  return rail && !roadBr && L > 6 ? { p, path: path([p], true), x0: bb[0], x1: bb[1], y0: bb[2], y1: bb[3] } : null;
}).filter(Boolean);
// murets : bords tournés vers la caméra + dessus
const walls = (M.walls || []).map(p => {
  let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }
  const sg = Math.sign(a) || 1, xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return { p, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), edges: p.map((q, i) => {
    const r = p[(i + 1) % p.length], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1, nx = dy / l * sg, ny = -dx / l * sg;
    return { q, r, nx, ny, mx: (q[0] + r[0]) / 2, my: (q[1] + r[1]) / 2, col: shade('#bdb3a0', 0.6 + 0.35 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1])) };
  }) };
});
// abribus : au bord du trottoir, parallèle à la rue la plus proche
const shelters = M.stops.map(s => {
  let best = null, bd = 25;
  for (const r of carRoads) for (let i = 1; i < r.p.length; i++) {
    const [ax, ay] = PTS[r.p[i - 1]], [bx, by] = PTS[r.p[i]], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = clamp(((s.x - ax) * dx + (s.y - ay) * dy) / l2, 0, 1), px = ax + dx * t, py = ay + dy * t, d = Math.hypot(s.x - px, s.y - py);
    if (d < bd) { bd = d; best = { px, py, a: Math.atan2(dy, dx), w: r.w, side: Math.sign(-(s.x - px) * dy + (s.y - py) * dx) || 1 }; }
  }
  if (!best) return null;
  const nx = -Math.sin(best.a) * best.side, ny = Math.cos(best.a) * best.side, off = best.w / 2 + 2.2;
  return { x: best.px + nx * off, y: best.py + ny * off, a: best.a, nx, ny, n: s.n };
}).filter(Boolean);
const stops = shelters.map(s => ({ ...s, icon: 'bus', col: '#1f6fb8' }));
function drawShelter(sh, P) {
  const c = Math.cos(sh.a), s = Math.sin(sh.a), pt = (u, v, z) => [sh.x + c * u + sh.nx * v, sh.y + s * u + sh.ny * v, z];
  quad(P, [pt(-1.7, 0.7, 0), pt(1.7, 0.7, 0), pt(1.7, 0.7, 2.4), pt(-1.7, 0.7, 2.4)], 'rgba(170,200,215,0.55)'); // vitre du fond
  quad(P, [pt(-1.8, -0.75, 2.5), pt(1.8, -0.75, 2.5), pt(1.8, 0.8, 2.5), pt(-1.8, 0.8, 2.5)], 'rgba(60,70,80,0.85)'); // toit
  const [a, b] = P(...pt(2.3, -0.6, 0)), [e, f] = P(...pt(2.3, -0.6, 2.9));
  ctx.strokeStyle = '#444'; ctx.lineWidth = 0.12; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(e, f); ctx.stroke();
  ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.arc(e, f, 0.45, 0, 7); ctx.fill(); // panneau jaune de l'arrêt
  ctx.fillStyle = '#1b5fa8'; ctx.beginPath(); ctx.arc(e, f, 0.28, 0, 7); ctx.fill();
}
function quad(P, pts, col) { ctx.fillStyle = col; ctx.beginPath(); for (const [x, y, z] of pts) { const [a, c] = P(x, y, z); ctx.lineTo(a, c); } ctx.fill(); }
function drawBox(P, x, y, w, d, z0, z1, col, top, cx, cy, rot = 0) { // boîte tournée de rot ; on dessine les côtés tournés vers la caméra
  const co = Math.cos(rot), si = Math.sin(rot);
  const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * co - v * si, y + u * si + v * co]);
  const tones = [0.95, 0.65, 0.75, 0.9];
  for (let i = 0; i < 4; i++) {
    const q = c[i], r = c[(i + 1) % 4], nx = r[1] - q[1], ny = q[0] - r[0];
    if (nx * ((q[0] + r[0]) / 2 - cx) + ny * ((q[1] + r[1]) / 2 - cy) >= 0) continue;
    quad(P, [[q[0], q[1], z0], [r[0], r[1], z0], [r[0], r[1], z1], [q[0], q[1], z1]], shade(col, tones[i]));
  }
  quad(P, c.map(([a, b]) => [a, b, z1]), top || col);
}
function drawMesh(m, P, cx, cy, t) {
  for (const w of m.walls) {
    if (w.nx * (w.mx - cx) + w.ny * (w.my - cy) >= 0) continue; // mur de dos
    quad(P, [[w.q[0], w.q[1], 0], [w.r[0], w.r[1], 0], w.r, w.q], w.col);
  }
  for (const pn of m.pans) {
    ctx.fillStyle = pn.col; ctx.beginPath(); for (const [x, y, z] of pn.pts) { const [a, c] = P(x, y, z); ctx.lineTo(a, c); } ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,25,20,0.35)'; ctx.lineWidth = 0.12; ctx.stroke();
  }
  for (const d of m.deco) {
    if (d.t === 'box') {
      drawBox(P, d.x, d.y, d.w, d.d, d.z, d.z + d.h, d.col, d.top && '#3a2a26', cx, cy, d.rot || 0);
      if (d.smoke) for (let i = 0; i < 5; i++) { // fumée qui monte et part avec le vent
        const a = (t * 0.35 + i / 5 + d.ph) % 1, [sx, sy] = P(d.x + a * 4, d.y - a * 1.5, d.z + d.h + a * 7);
        ctx.fillStyle = `rgba(235,235,238,${0.45 * (1 - a)})`; ctx.beginPath(); ctx.arc(sx, sy, 0.35 + a * 1.4, 0, 7); ctx.fill();
      }
    } else if (d.t === 'velux') {
      const pts = [[-0.5, -0.6], [0.5, -0.6], [0.5, 0.6], [-0.5, 0.6]].map(([u, v]) => [d.x + u, d.y + v, m.zAt(d.pn, d.x + u, d.y + v) + 0.05]);
      quad(P, pts, '#3d4a5c');
    } else {
      const [a, c] = P(d.x, d.y, d.z - 0.5), [e, f] = P(d.x, d.y, d.z);
      ctx.strokeStyle = '#555'; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(a, c); ctx.lineTo(e, f); ctx.stroke();
      ctx.fillStyle = '#eeeeea'; ctx.beginPath(); ctx.ellipse(e, f, 0.55, 0.38, 0.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#c9c9c2'; ctx.beginPath(); ctx.ellipse(e + 0.08, f + 0.05, 0.3, 0.2, 0.6, 0, 7); ctx.fill();
    }
  }
}
function drawCar(v) {
  const L = v.l / 2, W = v.w / 2;
  ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(v.a);
  if (v.type === 'bike') {
    const me = v === player.inV;
    if (me) { ctx.fillStyle = 'rgba(255,210,58,0.35)'; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 0.12; ctx.stroke(); }
    ctx.scale(1.4, 1.4); ctx.lineCap = 'round';
    if (v.motif === 'panier') { ctx.fillStyle = v.motifCol; ctx.fillRect(0.68, -0.28, 0.42, 0.56); ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 0.05; ctx.strokeRect(0.68, -0.28, 0.42, 0.56); }
    if (v.motif === 'fanion') { ctx.strokeStyle = '#ddd'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.moveTo(-0.75, 0); ctx.lineTo(-1.5, -0.5); ctx.stroke(); ctx.fillStyle = v.motifCol; ctx.beginPath(); ctx.moveTo(-1.5, -0.5); ctx.lineTo(-1.2, -0.75); ctx.lineTo(-1.32, -0.38); ctx.fill(); }
    ctx.strokeStyle = v.motif === 'fluo' ? v.motifCol : '#1b1b1d'; ctx.lineWidth = 0.18; ctx.beginPath(); ctx.moveTo(-0.9, 0); ctx.lineTo(-0.45, 0); ctx.moveTo(0.45, 0); ctx.lineTo(0.9, 0); ctx.stroke();
    ctx.strokeStyle = v.color; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo(-0.55, 0); ctx.lineTo(0.6, 0); ctx.moveTo(0.6, -0.34); ctx.lineTo(0.6, 0.34); ctx.stroke();
    if (v.ai || me) { // cycliste avec casque
      ctx.fillStyle = me ? '#ffcc00' : v.shirt ||= pick(['#3d6fb6', '#c8452f', '#3d8c4a', '#eee', '#7a4fb0']);
      ctx.strokeStyle = '#222'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.ellipse(-0.1, 0, 0.26, 0.4, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = me ? '#e8402f' : '#333'; ctx.beginPath(); ctx.arc(0.06, 0, 0.19, 0, 7); ctx.fill();
    }
    ctx.restore(); return;
  }
  if (v.type === 'boat') {
    const sp = Math.hypot(v.vx, v.vy);
    if (sp > 1) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(-L, -W); ctx.lineTo(-L - sp * 0.7, -W - sp * 0.3); ctx.lineTo(-L - sp * 0.7, W + sp * 0.3); ctx.lineTo(-L, W); ctx.fill(); }
    ctx.fillStyle = v.color; ctx.beginPath(); ctx.moveTo(L, 0); ctx.quadraticCurveTo(L * 0.3, -W * 1.15, -L, -W); ctx.lineTo(-L, W); ctx.quadraticCurveTo(L * 0.3, W * 1.15, L, 0); ctx.fill();
    ctx.fillStyle = '#7b5a3a'; ctx.fillRect(-L * 0.6, -W * 0.6, L * 0.9, W * 1.2);
    ctx.restore(); return;
  }
  if (v.type === 'car') v.m ??= pick(['berline', 'berline', 'sport', 'cabrio', 'compacte', 'compacte', 'taxi']);
  const m = v.type === 'car' ? v.m : v.type;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.roundRect(-L + 0.3, -W + 0.35, v.l, v.w, 0.5); ctx.fill();
  ctx.fillStyle = '#151517'; // roues qui dépassent un peu
  for (const [x, y] of [[L * 0.62, -W], [L * 0.62, W], [-L * 0.62, -W], [-L * 0.62, W]]) ctx.fillRect(x - 0.38, y - 0.12, 0.76, 0.24);
  ctx.fillStyle = shade(v.color, 0.72); ctx.beginPath(); ctx.roundRect(-L, -W, v.l, v.w, m === 'sport' ? 0.8 : 0.45); ctx.fill(); // flancs
  ctx.fillStyle = v.color; ctx.beginPath(); ctx.roundRect(-L + 0.12, -W + 0.18, v.l - 0.24, v.w - 0.36, 0.4); ctx.fill();
  if (v.motif) { ctx.save(); ctx.clip(); drawMotif(v, L, W); ctx.restore(); } // personnalisé au garage
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-L + 0.3, -W * 0.25, v.l - 0.6, W * 0.35); // reflet du capot au coffre
  if (m === 'bus') {
    ctx.fillStyle = '#1e2a36'; for (let x = -L + 0.8; x < L - 1.5; x += 1.7) { ctx.fillRect(x, -W + 0.12, 1.3, 0.3); ctx.fillRect(x, W - 0.42, 1.3, 0.3); }
    ctx.fillRect(L - 1, -W * 0.85, 0.8, W * 1.7);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-L + 1, -W * 0.5, 2, W); ctx.fillRect(-L + 4, -W * 0.5, 2, W);
  } else if (m === 'van') {
    ctx.fillStyle = '#1e2a36'; ctx.fillRect(L * 0.5, -W * 0.82, L * 0.28, W * 1.64);
    ctx.fillStyle = shade(v.color, 1.15); ctx.fillRect(-L * 0.9, -W * 0.75, L * 1.3, W * 1.5);
    ctx.strokeStyle = shade(v.color, 0.8); ctx.lineWidth = 0.06; for (let x = -L * 0.8; x < L * 0.4; x += 0.6) { ctx.beginPath(); ctx.moveTo(x, -W * 0.7); ctx.lineTo(x, W * 0.7); ctx.stroke(); }
  } else if (m === 'cabrio') {
    ctx.fillStyle = '#1e2a36'; ctx.fillRect(L * 0.22, -W * 0.8, L * 0.16, W * 1.6); // pare-brise
    ctx.fillStyle = '#4a3326'; ctx.fillRect(-L * 0.5, -W * 0.72, L * 0.7, W * 1.44); // habitacle ouvert
    ctx.fillStyle = '#7a5a40'; ctx.fillRect(-L * 0.1, -W * 0.6, L * 0.22, W * 0.5); ctx.fillRect(-L * 0.1, W * 0.1, L * 0.22, W * 0.5); // sièges
  } else {
    const roofL = m === 'compacte' ? L * 0.95 : L * 0.82, rx = m === 'compacte' ? -L * 0.75 : -L * 0.55;
    ctx.fillStyle = '#1e2a36'; ctx.beginPath(); ctx.roundRect(rx, -W * 0.8, roofL + L * 0.3, W * 1.6, 0.3); ctx.fill(); // vitres
    ctx.fillStyle = 'rgba(160,200,230,0.35)'; ctx.fillRect(rx + roofL + L * 0.12, -W * 0.7, L * 0.08, W * 0.9); // reflet pare-brise
    ctx.fillStyle = shade(v.color, 1.08); ctx.beginPath(); ctx.roundRect(rx + L * 0.12, -W * 0.68, roofL - L * 0.05, W * 1.36, 0.25); ctx.fill(); // toit
    if (m === 'sport') { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(-L, -W * 0.28, v.l, 0.2); ctx.fillRect(-L, W * 0.28 - 0.2, v.l, 0.2); }
    if (m === 'taxi') { ctx.fillStyle = '#f2c230'; ctx.fillRect(rx + roofL * 0.4, -0.28, 0.45, 0.56); }
  }
  ctx.fillStyle = '#fff6b8'; ctx.fillRect(L - 0.2, -W + 0.15, 0.2, 0.42); ctx.fillRect(L - 0.2, W - 0.57, 0.2, 0.42); // phares
  ctx.fillStyle = '#c0282a'; ctx.fillRect(-L, -W + 0.15, 0.14, 0.4); ctx.fillRect(-L, W - 0.55, 0.14, 0.4);
  if (m !== 'bus') { ctx.fillStyle = shade(v.color, 0.6); ctx.fillRect(L * 0.28, -W - 0.14, 0.22, 0.16); ctx.fillRect(L * 0.28, W - 0.02, 0.22, 0.16); } // rétros
  if (v.line) { ctx.save(); ctx.scale(0.1, 0.1); ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(v.line.n, -6, 5.3); ctx.restore(); }
  ctx.restore();
}
function drawEngin(e, P, cx, cy) { // engins de chantier jaunes : pelleteuse, rouleau, camion-benne
  const c = Math.cos(e.a), s = Math.sin(e.a), o = (f, l) => [e.x + c * f - s * l, e.y + s * f + c * l];
  if (e.k === 'pelle') { drawBox(P, e.x, e.y, 3.2, 2.2, 0, 1.4, '#2b2b2b', '#3a3a3a', cx, cy, e.a); drawBox(P, ...o(-0.3, 0), 2.4, 2, 1.4, 2.8, '#f2b51c', '#e0a10f', cx, cy, e.a);
    const [ax, ay] = P(...o(0.9, 0.5), 2.6), [bx, by] = P(...o(3.2, 0.5), 3.6), [qx, qy] = P(...o(4.4, 0.5), 0.6); ctx.strokeStyle = '#d99a0b'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(qx, qy); ctx.stroke(); }
  else if (e.k === 'rouleau') { drawBox(P, ...o(1.2, 0), 1, 2, 0, 1.1, '#6d6d6d', '#8a8a8a', cx, cy, e.a); drawBox(P, ...o(-0.6, 0), 2.2, 1.8, 0.3, 2.2, '#f2b51c', '#e0a10f', cx, cy, e.a); }
  else { drawBox(P, ...o(1.8, 0), 1.8, 2.3, 0.4, 2.6, '#f2b51c', '#3a4a5a', cx, cy, e.a); drawBox(P, ...o(-1.2, 0), 4, 2.4, 0.6, 2.2, '#c9c2b4', '#a79b84', cx, cy, e.a); }
}
function drawHoles(b, P) { // porche : ouverture sombre dans le mur tourné vers la caméra
  for (const h of b.holes) { const e = b.edges[h.k]; if (e.nx * (e.mx - cam.x) + e.ny * (e.my - cam.y) >= 0) continue;
    const q = b.p[h.k], w = b.p[(h.k + 1) % b.p.length], A = [q[0] + (w[0] - q[0]) * h.u0, q[1] + (w[1] - q[1]) * h.u0], B = [q[0] + (w[0] - q[0]) * h.u1, q[1] + (w[1] - q[1]) * h.u1];
    const [a1, a2] = P(A[0], A[1], h.z), [b1, b2] = P(B[0], B[1], h.z);
    ctx.fillStyle = '#17181b'; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(b1, b2); ctx.lineTo(a1, a2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(a1, a2); ctx.lineTo(b1, b2); ctx.lineTo(B[0], B[1]); ctx.stroke(); }
}
function drawMotif(v, L, W) {
  const c = v.motifCol; ctx.fillStyle = c; ctx.strokeStyle = c;
  if (v.motif === 'bandes') { ctx.fillRect(-L, -0.42, v.l, 0.3); ctx.fillRect(-L, 0.12, v.l, 0.3); }
  else if (v.motif === 'damier') { for (let x = -L, i = 0; x < L; x += 0.5, i++) for (let y = -W, j = 0; y < W; y += 0.5, j++) if ((i + j) % 2) ctx.fillRect(x, y, 0.5, 0.5); }
  else if (v.motif === 'pois') { for (let x = -L + 0.4, i = 0; x < L; x += 0.7, i++) for (let y = -W + 0.35 + (i % 2) * 0.35; y < W; y += 0.7) { ctx.beginPath(); ctx.arc(x, y, 0.16, 0, 7); ctx.fill(); } }
  else if (v.motif === 'flammes') { ctx.beginPath(); ctx.moveTo(L, -W); for (let k = 0; k <= 6; k++) { const y = -W + k * W / 3; ctx.lineTo(L * (k % 2 ? 0.55 : -0.1) - (k === 3 ? L * 0.4 : 0), y); ctx.lineTo(L * 0.8, y + W / 6); } ctx.lineTo(L, W); ctx.fill(); }
  else if (v.motif === 'eclair') { ctx.lineWidth = 0.22; for (const sy of [-1, 1]) { ctx.beginPath(); ctx.moveTo(L * 0.9, sy * W * 0.7); ctx.lineTo(L * 0.2, sy * W * 0.45); ctx.lineTo(-L * 0.1, sy * W * 0.8); ctx.lineTo(-L * 0.9, sy * W * 0.5); ctx.stroke(); } }
}
function drawPerson(x, y, a, shirt, skin, fallen, step) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  if (fallen) { ctx.fillStyle = shirt; ctx.fillRect(-0.7, -0.28, 1.1, 0.56); ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0.6, 0, 0.24, 0, 7); ctx.fill(); ctx.restore(); return; }
  const sw = Math.sin(step * 3) * 0.25;
  ctx.fillStyle = '#2a2a30'; ctx.fillRect(sw - 0.1, -0.25, 0.3, 0.16); ctx.fillRect(-sw - 0.1, 0.09, 0.3, 0.16);
  ctx.fillStyle = shirt; ctx.beginPath(); ctx.ellipse(0, 0, 0.26, 0.42, 0, 0, 7); ctx.fill();
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0.04, 0, 0.2, 0, 7); ctx.fill();
  ctx.restore();
}

function render() {
  const v = player.inV, sp = v ? Math.hypot(v.vx, v.vy) : 0;
  if (ex.on) Object.assign(cam, { x: ex.x, y: ex.y, z: ex.z });
  else {
    cam.x += (player.x + (v ? v.vx * 0.7 : 0) - cam.x) * 0.1;
    cam.y += (player.y + (v ? v.vy * 0.7 : 0) - cam.y) * 0.1;
    cam.z += ((v ? (v.type === 'bike' ? 15 : 11) - (opts.zoomVitesse ? Math.min(sp, 28) * (v.type === 'bike' ? 0.22 : 0.17) : 0) : 15) - cam.z) * 0.04;
  }
  const z = cam.z * dpr, vw = innerWidth / cam.z, vh = innerHeight / cam.z, H = Math.max(vh * 0.8, 80); // hauteur de la caméra en m (plus bas = façades plus visibles ; 80 m mini pour garder les ruelles lisibles)
  const kx = (Math.random() - 0.5) * shake * 1.2, ky = (Math.random() - 0.5) * shake * 1.2, cx = cam.x + kx, cy = cam.y + ky;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#3a3c40'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(z, 0, 0, z, cv.width / 2 - cx * z, cv.height / 2 - cy * z);
  ctx.imageSmoothingEnabled = true;
  const x0 = cx - vw / 2 - 30, x1 = cx + vw / 2 + 30, y0 = cy - vh / 2 - 30, y1 = cy + vh / 2 + 30;
  paintGround(ctx, () => { // eau vivante : vaguelettes qui scintillent sur le lac, filets de courant sur la Veveyse et les ruisseaux
    const t = performance.now() / 1000;
    ctx.save(); ctx.clip(lakePath); ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.35; ctx.lineCap = 'round'; ctx.beginPath();
    for (let gx = Math.floor(x0 / 9) * 9; gx < x1; gx += 9) for (let gy = Math.floor(y0 / 7) * 7; gy < y1; gy += 7) {
      const h = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453, r = h - Math.floor(h), ph = (t * 0.5 + r * 6.28) % 6.28, a = Math.sin(ph);
      if (a < 0.35) continue; const x = gx + r * 7 + Math.sin(t * 0.4 + r * 9) * 1.2, y = gy + (r * 13 % 1) * 5, L = 1 + a * 1.8;
      ctx.moveTo(x - L, y); ctx.quadraticCurveTo(x, y - 0.5 * a, x + L, y); }
    ctx.stroke(); ctx.restore();
    // plusieurs filets décalés (de moins d'une demi-largeur : ils restent dans le lit), chacun à sa vitesse
    ctx.save(); ctx.lineCap = 'round';
    for (const [, w, p] of GROUND.streams) for (const [ox, oy, v, d1, d2, al] of WATER_FILETS) {
      const k = w / 7; ctx.save(); ctx.translate(ox * k, oy * k); ctx.strokeStyle = `rgba(255,255,255,${al})`; ctx.lineWidth = Math.max(0.25, w * 0.06);
      ctx.setLineDash([d1, d2, d1 * 0.5, d2 * 1.6]); ctx.lineDashOffset = -t * v; ctx.stroke(p); ctx.restore(); }
    ctx.setLineDash([]); ctx.restore();
  });
  const vis = blds.filter(b => b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1);
  // ombres portées
  ctx.fillStyle = 'rgba(20,20,40,0.22)';
  for (const b of vis) { ctx.beginPath(); for (const [x, y] of b.p) ctx.lineTo(x + b.h * 0.22, y + b.h * 0.3); ctx.fill(); }
  // cible de la mission
  const tg = missionTarget(), t = performance.now() / 1000;
  if (tg && (!hard || Math.hypot(tg.tx - player.x, tg.ty - player.y) < 25)) {
    ctx.strokeStyle = mission.stage ? '#38d16a' : '#ffd23a'; ctx.lineWidth = 0.6;
    for (const k of [0, 0.5]) { const r = 2 + ((t + k) % 1) * 5; ctx.globalAlpha = 1 - ((t + k) % 1); ctx.beginPath(); ctx.arc(tg.tx, tg.ty, r, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  const P = (x, y, z) => { const k = H / (H - Math.min(z, H * 0.7)); return [cx + (x - cx) * k, cy + (y - cy) * k]; };
  for (const w of walls) if (w.x1 > x0 && w.x0 < x1 && w.y1 > y0 && w.y0 < y1) {
    for (const e of w.edges) if (e.nx * (e.mx - cx) + e.ny * (e.my - cy) < 0) quad(P, [[e.q[0], e.q[1], 0], [e.r[0], e.r[1], 0], [e.r[0], e.r[1], 1.1], [e.q[0], e.q[1], 1.1]], e.col);
    quad(P, w.p.map(([x, y]) => [x, y, 1.1]), '#cfc6b4');
  }
  for (const sh of shelters) if (sh.x > x0 && sh.x < x1 && sh.y > y0 && sh.y < y1) drawShelter(sh, P);
  for (const c of chantiers) if (c.x1 > x0 && c.x0 < x1 && c.y1 > y0 && c.y0 < y1) {
    ctx.fillStyle = '#b39a72'; ctx.fill(c.path); ctx.fillStyle = 'rgba(90,70,40,0.25)'; for (const [x, y, r] of c.tas) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    ctx.lineWidth = 0.35; ctx.strokeStyle = '#fff'; ctx.stroke(c.path); ctx.setLineDash([1, 1]); ctx.strokeStyle = '#d8232a'; ctx.stroke(c.path); ctx.setLineDash([]);
    ctx.fillStyle = '#f07a1a'; for (const [x, y] of c.p) { ctx.beginPath(); ctx.arc(x, y, 0.45, 0, 7); ctx.fill(); }
    if (c.big) { const [x, y] = c.c; drawBox(P, x, y, 3, 2.2, 0, 2.2, '#f2b51c', '#e0a10f', cx, cy); drawBox(P, x - 1.2, y, 1.4, 1.6, 2.2, 3.4, '#f2b51c', '#3a4a5a', cx, cy);
      const [ax, ay] = P(x + 1.5, y, 2.4), [bx, by] = P(x + 4.5, y - 1, 3.5), [qx, qy] = P(x + 6, y - 0.5, 0.5);
      ctx.strokeStyle = '#d99a0b'; ctx.lineWidth = 0.45; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(qx, qy); ctx.stroke(); }
  }
  if (MARCHE) { const [kx, ky] = MARCHE.at(MARCHE.U1 - 10, (MARCHE.V0 + MARCHE.V1) / 2), ka = Math.atan2(MARCHE.u[1], MARCHE.u[0]);
    if (kx > x0 && kx < x1 && ky > y0 && ky < y1) drawBox(P, kx, ky, 4, 4, 0, 3.2, '#e9e6df', '#8f8a80', cx, cy, ka); // kiosque du bosquet
    for (const e of MARCHE.engins) if (e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1) drawEngin(e, P, cx, cy); }
  for (const tb of tables) if (tb.x > x0 && tb.x < x1 && tb.y > y0 && tb.y < y1) {
    ctx.save(); ctx.translate(tb.x, tb.y); ctx.rotate(tb.rot);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-1.37 + 0.25, -0.76 + 0.35, 2.74, 1.52);
    ctx.fillStyle = '#2a6f9e'; ctx.fillRect(-1.37, -0.76, 2.74, 1.52);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.05; ctx.strokeRect(-1.34, -0.73, 2.68, 1.46); ctx.beginPath(); ctx.moveTo(-1.34, 0); ctx.lineTo(1.34, 0); ctx.stroke();
    ctx.strokeStyle = '#222'; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.moveTo(0, -0.85); ctx.lineTo(0, 0.85); ctx.stroke();
    const m = mission?.match && mission.from === tb ? mission.match : null;
    if (m && m.wait <= 0) { const u = (m.b - 0.5) * 2.6, hgt = Math.abs(Math.sin(m.b * Math.PI * 2)) * 0.35;
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(u, 0.15, 0.08, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(u + hgt * 0.3, 0.15 - hgt, 0.11, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  for (const p of peds) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) drawPerson(p.x, p.y, p.a, p.shirt, p.skin, p.down > 0, t * p.sp * 2);
  for (const o of vehicles) if (o.type === 'boat' && o.x > x0 - 10 && o.x < x1 + 10 && o.y > y0 - 10 && o.y < y1 + 10) drawCar(o);
  for (const o of vehicles) if (o.type !== 'boat' && o.x > x0 - 10 && o.x < x1 + 10 && o.y > y0 - 10 && o.y < y1 + 10) drawCar(o);
  if (!v) drawPerson(player.x, player.y, player.a, '#ffcc00', '#f1c9a5', false, player.step || 0);
  // ponts du chemin de fer : tablier par-dessus les routes et les véhicules qui passent dessous
  ctx.lineCap = 'butt';
  ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(20,20,30,0.3)'; ctx.save(); ctx.translate(1.2, 1.6); ctx.stroke(railBridges); ctx.restore();
  ctx.lineWidth = 8; ctx.strokeStyle = '#6f6b65'; ctx.stroke(railBridges);
  ctx.lineWidth = 6.6; ctx.strokeStyle = '#a39e95'; ctx.stroke(railBridges);
  ctx.setLineDash([0.25, 0.65]); ctx.lineWidth = 2.6; ctx.strokeStyle = '#5a4a3a'; ctx.stroke(railBridges); ctx.setLineDash([]);
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#3b3b3e'; ctx.stroke(railBridges); ctx.lineWidth = 1.1; ctx.strokeStyle = '#857b6d'; ctx.stroke(railBridges);
  for (const b of railPonts) if (b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1) {
    ctx.save(); ctx.translate(1.2, 1.6); ctx.fillStyle = 'rgba(20,20,30,0.3)'; ctx.fill(b.path); ctx.restore();
    ctx.fillStyle = '#8f8a82'; ctx.fill(b.path); ctx.save(); ctx.clip(b.path);
    for (const rp of [GROUND.rails, railBridges]) { ctx.setLineDash([0.25, 0.65]); ctx.lineWidth = 2.6; ctx.strokeStyle = '#5a4a3a'; ctx.stroke(rp); ctx.setLineDash([]);
      ctx.lineWidth = 2; ctx.strokeStyle = '#3b3b3e'; ctx.stroke(rp); ctx.lineWidth = 1.5; ctx.strokeStyle = '#857b6d'; ctx.stroke(rp); }
    ctx.restore(); ctx.strokeStyle = '#6f6b65'; ctx.lineWidth = 0.5; ctx.stroke(b.path);
  }
  ctx.lineCap = 'round';
  const trainsVus = drawTrains(x0, x1, y0, y1);
  // arbres : couronne en hauteur (fausse perspective), ombre décalée ; peints entre les petits bâtiments (édicules, cabanons) et les grands
  const drawTrees = () => { for (const [x, y, r] of M.trees) {
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const h = 4 + r * 1.3, k = H / (H - h), tx = cx + (x - cx) * k, ty = cy + (y - cy) * k;
    ctx.fillStyle = 'rgba(20,40,20,0.22)'; ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.4, r * 0.85, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f7a35'; ctx.beginPath(); ctx.arc(tx, ty, r * k, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a9a45'; ctx.beginPath(); ctx.arc(tx - r * k * 0.25, ty - r * k * 0.3, r * k * 0.6, 0, 7); ctx.fill();
  } };
  // bâtiments : murs vus en perspective puis toit, du plus loin au plus près
  vis.sort((a, b) => Math.hypot(b.cx - cx, b.cy - cy) - Math.hypot(a.cx - cx, a.cy - cy));
  for (const b of [...vis.filter(b => b.h < 9), null, ...vis.filter(b => b.h >= 9)]) { // null : les arbres
    if (!b) { drawTrees(); continue; }
    if (b.mesh) { drawMesh(b.mesh, P, cx, cy, t); if (b.holes) drawHoles(b, P); continue; }
    const k = H / (H - Math.min(b.h, H * 0.7)), roof = b.p.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
    b.p.forEach((q, i) => {
      const e = b.edges[i];
      if (e.nx * (e.mx - cx) + e.ny * (e.my - cy) >= 0) return; // mur de dos : caché sous le toit
      const j = (i + 1) % b.p.length, r = b.p[j];
      ctx.fillStyle = e.col; ctx.beginPath();
      ctx.moveTo(q[0], q[1]); ctx.lineTo(r[0], r[1]); ctx.lineTo(roof[j][0], roof[j][1]); ctx.lineTo(roof[i][0], roof[i][1]); ctx.fill();
    });
    ctx.fillStyle = b.roof; ctx.beginPath(); for (const [x, y] of roof) ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = b.rim; ctx.lineWidth = 0.35; ctx.stroke();
    if (b.holes) drawHoles(b, P);
  }

  // silhouette du joueur par-dessus les toits, pour ne jamais le perdre dans les ruelles
  ctx.globalAlpha = 0.45;
  if (v) drawCar(v); else drawPerson(player.x, player.y, player.a, '#ffcc00', '#f1c9a5', false, player.step || 0);
  ctx.globalAlpha = 1;
  for (const p of peds) if ((p.fixed || p.hail) && !p.down && p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) drawPerson(p.x, p.y, p.a, p.shirt, p.skin, false, 0);
  if (opts.nuit) night(cx, cy, x0, x1, y0, y1, P, H, vis);
  // ---- écran : enseignes, bulles, interface ----
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  let W = innerWidth, Hs = innerHeight; const toS = (x, y) => [(x - cx) * cam.z + innerWidth / 2, (y - cy) * cam.z + innerHeight / 2];
  const lift = (x, y, h) => { const k = H / (H - h); return toS(cx + (x - cx) * k, cy + (y - cy) * k); };
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of places) {
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
    const [sx, sy] = lift(p.x, p.y, 10);
    drawBlip(p, sx, sy, p === tg && !hard ? 26 : 18);
  }
  for (const p of [...stops, ...tables, ...(VELO ? [VELO] : [])]) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) { const [sx, sy] = toS(p.x, p.y); drawBlip(p, sx, sy, p === tg && !hard ? 26 : 18); }
  for (const [tr, x, y] of trainsVus) { // étiquette du train : ligne, destination, retard
    const [sx, sy] = toS(x, y), t = `🚆 ${tr.d.n} → ${tr.d.to}${tr.d.delay ? ` (+${tr.d.delay} min)` : ''}${tr.quai ? ' · à quai' : ''}`;
    ctx.font = 'bold 12px system-ui'; const w = ctx.measureText(t).width + 14; box(sx - w / 2, sy - 34, w, 20); ctx.fillStyle = '#fff'; ctx.fillText(t, sx, sy - 24);
  }
  const moi = player.sayT > 0 ? [{ x: (v || player).x, y: (v || player).y - 4, say: player.say, sayT: player.sayT }] : [];
  for (const p of [...peds, ...moi]) if (p.sayT > 0 && p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) {
    const [sx, sy] = toS(p.x, p.y); ctx.font = 'bold 13px system-ui'; const ls = wrap(p.say, 230), w = Math.max(...ls.map(l => ctx.measureText(l).width)) + 14, h = 6 + ls.length * 16;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 14 - h, w, h, 8); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx - 4, sy - 15); ctx.lineTo(sx, sy - 8); ctx.lineTo(sx + 4, sy - 15); ctx.fill();
    ctx.fillStyle = '#111'; ls.forEach((l, i) => ctx.fillText(l, sx, sy - 14 - h + 11 + i * 16));
  }
  // flèche vers la cible
  if (tg && !hard) {
    const [px, py] = toS(player.x, player.y), a = Math.atan2(tg.ty - player.y, tg.tx - player.x), d = Math.hypot(tg.tx - player.x, tg.ty - player.y);
    if (d > 12) {
      ctx.save(); ctx.translate(px + Math.cos(a) * 46, py + Math.sin(a) * 46); ctx.rotate(a);
      ctx.fillStyle = mission.stage ? '#38d16a' : '#ffd23a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  if (TOUCH) { const U = 0.72; ctx.setTransform(dpr * U, 0, 0, dpr * U, 0, 0); W /= U; Hs /= U; } // téléphone : interface plus petite, la ville reste à l'échelle
  // panneau en haut à gauche
  box(12, 12, 230, 62);
  ctx.fillStyle = '#ffd23a'; ctx.font = 'bold 20px system-ui'; ctx.fillText(`${money} CHF`, 24, 20);
  ctx.fillStyle = '#ddd'; ctx.font = '13px system-ui';
  ctx.fillText(v ? `${v.type === 'boat' ? 'Bateau' : v.type === 'bus' ? 'Bus' : v.type === 'bike' ? 'Vélo' : 'Voiture'} · ${Math.round(sp * 3.6)} km/h` : 'À pied', 24, 48);
  ctx.textAlign = 'right'; ctx.fillText(`${deliveries} livraison${deliveries > 1 ? 's' : ''}`, 232, 48); ctx.textAlign = 'left';
  const PORT = TOUCH && W < Hs; ctx.save(); if (PORT) ctx.translate(0, 138); // téléphone debout : mission et notifs sous le compteur
  // mission
  if (mission) {
    const tp = mission.stage ? mission.to : mission.from, col = mission.stage ? '#38d16a' : '#ffd23a';
    const txt = mission.txt[mission.stage], adr = tp.a || '';
    ctx.font = 'bold 15px system-ui'; const t1 = ctx.measureText(txt).width; ctx.font = '13px system-ui';
    const w = Math.min(W - (PORT ? 24 : 280), Math.max(t1, ctx.measureText(adr).width) + 74), h = 42 + (mission.stage ? 20 : 0), bx = W / 2 - w / 2;
    box(bx, 12, w, h); drawBlip(tp, bx + 24, 12 + h / 2, 30);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = col; ctx.font = 'bold 15px system-ui'; ctx.fillText(txt, bx + 48, 23, w - 60);
    ctx.fillStyle = '#d5d8de'; ctx.font = '13px system-ui'; ctx.fillText(adr ? '📍 ' + adr : '', bx + 48, 42, w - 60);
    if (mission.stage) { ctx.font = 'bold 14px system-ui'; ctx.fillStyle = mission.time < 10 ? '#ff5a4a' : '#fff'; ctx.fillText(`⏱ ${Math.ceil(mission.time)} s${{ casse: '  ·  fragile', presse: '  ·  pressé', vivant: '  ·  vivant' }[mission.kind] || ''}`, bx + 48, 61);
      if (mission.kind === 'renverse') { // jauge : ce qui reste dans le récipient
        const gx = bx + 150, l = Math.max(0, mission.lvl) / 100; ctx.fillStyle = '#333'; ctx.fillRect(gx, 56, 100, 10);
        ctx.fillStyle = l > 0.5 ? '#38d16a' : l > 0.25 ? '#ffd23a' : '#ff5a4a'; ctx.fillRect(gx, 56, 100 * l, 10);
        ctx.fillStyle = '#fff'; ctx.font = '11px system-ui'; ctx.fillText('ne renverse pas', gx + 106, 61);
      } }
  }
  let ny = mission ? 12 + 42 + (mission.stage ? 20 : 0) + 8 : 12; // sous la mission
  for (const n of notifs) {
    const nw = Math.min(380, W - (PORT ? 24 : 280)), nx = W / 2 - nw / 2, slide = Math.min(1, n.age * 5), a = Math.min(1, n.T * 2);
    ctx.font = 'bold 14px system-ui'; const lines = wrap(n.t, nw - 66), nh = 30 + lines.length * 18;
    ctx.globalAlpha = a; ctx.save(); ctx.translate(0, (slide - 1) * 30);
    ctx.fillStyle = 'rgba(245,245,247,0.96)'; ctx.beginPath(); ctx.roundRect(nx, ny, nw, nh, 14); ctx.fill();
    ctx.drawImage(blip({ Taxi: 'taxi', 'Ping-pong': 'ping-pong', Nestlé: 'industry' }[n.from] || 'bicycle', { Taxi: '#e0a800', 'Ping-pong': '#1f8a5b', Nestlé: '#5b6f82' }[n.from] || '#ff8a1f', Math.round(34 * dpr)), nx + 11, ny + 11, 34, 34);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = '#777'; ctx.font = '11px system-ui';
    ctx.fillText(`${n.from.toUpperCase()} · ${n.age < 3 ? 'maintenant' : 'il y a ' + Math.round(n.age) + ' s'}`, nx + 54, ny + 9);
    ctx.fillStyle = '#111'; ctx.font = 'bold 14px system-ui'; lines.forEach((l, i) => ctx.fillText(l, nx + 54, ny + 25 + i * 18));
    ctx.restore(); ctx.globalAlpha = 1; ny += nh + 6;
  }
  ctx.restore();
  if (ex.on) { // viseur + où l'on est, pour signaler un défaut
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W / 2 - 12, Hs / 2); ctx.lineTo(W / 2 + 12, Hs / 2); ctx.moveTo(W / 2, Hs / 2 - 12); ctx.lineTo(W / 2, Hs / 2 + 12); ctx.stroke();
    const [gW, gN, gKX, gKY] = M.geo, lat = gN - ex.y / gKY, lon = gW + ex.x / gKX, b = blds.find(b => ex.x > b.x0 && ex.x < b.x1 && ex.y > b.y0 && ex.y < b.y1 && inPoly(ex.x, ex.y, b.p));
    const hov = [...places, ...stops, ...tables, ...(VELO ? [VELO] : [])].find(p => { const [sx, sy] = places.includes(p) ? lift(p.x, p.y, 10) : toS(p.x, p.y); return Math.hypot(sx - innerWidth / 2, sy - innerHeight / 2) < 12; });
    const info = `${hov ? `📍 ${hov.n}${hov.a ? ', ' + hov.a : ''} · ` : ''}${underCross() ? '🚗 Entrée : monter dans ce véhicule · ' : '⏎ Entrée : y aller · '}🔎 ${lat.toFixed(5)}, ${lon.toFixed(5)} · ${currentStreet(ex.x, ex.y) || 'pas de rue proche'}${b ? ` · bâtiment ${Math.round(b.h)} m${b.mesh ? '' : ' (toit plat, pas de données 3D)'}` : ''}`;
    const inf = TOUCH ? `${hov ? `📍 ${hov.n}${hov.a ? ', ' + hov.a : ''}` : currentStreet(ex.x, ex.y) || ''}` : info; // téléphone : l'essentiel, centré
    ctx.font = 'bold 14px system-ui'; const w = ctx.measureText(inf).width + 24, x = TOUCH ? (W - w) / 2 : 12; if (inf) { box(x, Hs - 44, w, 30); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(inf, x + 12, Hs - 29); }
  } else if (streetName) { ctx.font = 'bold 14px system-ui'; const w = ctx.measureText(streetName).width + 24, x = TOUCH ? (W - w) / 2 : 12; box(x, Hs - 44, w, 30); ctx.fillStyle = '#fff'; ctx.fillText(streetName, x + 12, Hs - 36); }
  if (PORT) minimap(W - 132, Hs - 480, 120, tg); else if (TOUCH) minimap(W - 152, 40, 140, tg); else minimap(W - 182, Hs - 182, 170, tg);
  ctx.font = '11px system-ui'; ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.textAlign = 'right';
  ctx.fillText('Carte © OpenStreetMap · Cartoriviera · swisstopo · icônes Maki' + (TOUCH ? '' : ' · H aide · N son' + (sound.muted ? ' (coupé)' : '')), W - 12, 12); ctx.textAlign = 'left';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (showMap) bigMap(tg);
  if (showHelp) help();
  const nv = document.getElementById('nouv'); if (nv) nv.style.display = showHelp ? 'none' : '';
  if (tc) tc.style.display = showHelp ? 'none' : '', tc.dataset.ex = ex.on ? 1 : '';
  if (paused && !showHelp) { box(W / 2 - 80, Hs / 2 - 25, 160, 50); ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center'; ctx.fillText('Pause', W / 2, Hs / 2 - 12); ctx.textAlign = 'left'; }
}
function box(x, y, w, h) { ctx.fillStyle = 'rgba(18,20,26,0.78)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); }
function minimap(x, y, s, tg) {
  const R = 180; // mètres de chaque côté
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, s, s, 10); ctx.clip();
  ctx.fillStyle = '#3a3c40'; ctx.fillRect(x, y, s, s);
  const k = s / (2 * R);
  ctx.drawImage(mapC, x + s / 2 - player.x * k, y + s / 2 - player.y * k, GW * k, GH * k);
  for (const p of places) {
    const bx = x + s / 2 + (p.x - player.x) * k, by = y + s / 2 + (p.y - player.y) * k;
    if (Math.hypot(p.x - player.x, p.y - player.y) < 110) drawBlip(p, bx, by, 10);
  }
  if (tg && !hard) {
    const tx = clamp(x + s / 2 + (tg.tx - player.x) * k, x + 6, x + s - 6), ty = clamp(y + s / 2 + (tg.ty - player.y) * k, y + 6, y + s - 6);
    ctx.fillStyle = mission.stage ? '#38d16a' : '#ffd23a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(tx, ty, 5, 0, 7); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, 4, 0, 7); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y, s, s, 10); ctx.stroke();
}
// noms de rues pour la grande carte : le plus long tronçon de chaque rue
const streetLabels = new Map();
for (const r of M.roads) if (r.n) for (let i = 1; i < r.p.length; i++) {
  const [ax, ay] = xy(r.p[i - 1]), [bx, by] = xy(r.p[i]), l = Math.hypot(bx - ax, by - ay);
  let a = Math.atan2(by - ay, bx - ax); if (Math.abs(a) > Math.PI / 2) a += Math.PI;
  if (l > 25 && (!streetLabels.has(r.n) || streetLabels.get(r.n).l < l) && ax > 0 && ay > 0 && ax < GW && ay < GH) streetLabels.set(r.n, { x: (ax + bx) / 2, y: (ay + by) / 2, a, l });
}
function bigMap(tg) {
  const W = innerWidth, H = innerHeight, k = Math.min(W, H) * 0.9 / Math.max(GW, GH), ox = (W - GW * k) / 2, oy = (H - GH * k) / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(mapC, ox, oy, GW * k, GH * k);
  ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, GW * k, GH * k); ctx.clip();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(31,111,184,0.75)'; ctx.beginPath();
  for (const l of M.busLines) for (const [[ax, ay], [bx, by]] of l.segs) { ctx.moveTo(ox + ax * k, oy + ay * k); ctx.lineTo(ox + bx * k, oy + by * k); }
  ctx.stroke(); ctx.restore();
  for (const p of stops) drawBlip(p, ox + p.x * k, oy + p.y * k, 12);
  ctx.font = `bold ${Math.max(9, 10 * k * 1.3)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [n, l] of streetLabels) {
    ctx.save(); ctx.translate(ox + l.x * k, oy + l.y * k); ctx.rotate(l.a);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.strokeText(n, 0, 0); ctx.fillStyle = '#222'; ctx.fillText(n, 0, 0);
    ctx.restore();
  }
  if (tg && !hard) { ctx.font = '22px system-ui'; ctx.fillText('⭐', ox + tg.tx * k, oy + tg.ty * k); }
  ctx.fillStyle = '#ff3b30'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ox + player.x * k, oy + player.y * k, 6, 0, 7); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
}
// ---------- trains en temps réel : départs de la gare de Vevey (transport.opendata.ch), sinon horaire type ----------
const railG = (() => { // graphe des voies : sommets = points des voies (partagés aux aiguillages)
  const adj = new Map(), K = p => p[0] + ',' + p[1], add = (a, b, d) => (adj.get(a) || adj.set(a, []).get(a)).push([b, d]);
  for (const l of [...M.rails, ...(M.railBridges || [])]) for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); add(K(l[i - 1]), K(l[i]), d); add(K(l[i]), K(l[i - 1]), d); }
  return adj;
})();
function railPath(a, b) { // plus court chemin entre deux sommets « x,y » → liste de points
  const dist = new Map([[a, 0]]), prev = new Map(), q = [a];
  while (q.length) { let bi = 0; for (let i = 1; i < q.length; i++) if (dist.get(q[i]) < dist.get(q[bi])) bi = i; const u = q.splice(bi, 1)[0]; if (u === b) break;
    for (const [v, d] of railG.get(u) || []) if (dist.get(u) + d < (dist.get(v) ?? 1e12)) { if (!dist.has(v)) q.push(v); dist.set(v, dist.get(u) + d); prev.set(v, u); } }
  if (!dist.has(b)) return null;
  const out = []; for (let u = b; u; u = prev.get(u)) out.unshift(u.split(',').map(Number)); return out;
}
const nearRail = (x, y) => { let best = null, bd = 1e9; for (const k of railG.keys()) { const [a, b] = k.split(',').map(Number), d = Math.hypot(a - x, b - y); if (d < bd) { bd = d; best = k; } } return best; };
// ponytail: extrémités des lignes relevées à la main sur la carte de la commune (18/12/2026) ; à refaire si BBOX change
const GARE = nearRail(...(([W, N, KX, KY]) => [(6.843447 - W) * KX, (N - 46.463004) * KY])(M.geo));
const RAIL_END = { ouest: nearRail(-2683, 687), est: nearRail(2707, 3146), vignes: nearRail(-340, 980), blonay: nearRail(2446, 1152), mvr: nearRail(800, 1664) };
const mkRoute = pts => { if (!pts) return null; const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, c }; };
const join = (a, b) => a && b && [...a, ...b.slice(1)];
const ROUTES = {
  ouest: { r: mkRoute(join(railPath(RAIL_END.est, GARE), railPath(GARE, RAIL_END.ouest))), stop: 1 },
  est: { r: mkRoute(join(railPath(RAIL_END.ouest, GARE), railPath(GARE, RAIL_END.est))), stop: 1 },
  vignes: { r: mkRoute(railPath(GARE, RAIL_END.vignes)), stop: 0 },
  blonay: { r: mkRoute(railPath(RAIL_END.mvr, RAIL_END.blonay)), stop: 0 },
};
for (const k in ROUTES) { const R = ROUTES[k]; if (!R.r) { delete ROUTES[k]; continue; } // distance de l'arrêt en gare le long du trajet
  R.sGare = R.stop ? R.r.c[R.r.pts.findIndex(p => p[0] + ',' + p[1] === GARE)] : 0; }
const dirOf = (next, cat) => /Vignerons|Blonay|Pléiades/.test(next) ? 'blonay' : /Chexbres/.test(next) ? 'vignes' : /Montreux|Tour-de-Peilz|Clarens|Villeneuve|Burier/.test(next) ? 'est' : 'ouest';
const trainLen = (cat, dir) => dir === 'blonay' ? 30 : dir === 'vignes' ? 50 : cat === 'IR' || cat === 'IC' ? 200 : cat === 'RE' ? 150 : 75;
let departs = [], trainsLive = false;
async function chargerTrains() {
  try {
    const r = await fetch('https://transport.opendata.ch/v1/stationboard?station=Vevey&limit=40'), d = await r.json(), now = Date.now();
    const neu = d.stationboard.map(e => { const next = e.passList[1]?.station?.name || ''; return { cat: e.category, n: e.category + ' ' + e.number, to: e.to, next,
      dir: dirOf(next), t: (e.stop.departureTimestamp + (e.stop.delay || 0) * 60) * 1000, delay: e.stop.delay || 0 }; });
    departs = [...departs.filter(x => x.t > now - 300000 && !neu.some(y => y.n === x.n && y.to === x.to && Math.abs(y.t - x.t) < 900000)), ...neu]; trainsLive = true;
  } catch { if (!trainsLive) horaireType(); }
}
function horaireType() { // sans réseau : la cadence de la gare (relevée le 18/12/2026) répétée chaque heure
  const h = new Date(); h.setMinutes(0, 0, 0);
  const T = [[33, 'R 7', 'Palézieux', 'vignes'], [35, 'R 35', 'Blonay', 'blonay'], [36, 'R 3', 'Vallorbe', 'ouest'], [39, 'R 1', 'Grandson', 'ouest'], [45, 'RE 33', 'Annemasse', 'ouest'],
    [46, 'RE 33', 'Martigny', 'est'], [49, 'R 2', 'Bex', 'est'], [56, 'IR 90', 'Genève-Aéroport', 'ouest'], [3, 'IR 90', 'Brig', 'est'], [3, 'R 4', 'Vallorbe', 'ouest'],
    [5, 'R 35', 'Les Pléiades', 'blonay'], [10, 'R 2', 'Grandson', 'ouest'], [14, 'RE 33', 'Annemasse', 'ouest'], [16, 'RE 33', 'St-Maurice', 'est'], [19, 'R 1', 'Bex', 'est']];
  departs = []; for (let k = -1; k < 3; k++) for (const [m, n, to, dir] of T) departs.push({ cat: n.split(' ')[0], n, to, dir, t: h.getTime() + (k * 60 + m) * 60000, delay: 0 });
}
chargerTrains(); setInterval(chargerTrains, 60000);
const fT = dt => dt < 10 ? 1.1 * dt * dt : 110 + 22 * (dt - 10); // 22 m/s (80 km/h), freinage et démarrage sur 110 m
function trainsVisibles() {
  const now = Date.now(), out = [];
  for (const d of departs) { const R = ROUTES[d.dir]; if (!R) continue;
    const dt = (now - d.t) / 1000, dwell = R.stop ? 45 : 90; let s;
    if (dt >= 0) s = R.sGare + fT(dt); else if (dt > -dwell) s = R.sGare; else if (R.stop) s = R.sGare - fT(-dt - dwell); else continue;
    const len = trainLen(d.cat, d.dir); if (s < 0 || s - len > R.r.c.at(-1)) continue;
    out.push({ d, R, s, len, quai: dt < 0 && dt > -dwell });
  }
  return out;
}
function railAt(R, s) { // point et direction à la distance s le long du trajet
  const c = R.r.c, p = R.r.pts; s = clamp(s, 0, c.at(-1)); let i = 1; while (i < c.length - 1 && c[i] < s) i++;
  const t = (s - c[i - 1]) / ((c[i] - c[i - 1]) || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0])];
}
function drawTrains(x0, x1, y0, y1) {
  const vis = []; 
  for (const tr of trainsVisibles()) {
    const car = tr.d.dir === 'blonay' ? 15 : 25, nb = Math.round(tr.len / car), mvr = tr.d.dir === 'blonay';
    for (let i = 0; i < nb; i++) {
      const [x, y, a] = railAt(tr.R, tr.s - i * car - car / 2); if (x < x0 - 30 || x > x1 + 30 || y < y0 - 30 || y > y1 + 30) continue;
      if (i === 0) vis.push([tr, x, y]);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-car / 2 + 0.6, -1.4 + 0.8, car - 0.8, 2.9);
      ctx.fillStyle = mvr ? '#f2f2ee' : '#ecebe6'; ctx.fillRect(-car / 2 + 0.4, -1.45, car - 0.8, 2.9);
      ctx.fillStyle = mvr ? '#2f6fb5' : '#d8232a'; ctx.fillRect(-car / 2 + 0.4, -1.45, car - 0.8, 0.35); ctx.fillRect(-car / 2 + 0.4, 1.1, car - 0.8, 0.35);
      ctx.fillStyle = '#b9bcc0'; ctx.fillRect(-car / 2 + 1.5, -0.8, car - 3, 1.6); // toit
      if (i === 0 || i === nb - 1) { ctx.fillStyle = mvr ? '#2f6fb5' : '#d8232a'; const f = i === 0 ? car / 2 - 2.6 : -car / 2 + 0.4; ctx.fillRect(f, -1.45, 2.2, 2.9); ctx.fillStyle = '#1e2a36'; ctx.fillRect(i === 0 ? car / 2 - 0.9 : -car / 2 + 0.5, -1.1, 0.45, 2.2); }
      ctx.restore();
    }
  }
  return vis;
}
// ---------- nuit : un quart du temps (cycle de 6 min), lampadaires, phares, vitrines ----------
let dayT = 0;
const nightK = () => { const ph = (dayT % 360) / 360; return clamp(Math.min((ph - 0.7) / 0.05, (1 - ph) / 0.05), 0, 1); };
const lamps = [];
for (const r of carRoads) { let acc = 12, side = 1; for (let i = 1; i < r.p.length; i++) {
  const [ax, ay] = PTS[r.p[i - 1]], [bx, by] = PTS[r.p[i]], l = Math.hypot(bx - ax, by - ay) || 1;
  for (; acc < l; acc += 40, side = -side) { const t = acc / l, o = (r.w / 2 + 0.8) * side; lamps.push([ax + (bx - ax) * t - (by - ay) / l * o, ay + (by - ay) * t + (bx - ax) / l * o]); }
  acc -= l; } }
const sprite = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
const glow = sprite(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.4, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const warm = sprite(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,200,120,0.9)'); r.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const cone = sprite(128, 64, g => { const r = g.createLinearGradient(0, 0, 128, 0); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, 26); g.lineTo(128, 0); g.lineTo(128, 64); g.lineTo(0, 38); g.fill(); });
const nCv = document.createElement('canvas'), nx = nCv.getContext('2d');
function night(cx, cy, x0, x1, y0, y1, P, H, vis) {
  const k = nightK(); if (!k) return;
  if (nCv.width !== cv.width || nCv.height !== cv.height) { nCv.width = cv.width; nCv.height = cv.height; }
  const m = ctx.getTransform(), inV = (x, y, e = 0) => x > x0 - e && x < x1 + e && y > y0 - e && y < y1 + e;
  nx.setTransform(1, 0, 0, 1, 0, 0); nx.globalCompositeOperation = 'source-over'; nx.clearRect(0, 0, nCv.width, nCv.height);
  nx.fillStyle = `rgba(6,10,32,${0.78 * k})`; nx.fillRect(0, 0, nCv.width, nCv.height);
  nx.setTransform(m); nx.globalCompositeOperation = 'destination-out';
  const lights = [];
  for (const [x, y] of lamps) if (inV(x, y)) lights.push(() => nx.drawImage(glow, x - 7, y - 7, 14, 14));
  for (const p of places) if (inV(p.x, p.y)) lights.push(() => nx.drawImage(glow, p.tx - 4, p.ty - 4, 8, 8));
  lights.push(() => nx.drawImage(glow, player.x - 5, player.y - 5, 10, 10));
  for (const v of vehicles) if (v.type !== 'boat' && inV(v.x, v.y, 20)) lights.push(() => {
    nx.save(); nx.translate(v.x, v.y); nx.rotate(v.a); const L = v.l / 2, s = v.type === 'bike' ? 0.45 : 1;
    nx.drawImage(cone, L, -4 * s, 16 * s, 8 * s); nx.restore(); });
  for (const f of lights) f();
  nx.globalCompositeOperation = 'source-over'; nx.globalAlpha = 0.3 * k; // teinte chaude des lampadaires, au sol seulement
  for (const [x, y] of lamps) if (inV(x, y)) nx.drawImage(warm, x - 6, y - 6, 12, 12);
  nx.globalAlpha = 1; nx.fillStyle = `rgba(6,10,32,${0.78 * k})`; // toits et feuillages restent dans le noir : la lumière n'éclaire que ce qui est dessous
  nx.beginPath(); // tous les polygones dans le même sens, pour que l'union « nonzero » n'ait pas de trous
  const poly = q => { let a = 0; for (let i = 0; i < q.length; i++) { const u = q[i], w = q[(i + 1) % q.length]; a += u[0] * w[1] - w[0] * u[1]; } if (a < 0) q = q.reverse(); nx.moveTo(...q[0]); for (const r of q) nx.lineTo(...r); nx.closePath(); };
  for (const b of vis) { const top = b.p.map(([x, y]) => P(x, y, b.h)); for (let i = 0; i < b.p.length; i++) { const j = (i + 1) % b.p.length; poly([b.p[i], b.p[j], top[j], top[i]]); }
    poly([...top]); if (b.mesh) for (const pn of b.mesh.pans) poly(pn.pts.map(([x, y, z]) => P(x, y, z))); }
  for (const [x, y, r] of M.trees) { if (!inV(x, y)) continue; const kk = H / (H - (4 + r * 1.3)), tx = cx + (x - cx) * kk, ty = cy + (y - cy) * kk; nx.moveTo(tx + r * kk, ty); nx.arc(tx, ty, r * kk, 0, 7); }
  // effacer puis remettre le noir à son niveau exact : sinon le noir s'ajoute au noir partout, sauf sous les lumières (qui se voyaient à travers)
  const dark = nx.fillStyle, refill = f => { nx.globalCompositeOperation = 'destination-out'; nx.fillStyle = nx.strokeStyle = '#000'; f();
    nx.globalCompositeOperation = 'source-over'; nx.fillStyle = nx.strokeStyle = dark; f(); };
  refill(() => nx.fill('nonzero'));
  refill(() => { nx.lineWidth = 8; nx.lineCap = 'butt'; nx.stroke(railBridges); for (const b of railPonts) if (inV(b.x0, b.y0, 60)) nx.fill(b.path); }); // sous les ponts du train
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(nCv, 0, 0); ctx.setTransform(m);
}
// ---------- menu (H ou Échap) : lignes à cocher, flèches + Entrée ou souris ----------
const ACCUEIL = [
  { id: 'jouer', t: () => (started ? '▶  Reprendre la partie' : '▶  Jouer') },
  { id: 'explore', t: () => '🔎  Explorer la ville librement' },
  { id: 'reglages', t: () => '⚙  Réglages' },
  ...(window.PUBLIC ? [] : [{ id: 'journal', t: () => '📰  Nouveautés à essayer' }]), // version publique : pas de relecture
  { id: 'avis', t: () => '💬  Commenter le jeu, signaler un bug' },
];
const MAIN_MENU = [
  { id: 'son', t: () => 'Son', on: () => opts.son },
  { id: 'pas', t: () => 'Bruits de pas', on: () => opts.pas },
  { id: 'bulles', t: () => 'Les passants parlent de l\'actu de Vevey', on: () => opts.bulles },
  { id: 'difficile', t: () => 'Mode difficile (pas de flèche, à toi de trouver l\'adresse)', on: () => opts.difficile },
  { id: 'zoomVitesse', t: () => 'La caméra recule avec la vitesse', on: () => opts.zoomVitesse },
  { id: 'relief', t: () => 'Ombrage du relief', on: () => opts.relief },
  { id: 'nuit', t: () => 'La nuit tombe de temps en temps', on: () => opts.nuit },
  ...(TOUCH ? [] : [{ id: 'commandes', t: () => (showKeys ? 'Cacher les commandes' : 'Voir les commandes') }]),
  { id: 'retour', t: () => '← Retour' },
];
let sel = 0, started = false, showKeys = false, menuRows = [], page = 0;
const L = () => page === 1 ? JOURNAL : page === 2 ? MAIN_MENU : ACCUEIL;
// journal des modifications : chaque ligne place le joueur là où on peut voir la nouveauté
const tpFoot = (x, y) => { if (mission?.match) mission = mission.prev || null; if (player.inV) player.inV = null; const s = nearest(x, y, walkable, 40) || [x, y]; player.x = s[0]; player.y = s[1]; cam.x = s[0]; cam.y = s[1]; ex.on = false; };
const tpExplore = (x, y, z) => { if (mission?.match) mission = mission.prev || null; ex.on = true; Object.assign(ex, { x, y, z }); };
const JOURNAL = [
  ['18/12', 'Garage : couleur et motifs de ta voiture ou ton vélo', () => { const g = places.find(p => p.k === 'fuel' && p.curb); const c = vehicles.find(v => v.type === 'car' && !v.ai); if (g && c) { c.x = g.tx; c.y = g.ty; c.vx = c.vy = 0; tpFoot(g.tx, g.ty); player.x = c.x; player.y = c.y; toggleVehicle(); } }],
  ['18/12', 'Joystick : le véhicule va où tu pousses (téléphone)', () => banner('Sur téléphone, pousse le joystick dans la direction voulue : la voiture tourne et y va toute seule.', 'Vélocité')],
  ['18/12', 'Filets de courant sur la Veveyse, sous les ponts', () => { const q = (M.streams || []).filter(r => r.w === 7).flatMap(r => r.p).filter(([x, y]) => x > 0 && x < GW && y > 0 && y < GH).sort((a, b) => b[1] - a[1])[25]; if (q) tpExplore(q[0], q[1], 9); }],
  ['18/12', 'Petits bâtiments sous les arbres (Jardin Doret)', () => tpExplore(...geoXY(46.4617, 6.8362), 7)],
  ['18/12', 'Bulles des passager·ères au-dessus de la voiture', () => { mission = null; newTaxi(); }],
  ['18/12', 'Points de collecte devant l\'entrée (Gingembre Café, Coop Simplon)', () => { const g = places.find(p => /Gingembre/.test(p.n)); if (g) tpFoot(g.tx, g.ty + 15); }],
  ['18/12', 'Version téléphone : joystick et boutons', () => { banner('Joystick à gauche, boutons à droite, ☰ pour le menu. En exploration : glisse et pince.', 'Vélocité'); }],
  ['18/12', 'Effets d\'eau sur le lac et la Veveyse', () => tpExplore(...geoXY(46.4588, 6.8418), 4)],
  ['18/12', 'Nouveau point de départ', () => tpFoot(M.start[0], M.start[1])],
  ['18/12', 'Bois et jardins (coteau des Bosquets, Nestlé)', () => tpExplore(...geoXY(46.4655, 6.8475), 3)],
  ['18/12', 'Ponts du train au-dessus des routes (Gilamont)', () => { const b = railPonts.sort((a, c) => Math.hypot(a.x0 - 800, a.y0 - 1700) - Math.hypot(c.x0 - 800, c.y0 - 1700))[0]; if (b) tpExplore((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 7); }],
  ['18/12', 'Passages sous les immeubles', () => { const r = M.roads.find(r => r.tu && r.car) || M.roads.find(r => r.tu); if (r) tpFoot(...xy(r.p[0])); }],
  ['18/12', 'Porches dessinés dans les façades', () => { const r = M.roads.find(r => r.tu && r.car) || M.roads.find(r => r.tu); if (r) { const [x, y] = xy(r.p[0]); tpExplore(x - 30, y + 25, 11); } }],
  ['18/12', 'Phares et lampadaires cachés par les arbres et les ponts (nuit)', () => { opts.nuit = true; saveOpts(); dayT = 300; tpExplore(261, 1926, 9); }],
  ['18/12', 'Jardins des villas vus du ciel (orthophoto swisstopo)', () => tpExplore(1750, 900, 3.5)],
  ['18/12', 'Nouvelle Place du Marché (plan VWA) et travaux autour', () => { if (MARCHE) { const [x, y] = MARCHE.at(0, 0); tpExplore(x, y, 4.5); } }],
  ['18/12', 'Ping-pong : on t\'appelle, approche-toi', () => { const t = tables.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (t) tpFoot(t.x + 12, t.y); }],
  ['18/12', 'Plats selon le resto (plus de fondue chez l\'Indien)', () => { mission = null; newMission(); }],
  ['18/12', 'Nestlé : le sachet mystérieux', () => { mission = null; special('nestle'); }],
  ['18/12', 'Œuvres d\'art entre musées', () => { mission = null; special('art'); }],
  ['18/12', 'Matériel de scène vers un théâtre', () => { mission = null; special('scene'); }],
  ['18/12', 'Fleurs au cimetière', () => { mission = null; special('fleurs'); }],
  ['18/12', 'Pause chez Vélocité', () => { mission = null; pauseAt = deliveries - 3; newMission(); }],
  ['18/12', 'Voiture volée : le conducteur tombe', () => { const c = vehicles.filter(v => v.ai && v.type === 'car').sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (c) { tpFoot(c.x, c.y); player.x = c.x; player.y = c.y; toggleVehicle(); } }],
  ['18/12', 'Exploration : nom et adresse sous le viseur', () => tpExplore(player.x, player.y, 6)],
  ['18/12', 'Trains en temps réel (départs de la gare)', () => { const [x, y] = GARE.split(',').map(Number); tpFoot(x, y); banner(`Gare de Vevey : ${trainsLive ? 'horaires en direct' : 'pas de réseau, horaire type'}. Les trains passent avec leur ligne et leur destination.`, 'Vélocité'); }],
  ['18/12', 'Eau de la Veveyse', () => { const w = (M.water || []).sort((a, b) => b.p.length - a.p.length)[0]; if (w) { const q = w.p[w.p.length >> 1]; tpExplore(q[0], q[1], 4); } else banner('Pas encore de données d\'eau'); }],
  ['18/12', 'Téléportation depuis l\'exploration (Entrée)', () => { tpExplore(player.x, player.y, 6); banner('Vise une voiture avec le viseur et appuie sur Entrée pour monter dedans.', 'Vélocité'); }],
  ['18/12', 'Génio Délices : « Salut, salut ! »', () => { const g = peds.find(p => p.fixed); if (g) tpFoot(g.x + 14, g.y); }],
  ['18/12', 'Actualité de Vevey dans les bulles', () => { const p = peds.filter(p => !p.fixed && !p.hail).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (p) say(p, newsLine(), 6); }],
  ['18/12', 'Toute la ville de Vevey', () => tpExplore(GW / 2, GH / 2, 0.9)],
  ['18/12', 'Ping-pong : défi à la table', () => { mission = null; newPong(true); }],
  ['18/12', 'Missions taxi', () => { mission = null; newTaxi(); }],
  ['18/12', 'Mode nuit', () => { opts.nuit = true; saveOpts(); dayT = 300; }],
  ['18/12', 'Notifications façon téléphone', () => banner('Ceci est une notification de test. Les missions arrivent comme ça.', 'Vélocité')],
  ['18/12', 'Rues piétonnes sous les routes', () => { const r = carRoads.find(r => r.pz); if (r) { const [x, y] = xy(r.p[0]); tpExplore(x, y, 7); } }],
  ['18/12', 'Cheminées moins nombreuses et orientées', () => tpExplore(player.x, player.y, 9)],
  ['18/12', 'Vélo : cercle jaune, sans contour', () => { const b = vehicles.filter(v => v.type === 'bike' && !v.ai).sort((a, c) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(c.x - player.x, c.y - player.y))[0]; if (b) { tpFoot(b.x, b.y); player.x = b.x; player.y = b.y; toggleVehicle(); } }],
  ['17/12', 'Missions absurdes : « ne renverse pas »', () => { mission = null; newMission('renverse'); }],
  ['17/12', 'Voitures redessinées par modèles', () => { const c = vehicles.find(v => v.type === 'car' && !v.ai && Math.hypot(v.x - player.x, v.y - player.y) < 300) || vehicles.find(v => v.type === 'car'); tpExplore(c.x, c.y, 14); }],
].map(([d, t, go], i) => ({ id: 'j' + i, t: () => `${d} · ${t}`, go }));
JOURNAL.push({ id: 'retour', t: () => '← Retour au menu' });
// lien direct depuis la page de relecture : …/#nouveaute=<slug du titre>
const slug = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
{ const h = decodeURIComponent(location.hash).match(/nouveaute=([\w-]+)/); const j = h && JOURNAL.find(j => j.go && slug(j.t().replace(/^\S+ · /, '')) === h[1]);
  if (j) setTimeout(() => menuAct(j.id), 300); }
const AVIS_URL = 'https://claude.ai/artifact/M85WYWTJsR3xt4Xyn59c3x#avis';
// panneau latéral des nouveautés : reste ouvert une fois une nouveauté choisie, on passe à la suivante d'un clic
// retours de relecture tapés dans le panneau (version locale seulement) : localStorage rr-revue {slug: {v: ok|no, txt}}
const revue = r => { try { if (r) localStorage.setItem('rr-revue', JSON.stringify(r)); return JSON.parse(localStorage.getItem('rr-revue') || '{}'); } catch { return r || {}; } };
function sidePanel(cur, fold) {
  let d = document.getElementById('nouv');
  if (!d) { d = document.createElement('div'); d.id = 'nouv'; document.body.appendChild(d); if (TOUCH) d.dataset.f = 1; // téléphone : replié en barre « ‹ nouveauté › » en bas, entre joystick et boutons
    d.style.cssText = (TOUCH ? 'left:50%;transform:translateX(-50%);bottom:calc(56px + env(safe-area-inset-bottom));width:min(380px,52vw);max-height:calc(100% - 120px);font:13px system-ui;'
      : 'right:8px;top:60px;width:270px;max-height:calc(100% - 120px);font:12px system-ui;') + 'position:fixed;overflow:auto;background:rgba(10,10,14,.85);color:#eee;border:1px solid #444;border-radius:8px;padding:6px;z-index:5;user-select:none;-webkit-user-select:none';
    d.addEventListener('pointerdown', e => { if (!/TEXTAREA|BUTTON/.test(e.target.tagName)) e.preventDefault(); e.stopPropagation(); });
    d.addEventListener('keydown', e => e.stopPropagation()); d.addEventListener('keyup', e => e.stopPropagation()); }
  if (fold != null) { if (fold) d.dataset.f = 1; else delete d.dataset.f; }
  const js = JOURNAL.filter(j => j.go), i = js.findIndex(j => j.id === cur), cj = js[i];
  const nav = `<div style="display:flex;align-items:center;gap:6px"><span data-n="-1" style="padding:4px 10px;font-size:18px;cursor:pointer">‹</span><span data-r style="flex:1;text-align:center;color:#ffd23a;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cj ? cj.t() : '📰 Nouveautés'}</span><span data-n="1" style="padding:4px 10px;font-size:18px;cursor:pointer">›</span><span data-x style="padding:4px 6px;cursor:pointer">✕</span></div>`;
  const R = revue(), key = j => slug(j.t().replace(/^\S+ · /, '')), mark = j => ({ ok: ' ✅', no: ' ✏️' })[R[key(j)]?.v] || '';
  const avis = cj ? (r => `<div style="padding:6px;border-top:1px solid #444;margin-top:4px"><div style="display:flex;gap:6px"><button data-v="ok" style="flex:1;padding:6px;border-radius:6px;border:0;cursor:pointer;background:${r.v === 'ok' ? '#38d16a' : '#333'};color:${r.v === 'ok' ? '#111' : '#eee'}">✓ C'est bon</button><button data-v="no" style="flex:1;padding:6px;border-radius:6px;border:0;cursor:pointer;background:${r.v === 'no' ? '#ff6a55' : '#333'};color:${r.v === 'no' ? '#111' : '#eee'}">✎ À revoir</button></div>
    <textarea data-txt placeholder="Ce qu'il faudrait changer…" style="width:100%;box-sizing:border-box;margin-top:6px;min-height:52px;background:#1b1d20;color:#eee;border:1px solid #555;border-radius:6px;font:13px system-ui;padding:6px">${(r.txt || '').replace(/</g, '&lt;')}</textarea>
    <button data-copy style="width:100%;margin-top:4px;padding:6px;border-radius:6px;border:0;background:#ffd23a;color:#111;cursor:pointer">📋 Copier tous mes retours</button></div>`)(R[key(cj)] || {}) : '';
  d.innerHTML = nav + avis + (d.dataset.f ? '' : js.map(j => `<div data-j="${j.id}" style="padding:${TOUCH ? 8 : 5}px 6px;border-radius:5px;cursor:pointer;${j.id === cur ? 'background:rgba(255,210,58,.25);color:#ffd23a' : ''}">${j.t()}${mark(j)}</div>`).join(''));
  const ta = d.querySelector('[data-txt]'); if (ta) ta.oninput = () => { const r = revue(); (r[key(cj)] ||= {}).txt = ta.value; revue(r); };
  const go = j => { sidePanel(j.id, TOUCH ? 1 : null); j.go(); };
  d.onclick = e => { const t = e.target.closest('[data-j],[data-x],[data-r],[data-n],[data-v],[data-copy]'); if (!t) return; if (t.dataset.x != null) return d.remove();
    if (t.dataset.v) { const r = revue(), o = (r[key(cj)] ||= {}); o.v = o.v === t.dataset.v ? null : t.dataset.v; revue(r); return sidePanel(cur); }
    if (t.dataset.copy != null) { const r = revue(); const txt = js.map(j => { const o = r[key(j)]; return o && (o.v || o.txt) ? `- ${j.t()} : ${o.v === 'ok' ? 'bon' : o.v === 'no' ? 'à revoir' : ''}${o.txt ? ' — ' + o.txt : ''}` : ''; }).filter(Boolean).join('\n');
      navigator.clipboard?.writeText('Riviera Rodéo, mes retours :\n' + txt).then(() => { t.textContent = '✓ Copié, colle-le à Claude'; }, () => { t.textContent = 'Copie refusée'; }); return; }
    if (t.dataset.r != null) return sidePanel(cur, !d.dataset.f);
    if (t.dataset.n) return go(js[(i + +t.dataset.n + js.length) % js.length]);
    go(JOURNAL.find(j => j.id === t.dataset.j)); };
}
sound.muted = !opts.son;
function menuAct(id) {
  if (id === 'journal' && TOUCH) { showHelp = false; started = true; page = 0; return sidePanel(null, 0); } // téléphone : liste qui défile
  if (id === 'journal') { page = 1; sel = 0; return; }
  if (id === 'reglages') { page = 2; sel = 0; return; }
  if (id === 'avis') { const a = document.createElement('a'); a.href = AVIS_URL; a.target = '_blank'; a.rel = 'noopener'; a.click(); return; }
  if (id === 'retour') { page = 0; sel = 0; return; }
  if (id[0] === 'j' && id.length < 4) { const j = JOURNAL.find(j => j.id === id); page = 0; showHelp = false; started = true; if (!window.PUBLIC) sidePanel(j.id); return j.go(); }
  if (id === 'jouer') { showHelp = false; started = true; return; }
  if (id === 'explore') {
    ex.on = showHelp ? true : !ex.on; Object.assign(ex, { x: cam.x, y: cam.y, z: Math.min(cam.z, 6) }); showHelp = false; started = true; page = 0;
    return banner(ex.on ? (TOUCH ? 'Exploration : glisse pour bouger, pince pour zoomer' : 'Exploration : flèches ou souris pour bouger, molette pour zoomer, C pour revenir') : 'Retour au jeu');
  }
  if (id === 'commandes') { showKeys = !showKeys; return; }
  opts[id] = !opts[id]; saveOpts();
  if (id === 'son' && sound.muted === opts.son) sound.toggle();
  if (id === 'difficile') { hard = opts.difficile; if (!showHelp) banner(hard ? 'Mode difficile : trouve les adresses toi-même' : 'Mode normal : la flèche te guide'); }
}
function menuKey(code) {
  if (['ArrowUp', 'KeyW'].includes(code)) sel = (sel + L().length - 1) % L().length;
  else if (['ArrowDown', 'KeyS'].includes(code)) sel = (sel + 1) % L().length;
  else if (['Enter', 'Space', 'KeyE', 'ArrowLeft', 'ArrowRight'].includes(code)) { menuAct(L()[sel].id); sound.pickup(); }
  else if (['Escape', 'KeyH'].includes(code)) { if (page) { page = 0; sel = 0; } else { showHelp = false; started = true; } }
}
function menuClick(x, y) { const r = menuRows.find(r => y > r.y0 && y < r.y1 && x > r.x0 && x < r.x1); if (r) { sel = r.i; menuAct(L()[r.i].id); } }
const INTRO = ['Bienvenue à Vevey ! Tu es coursier·ère chez Vélocité.', 'Livre plats, fleurs, œuvres d\'art et sachets mystérieux', 'dans la vraie ville. Emprunte une voiture, un vélo, un bateau…', 'ou promène-toi librement et découvre les commerces.'];
function help() {
  const W = innerWidth, H = innerHeight, bw = 520, rh = 34, top = page ? 100 : 100 + INTRO.length * 19 + 10;
  const bh = top + L().length * rh + (showKeys && page === 2 ? 230 : 0) + 20, sc = Math.min(1, (W - 16) / bw, (H - 16) / bh);
  const X = (W - bw * sc) / 2, Y = Math.max(8, (H - bh * sc) / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(X, Y); ctx.scale(sc, sc);
  box(0, 0, bw, bh);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23a'; ctx.font = 'italic 900 34px system-ui'; ctx.fillText('RIVIERA RODÉO', bw / 2, 38);
  ctx.fillStyle = '#bbb'; ctx.font = '13px system-ui';
  if (page) ctx.fillText(page === 1 ? 'Nouveautés : choisis-en une, le jeu t\'y emmène.' : 'Réglages', bw / 2, 70);
  else { ctx.fillStyle = '#ddd'; ctx.font = '14px system-ui'; INTRO.forEach((t, i) => ctx.fillText(t, bw / 2, 72 + i * 19)); }
  menuRows = [];
  L().forEach((m, i) => {
    const y = top + i * rh, on = m.on && m.on(), hi = i === sel, big = !page;
    if (hi) { ctx.fillStyle = 'rgba(255,210,58,0.18)'; ctx.beginPath(); ctx.roundRect(16, y, bw - 32, rh - 4, 6); ctx.fill(); }
    ctx.textAlign = big ? 'center' : 'left'; ctx.font = (hi || big ? 'bold ' : '') + (big ? '18px' : '16px') + ' system-ui'; ctx.fillStyle = hi ? '#ffd23a' : '#eee';
    ctx.fillText(big ? m.t() : (hi ? '▶ ' : '   ') + m.t(), big ? bw / 2 : 30, y + rh / 2 - 2);
    if (m.on) { // case à cocher
      const cx = bw - 52, cy = y + 6; ctx.strokeStyle = hi ? '#ffd23a' : '#aaa'; ctx.lineWidth = 2; ctx.strokeRect(cx, cy, 20, 20);
      if (on) { ctx.strokeStyle = '#38d16a'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(cx + 4, cy + 10); ctx.lineTo(cx + 9, cy + 15); ctx.lineTo(cx + 17, cy + 4); ctx.stroke(); }
    }
    menuRows.push({ i, x0: X + 16 * sc, x1: X + (bw - 16) * sc, y0: Y + y * sc, y1: Y + (y + rh - 4) * sc });
  });
  if (showKeys && page === 2) {
    const keysL = [['Flèches / WASD', 'marcher, conduire'], ['E', 'monter ou descendre'], ['Espace', 'frein à main'], ['Maj', 'courir'],
      ['Q', 'klaxon'], ['M', 'grande carte'], ['C', 'exploration'], ['P', 'pause'], ['H / Échap', 'ce menu']];
    keysL.forEach(([k, t], i) => { const y = top + 10 + L().length * rh + i * 24; ctx.textAlign = 'left'; ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#fff'; ctx.fillText(k, 40, y); ctx.font = '14px system-ui'; ctx.fillStyle = '#ccc'; ctx.fillText(t, 190, y); });
  }
  ctx.textAlign = 'center'; ctx.fillStyle = '#888'; ctx.font = '12px system-ui';
  ctx.fillText(TOUCH ? 'Touche une ligne pour choisir' : '↑ ↓ pour choisir · Entrée pour valider · Échap pour reprendre', bw / 2, bh - 14);
  ctx.restore(); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
}

// ---------- vérifications au démarrage ----------
const water = grid.reduce((s, c) => s + (c & WATER ? 1 : 0), 0) / grid.length;
console.assert(water > 0.03 && water < 0.6, 'part de lac bizarre', water);
console.assert(onRoad(player.x, player.y), 'départ hors de la route');
console.assert(vehicles.filter(o => o.ai).length >= 15, 'pas assez de trafic');
console.assert(vehicles.some(o => !o.ai && o.type !== 'boat' && Math.hypot(o.x - player.x, o.y - player.y) < 40), 'pas de voiture près du départ');
console.assert(vehicles.filter(o => o.type === 'boat').length >= 3, 'pas assez de bateaux');
console.assert(peds.length > 50 && sources.length > 20, 'monde trop vide');
console.log('monde ok', { lac: water.toFixed(2), trafic: vehicles.filter(o => o.ai).length, garees: vehicles.filter(o => !o.ai && o.type !== 'boat').length,
  bateaux: vehicles.filter(o => o.type === 'boat').length, pietons: peds.length, commerces: sources.length });
window.__jeu = { places, special, get NESTLE() { return NESTLE; }, garePt, VELO, JOURNAL, menuAct, get ex() { return ex; }, teleport, get departs() { return departs; }, ROUTES, trainsVisibles, set dayT(v) { dayT = v; }, newPong, newTaxi, tables, get notifs() { return notifs; }, set mission(m) { mission = m; }, pongHit, busLines, snap, shortest, lineRoute,  player, vehicles, peds, keys, get mission() { return mission; }, toggleVehicle, update };

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused && !showHelp) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
