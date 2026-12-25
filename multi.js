'use strict';
// Riviera Rodéo — multijoueur (chargé après modes.js, voir CLAUDE.md) : relais Cloudflare (dossier multi/).
// On voit les autres (prénom, véhicule), sans collisions ni missions partagées. Prénom vide = hors ligne.
const RELAIS = 'wss://riviera-rodeo-multi.riviera-rodeo.workers.dev';
const JOUEURS = new Map(); // numéro → dernière position reçue + position affichée (gx, gy) lissée
let relaisWs = null, relaisEnvoi = 0, relaisDernier = '', relaisAttente = 1, traficEnvoi = 0, traficRecu = 0;
Math.random = random0; vehId = 1e6 + (Math.random() * 1e9 | 0); // fin de la création de la ville (monde.js) : vrai hasard, et numéros à part pour les véhicules créés en jouant
const vehParId = id => vehicles.find(v => v.id === id);
// hôte = le prénom le plus petit parmi les joueurs en ligne : c'est lui qui fait rouler le trafic et envoie ses positions aux autres
const hote = () => JOUEURS.size > 0 && ![...JOUEURS.values()].some(j => j.n && j.n.toLowerCase() < nomEnLigne().toLowerCase());
function traficRecevoir(d) {
  traficRecu = performance.now(); if (typeof nuitFixe === 'undefined' || nuitFixe === null) if (typeof d.dt === 'number') dayT = d.dt;
  const parId = new Map(vehicles.map(v => [v.id, v]));
  for (const [id, x, y, a, vx, vy, t] of d.tr) { const v = parId.get(id);
    if (!v || v.type !== t || v === player.inV || v.pris > traficRecu - 1000) continue; // autre version du jeu, ou véhicule pris par quelqu'un
    if (Math.hypot(v.x - x, v.y - y) > 8) { v.x = x; v.y = y; } else { v.x += (x - v.x) * 0.5; v.y += (y - v.y) * 0.5; }
    v.a = a; v.vx = vx; v.vy = vy; v.suivi = traficRecu; }
}
const nomEnLigne = () => localStorage.getItem('rr-nom') || '';
// sauvegarde en ligne : argent, livraisons, modes débloqués, planche ; même prénom + mot de passe sur n'importe quel appareil
const PROFIL = RELAIS.replace('wss:', 'https:') + '/profil';
let profilOk = false, profilDernier = '';
const profilDonnees = () => ({ money, deliveries, modes: debloques(), skate: !!opts.skate, ...boutiqueDonnees(), ...tourneesDonnees() });
const profilPost = o => fetch(PROFIL, { method: 'POST', body: JSON.stringify({ n: nomEnLigne(), mdp: localStorage.getItem('rr-mdp'), ...o }) }).then(r => r.json());
async function profilCharger() {
  profilOk = false; if (!nomEnLigne() || !localStorage.getItem('rr-mdp')) return;
  let r; try { r = await profilPost({}); } catch { return setTimeout(profilCharger, 30000); } // hors ligne : on réessaie
  if (r.err === 'mdp') { localStorage.removeItem('rr-mdp'); return banner(`Mauvais mot de passe pour « ${nomEnLigne()} » (ou ce prénom est déjà pris) : partie non sauvegardée.`, 'En ligne'); }
  if (!r.ok) return;
  const d = r.d; profilOk = true;
  if (d) { money += d.money || 0; deliveries += d.deliveries || 0; // ce qu'on a gagné avant de se connecter s'ajoute
    boutiqueCharger(d); tourneesCharger(d);
    const m = [...new Set([...debloques(), ...(d.modes || [])])]; localStorage.setItem('rr-modes', JSON.stringify(m)); if (d.skate && !opts.skate) { opts.skate = true; saveOpts(); }
    banner(`Bon retour, ${nomEnLigne()} ! ${d.money || 0} CHF et ${d.deliveries || 0} livraisons retrouvées.`, 'En ligne'); }
  else banner(`Profil « ${nomEnLigne()} » créé : ta partie est sauvegardée.`, 'En ligne');
  profilDernier = JSON.stringify(profilDonnees());
}
function profilSauver(fin) { // toutes les 20 s si ça a changé, et en quittant la page
  if (!profilOk) return; const s = JSON.stringify(profilDonnees()); if (s === profilDernier) return; profilDernier = s;
  const b = JSON.stringify({ n: nomEnLigne(), mdp: localStorage.getItem('rr-mdp'), d: JSON.parse(s) });
  if (fin) navigator.sendBeacon(PROFIL, b); else fetch(PROFIL, { method: 'POST', body: b }).catch(() => { profilDernier = ''; });
}
setInterval(profilSauver, 20000); addEventListener('pagehide', () => profilSauver(true));
function relaisCo() {
  if (relaisWs || !nomEnLigne()) return;
  const w = relaisWs = new WebSocket(RELAIS);
  w.onopen = () => { relaisAttente = 1; relaisDernier = ''; };
  w.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch { return; }
    if (d.parti) return JOUEURS.delete(d.i);
    if (d.tr) return typeof estJeu === 'function' && estJeu(d) ? jeuRecevoir(d) : traficRecevoir(d); // '@…' : message d'un jeu (jeux.js)
    const j = JOUEURS.get(d.i), vu = performance.now();
    if (j) Object.assign(j, d, { vu }); else { JOUEURS.set(d.i, { ...d, gx: d.x, gy: d.y, vu }); banner(`${d.n || 'Quelqu’un'} est en ville !`, 'En ligne'); } };
  w.onclose = () => { if (relaisWs !== w) return; relaisWs = null; JOUEURS.clear(); if (nomEnLigne()) setTimeout(relaisCo, (relaisAttente = Math.min(relaisAttente * 2, 60)) * 1000); };
}
// où sont les autres : une couleur par prénom, un point sur les cartes, une flèche quand ils·elles sont hors de l'écran
const couleurJ = j => { let h = 0; for (const c of j.n || '?') h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h * 137 % 360},85%,65%)`; };
function etiquette(t, x, y, col) { ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); }
function pointJoueur(j, x, y, r, nom) { // mini-carte et grande carte (rendu.js)
  ctx.fillStyle = couleurJ(j); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); if (nom) etiquette(j.n || '?', x, y - r - 10, couleurJ(j)); }
function flechesJoueurs(toS) {
  const o = player.inV || player, [px, py] = toS(o.x, o.y);
  for (const j of JOUEURS.values()) { const [sx, sy] = toS(j.gx, j.gy); if (sx > 20 && sy > 20 && sx < innerWidth - 20 && sy < innerHeight - 20) continue; // à l'écran : son prénom est déjà au-dessus
    const a = Math.atan2(sy - py, sx - px), d = Math.hypot(j.gx - o.x, j.gy - o.y), c = couleurJ(j), x = px + Math.cos(a) * 84, y = py + Math.sin(a) * 84;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = c; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -8); ctx.lineTo(-3, 0); ctx.lineTo(-7, 8); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    etiquette(`${j.n || '?'} · ${d < 950 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}`, px + Math.cos(a) * 130, py + Math.sin(a) * 108, c); }
}
function dessinerJoueurs() { // appelé par rendu.js après le joueur, dans le repère du monde
  const now = performance.now(), v = player.inV, o = v || player;
  if (relaisWs?.readyState === 1 && started && now - relaisEnvoi > 200) { // 5 envois/s au plus, et seulement si on a bougé (sinon toutes les 3 s)
    const m = JSON.stringify({ x: +o.x.toFixed(2), y: +o.y.toFixed(2), a: +o.a.toFixed(2), t: v ? v.type : player.avec ? 'passager' : '', m: v ? v.m || '' : tenue.chapeau || '', c: v ? v.color || '' : (typeof monEquipe !== 'undefined' && monEquipe) || tenue.haut || '', mo: v ? v.motif || '' : tenue.cheveux || '', n: nomEnLigne(), vi: v?.id || player.avec || 0 });
    if (m !== relaisDernier || now - relaisEnvoi > 3000) { relaisWs.send(m); relaisDernier = m; relaisEnvoi = now; } }
  if (relaisWs?.readyState === 1 && started && now - traficEnvoi > 500 && hote()) { traficEnvoi = now; // trafic : 2 fois/s
    const tr = []; for (const o of vehicles) if (o !== v && !(o.pris > now - 1000) && (o.ai || o.vx || o.vy) && tr.length < 150) tr.push([o.id, +o.x.toFixed(1), +o.y.toFixed(1), +o.a.toFixed(2), +o.vx.toFixed(1), +o.vy.toFixed(1), o.type]);
    relaisWs.send(JSON.stringify({ tr, dt: +dayT.toFixed(1) })); }
  if (now - traficRecu > 3000) for (const o of vehicles) if (o.suivi) o.suivi = 0; // plus d'hôte : chacun refait rouler son trafic
  for (const [i, j] of JOUEURS) {
    if (now - j.vu > 10000) { JOUEURS.delete(i); continue; }
    const d = Math.hypot(j.x - j.gx, j.y - j.gy); if (d > 60) { j.gx = j.x; j.gy = j.y; } else { j.gx += (j.x - j.gx) * 0.2; j.gy += (j.y - j.gy) * 0.2; }
    if (j.t === 'passager') { ctx.save(); ctx.translate(j.gx, j.gy - 4); ctx.scale(1 / cam.z, 1 / cam.z); ctx.rotate(-cam.r); etiquette(j.n || '?', 0, 0, couleurJ(j)); ctx.restore(); continue; } // à bord de quelqu'un (jeux.js)
    if (j.veh?.id !== j.vi) j.veh = j.vi ? vehParId(j.vi) : null;
    if (j.veh && j.veh.type === j.t && j.veh !== v) { Object.assign(j.veh, { x: j.gx, y: j.gy, a: j.a, vx: 0, vy: 0, ai: null, pris: now, motif: j.mo || undefined }); if (j.c) j.veh.color = j.c; if (j.mo) j.veh.motifCol ||= '#f0f0ec'; } // le vrai véhicule suit qui le conduit : il reste où il·elle le laisse
    else if (TYPES[j.t]) {
      if (j.fant?.type !== j.t || j.fant.mm !== j.m) { j.fant = newVehicle(j.t, 0, 0, 0); if (j.m === 'cargo') enCargo(j.fant); else if (j.m === 'tandem') enTandem(j.fant); else j.fant.m = j.m || undefined; j.fant.mm = j.m; }
      Object.assign(j.fant, { pris: now, x: j.gx, y: j.gy, a: j.a, motif: j.mo || undefined, motifCol: '#f0f0ec' }); if (j.c) j.fant.color = j.c; drawCar1(j.fant);
    } else { j.pas = (j.pas || 0) + d * 0.2; drawPerson(j.gx, j.gy, j.a, j.c || '#4fc3f7', '#e0b48f', false, j.pas); dessinerCoiffe(j.gx, j.gy, j.a, j.m, j.mo); } // à pied : c, m, mo = haut, chapeau, cheveux
    ctx.save(); ctx.translate(j.gx, j.gy - 2.4); ctx.scale(1 / cam.z, 1 / cam.z); ctx.rotate(-cam.r); etiquette(j.n || '?', 0, 0, couleurJ(j)); ctx.restore();
  }
}
ACCUEIL.splice(ACCUEIL.findIndex(a => a.id === 'code') + 1, 0, { id: 'enligne', t: () => nomEnLigne() ? `👥  En ligne : ${nomEnLigne()}${relaisWs?.readyState === 1 ? ` (${JOUEURS.size} autre${JOUEURS.size > 1 ? 's' : ''} en ville)` : ' (connexion…)'}` : '👥  Jouer en ligne' });
{ const menuAct2 = menuAct;
  menuAct = id => id !== 'enligne' ? menuAct2(id) : champTexte('Ton prénom, visible des autres (vide = hors ligne)', nomEnLigne(), false, n => {
    n = n.trim().slice(0, 20); if (profilOk) { profilSauver(); money = deliveries = 0; boutiqueVider(); tourneesVider(); } profilOk = false; // changement de profil : on repart de zéro avant de charger l'autre
    if (n) localStorage.setItem('rr-nom', n); else { localStorage.removeItem('rr-nom'); localStorage.removeItem('rr-mdp'); }
    const w = relaisWs; relaisWs = null; w?.close(); JOUEURS.clear(); relaisCo(); banner(n ? `En ligne sous le nom ${n}.` : 'Hors ligne.', 'En ligne');
    if (n) champTexte('Mot de passe (la première fois, invente-le : il sert à retrouver ta partie)', '', 'mdp', m => { if (m) { localStorage.setItem('rr-mdp', m); profilCharger(); } }); });
}
// retours de relecture (panneau des nouveautés, version maison) : envoyés au relais, que Claude lit (GET /revue)
// Le relais est la référence : chaque adresse du jeu (maison.local, Tailscale, 192.168…) a son propre localStorage, sans ça les avis donnés à l'une manquaient à l'autre.
const revueFile = new Set(); let revueT = 0;
function revueEnvoi(cle) { // seulement ce qui vient de changer : renvoyer tout redonnait une date neuve aux vieux avis
  if (typeof PUBLIC !== 'undefined') return; if (cle) revueFile.add(cle); clearTimeout(revueT);
  revueT = setTimeout(() => { if (!revueFile.size) return; const r = revue(), l = [...revueFile]; revueFile.clear();
    fetch(RELAIS.replace('wss:', 'https:') + '/revue', { method: 'POST', body: JSON.stringify(Object.fromEntries(l.map(k => [k, r[k]]))) }).then(x => { if (!x.ok) throw 0; }).catch(() => { l.forEach(k => revueFile.add(k)); setTimeout(revueEnvoi, 30000); }); }, 1500);
}
const ancienNom = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/velotice/g, 'velocite'), v])); // Vélocité renommée le 23/12 : les avis d'avant restent attachés
function revueFusion(ici, relais) { ici = ancienNom(ici); relais = ancienNom(relais); // → avis à garder ; ceux que le relais n'a pas, ou plus récents ici, sont à envoyer
  const tout = { ...relais }, envoi = [];
  for (const [k, v] of Object.entries(ici)) if (!relais[k] || (v.t || 0) > (relais[k].t || 0)) { tout[k] = v; if (v.v || v.txt) envoi.push(k); }
  return [tout, envoi];
}
async function revueCharger() {
  if (typeof PUBLIC !== 'undefined') return;
  try { const [tout, envoi] = revueFusion(revue(), await (await fetch(RELAIS.replace('wss:', 'https:') + '/revue')).json()); revue(tout); envoi.forEach(k => revueEnvoi(k));
    if (document.getElementById('nouv')) sidePanel(revue.cur); } catch { /* hors ligne : les avis gardés ici suffisent */ }
}
relaisCo(); profilCharger(); revueCharger();
