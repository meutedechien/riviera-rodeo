'use strict';
// Riviera Rodéo — multijoueur (chargé après modes.js, voir CLAUDE.md) : relais Cloudflare (dossier multi/).
// On voit les autres (prénom, véhicule), sans collisions ni missions partagées. Prénom vide = hors ligne.
const RELAIS = 'wss://riviera-rodeo-multi.riviera-rodeo.workers.dev';
const JOUEURS = new Map(); // numéro → dernière position reçue + position affichée (gx, gy) lissée
let relaisWs = null, relaisEnvoi = 0, relaisDernier = '', relaisAttente = 1;
const nomEnLigne = () => localStorage.getItem('rr-nom') || '';
// sauvegarde en ligne : argent, livraisons, modes débloqués, planche ; même prénom + mot de passe sur n'importe quel appareil
const PROFIL = RELAIS.replace('wss:', 'https:') + '/profil';
let profilOk = false, profilDernier = '';
const profilDonnees = () => ({ money, deliveries, modes: debloques(), skate: !!opts.skate });
const profilPost = o => fetch(PROFIL, { method: 'POST', body: JSON.stringify({ n: nomEnLigne(), mdp: localStorage.getItem('rr-mdp'), ...o }) }).then(r => r.json());
async function profilCharger() {
  profilOk = false; if (!nomEnLigne() || !localStorage.getItem('rr-mdp')) return;
  let r; try { r = await profilPost({}); } catch { return setTimeout(profilCharger, 30000); } // hors ligne : on réessaie
  if (r.err === 'mdp') { localStorage.removeItem('rr-mdp'); return banner(`Mauvais mot de passe pour « ${nomEnLigne()} » (ou ce prénom est déjà pris) : partie non sauvegardée.`, 'En ligne'); }
  if (!r.ok) return;
  const d = r.d; profilOk = true;
  if (d) { money += d.money || 0; deliveries += d.deliveries || 0; // ce qu'on a gagné avant de se connecter s'ajoute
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
    const j = JOUEURS.get(d.i), vu = performance.now();
    if (j) Object.assign(j, d, { vu }); else { JOUEURS.set(d.i, { ...d, gx: d.x, gy: d.y, vu }); banner(`${d.n || 'Quelqu’un'} est en ville !`, 'En ligne'); } };
  w.onclose = () => { if (relaisWs !== w) return; relaisWs = null; JOUEURS.clear(); if (nomEnLigne()) setTimeout(relaisCo, (relaisAttente = Math.min(relaisAttente * 2, 60)) * 1000); };
}
function dessinerJoueurs() { // appelé par rendu.js après le joueur, dans le repère du monde
  const now = performance.now(), v = player.inV, o = v || player;
  if (relaisWs?.readyState === 1 && started && now - relaisEnvoi > 200) { // 5 envois/s au plus, et seulement si on a bougé (sinon toutes les 3 s)
    const m = JSON.stringify({ x: +o.x.toFixed(2), y: +o.y.toFixed(2), a: +o.a.toFixed(2), t: v ? v.type : '', m: v?.m || '', c: v?.color || '', mo: v?.motif || '', n: nomEnLigne() });
    if (m !== relaisDernier || now - relaisEnvoi > 3000) { relaisWs.send(m); relaisDernier = m; relaisEnvoi = now; } }
  for (const [i, j] of JOUEURS) {
    if (now - j.vu > 10000) { JOUEURS.delete(i); continue; }
    const d = Math.hypot(j.x - j.gx, j.y - j.gy); if (d > 60) { j.gx = j.x; j.gy = j.y; } else { j.gx += (j.x - j.gx) * 0.2; j.gy += (j.y - j.gy) * 0.2; }
    if (TYPES[j.t]) {
      if (j.fant?.type !== j.t || j.fant.mm !== j.m) { j.fant = newVehicle(j.t, 0, 0, 0); if (j.m === 'cargo') enCargo(j.fant); else j.fant.m = j.m || undefined; j.fant.mm = j.m; }
      Object.assign(j.fant, { x: j.gx, y: j.gy, a: j.a, motif: j.mo || undefined }); if (j.c) j.fant.color = j.c; drawCar1(j.fant);
    } else { j.pas = (j.pas || 0) + d * 0.2; drawPerson(j.gx, j.gy, j.a, '#4fc3f7', '#e0b48f', false, j.pas); }
    ctx.save(); ctx.translate(j.gx, j.gy - 2.4); ctx.scale(1 / cam.z, 1 / cam.z); ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.fillStyle = '#4fc3f7'; ctx.strokeText(j.n || '?', 0, 0); ctx.fillText(j.n || '?', 0, 0); ctx.restore();
  }
}
ACCUEIL.splice(ACCUEIL.findIndex(a => a.id === 'code') + 1, 0, { id: 'enligne', t: () => nomEnLigne() ? `👥  En ligne : ${nomEnLigne()}${relaisWs?.readyState === 1 ? ` (${JOUEURS.size} autre${JOUEURS.size > 1 ? 's' : ''} en ville)` : ' (connexion…)'}` : '👥  Jouer en ligne' });
{ const menuAct2 = menuAct;
  menuAct = id => id !== 'enligne' ? menuAct2(id) : champTexte('Ton prénom, visible des autres (vide = hors ligne)', nomEnLigne(), false, n => {
    n = n.trim().slice(0, 20); if (profilOk) { profilSauver(); money = deliveries = 0; } profilOk = false; // changement de profil : on repart de zéro avant de charger l'autre
    if (n) localStorage.setItem('rr-nom', n); else { localStorage.removeItem('rr-nom'); localStorage.removeItem('rr-mdp'); }
    const w = relaisWs; relaisWs = null; w?.close(); JOUEURS.clear(); relaisCo(); banner(n ? `En ligne sous le nom ${n}.` : 'Hors ligne.', 'En ligne');
    if (n) champTexte('Mot de passe (la première fois, invente-le : il sert à retrouver ta partie)', '', 'mdp', m => { if (m) { localStorage.setItem('rr-mdp', m); profilCharger(); } }); });
}
// retours de relecture (panneau des nouveautés, version maison) : envoyés au relais, que Claude lit (GET /revue)
function revueEnvoi() { if (typeof PUBLIC !== 'undefined') return; const r = revue(); if (Object.keys(r).length) fetch(RELAIS.replace('wss:', 'https:') + '/revue', { method: 'POST', body: JSON.stringify(r) }).catch(() => {}); }
relaisCo(); profilCharger(); revueEnvoi();
