'use strict';
// Riviera Rodéo — tournées chronométrées, stations de vélos cargo, Lisa et ses bons (chargé après boutique.js et AVANT multi.js : les vélos créés ici ont le même numéro chez tout le monde)
const lieuT = (n, a) => places.find(p => p.n === n && (!a || (p.a || '').startsWith(a)));

// ---------- stations de vélos cargo : un écriteau fixe (BORNES, modes.js), les vélos y reviennent tout seuls ----------
const COUL_CARGO = ['#ff8a1f', '#2f7fd8', '#d8232a', '#f2c230', '#8e44ad', '#24a35a', '#e85aa8', '#17a2a2', '#f0f0ec', '#3b4048']; let nCargo = 0;
const STATIONS_CARGO = []; // { p : le lieu, b : sa borne }
for (const [p, n] of [
  [lieuT('Atelier Vélo Rayon X'), 4], [{ n: 'Gare', pied: GAREPL() }, 5], [lieuT('Bureau de la durabilité'), 2],
  ...places.filter(p => p.k === 'shop:bicycle' && !/Rayon X/.test(p.n)).map((p, i) => [p, 2 + i * 2 % 3]), // tous les magasins de vélos
  [lieuT('Fromagerie de la Grenette'), 2], [lieuT('Alimentarium'), 3], [lieuT('Musée suisse de l\'appareil photographique'), 1], [lieuT('Hôpital Riviera-Chablais, Site de la Providence'), 3], [lieuT('Centre d\'enseignement professionnel de Vevey'), 2],
  [lieuT('Le Marronnier'), 1], [lieuT('Maison de quartier - espace bel-air'), 2], [lieuT('Collège de Charmontey'), 1], [lieuT('Musée historique de Vevey'), 2], [lieuT('Collège des Crosets'), 3]]) {
  if (!p || STATIONS_CARGO.some(s => Math.hypot(s.p.pied[0] - p.pied[0], s.p.pied[1] - p.pied[1]) < 15)) continue;
  const [px, py] = p.pied, t = Object.assign(newVehicle('bike', 0, 0, 0, '#ff8a1f'), { l: 2.6, w: 0.85 }); let a = 0; // t : gabarit pour chercher la place
  const libre = (x, y, k) => walkable(x, y) && !(cell(x, y) & ROAD) && fits(t, x, y, k) && !vehicles.some(o => !o.ai && Math.hypot(o.x - x, o.y - y) < (o.l + t.l) / 2);
  const rang = (x, y, k, m) => Array.from({ length: m }, (_, i) => [x - Math.sin(k) * i * 1.15, y + Math.cos(k) * i * 1.15]); // côte à côte
  for (let m = n; m; m--) { const s = nearest(px, py, (x, y) => Math.hypot(x - px, y - py) > 2.5 && [0, 0.52, 1.05, 1.57, 2.09, 2.62].some(k => rang(x, y, k, m).every(q => libre(...q, k)) && (a = k, true)), 25); if (!s) continue;
    const vs = rang(...s, a, m).map(([x, y], i) => { const v = newVehicle('bike', x, y, a, COUL_CARGO[nCargo++ * 3 % COUL_CARGO.length]); if (i && i === m - 1 && (p.k === 'shop:bicycle' || p.n === 'Gare')) enTandem(v); else enCargo(v).charge = ['colis', 'colis', 'vide', 'legumes'][nCargo % 4]; vehicles.push(v); return v; }); // le dernier des magasins de vélos et de la gare est un tandem
    const b = { x: s[0] + 1.8, y: s[1] - 1.6, txt: '📦 Cargos', places: vs.map(v => ({ v, x: v.x, y: v.y, a: v.a })) }; BORNES.push(b); STATIONS_CARGO.push({ p, b }); break; }
}

// ---------- les tournées : des adresses fixes, dans l'ordre qu'on veut ; même départ pour tout le monde ----------
const TOURNEES = [ // [id (sert aux records, ne pas changer), nom, ce qu'on fait, lieu de départ, [objet, lieu, adresse si le nom existe deux fois]...]
  ['gare', '🚉 Premier tour', 'Une petite boucle depuis la gare, pour se chauffer.', 'Gare', [['un colis du train de 7 h', 'Musée Jenisch'], ['des affiches', 'Astor'], ['une corde de rappel', 'Randobike'], ['un projecteur', 'Théatre de la Grenette'], ['une couronne de fleurs', 'Panino Dessert', 'Avenue de la Gare'], ['une paire de lunettes', 'Pharmacie Schoen']]],
  ['velos', '🔧 La tournée des ateliers', 'Rayon X envoie des pièces à tous ses collègues.', 'Atelier Vélo Rayon X', [['une chaîne', 'Velomania'], ['trois chambres à air', 'Vall Cycle'], ['un guidon', 'Cycles Colin'], ['une selle', 'Jordan Cycles'], ['des patins de frein', 'Couture et Bicyclette'], ['une roue avant', 'Tandem']]],
  ['pain', '🥐 Les croissants de 6 h', 'Toute la ville attend son petit-déjeuner.', 'Fromagerie de la Grenette', [['30 croissants', 'Alimentarium'], ['douze tresses', 'Théâtre Le Reflet'], ['des petits pains', 'Collège du Clos'], ['une plaque de tarte', 'Bibliothèque Municipale de Vevey'], ['vingt ballons', 'Ludothèque Luciole'], ['un pain de deux kilos', 'Hôtel de Ville']]],
  ['compost', '🍌 Les épluchures', 'Lisa a besoin de seaux propres partout, et vite.', 'Bureau de la durabilité', [['un seau à compost', 'Kiss The Ground'], ['un seau à compost', 'Nabio'], ['un seau à compost', 'Fromagerie de la Grenette'], ['un seau à compost', 'Villa métisse'], ['un seau à compost', 'Vert Passion'], ['un seau à compost', 'Osez les Fleurs'], ['un seau à compost', 'Maison de quartier - espace bel-air']]],
  ['ecoles', '🎒 La récré', 'Les goûters avant la sonnerie.', 'Collège des Crosets', [['des pommes', 'Collège de Plan'], ['des pommes', 'Collège du Clos'], ['des pommes', 'Collège de l\'Aviron'], ['des pommes', 'Collège de la Veveyse'], ['des pommes', 'Collège Galeries du Rivage'], ['des pommes', 'Collège de Charmontey']]],
  ['boucle', '🏔 La grande boucle', 'D’un bout à l’autre de la ville. Prends de l’élan.', 'Gare', [['un colis', 'Riviera Bike Shop'], ['un colis', 'Musée historique de Vevey'], ['un colis', 'Hôpital Riviera-Chablais, Site de la Providence'], ['un colis', 'Alimentarium'], ['un colis', 'Collège de Charmontey'], ['un colis', 'Tandem'], ['un colis', 'Musée suisse de l\'appareil photographique'], ['un colis', 'Centre d\'enseignement professionnel de Vevey'], ['un colis', 'Atelier Vélo Rayon X']]],
].map(([id, n, d, dep, l]) => ({ id, n, d, dep: STATIONS_CARGO.find(s => s.p.n === dep), l: l.map(([it, lieu, a]) => ({ it, p: lieuT(lieu, a) })).filter(o => o.p) })).filter(t => t.dep && t.l.length > 2);
for (const t of TOURNEES) { // temps limite : trajet au plus proche voisin, détours compris
  let [x, y] = t.dep.p.pied, r = [...t.l], d = 0; while (r.length) { r.sort((a, b) => Math.hypot(a.p.tx - x, a.p.ty - y) - Math.hypot(b.p.tx - x, b.p.ty - y)); const { p } = r.shift(); d += Math.hypot(p.tx - x, p.ty - y); x = p.tx; y = p.ty; }
  t.dist = d * 1.35; t.limite = Math.round((15 + t.l.length * 5 + t.dist / 7) / 5) * 5; }
let records = lireJSON('rr-tournees', {}), bon = lireJSON('rr-bons', { n: 0, t: 0 }); // records : { id: { s : points, t : secondes } } ; bon : { n : bons en poche, t : dernier reçu }
const recordsSauver = () => localStorage.setItem('rr-tournees', JSON.stringify(records)), bonSauver = () => localStorage.setItem('rr-bons', JSON.stringify(bon));
const points = (livres, reste) => livres * 100 + Math.max(0, Math.round(reste * 10)); // reste : secondes d'avance, seulement si tout est livré
const medaille = (t, s) => s <= t.limite * 0.5 ? '🥇' : s <= t.limite * 0.7 ? '🥈' : '🥉';
const duree = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;
const meilleur = (a, b) => !a ? b : !b ? a : b.s > a.s ? b : a;

class Tournee extends Mission {
  constructor(t) { super({ kind: 'tournee', stage: 1, hint: true, t, time: t.limite, from: t.dep.p, item: '', reste: [...t.l], x: player.x, y: player.y, dd: t.l.map(o => [o.p, o.p.dd]) }); for (const o of t.l) o.p.dd = true; this.viser(); } // hint : la flèche est toujours là, même en mode difficile (records comparables) ; dd : gros picto sur les cartes
  viser() { let o = this.o && this.reste.includes(this.o) ? this.o : null; for (const q of this.reste) if (!o || ecart(q.p) < ecart(o.p) * (o === this.o ? 0.8 : 1)) o = q; // la plus proche, sans hésiter entre deux
    this.o = o; this.to = o.p; this.txt = ['', `${this.t.n} · ${this.t.l.length - this.reste.length}/${this.t.l.length} · ${o.it} pour « ${o.p.n} »`]; }
  ranger() { for (const [p, d] of this.dd) p.dd = d; }
  step(dt) {
    const v = player.inV, saut = Math.hypot(player.x - this.x, player.y - this.y); this.x = player.x; this.y = player.y;
    if (saut > 15) return this.stop('Téléportation ! La tournée est annulée.');
    if (!this.parti) { if (!v || Math.hypot(v.vx, v.vy) < 1) return; this.parti = true; banner('Top chrono ! Livre dans l’ordre que tu veux.', this.app); }
    if ((this.time -= dt) <= 0) return this.finir(false);
    this.viser(); if (ecart(this.to) > 7) return;
    if (v?.m !== 'cargo') { if (!this.dit) { this.dit = true; banner('Les colis sont dans la caisse : reviens avec le vélo cargo.', this.app); } return; }
    this.dit = false; this.reste.splice(this.reste.indexOf(this.o), 1); deliveries++; sound.pickup();
    if (!this.reste.length) return this.finir(true);
    banner(`« ${this.to.n} » : livré ! Encore ${this.reste.length}.`, this.app); this.viser();
  }
  stop(txt) { this.ranger(); this.echec(txt); }
  echec(txt) { this.ranger(); super.echec(txt); }
  finir(ok) {
    const t = this.t, livres = t.l.length - this.reste.length, s = points(livres, ok ? this.time : 0), sec = ok ? t.limite - this.time : 0, m = ok ? medaille(t, sec) : '', gain = livres * 10 + ({ '🥇': 60, '🥈': 35, '🥉': 15 }[m] || 0);
    const record = s > (records[t.id]?.s || 0); if (record) { records[t.id] = { s, t: +sec.toFixed(1) }; recordsSauver(); if (typeof profilSauver === 'function') profilSauver(); }
    this.ranger(); money += gain; mission = null; missionWait = 6; ok ? sound.win() : sound.fail();
    banner(`${ok ? `Tournée finie en ${duree(sec)} ${m}` : 'Temps écoulé'} : ${s} points, +${gain} CHF${record ? '. Nouveau record !' : '.'}`, this.app);
    voirTournee(t, `<div style="font-size:26px;font-weight:700;color:#ffd23a">${m} ${s} points</div><div>${ok ? duree(sec) : `Temps écoulé, ${livres} colis sur ${t.l.length}`} · +${gain} CHF${record ? ' · <b style="color:#7ee08a">nouveau record !</b>' : ''}</div>`);
  }
}
let enTournee = null; // une tournée remplacée par autre chose (mode, pompiers, nouveauté…) : les gros pictos sont rangés
setInterval(() => { if (enTournee && mission !== enTournee && mission?.prev !== enTournee) { enTournee.ranger(); enTournee = null; } }, 500);

function lancerTournee(t) {
  if (mission instanceof Tournee) mission.ranger(); mission = null; ex.on = false; showHelp = false; started = true;
  let v = player.inV?.m === 'cargo' ? player.inV : t.dep.b.places.map(p => p.v).find(v => v.m === 'cargo' && !(v.pris > performance.now() - 5000)); // le sien, sinon un de la station
  if (!v) v = enCargo(newVehicle('bike', 0, 0, 0, '#ff8a1f')); if (!vehicles.includes(v)) vehicles.push(v);
  const [px, py] = t.dep.p.pied, but = t.l.map(o => o.p).sort((a, b) => Math.hypot(a.tx - px, a.ty - py) - Math.hypot(b.tx - px, b.ty - py))[0]; let a = 0;
  const s = nearest(px, py, (x, y) => onRoad(x, y) && !vehicles.some(o => o !== v && Math.hypot(o.x - x, o.y - y) < (o.l + v.l) / 2 + 0.3) && [0, 0.8, 1.57, -0.8].some(k => fits(v, x, y, k) && (a = k, true)), 60); if (!s) return banner('Le départ est bouché, réessaie dans un instant.', 'Véloticé');
  if (Math.cos(a) * (but.tx - s[0]) + Math.sin(a) * (but.ty - s[1]) < 0) a += Math.PI; // le guidon vers le premier colis
  Object.assign(v, { x: s[0], y: s[1], a, vx: 0, vy: 0, ai: null }); player.inV = v; player.down = 0; player.x = cam.x = s[0]; player.y = cam.y = s[1];
  mission = enTournee = new Tournee(t); banner(`${t.n} : ${t.l.length} colis, ${duree(t.limite).replace(/,.*/, '')} au plus. Le chrono part quand tu roules.`, 'Véloticé');
}

// ---------- panneau : choix, records, classement ----------
let classement = null, classementT = 0; // { id: [[prénom, points, secondes]...] } : meilleurs scores des profils en ligne (relais /scores)
const texteSur = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
async function classementCharger(fini) { if (Date.now() - classementT < 15000) return; classementT = Date.now();
  try { const r = await fetch(RELAIS.replace('wss:', 'https:') + '/scores', { signal: AbortSignal.timeout(6000) }); if (r.ok) { classement = await r.json(); fini(); } } catch { /* hors ligne : ses propres records suffisent */ } }
const monRecord = t => records[t.id] ? `${records[t.id].t ? medaille(t, records[t.id].t) + ' ' : ''}${records[t.id].s} pts` : '';
function podium(t) {
  const moi = (nomEnLigne() || 'Toi').toLowerCase(), l = (classement?.[t.id] || []).filter(([n]) => n !== moi); if (records[t.id]) l.push([moi, records[t.id].s, records[t.id].t]); l.sort((a, b) => b[1] - a[1]);
  return l.length ? l.slice(0, 10).map(([n, s, sec], i) => `<div style="display:flex;gap:8px;padding:3px 0;${n === moi ? 'color:#ffd23a;font-weight:700' : ''}"><span style="width:20px;text-align:right">${i + 1}</span><span style="flex:1">${texteSur(String(n).replace(/^./, c => c.toUpperCase()))}</span><span>${+sec ? duree(+sec) : 'pas fini'}</span><b style="width:52px;text-align:right">${+s}</b></div>`).join('') : '<div style="color:#aaa">Personne encore : la place est libre.</div>';
}
function voirTournee(t, resultat = '') {
  const vue = () => panneau({ titre: t.n, sous: t.d, corps: () => `${resultat}<div style="margin:6px 0">${t.l.length} colis · 🥇 ${duree(t.limite * 0.5).replace(/,.*/, '')} · 🥈 ${duree(t.limite * 0.7).replace(/,.*/, '')} · limite ${duree(t.limite).replace(/,.*/, '')}</div>${puceB('go=""', resultat || mission?.t === t ? '↻ Recommencer' : '▶ C’est parti', true)}${puceB('l=""', 'Autres tournées')}<div style="margin-top:10px;font-weight:600;border-top:1px solid #444;padding-top:8px">Meilleurs scores</div>${podium(t)}`,
    clic: d => { if (d.go != null) { fermerPanneau(true); lancerTournee(t); } else ouvrirTournees(); return 'fini'; } });
  vue(); const p = garageDiv; classementCharger(() => { if (garageDiv === p) vue(); });
}
function ouvrirTournees() {
  showHelp = false; started = true; page = 0; ex.on = false; const cours = mission instanceof Tournee;
  panneau({ titre: '⏱ Tournées', sous: '100 points par colis, 10 par seconde d’avance si tout est livré. Tu choisis l’ordre.',
    corps: () => (cours ? puceB('stop=""', '✕ Abandonner la tournée') : '') + TOURNEES.map((t, i) => `<button data-t="${i}" style="display:flex;gap:8px;width:100%;margin:4px 0;padding:9px 11px;border:0;border-radius:10px;background:#333;color:#eee;font:inherit;text-align:left;cursor:pointer"><b style="flex:1">${t.n}</b><span style="color:#aaa">${t.l.length} colis</span><span style="color:#ffd23a">${monRecord(t)}</span></button>`).join(''),
    clic: d => { if (d.stop != null) { fermerPanneau(true); if (mission instanceof Tournee) mission.stop('Tournée abandonnée.'); } else voirTournee(TOURNEES[d.t]); return 'fini'; } });
}
const presStation = () => player.inV?.m === 'cargo' && !(mission instanceof Tournee) && STATIONS_CARGO.some(s => Math.hypot(s.b.x - player.x, s.b.y - player.y) < 9);

// ---------- Lisa, devant le Bureau de la durabilité : elle papote, renseigne, et donne des bons ----------
const BON_MAX = 5, BON_ATTENTE = 180e3; // un bon toutes les 3 minutes
const LISA = peds.find(p => p.chez === 'Bureau de la durabilité');
const SUJETS = [ // [bouton, réponse] ; faits relevés dans les documents publics de la Ville (FEDD 2023 et 2026, MEMODéchets 2022, charte des potagers urbains, suivi du Plan climat 2025)
  ['🍌 Le compost', 'Tes épluchures ne sont pas des déchets ! Triées à part, elles deviennent du compost pour l’agriculture du coin. Mais pas de sac en plastique dedans : le ver de terre n’a pas de dents.'],
  ['🥕 Les potagers', 'Pas de jardin ? La Ville met des bouts d’espace public à disposition pour des potagers en bacs. Tes voisin·es t’envieront tes courgettes. Puis tu les supplieras d’en prendre.'],
  ['🚲 Les subventions', 'Il existe un fonds pour l’énergie et la durabilité : vélo cargo, vélo électrique, panneaux solaires… Les conditions sont sur vevey.ch/fedd. Lis-les avant d’acheter, pas après !'],
  ['🌡 Le Plan climat', 'On suit chaque mesure, une par une. Oui, il y a un tableau. Oui, il a des couleurs. Oui, je l’aime beaucoup.'],
  ['🔧 Réparer', 'Avant de jeter, on répare. Et avant d’acheter une perceuse pour un seul trou, on l’emprunte : 1800 trucs est là pour ça.'],
  ['🍩 Le donut', 'Un rapport compare Vevey à un donut : au milieu, ce qu’il faut à chacun·e ; dehors, ce que la planète ne supporte plus. Le but, c’est de rester dans la pâte. Et maintenant j’ai faim.'],
];
const LISA_DIT = ['Un bon de livraison ? C’est offert !', 'Et ton compost, il va bien ?', 'La peau de banane, au compost !', 'Le vélo cargo, c’est la vie.', 'Tu connais les potagers en bacs ?', 'Réparer, c’est gagner !', 'Pas de plastique dans le compost !', 'Une courgette ? J’en ai trop.'];
setInterval(() => { if (LISA && started && !showHelp && !paused && LISA.sayT <= -4 && Math.hypot(LISA.x - player.x, LISA.y - player.y) < 14) { say(LISA, pick(LISA_DIT), 3.5); LISA.sayT = 3.5; } else if (LISA?.sayT <= 0) LISA.sayT = Math.max(-4, LISA.sayT - 0.5); }, 500);
function parlerLisa() {
  let rep = 'Salut, moi c’est Lisa, du Bureau de la durabilité. De quoi on parle ?';
  panneau({ titre: '🌱 Lisa', sous: 'Bureau de la durabilité, Ville de Vevey', garde: () => !player.inV && Math.hypot(LISA.x - player.x, LISA.y - player.y) < 12,
    corps: () => `<div style="background:#f5f5f7;color:#111;border-radius:12px;padding:10px 12px;margin:4px 0 8px;line-height:1.4">${rep}</div>${puceB('bon=""', `🎟 Un bon de livraison (${bon.n} en poche)`, true)}${SUJETS.map(([n], i) => puceB(`i="${i}"`, n)).join('')}`,
    clic: d => { if (d.i != null) { rep = SUJETS[d.i][1]; return; }
      const reste = BON_ATTENTE - (Date.now() - bon.t);
      if (bon.n >= BON_MAX) rep = `Tu en as déjà ${BON_MAX} ! Utilise-les, ils ne se compostent pas.`;
      else if (reste > 0 && reste <= BON_ATTENTE) rep = `Doucement, il en faut pour tout le monde. Reviens dans ${Math.ceil(reste / 60e3)} min.`;
      else { bon = { n: bon.n + 1, t: Date.now() }; bonSauver(); sound.pickup(); rep = `Tiens, un bon ! ${TOUCH ? 'Dans le menu' : 'Touche B'} pendant une course : un·e collègue de Véloticé livre à ta place, et tu es payé·e quand même. Tu en as ${bon.n}.`; } } });
}
if (LISA) { const p = places.find(p => p.n === 'Bureau de la durabilité'); boutiques.push({ p: { ...p, n: 'Parler à Lisa', spots: [[LISA.x, LISA.y], ...p.spots] }, r: [null, '🌱', 'lisa'] });
  const o0 = ouvrirBoutique, n0 = boutiqueNear; ouvrirBoutique = b => b.r[2] === 'lisa' && !(b.l?.length > 1) ? parlerLisa() : o0(b);
  boutiqueNear = () => { const b = n0(), l = Math.hypot(LISA.x - player.x, LISA.y - player.y) < 4 && b?.l.find(o => o.r[2] === 'lisa'); return l ? { ...l, l: [l] } : b; }; } // à côté d'elle, on lui parle ; les restos de la même adresse restent ouverts à leur porte
function utiliserBon() { // la course en cours est livrée par un·e collègue ; payée sans la prime de vitesse
  if (!bon.n) return banner('Pas de bon en poche : Lisa en donne devant le Bureau de la durabilité, rue du Simplon 16.', 'Véloticé');
  if (!(mission instanceof Livraison)) return banner('Le bon sert pendant une livraison ordinaire.', 'Véloticé');
  const m = mission, g = Math.round(40 + Math.hypot(m.to.tx - m.from.tx, m.to.ty - m.from.ty) / 8);
  bon.n--; bonSauver(); money += g; deliveries++; mission = null; missionWait = 3; sound.win(); banner(`🎟 Livraison offerte : un·e collègue s’en charge (${m.item}). +${g} CHF, encore ${bon.n} bon${bon.n > 1 ? 's' : ''}.`, 'Véloticé');
}
addEventListener('keydown', e => { if (e.repeat || showHelp || showMap || ex.on || epure || garageDiv || e.target.tagName === 'INPUT') return; if (e.code === 'KeyT' && player.inV?.m === 'cargo') ouvrirTournees(); else if (e.code === 'KeyB') utiliserBon(); });

// ---------- menu, profil en ligne ----------
ACCUEIL.splice(ACCUEIL.findIndex(a => a.id === 'modes') + 1, 0, { id: 'tournees', t: () => '⏱  Tournées et meilleurs scores' }, { id: 'bon', si: () => bon.n > 0 && mission instanceof Livraison, t: () => `🎟  Utiliser un bon de livraison (${bon.n})` });
{ const m0 = menuAct; menuAct = id => { if (id === 'tournees') return ouvrirTournees(); if (id === 'bon') { showHelp = false; started = true; return utiliserBon(); } return m0(id); }; }
const tourneesDonnees = () => ({ tour: records, bon });
function tourneesCharger(d) { for (const t of TOURNEES) { const r = meilleur(records[t.id], d.tour?.[t.id]); if (r && +r.s > 0) records[t.id] = { s: +r.s, t: +r.t || 0 }; } if (+d.bon?.n > bon.n) bon = { n: Math.min(BON_MAX, +d.bon.n), t: +d.bon.t || 0 }; recordsSauver(); bonSauver(); }
function tourneesVider() { records = {}; bon = { n: 0, t: 0 }; recordsSauver(); bonSauver(); }
