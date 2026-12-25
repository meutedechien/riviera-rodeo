'use strict';
// Riviera Rodéo — l'argent (chargé après modes.js, avant multi.js, voir CLAUDE.md) : garage payant, « Mon garage », vêtements, petites consommations.
// Tout passe par panneau() : on essaie en direct, on paie à la fin, et partir sans payer remet tout comme avant.
const PRIX = { peinture: 30, detail: 15, motif: 60, accessoire: 40, remorque: 150, neon: 120, klaxon: 60, livraison: 20 };
// pièces : [nom, prix de chaque niveau, effet affiché, types concernés]
const PIECES = {
  moteur: ['🏎 Moteur', [150, 350, 700], 'vitesse et reprise', ['car', 'moto']],
  assistance: ['🔋 Assistance électrique', [120, 250], 'vitesse et reprise', ['bike']],
  freins: ['🛑 Freins', [80, 160], 'freinage', ['car', 'moto', 'bike']],
  pneus: ['🛞 Pneus', [100, 200], 'tenue de route', ['car', 'moto', 'bike']],
  terrain: ['⛰ Tout-terrain', [180], 'à l’aise hors des routes', ['car', 'moto', 'bike']],
  nitro: ['🔥 Nitro', [400], 'Maj : grosse accélération, se recharge', ['car', 'moto']],
  aileron: ['🪽 Aileron', [90], 'pour le style', ['car']],
};
const KLAXONS = { cor: ['Cor des Alpes', [[277, 0.45], [330, 0.45], [220, 0.8]]], cucaracha: ['Cucaracha', [[392, 0.12], [392, 0.12], [392, 0.12], [523, 0.3], [659, 0.22], [392, 0.12], [392, 0.12], [392, 0.12], [523, 0.3], [659, 0.3]]], vache: ['Meuh', [[165, 0.9, 110]]] }; // [fréquence, durée, fréquence d'arrivée]
const genreDe = v => v && (v.type === 'car' || v.type === 'van' ? 'car' : v.type === 'bike' || v.type === 'moto' ? v.type : null);
function reglages(v) { // conduite d'un véhicule modifié (lue par drive, simulation.js) ; null = de série
  const m = v.mods; if (!m) return null; const T = TYPES[v.type], k = (m.moteur || 0) + (m.assistance || 0);
  return { ...T, max: T.max * (1 + 0.1 * k), acc: T.acc * (1 + 0.2 * k), brake: T.brake * (1 + 0.25 * (m.freins || 0)), turn: T.turn * (1 + 0.07 * (m.pneus || 0)), grip: T.grip * (1 + 0.25 * (m.pneus || 0)), terrain: m.terrain ? 0.25 : 1, nitro: !!m.nitro };
}
const etatV = v => ({ color: v.color, motif: v.motif || null, motifCol: v.motifCol, mods: { ...v.mods } });
function cout(a, b, kind) { // prix du passage de l'état a à l'état b ; enlever ou revenir en arrière est gratuit
  let c = b.color !== a.color ? PRIX.peinture : 0; const A = a.mods || {}, B = b.mods || {};
  if (b.motif && b.motif !== a.motif) c += b.motif === 'remorque' ? PRIX.remorque : kind === 'bike' ? PRIX.accessoire : PRIX.motif;
  else if (b.motif && b.motifCol !== a.motifCol) c += PRIX.detail;
  for (const k in PIECES) for (let i = A[k] || 0; i < (B[k] || 0); i++) c += PIECES[k][1][i];
  for (const k of ['neon', 'klaxon']) if (B[k] && B[k] !== A[k]) c += PRIX[k];
  return c;
}
function payer(p, quoi) { if (p > money) { banner(`Il te manque ${p - money} CHF pour ${quoi}.`, 'Boutique'); sound.fail(); return false; } money -= p; return true; }

// ---------- panneau commun (souris, doigt, flèches + Entrée, manette) ----------
const fermerPanneau = paye => { const d = garageDiv; if (!d) return; garageDiv = null; d.remove(); if (!paye) d.annuler?.(); };
const puceB = (attr, txt, on, off) => `<button data-${attr} ${off ? 'disabled' : ''} style="padding:7px 10px;margin:3px;border:0;border-radius:14px;font:inherit;cursor:pointer;background:${on ? '#ffd23a' : '#333'};color:${on ? '#111' : '#eee'};${off ? 'opacity:.4' : ''}">${txt}</button>`;
const rondsB = (attr, cols, on) => cols.map(c => `<button data-${attr}="${c}" aria-label="couleur ${c}" style="width:32px;height:32px;margin:3px;border-radius:50%;cursor:pointer;background:${c};border:3px solid ${c === on ? '#ffd23a' : '#0000'}"></button>`).join('');
function panneau({ titre, sous, corps, clic, prix, garde, annuler, valider, zoom }) { // prix() absent : chaque ligne s'achète d'un clic
  fermerPanneau(); garageBtn.style.display = 'none'; showMap = false;
  const d = garageDiv = document.createElement('div'); document.body.appendChild(d); Object.assign(d, { garde, annuler, zoom }); // zoom : gros plan pendant que le panneau est ouvert (rendu.js)
  d.innerHTML = '<style>#boutique button:focus-visible{outline:3px solid #9fe0ff;outline-offset:1px}</style>'; d.id = 'boutique';
  d.style.cssText = (innerWidth > innerHeight ? 'position:fixed;left:12px;top:50%;transform:translateY(-50%);max-height:92vh;' : 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);max-height:48vh;') + 'overflow:auto;box-sizing:border-box;width:min(350px,94vw);background:rgba(18,20,26,.95);color:#eee;font:14px system-ui;border:1px solid #555;border-radius:12px;padding:14px;z-index:6;user-select:none;-webkit-user-select:none';
  d.addEventListener('pointerdown', e => e.stopPropagation());
  const zone = d.appendChild(document.createElement('div'));
  const draw = () => { const f = [...d.querySelectorAll('button:not([disabled])')].indexOf(document.activeElement), haut = d.scrollTop, p = prix?.();
    zone.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><b style="flex:1;color:#ffd23a;font-size:16px"></b><span style="color:#ffd23a;white-space:nowrap">${money} CHF</span><button data-x aria-label="Fermer" style="background:none;border:0;color:#eee;font:18px system-ui;cursor:pointer">✕</button></div><div style="color:#aaa;font-size:12px;margin-bottom:6px">${sous || ''}</div>${corps()}`
      + (prix ? `<button data-ok style="width:100%;margin-top:10px;padding:10px;border:0;border-radius:8px;font:bold 15px system-ui;cursor:pointer;background:${p > money ? '#7a3a30' : '#ffd23a'};color:${p > money ? '#fff' : '#111'}">${p > money ? `${p} CHF : il te manque ${p - money} CHF` : p ? `Payer ${p} CHF` : 'C’est tout bon'}</button>` : '');
    zone.querySelector('b').textContent = titre; d.scrollTop = haut; if (f >= 0) d.querySelectorAll('button:not([disabled])')[f]?.focus({ preventScroll: true }); };
  d.onclick = e => { const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.x != null) return fermerPanneau();
    if (t.dataset.ok != null) { const p = prix(); if (p && !payer(p, 'ça')) return; fermerPanneau(true); valider?.(p); if (p) sound.win(); return; }
    sound.clic(); if (clic(t.dataset) !== 'fini' && garageDiv === d) draw(); };
  draw(); d.querySelector('[data-x]').focus({ preventScroll: true });
}
addEventListener('keydown', e => { // flèches, Entrée et Échap pilotent le panneau, le reste du clavier garde ses effets
  const d = garageDiv; if (!d || showHelp || !/^(Arrow|Enter$|Escape$)/.test(e.code)) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Escape') return fermerPanneau();
  const b = [...d.querySelectorAll('button:not([disabled])')], i = b.indexOf(document.activeElement);
  if (e.code === 'Enter') return e.repeat ? 0 : b[i]?.click();
  const n = b[(i + (/Right|Down/.test(e.code) ? 1 : b.length - 1)) % b.length]; n?.focus(); n?.scrollIntoView({ block: 'nearest' });
}, true);

// ---------- garage : peinture, déco, pièces ----------
function openGarage(v, kind, g) {
  const avant = etatV(v), titreP = t => `<div style="margin-top:9px;font-weight:600">${t}</div>`, remet = s => { Object.assign(v, s, { mods: s.mods && Object.keys(s.mods).length ? { ...s.mods } : undefined }); v.T = reglages(v); };
  panneau({ titre: '🔧 ' + g.n, sous: 'Essaie, puis paie à la fin. Le véhicule modifié est gardé dans « Mon garage ».', prix: () => cout(avant, etatV(v), kind),
    garde: () => player.inV === v && ecart(g) < 16 && Math.hypot(v.vx, v.vy) < 3, annuler: () => remet(avant),
    corps: () => { const m = v.mods || {}, mo = MOTIFS[kind];
      return titreP(`🎨 Peinture · ${PRIX.peinture} CHF`) + rondsB('c', PAINT, v.color)
        + (mo ? titreP(kind === 'car' ? `Motif · ${PRIX.motif} CHF` : `Accessoire · ${PRIX.accessoire} CHF`) + mo.map(([k, n]) => puceB(`m="${k}"`, n + (k === 'remorque' ? ` ${PRIX.remorque}` : ''), (v.motif || '') === k)).join('') + (v.motif ? '<br>' + rondsB('mc', PAINT, v.motifCol) : '') : '')
        + Object.entries(PIECES).filter(([k, p]) => p[3].includes(kind) && !(k === 'aileron' && v.type === 'van')).map(([k, [n, prix, d]]) => { const a = avant.mods[k] || 0, c = m[k] || 0; let s = 0; // un bouton par niveau, avec le prix pour y arriver
          return titreP(`${n} <span style="font-weight:400;color:#aaa;font-size:12px">${d}</span>`) + ['Série', ...prix.map((_, i) => prix.length > 1 ? `Niv. ${i + 1}` : 'Monté')].map((t, i) => { if (i > a) s += prix[i - 1]; return puceB(`p="${k}" data-n="${i}"`, i > a ? `${t} · ${s}` : t, c === i, i < a); }).join(''); }).join('')
        + (kind === 'car' ? titreP(`💡 Néons · ${PRIX.neon} CHF`) + puceB('ne=""', 'Aucun', !m.neon) + rondsB('ne', ['#ff3bd4', '#3bd4ff', '#4dff5e', '#ffb02e', '#a56bff'], m.neon) : '')
        + (kind !== 'bike' ? titreP(`📯 Klaxon · ${PRIX.klaxon} CHF`) + puceB('k=""', 'Normal', !m.klaxon) + Object.entries(KLAXONS).map(([k, [n]]) => puceB(`k="${k}"`, n, m.klaxon === k)).join('') : ''); },
    clic: d => { const m = v.mods ||= {};
      if (d.c) v.color = d.c; if (d.mc) v.motifCol = d.mc; if (d.m != null) { v.motif = d.m || null; v.motifCol ||= '#f0f0ec'; }
      if (d.p) m[d.p] = +d.n; if (d.ne != null) m.neon = d.ne; if (d.k != null) { m.klaxon = d.k; if (d.k) sound.melodie(KLAXONS[d.k][1]); }
      v.T = reglages(v); },
    valider: p => { for (const k in v.mods) if (!v.mods[k]) delete v.mods[k]; remet(etatV(v)); if (p) { const ok = garder(v, p); banner(ok ? 'Beau travail ! Il est gardé dans « Mon garage » (H).' : 'Beau travail ! Mais « Mon garage » est plein : vends un véhicule pour garder celui-ci.', 'Garage'); } } });
}

// ---------- « Mon garage » : véhicules gardés d'une partie à l'autre, et vente ----------
const PLACES_GARAGE = 6;
const lireJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
let monGarage = lireJSON('rr-garage', []); // { g, type, m, color, motif, motifCol, mods, val : ce qui a été dépensé dessus }
const garageSauver = () => localStorage.setItem('rr-garage', JSON.stringify(monGarage));
const VENTE = [['Vélo', 'bike', '', 80], ['Vélo cargo', 'bike', 'cargo', 250], ['Compacte', 'car', 'compacte', 350], ['Moto', 'moto', '', 600], ['Camionnette', 'van', '', 700], ['Cabriolet', 'car', 'cabrio', 850], ['Sport', 'car', 'sport', 1200]];
const nomV = e => ({ taxi: 'Taxi', sport: 'Sport', cabrio: 'Cabriolet', compacte: 'Compacte', berline: 'Berline', cargo: 'Vélo cargo', police: 'Voiture de police', poste: 'Camionnette de la Poste', ambulance: 'Ambulance' })[e.m] || { bike: 'Vélo', moto: 'Moto', van: 'Camionnette' }[e.type] || 'Voiture';
function garder(v, p) { // ajoute ou met à jour ; false si c'est plein
  let e = v.g && monGarage.find(o => o.g === v.g); if (!e) { if (monGarage.length >= PLACES_GARAGE) return false; monGarage.push(e = { g: v.g = Date.now().toString(36), val: 0 }); }
  Object.assign(e, { type: v.type, m: v.m, ...etatV(v) }); e.val += p; garageSauver(); return true;
}
function amener(e) { // pose le véhicule sur la rue la plus proche ; celui déjà en ville est déplacé
  if (player.inV?.g === e.g) { banner('Tu es déjà au volant !', 'Garage'); return false; }
  const v = vehicles.find(o => o.g === e.g) || newVehicle(e.type, 0, 0, 0, e.color); if (e.m === 'cargo' && v.m !== 'cargo') enCargo(v);
  const s = nearest(player.x, player.y, (x, y) => onRoad(x, y) && Math.hypot(x - player.x, y - player.y) > 2.5 && !vehicles.some(o => o !== v && Math.hypot(o.x - x, o.y - y) < (o.l + v.l) / 2 + 0.5) && [0, 0.8, 1.57, -0.8].some(a => fits(v, x, y, a) && (v.a = a, true)), 60);
  if (!s) { banner('Pas de place ici : rapproche-toi d’une rue.', 'Garage'); return false; }
  Object.assign(v, { x: s[0], y: s[1], vx: 0, vy: 0, ai: null, g: e.g, m: e.m, color: e.color, motif: e.motif, motifCol: e.motifCol, mods: Object.keys(e.mods || {}).length ? { ...e.mods } : undefined }); v.T = reglages(v);
  if (!vehicles.includes(v)) vehicles.push(v); return true;
}
function ouvrirMonGarage() {
  showHelp = false; started = true; page = 0; ex.on = false; let aVendre = null; // vendre : deux clics
  panneau({ titre: '🏠 Mon garage', sous: `${monGarage.length} véhicule${monGarage.length > 1 ? 's' : ''} sur ${PLACES_GARAGE}. On te l’amène dans la rue la plus proche pour ${PRIX.livraison} CHF.`,
    corps: () => (monGarage.length ? monGarage.map((e, i) => `<div style="display:flex;align-items:center;gap:4px;margin:4px 0"><span style="width:22px;height:22px;border-radius:50%;background:${/^#[0-9a-f]{3,8}$/i.test(e.color) ? e.color : '#888'}"></span><span style="flex:1">${nomV(e)}${Object.values(e.mods || {}).some(Boolean) ? ' ★' : ''}</span>${puceB(`a="${i}"`, 'Amener')}${puceB(`s="${i}"`, aVendre === i ? `Sûr ? +${Math.round(e.val / 2)}` : 'Vendre', aVendre === i)}</div>`).join('') : '<div style="color:#aaa;margin:8px 0">Vide pour l’instant. Achète un véhicule ici, ou fais modifier le tien dans un garage ou une station-service.</div>')
      + '<div style="margin-top:12px;font-weight:600;border-top:1px solid #444;padding-top:8px">Acheter, livré tout de suite</div>' + VENTE.map(([n, , , p], i) => puceB(`v="${i}"`, `${n} · ${p}`, false, p > money || monGarage.length >= PLACES_GARAGE)).join(''),
    clic: d => {
      if (d.s != null) { const i = +d.s; if (aVendre !== i) { aVendre = i; return; } const e = monGarage.splice(i, 1)[0], v = vehicles.find(o => o.g === e.g); aVendre = null; money += Math.round(e.val / 2); garageSauver();
        if (v) { if (player.inV === v) player.inV = null; vehicles.splice(vehicles.indexOf(v), 1); } banner(`Vendu : +${Math.round(e.val / 2)} CHF.`, 'Garage'); return; }
      aVendre = null;
      if (d.a != null) { if (money < PRIX.livraison) return payer(PRIX.livraison, 'la livraison'); if (!amener(monGarage[d.a])) return; money -= PRIX.livraison; fermerPanneau(true); banner('Voilà ton véhicule, juste à côté.', 'Garage'); sound.porte(); return 'fini'; }
      const [n, type, m, p] = VENTE[d.v]; if (money < p || monGarage.length >= PLACES_GARAGE) return;
      const e = { g: Date.now().toString(36), type, m: m || undefined, color: PAINT[monGarage.length * 4 % PAINT.length], motif: null, mods: {}, val: p }; if (!amener(e)) return;
      money -= p; monGarage.push(e); garageSauver(); fermerPanneau(true); banner(`${n} : c’est à toi ! Livré juste à côté.`, 'Garage'); sound.win(); return 'fini'; } });
}
ACCUEIL.splice(ACCUEIL.findIndex(a => a.id === 'modes') + 1, 0, { id: 'garage', t: () => `🏠  Mon garage${monGarage.length ? ` (${monGarage.length})` : ''}` });
{ const m0 = menuAct; menuAct = id => id === 'garage' ? ouvrirMonGarage() : m0(id); }

// ---------- boutiques à pied : manger, s'habiller, se faire coiffer, offrir ----------
let tenue = lireJSON('rr-tenue', {}); // { haut, chapeau, cheveux }
const CHAPEAUX = { casquette: ['Casquette', 25], bonnet: ['Bonnet', 20], paille: ['Chapeau de paille', 35], casque: ['Casque de vélo', 45], couronne: ['Couronne', 500] };
const EN_CAS = (n, p, s) => ({ n, p, f: () => { player.tonus = Math.max(player.tonus || 0, s); banner(`Miam ! Tu cours plus vite pendant ${s < 90 ? s + ' s' : Math.round(s / 60) + ' min'}.`, 'Boutique'); } });
const autour = r => peds.filter(p => !p.down && Math.hypot(p.x - player.x, p.y - player.y) < r).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
const TOURNEE = { n: 'Tournée de sirop pour la rue', p: 40, f: () => { const l = autour(30); l.slice(0, 12).forEach(p => say(p, pick(['Santé !', 'Merci !', 'Quelle générosité !', 'À la tienne !', 'Tu es la reine… euh, le roi… bref, bravo !']), 4)); banner(l.length ? 'Tournée générale ! Toute la rue te dit merci.' : 'Personne autour… tu bois tout.', 'Boutique'); } };
const RAYONS = [ // [types de lieux, icône, ce qu'on y fait]
  [/^(cafe|shop:bakery|shop:pastry|ice_cream)$/, '☕', () => [EN_CAS('Café et croissant', 6, 90)]],
  [/^(restaurant|fast_food)$/, '🍽', p => p.k === 'fast_food' ? [EN_CAS('Sandwich', 12, 180)] : [EN_CAS('Plat du jour', 22, 360)]],
  [/^(bar|pub)$/, '🥤', () => [EN_CAS('Sirop grenadine', 4, 60), TOURNEE]],
  [/^shop:florist$/, '💐', () => [{ n: 'Bouquet à offrir', p: 15, f: () => { const q = autour(25)[0]; if (q) say(q, pick(['Pour moi ? Oh, merci !', 'Des fleurs ! Tu as fait ma journée.', 'Il ne fallait pas !']), 4); banner(q ? 'Bouquet offert à la première personne venue.' : 'Personne à qui l’offrir : il décorera ton guidon.', 'Boutique'); } }]],
  [/^shop:(kiosk|newsagent)$/, '📰', () => [{ n: 'Le journal', p: 4, f: () => banner(`À la une : ${newsLine()}`, 'Boutique') }]],
  [/^shop:(clothes|shoes|sports|fashion_accessories)$/, '👕', 'tenue'], [/^shop:hairdresser$/, '💇', 'cheveux'],
];
const boutiques = places.map(p => ({ p, r: RAYONS.find(r => r[0].test(p.k)) })).filter(b => b.r);
let boutiqueVue = null, boutiqueT = 0; // boutiqueVue.l : toutes celles de la même porte
function boutiqueNear() { // commerce à moins de 4 m de sa porte ; cherché 4 fois par seconde
  const t = performance.now(); if (t > boutiqueT) { boutiqueT = t + 250; const l = []; for (const b of boutiques) if (Math.abs(b.p.x - player.x) < 60 && Math.abs(b.p.y - player.y) < 60) { const e = ecart(b.p); if (e < 4) l.push([e, b]); } l.sort((a, b) => a[0] - b[0]); boutiqueVue = l.length ? { ...l[0][1], l: l.map(x => x[1]) } : null; }
  return boutiqueVue;
}
const nomBoutique = b => b.l?.length > 1 ? `🛍 ${b.l.length} commerces` : `${b.r[1]} ${b.p.n}`;
function ouvrirBoutique({ p, r, l }) {
  if (l?.length > 1) return panneau({ titre: '🛍 À cette porte', sous: 'Chez qui veux-tu entrer ?', garde: () => !player.inV && ecart(p) < 8, corps: () => l.map((b, i) => puceB(`i="${i}"`, nomBoutique(b).replace(/</g, '&lt;'))).join(''), clic: d => { ouvrirBoutique(l[d.i]); return 'fini'; } });
  const garde = () => !player.inV && !(player.down > 0) && ecart(p) < 8, base = { titre: `${r[1]} ${p.n}`, garde };
  if (typeof r[2] === 'string') { const quoi = r[2], avant = { ...tenue };
    return panneau({ ...base, zoom: 95, sous: 'Essaie, puis paie à la fin.', annuler: () => tenue = avant, valider: () => localStorage.setItem('rr-tenue', JSON.stringify(tenue)),
      prix: () => (tenue.haut && tenue.haut !== avant.haut ? 25 : 0) + (tenue.cheveux && tenue.cheveux !== avant.cheveux ? 20 : 0) + (tenue.chapeau && tenue.chapeau !== avant.chapeau ? CHAPEAUX[tenue.chapeau][1] : 0),
      corps: () => quoi === 'cheveux' ? `<div style="font-weight:600">Couleur · 20 CHF</div>${puceB('ch=""', 'Naturel', !tenue.cheveux)}${rondsB('ch', ['#26201c', '#6b4426', '#c98f3a', '#e9d9a8', '#c8452f', '#e85aa8', '#2f9fd2', '#3ba55c', '#b9bcc2'], tenue.cheveux)}`
        : `<div style="font-weight:600">Haut · 25 CHF</div>${puceB('h=""', 'Jaune Véloticé', !tenue.haut)}${rondsB('h', PAINT, tenue.haut)}<div style="margin-top:9px;font-weight:600">Chapeau</div>${puceB('cp=""', 'Aucun', !tenue.chapeau)}${Object.entries(CHAPEAUX).map(([k, [n, c]]) => puceB(`cp="${k}"`, `${n} · ${c}`, tenue.chapeau === k)).join('')}`,
      clic: d => { tenue = { ...tenue }; if (d.h != null) tenue.haut = d.h; if (d.cp != null) tenue.chapeau = d.cp; if (d.ch != null) tenue.cheveux = d.ch; } }); }
  const L = r[2](p); panneau({ ...base, corps: () => L.map((a, i) => puceB(`i="${i}"`, `${a.n} · ${a.p} CHF`, false, a.p > money)).join(''), clic: d => { const a = L[d.i]; if (!payer(a.p, a.n)) return; a.f(); sound.pickup(); fermerPanneau(true); return 'fini'; } });
}
function dessinerCoiffe(x, y, a, chapeau, cheveux) { // par-dessus drawPerson
  if (!chapeau && !cheveux) return; const c = ctx, rond = (r, col, X = 0.04) => { c.fillStyle = col; c.beginPath(); c.arc(X, 0, r, 0, 7); c.fill(); };
  c.save(); c.translate(x, y); c.rotate(a); if (cheveux) { c.fillStyle = cheveux; c.beginPath(); c.arc(0.02, 0, 0.2, 0.7, 5.6); c.fill(); }
  if (chapeau === 'casquette') { c.fillStyle = '#8f1f18'; c.fillRect(0.12, -0.14, 0.24, 0.28); rond(0.19, '#d8402f'); }
  else if (chapeau === 'bonnet') { rond(0.21, '#2f6fd2'); rond(0.08, '#f4f4f0'); }
  else if (chapeau === 'paille') { rond(0.36, '#e3c878'); rond(0.2, '#8a5a34'); rond(0.17, '#efd994'); }
  else if (chapeau === 'casque') { rond(0.23, '#f4f4f0'); c.fillStyle = '#3ba55c'; for (const Y of [-0.12, -0.02, 0.08]) c.fillRect(-0.12, Y, 0.32, 0.05); }
  else if (chapeau === 'couronne') { c.fillStyle = '#ffd23a'; c.strokeStyle = '#8a6a00'; c.lineWidth = 0.03; c.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 0.17 : 0.29, t = i * Math.PI / 8; c.lineTo(0.04 + Math.cos(t) * r, Math.sin(t) * r); } c.closePath(); c.fill(); c.stroke(); rond(0.11, '#c8201e'); }
  c.restore();
}

// ---------- ce qui est gardé : par le profil en ligne (multi.js) ; sans profil, l'argent reste dans ce navigateur ----------
const boutiqueDonnees = () => ({ garage: monGarage, tenue });
function boutiqueCharger(d) { // profil retrouvé : on ajoute ses véhicules à ceux d'ici
  if (Array.isArray(d.garage)) monGarage = [...d.garage, ...monGarage.filter(e => !d.garage.some(o => o.g === e.g))].filter(e => TYPES[e?.type]).slice(0, PLACES_GARAGE);
  if (d.tenue && !Object.values(tenue).some(Boolean)) tenue = d.tenue; garageSauver(); localStorage.setItem('rr-tenue', JSON.stringify(tenue));
}
function boutiqueVider() { monGarage = []; tenue = {}; garageSauver(); localStorage.removeItem('rr-tenue'); } // changement de profil
{ const b = lireJSON('rr-bourse', null); if (b) { money += +b.money || 0; deliveries += +b.deliveries || 0; } }
const bourseSauver = () => { if (profilOk) localStorage.removeItem('rr-bourse'); else localStorage.setItem('rr-bourse', JSON.stringify({ money, deliveries })); };
setInterval(bourseSauver, 5000); addEventListener('pagehide', bourseSauver);
