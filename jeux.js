'use strict';
// Riviera Rodéo — jeux à plusieurs en ligne : ping-pong à deux, football, courses à travers la ville (chargé après multi.js)
// Pas d'arbitre central : chacun·e simule chez soi, et c'est la personne qui agit (qui frappe, qui touche la balle, qui arrive) qui annonce le résultat.
// ponytail: les messages voyagent dans le canal « trafic » du relais (lignes de 6 nombres + 1 texte court, '@…' = message de jeu), donc rien à redéployer ; un vrai champ dans multi/worker.js si les jeux grossissent
const MOI = 1 + (random0() * 99998 | 0); // mon numéro de jeu : le relais ne dit pas à chacun·e le sien
const enLigne = () => relaisWs?.readyState === 1;
function jeuEnvoi(type, ...lignes) { if (enLigne()) relaisWs.send(JSON.stringify({ dt: +dayT.toFixed(1), tr: lignes.map((l, i) => [...Array.from({ length: 6 }, (_, k) => l[k] || 0), i ? '' : '@' + type]) })); }
const estJeu = d => typeof d.tr?.[0]?.[6] === 'string' && d.tr[0][6][0] === '@';
const nomDe = i => JOUEURS.get(i)?.n || 'Quelqu’un';
let invite = null, offre = null, monEquipe = ''; // invite : ce qu'on me propose { type, i, r, fin } ; offre : ma table proposée { table, fin }
const libre = () => !player.avec && !mission?.match && !(mission instanceof Match) && !(mission instanceof Course);
const quitterVersJeu = () => { fermerPanneau(true); showHelp = false; started = true; showMap = false; ex.on = false; page = 0; };

function jeuRecevoir(d) {
  const [r, s] = d.tr, t = r[6].slice(1), m = mission?.match, pourMoi = r[1] === MOI && m?.net === r[0];
  if (t === 'but') { if (player.avec === r[0] && mission instanceof Copilote) mission.but = r[3] < 0 ? null : [r[1], r[2]]; return; }
  if (t === 'paye') { if (player.avec === r[0]) { const g = clamp(Math.round(r[1]), 0, 500); money += g; deliveries++; sound.win(); banner(`Livré à deux avec ${nomDe(d.i)} : +${g} CHF pour toi aussi !`, 'Copilote'); } return; }
  if (t === 'balle') return s && balleRecue(r, s);
  if (t === 'course' && COURSES[r[1]] && VEHICULES[r[2]]) { invite = { type: t, i: d.i, r, fin: performance.now() + clamp(r[3], 3, 60) * 1000 }; return banner(`🏁 ${nomDe(d.i)} lance une course : ${COURSES[r[1]].n}, ${VEHICULES[r[2]].n}. ${TOUCH ? 'Touche la bulle' : 'O'} pour en être !`, 'En ligne'); }
  if (t === 'pong' && tables[r[1]]) { invite = { type: t, i: d.i, r, fin: performance.now() + 30000 }; return banner(`🏓 ${nomDe(d.i)} propose un ping-pong. ${TOUCH ? 'Touche la bulle' : 'O'} pour jouer !`, 'En ligne'); }
  if (t === 'pongok' && r[1] === MOI && offre && offre.fin > performance.now() && libre()) { const k = offre.table; offre = null; jeuEnvoi('pongva', [MOI, r[0], k]); return matchEnLigne(k, r[0], nomDe(d.i), false); }
  if (t === 'pongva') { if (r[1] === MOI && invite?.accepte === r[0] && tables[r[2]]) matchEnLigne(r[2], r[0], nomDe(d.i), true); if (invite?.type === 'pong' && invite.i === d.i) invite = null; return; }
  if (t === 'arr') return arrivee(nomDe(d.i), r[1], r[2] / 10);
  if (!pourMoi) return;
  if (t === 'coup') Object.assign(m, { b: 1 - r[5] / 100, dir: -1, y0: -r[2] / 1000, y1: -r[4] / 100, sp: clamp(r[3] / 10, 0.5, 2.2), wait: 0, tapOp: 1, att: 0 }), sound.pong();
  else if (t === 'point') { m.att = 0; pongPoint(1); }
  else if (t === 'fin') { m.net = 0; pongEnd('', `${nomDe(d.i)} a quitté la table.`); }
}
function accepter() {
  const v = invite; if (!v || v.fin < performance.now()) return; if (!libre()) return banner('Finis d’abord le jeu en cours.', 'En ligne');
  if (v.type === 'course') { invite = null; quitterVersJeu(); return lancerCourse(v.r[1], v.r[2], v.fin); }
  v.accepte = v.r[0]; jeuEnvoi('pongok', [MOI, v.r[0]]); banner('Accepté, on rejoint la table…', 'En ligne');
}

// ---------- ping-pong à deux : chacun·e est juge de son côté de la table ----------
let netPong = null; // { tb, retourne, px, py } : à remettre en place après le match
function matchEnLigne(k, adv, nom, invitee) {
  quitterVersJeu(); invite = offre = null; const tb = tables[k], p = tb.ped; tpFoot(tb.x, tb.y);
  netPong = { tb, retourne: invitee, px: p.x, py: p.y, adv }; if (invitee) tb.rot += Math.PI; // la personne invitée voit la table depuis l'autre bout
  p.x = tb.x + Math.sin(tb.rot) * 3; p.y = tb.y - Math.cos(tb.rot) * 3; // l'habitué·e de la table arbitre, sur le côté
  const s = invitee ? -1 : 1;
  mission = new DefiPong({ from: tb, to: tb, item: 'un match', kind: 'pong', op: { x: 0, y: 0, sayT: 0 }, prev: mission, stage: 1, match: { net: adv, nom, me: 0, op: 0, b: 0.5, dir: s, sp: 0.7, wait: 3, y0: 0, y1: 0.2 * s },
    txt: ['', `Ping-pong contre ${nom} : frappe quand ton côté devient vert`] });
  notifs.length = 0; banner(`Contre ${nom}, premier à 3 points. ${TOUCH ? 'Touche l’écran' : 'Espace ou clic'} quand ton côté devient vert.`, 'Ping-pong');
}
function proposerPong() {
  const k = tables.reduce((b, t, i) => Math.hypot(t.x - player.x, t.y - player.y) < Math.hypot(tables[b].x - player.x, tables[b].y - player.y) ? i : b, 0);
  offre = { table: k, fin: performance.now() + 30000 }; jeuEnvoi('pong', [MOI, k]); quitterVersJeu(); banner('🏓 Proposé à tout le monde : la première personne qui accepte joue contre toi (30 s).', 'Ping-pong');
}

// ---------- football : le terrain des Crédeiles ; la dernière personne qui a touché la balle en est responsable ----------
const STADE = (t => { if (!t) return null; const m = Math.min(1.5, t.W * 0.04); return { ...t, L: t.L - 2 * m - 2, W: t.W - 2 * m }; })(terrains.find(t => t.s === 'soccer' && Math.hypot(t.x - 1513, t.y - 1891) < 10)), CAGE = 2.6, BUTS = 5; // CAGE : demi-largeur du but ; BUTS : pour gagner
const EQUIPES = [['Rouges', '#e01b24'], ['Bleus', '#1b5fe0']];
const balle = { x: 0, y: 0, vx: 0, vy: 0, seq: 0, de: 0, mien: false, score: [0, 0], t: 0, filet: 0, envoi: 0 }; // repère du terrain : x vers le but des Bleus, y en travers
const versStade = (x, y) => { const c = Math.cos(STADE.an), s = Math.sin(STADE.an), dx = x - STADE.x, dy = y - STADE.y; return [dx * c + dy * s, dy * c - dx * s]; };
const duStade = (u, v) => { const c = Math.cos(STADE.an), s = Math.sin(STADE.an); return [STADE.x + u * c - v * s, STADE.y + u * s + v * c]; };
class Match extends Mission { // on est sur le terrain ; la course d'avant attend
  get app() { return 'Football'; }
  cible() { const [x, y] = duStade(balle.x, balle.y); return Object.assign(this.to, { tx: x, ty: y, x, y }); }
  step() {
    this.txt[1] = `Football : Rouges ${balle.score[0]} – ${balle.score[1]} Bleus`;
    if (player.inV || Math.hypot(player.x - STADE.x, player.y - STADE.y) > STADE.L / 2 + 25) this.fin('Tu quittes le terrain.');
  }
  fin(txt) { mission = this.prev; missionWait = 3; banner(txt + (this.prev ? ' On reprend ta course.' : ''), 'Football'); }
}
const surStade = (x, y, m = 3) => { if (!STADE) return false; const [u, v] = versStade(x, y); return Math.abs(u) < STADE.L / 2 + m && Math.abs(v) < STADE.W / 2 + m; };
function jouerFoot() {
  if (!libre()) return; let n = [0, 0]; for (const j of JOUEURS.values()) if (!j.t && surStade(j.x, j.y)) { const e = EQUIPES.findIndex(q => q[1] === j.c); if (e >= 0) n[e]++; } // l'équipe la moins nombreuse
  const e = n[1] < n[0] ? 1 : 0; if (!n[0] && !n[1]) Object.assign(balle, { x: 0, y: 0, vx: 0, vy: 0, score: [0, 0], mien: false });
  if (!surStade(player.x, player.y) || player.inV) tpFoot(...duStade(e ? 6 : -6, 0));
  mission = new Match({ kind: 'foot', stage: 1, sansChrono: true, prev: mission, eq: e, time: 1e9, item: '', to: { n: 'la balle', a: `Tu joues avec les ${EQUIPES[e][0]}, marque dans le but ${e ? 'rouge' : 'bleu'} · ${TOUCH ? '✋' : 'Espace'} : tirer`, tx: 0, ty: 0, icon: 'marker', col: EQUIPES[e][1] }, txt: ['', ''] });
  mission.from = mission.to; banner(`Premier à ${BUTS} buts. Cours dans la balle pour la pousser, ${TOUCH ? '✋' : 'Espace'} pour tirer.`, 'Football');
}
function balleEnvoi(quoi = 0) { balle.envoi = performance.now(); jeuEnvoi('balle', [MOI, balle.x, balle.y, 0, balle.vx, balle.vy], [balle.seq, balle.score[0], balle.score[1], quoi]); }
function balleRecue([id, x, y, , vx, vy], [seq, a, b, quoi]) { // le dernier contact gagne ; à égalité, le plus petit numéro
  if (!STADE || seq < balle.seq || seq === balle.seq && id > (balle.mien ? MOI : balle.de)) return;
  Object.assign(balle, { x: clamp(x, -STADE.L, STADE.L), y: clamp(y, -STADE.W, STADE.W), vx, vy, seq, de: id, mien: false, score: [a, b], filet: 0 }); if (quoi) annonceBut(quoi);
}
function annonceBut(quoi) { // 1 ou 2 : but de l'équipe ; 11 ou 12 : but et victoire
  const e = quoi % 10 - 1, dedans = mission instanceof Match; if (!EQUIPES[e]) return;
  if (quoi > 10) { if (dedans) { const g = mission.eq === e; if (g) money += 50; banner(`🏆 Les ${EQUIPES[e][0]} gagnent !${g ? ' +50 CHF' : ''} On remet à zéro.`, 'Football'); g ? sound.win() : sound.fail(); } balle.score = [0, 0]; }
  else if (dedans) { banner(`⚽ But des ${EQUIPES[e][0]} ! ${balle.score[0]} – ${balle.score[1]}`, 'Football'); sound.win(); }
}
function toucher(ux, uy, v) { const l = Math.hypot(ux, uy) || 1; Object.assign(balle, { vx: ux / l * v, vy: uy / l * v, seq: balle.seq + 1, mien: true, t: performance.now() }); balleEnvoi(); }
function tirer() { if (!(mission instanceof Match) || player.down > 0) return; const [u, v] = versStade(player.x, player.y); if (Math.hypot(balle.x - u, balle.y - v) > 1.9) return; toucher(Math.cos(player.a - STADE.an), Math.sin(player.a - STADE.an), 19); sound.pong(); }
function rouleBalle(f, dt, L, W) { // une étape de la balle ; rend 1 (but des Rouges, côté x > 0), 2 (but des Bleus) ou 0
  f.x += f.vx * dt; f.y += f.vy * dt; const k = Math.max(0, 1 - 0.9 * dt); f.vx *= k; f.vy *= k;
  if (Math.abs(f.y) > W / 2) { f.y = Math.sign(f.y) * W / 2; f.vy *= -0.7; }
  if (Math.abs(f.x) <= L / 2) return 0; const s = Math.sign(f.x);
  if (Math.abs(f.y) < CAGE) { f.x = s * (L / 2 + 0.8); f.vx = f.vy = 0; return s > 0 ? 1 : 2; }
  f.x = s * L / 2; f.vx *= -0.7; return 0;
}
function footStep(dt) {
  if (!STADE || Math.hypot(player.x - STADE.x, player.y - STADE.y) > 120) return; const now = performance.now();
  const but = rouleBalle(balle, dt, STADE.L, STADE.W);
  if (but) { balle.filet += dt; if (balle.mien || balle.filet > 2 && mission instanceof Match) { // qui a tiré annonce ; s'il·elle a disparu, un·e autre le fait
    balle.score = [...balle.score]; balle.score[but - 1]++; const gagne = balle.score[but - 1] >= BUTS; Object.assign(balle, { x: 0, y: 0, vx: 0, vy: 0, filet: 0, mien: true, seq: balle.seq + 1 }); balleEnvoi(but + (gagne ? 10 : 0)); annonceBut(but + (gagne ? 10 : 0)); if (gagne) balleEnvoi(); } }
  else balle.filet = 0;
  if (mission instanceof Match && !(player.down > 0) && now - balle.t > 180) { const [u, v] = versStade(player.x, player.y), dx = balle.x - u, dy = balle.y - v; // pousser la balle en courant dedans
    if (Math.hypot(dx, dy) < 0.8 && (dx || dy)) { const a = player.a - STADE.an; toucher(dx + Math.cos(a) * 0.7, dy + Math.sin(a) * 0.7, down('ShiftLeft', 'ShiftRight') ? 10 : 6.5); } }
  if (balle.mien && mission instanceof Match && now - balle.envoi > 1500 && enLigne()) balleEnvoi(); // pour celles et ceux qui arrivent
}

// ---------- courses à travers la ville : même départ, même arrivée, chemin libre ----------
const COURSES = [ // [nom, départ, arrivée] : points de rue dans la commune
  ['La traversée, d’ouest en est', [405, 1822], [1827, 2204], 'Avenue Nestlé', 'Chemin des Saules'],
  ['La traversée, d’est en ouest', [1827, 2204], [405, 1822], 'Chemin des Saules', 'Avenue Nestlé'],
  ['Du quai aux hauts de la ville', [1082, 2266], [1453.8, 739.6], 'Quai Perdonnet', 'Avenue de Gilamont'],
].map(([n, d, a, dn, an]) => ({ n, d, a, dn, an }));
const VEHICULES = [{ n: 'à vélo', t: 'bike' }, { n: 'en voiture', t: 'car' }, { n: 'à moto', t: 'moto' }], COURSE_MAX = 420;
const PODIUM = [100, 60, 40]; let resultats = [], resultatsFin = 0, vCourse = null;
class Course extends Mission {
  get app() { return 'Course'; }
  step(dt) {
    const v = player.inV, reste = (this.t0 - performance.now()) / 1000, saut = Math.hypot(player.x - this.x, player.y - this.y);
    if (reste > 0) { this.time = COURSE_MAX; if (v === this.v) { Object.assign(v, { x: this.dep[0], y: this.dep[1], a: this.dep[2], vx: 0, vy: 0 }); player.x = this.x = v.x; player.y = this.y = v.y; } else if (saut > 25) this.fin('Course abandonnée.'); return; } // sur la ligne jusqu'au top
    if (!this.parti) { this.parti = true; sound.horn(); }
    this.x = player.x; this.y = player.y; if (saut > 25) return this.fin('Téléportation ! Course annulée.');
    this.chrono = (this.chrono || 0) + dt; this.time = COURSE_MAX - this.chrono; if (this.time <= 0) return this.fin('Temps écoulé.');
    if (Math.hypot(this.to.tx - player.x, this.to.ty - player.y) > 11) return;
    const t = -reste, rang = resultats.length, g = JOUEURS.size ? PODIUM[rang] || 20 : 20; money += g; jeuEnvoi('arr', [MOI, this.k, Math.round(t * 10)]);
    arrivee(nomEnLigne() || 'Toi', this.k, t); sound.win(); this.fin(`🏁 Arrivée en ${duree(t)}, ${rang ? rang + 1 + 'e' : '1re place'} ! +${g} CHF`);
  }
  fin(txt) { mission = this.prev; missionWait = 4; banner(txt, 'Course'); }
  echec(txt) { this.fin(txt); }
}
function arrivee(n, k, t) { if (!COURSES[k] || !(t > 0)) return; resultats.push({ n, t }); resultats.sort((a, b) => a.t - b.t); resultatsFin = performance.now() + 20000; if (mission instanceof Course && n !== nomEnLigne()) banner(`${n} est arrivé·e en ${duree(t)} !`, 'Course'); }
function lancerCourse(k, vk, t0) {
  const c = COURSES[k], T = VEHICULES[vk].t, [ax, ay] = c.d; ex.on = false; if (player.inV) player.inV = null;
  if (vCourse && vehicles.includes(vCourse)) vehicles.splice(vehicles.indexOf(vCourse), 1); // celui de la course d'avant
  const v = vCourse = newVehicle(T, 0, 0, 0, pick(COLORS)); let a = 0, tours = 0;
  const ok = (x, y) => tours++ > (MOI % 6) * 6 && onRoad(x, y) && !vehicles.some(o => Math.hypot(o.x - x, o.y - y) < (o.l + v.l) / 2 + 0.5) && ![...JOUEURS.values()].some(j => Math.hypot(j.x - x, j.y - y) < v.l + 0.5) && [0, 0.4, 0.8, 1.2, 1.57, -0.4, -0.8, -1.2].some(q => fits(v, x, y, q) && (a = q, true));
  const s = nearest(ax, ay, ok, 40); if (!s) return banner('Le départ est bouché, réessaie dans un instant.', 'Course');
  if (Math.cos(a) * (c.a[0] - s[0]) + Math.sin(a) * (c.a[1] - s[1]) < 0) a += Math.PI; // tourné·e vers l'arrivée
  Object.assign(v, { x: s[0], y: s[1], a }); vehicles.push(v); player.inV = v; player.down = 0; player.x = cam.x = s[0]; player.y = cam.y = s[1];
  resultats = []; resultatsFin = 0; const to = { n: 'l’arrivée', a: c.an, tx: c.a[0], ty: c.a[1], x: c.a[0], y: c.a[1], icon: 'marker', col: '#38d16a' };
  mission = new Course({ kind: 'course', stage: 1, hint: true, k, v, t0, dep: [s[0], s[1], a], x: s[0], y: s[1], prev: mission, time: COURSE_MAX, item: '', from: to, to, txt: ['', `${c.n} : fonce, le chemin est libre`] });
}
function proposerCourse(k, vk) { const s = JOUEURS.size ? 25 : 4; jeuEnvoi('course', [MOI, k, vk, s]); invite = null; quitterVersJeu(); lancerCourse(k, vk, performance.now() + s * 1000); if (JOUEURS.size) banner('Invitation envoyée, départ dans 25 s.', 'Course'); }

// ---------- à plusieurs dans un véhicule : E près de quelqu'un qui conduit ; la course est payée à tout l'équipage ----------
// Un·e passager·ère envoie t = 'passager' et vi = le numéro du véhicule : ça passe dans le message de position, sans toucher au relais.
const PLACES = { car: 3, van: 2, truck: 1, moto: 1, boat: 4, bus: 20 }, placesV = (t, m) => t === 'bike' ? +(m === 'tandem' || m === 'cargo') : PLACES[t] || 0;
const aBord = vi => vi ? [...JOUEURS.values()].filter(j => j.t === 'passager' && j.vi === vi) : [];
const conducteur = vi => [...JOUEURS.values()].find(j => j.vi === vi && j.t && j.t !== 'passager');
const quiConduit = () => player.inV || player.avec ? null : [...JOUEURS.values()].find(j => j.vi && TYPES[j.t] && Math.hypot(j.gx - player.x, j.gy - player.y) < TYPES[j.t].l / 2 + 2.5);
const placeLibre = j => placesV(j.t, j.m) > aBord(j.vi).length;
class Copilote extends Mission { // on suit la course de la personne qui conduit
  get app() { return 'Copilote'; }
  cible() { const [x, y] = this.but || [player.x, player.y]; return Object.assign(this.to, { tx: x, ty: y, x, y }); }
  step() {}
}
function embarquer(j) {
  if (!placeLibre(j)) return banner(placesV(j.t, j.m) ? 'Complet !' : 'Il n’y a qu’une place là-dessus. Prends un tandem !', 'Copilote');
  player.avec = j.vi; const duo = j.m === 'tandem', to = { n: 'la destination', a: `Avec ${j.n || '?'} · ${TOUCH ? 'touche la bulle' : 'E'} : descendre`, icon: 'marker', col: '#38d16a' };
  mission = new Copilote({ kind: 'copilote', stage: 1, hint: true, sansChrono: true, prev: mission, time: 1e9, item: '', from: to, to, but: null, txt: ['', duo ? 'Tandem : à deux, vous roulez plus vite' : 'Copilote : montre le chemin, la course est payée à tout le monde'] });
  if (!leger({ type: j.t })) sound.porte();
}
function debarquer(txt) {
  const s = nearest(player.x, player.y, (x, y) => walkable(x, y) && Math.hypot(x - player.x, y - player.y) > 1.6, 15); if (!s) return banner('Impossible de descendre ici.', 'Copilote');
  player.avec = 0; player.x = s[0]; player.y = s[1]; if (mission instanceof Copilote) { mission = mission.prev; missionWait = 3; } if (txt) banner(txt, 'Copilote');
}
{ const t0 = toggleVehicle; toggleVehicle = () => { if (player.avec) return debarquer(); const j = !(player.down > 0) && quiConduit(); return j ? embarquer(j) : t0(); }; } // on monte avec la personne, on ne lui prend plus son véhicule
let charges = [], sousAvant = 0, livresAvant = 0, butEnvoi = 0;
function equipageStep() {
  if (player.avec) { const c = conducteur(player.avec);
    if (player.inV || !(mission instanceof Copilote)) player.avec = 0; // téléportation, mode, autre jeu : on n'est plus à bord
    else if (!c) debarquer('Tout le monde descend !'); else { player.x = c.gx; player.y = c.gy; player.a = c.a; player.down = 0; } }
  else if (mission instanceof Copilote) mission = mission.prev;
  for (const v of charges) v.deux = null; charges = [];
  const met = (v, col) => { if (v) { v.deux = col || '#ffcc00'; charges.push(v); } }; // l'autre personne, visible sur les deux-roues
  for (const j of JOUEURS.values()) if (j.t === 'passager') { const c = conducteur(j.vi); met(player.inV?.id === j.vi ? player.inV : c?.veh || c?.fant, j.c); }
  if (player.avec) { const c = conducteur(player.avec); met(c?.veh || c?.fant, monHaut()); }
  const moi = player.inV, now = performance.now();
  if (moi && aBord(moi.id).length) {
    if (deliveries > livresAvant && money > sousAvant) jeuEnvoi('paye', [moi.id, money - sousAvant]);
    if (now - butEnvoi > 1000) { butEnvoi = now; const c = mission?.cible?.(); jeuEnvoi('but', c?.tx != null ? [moi.id, c.tx, c.ty, 1] : [moi.id, 0, 0, -1]); } }
  sousAvant = money; livresAvant = deliveries;
}

// ---------- branchements : boucle, dessin, bulle d'action, touches, menu ----------
function jeuxStep(dt) {
  const now = performance.now(); if (invite?.fin < now) invite = null; if (offre?.fin < now) { offre = null; banner('Personne n’a répondu pour le ping-pong.', 'Ping-pong'); }
  if (netPong && !(mission?.match && mission.from === netPong.tb)) { const { tb, retourne, px, py, adv } = netPong; netPong = null; if (retourne) tb.rot -= Math.PI; tb.ped.x = px; tb.ped.y = py; jeuEnvoi('fin', [MOI, adv]); } // match fini ou quitté, de n'importe quelle façon
  equipageStep(); monEquipe = mission instanceof Match ? EQUIPES[mission.eq][1] : ''; footStep(dt);
}
function jeuxBulle() { // [texte, action] pour la bulle du bas (garageCheck, vehicules.js)
  const T = k => TOUCH ? 'Toucher' : k; if (player.avec) return [`🚪 ${T('E')} : descendre`, toggleVehicle];
  if (invite && !invite.accepte && libre()) return [`${invite.type === 'course' ? '🏁' : '🏓'} ${T('O')} : jouer avec ${nomDe(invite.i)} (${Math.ceil((invite.fin - performance.now()) / 1000)} s)`, accepter];
  const j = quiConduit(); if (j && placeLibre(j)) return [`🤝 ${T('E')} : monter avec ${j.n || '?'}`, toggleVehicle];
  if (mission instanceof Match) { const [u, v] = versStade(player.x, player.y); return Math.hypot(balle.x - u, balle.y - v) < 1.9 ? [`⚽ ${T('Espace')} : tirer`, tirer] : null; }
  if (!player.inV && libre() && surStade(player.x, player.y, 0)) return [`⚽ ${T('Espace')} : jouer au foot`, jouerFoot];
  return null;
}
addEventListener('keydown', e => { if (e.repeat || showHelp || showMap || ex.on || epure || paused || garageDiv || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.code === 'KeyJ') ouvrirJeux(); else if (e.code === 'KeyO') accepter();
  else if (e.code === 'Space') { if (mission instanceof Match) tirer(); else if (!player.inV && !pongTable() && libre() && surStade(player.x, player.y, 0)) jouerFoot(); } });
function dessinerJeux(x0, x1, y0, y1) { // buts, balle, ligne d'arrivée (rendu.js, avant les arbres)
  if (STADE && STADE.x > x0 - 40 && STADE.x < x1 + 40 && STADE.y > y0 - 40 && STADE.y < y1 + 40) { ctx.save(); ctx.translate(STADE.x, STADE.y); ctx.rotate(STADE.an);
    for (const s of [-1, 1]) { const x = s * STADE.L / 2; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.05; ctx.beginPath(); for (let y = -CAGE; y <= CAGE; y += 0.4) { ctx.moveTo(x, y); ctx.lineTo(x + s * 1.5, y); } for (let k = 0; k <= 1.5; k += 0.375) { ctx.moveTo(x + s * k, -CAGE); ctx.lineTo(x + s * k, CAGE); } ctx.stroke();
      ctx.strokeStyle = EQUIPES[s < 0 ? 0 : 1][1]; ctx.lineWidth = 0.22; ctx.beginPath(); ctx.moveTo(x + s * 1.5, -CAGE); ctx.lineTo(x, -CAGE); ctx.lineTo(x, CAGE); ctx.lineTo(x + s * 1.5, CAGE); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(balle.x + 0.1, balle.y + 0.15, 0.34, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#222'; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(balle.x, balle.y, 0.33, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#222'; const r = (balle.x + balle.y) * 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(balle.x + Math.cos(r + i * 2.1) * 0.18, balle.y + Math.sin(r + i * 2.1) * 0.18, 0.07, 0, 7); ctx.fill(); } ctx.restore(); }
  if (mission instanceof Course) { const { tx, ty } = mission.to; for (let i = -5; i < 5; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) & 1 ? '#fff' : '#111'; ctx.fillRect(tx + i, ty + j - 1, 1, 1); } }
}
function jeuxEcran() { // compte à rebours et classement (rendu.js, repère de l'écran)
  const now = performance.now(), gros = (t, y, s) => { ctx.font = `bold ${s}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = s / 9; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(t, innerWidth / 2, y); ctx.fillStyle = '#fff'; ctx.fillText(t, innerWidth / 2, y); };
  if (mission instanceof Course) { const s = (mission.t0 - now) / 1000; if (s > 0) gros(Math.ceil(s), innerHeight * 0.66, 80); else if (s > -1) gros('Partez !', innerHeight * 0.66, 64); }
  if (resultats.length && now < resultatsFin) resultats.slice(0, 8).forEach((r, i) => gros(`${i + 1}. ${r.n} · ${duree(r.t)}`, innerHeight * 0.55 + i * 26, 19));
}
function ouvrirJeux() {
  quitterVersJeu(); const seul = !JOUEURS.size, cours = mission instanceof Match || mission instanceof Course; let vk = 0;
  panneau({ titre: '🎲 Jouer à plusieurs', sous: !nomEnLigne() ? 'Tu es hors ligne : choisis un prénom pour jouer avec les autres.' : seul ? 'Personne d’autre en ville pour l’instant. Le foot et les courses marchent aussi en solo.' : `En ville : ${[...JOUEURS.values()].map(j => texteSur(j.n || '?')).join(', ')}.`,
    corps: () => (cours ? puceB('stop=""', '✕ Quitter le jeu en cours', true) : '') + (nomEnLigne() ? '' : puceB('nom=""', '👥 Choisir mon prénom', true))
      + (invite && !invite.accepte ? puceB('ok2=""', `Accepter l’invitation de ${texteSur(nomDe(invite.i))}`, true) : '')
      + (seul ? '' : `<div style="margin-top:10px;font-weight:600">🤝 Rouler ensemble</div><div style="color:#aaa;font-size:12px">Approche-toi d’un véhicule conduit par quelqu’un, puis ${TOUCH ? 'touche la bulle' : 'E'} : voiture, moto, bateau, vélo cargo ou tandem.</div>${[...JOUEURS].map(([i, j]) => puceB(`aller="${i}"`, `Rejoindre ${texteSur(j.n || '?')}`, false, cours)).join('')}`)
      + `<div style="margin-top:10px;font-weight:600">🏓 Ping-pong à deux</div>${puceB('pong=""', 'Proposer un match', false, seul || cours)}`
      + `<div style="margin-top:10px;font-weight:600">⚽ Football, Rouges contre Bleus</div>${puceB('foot=""', 'Aller au terrain', false, cours || !STADE)}`
      + `<div style="margin-top:10px;font-weight:600">🏁 Course à travers la ville</div>${VEHICULES.map((v, i) => puceB(`v="${i}"`, v.n, i === vk)).join('')}<br>${COURSES.map((c, i) => puceB(`c="${i}"`, c.n, false, cours)).join('')}`,
    clic: d => { if (d.v != null) { vk = +d.v; return; } if (d.stop != null) { fermerPanneau(true); mission.fin('Jeu quitté.'); } else if (d.nom != null) { fermerPanneau(true); menuAct('enligne'); } else if (d.ok2 != null) { fermerPanneau(true); accepter(); }
      else if (mission?.match) { fermerPanneau(true); banner('Finis d’abord ton match.', 'En ligne'); } else if (d.aller != null) { const j = JOUEURS.get(d.aller); fermerPanneau(true); if (j) tpFoot(j.x + 4, j.y); } else if (d.pong != null) proposerPong(); else if (d.foot != null) { quitterVersJeu(); jouerFoot(); } else if (d.c != null) proposerCourse(+d.c, vk); return 'fini'; } });
}
ACCUEIL.splice(ACCUEIL.findIndex(a => a.id === 'enligne') + 1, 0, { id: 'jeux', t: () => '🎲  Jouer à plusieurs : ping-pong, balle, courses' + (TOUCH ? '' : ' (J)') });
{ const m0 = menuAct; menuAct = id => id === 'jeux' ? ouvrirJeux() : m0(id); }
