'use strict';
// Riviera Rodéo — outils, réglages, grille, sol, bâtiments, graphes (partie 1/8, voir CLAUDE.md)
// Riviera Rodéo : petit jeu vu de dessus sur le vrai plan de Vevey.
// Carte © contributeurs OpenStreetMap (ODbL) + Cartoriviera (bâtiments, étages, bus, arbres ; usage non commercial).
// Icônes Maki (Mapbox, CC0). 1 unité = 1 mètre, y vers le sud.
const M = window.MAP, GW = M.width, GH = M.height, PTS = M.pts;
// réglages de la ville et zones du tableau de bord (ville.js, généré par outils/ville.py)
const RV = (typeof VILLE !== 'undefined' && VILLE.reglages) || {}, zonesDe = t => (typeof VILLE !== 'undefined' ? VILLE.zones : []).filter(z => z.type === t);
// hasard fixe pendant la création de la ville : tout le monde a les mêmes voitures aux mêmes places (multijoueur) ; multi.js remet le vrai hasard
const random0 = Math.random; { let s = 20261223; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const xy = i => PTS[i];
// options du menu, gardées d'une partie à l'autre
const opts = Object.assign({ son: true, pas: true, bulles: true, difficile: false, zoomVitesse: true, relief: true, nuit: true, icones: true, nord: true, padDir: false }, // nord : le nord reste en haut (sinon la caméra tourne derrière le véhicule) ; padDir : le stick de la manette montre où aller (sinon il tourne le volant)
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
// même tracé, raccourci là où la rue entre dans un souterrain : son bout arrondi ne dépasse pas de l'autre côté
function solPath(r) {
  const pts = r.p.map(xy).map(q => [...q]), court = (i, j, n) => { const b = bouches.find(b => b.i === n); if (!b) return; const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1], l = Math.hypot(dx, dy) || 1;
    if ((dx * b.ux + dy * b.uy) / l > -0.5) return; const d = Math.min(l - 0.1, r.w / 2 + 1.5); pts[i][0] += dx / l * d; pts[i][1] += dy / l * d; (b.rues ||= []).push([r, [...pts[i]]]); };
  court(0, 1, r.p[0]); court(pts.length - 1, pts.length - 2, r.p.at(-1));
  return path([pts], false);
}

// ---------- grille de collision (1 case = 1 m) ----------
const BUILD = 1, WATER = 2, ROAD = 4, PIER = 8, UG = 16, UB = 32, GUE = 64; // GUE : rivière (Veveyse, ruisseaux) : à pied oui, en véhicule non // UG : sous un tunnel (route ug) ; UB : passage sous un immeuble (route tu creusée dans un bâtiment)
function mask(draw) {
  const c = document.createElement('canvas'); c.width = GW; c.height = GH;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.lineCap = x.lineJoin = 'round';
  draw(x);
  const d = x.getImageData(0, 0, GW, GH).data, m = new Uint8Array(GW * GH);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  c.width = 0; return m; // libère tout de suite ses 27 Mo (l'iPad en manquait)
}
const lakePath = path([M.lake], true);
const piers = M.areas.filter(a => a.k === 'pier');
const pierFill = path(piers.filter(a => !a.line).map(a => a.p), true);
const pierLine = path(piers.filter(a => a.line).map(a => a.p), false);
// ---------- nouvelle Place du Marché (d'après le plan du projet VWA « D'Amour et d'eau fraîche ») + travaux en cours ----------
const TRAVAUX = [ // [lat, lon, rue, fin] : chantiers réels (cartoriviera.ch/police_riviera/perturbations.php, bulletin de la Ville)
  [46.461251, 6.837292, 'Quai de la Veveyse', '2028-10-31'], // SIGE, accès sur autorisation
  [46.473664, 6.847284, 'Sentier du Mont', '2026-12-25'], // réfection des S.I. et de la chaussée
  [46.45526, 6.856297, 'Avenue Edouard Müller', '2027-02-26'], // sens unique montant
  [46.47081, 6.849302, 'Avenue des Crosets', '2027-03-31'], [46.468911, 6.846564, 'Avenue des Crosets', '2027-03-31'], // réaménagement par étapes
];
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
  const tache = (x, y, w, d, ang) => { const n = 13, c = Math.cos(ang), s = Math.sin(ang), k = R() * 6; // zone de travaux aux bords biscornus (fouilles, tranchées)
    return Array.from({ length: n }, (_, i) => { const t = i / n * 2 * Math.PI, r = 0.55 + 0.45 * Math.abs(Math.sin(t * 2.5 + k)) + (i % 4 === 1 ? 0.5 : 0) + R() * 0.15, a = Math.cos(t) * w * 0.75 * r, b = Math.sin(t) * d * 0.75 * r; return [x + a * c - b * s, y + a * s + b * c]; }); };
  for (const [s, t, w, d, e] of [[U0 + 30, V0 + 20, 24, 17, 'pelle'], [(U0 + U1) / 2, V1 - 22, 20, 14, 'rouleau'], [U1 - 30, V0 + 27, 21, 14, 'camion']]) { // agrandis le 21/12 (« un peu plus de place »)
    const [x, y] = at(s, t); works.push(tache(x, y, w, d, ang)); engins.push({ x, y, a: ang, k: e }); }
  // vrais chantiers en ville (Police Riviera / Ville de Vevey, relevé du 21/12/2026) : une voie mangée par le chantier, jusqu'à la date de fin
  const [GW, GN, KX, KY] = M.geo, auj = new Date().toISOString().slice(0, 10);
  for (const [lat, lon, rue, fin] of TRAVAUX) if (auj <= fin && RV.chantiers !== 'aucun') {
    const x = (lon - GW) * KX, y = (GN - lat) * KY; let best = 1e9, seg = null;
    for (const r of M.roads) if (r.car && !r.br && !r.tu && r.n === rue) for (let i = 1; i < r.p.length; i++) { const [ax, ay] = PTS[r.p[i - 1]], [bx, by] = PTS[r.p[i]], d = Math.hypot((ax + bx) / 2 - x, (ay + by) / 2 - y); if (d < best) { best = d; seg = [ax, ay, bx, by, r.w]; } }
    if (!seg) continue; const [ax, ay, bx, by, w] = seg, mx = (ax + bx) / 2, my = (ay + by) / 2, ra = Math.atan2(by - ay, bx - ax), ox = -Math.sin(ra) * w / 4, oy = Math.cos(ra) * w / 4;
    works.push(rect(mx + ox, my + oy, 11, w / 2, ra)); engins.push({ x: mx + ox, y: my + oy, a: ra, k: ['pelle', 'camion', 'rouleau'][engins.length % 3] });
  }
  M.trees.push(...trees); M.chantiers = [...(M.chantiers || []), ...works];
  return { p, path: path([p], true), at, U0, U1, V0, V1, u, v, engins };
})();
// limite de la commune (swisstopo, swissBOUNDARIES3D 2027, simplifiée à 1,5 m) : la carte déborde sur La Tour-de-Peilz, Corsier et Corseaux, mais les courses restent à Vevey
const COMMUNE = [[1919,31],[2020,124],[1988,170],[1945,210],[1928,260],[1879,425],[1851,484],[1821,471],[1800,520],[1768,562],[1756,611],[1734,627],[1721,628],[1716,621],[1680,607],[1650,571],[1638,559],[1611,602],[1598,619],[1577,635],[1545,651],[1542,655],[1542,662],[1554,674],[1561,686],[1567,710],[1565,739],[1555,776],[1582,799],[1597,815],[1627,801],[1653,801],[1643,868],[1624,928],[1597,999],[1568,1059],[1567,1115],[1562,1116],[1541,1133],[1538,1138],[1538,1151],[1549,1157],[1548,1171],[1558,1211],[1568,1212],[1567,1217],[1596,1224],[1606,1229],[1659,1282],[1666,1292],[1676,1312],[1683,1347],[1685,1347],[1698,1399],[1719,1436],[1738,1462],[1755,1477],[1765,1497],[1766,1513],[1777,1540],[1777,1567],[1781,1603],[1788,1615],[1823,1601],[1867,1572],[1887,1565],[1966,1553],[1991,1552],[2105,1529],[2224,1606],[2308,1667],[2291,1680],[2321,1727],[2335,1733],[2329,1741],[2311,1753],[2283,1760],[2262,1774],[2203,1821],[2192,1843],[2232,1866],[2230,1878],[2239,1883],[2274,1892],[2318,1898],[2318,1905],[2309,1917],[2299,1947],[2293,1952],[2236,1968],[2234,1973],[2240,2005],[2240,2021],[2227,2036],[2190,2061],[2173,2065],[2146,2064],[2136,2050],[2092,2067],[2089,2060],[2051,2068],[2039,2064],[2031,2057],[2017,2052],[1985,2077],[1958,2092],[1920,2094],[1910,2097],[1887,2095],[1883,2097],[1877,2105],[1875,2129],[1869,2154],[1842,2193],[1793,2242],[1736,2289],[1712,2322],[1690,2335],[1661,2347],[1653,2347],[1633,2339],[1614,2336],[1539,2360],[1490,2391],[1475,2406],[-65,6034],[-915,5675],[-1282,5572],[-46,1226],[5,1196],[108,1171],[113,1167],[129,1166],[153,1152],[219,1092],[219,1082],[239,1079],[283,1052],[265,1095],[258,1118],[258,1141],[267,1165],[279,1175],[423,1248],[452,1243],[532,1173],[646,1099],[727,1093],[727,1091],[874,1085],[900,1089],[954,1055],[961,1053],[964,1031],[973,1034],[986,1012],[991,1014],[1014,981],[1038,998],[1109,907],[1110,896],[1108,890],[1139,834],[1156,813],[1229,767],[1226,762],[1260,743],[1264,755],[1326,733],[1340,727],[1348,720],[1356,730],[1364,733],[1392,673],[1405,654],[1422,645],[1437,633],[1473,620],[1505,624],[1528,612],[1543,599],[1555,578],[1585,535],[1570,525],[1579,509],[1679,392],[1749,283],[1827,217],[1831,220],[1834,216],[1843,198],[1848,167],[1857,153],[1857,112],[1863,96],[1866,94],[1877,70],[1894,62],[1919,31]], dansVevey = (x, y) => inPoly(x, y, COMMUNE);
// déchèterie (avenue Reller), relevée sur l'orthophoto SWISSIMAGE : pixels de la photo → mètres ; [x, y, longueur, largeur, angle en degrés, hauteur, couleur, contenu (benne ouverte)]
const decP = (px, py) => [421.7 + px * 0.1363, 1293.3 + py * 0.1351], DECHETERIE = decP(228, 362);
const BENNES = [[122, 296, 7, 2.6, -28, 1.9, '#a8322a', '#6d6a66'], [138, 319, 7, 2.6, -28, 2.4, '#d8402f'], [159, 341, 6, 2.6, -28, 2.4, '#7d858a'], [174, 361, 7, 2.6, -28, 1.9, '#d8402f', '#b98a55'], [207, 398, 7, 2.6, -28, 2.4, '#c8352b'], [223, 416, 7, 2.6, -28, 1.9, '#a8322a', '#8f8d88'], [243, 440, 6, 2.4, -28, 1.9, '#d8402f', '#4f7d3a'],
  [222, 176, 6.5, 2.5, 47, 2.4, '#d8402f'], [245, 158, 6.5, 2.5, 47, 2.4, '#eceae4'], [207, 190, 6.5, 2.5, 47, 1.9, '#7a4a34', '#b98a55'], [340, 303, 8, 5, 40, 3, '#8fa3b3'], [386, 362, 6, 2.4, 40, 1.2, '#d9d2c2', '#c79a63'], [405, 342, 7, 2.6, 40, 2.4, '#8d949a'],
  [376, 484, 7, 2.5, 42, 2.4, '#d8402f'], [361, 498, 7, 2.5, 42, 2.4, '#eceae4'], [346, 512, 7, 2.5, 42, 2.4, '#e08a3a'], [410, 476, 2.4, 2.4, 0, 3, '#e4e4e0'], [432, 451, 2.4, 2.4, 0, 3, '#e4e4e0']]
  .map(([px, py, l, w, deg, h, col, dans]) => { const [x, y] = decP(px, py); return { x, y, l, w, a: deg * Math.PI / 180, h, col, dans }; });
const BENNES_SOL = BENNES.map(b => { const c = Math.cos(b.a), s = Math.sin(b.a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.x + u * b.l / 2 * c - v * b.w / 2 * s, b.y + u * b.l / 2 * s + v * b.w / 2 * c]); });
// voie des taxis, place de la Gare : réservée, le trafic automatique n'y passe pas
const VOIE_TAXI = [[761.5, 1716.9], [777, 1729]]; for (const r of M.roads) if (r.n === 'Place de la Gare' && r.p.some(i => Math.hypot(PTS[i][0] - 777, PTS[i][1] - 1729) < 1)) r.nc = 1;
const buildPath = path(M.buildings.map(b => b.p), true);
const trunks = new Path2D(); for (const [x, y] of M.trees) { trunks.moveTo(x + 0.5, y); trunks.arc(x, y, 0.5, 0, 7); }
const carRoads = M.roads.filter(r => r.car);
const CEM = M.areas.filter(a => a.k === 'cem' && !a.line).map(a => a.p);
const inPz = (x, y) => (M.pz || []).some(p => inPoly(x, y, p));
for (const r of carRoads) { // tronçon surtout dans une zone piétonne (Cartoriviera) : interdit au trafic automatique
  let n = 0; for (let i = 1; i < r.p.length; i++) { const [ax, ay] = PTS[r.p[i - 1]], [bx, by] = PTS[r.p[i]]; if (inPz((ax + bx) / 2, (ay + by) / 2)) n++; }
  if (n * 2 >= r.p.length - 1) r.pz = 1;
  // allées des cimetières : pas de trafic automatique (le joueur et les vélos passent)
  if (r.p.some(i => CEM.some(c => inPoly(PTS[i][0], PTS[i][1], c)))) r.pz = 1;
}
const grid = new Uint8Array(GW * GH);
// bande de largeur w le long de points (tous les morceaux tournent dans le même sens : l'union « nonzero » n'a pas de trous)
function ruban(path2d, pts, w) {
  for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * w / 2, ny = (bx - ax) / l * w / 2;
    path2d.moveTo(ax - nx, ay - ny); path2d.lineTo(bx - nx, by - ny); path2d.lineTo(bx + nx, by + ny); path2d.lineTo(ax + nx, ay + ny); path2d.closePath();
    if (i > 1) { path2d.moveTo(ax + w / 2, ay); path2d.arc(ax, ay, w / 2, 0, 7); path2d.closePath(); } }
  return path2d;
}
const percees = [], tombes = []; // tombes : [x, y, angle] dans les cimetières, hors des allées
{
  const mr = mask(x => { for (const r of carRoads) { x.lineWidth = r.w; x.stroke(roadPath(r)); } });
  // murs du cadastre posés sur la chaussée (culées de ponts, bords mal calés) : on les retire
  const onR = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && mr[(y | 0) * GW + (x | 0)];
  M.walls = (M.walls || []).filter(p => { const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
    return !onR(cx, cy) && p.filter(q => onR(q[0], q[1])).length < p.length * 0.4; });
  const mt = mask(x => { for (const r of M.roads) if (r.tu || r.br) { x.lineWidth = r.w + 0.6; x.stroke(roadPath(r)); } }); // passages sous immeuble
  const mB = mask(x => x.fill(buildPath)), mb = mask(x => { x.fill(buildPath); x.fill(path([...(M.chantiers || []), ...BENNES_SOL], true)); }), mw = mask(x => x.fill(lakePath));
  // murets et troncs : jamais en travers d'une rue, d'un chemin ou d'un pont (parapets et culées du cadastre barraient les ponts de la Veveyse)
  const mm = mask(x => { x.fill(trunks); x.fill(path(M.walls, true)); }), mf = mask(x => { x.lineCap = 'butt'; for (const r of M.roads) { x.lineWidth = Math.max(r.w, 2.5) + 1; x.stroke(roadPath(r)); } });
  for (let i = 0; i < mb.length; i++) if (mm[i] && !mf[i]) mb[i] = 1;
  const inB = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && mB[(y | 0) * GW + (x | 0)];
  for (const r of M.roads) { let n = 0, b = 0; // surtout dans un bâtiment : c'est un passage sous immeuble, pas un souterrain
    if (r.ug) for (let i = 1; i < r.p.length; i++) for (let k = 0; k <= 10; k++) { const [ax, ay] = PTS[r.p[i - 1]], [bx, by] = PTS[r.p[i]]; n++; if (inB(ax + (bx - ax) * k / 10, ay + (by - ay) * k / 10)) b++; }
    if (n && b > n / 2) r.ug = 0; }
  // là où un muret mord sur une rue ou un chemin : le sol y est repeint par-dessus (rendu.js)
  const mc = mask(x => { x.lineCap = 'butt'; for (const r of M.roads) if (!r.ug) { x.lineWidth = r.w; x.stroke(roadPath(r)); } });
  const mq = mask(x => { x.fill(path(M.walls, true)); x.lineWidth = 0.8; x.stroke(path(M.walls, true)); }); // toute l'épaisseur du mur, pas seulement ses bords
  for (let i = 0; i < mq.length; i++) if (mq[i] && mc[i]) percees.push([i % GW + 0.5, (i / GW | 0) + 0.5]);
  const mu = mask(x => { x.lineCap = 'butt'; for (const r of M.roads) if (r.ug) { x.lineWidth = r.w + 1; x.stroke(roadPath(r)); } });
  const ub = new Uint8Array(mb.length);
  for (let i = 0; i < mb.length; i++) if (mt[i]) { ub[i] = mb[i]; mb[i] = 0; }
  const mp = mask(x => { x.fill(pierFill); x.lineWidth = 4; x.stroke(pierLine); });
  for (const p of CEM) { // rangées de tombes alignées sur le plus long côté du cimetière
    let a = 0, lm = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]); if (l > lm) { lm = l; a = Math.atan2(r[1] - q[1], r[0] - q[0]); } }
    const c = Math.cos(a), s = Math.sin(a), xs = p.map(q => q[0]), ys = p.map(q => q[1]), [mx, my] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], R = Math.hypot(Math.max(...xs) - mx, Math.max(...ys) - my), H = rng(p.length * 131);
    let iu = 0; for (let u = -R; u < R; u += 1.8, iu++) { let iv = 0; for (let v = -R; v < R; v += 2.8, iv++) { // carrés de 4 × 3 tombes séparés par des allées ; moins de tombes, quelques-unes de travers
      if (iu % 5 === 4 || iv % 4 === 3) continue; // allées
      const x = mx + u * c - v * s, y = my + u * s + v * c, libre = (dx, dy) => { const i = (y + dy | 0) * GW + (x + dx | 0); return !mf[i] && !mB[i] && !mr[i] && !mw[i]; }, h = H();
      if (h < 0.55 && inPoly(x, y, p) && [[0, 0], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]].every(([dx, dy]) => libre(dx, dy))) { tombes.push([x, y, a + (H() - 0.5) * 0.25 + (h < 0.04 ? (H() - 0.5) * 2.5 : 0)]); mb[(y | 0) * GW + (x | 0)] = 1; } } } } // obstacle : on passe dans les allées
  const mv = mask(x => { x.fill(path((M.water || []).map(w => w.p), true)); x.lineWidth = 7; x.stroke(path((M.streams || []).filter(r => r.w === 7).map(r => r.p), false)); });
  for (let i = 0; i < grid.length; i++) grid[i] = mb[i] * BUILD | mw[i] * WATER | mr[i] * ROAD | (mp[i] || mw[i] && mf[i]) * PIER | mu[i] * UG | ub[i] * UB | (mv[i] && !mr[i] && !mf[i]) * GUE; // un chemin au-dessus du lac est un pont ; la rivière sous un pont n'est pas un gué
}
const cell = (x, y) => (x < 0 || y < 0 || x >= GW || y >= GH ? -1 : grid[(y | 0) * GW + (x | 0)]);
const underTunnel = (x, y) => (cell(x, y) & UG) > 0;
const underBuilding = (x, y) => (cell(x, y) & UB) > 0; // puis inPoly sur les bâtiments proches, une fois par image
const walkable = (x, y) => { const c = cell(x, y); return c >= 0 && !(c & BUILD) && (!(c & WATER) || !!(c & PIER)); };
const sailable = (x, y) => { const c = cell(x, y); return c >= 0 && !!(c & WATER) && !(c & (BUILD | PIER)); };
const onRoad = (x, y) => walkable(x, y) && !!(cell(x, y) & ROAD);
// les endroits où l'on peut vraiment aller à pied depuis (x, y) : écarte les cours fermées
function accessibles(x, y) {
  const vu = new Uint8Array(GW * GH), pile = [(y | 0) * GW + (x | 0)]; vu[pile[0]] = 1;
  while (pile.length) { const i = pile.pop(), cx = i % GW, cy = i / GW | 0;
    for (const [X, Y] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) { const j = Y * GW + X; if (X >= 0 && Y >= 0 && X < GW && Y < GH && !vu[j] && walkable(X, Y)) { vu[j] = 1; pile.push(j); } } }
  return (x, y) => walkable(x, y) && vu[(y | 0) * GW + (x | 0)] === 1;
}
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
  for (const r of roads) { const k = key(r); if (!m.has(k)) m.set(k, new Path2D()); m.get(k).addPath(r.ug ? roadPath(r) : solPath(r)); }
  return [...m].map(([k, p]) => [...k.split('|'), p]);
}
const foot = M.roads.filter(r => !r.car && !r.ug), railBridges = path(M.railBridges || [], false);
// bouches des souterrains : les bouts qui ne continuent pas sous terre
const ugs = M.roads.filter(r => r.ug), ugN = new Map(); for (const r of ugs) for (const i of [r.p[0], r.p.at(-1)]) ugN.set(i, (ugN.get(i) || 0) + 1);
const bouches = ugs.flatMap(r => [[r.p[0], r.p[1]], [r.p.at(-1), r.p.at(-2)]].filter(([i]) => ugN.get(i) === 1).map(([i, j]) => { const [x, y] = PTS[i], [qx, qy] = PTS[j], l = Math.hypot(qx - x, qy - y) || 1; return { i, x, y, w: r.w, ux: (qx - x) / l, uy: (qy - y) / l }; }));
const boucheN = new Set(bouches.map(b => b.i));
// ponts du cadastre que le train emprunte (allongés dans le sens des voies, pas un pont routier)
const railPonts = (M.ponts || []).map(p => {
  let L = 0, ang = 0, aire = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]); aire += q[0] * r[1] - r[0] * q[1]; if (l > L) { L = l; ang = Math.atan2(r[1] - q[1], r[0] - q[0]); } }
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), bb = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let rail = false;
  for (const l of [...M.rails, ...(M.railBridges || [])]) for (let i = 1; i < l.length && !rail; i++) {
    const [ax, ay] = l[i - 1], [bx, by] = l[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2), da = Math.abs(Math.sin(Math.atan2(by - ay, bx - ax) - ang));
    if (da > 0.5) continue;
    for (let k = 0; k <= n && !rail; k++) { const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n; if (x > bb[0] && x < bb[1] && y > bb[2] && y < bb[3] && inPoly(x, y, p)) rail = true; }
  }
  const roadBr = M.roads.some(r => r.car && r.br && r.p.some(i => inPoly(...xy(i), p))), q = aire < 0 ? [...p].reverse() : p;
  return rail && !roadBr && L > 6 ? { p: q, path: path([q], true), x0: bb[0], x1: bb[1], y0: bb[2], y1: bb[3] } : null;
}).filter(Boolean);
// ce qui cache ce qui passe dessous : souterrains et ponts du train (le sol y est redessiné par-dessus, dans rendu.js)
const couvre = new Path2D();
for (const r of ugs) ruban(couvre, r.p.map(xy), r.w + 1);
for (const l of M.railBridges || []) ruban(couvre, l, 8);
for (const b of railPonts) couvre.addPath(b.path);
const GROUND = {
  areas: ['place', 'parking', 'green', 'vine', 'cem', 'wood', 'pitch', 'beach', 'stairs'].map(k => [AREA[k], path(M.areas.filter(a => a.k === k && !a.line).map(a => a.p), true)]).concat([['#8f8d88', path([[[190, 180], [250, 120], [345, 215], [440, 420], [385, 520], [335, 560], [270, 520], [95, 300], [75, 285]].map(p => decP(...p))], true)]]), // + le sol de la déchèterie
  shore: path([M.lake.slice(0, -2)], false),
  foot: groups(foot, r => (r.k === 'steps' ? '#a99c82' : '#dccfb2') + '|' + r.w),
  curb: groups(carRoads.filter(r => !r.ug), r => '#d2cbbb|' + (r.w + 3)).sort((a, b) => b[1] - a[1]),
  // pavés des zones piétonnes d'abord, puis rues résidentielles, puis bitume : aux carrefours, la vraie route passe dessus
  road: groups(carRoads.filter(r => !r.ug), r => (r.pz ? '#b9ad98' : r.k === 'living_street' ? '#7c766d' : '#505157') + '|' + r.w)
    .sort((a, b) => ['#b9ad98', '#7c766d', '#505157'].indexOf(a[0]) - ['#b9ad98', '#7c766d', '#505157'].indexOf(b[0]) || b[1] - a[1]),
  mid: groups(carRoads.filter(r => r.w >= 7 && !r.ow && !r.pz && !r.ug), () => 'x|0')[0]?.[2] || new Path2D(),
  steps: groups(foot.filter(r => r.k === 'steps'), () => 'x|0')[0]?.[2] || new Path2D(),
  ug: groups(M.roads.filter(r => r.ug), r => 'x|' + r.w), // souterrains : un Path2D par largeur (vide si data.js sans `ug`)
  rails: path(M.rails, false),
  water: path((M.water || []).map(w => w.p), true),
  streams: [7, 2.2].map(w => ['#3d82b3', w, path((M.streams || []).filter(r => r.w === w).map(r => r.p), false)]),
  fountains: (() => { const p = new Path2D(); for (const [x, y] of M.fountains) { p.moveTo(x + 1.6, y); p.arc(x, y, 1.6, 0, 7); } return p; })(),
  basins: (() => { const p = new Path2D(); for (const [x, y] of M.fountains) { p.moveTo(x + 1.1, y); p.arc(x, y, 1.1, 0, 7); } return p; })(),
};
const reliefTiles = (M.relief || []).map(([f, x0, y0, x1, y1]) => { const im = new Image(); im.src = 'relief/' + f; return { im, x0, y0, x1, y1 }; });
function paintRelief(g) {
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.25; // discret : à 0,4 le relief (tuiles basse résolution) donnait un sol flou
  for (const t of reliefTiles) if (t.im.complete && t.im.naturalWidth) g.drawImage(t.im, t.x0, t.y0, t.x1 - t.x0, t.y1 - t.y0);
  g.restore();
}
const JARDINS = (() => { const p = new Path2D(); for (const c of window.JARDINS || []) { p.moveTo(c[0], c[1]); for (let i = 2; i < c.length; i += 2) p.lineTo(c[i], c[i + 1]); p.closePath(); } return p; })(); // végétation tirée de l'orthophoto (outils/fetch_satellite.py), en contours nets
// ---------- terrains de sport : revêtement et lignes selon le sport (OSM), calés sur le grand axe du terrain ----------
const terrains = M.areas.filter(a => a.k === 'pitch' && a.s && !/table_tennis|board_game/.test(a.s)).map(a => {
  let best = 0, an = 0; const p = a.p; // direction : celle du plus petit rectangle qui contient le terrain
  let min = Infinity; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], t = Math.atan2(r[1] - q[1], r[0] - q[0]), c = Math.cos(t), s = Math.sin(t), u = p.map(([x, y]) => x * c + y * s), v = p.map(([x, y]) => y * c - x * s);
    const A = (Math.max(...u) - Math.min(...u)) * (Math.max(...v) - Math.min(...v)); if (A < min) { min = A; an = t; best = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]; } }
  let [u0, u1, v0, v1] = best; const c = Math.cos(an), s = Math.sin(an), mu = (u0 + u1) / 2, mv = (v0 + v1) / 2; let L = u1 - u0, W = v1 - v0;
  const x = mu * c - mv * s, y = mu * s + mv * c; if (W > L) { [L, W] = [W, L]; an += Math.PI / 2; }
  return { x, y, an, L, W, s: a.s, f: a.f || '', path: path([p], true) };
});
// stade de Copet 3, relevé sur l'orthophoto swisstopo : piste en forme d'œuf, ligne droite qui dépasse, aires de saut (pixels de 20 cm depuis 1120,810)
const COPET = { o: [[555, 149], [600, 155], [640, 182], [664, 220], [669, 262], [655, 312], [607, 395], [560, 462], [513, 530], [455, 605], [415, 638], [370, 655], [325, 653], [280, 635], [232, 603], [185, 560], [159, 505], [152, 445], [167, 395], [205, 350], [260, 315], [360, 252], [440, 202], [510, 160]],
  droite: [[710, 248], [372, 732]], rouge: [[[158, 440], [205, 455], [232, 485], [222, 585], [175, 550], [156, 500]], [[250, 605], [325, 578], [398, 632], [340, 655], [290, 642]], [[582, 238], [636, 203], [650, 222], [596, 258]]],
  elan: [[[220, 405], [392, 555]], [[215, 450], [370, 575]]], sable: [[[400, 550], [434, 578], [422, 592], [388, 564]], [[378, 572], [412, 600], [400, 614], [366, 586]]] };
function paintCopet(g, foot) {
  const trace = (pts, f) => { g.beginPath(); for (const p of pts) g.lineTo(...p); f ? (g.closePath(), g.fill()) : g.stroke(); }, rouge = '#b4553c', blanc = '#f4f2ea';
  g.save(); g.translate(1120, 810); g.scale(0.2, 0.2); g.lineCap = 'butt';
  const o = new Path2D(), n = COPET.o.length, mi = i => [(COPET.o[i % n][0] + COPET.o[(i + 1) % n][0]) / 2, (COPET.o[i % n][1] + COPET.o[(i + 1) % n][1]) / 2];
  o.moveTo(...mi(0)); for (let i = 1; i <= n; i++) o.quadraticCurveTo(...COPET.o[i % n], ...mi(i)); o.closePath();
  g.fillStyle = '#5a9a48'; g.fill(o); g.fillStyle = rouge; for (const p of COPET.rouge) trace(p, 1);
  const couloirs = f => { for (const [w, c] of [[26, blanc], [25, rouge], [13, blanc], [12, rouge], [0.6, blanc]]) { g.lineWidth = w; g.strokeStyle = c; f(); } };
  couloirs(() => trace(COPET.droite)); couloirs(() => g.stroke(o));
  g.strokeStyle = rouge; g.lineWidth = 7; for (const p of COPET.elan) trace(p); g.fillStyle = '#e3d09c'; for (const p of COPET.sable) trace(p, 1);
  g.restore();
  g.save(); g.translate(1120 + 452 / 5, 810 + 372 / 5); g.rotate(Math.atan2(-484, 338)); g.strokeStyle = 'rgba(244,242,234,0.7)'; g.fillStyle = blanc; g.lineWidth = 0.15; foot(26, 16); g.restore(); // petit terrain d'entraînement
}
// skatepark du quai de la Veveyse, relevé sur l'orthophoto SWISSIMAGE (0,1 m/px) : bowl au centre, funbox à l'ouest, courbe au nord
const SKATE = { x: 207, y: 1951, r: 10 }, skP = (px, py) => [SKATE.x + (px - 363) * 0.103, SKATE.y + (py - 460) * 0.103]; // pixels de la photo → mètres
function paintSkatepark(g) {
  const poly = (pts, fill, stroke) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...skP(...p))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 0.15; g.stroke(); } };
  poly([[262, 405], [300, 398], [312, 465], [272, 487]], '#c8c6c0', '#8f8d87'); poly([[276, 420], [296, 416], [302, 456], [282, 468]], '#dcdad4'); // funbox : plan incliné et plateau
  g.lineCap = 'round'; g.strokeStyle = '#6f6d69'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(...skP(345, 380)); g.quadraticCurveTo(...skP(412, 368), ...skP(410, 428)); g.stroke(); // courbe (quarter)
  g.strokeStyle = '#d9d7d1'; g.lineWidth = 0.25; g.stroke(); // coping
  const [bx, by] = skP(355, 468), gr = g.createRadialGradient(bx, by, 0.5, bx, by, 3.6); gr.addColorStop(0, '#6c6b67'); gr.addColorStop(0.75, '#8b8a86'); gr.addColorStop(1, '#b9b7b1');
  g.save(); g.translate(bx, by); g.rotate(-0.25); g.beginPath(); g.roundRect(-3, -3.6, 6, 7.2, 2.6); g.restore(); g.fillStyle = gr; g.fill(); g.strokeStyle = '#e8e6e0'; g.lineWidth = 0.3; g.stroke(); // bowl et son coping
  g.strokeStyle = '#3a3a3c'; g.lineWidth = 0.12; g.beginPath(); g.moveTo(...skP(372, 402)); g.lineTo(...skP(386, 418)); g.stroke(); // rail
}
// fresque de la cour du collège Jean Kratzer (Serge Lowrider et les élèves, 2023), redessinée en simple ; placée d'après l'orthophoto swisstopo
// repère : pixels de la photo de drone (900 × 507), bord bleu de 15,10 à 872,500
const FRESQUE = (() => { const N = '#12276e', J = '#ffdc00', B = '#fff', R = '#ee4a35', S = '#0b1a4c', F = [], c = (col, l) => l.forEach(([x, y, r]) => F.push([col, `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`])), p = (col, d, w) => F.push([col, d, w]);
  p(B, 'M44 38H215V92L200 70 188 108 172 88 152 130 138 102 118 128 108 120 100 160 84 150 72 186 44 165Z', 9); p(J, 'M44 38H215V92L200 70 188 108 172 88 152 130 138 102 118 128 108 120 100 160 84 150 72 186 44 165Z'); // soleil et montagnes
  p(N, 'M44 187H208V325H44Z'); c(N, [[208, 256, 50]]); p(R, 'M208 205A46 46 0 0 0 208 297Z'); c(B, [[180, 232, 20], [180, 214, 13], [145, 240, 17], [145, 220, 11], [118, 252, 15], [96, 268, 13], [80, 237, 6], [110, 290, 9]]); // fumée
  p(N, 'M47 330H268V362H47Z'); p('#2fa8ea', 'M52 335H122V357H52Z'); p(J, 'M187 268H206L218 335H240V362H130V348H190ZM255 332H298V362H255Z'); p(N, 'M172 262H196L206 274V286H182ZM263 340H290V357H263Z'); p(B, 'M192 318H245V345H192Z'); // cheminée, cabine
  p(B, 'M47 364H365V400H500L445 421H47Z'); p(N, [78, 98, 118, 232, 252, 272, 300, 318, 336].map(x => `M${x} 377h13v18h-13Z`).join('')); p(N, 'M47 401H365', 3); p(N, 'M145 402A40 28 0 0 1 225 402M165 402L172 384M185 402V376M205 402L198 384', 3); // coque, roue à aubes
  p(J, 'M47 421H445L402 464H47Z'); p(N, 'M44 471V450' + 'q15 20 30 0'.repeat(12) + 'V471Z');
  c(R, [[260, 79, 29]]); p(N, 'M231 79H289M260 50V108M240 58Q262 79 240 100M280 58Q258 79 280 100', 2); // ballon
  p(N, 'M355 62Q360 110 318 140L322 163 285 150 304 138Q308 85 355 62Z'); p(J, 'M442 66Q430 105 384 103L376 128 361 99 387 97Q398 65 442 66Z'); p(R, 'M354 160Q350 200 318 200L305 223 287 197 310 192Q320 160 354 160Z'); p(N, 'M322 176L336 190M334 166L346 180', 4); c(B, [[347, 78, 4], [432, 74, 4]]); // poissons
  p(N, 'M690 175Q760 190 780 250L846 255V471H745Q640 420 625 262Z'); p(S, 'M700 300q30 20 20 50t25 45M740 270q35 25 25 60t35 60M790 280q35 25 25 60M680 330q25 25 20 50t40 50M770 400q30 15 25 45', 7); // sillage
  p(J, 'M570 38H846V185Q800 190 815 150 835 120 800 100 760 90 735 62 700 75 665 60 675 110 650 120 610 100 640 75 590 60 570 38Z'); p(N, 'M550 38H600Q620 60 650 58 670 62 655 85 630 100 630 120 600 90 590 65 555 60 550 38ZM760 75Q800 55 832 75 838 110 810 135 770 145 760 115ZM690 38H760Q740 60 720 48Z');
  const W = 'M362 292L474 334 410 206 522 240 456 136', E = 'M352 318L374 268M398 232L422 182M440 146L472 124'; p(N, W, 58); p(N, E, 34); p(J, W, 46); p(J, E, 24); p(N, W, 24); p(N, E, 8); // initiales
  p(J, 'M515 345L590 318 708 471H590Z'); p(N, 'M560 405l22-8 8 14-22 8ZM628 395l20-8 8 14-20 8ZM600 440l22-8M650 430l18-7', 3); p(R, 'M513 330L588 300 594 322 578 328 562 348 548 332 530 352 517 346Z'); c(N, [[582, 367, 20]]); // tour
  p(N, 'M500 292L576 266 594 300 508 332Z'); p('#2fa8ea', 'M512 300L570 281 574 290 516 310Z'); p(R, 'M484 252Q500 220 528 226L545 262 500 280Z'); p(J, 'M508 262l12-5 4 14-12 5ZM527 256l10-4 4 14-10 4Z'); p(R, 'M450 196L470 190 476 210 456 216Z'); p(B, 'M457 203L469 203M463 197L463 209', 4);
  p(N, 'M418 352Q425 385 445 392 440 425 470 440L445 471H555Q545 440 500 445 530 420 530 385 550 355 582 372L575 388Q548 375 542 400 530 440 490 432 462 400 432 355Z'); c(R, [[402, 345, 11]]); // monstre du lac et son ballon
  p(R, 'M560 130Q575 112 610 122 660 150 690 215 705 240 700 270L655 290Q615 265 585 215 552 165 560 130Z'); p('#7a2418', 'M578 142Q605 128 632 156L655 188 612 212Q575 168 578 142ZM620 224L664 200 684 236 648 264Z'); c(J, [[600, 168, 11]]); p(S, 'M575 238L612 155 668 135', 4); // barque
  return F.map(([col, d, w]) => [col, new Path2D(d), w]); })();
function paintFresque(g) {
  const cadre = (x, y, w, h) => g.strokeRect(x, y, w, h), arc = (x, y, r, a, b) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); }, H = Math.PI / 2;
  g.save(); g.transform(26.5 / 857, 12.85 / 857, -7.5 / 490, 15.05 / 490, 1126.35, 2092); g.translate(-15, -10); // coins relevés sur l'orthophoto
  g.fillStyle = '#0d50c8'; g.fillRect(15, 10, 857, 490); g.fillStyle = '#12276e'; g.beginPath();
  for (let x = 44; x < 850; x += 25) for (const y of [38, 471]) { g.moveTo(x + 23, y); g.arc(x + 11, y, 12, 0, 7); } for (let y = 50; y < 470; y += 25) for (const x of [44, 846]) { g.moveTo(x + 12, y); g.arc(x, y, 12, 0, 7); } g.fill(); // festons
  g.fillStyle = '#1d9fe4'; g.fillRect(44, 38, 802, 433); g.save(); g.beginPath(); g.rect(44, 38, 802, 433); g.clip(); g.lineJoin = 'miter'; g.lineCap = 'butt';
  for (const [col, d, w] of FRESQUE) { if (w) { g.strokeStyle = col; g.lineWidth = w; g.stroke(d); } else { g.fillStyle = col; g.fill(d); } } g.restore();
  g.strokeStyle = '#fff'; g.lineWidth = 2.6; cadre(44, 38, 802, 433); g.beginPath(); g.moveTo(445, 38); g.lineTo(445, 471); g.stroke(); arc(445, 255, 55, 0, 7); // lignes de basket
  cadre(44, 187, 164, 138); cadre(682, 187, 164, 138); arc(208, 256, 50, -H, H); arc(682, 256, 50, H, 3 * H); arc(58, 255, 203, -1.18, 1.18); arc(832, 255, 203, Math.PI - 1.18, Math.PI + 1.18);
  for (const [x, d] of [[44, 1], [846, -1]]) { g.fillStyle = '#e8e8ea'; g.fillRect(x - d * 28 - 4, 225, 8, 60); g.strokeStyle = '#ff7a2f'; g.lineWidth = 3.5; arc(x - d * 10, 255, 9, 0, 7); } // paniers
  g.restore();
}
function paintTerrains(g) {
  for (const t of terrains) {
    const { L, W, s } = t, l = L / 2, w = W / 2, dur = /asphalt|concrete/.test(t.f), rect = (x, y, a, b) => g.strokeRect(x, y, a, b), seg = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }, arc = (x, y, r, a, b) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
    const foot = (a, b) => { // terrain de foot de 2a × 2b, proportions officielles
      const k = a / 52.5, m = b / 34; rect(-a, -b, 2 * a, 2 * b); seg(0, -b, 0, b); arc(0, 0, 9.15 * Math.min(k, m), 0, 7);
      for (const d of [-1, 1]) { rect(d > 0 ? a - 16.5 * k : -a, -20.15 * m, 16.5 * k, 40.3 * m); rect(d > 0 ? a - 5.5 * k : -a, -9.16 * m, 5.5 * k, 18.32 * m); rect(d > 0 ? a : -a - 1.6 * k, -3.66 * m, 1.6 * k, 7.32 * m);
        g.save(); g.beginPath(); g.rect(d > 0 ? a - 30 * k : -a + 16.5 * k, -b, 13.5 * k, 2 * b); g.clip(); arc(d * (a - 11 * k), 0, 9.15 * Math.min(k, m), 0, 7); g.restore(); g.beginPath(); g.arc(d * (a - 11 * k), 0, 0.3, 0, 7); g.fill(); } };
    const panier = (a, b) => { rect(-a, -b, 2 * a, 2 * b); seg(0, -b, 0, b); arc(0, 0, b * 0.24, 0, 7); for (const d of [-1, 1]) { const q = d > 0 ? Math.PI / 2 : -Math.PI / 2; rect(d > 0 ? a - a * 0.41 : -a, -b * 0.33, a * 0.41, b * 0.66); arc(d * a * 0.59, 0, b * 0.24, q, q + Math.PI); arc(d * (a - 1.2), 0, Math.min(b * 0.88, a * 0.5), q, q + Math.PI); } };
    if (/athletics/.test(s)) { paintCopet(g, foot); continue; }
    g.fillStyle = /tennis/.test(s) ? '#b8693f' : /beachvolley/.test(s) ? '#e3d09c' : /boules/.test(s) ? '#c9b891' : /skate/.test(s) ? '#a9a8a4' : /chess/.test(s) ? '#d9d2c2'
      : dur ? '#7f8b91' : /basket|handball|multi/.test(s) ? (/grass/.test(t.f) ? '#5f9b4b' : '#4f7f8f') : '#5a9a48'; g.fill(t.path);
    if (/skate/.test(s)) { paintSkatepark(g); continue; }
    if (/basket/.test(s) && Math.hypot(t.x - 1136, t.y - 2106) < 12) { paintFresque(g); continue; }
    g.save(); g.translate(t.x, t.y); g.rotate(t.an); g.strokeStyle = g.fillStyle = '#f4f2ea'; g.lineWidth = 0.18; g.lineCap = 'butt'; g.lineJoin = 'miter';
    if (/soccer/.test(s)) { for (let i = 0; i < 10 && !dur; i += 2) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(-l + i * L / 10, -w, L / 10, W); } g.fillStyle = '#f4f2ea'; const m = Math.min(1.5, W * 0.04); foot(l - m - 1, w - m); }
    else if (/tennis/.test(s)) { const k = Math.min(1, (L - 1) / 23.77, (W - 1) / 10.97), a = 11.885 * k, b = 5.485 * k, c = 4.115 * k, e = 6.4 * k; g.lineWidth = 0.12;
      rect(-a, -b, 2 * a, 2 * b); seg(-a, -c, a, -c); seg(-a, c, a, c); seg(-e, -c, -e, c); seg(e, -c, e, c); seg(-e, 0, e, 0); seg(-a, 0, -a + 0.3, 0); seg(a, 0, a - 0.3, 0);
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.5; seg(0.3, -b - 0.9, 0.3, b + 0.9); g.strokeStyle = '#2b2b2e'; g.lineWidth = 0.16; seg(0, -b - 0.9, 0, b + 0.9); }
    else if (/beachvolley/.test(s)) { const a = Math.min(8, l - 1), b = Math.min(4, w - 1); g.strokeStyle = '#2f6fd2'; rect(-a, -b, 2 * a, 2 * b); g.strokeStyle = '#2b2b2e'; seg(0, -b - 0.8, 0, b + 0.8); }
    else if (/handball/.test(s)) { const a = l - 1, b = w - 1; rect(-a, -b, 2 * a, 2 * b); seg(0, -b, 0, b); for (const d of [-1, 1]) { const q = d > 0 ? Math.PI / 2 : -Math.PI / 2, r = Math.min(6, b * 0.6); arc(d * a, 0, r, q, q + Math.PI); g.setLineDash([0.6, 0.6]); arc(d * a, 0, r * 1.5, q, q + Math.PI); g.setLineDash([]); rect(d > 0 ? a : -a - 1, -1.5, 1, 3); } }
    else if (/basket|multi/.test(s)) panier(l - 0.8, w - 0.8);
    else if (/boules/.test(s)) { for (let y = -w; y <= w + 0.1; y += W / Math.max(1, Math.round(W / 3.5))) seg(-l, y, l, y); }
    else if (/chess/.test(s)) { const q = Math.min(L, W) / 8; g.fillStyle = '#2b2b2e'; for (let i = 0; i < 64; i++) if ((i + (i >> 3)) % 2) g.fillRect(-4 * q + (i % 8) * q, -4 * q + (i >> 3) * q, q, q); }
    g.restore();
  }
}
function paintMarche(g) { // pavés clairs, « frissons » rappelant la brise du lac, bande de plage côté lac
  const { at, U0, U1, V0, V1 } = MARCHE; g.save(); g.fillStyle = '#d9d4c9'; g.fill(MARCHE.path); g.clip(MARCHE.path);
  g.strokeStyle = 'rgba(120,115,105,0.22)'; g.lineWidth = 1.4; g.lineCap = 'round';
  for (let s = U0 + 4; s < U1 - 18; s += 5) { g.beginPath(); for (let t = V0; t <= V1; t += 2) { const [x, y] = at(s + Math.sin(t * 0.18 + s * 0.07) * 1.8, t); g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = '#c8b996'; g.beginPath(); for (const [s, t] of [[U1 - 20, V0], [U1, V0], [U1, V1], [U1 - 20, V1]]) g.lineTo(...at(s, t)); g.fill(); // bosquet nord (gravier)
  g.fillStyle = '#e8d6a6'; g.beginPath(); for (const [s, t] of [[U0, V0 + 15], [U0 + 7, V0 + 15], [U0 + 7, V1 - 20], [U0, V1 - 20]]) g.lineTo(...at(s, t)); g.fill(); // plage
  g.restore();
}
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
// ---------- voies ferrées : ballast de cailloux, traverses, deux rails d'acier (écart 1,44 m) ----------
const fileDeRails = ls => { const out = new Path2D(); for (const l of ls) for (const d of [-0.75, 0.75]) l.forEach(([x, y], i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, X = x - (b[1] - a[1]) / n * d, Y = y + (b[0] - a[0]) / n * d; i ? out.lineTo(X, Y) : out.moveTo(X, Y); }); return out; };
const RAILS = fileDeRails(M.rails), RAILS_PONT = fileDeRails(M.railBridges || []);
function ballast(g, axe) {
  g.save(); g.lineJoin = 'round'; g.lineCap = 'butt'; g.setLineDash([]);
  g.lineWidth = 4.2; g.strokeStyle = '#a39b8f'; g.stroke(axe); g.lineWidth = 3.4; g.strokeStyle = '#8e867b'; g.stroke(axe); // talus puis ballast, unis (le motif de cailloux faisait du bruit)
  g.setLineDash([0.26, 0.34]); g.lineWidth = 2.5; g.strokeStyle = '#6f665c'; g.stroke(axe); // traverses
  g.restore();
}
function railsAcier(g, rails) { g.save(); g.setLineDash([]); g.lineWidth = 0.24; g.strokeStyle = '#4a3a31'; g.stroke(rails); g.lineWidth = 0.11; g.strokeStyle = '#d5dadd'; g.stroke(rails); g.restore(); }
const paintGround = (...a) => { for (const _ of peindreSol(...a)); };
function* peindreSol(g, onWater, g2) { // par étapes (yield) : solCache en fait une par image, sans à-coup
  // onWater : animation de l'eau, peinte avant les routes pour passer sous les ponts
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = '#c3bcab'; g.fillRect(0, 0, GW, GH);
  for (const [c, p] of GROUND.areas) { g.fillStyle = c; g.fill(p); }
  if (MARCHE) paintMarche(g);
  yield;
  g.fillStyle = 'rgba(126,160,92,0.9)'; g.fill(JARDINS, 'evenodd'); // jardins vus du ciel (SWISSIMAGE)
  yield;
  g.fillStyle = '#23608f'; g.fill(lakePath); // lac : du turquoise des hauts-fonds au bleu profond
  g.save(); g.clip(lakePath); g.strokeStyle = 'rgba(92,178,190,0.11)'; for (const w of [150, 115, 85, 60, 40, 25, 13, 6]) { g.lineWidth = w; g.stroke(GROUND.shore); } g.restore();
  yield;
  g.fillStyle = '#3d82b3'; g.fill(GROUND.water); g.strokeStyle = '#2e6f9c'; g.lineWidth = 0.6; g.stroke(GROUND.water); // Veveyse, ruisseaux, bassins
  for (const [c, w, p] of GROUND.streams) { g.strokeStyle = c; g.lineWidth = +w; g.stroke(p); }
  g.fillStyle = '#8d8a82'; for (const [x, y, a] of tombes) { g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-0.5, -1, 1, 2); g.fillStyle = '#a9a69d'; g.fillRect(-0.4, -0.85, 0.8, 1.6); g.fillStyle = '#8d8a82'; g.restore(); } // dalles des tombes
  yield;
  paintTerrains(g);
  yield;
  if (onWater) onWater();
  if (g2 && opts.relief) paintRelief(g);
  yield;
  if (g2) { g = g2; g.lineCap = g.lineJoin = 'round'; } // cache du rendu : ce qui passe sur l'eau va sur le 2e calque
  g.strokeStyle = '#9cc3d9'; g.lineWidth = 1.2; g.stroke(GROUND.shore);
  g.fillStyle = g.strokeStyle = AREA.pier; g.fill(pierFill); g.lineWidth = 4; g.stroke(pierLine);
  yield;
  ballast(g, GROUND.rails); // avant les rues : aux passages à niveau, seul l'acier traverse le bitume
  for (const [c, w, p] of GROUND.foot) { g.strokeStyle = c; g.lineWidth = +w; g.stroke(p); yield; }
  for (const [c, w, p] of GROUND.curb) { g.strokeStyle = c; g.lineWidth = +w; g.stroke(p); yield; }
  for (const [c, w, p] of GROUND.road) { g.strokeStyle = c; g.lineWidth = +w; g.stroke(p); yield; }
  g.setLineDash([3, 4]); g.lineWidth = 0.25; g.strokeStyle = '#ece6c8'; g.stroke(GROUND.mid);
  g.setLineDash([0.3, 0.5]); g.lineWidth = 1.8; g.strokeStyle = '#857463'; g.stroke(GROUND.steps);
  if (!onWater) for (const [, w, p] of GROUND.ug) { g.strokeStyle = 'rgba(20,18,26,0.6)'; g.lineWidth = +w + 1; g.stroke(p); g.strokeStyle = 'rgba(20,18,26,0.45)'; g.lineWidth = +w; g.stroke(p); } // minicarte seulement : en jeu, la couverture est peinte par-dessus les véhicules (render)
  yield;
  // bouches des souterrains : la rue plonge dans l'ombre, puis un linteau
  g.lineCap = 'butt'; g.setLineDash([]);
  for (const b of bouches) { for (const [r, [x, y]] of (b.rues || []).slice(0, 2)) for (const [w, c] of r.car ? [[r.w + 3, '#d2cbbb'], [r.w, r.pz ? '#b9ad98' : r.k === 'living_street' ? '#7c766d' : '#505157']] : [[r.w, r.k === 'steps' ? '#857463' : '#dccfb2']]) {
      g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(b.x, b.y); g.stroke(); }
    for (const [d, a] of [[2.4, 0.2], [1.6, 0.3], [0.8, 0.4]]) { g.strokeStyle = `rgba(16,14,22,${a})`; g.lineWidth = b.w; g.beginPath(); g.moveTo(b.x - b.ux * d, b.y - b.uy * d); g.lineTo(b.x, b.y); g.stroke(); }
    g.strokeStyle = '#8d877c'; g.lineWidth = b.w + 1; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x + b.ux * 0.6, b.y + b.uy * 0.6); g.stroke(); }
  g.lineCap = 'butt'; railsAcier(g, RAILS);
  yield;
  // ponts du train : le sol normal continue sous les voies, la rue disparaît dessous
  g.lineWidth = 8.5; g.strokeStyle = '#8d877c'; g.stroke(railBridges); g.lineWidth = 0.5; for (const b of railPonts) g.stroke(b.path);
  g.fillStyle = g.strokeStyle = '#c3bcab'; g.lineWidth = 8; g.stroke(railBridges); for (const b of railPonts) g.fill(b.path);
  const voies = (axe, rails) => { ballast(g, axe); railsAcier(g, rails); }; voies(railBridges, RAILS_PONT); g.save(); { const c = new Path2D(); for (const b of railPonts) c.addPath(b.path); g.clip(c); } voies(GROUND.rails, RAILS); g.restore(); g.lineCap = 'round';
  for (const r of carRoads) if (r.br) { // pont routier : parapets puis chaussée, par-dessus les voies
    g.lineCap = 'butt'; g.lineWidth = r.w + 2; g.strokeStyle = '#77736c'; g.stroke(roadPath(r));
    g.lineWidth = r.w; g.strokeStyle = '#505157'; g.stroke(roadPath(r)); g.lineCap = 'round';
  }
  yield;
  if (opts.relief && !g2) paintRelief(g);
  else if (opts.relief) { // calque transparent : l'ombrage ne doit teinter que ce qui est peint (sinon il voile toute la ville)
    const t = document.createElement('canvas'); t.width = g.canvas.width; t.height = g.canvas.height; t.getContext('2d').drawImage(g.canvas, 0, 0);
    paintRelief(g); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(t, 0, 0); g.restore(); t.width = 0; }
  yield;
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
  const zAt = (pn, x, y) => { const [a] = pn.pts; return a[2] - (pn.n[0] * (x - a[0]) + pn.n[1] * (y - a[1])) / Math.max(0.1, pn.n[2]); };
  // volumes 3D de 2018 : si le bâtiment a changé depuis (trous dans le toit), on renvoie null et il est dessiné en bloc simple avec ses façades
  { const xs = b.p.map(q => q[0]), ys = b.p.map(q => q[1]), X = Math.min(...xs), Y = Math.min(...ys), W = Math.max(...xs) - X, D = Math.max(...ys) - Y; let n = 0, ok = 0;
    for (let i = 0.5; i < 14; i++) for (let j = 0.5; j < 14; j++) { const x = X + W * i / 14, y = Y + D * j / 14; if (inPoly(x, y, b.p)) { n++; if (pans.some(pn => pn.z > 2.5 && inPoly(x, y, pn.pts))) ok++; } }
    if (ok < n * 0.7) return null; }
  // bords partagés par deux pans (faîtages, noues) : pas de mur dessous
  const key = (a, c) => `${a[0].toFixed(1)},${a[1].toFixed(1)},${a[2].toFixed(0)}|${c[0].toFixed(1)},${c[1].toFixed(1)},${c[2].toFixed(0)}`, seen = new Map();
  for (const pn of pans) pn.pts.forEach((q, i) => { const k = key(q, pn.pts[(i + 1) % pn.pts.length]); seen.set(k, (seen.get(k) || 0) + 1); });
  for (const pn of pans) pn.pts.forEach((q, i) => {
    const r = pn.pts[(i + 1) % pn.pts.length];
    if (seen.has(key(r, q)) || q[2] + r[2] < 1) return;
    const dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1, nx = dy / l * pn.sgn, ny = -dx / l * pn.sgn;
    const mx = (q[0] + r[0]) / 2, my = (q[1] + r[1]) / 2, top = (q[2] + r[2]) / 2; let z0 = 0; // le mur part du toit voisin plus bas, ou du sol ; caché par un toit voisin aussi haut : pas de mur
    for (const o of pans) if (o !== pn && inPoly(mx + nx * 0.4, my + ny * 0.4, o.pts)) z0 = Math.max(z0, zAt(o, mx + nx * 0.4, my + ny * 0.4));
    if (z0 > top - 0.3) return;
    (pn.walls ||= []).push({ q, r, nx, ny, mx, my, z0, l, col: shade(wall, 0.6 + 0.35 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1])) });
  });
  pans.sort((a, c) => a.z - c.z);
  // détails inventés mais plausibles : cheminées (fument parfois), velux, clims, paraboles
  const deco = [];
  const spot = (pn, high) => {
    const xs = pn.pts.map(q => q[0]), ys = pn.pts.map(q => q[1]); let best = null;
    for (let k = 0; k < 12; k++) {
      const x = Math.min(...xs) + R() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + R() * (Math.max(...ys) - Math.min(...ys));
      if (inPoly(x, y, pn.pts) && inPoly(x + 0.8, y + 0.8, pn.pts) && inPoly(x - 0.8, y - 0.8, pn.pts) && (!best || !high || zAt(pn, x, y) > best[2])) best = [x, y, zAt(pn, x, y)];
      if (best && !high) break;
    }
    return best;
  };
  let chim = 0, clims = 0; const gris = TILES.indexOf(tile) > 3; // une cheminée au plus, rare sur les toits gris
  for (const pn of [...pans].sort((a, b) => b.area - a.area)) {
    if (pn.flat) {
      if (pn.area > 150 && !clims && R() < 0.35) { const s = spot(pn); if (s) clims++, deco.push({ t: 'box', x: s[0], y: s[1], z: s[2], w: 1 + R() * 0.8, d: 0.7 + R() * 0.5, h: 0.6 + R() * 0.4, col: '#c9c9c4' }); }
      if (pn.area > 80 && R() < 0.05) { const s = spot(pn); if (s) deco.push({ t: 'dish', x: s[0], y: s[1], z: s[2] + 0.6 }); }
    } else if (pn.area > 10) {
      if (!chim && R() < (gris ? 0.04 : 0.16)) { const s = spot(pn, true); if (s) { chim++; deco.push({ t: 'box', x: s[0], y: s[1], z: s[2] - 0.3, w: 0.6 + R() * 0.5, d: 0.5 + R() * 0.3, h: 1.2 + R() * 0.6, rot: Math.atan2(pn.n[1], pn.n[0]), col: ['#8a4a3a', '#9a8f84', '#7d6a5c'][R() * 3 | 0], top: '#3a2a26', smoke: R() < 0.3, ph: R() }); } }
      if (pn.area > 30 && R() < (gris ? 0.08 : 0.18)) { const s = spot(pn); if (s) deco.push({ t: 'velux', pn, x: s[0], y: s[1] }); }
      if (R() < 0.02) { const s = spot(pn); if (s) deco.push({ t: 'dish', x: s[0], y: s[1], z: s[2] + 0.4 }); }
    }
  }
  return { pans, deco, zAt };
}
const blds = M.buildings.map(b => {
  let p = b.p, area = 0;
  for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; area += x1 * y2 - x2 * y1; }
  if (area < 0) p = [...p].reverse();
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), wall = WALLS[b.c % WALLS.length];
  const edges = p.map((q, i) => {
    const r = p[(i + 1) % p.length], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1;
    const nx = dy / l, ny = -dx / l; // normale extérieure
    return { nx, ny, l, mx: (q[0] + r[0]) / 2, my: (q[1] + r[1]) / 2, col: shade(wall, 0.6 + 0.35 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1])) };
  });
  const mesh = b.r && roofMesh(b, wall), roof = b.r && !mesh && b.r.every(r => r[2] > 0.97) ? FLAT[b.c % FLAT.length] : ROOFS[b.c]; // toit plat resté sans volume 3D : pas de tuiles
  return { p, h: b.h, edges, roof, rim: shade(roof, 0.7), mesh,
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
const busCases = new Map(), caseDe = (x, y) => (x / 20 | 0) * 4096 + (y / 20 | 0); // carrefours rangés par cases de 20 m
for (const n of busNodes) { const k = caseDe(...PTS[n]); busCases.has(k) ? busCases.get(k).push(n) : busCases.set(k, [n]); }
function snap(x, y) { let b = null, bd = 10; for (const n of [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => busCases.get(caseDe(x + i * 20, y + j * 20)) || []))) { const d = Math.hypot(PTS[n][0] - x, PTS[n][1] - y); if (d < bd) { bd = d; b = n; } } return b; }
function shortest(a, b, max = 1500) {
  const dist = new Map([[a, 0]]), prev = new Map(), heap = [[0, a]];
  while (heap.length) {
    let mi = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[mi][0]) mi = i;
    const [d, u] = heap.splice(mi, 1)[0];
    if (u === b) { const out = [b]; let k = b; while (k !== a) out.unshift(k = prev.get(k)); return [d, out]; }
    if (d > dist.get(u) || d > max) continue;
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

// ---------- zones dessinées dans le tableau de bord (ville.js) ----------
const dansZone = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const boiteZone = p => [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))];
function tablesDe(z) { // tables en quinconce tous les 3,3 m dans la zone, sur le sol praticable hors chaussée (8 au plus)
  const [x0, y0, x1, y1] = boiteZone(z.pts), t = [];
  for (let y = y0 + 1.6, r = 0; y < y1; y += 3.3, r++) for (let x = x0 + 1.6 + (r % 2) * 1.6; x < x1; x += 3.3) if (dansZone(x, y, z.pts) && walkable(x, y) && !(cell(x, y) & ROAD) && !(M.stops || []).some(s => Math.hypot(s.x - x, s.y - y) < 4.5)) t.push([x, y]); // pas dans un abribus
  t.sort((a, b) => a[0] - b[0]); return t.length > 8 ? t.filter((_, i) => i * 8 % t.length < 8) : t; // trop de place : réparties sur toute la zone
}
// ---------- terrasses de café : zones « terrasse » du tableau de bord, sinon tables relevées à la main (Bachibouzouk, Bout du Monde), obstacles ----------
const TERRASSES = zonesDe('terrasse').length ? zonesDe('terrasse').flatMap(z => tablesDe(z).map(([x, y]) => ({ lieu: /bachi/i.test(z.nom) ? 'bachi' : 'monde', x, y }))) : [['bachi', [[443, 1938.3], [446.2, 1939.2], [445.6, 1935.6], [449, 1936.6], [448.4, 1933], [451.8, 1933.8]]],
  ['monde', [[1355.9, 2242.8], [1359, 2244], [1362.1, 2245.2], [1348.2, 2240.8], [1345, 2239.5], [1357.4, 2245.3]]]]
  .flatMap(([lieu, l]) => l.filter(([x, y]) => walkable(x, y) && !(cell(x, y) & ROAD)).map(([x, y]) => ({ lieu, x, y })));
for (const { x, y } of TERRASSES) for (const [dx, dy] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) grid[(y + dy | 0) * GW + (x + dx | 0)] |= BUILD;
