'use strict';
// Riviera Rodéo — piétons (partie 3/8, voir CLAUDE.md)
// ---------- piétons ----------
const SHIRTS = ['#d8402f', '#2f6fd2', '#e8c42a', '#3ba55c', '#8d4fd1', '#f0f0ec', '#26272b', '#e07b28', '#d86fa8'];
const SKINS = ['#f1c9a5', '#d9a77e', '#b07a52', '#7d5136'];
const peds = [];
function placePed(p, farFrom, near = farFrom) {
  for (let k = 0; k < 200; k++) {
    const [a, b] = pick(footEdges), [x, y] = trottoir(p, a, b)[0];
    if (farFrom && Math.hypot(x - farFrom.x, y - farFrom.y) < 90) continue;
    if (near && k < 190 && Math.hypot(x - near.x, y - near.y) > 220) continue;
    if (!walkable(x, y) || k < 180 && cell(x, y) & ROAD) continue;
    Object.assign(p, { x, y, from: a, to: b, kf: null, down: 0, dodge: 0 });
    return true;
  }
  return false;
}
// trottoir du tronçon a → b : [début, fin], raccourci aux carrefours pour ne pas déborder sur la rue qu'on croise
const recul = new Map();
function coin(n, r) { // distance à garder au carrefour n quand on longe r : la demi-largeur de la plus large des autres rues
  const k = n + '|' + r.w + '|' + (r.n || ''); let d = recul.get(k); if (d !== undefined) return d; d = 0; const v = footAdj.get(n) || [];
  if (v.length > 2 || !r.car) for (const m of v) { const q = edgeRoad.get(n + ',' + m); if (q !== r && q.car && !(r.car && v.length < 3)) d = Math.max(d, q.w / 2 + 1.1); }
  recul.set(k, d); return d;
}
function trottoir(p, a, b) {
  const r = edgeRoad.get(a + ',' + b), o = pedOff(p, a, b), [ax, ay] = xy(a), [bx, by] = xy(b), l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l;
  const i = Math.min(coin(a, r), l * 0.45), j = Math.min(coin(b, r), l * 0.45);
  return [[ax + ux * i - uy * o, ay + uy * i + ux * o], [bx - ux * j - uy * o, by - uy * j + ux * o]];
}
const surChaussee = (x0, y0, x1, y1) => { let n = 0; const L = Math.hypot(x1 - x0, y1 - y0), k = Math.ceil(L); for (let i = 0; i <= k; i++) { const c = cell(x0 + (x1 - x0) * i / (k || 1), y0 + (y1 - y0) * i / (k || 1)); n += c & BUILD ? 3 : c & ROAD && !(c & UG) ? 1 : 0; } return n; }; // mètres de chaussée (ou de mur) sur ce trajet
function suiteTrottoir(p) { // la suite : on reste sur le trottoir tant qu'on peut, on traverse de temps en temps
  const c = (footAdj.get(p.to) || []).filter(k => k !== p.from && onMap(k)); if (!c.length) return null; const s0 = p.side, l = [];
  for (const n of c) for (const s of edgeRoad.get(p.to + ',' + n).car ? [1, -1] : [s0]) { p.side = s; const [d, f] = trottoir(p, p.to, n); l.push([surChaussee(p.x, p.y, ...d) + surChaussee(...d, ...f), n, s]); }
  p.side = s0; l.sort((q, r) => q[0] - r[0]); const q = pick(Math.random() < 0.12 ? l : l.filter(q => q[0] <= l[0][0] + 1)); p.side = q[2]; return q[1];
}
function pedOff(p, a, b) { const r = edgeRoad.get(a + ',' + b); return r.car ? (r.w / 2 + 1.1) * p.side : p.lat; }
function newPed(x, y) {
  return { x, y, a: 0, side: Math.random() < 0.5 ? 1 : -1, lat: rnd(-0.6, 0.6), sp: rnd(1.1, 1.7), shirt: pick(SHIRTS), skin: pick(SKINS),
    down: 0, dodge: 0, dx: 0, dy: 0, spin: 0, say: '', sayT: 0, from: null, to: null };
}
for (let n = 0; n < (RV.pietons ?? 80); n++) { const p = newPed(0, 0); if (placePed(p, null, player)) peds.push(p); }
// ---------- foules : des flâneur·euses qui restent dans une zone (vont, s'arrêtent, papotent) ----------
function pointFoule(f) { for (let k = 0; k < 60; k++) { let x, y;
  if (f.pts) { x = rnd(f.b[0], f.b[2]); y = rnd(f.b[1], f.b[3]); if (!dansZone(x, y, f.pts)) continue; }
  else { const a = rnd(0, 6.28), d = f.r * Math.sqrt(Math.random()); x = f.x + Math.cos(a) * d; y = f.y + Math.sin(a) * d; }
  if (walkable(x, y) && !(cell(x, y) & ROAD)) return [x, y]; } return null; }
const FOULES = [];
{ const zone = (nom, x, y, r, n) => { const c = nearest(x, y, walkable, 80); if (c) FOULES.push({ nom, x: c[0], y: c[1], r, n }); };
  if (zonesDe('foule').length) for (const z of zonesDe('foule')) { const b = boiteZone(z.pts); FOULES.push({ nom: z.nom, pts: z.pts, b, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, n: z.n || 15 }); }
  else { zone('fourchette', 1016.6, 2293.1, 20, 16); // quai devant la Fourchette
    if (M.marche) zone('marche', M.marche.reduce((s, q) => s + q[0], 0) / M.marche.length, M.marche.reduce((s, q) => s + q[1], 0) / M.marche.length, 38, 24); }
  for (const f of FOULES) for (let k = 0; k < Math.round(f.n * (RV.foules ?? 100) / 100); k++) { const s = pointFoule(f); if (s) peds.push(Object.assign(newPed(s[0], s[1]), { flane: f, goal: s, pause: rnd(0, 6), sp0: rnd(0.6, 1.1) })); } }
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
const PAS_ENFANT = /chasselas|déci|ballon\b|bière|\bvin\b|verre|cornishot|soif|tournée|ivre|bijouterie|vitrine|police|amende|faillite|chauffard|voleur|manif/i; // mode enfant : ces bulles se taisent
const say = (p, t, d = 2.2) => { if (opts.enfant && PAS_ENFANT.test(t)) return; p.say = t; p.sayT = d; };
// ponytail: actualité tapée à la main (recherche du 18/12/2026, RTS, Le Courrier, Radio Lac, agendas) ; à rafraîchir de temps en temps
// Vibiscum (recherche du 18/12/2026) : festival en faillite en 2024 (RTS) ; association d'histoire, Annales n° 21 et expo du Musée historique (vibiscum.ch)
const VIBISCUM = ['Tu te souviens du Vibiscum Festival ? Annulé, puis faillite…', '9000 billets du Vibiscum jamais remboursés…',
  'Des concerts sur la Place du Marché, c\'était le Vibiscum.', 'Les nouvelles Annales veveysannes sont sorties !',
  'Les Annales de cette année, c\'est sur les écoles de Vevey.', '« Bâtir pour instruire » au Musée historique, t\'y es allé ?',
  'Les Couvreu, des négociants veveysans du 18e, fascinant.'];
const NEWS = [...VIBISCUM, 'T\'as vu, Zonca est élue !', 'Pas de marché de Noël sur la Place du Marché…',
  'Ces travaux sur la Place du Marché…', 'On se fait une fondue au Village de Noël ?', 'Le Village de Noël est à Scanavin cette année.',
  '10 ans que la Fête des Vignerons est à l\'UNESCO !', 'Il caille au bord du lac !', 'T\'as vu la fourchette dans le lac ?',
  'Le service de la culture, quel feuilleton…', 'Vivement la prochaine Fête des Vignerons !', 'Il paraît qu\'il y a une patinoire ?',
  'J\'ai fait coucou à la statue de Chaplin.', 'On monte au Pèlerin en funi ?', 'Le marché du samedi, c\'est sacré.',
  'Tu vas au Rocking Chair ce soir ?', 'Encore un bus VMCV qui passe plein…', 'Ces pigeons du quai Perdonnet !',
  'Le lac est d\'huile aujourd\'hui.', 'On se baigne au Bout du Monde ? Non ? Bon.', 'T\'as vu les Dents du Midi ce matin ?',
  'Images, c\'était génial cette année.', 'Un café à la Grenette ?', 'La gare est encore en travaux ?'];
const ACTU = (window.ACTU || []).map(a => a.p).filter(Boolean); // actu reformulée par outils/fetch_actu.py, sans source
let newsBag = [];
// infos du jour en direct (sans clé, CORS ouvert) : lac (Datalakes, Eawag/EPFL), météo et coucher du soleil (Open-Meteo), prochain bateau CGN
// expressions vaudoises (proposition « Accent vaudois », 21/12) : mêlées aux bulles
const VAUDOIS = ['Adieu ! Ça joue ?', 'Y a pas le feu au lac…', 'Ça joue ou bien ?', 'Tout de bon !', 'On se fait un petit ballon ?', 'Il fait cru, ce matin.',
  'J\'ai pas le temps de niaiser.', 'T\'as vu, il roule comme un pied !', 'Septante-cinq balles, t\'imagines ?', 'Ça va pas la tête ou bien ?', 'Allez, à tantôt !', 'Il fait frisquet, hein ?'];
NEWS.push(...VAUDOIS);
const LIVE = [];
(async () => {
  const get = u => fetch(u).then(r => r.json()).catch(() => null), hm = d => d.toTimeString().slice(0, 5).replace(':', 'h');
  const fl = await get('https://api.datalakes-eawag.ch/files?datasets_id=448&type=json'); // chaîne de température LéXPLORE (Pully), mesure réelle
  const last = fl?.sort?.((a, b) => (a.maxdatetime > b.maxdatetime) - (a.maxdatetime < b.maxdatetime)).at(-1), lac = last && await get(`https://api.datalakes-eawag.ch/files/${last.id}?get=raw`);
  const tl = lac?.y1?.filter(v => v != null && v > -5).at(-1);
  if (tl != null) { const t = Math.round(tl); LIVE.push(`Le lac est à ${t}° aujourd'hui.`, t < 12 ? `${t}° dans le lac… on se baigne ? Non ? Bon.` : t > 20 ? `Le lac est à ${t}°, je saute !` : `${t}° dans l'eau, rafraîchissant.`); }
  const m = await get('https://api.open-meteo.com/v1/forecast?latitude=46.46&longitude=6.84&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m&daily=sunset,temperature_2m_max&timezone=Europe/Zurich&forecast_days=1');
  if (m?.current) { const c = m.current, t = Math.round(c.temperature_2m), w = c.weather_code, v = c.wind_speed_10m, dir = c.wind_direction_10m;
    LIVE.push(`Il fait ${t}° à Vevey, ${w >= 71 && w <= 86 ? 'il neige !' : w >= 51 ? 'et ça mouille.' : w >= 45 ? 'quel brouillard.' : w >= 3 ? 'gris mais ça va.' : 'grand beau !'}`);
    if (m.daily?.temperature_2m_max) LIVE.push(`Max ${Math.round(m.daily.temperature_2m_max[0])}° aujourd'hui, paraît-il.`);
    if (v > 15 && (dir < 80 || dir > 330)) LIVE.push('Quelle bise aujourd\'hui !'); else if (v > 20 && dir > 110 && dir < 200) LIVE.push('Le vaudaire souffle, attention aux bateaux !');
    if (m.daily?.sunset) LIVE.push(`Le soleil se couche à ${m.daily.sunset[0].slice(11).replace(':', 'h')} ce soir.`); }
  const b = await get('https://transport.opendata.ch/v1/stationboard?id=8501248&limit=3');
  const nb = b?.stationboard?.find(x => x.stop?.departureTimestamp * 1000 > Date.now());
  if (nb) LIVE.push(`Prochain bateau pour ${nb.to.replace(/ \(lac\)/, '')} à ${hm(new Date(nb.stop.departureTimestamp * 1000))}.`);
  newsBag = []; // les infos du jour entrent dans la prochaine pioche
})();
const newsLine = () => { // pioche sans remise : toutes les phrases (actu + ville) passent avant qu'une revienne
  if (!newsBag.length) { newsBag = [...ACTU, ...NEWS, ...LIVE, ...LIVE]; for (let i = newsBag.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [newsBag[i], newsBag[j]] = [newsBag[j], newsBag[i]]; } }
  return newsBag.pop(); };
let newsT = 3, crowdT = 0;

// ---------- client·es des terrasses : assis·es, ils boivent et papotent (dessin : drawTerrasse, rendu.js) ----------
const clients = [], terrasses = TERRASSES.map(tb => { const n = 2 + (Math.random() * 3 | 0), r0 = rnd(0, 6.28);
  const gens = Array.from({ length: n }, (_, i) => ({ r: r0 + i * 6.283 / n, ph: rnd(0, 6.28), v: rnd(0.5, 0.9), shirt: pick(SHIRTS), skin: pick(['#f1c9a5', '#e0b48c', '#b98058', '#7a4f33']), verre: pick(['#e8a92a', '#e8a92a', '#8e1f3a', '#f0e6a8', '#e8622a']), lieu: tb.lieu, sayT: 0 })); // bière, rouge, blanc, spritz
  for (const g of gens) { g.x = tb.x + Math.cos(g.r); g.y = tb.y + Math.sin(g.r); clients.push(g); }
  return { ...tb, gens }; });
const SANTE = ['Santé !', 'Santé, conservation !', 'À la tienne !', 'On remet ça ?', 'C\'est ma tournée.', 'Encore un petit verre ?', 'Un déci de chasselas, s\'il vous plaît !', 'On est bien, là.', 'Il reste des cacahuètes ?', 'On commande une planchette ?', 'Qui a vu le serveur ?', 'Tchin !'];
let santeT = 2;
function terrasseStep(dt) {
  for (const g of clients) if (g.sayT > 0) g.sayT -= dt;
  if ((santeT -= dt) > 0) return; santeT = rnd(2.5, 6);
  const pres = clients.filter(g => g.sayT <= 0 && Math.hypot(g.x - player.x, g.y - player.y) < 30);
  if (pres.length) say(pick(pres), pick(phrasesDe(pres[0].lieu)), 2.4);
}
const phrasesDe = lieu => lieu === 'bachi' ? [...SANTE, 'Vivement le concert !', 'Les coursiers d\'en face roulent trop vite.'] : [...SANTE, 'Y a un concert ce soir, non ?', 'Le bout du monde, c\'est pas si loin.'];

// ---------- cygnes et canards au bord du lac (proposition « Cygnes, canards », 21/12) : nagent autour de leur coin, s'écartent du joueur ----------
const eauLibre = (x, y) => x > 2 && y > 2 && x < GW - 2 && y < GH - 2 && (cell(x, y) & WATER) && !(cell(x, y) & PIER);
const OISEAUX = [];
{ let d = 0;
  for (let i = 1; i < M.lake.length; i++) { const [x0, y0] = M.lake[i - 1], [x, y] = M.lake[i]; d += Math.hypot(x - x0, y - y0);
    if (d < 110 || x < 0 || y < 0 || x > GW || y > GH) continue; d = 0;
    const c = nearest(x, y, (u, v) => eauLibre(u, v) && eauLibre(u + 3, v) && eauLibre(u - 3, v) && eauLibre(u, v + 3) && eauLibre(u, v - 3), 25); if (!c) continue;
    const cygne = Math.random() < 0.4;
    for (let k = 0, n = cygne ? 2 : 3 + (Math.random() * 3 | 0); k < n; k++) OISEAUX.push({ cygne, hx: c[0], hy: c[1], x: c[0] + rnd(-3, 3), y: c[1] + rnd(-3, 3), a: rnd(0, 6.28), sp: 0, t: rnd(0, 5) }); } }
function oiseauStep(o, dt) {
  const dx = o.x - player.x, dy = o.y - player.y, d = Math.hypot(dx, dy);
  if (d < 7) { o.a = Math.atan2(dy, dx); o.sp = 1.6; } // on s'écarte
  else if ((o.t -= dt) < 0) { o.t = rnd(3, 9); const b = Math.hypot(o.x - o.hx, o.y - o.hy) > 8; o.a = b ? Math.atan2(o.hy - o.y, o.hx - o.x) : rnd(0, 6.28); o.sp = Math.random() < 0.3 ? 0 : rnd(0.2, 0.5); }
  const nx = o.x + Math.cos(o.a) * o.sp * dt, ny = o.y + Math.sin(o.a) * o.sp * dt;
  if (eauLibre(nx, ny)) { o.x = nx; o.y = ny; } else o.t = 0;
  o.sp = Math.max(o.sp - dt * 0.4, d < 7 ? 1.6 : o.sp > 0.5 ? 0.5 : o.sp);
}
