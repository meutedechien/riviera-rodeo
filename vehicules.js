'use strict';
// Riviera Rodéo — véhicules (partie 2/8, voir CLAUDE.md)
// ---------- véhicules ----------
const TYPES = {
  car:  { l: 4.3, w: 1.9, acc: 12, brake: 26, max: 28, drag: 0.4, turn: 2.5, grip: 8, cruise: 9 },
  van:  { l: 5.3, w: 2.1, acc: 8, brake: 20, max: 23, drag: 0.45, turn: 2.1, grip: 7, cruise: 8 },
  truck: { l: 8, w: 2.4, acc: 6, brake: 15, max: 18, drag: 0.5, turn: 1.7, grip: 6, cruise: 7, nom: 'le camion', hud: 'Camion' },
  bus:  { l: 11, w: 2.55, acc: 5, brake: 14, max: 17, drag: 0.5, turn: 1.4, grip: 6, cruise: 7 },
  bike: { l: 1.8, w: 0.6, acc: 9, brake: 18, max: 26, drag: 0.35, turn: 3.2, grip: 10, cruise: 8, prog: 1 },
  moto: { l: 2.1, w: 0.8, acc: 15, brake: 22, max: 32, drag: 0.35, turn: 3, grip: 9, cruise: 10, nom: 'la moto', hud: 'Moto' },
  skate: { l: 1, w: 0.4, acc: 7, brake: 12, max: 9, drag: 0.22, turn: 3.6, grip: 5, cruise: 6, nom: 'la planche', hud: 'Planche' }, // caché : gagné au ping-pong
  boat: { l: 6, w: 2.4, acc: 6, brake: 6, max: 16, drag: 0.5, turn: 1.3, grip: 1.5 },
};
const COLORS = ['#d8402f', '#2f6fd2', '#e8c42a', '#f0f0ec', '#26272b', '#3ba55c', '#8d4fd1', '#e07b28', '#7fb8d8', '#9a2a3c'];
const vehicles = [], leger = v => v?.type === 'bike' || v?.type === 'skate'; // léger : on tombe si on est percuté, pas de moteur, pas de taxi
// ---------- garages : stations-service et garages pour les voitures, magasins de vélos pour les vélos ----------
const MOTIFS = { car: [['', 'Aucun'], ['bandes', 'Bandes'], ['flammes', 'Flammes'], ['damier', 'Damier'], ['pois', 'Pois'], ['eclair', 'Éclairs']],
  bike: [['', 'Aucun'], ['panier', 'Panier'], ['fanion', 'Fanion'], ['fluo', 'Pneus fluo'], ['remorque', 'Remorque (gros objets)']] };
const PAINT = ['#d8402f', '#e07b28', '#e8c42a', '#3ba55c', '#2f6fd2', '#7fb8d8', '#8d4fd1', '#e85aa8', '#f0f0ec', '#26272b', '#9a2a3c', '#c0c4c8'];
let garageDiv = null, garageNear = null, garages = null;
const garageBtn = document.createElement('div'); // proposition : touche G ou toucher le bouton
garageBtn.style.cssText = 'position:fixed;left:50%;bottom:22%;transform:translateX(-50%);background:rgba(22,24,30,.55);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.22);color:#fff;font:600 13px system-ui;padding:7px 13px;border-radius:18px;cursor:pointer;z-index:6;display:none;user-select:none;-webkit-user-select:none';
let promptAct = null; // bulle d'action contextuelle (garage, monter, descendre, ping-pong) : touche ou toucher
garageBtn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); promptAct?.(); }); document.body.appendChild(garageBtn);
const garageOpen = () => { if (garageNear && !garageDiv) { garageBtn.style.display = 'none'; openGarage(...garageNear); } };
addEventListener('keydown', e => { if (e.code === 'KeyG' && garageNear) garageOpen(); });
function garageCheck(v) {
  const kind = v && (v.type === 'car' || v.type === 'van' ? 'car' : v.type === 'bike' ? 'bike' : null);
  garages ||= { car: places.filter(p => /^(fuel|car_wash|shop:car_repair|shop:car)$/.test(p.k)), bike: places.filter(p => /^(shop:bicycle|bicycle_rental)$/.test(p.k)) }; // triés une fois (avant : 1 000 lieux et une regex à chaque image)
  const g = kind && garages[kind].find(p => ecart(p) < 14);
  const sp = v ? Math.hypot(v.vx, v.vy) : 0;
  garageNear = g && sp < 1.5 ? [v, kind, g] : null;
  if (garageDiv && (!g || sp > 3)) { garageDiv.remove(); garageDiv = null; }
  const T = k => TOUCH ? 'Toucher' : k, nv = !v && nearVehicle();
  const NOM = { boat: 'le bateau', bus: 'le bus', bike: 'le vélo', van: 'la camionnette' };
  const [txt, act] = showHelp || ex.on || garageDiv || epure && v ? [] : garageNear ? [`🔧 ${T('G')} : modifier ${kind === 'car' ? 'la voiture' : 'le vélo'}`, garageOpen]
    : !v && pongTable() ? [`🏓 ${T('Espace')} : accepter le défi ping-pong`, () => startMatch(pongTable())]
    : mission?.match ? [`🏓 ${T('Espace')} : frapper${TOUCH ? '' : ' · E : abandonner'}`, pongHit]
    : nv ? [`🚪 ${T('E')} : ${nv.ai ? 'emprunter' : 'monter dans'} ${NOM[nv.type] || TYPES[nv.type].nom || 'la voiture'}`, toggleVehicle]
    : v && sp < 0.4 ? [`🚪 ${T('E')} : descendre`, toggleVehicle] : [];
  promptAct = act || null;
  if (garageBtn.textContent !== (txt || '')) garageBtn.textContent = txt || '';
  const show = txt ? 'block' : 'none'; if (garageBtn.style.display !== show) garageBtn.style.display = show;
}
function openGarage(v, kind, g) {
  const d = garageDiv = document.createElement('div'); document.body.appendChild(d);
  d.style.cssText = (innerWidth > innerHeight ? 'position:fixed;left:12px;top:50%;transform:translateY(-50%);max-height:92vh;' : 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);max-height:44vh;') + 'overflow:auto;width:min(340px,92vw);background:rgba(18,20,26,.94);color:#eee;font:14px system-ui;border:1px solid #555;border-radius:12px;padding:14px;z-index:6;user-select:none;-webkit-user-select:none';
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
    sound.clic(); draw(); };
  draw();
}
const newVehicle = (type, x, y, a, color) => ({ type, x, y, a, vx: 0, vy: 0, l: TYPES[type].l, w: TYPES[type].w, color: color || pick(COLORS), ai: null });
const enCargo = v => Object.assign(v, { m: 'cargo', l: 2.6, w: 0.85, charge: pick(['enfants', 'colis', 'legumes', 'chien', 'vide']) }); // biporteur : caisse à l'avant
function poserSkate() { // la planche (une seule) à côté du joueur, dans un sens où elle tient
  const v = vehicles.find(o => o.type === 'skate') || newVehicle('skate', 0, 0, 0, '#e85aa8'), a0 = player.a;
  const s = nearest(player.x, player.y, (x, y) => [0, 0.8, -0.8, 1.57].some(d => fits(v, x, y, a0 + d) && (v.a = a0 + d, true)), 6); if (!s) return null;
  [v.x, v.y] = s; v.vx = v.vy = 0; if (!vehicles.includes(v)) vehicles.push(v); return v;
}
function sortirSkate() { // K ou menu : sort la planche et monte dessus, ou la range
  if (!opts.skate || ex.on || player.down > 0 || mission?.match) return;
  const v = player.inV; if (v && v.type !== 'skate') return banner('Descends d\'abord de ton véhicule.');
  if (v) { vehicles.splice(vehicles.indexOf(v), 1); player.inV = null; return; }
  const s = poserSkate(); if (!s) return banner('Pas assez de place ici pour la planche.');
  player.inV = s; player.x = s.x; player.y = s.y; sound.pickup();
}
function fits(v, x, y, a) {
  const c = Math.cos(a), s = Math.sin(a), ok = v.type === 'boat' ? sailable : v.sous ? (x, y) => walkable(x, y) && (underTunnel(x, y) || presBouche(x, y)) : (x, y) => walkable(x, y) && !(cell(x, y) & GUE); // sous terre : on ne ressort que par une bouche ; pas de véhicule dans la rivière // sous terre : on ne ressort que par une bouche
  for (const [u, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const lx = u * v.l / 2, ly = w * v.w / 2;
    if (!ok(x + lx * c - ly * s, y + lx * s + ly * c)) return false;
  }
  return true;
}
const crowded = (x, y, r) => vehicles.some(o => Math.hypot(o.x - x, o.y - y) < r);
function park(r, t) {
  const i = Math.min(r.p.length - 2, (t * (r.p.length - 1)) | 0), [ax, ay] = xy(r.p[i]), [bx, by] = xy(r.p[i + 1]);
  const a = Math.atan2(by - ay, bx - ax), f = Math.random(), off = r.w / 2 + 0.8; // à cheval sur le trottoir : la voie reste libre pour le trafic
  const x = ax + (bx - ax) * f - Math.sin(a) * off, y = ay + (by - ay) * f + Math.cos(a) * off;
  const v = newVehicle(Math.random() < 0.2 ? 'van' : 'car', x, y, a);
  if (x < 5 || y < 5 || x > GW - 5 || y > GH - 5 || !fits(v, x, y, a) || crowded(x, y, 6)) return null;
  vehicles.push(v); return v;
}
// ---------- parkings : surfaces d'OpenStreetMap ; les places sont déduites de leur forme ----------
function placesDe({ p }) { // → [x, y, angle] de chaque place
  let th = 0, best = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]); if (l > best) { best = l; th = Math.atan2(r[1] - q[1], r[0] - q[0]); } });
  const c = Math.cos(th), s = Math.sin(th), U = p.map(q => q[0] * c + q[1] * s), V = p.map(q => q[1] * c - q[0] * s);
  const u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), W = v1 - v0, out = [], surRue = (x, y) => cell(x, y) & ROAD;
  const tenter = (x, y, a, rue) => { const k = Math.cos(a), m = Math.sin(a); if (!inPoly(x, y, p) || surRue(x, y) || M.marche && inPoly(x, y, M.marche)) return; // la nouvelle Place du Marché n'est plus un parking
    if (!rue) for (const [f, g] of [[2, 0.8], [2, -0.8], [-2, 0.8], [-2, -0.8]]) { const X = x + f * k - g * m, Y = y + f * m + g * k; if (!inPoly(X, Y, p) || surRue(X, Y)) return; }
    out.push([x, y, a]); };
  if (W < 8.5) { // bande le long d'une rue : en file si elle est étroite, sinon en épi droit
    const file = W < 3.8, pas = file ? 6 : 2.7, v = (v0 + v1) / 2; for (let u = u0 + pas / 2; u <= u1 - pas / 2 + 0.1; u += pas) tenter(u * c - v * s, u * s + v * c, file ? th : th + Math.PI / 2, true);
  } else { // rangées de part et d'autre des allées : 5 m de place, 6 m d'allée
    for (let v = v0 + 2.7, k = 0; v < v1 - 2; v += k++ % 2 ? 5 : 11) for (let u = u0 + 1.5; u < u1 - 1; u += 2.7) tenter(u * c - v * s, u * s + v * c, th + Math.PI / 2 + (k % 2 ? Math.PI : 0));
  }
  return out;
}
function livrer(p) { // livraison en cours : camion ou camionnette à cheval sur le trottoir devant un commerce, feux de détresse allumés
  let b = null, bd = 30;
  for (const r of carRoads) if (!r.ug && !r.tu && r.w >= 5) for (let i = 1; i < r.p.length; i++) { const A = xy(r.p[i - 1]), B = xy(r.p[i]), L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, t = clamp(((p.x - A[0]) * (B[0] - A[0]) + (p.y - A[1]) * (B[1] - A[1])) / L / L, 0, 1), d = Math.hypot(A[0] + (B[0] - A[0]) * t - p.x, A[1] + (B[1] - A[1]) * t - p.y); if (d < bd) { bd = d; b = [r, A, B, t * L, L]; } }
  if (!b) return false;
  const [r, A, B, t0, L] = b, a = Math.atan2(B[1] - A[1], B[0] - A[0]), camion = Math.random() < 0.5;
  for (const dt of [0, 6, -6, 12, -12]) for (const off of [1.15, 1.6, 0.9]) { const t = t0 + dt, o = r.w / 2 + off; if (t < 4 || t > L - 4) continue;
    const x = A[0] + Math.cos(a) * t - Math.sin(a) * o, y = A[1] + Math.sin(a) * t + Math.cos(a) * o, v = newVehicle(camion ? 'truck' : 'van', x, y, a, pick(['#f0f0ec', '#e8c42a', '#2f6fd2', '#6b4226', '#3ba55c', '#d8402f']));
    if (fits(v, x, y, a) && !crowded(x, y, 8)) { // de 1 à 12 colis, éparpillés derrière et côté trottoir, jamais dans un mur ni au milieu de la route
      v.colis = Array.from({ length: 1 + (Math.random() ** 1.5 * 12 | 0) }, () => { const cote = Math.random() < 0.3; return { x: cote ? rnd(-v.l / 2, v.l / 4) : -v.l / 2 - 0.9 - Math.random() ** 1.4 * 4, y: cote ? v.w / 2 + rnd(0.5, 1.6) : rnd(-v.w * 0.3, v.w / 2 + 1.2), s: rnd(0.3, 0.85), r: rnd(0.7, 1.5), a: rnd(-0.8, 0.8), c: pick(['#b98a55', '#c79a63', '#a5764a', '#d6b483', '#e9e4d8', '#7fa7c9']) }; })
        .filter(k => walkable(x + Math.cos(a) * k.x - Math.sin(a) * k.y, y + Math.sin(a) * k.x + Math.cos(a) * k.y));
      v.livre = true; vehicles.push(v); return true; } }
  return false;
}
const laneOff = (v, r) => r.ow && v.type !== 'bike' ? 0 : v.type === 'bike' ? r.w / 2 - 0.7 : Math.min(r.w / 4, 1.7);
function parkBike(r) { // vélo posé au bord du trottoir
  const i = (Math.random() * (r.p.length - 1)) | 0, [ax, ay] = xy(r.p[i]), [bx, by] = xy(r.p[i + 1]);
  const a = Math.atan2(by - ay, bx - ax), f = Math.random(), off = (r.w / 2 + 0.9) * (Math.random() < 0.5 ? 1 : -1);
  const x = ax + (bx - ax) * f - Math.sin(a) * off, y = ay + (by - ay) * f + Math.cos(a) * off;
  const v = newVehicle('bike', x, y, a + Math.PI / 2, pick(['#1f8a70', '#d8402f', '#2f6fd2', '#26272b', '#e8c42a']));
  if (Math.random() < 0.15) enCargo(v);
  if (x < 5 || y < 5 || x > GW - 5 || y > GH - 5 || !fits(v, x, y, v.a) || crowded(x, y, 2.5)) return null;
  vehicles.push(v); return v;
}
const sirene = v => v.urgence && (v.ai || v === player.inV) && (performance.now() / 1000 + (v.ph || 0)) % 120 < 35; // en intervention 35 s toutes les 2 min, pas en continu
function placeAI(v, farFrom, start, near = farFrom) { // near : on reste autour du joueur (la ville est grande)
  for (let k = 0; k < 400; k++) {
    const ri = v.line ? (start ? Math.min(k >> 3, v.line.route.length - 2) : (Math.random() * (v.line.route.length - 1)) | 0) : 0;
    const [a, b] = v.line ? [v.line.route[ri], v.line.route[ri + 1]] : pick(carEdges);
    const r = edgeRoad.get(a + ',' + b);
    if (!r || !((v.line ? busAdj : carAdj).get(a) || []).includes(b) || !onMap(a) || !onMap(b)) continue;
    const [x, y] = lanePoint(b, a, -laneOff(v, r)); // départ au début du tronçon, côté droit
    if (farFrom && Math.hypot(x - farFrom.x, y - farFrom.y) < 110) continue;
    if (near && !v.line && k < 380 && Math.hypot(x - near.x, y - near.y) > 220) continue;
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

const parkRoads = carRoads.filter(r => !r.ug && r.w >= 5 && r.k !== 'primary');
const CITY = Math.min(8, GW * GH / 335000); // taille de la carte par rapport à la petite zone de test
// vélos de Vélocité, rangés le long des façades de la rue des Jardins de part et d'autre de l'entrée (points relevés sur la carte)
const PORTE_VELO = [435.3, 1973];
{ const pl = []; // six vélos + deux vélos cargo, les places les plus proches de l'entrée, chacun sa couleur
  for (const [[ax, ay], [bx, by]] of [[[437, 1970.2], [433.5, 1976.4]], [[433.5, 1977.3], [424, 1993.8]]]) { const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
    for (let t = 0.4; t < L; t += 0.95) { const X = ax + ux * t, Y = ay + uy * t; if (Math.hypot(X - PORTE_VELO[0], Y - PORTE_VELO[1]) >= 1.5) pl.push([X, Y, ux, uy]); } }
  pl.sort((p, q) => Math.hypot(p[0] - PORTE_VELO[0], p[1] - PORTE_VELO[1]) - Math.hypot(q[0] - PORTE_VELO[0], q[1] - PORTE_VELO[1]));
  const cols = ['#ff8a1f', '#2f7fd8', '#d8232a', '#24a35a', '#f0f0ec', '#8e44ad', '#f2c230', '#1f8a5b']; let n = 0;
  for (const [X, Y, ux, uy] of pl) { if (n >= 8) break;
    const a = Math.atan2(uy, ux) + Math.PI / 2 + rnd(-0.08, 0.08), v = newVehicle('bike', 0, 0, a, cols[n]); if (n >= 6) enCargo(v);
    for (const d of [1.5, 1.8, 2.1]) { v.x = X - uy * d; v.y = Y + ux * d; if (fits(v, v.x, v.y, a)) { vehicles.push(v); n++; break; } } } }
for (const a of M.areas) if (a.k === 'parking') for (const [x, y, d] of placesDe(a)) if (Math.random() < 0.62) { // parkings remplis aux deux tiers
  const v = newVehicle(Math.random() < 0.1 ? 'van' : 'car', x, y, d + (Math.random() < 0.3 ? Math.PI : 0)); if (fits(v, x, y, v.a) && !crowded(x, y, 2.5)) vehicles.push(v); }
{ const c = M.pois.filter(p => /^(shop|restaurant|cafe|bakery|pharmacy|supermarket)/.test(p.k)); for (let n = 0, t = 0; n < 1.7 * CITY && t < 400 && c.length; t++) if (livrer(pick(c))) n++; }
for (let n = 0, t = 0; n < 14 * CITY && t < 40000; t++) if (park(pick(parkRoads), Math.random())) n++;
// une voiture garée tout près du départ
{
  const near = parkRoads.map(r => [Math.min(...r.p.map(i => Math.hypot(xy(i)[0] - sx, xy(i)[1] - sy))), r]).sort((a, b) => a[0] - b[0]);
  outer: for (const [, r] of near.slice(0, 10)) for (let k = 0; k < 30; k++) {
    const v = park(r, Math.random());
    if (v) { if (Math.hypot(v.x - sx, v.y - sy) < 40) { v.color = '#d8402f'; v.type = 'car'; v.l = TYPES.car.l; v.w = TYPES.car.w; break outer; } vehicles.pop(); }
  }
}
for (const l of busLines) { const v = newVehicle('bus', 0, 0, 0, '#2b8bc4'); v.line = l; if (placeAI(v, player)) vehicles.push(v); }
for (let n = 0; n < (RV.velos ?? 10); n++) { const v = newVehicle('bike', 0, 0, 0, pick(['#1f8a70', '#d8402f', '#2f6fd2', '#e8c42a'])); if (n % 3 === 0) enCargo(v); if (placeAI(v, player)) vehicles.push(v); }
for (let n = 0, t = 0; n < 25 * CITY && t < 30000; t++) if (parkBike(pick(parkRoads))) n++;
// un vélo juste à côté du départ
for (let t = 0; t < 400; t++) { const r = pick(parkRoads); if (r.p.some(i => Math.hypot(xy(i)[0] - sx, xy(i)[1] - sy) < 40)) { const b = parkBike(r); if (b && Math.hypot(b.x - sx, b.y - sy) < 30) break; if (b) vehicles.pop(); } }
for (let n = 0; n < (RV.trafic ?? 50); n++) { const h = Math.random(), v = newVehicle(h < 0.03 ? 'truck' : h < 0.15 ? 'van' : 'car', 0, 0, 0); if (placeAI(v, player)) vehicles.push(v); }
// services et motos : police, poste, ambulance, pompiers (gyrophares une fois sur deux), motos
for (const [type, m, col, n] of [['car', 'police', '#f4f4f0', 2], ['van', 'poste', '#ffcc00', 2], ['van', 'ambulance', '#f4f4f0', 1], ['truck', 'pompiers', '#c8201e', 1], ['moto', 0, 0, RV.motos ?? 5]].map(([t, m, c, n]) => [t, m, c, m ? Math.round(n * (RV.services ?? 100) / 100) : n]))
  for (let k = 0; k < n; k++) { const v = newVehicle(type, 0, 0, 0, col || pick(['#26272b', '#d8402f', '#2f6fd2', '#e8c42a', '#c0c4c8'])); if (m) { v.m = m; v.urgence = m !== 'poste' && k % 2 === 0; v.ph = Math.random() * 120; } if (placeAI(v, player)) vehicles.push(v); }
for (let n = 0, t = 0; n < 6 && t < 20000; t++) {
  const x = rnd(0, GW), y = rnd(0, GH), v = newVehicle('boat', x, y, rnd(0, 6.28), pick(['#f4f4f0', '#e8c42a', '#d8402f']));
  if (!fits(v, x, y, v.a) || crowded(x, y, 12)) continue;
  let shore = false;
  for (let k = 0; k < 12 && !shore; k++) shore = walkable(x + Math.cos(k * 0.52) * 9, y + Math.sin(k * 0.52) * 9);
  if (shore) { vehicles.push(v); n++; }
}

