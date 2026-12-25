'use strict';
// Riviera Rodéo — dessin, trains et nuit (partie 7/8, voir CLAUDE.md)
// ---------- dessin ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let dpr = 1, qual = 1; // qual : baisse de résolution automatique si la machine peine (qualite())
function qualite(ms) { // ms = temps de calcul de l'image (pas l'écart entre deux images : à 120 Hz il cache le travail) ; moyenne sur 120 images : > 11 ms → moins de pixels, < 5 ms → on remonte
  if (opts.hd) return;
  const q = qualite; q.s = (q.s || 0) + Math.min(ms, 200); q.n = (q.n || 0) + 1; if (q.n < 120) return;
  const moy = q.s / q.n; q.s = q.n = 0;
  if (moy > 11 && qual > 0.45) { qual = Math.max(0.45, qual - 0.15); resize(); } else if (moy < 5 && qual < 1) { qual = Math.min(1, qual + 0.1); resize(); }
}
function resize() { dpr = Math.max(0.5, Math.min(devicePixelRatio || 1, TOUCH ? 1.5 : 2, Math.sqrt((TOUCH ? 2.4e6 : 6e6) / (innerWidth * innerHeight))) * qual); /* tablette : 1,5 suffit à l'œil ; au plus 2,4 Mpx sur tablette, 6 sur ordinateur (écran 4K : sinon 8 Mpx à repeindre à chaque image) */ cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; }
addEventListener('resize', resize); resize();
const cam = { x: player.x, y: player.y, z: 15, r: 0 }; // r : rotation de la vue (option « nord » décochée : le véhicule regarde vers le haut)
const versMonde = (x, y) => { const c = Math.cos(cam.r), s = Math.sin(cam.r); return [x * c + y * s, -x * s + y * c]; }; // direction à l'écran → direction dans la ville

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
  [/dentist/, 'dentist', HEALTH], [/townhall/, 'town-hall', OTHER], [/^recycling$/, 'recycling', HEALTH], [/fuel/, 'fuel', OTHER], [/travel_agency/, 'suitcase', SHOP],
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
function distFacade(p, x, y) { // distance d'un point au bord d'un polygone
  let m = Infinity; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], dx = r[0] - q[0], dy = r[1] - q[1], k = clamp(((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); m = Math.min(m, Math.hypot(q[0] + dx * k - x, q[1] + dy * k - y)); } return m;
}
function drawMesh(m, P, cx, cy, t) {
  for (const pn of m.pans) { // du plus bas au plus haut, chaque pan avec ses murs : un toit bas ne cache plus la façade derrière lui
    for (const w of pn.walls || []) {
      if (w.nx * (w.mx - cx) + w.ny * (w.my - cy) >= 0) continue; // mur de dos
      quad(P, [[w.q[0], w.q[1], w.z0], [w.r[0], w.r[1], w.z0], w.r, w.q], w.col);
    }
    ctx.fillStyle = pn.col; ctx.beginPath(); for (const [x, y, z] of pn.pts) { const [a, c] = P(x, y, z); ctx.lineTo(a, c); } ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,25,20,0.35)'; ctx.lineWidth = 0.12; ctx.stroke();
    if (pn.walls) { ctx.strokeStyle = 'rgba(40,30,28,0.55)'; ctx.lineWidth = 0.3; ctx.beginPath(); for (const w of pn.walls) { ctx.moveTo(...P(...w.q)); ctx.lineTo(...P(...w.r)); } ctx.stroke(); } // bord du toit : deux toits voisins ne se confondent plus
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
function drawCar(v) { drawCar1(v); if (v === player.inV && mission?.kind === 'gros' && mission.stage === 1) drawGros(v, mission.item); }
function drawGros(v, item) { // l'objet encombrant, posé dans la caisse du cargo, sur la remorque ou sur le toit
  const d = v.type === 'bike' ? (v.m === 'cargo' ? 0.8 : -2.3) : 0;
  ctx.save(); ctx.translate(v.x + Math.cos(v.a) * d, v.y + Math.sin(v.a) * d); ctx.rotate(v.a + (v.spin > 0 ? v.spin * 10.5 : 0)); ctx.scale(v.type === 'bike' ? 2 : 1.5, v.type === 'bike' ? 2 : 1.5); ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = 6; // bien visible : plus grand, halo clair // spin : figure de skate (un tour)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0.15, 0.15, 0.9, 0.55, 0, 0, 7); ctx.fill();
  if (/sapin|buis/.test(item)) { ctx.fillStyle = '#7a4a26'; ctx.fillRect(-1.2, -0.08, 0.4, 0.16); for (const [x, r] of [[-0.9, 0.62], [-0.3, 0.5], [0.25, 0.36], [0.7, 0.22]]) { ctx.fillStyle = '#2f7a3a'; ctx.beginPath(); ctx.moveTo(x - 0.25, -r); ctx.lineTo(x + 0.45, 0); ctx.lineTo(x - 0.25, r); ctx.fill(); } ctx.fillStyle = '#e8c42a'; ctx.beginPath(); ctx.arc(1.05, 0, 0.1, 0, 7); ctx.fill(); }
  else if (/contrebasse/.test(item)) { ctx.fillStyle = '#26272b'; ctx.beginPath(); ctx.ellipse(-0.45, 0, 0.55, 0.42, 0, 0, 7); ctx.ellipse(0.2, 0, 0.35, 0.3, 0, 0, 7); ctx.fill(); ctx.fillRect(0.4, -0.07, 0.75, 0.14); }
  else if (/piano/.test(item)) { ctx.fillStyle = '#1b1b1d'; ctx.fillRect(-0.75, -0.5, 1.5, 1); ctx.fillStyle = '#f4f4f0'; ctx.fillRect(-0.7, 0.28, 1.4, 0.18); ctx.fillStyle = '#1b1b1d'; for (let i = 0; i < 10; i++) ctx.fillRect(-0.62 + i * 0.14, 0.28, 0.05, 0.1); }
  else if (/armoire|borne|cheval/.test(item)) { ctx.fillStyle = '#8a5a34'; ctx.fillRect(-0.7, -0.45, 1.4, 0.9); ctx.strokeStyle = '#5a3820'; ctx.lineWidth = 0.06; ctx.strokeRect(-0.7, -0.45, 1.4, 0.9); ctx.beginPath(); ctx.moveTo(0, -0.45); ctx.lineTo(0, 0.45); ctx.stroke(); }
  else if (/skis|échelle/.test(item)) { ctx.fillStyle = /skis/.test(item) ? '#d8402f' : '#c0c4c8'; ctx.fillRect(-1.1, -0.25, 2.2, 0.12); ctx.fillRect(-1.1, 0.13, 2.2, 0.12); if (!/skis/.test(item)) for (let i = -1; i <= 1; i += 0.4) ctx.fillRect(i, -0.25, 0.06, 0.5); }
  else { ctx.fillStyle = '#c79a63'; ctx.fillRect(-0.6, -0.45, 1.2, 0.9); ctx.fillStyle = '#e9d6a8'; ctx.fillRect(-0.6, -0.06, 1.2, 0.12); } // gros carton scotché
  ctx.restore();
}
function drawCar1(v) {
  const L = v.l / 2, W = v.w / 2;
  ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(v.a);
  if (v.mods?.neon) for (const [e, a] of [[1.1, 0.16], [0.75, 0.28], [0.4, 0.5]]) { const al = ctx.globalAlpha; ctx.globalAlpha = al * a; ctx.fillStyle = v.mods.neon; ctx.beginPath(); ctx.roundRect(-L - e, -W - e, v.l + 2 * e, v.w + 2 * e, 0.5 + e); ctx.fill(); ctx.globalAlpha = al; }
  if (v.flam) for (const y of v.type === 'moto' ? [0] : [-W * 0.5, W * 0.5]) for (const [c, k] of [['#ff7a1a', 1], ['#fff2a8', 0.5]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-L, y - 0.22 * k); ctx.lineTo(-L - (1.4 + Math.random()) * k, y); ctx.lineTo(-L, y + 0.22 * k); ctx.fill(); } // nitro
  if (v.type === 'bike') {
    const me = v === player.inV;
    if (me) { ctx.fillStyle = 'rgba(255,210,58,0.35)'; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 0.12; ctx.stroke(); }
    ctx.scale(1.4, 1.4); ctx.lineCap = 'round';
    if (v.m === 'cargo') { // caisse en bois devant, sa charge dedans, la roue avant au bout ; le reste du vélo recule
      ctx.strokeStyle = '#1b1b1d'; ctx.lineWidth = 0.18; ctx.beginPath(); ctx.moveTo(0.95, 0); ctx.lineTo(1.25, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0.18, -0.26, 0.95, 0.66); ctx.fillStyle = v.color; ctx.fillRect(0.1, -0.34, 0.95, 0.68); ctx.fillStyle = '#6b4a2c'; ctx.fillRect(0.16, -0.28, 0.83, 0.56);
      const rond = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
      if (v.deux) { ctx.fillStyle = v.deux; ctx.beginPath(); ctx.ellipse(0.5, 0, 0.22, 0.27, 0, 0, 7); ctx.fill(); rond(0.55, 0, 0.17, '#e0b48c'); } // quelqu'un dans la caisse
      else if (v.charge === 'enfants') for (const [y, c] of [[-0.13, '#e8c42a'], [0.13, '#2f6fd2']]) { rond(0.45, y, 0.15, '#d8402f'); rond(0.5, y, 0.115, c); }
      else if (v.charge === 'colis') for (const [x, y, s, c] of [[0.2, -0.24, 0.3, '#d6b483'], [0.54, -0.22, 0.4, '#c79a63'], [0.22, 0.08, 0.24, '#e9e4d8']]) { ctx.fillStyle = c; ctx.fillRect(x, y, s, Math.min(s, 0.46)); ctx.fillStyle = 'rgba(255,240,200,0.7)'; ctx.fillRect(x, y + s / 2 - 0.02, s, 0.05); }
      else if (v.charge === 'legumes') for (let i = 0; i < 9; i++) rond(0.27 + (i % 3) * 0.28, -0.17 + (i / 3 | 0) * 0.17, 0.11, ['#3ba55c', '#e07b28', '#d8402f', '#5fb04a'][i % 4]);
      else if (v.charge === 'chien') { ctx.fillStyle = '#8a5a34'; ctx.beginPath(); ctx.ellipse(0.48, 0, 0.26, 0.15, 0, 0, 7); ctx.fill(); rond(0.78, 0, 0.12, '#a06a3e'); rond(0.74, -0.12, 0.05, '#5a3820'); rond(0.74, 0.12, 0.05, '#5a3820'); rond(0.89, 0, 0.035, '#1b1b1d'); }
      ctx.translate(-0.5, 0);
    }
    const duo = v.m === 'tandem'; if (duo) { ctx.translate(0.4, 0); ctx.strokeStyle = '#1b1b1d'; ctx.lineWidth = 0.18; ctx.beginPath(); ctx.moveTo(-1.75, 0); ctx.lineTo(-1.3, 0); ctx.stroke(); ctx.strokeStyle = v.color; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo(-1.4, 0); ctx.lineTo(-0.5, 0); ctx.moveTo(-0.3, -0.3); ctx.lineTo(-0.3, 0.3); ctx.stroke(); ctx.fillStyle = '#26272b'; for (const x of [-0.2, -1.05]) { ctx.beginPath(); ctx.ellipse(x, 0, 0.17, 0.11, 0, 0, 7); ctx.fill(); } } // deuxième selle, deuxième guidon, roue arrière plus loin
    if (v.motif === 'remorque') { ctx.strokeStyle = '#555'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(-0.9, 0); ctx.lineTo(-1.25, 0); ctx.stroke();
      ctx.fillStyle = '#1b1b1d'; ctx.fillRect(-1.8, -0.5, 0.3, 0.1); ctx.fillRect(-1.8, 0.4, 0.3, 0.1); ctx.fillStyle = v.motifCol; ctx.fillRect(-2.2, -0.42, 0.95, 0.84); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-2.12, -0.34, 0.79, 0.68); }
    if (v.motif === 'panier') { ctx.fillStyle = v.motifCol; ctx.fillRect(0.68, -0.28, 0.42, 0.56); ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 0.05; ctx.strokeRect(0.68, -0.28, 0.42, 0.56); }
    if (v.motif === 'fanion') { ctx.strokeStyle = '#ddd'; ctx.lineWidth = 0.04; ctx.beginPath(); ctx.moveTo(-0.75, 0); ctx.lineTo(-1.5, -0.5); ctx.stroke(); ctx.fillStyle = v.motifCol; ctx.beginPath(); ctx.moveTo(-1.5, -0.5); ctx.lineTo(-1.2, -0.75); ctx.lineTo(-1.32, -0.38); ctx.fill(); }
    ctx.strokeStyle = v.motif === 'fluo' ? v.motifCol : '#1b1b1d'; ctx.lineWidth = 0.18; ctx.beginPath(); if (!duo) { ctx.moveTo(-0.9, 0); ctx.lineTo(-0.45, 0); } if (v.m !== 'cargo') { ctx.moveTo(0.45, 0); ctx.lineTo(0.9, 0); } ctx.stroke();
    ctx.strokeStyle = v.color; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo(-0.55, 0); ctx.lineTo(0.6, 0); ctx.moveTo(0.6, -0.34); ctx.lineTo(0.6, 0.34); ctx.stroke();
    const cycliste = haut => { // avec casque
      ctx.fillStyle = haut || (me ? monHaut() : v.shirt ||= pick(['#3d6fb6', '#c8452f', '#3d8c4a', '#eee', '#7a4fb0']));
      ctx.strokeStyle = '#222'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.ellipse(-0.1, 0, 0.26, 0.4, 0, 0, 7); ctx.fill(); ctx.stroke();
      const sh = ctx.fillStyle; ctx.beginPath(); ctx.moveTo(-0.08, -0.3); ctx.lineTo(0.56, -0.32); ctx.moveTo(-0.08, 0.3); ctx.lineTo(0.56, 0.32); // bras jusqu'au guidon
      ctx.lineWidth = 0.15; ctx.strokeStyle = '#222'; ctx.stroke(); ctx.lineWidth = 0.09; ctx.strokeStyle = sh; ctx.stroke();
      ctx.fillStyle = '#e0b48c'; ctx.beginPath(); ctx.arc(0.58, -0.32, 0.07, 0, 7); ctx.moveTo(0.65, 0.32); ctx.arc(0.58, 0.32, 0.07, 0, 7); ctx.fill(); // mains
      ctx.fillStyle = me && !haut ? '#e8402f' : '#333'; ctx.beginPath(); ctx.arc(0.06, 0, 0.19, 0, 7); ctx.fill();
    };
    if (v.ai || me || v.pris > performance.now() - 1000) cycliste();
    if (duo && v.deux) { ctx.translate(-0.88, 0); cycliste(v.deux); }
    ctx.restore(); return;
  }
  if (v.type === 'moto') { // moto vue de dessus : roues, réservoir, pilote casqué penché sur le guidon
    const me = v === player.inV; ctx.scale(1.2, 1.2);
    if (me) { ctx.fillStyle = 'rgba(255,210,58,0.35)'; ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(0.15, 0.2, 0.95, 0.32, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#151517'; ctx.fillRect(0.55, -0.1, 0.42, 0.2); ctx.fillRect(-0.95, -0.12, 0.42, 0.24); // pneus
    ctx.fillStyle = v.color; ctx.beginPath(); ctx.ellipse(0.1, 0, 0.6, 0.24, 0, 0, 7); ctx.fill(); // réservoir et selle
    ctx.fillStyle = '#26272b'; ctx.beginPath(); ctx.ellipse(-0.3, 0, 0.35, 0.18, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#bfc3c7'; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.moveTo(0.55, -0.42); ctx.lineTo(0.55, 0.42); ctx.stroke(); // guidon
    if (v.deux) { ctx.fillStyle = v.deux; ctx.beginPath(); ctx.ellipse(-0.6, 0, 0.23, 0.36, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#333'; ctx.beginPath(); ctx.arc(-0.5, 0, 0.19, 0, 7); ctx.fill(); }
    ctx.fillStyle = me ? monHaut() : v.shirt ||= pick(['#26272b', '#3d6fb6', '#7a4a2c', '#eee']); ctx.beginPath(); ctx.ellipse(-0.15, 0, 0.25, 0.38, 0, 0, 7); ctx.fill();
    ctx.fillStyle = me ? '#e8402f' : '#1b1b1d'; ctx.beginPath(); ctx.arc(0.08, 0, 0.2, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(160,200,230,0.6)'; ctx.fillRect(0.18, -0.1, 0.08, 0.2); // casque, visière
    ctx.fillStyle = '#fff6b8'; ctx.fillRect(0.95, -0.08, 0.1, 0.16); ctx.fillStyle = '#c0282a'; ctx.fillRect(-1, -0.06, 0.06, 0.12);
    ctx.restore(); return;
  }
  if (v.type === 'trottinette') { // plateau, deux roues, guidon ; la personne debout, les mains sur le guidon, pousse du pied
    const me = v === player.inV, qui = me || v.pris > performance.now() - 1000, sp = Math.hypot(v.vx, v.vy); ctx.scale(1.4, 1.4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.roundRect(-0.46, -0.04, 1, 0.24, 0.1); ctx.fill();
    ctx.fillStyle = '#26272b'; ctx.fillRect(-0.58, -0.04, 0.2, 0.08); ctx.fillRect(0.4, -0.04, 0.2, 0.08);
    ctx.fillStyle = v.color; ctx.beginPath(); ctx.roundRect(-0.44, -0.1, 0.8, 0.2, 0.08); ctx.fill(); ctx.fillRect(0.3, -0.04, 0.16, 0.08);
    ctx.strokeStyle = '#d9dce0'; ctx.lineWidth = 0.07; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0.4, -0.3); ctx.lineTo(0.4, 0.3); ctx.stroke(); ctx.fillStyle = '#ffd23a'; for (const y of [-0.34, 0.24]) ctx.fillRect(0.35, y, 0.1, 0.1);
    if (qui) { const haut = me ? monHaut() : '#4fc3f7', k = me && sp > 0.5 && sp < 9 && down('KeyW', 'ArrowUp') ? Math.sin(performance.now() / 130) : 0;
      if (k) { ctx.fillStyle = '#2a2a30'; ctx.fillRect(-0.2 - k * 0.3, 0.16, 0.28, 0.14); }
      ctx.strokeStyle = haut; ctx.lineWidth = 0.11; ctx.beginPath(); ctx.moveTo(-0.05, -0.24); ctx.lineTo(0.36, -0.26); ctx.moveTo(-0.05, 0.24); ctx.lineTo(0.36, 0.26); ctx.stroke();
      ctx.fillStyle = haut; ctx.beginPath(); ctx.ellipse(-0.08, 0, 0.2, 0.32, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#e8402f'; ctx.beginPath(); ctx.arc(-0.03, 0, 0.17, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  if (v.type === 'skate') { // planche, roues, et le joueur de profil, qui pousse du pied quand il accélère
    const me = v === player.inV, sp = Math.hypot(v.vx, v.vy); ctx.scale(1.4, 1.4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.roundRect(-0.46, -0.08, 1, 0.3, 0.15); ctx.fill();
    ctx.fillStyle = '#f4f2ea'; for (const x of [-0.32, 0.24]) for (const y of [-0.18, 0.12]) ctx.fillRect(x, y, 0.1, 0.07);
    ctx.fillStyle = v.color; ctx.beginPath(); ctx.roundRect(-0.52, -0.15, 1.04, 0.3, 0.15); ctx.fill(); ctx.fillStyle = '#26272b'; ctx.beginPath(); ctx.roundRect(-0.46, -0.11, 0.92, 0.22, 0.11); ctx.fill();
    ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(0.1, -0.08); ctx.lineTo(-0.08, 0.02); ctx.lineTo(0, 0.02); ctx.lineTo(-0.06, 0.09); ctx.lineTo(0.12, -0.01); ctx.lineTo(0.03, -0.01); ctx.fill(); // éclair
    if (me) { const k = sp > 0.5 && sp < 9 && down('KeyW', 'ArrowUp') ? Math.sin(performance.now() / 130) : 0;
      if (k) { ctx.fillStyle = '#2a2a30'; ctx.fillRect(-0.15 - k * 0.3, 0.2, 0.28, 0.14); }
      ctx.strokeStyle = monHaut(); ctx.lineWidth = 0.12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-0.5, -0.06 + k * 0.05); ctx.lineTo(0.5, 0.06 - k * 0.05); ctx.stroke();
      ctx.fillStyle = monHaut(); ctx.beginPath(); ctx.ellipse(0, 0, 0.34, 0.22, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#e8402f'; ctx.beginPath(); ctx.arc(0.04, 0, 0.18, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  if (v.type === 'boat') {
    const sp = Math.hypot(v.vx, v.vy);
    if (sp > 1) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(-L, -W); ctx.lineTo(-L - sp * 0.7, -W - sp * 0.3); ctx.lineTo(-L - sp * 0.7, W + sp * 0.3); ctx.lineTo(-L, W); ctx.fill(); }
    ctx.fillStyle = v.color; ctx.beginPath(); ctx.moveTo(L, 0); ctx.quadraticCurveTo(L * 0.3, -W * 1.15, -L, -W); ctx.lineTo(-L, W); ctx.quadraticCurveTo(L * 0.3, W * 1.15, L, 0); ctx.fill();
    ctx.fillStyle = '#7b5a3a'; ctx.fillRect(-L * 0.6, -W * 0.6, L * 0.9, W * 1.2);
    ctx.restore(); return;
  }
  if (v.type === 'car' && v.m === undefined) { v.m = Math.random() < (RV.taxis ?? 6) / 100 ? 'taxi' : pick(['berline', 'berline', 'sport', 'cabrio', 'compacte', 'compacte']); if (v.m === 'taxi') v.color = '#f2c230'; } // les taxis sont jaunes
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
  } else if (m === 'truck') {
    ctx.fillStyle = '#1e2a36'; ctx.fillRect(L * 0.72, -W * 0.85, L * 0.17, W * 1.7); // pare-brise
    ctx.fillStyle = '#26272b'; ctx.fillRect(L * 0.42, -W, L * 0.06, v.w); // jour entre cabine et caisse
    ctx.fillStyle = shade(v.color, 0.8); ctx.fillRect(-L, -W, v.l * 0.71, v.w); ctx.fillStyle = '#f4f3ee'; ctx.fillRect(-L + 0.12, -W + 0.12, v.l * 0.71 - 0.24, v.w - 0.24); // caisse
    ctx.fillStyle = v.color; ctx.fillRect(-L + 0.12, -0.25, v.l * 0.71 - 0.24, 0.5);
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
  if (v.mods?.aileron) { ctx.fillStyle = '#1b1b1d'; ctx.fillRect(-L + 0.1, -W * 0.6, 0.25, 0.12); ctx.fillRect(-L + 0.1, W * 0.6 - 0.12, 0.25, 0.12); ctx.fillStyle = shade(v.color, 0.6); ctx.fillRect(-L - 0.28, -W * 0.98, 0.42, W * 1.96); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-L - 0.28, -W * 0.98, 0.1, W * 1.96); }
  if (v.m === 'police' || v.m === 'ambulance' || v.m === 'pompiers' || v.m === 'poste') { // livrées des services
    const k = v.m === 'police' ? ['#1f4fa8', '#f2c230'] : v.m === 'ambulance' ? ['#2e9e4f', '#f2c230'] : null, q = 0.42;
    if (k) for (const sy of [-W + 0.02, W - 0.3]) for (let x = -L + 0.1, i = 0; x < L - 0.6; x += q, i++) { ctx.fillStyle = k[i % 2]; ctx.fillRect(x, sy, q, 0.28); } // damier rétroréfléchissant
    if (v.m === 'ambulance') { ctx.fillStyle = '#d8232a'; ctx.fillRect(-L * 0.4 - 0.15, -0.5, 0.3, 1); ctx.fillRect(-L * 0.4 - 0.5, -0.15, 1, 0.3); }
    if (v.m === 'pompiers') { ctx.strokeStyle = '#d9dcdf'; ctx.lineWidth = 0.1; ctx.beginPath(); for (const y of [-0.35, 0.35]) { ctx.moveTo(-L + 0.4, y); ctx.lineTo(L * 0.4, y); } for (let x = -L + 0.6; x < L * 0.4; x += 0.5) { ctx.moveTo(x, -0.35); ctx.lineTo(x, 0.35); } ctx.stroke(); } // échelle
    if (v.m === 'poste') { ctx.fillStyle = '#1b1b1d'; ctx.fillRect(-L * 0.85, -W + 0.05, L * 1.2, 0.12); ctx.fillRect(-L * 0.85, W - 0.17, L * 1.2, 0.12); ctx.fillStyle = '#d8232a'; ctx.fillRect(-L * 0.2, -0.22, 0.44, 0.44); ctx.fillStyle = '#fff'; ctx.fillRect(-0.09, -0.15, 0.06, 0.3); ctx.fillRect(-0.19, -0.03, 0.26, 0.06); } // logo
    if (v.m !== 'poste') { const on = sirene(v) && performance.now() % 500 < 250, gx = v.m === 'pompiers' ? L * 0.6 : v.m === 'police' ? -L * 0.05 : L * 0.25; // gyrophares
      ctx.fillStyle = on ? '#4aa3ff' : '#1d3f7a'; ctx.fillRect(gx, -0.55, 0.25, 0.4); ctx.fillStyle = !on && sirene(v) ? '#4aa3ff' : '#1d3f7a'; ctx.fillRect(gx, 0.15, 0.25, 0.4);
      if (sirene(v)) { ctx.fillStyle = 'rgba(74,163,255,0.18)'; ctx.beginPath(); ctx.arc(gx + 0.12, on ? -0.35 : 0.35, 1.6, 0, 7); ctx.fill(); } }
  }
  if (v.livre) { // livraison en cours : cartons posés derrière et feux de détresse
    ctx.fillStyle = '#8d939b'; ctx.fillRect(-L - 0.7, -W * 0.8, 0.7, W * 1.6);
    for (const k of v.colis) { ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.a); const l = k.s * k.r; ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(-l / 2 + 0.1, -k.s / 2 + 0.12, l, k.s); ctx.fillStyle = k.c; ctx.fillRect(-l / 2, -k.s / 2, l, k.s); ctx.fillStyle = 'rgba(255,240,200,0.7)'; ctx.fillRect(-l / 2, -k.s * 0.09, l, k.s * 0.18); ctx.restore(); }
    if (performance.now() % 900 < 450) { ctx.fillStyle = '#ff9a1f'; for (const x of [-L - 0.05, L - 0.25]) for (const y of [-W - 0.05, W - 0.35]) ctx.fillRect(x, y, 0.35, 0.4); }
  }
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
const bavards = []; // autres gens qui ont droit à une bulle
const monHaut = () => (typeof monEquipe !== 'undefined' && monEquipe) || tenue.haut || '#ffcc00'; // tenue : boutique.js
function drawMoi() { if (player.avec) return; /* passager·ère : dessiné·e dans le véhicule */ drawPerson(player.x, player.y, player.a, monHaut(), '#f1c9a5', player.down > 0, player.step || 0); if (!(player.down > 0)) dessinerCoiffe(player.x, player.y, player.a, tenue.chapeau, tenue.cheveux); }
function drawPerson(x, y, a, shirt, skin, fallen, step) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  if (fallen) { ctx.fillStyle = shirt; ctx.fillRect(-0.7, -0.28, 1.1, 0.56); ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0.6, 0, 0.24, 0, 7); ctx.fill(); ctx.restore(); return; }
  const sw = Math.sin(step * 3) * 0.25;
  ctx.fillStyle = '#2a2a30'; ctx.fillRect(sw - 0.1, -0.25, 0.3, 0.16); ctx.fillRect(-sw - 0.1, 0.09, 0.3, 0.16);
  ctx.fillStyle = shirt; ctx.beginPath(); ctx.ellipse(0, 0, 0.26, 0.42, 0, 0, 7); ctx.fill();
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0.04, 0, 0.2, 0, 7); ctx.fill();
  ctx.restore();
}

// passages sous les immeubles : le couloir exact (parties de rue `tu` vraiment sous un bâtiment), ouvert dans le toit quand on s'en approche
const passages = M.roads.filter(r => r.tu && !r.ug).map(r => { const path = new Path2D(), pts = []; let L = 0;
  for (let i = 1; i < r.p.length; i++) { const [ax, ay] = xy(r.p[i - 1]), [bx, by] = xy(r.p[i]), l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l, w = r.w / 2 + 0.3; let d0 = null;
    const ferme = d1 => { if (d0 === null) return; const a = Math.max(0, d0 - 0.4), b = Math.min(l, d1 + 0.4); L += b - a; [[a, -w], [b, -w], [b, w], [a, w]].forEach(([u, v], k) => path[k ? 'lineTo' : 'moveTo'](ax + ux * u - uy * v, ay + uy * u + ux * v)); path.closePath(); d0 = null; };
    for (let d = 0; d <= l; d += 0.5) { const x = ax + ux * d, y = ay + uy * d; if (underBuilding(x, y)) { d0 ??= d; pts.push([x, y]); } else ferme(d - 0.5); } ferme(l); }
  return { r, path, pts, L }; }).filter(p => p.L > 2);
const passageK = p => { let d = 99; for (const [x, y] of p.pts) d = Math.min(d, Math.hypot(x - player.x, y - player.y)); return clamp((14 - d) / 8, 0, 1); }; // 1 dedans ou à moins de 6 m, 0 à 14 m
function drawTerrasse(tb, t) { // table ronde, chaises, client·es qui lèvent leur verre à tour de rôle
  for (const g of tb.gens) { const c = Math.cos(g.r), s = Math.sin(g.r);
    ctx.save(); ctx.translate(tb.x + c * 1.02, tb.y + s * 1.02); ctx.rotate(g.r); ctx.fillStyle = '#6b4a2c'; ctx.fillRect(-0.22, -0.28, 0.52, 0.56); ctx.fillStyle = '#8a6238'; ctx.fillRect(-0.22, -0.28, 0.42, 0.56); ctx.restore();
    drawPerson(tb.x + c * 0.92, tb.y + s * 0.92, g.r + Math.PI, g.shirt, g.skin, false, 0); }
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(tb.x + 0.1, tb.y + 0.14, 0.52, 0, 7); ctx.fill();
  ctx.fillStyle = '#e9e4d8'; ctx.beginPath(); ctx.arc(tb.x, tb.y, 0.5, 0, 7); ctx.fill(); ctx.strokeStyle = '#8d877c'; ctx.lineWidth = 0.05; ctx.stroke();
  for (const g of tb.gens) { const boit = clamp(Math.sin(t * g.v + g.ph) * 3 - 1.8, 0, 1), d = 0.3 + 0.42 * boit, x = tb.x + Math.cos(g.r + 0.15) * d, y = tb.y + Math.sin(g.r + 0.15) * d; // du bord de la table jusqu'à la bouche
    if (boit > 0) { ctx.strokeStyle = g.skin; ctx.lineWidth = 0.1; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(tb.x + Math.cos(g.r + 0.32) * 0.95, tb.y + Math.sin(g.r + 0.32) * 0.95); ctx.lineTo(x, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(x, y, 0.105, 0, 7); ctx.fill(); ctx.fillStyle = g.verre; ctx.beginPath(); ctx.arc(x, y, 0.075, 0, 7); ctx.fill(); }
}
// sol en cache : retracer toute la ville à chaque image saccadait (Safari). Deux calques (sous / sur l'eau animée).
// Le morceau suivant se prépare à l'avance dans `solN`, une étape par image, puis prend la place de `solC` ;
// d'un bloc seulement si l'actuel ne couvre plus l'écran (téléportation, démarrage).
const deuxCalques = () => ({ a: document.createElement('canvas'), b: document.createElement('canvas') });
let solC = deuxCalques(), solN = deuxCalques(), solJob = null;
function* preparerSol(c, key, z, cx, cy, vw, vh) {
  const v = player.inV, marge = 1.6, W = Math.ceil(vw * marge * z), H = Math.ceil(vh * marge * z);
  c.key = key; c.z = z; c.w = W / z; c.h = H / z;
  c.x0 = cx - c.w / 2 + clamp((v ? v.vx : 0) * 3, -vw * 0.22, vw * 0.22); c.y0 = cy - c.h / 2 + clamp((v ? v.vy : 0) * 3, -vh * 0.22, vh * 0.22); // en avant du véhicule
  for (const k of ['a', 'b']) { c[k].width = W; c[k].height = H; c[k].getContext('2d').setTransform(z, 0, 0, z, -c.x0 * z, -c.y0 * z); }
  const g = c.b.getContext('2d'); yield; yield* peindreSol(c.a.getContext('2d'), () => {}, g); yield;
  g.save(); g.clip(couvre); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over'; g.drawImage(c.a, 0, 0); g.restore(); // sol complet au-dessus des souterrains
}
function solCache(z, cx, cy, vw, vh, bouge) { // bouge : on roule ou le zoom change, un peu de flou toléré
  const key = opts.relief + '|' + reliefTiles.every(t => t.im.complete), v = player.inV, tol = bouge && cam.z > 30 ? 20 : 0.35;
  const couvreVue = (c, x, y) => x - vw / 2 > c.x0 && x + vw / 2 < c.x0 + c.w && y - vh / 2 > c.y0 && y + vh / 2 < c.y0 + c.h;
  const va = c => c.key && Math.abs(z / c.z - 1) < tol && couvreVue(c, cx, cy);
  const echange = () => { [solC, solN] = [solN, solC]; solJob = null; };
  if (!solJob && (solC.key !== key || Math.abs(z / solC.z - 1) > (bouge ? tol / 2 : 0.02) || !couvreVue(solC, cx + clamp(v ? v.vx : 0, -vw * 0.2, vw * 0.2), cy + clamp(v ? v.vy : 0, -vh * 0.2, vh * 0.2)))) solJob = preparerSol(solN, key, z, cx, cy, vw, vh); // une seconde d'avance
  if (solJob && solJob.next().done) echange();
  if (!va(solC) && solJob) { for (const _ of solJob); echange(); }
  if (!va(solC)) { for (const _ of preparerSol(solN, key, z, cx, cy, vw, vh)); echange(); }
  return solC;
}
// morceaux de chemins (souterrains, ruisseaux) avec leur boîte : on ne trace que ceux à l'écran, un seul Path2D gardé tant que la liste vue ne change pas
const boite = (pts, e) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return [a - e, b + e, c - e, d + e]; };
function vus(m, x0, x1, y0, y1) { let cle = ''; for (let i = 0; i < m.length; i++) { const o = m[i]; if (o[1] > x0 && o[0] < x1 && o[3] > y0 && o[2] < y1) cle += i + ','; }
  if (cle !== m.cle) { m.cle = cle; m.vu = null; if (cle) { m.vu = new Path2D(); for (const i of cle.split(',')) if (i) m.vu.addPath(m[i][4]); } } return m.vu; }
const couvreM = [...ugs.map(r => { const q = r.p.map(xy); return [...boite(q, r.w), ruban(new Path2D(), q, r.w + 1)]; }), ...(M.railBridges || []).map(l => [...boite(l, 8), ruban(new Path2D(), l, 8)]), ...railPonts.map(b => [b.x0, b.x1, b.y0, b.y1, b.path])]; // = couvre (monde.js), en morceaux
const filetsM = [7, 2.2].map(w => [w, (M.streams || []).filter(r => r.w === w).map(r => [...boite(r.p, w), path([r.p], false)])]); // = GROUND.streams, en morceaux
const LAC = boite(M.lake, 0);
// houle : tuile de reflets sans raccord (sommes de sinus de période entière), une fois pour toutes
const HOULE = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), d = g.createImageData(256, 256), k = Math.PI / 128;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const u = x * k, v = y * k, w = Math.sin(3 * u + 2 * Math.sin(2 * v) + Math.sin(5 * v)) + Math.sin(7 * v + 1.6 * Math.sin(3 * u) + 0.8 * Math.sin(4 * u + 2 * v)), i = (y * 256 + x) * 4;
    d.data[i] = 190; d.data[i + 1] = 228; d.data[i + 2] = 240; d.data[i + 3] = 130 * Math.max(0, 1 - Math.abs(w) * 1.7) ** 2; } // lignes fines là où les ondes se croisent
  g.putImageData(d, 0, 0); return ctx.createPattern(c, 'repeat'); })();
// niveaux : `sous` = entré sous terre par une bouche (ou sur un tronçon souterrain, pour le trafic) ; on y reste jusqu'à la sortie
const presBouche = (x, y) => bouches.some(b => Math.hypot(b.x - x, b.y - y) < b.w / 2 + 2.5);
function niveau(e) {
  const u = underTunnel(e.x, e.y), r = e.ai ? edgeRoad.get(e.ai.a + ',' + e.ai.b) : e.from != null ? edgeRoad.get(e.from + ',' + e.to) : null;
  e.sous = u && (e.sous || (r ? !!r.ug : e.dehors !== false && presBouche(e.x, e.y))); e.dehors = !u;
}
function dessus(e) { // au-dessus d'un souterrain (à dessiner après le sol) : ni dessous, ni en train d'y entrer
  if (e.sous) return false;
  const l = (e.l || 0.6) / 2, c = Math.cos(e.a) * l, s = Math.sin(e.a) * l;
  if (!underTunnel(e.x, e.y) && !underTunnel(e.x + c, e.y + s) && !underTunnel(e.x - c, e.y - s)) return false;
  const a = e.ai ? [e.ai.a, e.ai.b] : e.from != null ? [e.from, e.to] : null;
  return a ? !boucheN.has(a[0]) && !boucheN.has(a[1]) : !presBouche(e.x, e.y) && !presBouche(e.x + c, e.y + s) && !presBouche(e.x - c, e.y - s);
}
// bord de carte : la ville devient floue puis se perd dans la brume (une petite image étirée, préparée une fois)
const BRUME = '#c3ccd1', BORD = { m: 40, k: 8 };
const bordC = (() => {
  const { m, k } = BORD, c = document.createElement('canvas'); c.width = Math.ceil((GW + 2 * m) / k); c.height = Math.ceil((GH + 2 * m) / k);
  const g = c.getContext('2d'), W = c.width, H = c.height; g.imageSmoothingQuality = 'high'; g.fillStyle = BRUME; g.fillRect(0, 0, W, H); g.drawImage(mapC, m / k, m / k, GW / k, GH / k);
  const d = g.getImageData(0, 0, W, H), B = [1, 3, 5].map(i => parseInt(BRUME.slice(i, i + 2), 16)), s = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  for (let n = 0; n < 3; n++) for (const pas of [4, W * 4]) { const o = d.data.slice(), N = o.length; for (let i = 0; i < N; i++) if (i % 4 < 3) d.data[i] = (o[i] * 2 + (o[i - pas] ?? o[i]) + (o[i + pas] ?? o[i])) / 4; } // flou
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = (x + 0.5) * k - m, Y = (y + 0.5) * k - m, e = Math.min(X, Y, GW - X, GH - Y) + 7 * Math.sin(X / 23 + Y / 41) + 5 * Math.sin(X / 11 - Y / 13), i = (y * W + x) * 4, f = s((52 - e) / 48); // e : distance au bord, un peu ondulée
    for (let j = 0; j < 3; j++) d.data[i + j] += (B[j] - d.data[i + j]) * f; d.data[i + 3] = 255 * s((80 - e) / 45); }
  g.putImageData(d, 0, 0); return c;
})();
function drawBord(x0, x1, y0, y1) {
  const { m, k } = BORD, a = m - k; if (x0 > 130 && y0 > 130 && x1 < GW - 130 && y1 < GH - 130) return;
  ctx.drawImage(bordC, -m, -m, bordC.width * k, bordC.height * k);
  ctx.fillStyle = BRUME; ctx.beginPath(); ctx.rect(x0 - 50, y0 - 50, x1 - x0 + 100, y1 - y0 + 100); ctx.rect(-a, -a, GW + 2 * a, GH + 2 * a); ctx.fill('evenodd');
}
// La Fourchette (8 m, plantée dents dans le lac devant l'Alimentarium) : ombre couchée sur l'eau, vue d'en haut en fausse perspective
const FOURCHETTE = M.pois.find(p => p.n === 'La Fourchette');
function drawFourchette(f, P, t) {
  const forme = (pt, w) => { // pt(dx, h) → point écran ; dx : écart dans le plan de la fourchette, h : hauteur. Dents dans l'eau, manche vers le ciel
    ctx.lineWidth = w * 0.55; ctx.beginPath(); for (const d of [-0.5, -0.17, 0.17, 0.5]) { ctx.moveTo(...pt(d, 0)); ctx.lineTo(...pt(d, 1.3)); } ctx.stroke(); // quatre dents qui sortent de l'eau
    ctx.lineWidth = w * 0.8; ctx.beginPath(); ctx.moveTo(...pt(-0.5, 1.3)); ctx.lineTo(...pt(0.5, 1.3)); ctx.moveTo(...pt(-0.5, 1.3)); ctx.quadraticCurveTo(...pt(-0.5, 1.9), ...pt(0, 2.3)); ctx.moveTo(...pt(0.5, 1.3)); ctx.quadraticCurveTo(...pt(0.5, 1.9), ...pt(0, 2.3)); ctx.stroke();
    ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...pt(0, 2.3)); ctx.lineTo(...pt(0, 8)); ctx.stroke(); }; // manche
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const k of [0, 0.5]) { const q = (t * 0.25 + k) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - q)})`; ctx.lineWidth = 0.12; ctx.beginPath(); ctx.ellipse(f.x, f.y, 0.5 + q * 2.5, 0.4 + q * 2, 0, 0, 7); ctx.stroke(); } // ronds dans l'eau
  ctx.strokeStyle = 'rgba(10,30,50,0.3)'; forme((d, h) => [f.x + d + h * 0.55, f.y - h * 0.8], 0.4); // ombre sur l'eau
  ctx.strokeStyle = '#7d858c'; forme((d, h) => P(f.x + d, f.y, h), 0.42); ctx.strokeStyle = '#e4e8ec'; forme((d, h) => P(f.x + d - 0.05, f.y - 0.05, h), 0.2); // inox : bord sombre, reflet clair
  ctx.restore();
}
function render() {
  for (const e of vehicles) if (e.ai || e.vx || e.vy || e === player.inV || e.dehors === undefined) niveau(e);
  for (const e of peds) niveau(e);
  if (player.inV) { player.sous = player.inV.sous; player.dehors = player.inV.dehors; } else niveau(player);
  const v = player.inV, sp = v ? Math.hypot(v.vx, v.vy) : 0;
  let zCible = ex.z;
  if (ex.on) Object.assign(cam, { x: ex.x, y: ex.y, z: ex.z });
  else {
    const tb = mission?.match && mission.from; // ping-pong : gros plan, la table au centre
    cam.x += ((tb ? tb.x : player.x + (v ? v.vx * 0.7 : 0)) - cam.x) * 0.1;
    cam.y += ((tb ? tb.y : player.y + (v ? v.vy * 0.7 : 0)) - cam.y) * 0.1;
    zCible = tb ? Math.min(innerWidth, innerHeight) / 4.8 : garageDiv ? garageDiv.zoom || (v?.type === 'bike' ? 24 : 22) : player.avec ? 11 : v ? (leger(v) ? 15 : 11) - (opts.zoomVitesse ? Math.min(sp, 28) * (v.type === 'bike' ? 0.22 : 0.17) : 0) : 15;
    if (epure) zCible *= epure.zoom;
    cam.z += (zCible - cam.z) * (tb || garageDiv || cam.z > 30 ? 0.08 : 0.04);
  }
  { const rc = ex.on || opts.nord || mission?.match ? 0 : v ? -v.a - Math.PI / 2 : cam.r; cam.r = Math.atan2(Math.sin(cam.r + angDiff(cam.r, rc) * 0.05), Math.cos(cam.r + angDiff(cam.r, rc) * 0.05)); if (Math.abs(cam.r) < 1e-3 && rc === 0) cam.r = 0; } // à pied : la vue garde son dernier angle
  const z = cam.z * dpr, D = cam.r ? Math.hypot(innerWidth, innerHeight) : 0, vw = (D || innerWidth) / cam.z, vh = (D || innerHeight) / cam.z, H = Math.max(vh * 0.8, 80); // hauteur de la caméra en m (plus bas = façades plus visibles ; 80 m mini pour garder les ruelles lisibles)
  const kx = (Math.random() - 0.5) * shake * 1.2, ky = (Math.random() - 0.5) * shake * 1.2, cx = cam.x + kx, cy = cam.y + ky;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = BRUME; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(1, 0, 0, 1, cv.width / 2, cv.height / 2); ctx.rotate(cam.r); ctx.scale(z, z); ctx.translate(-cx, -cy);
  ctx.imageSmoothingEnabled = true;
  const x0 = cx - vw / 2 - 30, x1 = cx + vw / 2 + 30, y0 = cy - vh / 2 - 30, y1 = cy + vh / 2 + 30;
  const S = solCache(z, cx, cy, vw, vh, sp > 2 || Math.abs(cam.z / zCible - 1) > 0.02); // en roulant : le zoom suit la vitesse, on ne retrace net qu'à l'arrêt
  const solVu = c => { const k = c.width / S.w, a = Math.max(x0, S.x0), b = Math.max(y0, S.y0), e = Math.min(x1, S.x0 + S.w), d = Math.min(y1, S.y0 + S.h); if (e > a && d > b) ctx.drawImage(c, (a - S.x0) * k, (b - S.y0) * k, (e - a) * k, (d - b) * k, a, b, e - a, d - b); }; // le cache déborde de la vue : ne copier que ce qui se voit
  solVu(S.a);
  (() => { // eau vivante : vaguelettes qui scintillent sur le lac, filets de courant sur la Veveyse et les ruisseaux
    const t = performance.now() / 1000;
    const lx0 = Math.max(x0, LAC[0]), lx1 = Math.min(x1, LAC[1]), ly0 = Math.max(y0, LAC[2]), ly1 = Math.min(y1, LAC[3]);
    if (lx1 > lx0 && ly1 > ly0) { ctx.save(); ctx.clip(lakePath); // lac : deux nappes de houle qui glissent l'une sur l'autre, des éclats de soleil, l'écume qui va et vient au bord
    for (const [k, dx, dy, al] of [[0.22, 1.1, 0.5, 0.26], [0.37, -0.7, 0.9, 0.2]]) { const T = 256 * k, ox = (t * dx) % T, oy = (t * dy) % T; ctx.save(); ctx.translate(ox, oy); ctx.scale(k, k); ctx.globalAlpha = al; ctx.fillStyle = HOULE; ctx.fillRect((lx0 - ox) / k, (ly0 - oy) / k, (lx1 - lx0) / k, (ly1 - ly0) / k); ctx.restore(); }
    ctx.fillStyle = '#fff'; const pas = cam.z < 5 ? 14 : 7;
    for (let gx = Math.floor((lx0 - pas) / pas) * pas; gx < lx1; gx += pas) for (let gy = Math.floor((ly0 - pas) / pas) * pas; gy < ly1; gy += pas) {
      const h = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453, r = h - Math.floor(h), a = Math.sin(t * (0.6 + r) + r * 40); if (a < 0.8) continue;
      const x = gx + r * pas, y = gy + (r * 13 % 1) * pas, q = (a - 0.8) * 5; ctx.globalAlpha = q * 0.8; ctx.beginPath(); ctx.ellipse(x, y, 0.2 + q * 0.5, 0.07 + q * 0.06, 0, 0, 7); ctx.fill(); }
    ctx.lineCap = 'round'; ctx.strokeStyle = '#fff'; for (const [ph, d] of [[0, 9], [2.1, 13]]) { const m = 0.5 + 0.5 * Math.sin(t * 0.8 + ph); ctx.globalAlpha = 0.16 + 0.22 * (1 - m); ctx.lineWidth = 1.6 + 3.4 * m; ctx.setLineDash([d, 3, d * 0.6, 5]); ctx.lineDashOffset = t * 0.5 + ph * 9; ctx.stroke(GROUND.shore); }
    ctx.setLineDash([]); ctx.restore(); }
    // plusieurs filets décalés (de moins d'une demi-largeur : ils restent dans le lit), chacun à sa vitesse
    ctx.save(); ctx.lineCap = 'round';
    for (const [w, m] of filetsM) { const p = vus(m, x0, x1, y0, y1); if (p) for (const [ox, oy, v, d1, d2, al] of WATER_FILETS) {
      const k = w / 7; ctx.save(); ctx.translate(ox * k, oy * k); ctx.strokeStyle = `rgba(255,255,255,${al})`; ctx.lineWidth = Math.max(0.25, w * 0.06);
      ctx.setLineDash([d1, d2, d1 * 0.5, d2 * 1.6]); ctx.lineDashOffset = -t * v; ctx.stroke(p); ctx.restore(); } }
    ctx.setLineDash([]); ctx.restore();
  })();
  solVu(S.b);
  const vis = blds.filter(b => b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1);
  // ombres portées
  ctx.fillStyle = 'rgba(20,20,40,0.22)';
  for (const b of vis) { ctx.beginPath(); for (const [x, y] of b.p) ctx.lineTo(x + b.h * 0.22, y + b.h * 0.3); ctx.fill(); }
  // cible de la mission
  const tg = missionTarget(), t = performance.now() / 1000;
  if (tg && !mission.match && (!hideTg() || Math.hypot(tg.tx - player.x, tg.ty - player.y) < 25)) {
    ctx.strokeStyle = mission.stage ? '#38d16a' : '#ffd23a'; ctx.lineWidth = 0.6;
    for (const k of [0, 0.5]) { const r = 2 + ((t + k) % 1) * 5; ctx.globalAlpha = 1 - ((t + k) % 1); ctx.beginPath(); ctx.arc(tg.tx, tg.ty, r, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  const P = (x, y, z) => { const k = H / (H - Math.min(z, H * 0.7)); return [cx + (x - cx) * k, cy + (y - cy) * k]; };
  for (const w of walls) if (w.x1 > x0 && w.x0 < x1 && w.y1 > y0 && w.y0 < y1) {
    for (const e of w.edges) if (e.nx * (e.mx - cx) + e.ny * (e.my - cy) < 0) quad(P, [[e.q[0], e.q[1], 0], [e.r[0], e.r[1], 0], [e.r[0], e.r[1], 1.1], [e.q[0], e.q[1], 1.1]], e.col);
    quad(P, w.p.map(([x, y]) => [x, y, 1.1]), '#cfc6b4');
  }
  { const c = new Path2D(); let n = 0; for (const [x, y] of percees) if (x > x0 && x < x1 && y > y0 && y < y1) { c.moveTo(x + 1.3, y); c.arc(x, y, 1.3, 0, 7); n++; } // ouvertures dans les murets, là où passe un chemin
    if (n) { ctx.save(); ctx.clip(c); solVu(S.b); ctx.restore(); } }
  for (const sh of shelters) if (sh.x > x0 && sh.x < x1 && sh.y > y0 && sh.y < y1) drawShelter(sh, P);
  for (const [x, y, a] of tombes) if (x > x0 && x < x1 && y > y0 && y < y1) { // stèle : une plaque debout en tête de dalle, vue en perspective
    const c = Math.cos(a), s = Math.sin(a), bx = x + s * 0.9, by = y - c * 0.9, A = [bx - c * 0.42, by - s * 0.42], B = [bx + c * 0.42, by + s * 0.42], [ax, ay] = P(A[0], A[1], 0.9), [qx, qy] = P(B[0], B[1], 0.9);
    ctx.fillStyle = '#6f6c66'; ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.lineTo(qx, qy); ctx.lineTo(ax, ay); ctx.fill();
    ctx.strokeStyle = '#c9c6bd'; ctx.lineWidth = 0.14; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(qx, qy); ctx.stroke(); }
  for (const c of chantiers) if (c.x1 > x0 && c.x0 < x1 && c.y1 > y0 && c.y0 < y1) {
    ctx.fillStyle = '#b39a72'; ctx.fill(c.path); ctx.fillStyle = 'rgba(90,70,40,0.25)'; for (const [x, y, r] of c.tas) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    ctx.lineWidth = 0.35; ctx.strokeStyle = '#fff'; ctx.stroke(c.path); ctx.setLineDash([1, 1]); ctx.strokeStyle = '#d8232a'; ctx.stroke(c.path); ctx.setLineDash([]);
    ctx.fillStyle = '#f07a1a'; for (const [x, y] of c.p) { ctx.beginPath(); ctx.arc(x, y, 0.45, 0, 7); ctx.fill(); }
    if (c.big) { const [x, y] = c.c; drawBox(P, x, y, 3, 2.2, 0, 2.2, '#f2b51c', '#e0a10f', cx, cy); drawBox(P, x - 1.2, y, 1.4, 1.6, 2.2, 3.4, '#f2b51c', '#3a4a5a', cx, cy);
      const [ax, ay] = P(x + 1.5, y, 2.4), [bx, by] = P(x + 4.5, y - 1, 3.5), [qx, qy] = P(x + 6, y - 0.5, 0.5);
      ctx.strokeStyle = '#d99a0b'; ctx.lineWidth = 0.45; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(qx, qy); ctx.stroke(); }
  }
  for (const b of BENNES) if (b.x > x0 && b.x < x1 && b.y > y0 && b.y < y1) { drawBox(P, b.x, b.y, b.l, b.w, 0, b.h, b.col, b.dans ? shade(b.col, 0.7) : shade(b.col, 1.08), cx, cy, b.a); if (b.dans) drawBox(P, b.x, b.y, b.l - 0.5, b.w - 0.5, b.h, b.h, b.dans, b.dans, cx, cy, b.a); } // déchèterie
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
    if (m) { // balle (b : 0 chez toi, 1 en face ; y : de côté), raquettes qui la suivent, zone de frappe
      const u = (m.b - 0.5) * 2.74, y = m.y0 + (m.y1 - m.y0) * (m.dir > 0 ? m.b : 1 - m.b), hgt = Math.abs(Math.sin(m.b * Math.PI * 2)) * 0.22, bon = m.wait <= 0 && m.dir < 0 && m.b <= 0.25;
      ctx.fillStyle = bon ? 'rgba(80,230,120,0.45)' : 'rgba(255,255,255,0.10)'; ctx.fillRect(-1.37, -0.76, 0.685, 1.52); // vert : frappe !
      const raquette = (x, yy, col, tap) => { ctx.save(); ctx.translate(x + tap, yy); ctx.fillStyle = '#b98a55'; ctx.fillRect(x < 0 ? -0.22 : 0.06, -0.025, 0.16, 0.05); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, 0.1, 0.13, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#222'; ctx.lineWidth = 0.015; ctx.stroke(); ctx.restore(); };
      m.ry = (m.ry ?? 0) + (y - (m.ry ?? 0)) * 0.2; m.tap = (m.tap || 0) * 0.85; m.tapOp = (m.tapOp || 0) * 0.85;
      raquette(-1.45, m.ry, '#d8232a', m.tap * 0.3); raquette(1.45, m.ry, '#22252b', -m.tapOp * 0.3);
      if (m.wait <= 0) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(u, y, 0.035, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#555'; ctx.lineWidth = 0.008; ctx.beginPath(); ctx.arc(u + hgt * 0.5, y - hgt * 0.5, 0.045 + hgt * 0.08, 0, 7); ctx.fill(); ctx.stroke(); } }
    ctx.restore();
  }
  for (const tb of terrasses) if (tb.x > x0 && tb.x < x1 && tb.y > y0 && tb.y < y1) drawTerrasse(tb, t);
  for (const p of peds) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) drawPerson(p.x, p.y, p.a, p.shirt, p.skin, p.down > 0, t * p.sp * 2);
  for (const o of OISEAUX) if (o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1) { // cygne blanc (long cou) ou canard (tête verte), petite vague derrière
    const s = o.cygne ? 1.2 : 0.8; ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a);
    if (o.sp > 0.1) { ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.moveTo(-0.9 * s, -0.4 * s); ctx.lineTo(-0.3 * s, 0); ctx.lineTo(-0.9 * s, 0.4 * s); ctx.stroke(); }
    ctx.fillStyle = o.cygne ? '#f7f7f2' : '#8a6a48'; ctx.beginPath(); ctx.ellipse(0, 0, 0.55 * s, 0.3 * s, 0, 0, 7); ctx.fill();
    if (o.cygne) { ctx.strokeStyle = '#f7f7f2'; ctx.lineWidth = 0.13; ctx.beginPath(); ctx.moveTo(0.3, 0); ctx.quadraticCurveTo(0.75, 0.05, 0.7, 0); ctx.stroke(); ctx.fillStyle = '#e8792a'; ctx.fillRect(0.75, -0.05, 0.15, 0.1); }
    else { ctx.fillStyle = '#2f7a3a'; ctx.beginPath(); ctx.arc(0.38, 0, 0.16, 0, 7); ctx.fill(); ctx.fillStyle = '#e8b52a'; ctx.fillRect(0.5, -0.04, 0.1, 0.08); }
    ctx.restore(); }
  if (FOURCHETTE && FOURCHETTE.x > x0 - 15 && FOURCHETTE.x < x1 + 15 && FOURCHETTE.y > y0 - 15 && FOURCHETTE.y < y1 + 15) drawFourchette(FOURCHETTE, P, t);
  for (const o of vehicles) if (o.type === 'boat' && o.x > x0 - 10 && o.x < x1 + 10 && o.y > y0 - 10 && o.y < y1 + 10) drawCar(o);
  for (const o of vehicles) if (o.type !== 'boat' && o.x > x0 - 10 && o.x < x1 + 10 && o.y > y0 - 10 && o.y < y1 + 10) drawCar(o);
  for (const p of [...peds, ...(v ? [] : [player])]) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && cell(p.x, p.y) & GUE) { // dans la rivière : ronds dans l'eau et éclaboussures
    ctx.strokeStyle = '#e6f3fb'; ctx.lineWidth = 0.09; for (const k of [0, 0.5]) { const q = (t * 1.2 + k + (p.x % 1)) % 1; ctx.globalAlpha = 0.7 * (1 - q); ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.4 + q * 1.3, 0.3 + q * 1, p.a || 0, 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { const a = t * 7 + i * 1.7 + p.x, r = 0.45 + 0.25 * Math.sin(t * 9 + i); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 0.06, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; }
  if (!v && !dessus(player)) drawMoi();
  const fantomes = ok => { for (const o of vehicles) if (o !== v && o.type !== 'boat' && o.x > x0 - 10 && o.x < x1 + 10 && o.y > y0 - 10 && o.y < y1 + 10 && ok(o)) drawCar(o);
    for (const p of peds) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && ok(p)) drawPerson(p.x, p.y, p.a, p.shirt, p.skin, p.down > 0, t * p.sp * 2); };
  // souterrains et ponts du train : le sol est redessiné par-dessus ce qui passe dessous, puis on dessine ce qui roule ou marche au-dessus
  const couvreVu = vus(couvreM, x0 - 10, x1 + 10, y0 - 10, y1 + 10);
  if (couvreVu) { ctx.save(); ctx.clip(couvreVu); solVu(S.b);
    if (player.sous) { ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(20,18,26,0.16)'; for (const [, w, p] of GROUND.ug) { ctx.lineWidth = +w; ctx.stroke(p); } } // on devine la route quand on est dedans
    ctx.globalAlpha = 0.15; fantomes(e => !dessus(e)); ctx.restore(); } // comme sous un arbre : on devine qui passe dessous
  const moiDessous = () => { ctx.globalAlpha = player.voile ?? 0.3; if (v) drawCar(v); else drawMoi(); ctx.globalAlpha = 1; };
  if (player.sous) moiDessous(); // sous terre : notre silhouette passe sous ce qui roule au-dessus
  for (const p of peds) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && dessus(p)) drawPerson(p.x, p.y, p.a, p.shirt, p.skin, p.down > 0, t * p.sp * 2);
  for (const o of vehicles) if (o.type !== 'boat' && o.x > x0 - 10 && o.x < x1 + 10 && o.y > y0 - 10 && o.y < y1 + 10 && dessus(o)) drawCar(o);
  if (!v && dessus(player)) drawMoi();
  if (typeof dessinerJeux === 'function') dessinerJeux(x0, x1, y0, y1); // buts, balle, arrivée (jeux.js)
  if (typeof dessinerBornes === 'function') dessinerBornes(x0, x1, y0, y1); // écriteaux des modes (modes.js)
  ctx.lineCap = 'round';
  const trainsVus = drawTrains(x0, x1, y0, y1);
  // arbres : couronne en hauteur (fausse perspective), ombre décalée ; peints entre les petits bâtiments (édicules, cabanons) et les grands
  const drawTrees = () => { for (const [x, y, r] of M.trees) {
    if (x < x0 || x > x1 || y < y0 || y > y1 || mission?.match && Math.hypot(x - mission.from.x, y - mission.from.y) < r + 4) continue; // pas de feuillage sur la table pendant un match
    const h = 4 + r * 1.3, k = H / (H - h), tx = cx + (x - cx) * k, ty = cy + (y - cy) * k;
    ctx.fillStyle = 'rgba(20,40,20,0.22)'; ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.4, r * 0.85, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f7a35'; ctx.beginPath(); ctx.arc(tx, ty, r * k, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a9a45'; ctx.beginPath(); ctx.arc(tx - r * k * 0.25, ty - r * k * 0.3, r * k * 0.6, 0, 7); ctx.fill();
  } };
  // bâtiments : murs vus en perspective puis toit, du plus loin au plus près ; distance à la façade la plus proche (par le centre, les maisons longues et mitoyennes passaient l'une sur l'autre)
  for (const b of vis) b.loin = distFacade(b.p, cx, cy);
  vis.sort((a, b) => b.loin - a.loin);
  for (const b of [...vis.filter(b => b.h < 9), null, ...vis.filter(b => b.h >= 9)]) { // null : les arbres
    if (!b) { ctx.globalAlpha = 1; drawTrees(); continue; }
    ctx.globalAlpha = 1;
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
  ctx.globalAlpha = 1; for (const b of vis) b.dessus?.(P, cx, cy, t); // ce qui est posé sur un toit n'est jamais caché par celui du voisin

  ctx.globalAlpha = 0.15; fantomes(e => !e.sous && underBuilding(e.x, e.y)); ctx.globalAlpha = 1; // comme sous un tunnel : on devine qui passe sous les immeubles
  const dedans = !player.sous && underBuilding(player.x, player.y);
  for (const p of passages) { const k = player.sous ? 0 : passageK(p); if (k) { ctx.fillStyle = `rgba(20,18,26,${0.16 * k})`; ctx.fill(p.path); } } // l'immeuble reste plein : on devine le couloir, comme la route d'un tunnel
  drawBord(x0, x1, y0, y1);
  // silhouette du joueur par-dessus les toits, pour ne jamais le perdre dans les ruelles
  const sousArbre = M.trees.some(([x, y, r]) => Math.abs(x - player.x) < r && Math.abs(y - player.y) < r && Math.hypot(x - player.x, y - player.y) < r);
  player.voile = (player.voile ?? 0.45) + ((sousArbre ? 0.15 : player.sous || dedans ? 0.3 : 0.45) - (player.voile ?? 0.45)) * 0.08; ctx.globalAlpha = player.voile; // fondu, pas de saut // sous les feuillages, à peine deviné
  if (!player.sous) { if (v) drawCar(v); else drawMoi(); }
  ctx.globalAlpha = 1;
  if (mission instanceof Incendie) { const f = mission.to, t = performance.now() / 1000, [fx, fy] = P(f.x, f.y, 9), k = mission.arrose ? Math.max(0.2, 1 - mission.eau / 4) : 1; // flammes sur le toit, fumée qui monte ; elles baissent quand on arrose
    if (mission.arrose && v) { ctx.strokeStyle = 'rgba(120,190,255,0.8)'; ctx.lineWidth = 0.5; ctx.setLineDash([0.8, 0.5]); ctx.lineDashOffset = -t * 12; ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.quadraticCurveTo((v.x + fx) / 2, (v.y + fy) / 2 - 6, fx, fy); ctx.stroke(); ctx.setLineDash([]); }
    for (let i = 0; i < 6; i++) { const a = (t * 0.4 + i / 6) % 1; ctx.fillStyle = `rgba(70,70,74,${0.35 * (1 - a)})`; ctx.beginPath(); ctx.arc(fx + Math.sin(i * 2 + t) * 2 + a * 6, fy - a * 14, 1.5 + a * 4, 0, 7); ctx.fill(); }
    for (let i = 0; i < 9; i++) { const r = (1.2 + Math.sin(t * 9 + i * 1.7) * 0.4) * k, ox = Math.cos(i * 2.4) * 2.2 * k, oy = Math.sin(i * 2.4) * 2.2 * k - Math.abs(Math.sin(t * 6 + i)) * 1.2;
      ctx.fillStyle = i % 3 ? '#ff7a1a' : '#ffd23a'; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(fx + ox, fy + oy, r, 0, 7); ctx.fill(); } ctx.globalAlpha = player.voile; }
  if (typeof dessinerJoueurs === 'function') dessinerJoueurs(); // multijoueur (multi.js)
  ctx.globalAlpha = 1;
  for (const p of peds) if ((p.fixed || p.hail) && !p.down && p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) { drawPerson(p.x, p.y, p.a, p.shirt, p.skin, false, 0); if (p.cheveux) dessinerCoiffe(p.x, p.y, p.a, '', p.cheveux); }
  if (nuitFixe ?? opts.nuit) night(cx, cy, x0, x1, y0, y1, P, H, vis);
  // ---- écran : enseignes, bulles, interface ----
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (mission?.match) { const m = mission.match; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 54px system-ui'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.fillStyle = '#fff'; // score en grand
    const yy = innerHeight * 0.24; ctx.strokeText(`${m.me} – ${m.op}`, innerWidth / 2, yy); ctx.fillText(`${m.me} – ${m.op}`, innerWidth / 2, yy); ctx.font = 'bold 15px system-ui'; ctx.lineWidth = 4; const qui = `toi – ${m.nom || 'l’autre'}`; ctx.strokeText(qui, innerWidth / 2, yy + 38); ctx.fillText(qui, innerWidth / 2, yy + 38); }
  let W = innerWidth, Hs = innerHeight; const toS = (x, y) => { const c = Math.cos(cam.r), s = Math.sin(cam.r), dx = x - cx, dy = y - cy; return [(dx * c - dy * s) * cam.z + innerWidth / 2, (dx * s + dy * c) * cam.z + innerHeight / 2]; };
  const lift = (x, y, h) => { const k = H / (H - h); return toS(cx + (x - cx) * k, cy + (y - cy) * k); };
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const pastille = p => opts.icones && !epure || p.dd || p === tg && !hideTg(); // p.dd : partenaire Ding Dông (modes.js), toujours visible // option « icônes » décochée : seule la destination reste
  for (const p of places) {
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
    const [sx, sy] = lift(p.x, p.y, 10);
    if (pastille(p)) { drawBlip(p, sx, sy, p === tg && !hideTg() ? 26 : p.dd ? 28 : 18); if (p.dd) { ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, sy, 16, 0, 7); ctx.stroke(); } } // anneau jaune Ding Dông
  }
  for (const p of [...stops, ...(mission?.match ? [] : tables), ...(VELO ? [VELO] : [])]) if (pastille(p) && p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) { const [sx, sy] = toS(p.x, p.y); drawBlip(p, sx, sy, p === tg && !hideTg() ? 26 : 18); }
  if (!epure) for (const [tr, x, y] of trainsVus) { // étiquette du train : ligne, destination, retard
    const [sx, sy] = toS(x, y), t = `🚆 ${tr.d.n} → ${tr.d.to}${tr.d.delay ? ` (+${tr.d.delay} min)` : ''}${tr.quai ? ` · à quai${tr.d.voie ? ' ' + tr.d.voie : ''}` : tr.d.voie && tr.d.t > Date.now() ? ` · voie ${tr.d.voie}` : ''}`;
    ctx.font = 'bold 12px system-ui'; const w = ctx.measureText(t).width + 14; box(sx - w / 2, sy - 34, w, 20); ctx.fillStyle = '#fff'; ctx.fillText(t, sx, sy - 24);
  }
  const moi = [...vehicles.filter(o => o.tutT > 0).map(o => ({ x: o.x, y: o.y - 2, say: o.type === 'bike' ? 'Dring dring !' : 'Tut-tut !', sayT: 1 })), ...(player.sayT > 0 ? [{ x: (v || player).x, y: (v || player).y - 4, say: player.say, sayT: player.sayT }] : [])];
  const gros = epure?.gros || 1; // projeté : bulles plus grandes si on veut
  for (const p of [...peds, ...bavards, ...clients, ...moi]) if (p.sayT > 0 && (!epure || epure.bulles || p.cortege) && p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) {
    let [sx, sy] = p.haut ? lift(p.x, p.y, p.haut) : toS(p.x, p.y); if (p.haut) sy -= 1.2 * cam.z; if (gros > 1) { ctx.save(); ctx.translate(sx, sy); ctx.scale(gros, gros); sx = sy = 0; } ctx.font = 'bold 13px system-ui'; const ls = wrap(p.say, 230), w = Math.max(...ls.map(l => ctx.measureText(l).width)) + 14, h = 6 + ls.length * 16;
    if (p.haut && gros === 1) { sx = clamp(sx, w / 2 + 8, innerWidth - w / 2 - 8); sy = clamp(sy, h + 90, innerHeight - 8); } // sur un toit au bord de l'écran : la bulle reste lisible
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - 14 - h, w, h, 8); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx - 4, sy - 15); ctx.lineTo(sx, sy - 8); ctx.lineTo(sx + 4, sy - 15); ctx.fill();
    ctx.fillStyle = '#111'; ls.forEach((l, i) => ctx.fillText(l, sx, sy - 14 - h + 11 + i * 16)); if (gros > 1) ctx.restore();
  }
  if (!epure && !ex.on && !mission?.match && typeof flechesJoueurs === 'function') flechesJoueurs(toS); // les autres hors de l'écran (multi.js)
  if (typeof jeuxEcran === 'function') jeuxEcran(); // compte à rebours, classement (jeux.js)
  // flèche vers la cible
  if (tg && !hideTg()) {
    const [px, py] = toS(player.x, player.y), a = Math.atan2(tg.ty - player.y, tg.tx - player.x) + cam.r, d = Math.hypot(tg.tx - player.x, tg.ty - player.y);
    if (d > 12) {
      ctx.save(); ctx.translate(px + Math.cos(a) * 46, py + Math.sin(a) * 46); ctx.rotate(a);
      ctx.fillStyle = mission.stage ? '#38d16a' : '#ffd23a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  if (TOUCH) { const U = 0.72; ctx.setTransform(dpr * U, 0, 0, dpr * U, 0, 0); W /= U; Hs /= U; } // téléphone : interface plus petite, la ville reste à l'échelle
  ui: { // toute l'interface ; en Soirée Léon, rien que les touches, et seulement quand la souris bouge
  const calme = epure && !ex.on ? performance.now() - bouge : 0; cv.style.cursor = calme > 4000 && !showHelp ? 'none' : '';
  if (epure && !ex.on) { if (calme < 4000 && !showHelp) { ctx.globalAlpha = Math.min(1, (4000 - calme) / 800); ctx.font = 'bold 13px system-ui'; const t = TOUCH ? '☰ menu' : 'H menu  ·  P réglages de la soirée', w = ctx.measureText(t).width + 24; box(W / 2 - w / 2, 12, w, 28); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(t, W / 2, 20);
      ctx.font = '11px system-ui'; ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.textAlign = 'right'; ctx.fillText('Carte © OpenStreetMap · Cartoriviera · swisstopo', W - 12, Hs - 22); ctx.textAlign = 'left'; ctx.globalAlpha = 1; } break ui; }
  // panneau en haut à gauche
  box(12, 12, 230, 62);
  ctx.fillStyle = '#ffd23a'; ctx.font = 'bold 20px system-ui'; ctx.fillText(`${money} CHF`, 24, 20);
  if (typeof profilOk !== 'undefined' && profilOk) { ctx.fillStyle = '#9fe0ff'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'right'; ctx.fillText(`👤 ${nomEnLigne()}`, 232, 24); ctx.textAlign = 'left'; } // profil en ligne connecté
  if (v?.T?.nitro) { ctx.fillStyle = '#333'; ctx.fillRect(24, 66, 206, 4); ctx.fillStyle = v.flam ? '#ff7a1a' : '#4fc3f7'; ctx.fillRect(24, 66, 206 * clamp(v.nit ?? 1, 0, 1), 4); } // réserve de nitro
  ctx.fillStyle = '#ddd'; ctx.font = '13px system-ui';
  ctx.fillText(v ? `${v.type === 'boat' ? 'Bateau' : v.type === 'bus' ? 'Bus' : v.type === 'bike' ? (v.m === 'cargo' ? 'Vélo cargo' : 'Vélo') : TYPES[v.type].hud || 'Voiture'} · ${Math.round(sp * 3.6)} km/h` : (player.avec ? 'À bord' : 'À pied'), 24, 48);
  ctx.textAlign = 'right'; ctx.fillText(`${deliveries} livraison${deliveries > 1 ? 's' : ''}`, 232, 48); ctx.textAlign = 'left';
  if (!TOUCH) { let kx = 14, ky = 80; ctx.globalAlpha = 0.75; ctx.textBaseline = 'middle'; // touches utiles, discrètes sous le compteur : 1re ligne fixe, 2e selon la situation
    const aide = [['H', 'menu'], ['M', 'carte'], ['C', 'explorer'], null, ['E', v || player.avec ? 'descendre' : 'monter'], ...(v ? [...(v.type !== 'boat' ? [['Q', leger(v) ? 'sonnette' : 'klaxon']] : []), ['Espace', 'frein'], ...(v.type === 'charrette' ? [['Maj', 'courir']] : []), ...(v.T?.nitro ? [['Maj', 'nitro']] : [])] : [['Maj', 'courir']]), ...(v?.m === 'cargo' ? [['T', 'tournées']] : []), ...(bon.n && mission instanceof Livraison ? [['B', `bon (${bon.n})`]] : []), ...(garageNear || !v && boutiqueNear() ? [['G', garageNear ? 'garage' : 'boutique']] : []), ...(opts.skate && (!v || v.type === 'skate') ? [['K', v ? 'ranger' : 'planche']] : [])];
    if (v?.m === 'pompiers') aide.push(['R', 'au feu']);
    const pad = [...(navigator.getGamepads?.() || [])].some(Boolean), PADK = { H: 'Options', M: 'pavé', C: 'Share', E: '△', Q: 'R3', Espace: 'R1', Maj: 'L3', K: '▢', R: '○', G: '○' }; // manette branchée : ses boutons à la place des touches
    for (const a of aide) { if (!a) { kx = 14; ky += 24; continue; } const k = pad ? PADK[a[0]] : a[0], l = a[1]; const kw = (pad ? boutonPad : toucheClavier)(ctx, k, kx, ky + 10);
      ctx.textAlign = 'left'; ctx.font = 'bold 12px system-ui'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.strokeText(l, kx + kw + 5, ky + 10); ctx.fillStyle = '#fff'; ctx.fillText(l, kx + kw + 5, ky + 10); kx += kw + 15 + ctx.measureText(l).width; }
    ctx.globalAlpha = 1; ctx.textBaseline = 'top'; }
  const PORT = TOUCH && W < Hs; ctx.save(); if (PORT) ctx.translate(0, 138); // téléphone debout : mission et notifs sous le compteur
  // mission
  if (mission) {
    const tp = mission.stage ? mission.to : mission.from, col = mission.stage ? '#38d16a' : '#ffd23a';
    const txt = mission.txt[mission.stage], adr = mission.envie && !mission.hint ? mission.chaud() : [tp.a, tp.lieu].filter(Boolean).join(' · ');
    ctx.font = 'bold 15px system-ui'; const t1 = ctx.measureText(txt).width; ctx.font = '13px system-ui';
    const w = Math.min(W - (PORT ? 24 : 280), Math.max(t1, ctx.measureText(adr).width) + 74), h = 42 + (mission.stage && !mission.match && !mission.sansChrono ? 20 : 0), bx = W / 2 - w / 2;
    box(bx, 12, w, h); drawBlip(tp, bx + 24, 12 + h / 2, 30);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = col; ctx.font = 'bold 15px system-ui'; ctx.fillText(txt, bx + 48, 23, w - 60);
    ctx.fillStyle = '#d5d8de'; ctx.font = '13px system-ui'; ctx.fillText(adr ? '📍 ' + adr : '', bx + 48, 42, w - 60);
    if (mission.stage && !mission.match && !mission.sansChrono) { ctx.font = 'bold 14px system-ui'; ctx.fillStyle = mission.time < 10 ? '#ff5a4a' : '#fff'; ctx.fillText(`${mission.time > 1e6 ? '🌤 balade' : `⏱ ${Math.ceil(mission.time)} s`}${{ casse: '  ·  fragile', presse: '  ·  pressé', vivant: '  ·  vivant', gros: '  ·  encombrant' }[mission.kind] || ''}`, bx + 48, 61);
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
    ctx.drawImage(blip({ 'Police Riviera': 'police', 'Taxi Charlot': 'taxi', 'Hubert Mange': 'restaurant', 'Ding Dông': 'shop', 'Ping-pong': 'ping-pong', Garage: 'car', Boutique: 'gift' }[n.from] || 'bicycle', { 'Police Riviera': '#27408b', 'Taxi Charlot': '#e0a800', 'Hubert Mange': '#e5533d', 'Ding Dông': '#2f7fd8', 'Ping-pong': '#1f8a5b', Garage: '#5a6474', Boutique: '#b0408a' }[n.from] || '#ff8a1f', Math.round(34 * dpr)), nx + 11, ny + 11, 34, 34);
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
  ctx.fillText('Carte © OpenStreetMap · Cartoriviera · swisstopo · icônes Maki' + (TOUCH ? '' : (sound.muted ? ' · son coupé (N)' : '')), W - 12, 12); ctx.textAlign = 'left';
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (showMap) bigMap(tg);
  if (showHelp) help();
  const nv = document.getElementById('nouv'); if (nv) nv.style.display = showHelp || epure ? 'none' : '';
  if (tc) tc.style.display = showHelp ? 'none' : '', tc.dataset.ex = ex.on ? 1 : '', tc.dataset.ep = epure ? 1 : '';
  if (paused === true && !showHelp) { box(W / 2 - 80, Hs / 2 - 25, 160, 50); ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center'; ctx.fillText('Pause', W / 2, Hs / 2 - 12); ctx.textAlign = 'left'; }
}
// deux dessins bien différents : touche de clavier (carrée, claire, en relief) et bouton de manette (rond ou pastille sombre, couleur PlayStation) ; x = bord gauche, y = milieu ; rendent la largeur
function toucheClavier(c, t, x, y) {
  c.font = 'bold 12px system-ui'; const w = Math.max(20, c.measureText(t).width + 11);
  c.fillStyle = '#8d929c'; c.beginPath(); c.roundRect(x, y - 9, w, 20, 4); c.fill(); c.fillStyle = '#f6f5f0'; c.beginPath(); c.roundRect(x, y - 10, w, 18, 4); c.fill();
  c.fillStyle = '#1b1d22'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + w / 2, y - 0.5); c.textAlign = 'left'; return w;
}
const PADCOL = { '△': '#5ad1b0', '○': '#ff7a5c', '✕': '#8fb4ff', '▢': '#f09ad0' };
function boutonPad(c, t, x, y) {
  c.font = 'bold 12px system-ui'; const w = PADCOL[t] ? 21 : c.measureText(t).width + 16;
  c.fillStyle = '#15171c'; c.strokeStyle = PADCOL[t] || '#9aa3b5'; c.lineWidth = 1.6; c.beginPath(); c.roundRect(x, y - 10, w, 21, 10.5); c.fill(); c.stroke();
  c.fillStyle = PADCOL[t] || '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + w / 2, y + 1); c.textAlign = 'left'; return w;
}
function box(x, y, w, h) { ctx.fillStyle = 'rgba(18,20,26,0.78)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); }
function minimap(x, y, s, tg) {
  const R = 180; // mètres de chaque côté
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, s, s, 10); ctx.clip();
  ctx.fillStyle = BRUME; ctx.fillRect(x, y, s, s);
  const k = s / (2 * R);
  { const a = Math.max(0, player.x - R), b = Math.max(0, player.y - R), c = Math.min(GW, player.x + R), d = Math.min(GH, player.y + R); // seulement le carré autour du joueur (avant : toute la carte réduite à chaque image, 13 ms)
    if (c > a && d > b) ctx.drawImage(mapC, a, b, c - a, d - b, x + s / 2 + (a - player.x) * k, y + s / 2 + (b - player.y) * k, (c - a) * k, (d - b) * k); }
  ctx.restore(); // pastilles hors découpe (à 110 m elles restent loin du bord) : sous un clip arrondi, Safari paie chaque drawImage (7 ms pour 64 pastilles)
  for (const p of places) {
    const bx = x + s / 2 + (p.x - player.x) * k, by = y + s / 2 + (p.y - player.y) * k;
    if (Math.abs(p.x - player.x) < 110 && Math.abs(p.y - player.y) < 110 && Math.hypot(p.x - player.x, p.y - player.y) < 110) drawBlip(p, bx, by, 10);
  }
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, s, s, 10); ctx.clip();
  if (tg && !hideTg()) {
    const tx = clamp(x + s / 2 + (tg.tx - player.x) * k, x + 6, x + s - 6), ty = clamp(y + s / 2 + (tg.ty - player.y) * k, y + 6, y + s - 6);
    ctx.fillStyle = mission.stage ? '#38d16a' : '#ffd23a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(tx, ty, 5, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (typeof JOUEURS !== 'undefined') for (const j of JOUEURS.values()) pointJoueur(j, clamp(x + s / 2 + (j.gx - player.x) * k, x + 7, x + s - 7), clamp(y + s / 2 + (j.gy - player.y) * k, y + 7, y + s - 7), 5); // les autres : au bord s'ils sont plus loin
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, 4, 0, 7); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y, s, s, 10); ctx.stroke();
}
// noms de rues pour la grande carte : sur le plus long tronçon de chaque rue ; L = longueur totale de la rue
const streetLabels = new Map();
for (const r of M.roads) if (r.n) for (let i = 1; i < r.p.length; i++) {
  const [ax, ay] = xy(r.p[i - 1]), [bx, by] = xy(r.p[i]), l = Math.hypot(bx - ax, by - ay);
  if (ax < 0 || ay < 0 || ax > GW || ay > GH || bx < 0 || by < 0 || bx > GW || by > GH) continue;
  let a = Math.atan2(by - ay, bx - ax); if (Math.abs(a) > Math.PI / 2) a += Math.PI;
  const o = streetLabels.get(r.n) || { n: r.n, l: 0, L: 0 }; o.L += l; if (l > o.l) Object.assign(o, { x: (ax + bx) / 2, y: (ay + by) / 2, a, l }); streetLabels.set(r.n, o);
}
const rues = [...streetLabels.values()].sort((a, b) => b.L - a.L); // les plus longues d'abord
function nomsPlaces(k, ox, oy, W, H, larg) { // noms qui tiennent : rue assez longue à l'écran, et pas de chevauchement
  const pris = [], out = [];
  for (const r of rues) { const w = larg(r), x = ox + r.x * k, y = oy + r.y * k; if (r.L * k < w * 1.15 || x < -w || y < -w || x > W + w || y > H + w) continue;
    const c = Math.abs(Math.cos(r.a)), s = Math.abs(Math.sin(r.a)), hw = (w * c + 12 * s) / 2 + 9, hh = (w * s + 12 * c) / 2 + 9; // rectangle droit autour du nom penché
    if (pris.some(q => Math.abs(q[0] - x) < q[2] + hw && Math.abs(q[1] - y) < q[3] + hh)) continue;
    pris.push([x, y, hw, hh]); out.push([r, x, y]); }
  return out;
}
const carte = { z: 1, x: GW / 2, y: GH / 2 }, carteK = () => Math.min(innerWidth, innerHeight) * 0.9 / Math.max(GW, GH) * carte.z; // z = 1 : toute la ville
function carteCadre() { carte.x = clamp(carte.x, 0, GW); carte.y = clamp(carte.y, 0, GH); }
function carteOuvre() { showMap = !showMap; Object.assign(carte, { z: 3, x: player.x, y: player.y }); } // ouverte sur soi, de près ; on se promène ensuite partout
function carteBouge(dx, dy) { const k = carteK(); carte.x -= dx / k; carte.y -= dy / k; carteCadre(); }
function carteZoom(f, px, py) { // autour du point visé
  const k0 = carteK(), X = carte.x + (px - innerWidth / 2) / k0, Y = carte.y + (py - innerHeight / 2) / k0; carte.z = clamp(carte.z * f, 1, 8);
  const k = carteK(); carte.x = X - (px - innerWidth / 2) / k; carte.y = Y - (py - innerHeight / 2) / k; carteCadre();
}
function bigMap(tg) {
  carteCadre(); const W = innerWidth, H = innerHeight, k = carteK(), ox = W / 2 - carte.x * k, oy = H / 2 - carte.y * k, vu = p => p.x * k + ox > -10 && p.x * k + ox < W + 10 && p.y * k + oy > -10 && p.y * k + oy < H + 10;
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(mapC, ox, oy, GW * k, GH * k);
  ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, GW * k, GH * k); ctx.clip();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(31,111,184,0.55)'; ctx.beginPath();
  for (const l of M.busLines) for (const [[ax, ay], [bx, by]] of l.segs) { ctx.moveTo(ox + ax * k, oy + ay * k); ctx.lineTo(ox + bx * k, oy + by * k); }
  ctx.stroke(); ctx.restore();
  if (carte.z > 1.8) for (const p of stops) if (vu(p)) drawBlip(p, ox + p.x * k, oy + p.y * k, 12);
  if (carte.z > 5.5) for (const p of places) if (vu(p)) drawBlip(p, ox + p.x * k, oy + p.y * k, 14); // de près : les commerces
  ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, GW * k, GH * k); ctx.clip();
  for (const [r, x, y] of nomsPlaces(k, ox, oy, W, H, r => r.w ||= ctx.measureText(r.n).width)) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(r.a);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.strokeText(r.n, 0, 0); ctx.fillStyle = '#222'; ctx.fillText(r.n, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  if (tg && !hideTg()) { ctx.font = '22px system-ui'; ctx.fillText('⭐', ox + tg.tx * k, oy + tg.ty * k); }
  if (typeof JOUEURS !== 'undefined') for (const j of JOUEURS.values()) pointJoueur(j, ox + j.gx * k, oy + j.gy * k, 7, true);
  ctx.fillStyle = '#ff3b30'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ox + player.x * k, oy + player.y * k, 6, 0, 7); ctx.fill(); ctx.stroke();
  const pad = [...(navigator.getGamepads?.() || [])].some(Boolean), t = TOUCH ? 'Glisse pour te promener, pince pour zoomer' : pad ? 'L1 et R1 : zoom  ·  stick droit : bouger  ·  pavé : fermer' : 'Flèches ou glisser : se promener  ·  molette, + et − : zoom  ·  M : fermer';
  ctx.font = '13px system-ui'; const w = ctx.measureText(t).width + 24; box(W / 2 - w / 2, 12, w, 28); ctx.fillStyle = '#fff'; ctx.fillText(t, W / 2, 27);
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
// voies de la gare : les voies parallèles près du quai, la 1 le long du bâtiment (côté lac), puis 2, 3, 4 en s'éloignant
const VOIES = (() => { const [gx, gy] = GARE.split(',').map(Number), out = [];
  for (const l of M.rails) { let best = 1e9, bp = null; for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], [bx, by] = l[i], dx = bx - ax, dy = by - ay, t = clamp(((gx - ax) * dx + (gy - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), x = ax + dx * t, y = ay + dy * t, d = Math.hypot(x - gx, y - gy); if (d < best) { best = d; bp = [x, y, Math.atan2(dy, dx)]; } }
    if (best > 40 || Math.abs(Math.sin(bp[2] - 0.68)) > 0.3) continue;
    const s = (bp[0] - gx) * -Math.sin(0.68) + (bp[1] - gy) * Math.cos(0.68), v = l.map(p => p[0] + ',' + p[1]).sort((a, b) => { const [ax, ay] = a.split(',').map(Number), [bx, by] = b.split(',').map(Number); return Math.hypot(ax - bp[0], ay - bp[1]) - Math.hypot(bx - bp[0], by - bp[1]); })[0];
    if (!out.some(o => Math.abs(o.s - s) < 2.5)) out.push({ s, v }); }
  return out.filter(o => railPath(o.v, GARE)).sort((a, b) => b.s - a.s).map(o => o.v); })(); // reliées au réseau CFF (pas le MVR)
const routeVoie = {}; // trajet passant par le quai annoncé (sinon le trajet de base)
function routeDe(d) {
  const R = ROUTES[d.dir], v = d.voie && VOIES[Math.min(d.voie, VOIES.length) - 1]; if (!R || !v || !R.stop && d.dir !== 'vignes') return R; // voie 4 : la plus éloignée que la carte connaisse
  const k = d.dir + '|' + v; if (k in routeVoie) return routeVoie[k] || R;
  const fin = { ouest: [RAIL_END.est, RAIL_END.ouest], est: [RAIL_END.ouest, RAIL_END.est], vignes: [null, RAIL_END.vignes] }[d.dir];
  const pts = fin[0] ? join(railPath(fin[0], v), railPath(v, fin[1])) : railPath(v, fin[1]), r = mkRoute(pts);
  return (routeVoie[k] = r ? { r, stop: R.stop, sGare: R.stop ? r.c[r.pts.findIndex(p => p[0] + ',' + p[1] === v)] : 0 } : null) || R;
}
const dirOf = (next, cat) => /Vignerons|Blonay|Pléiades/.test(next) ? 'blonay' : /Chexbres/.test(next) ? 'vignes' : /Montreux|Tour-de-Peilz|Clarens|Villeneuve|Burier/.test(next) ? 'est' : 'ouest';
const trainLen = (cat, dir) => dir === 'blonay' ? 30 : dir === 'vignes' ? 50 : cat === 'IR' || cat === 'IC' ? 200 : cat === 'RE' ? 150 : 75;
let departs = [], trainsLive = false;
async function chargerTrains() {
  try {
    const r = await fetch('https://transport.opendata.ch/v1/stationboard?station=Vevey&limit=40'), d = await r.json(), now = Date.now();
    const neu = d.stationboard.map(e => { const next = e.passList[1]?.station?.name || ''; return { cat: e.category, n: e.category + ' ' + e.number, to: e.to, next,
      dir: dirOf(next), voie: parseInt(e.stop.platform) || 0, t: (e.stop.departureTimestamp + (e.stop.delay || 0) * 60) * 1000, delay: e.stop.delay || 0 }; });
    departs = [...departs.filter(x => x.t > now - 300000 && !neu.some(y => y.n === x.n && y.to === x.to && Math.abs(y.t - x.t) < 900000)), ...neu]; trainsLive = true;
  } catch { if (!trainsLive) horaireType(); }
}
function horaireType() { // sans réseau : la cadence de la gare (relevée le 18/12/2026) répétée chaque heure
  const h = new Date(); h.setMinutes(0, 0, 0);
  const T = [[33, 'R 7', 'Palézieux', 'vignes'], [35, 'R 35', 'Blonay', 'blonay'], [36, 'R 3', 'Vallorbe', 'ouest'], [39, 'R 1', 'Grandson', 'ouest'], [45, 'RE 33', 'Annemasse', 'ouest'],
    [46, 'RE 33', 'Martigny', 'est'], [49, 'R 2', 'Bex', 'est'], [56, 'IR 90', 'Genève-Aéroport', 'ouest'], [3, 'IR 90', 'Brig', 'est'], [3, 'R 4', 'Vallorbe', 'ouest'],
    [5, 'R 35', 'Les Pléiades', 'blonay'], [10, 'R 2', 'Grandson', 'ouest'], [14, 'RE 33', 'Annemasse', 'ouest'], [16, 'RE 33', 'St-Maurice', 'est'], [19, 'R 1', 'Bex', 'est']];
  departs = []; for (let k = -1; k < 3; k++) for (const [m, n, to, dir] of T) departs.push({ cat: n.split(' ')[0], n, to, dir, voie: { ouest: 1, est: 2, vignes: 4 }[dir] || 0, t: h.getTime() + (k * 60 + m) * 60000, delay: 0 });
}
chargerTrains(); setInterval(chargerTrains, 60000);
const fT = dt => dt < 10 ? 1.1 * dt * dt : 110 + 22 * (dt - 10); // 22 m/s (80 km/h), freinage et démarrage sur 110 m
function trainsVisibles() {
  const now = Date.now(), out = [];
  for (const d of departs) { const R = routeDe(d); if (!R) continue;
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
let dayT = 0, nuitFixe = null; // nuitFixe : jour ou nuit imposés (Soirée Léon), null = réglage du menu
{ const h = new Date().getHours(); // réglage « Heure du jeu » du tableau de bord (ville.js)
  if (RV.heure === 'jour') nuitFixe = false; else if (RV.heure === 'nuit') { nuitFixe = true; dayT = 300; }
  else if (RV.heure === 'heure réelle') { nuitFixe = h >= 18 || h < 7; dayT = nuitFixe ? 300 : 0; } }
const nightK = () => { const ph = (dayT % 360) / 360; return clamp(Math.min((ph - 0.7) / 0.05, (1 - ph) / 0.05), 0, 1); };
const lamps = [];
for (const r of carRoads) if (!r.ug) { let acc = 12, side = 1; for (let i = 1; i < r.p.length; i++) {
  const [ax, ay] = PTS[r.p[i - 1]], [bx, by] = PTS[r.p[i]], l = Math.hypot(bx - ax, by - ay) || 1;
  for (; acc < l; acc += 40, side = -side) { const t = acc / l, o = (r.w / 2 + 0.8) * side; lamps.push([ax + (bx - ax) * t - (by - ay) / l * o, ay + (by - ay) * t + (bx - ax) / l * o]); }
  acc -= l; } }
for (const tb of terrasses) lamps.push([tb.x, tb.y]); // guirlandes : on y voit clair la nuit
const sprite = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
const glow = sprite(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.4, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const warm = sprite(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,200,120,0.9)'); r.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const cone = sprite(128, 64, g => { const r = g.createLinearGradient(0, 0, 128, 0); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, 26); g.lineTo(128, 0); g.lineTo(128, 64); g.lineTo(0, 38); g.fill(); });
const nCv = document.createElement('canvas'), nx = nCv.getContext('2d');
function night(cx, cy, x0, x1, y0, y1, P, H, vis) {
  const k = nightK(); if (!k) return;
  const f = dpr >= 1.5 ? 0.5 : 1, W = Math.ceil(cv.width * f), Hn = Math.ceil(cv.height * f); // écran retina : le voile de nuit à demi-résolution (doux de toute façon), 4 × moins de pixels
  if (nCv.width !== W || nCv.height !== Hn) { nCv.width = W; nCv.height = Hn; }
  const m = ctx.getTransform(), inV = (x, y, e = 0) => x > x0 - e && x < x1 + e && y > y0 - e && y < y1 + e;
  nx.setTransform(1, 0, 0, 1, 0, 0); nx.globalCompositeOperation = 'source-over'; nx.clearRect(0, 0, nCv.width, nCv.height);
  nx.fillStyle = `rgba(6,10,32,${0.78 * k})`; nx.fillRect(0, 0, nCv.width, nCv.height);
  nx.setTransform(new DOMMatrix().scale(f).multiply(m)); nx.globalCompositeOperation = 'destination-out';
  const lights = [];
  for (const [x, y] of lamps) if (inV(x, y)) lights.push(() => nx.drawImage(glow, x - 7, y - 7, 14, 14));
  for (const p of places) if (inV(p.x, p.y)) lights.push(() => nx.drawImage(glow, p.tx - 4, p.ty - 4, 8, 8));
  if (!player.sous) lights.push(() => nx.drawImage(glow, player.x - 5, player.y - 5, 10, 10));
  for (const f of bavards) if (f.lampion && f.x != null && inV(f.x, f.y)) lights.push(() => nx.drawImage(glow, f.x - 3.2, f.y - 3.2, 6.4, 6.4));
  for (const v of vehicles) if ((v.ai || v === player.inV || v.vx || v.vy) && v.type !== 'boat' && inV(v.x, v.y, 20) && !v.sous && !(underTunnel(v.x + Math.cos(v.a) * v.l / 2, v.y + Math.sin(v.a) * v.l / 2) && !dessus(v))) lights.push(() => {
    nx.save(); nx.translate(v.x, v.y); nx.rotate(v.a); const L = v.l / 2, s = leger(v) ? 0.45 : 1;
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
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(nCv, 0, 0, cv.width, cv.height); ctx.setTransform(m);
}
