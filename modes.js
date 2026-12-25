'use strict';
// Riviera Rodéo — modes de jeu et codes (chargé après soiree.js, voir CLAUDE.md)
// Un mode se débloque en allant au bon endroit ou dans le bon véhicule (DEBLOCAGE), ou avec un mot de passe dans « Modes de jeu » ; gardé dans localStorage rr-modes. Version maison : Soirée Léon débloquée d'office.
const MODES = [
  { id: '', n: '🚲  Coursier·ère Véloticé (normal)', d: 'Courses, taxi, ping-pong, défis : tout le jeu.' },
  { id: 'dingdong', n: '🛎  Ding Dông Riviera', d: 'Livraisons à vélo cargo pour les vrais commerces partenaires, chez les client·es.' },
  { id: 'taxi', n: '🚕  Taxi Charlot', d: 'Tu prends un taxi à la station de la gare : que des client·es tant que tu es au volant.' },
  { id: 'leon', n: '🎉  Simulateur de Soirée Léon', d: 'Le cadeau, la foule, la fête.' },
  { id: 'balade', n: '🌤  Balade', d: 'Pas de chrono, pas d\'amende : on livre à son rythme.' },
];
const DEBLOCAGE = { // id → comment le débloquer : monter dans le véhicule marqué v.deblo (avec son écriteau)
  dingdong: 'monte dans le vélo cargo vert devant Véloticé',
  taxi: 'monte dans le taxi de la borne de la gare',
  leon: 'monte dans la charrette devant le Bout du Monde ou le Rocking Chair',
};
const CODES = { DINGDONG: 'dingdong', TAXI: 'taxi', LEON: 'leon', BALADE: 'balade' }; // code (sans accents ni espaces) → mode
let MODE = '';
const debloques = () => { try { return JSON.parse(localStorage.getItem('rr-modes')) || []; } catch { return []; } };
const modeOuvert = id => !id || id === 'balade' || debloques().includes(id) || id === 'leon' && !window.PUBLIC;
const debloquer = m => { const d = debloques(); if (d.includes(m)) return false; localStorage.setItem('rr-modes', JSON.stringify([...d, m])); sound.win(); banner(`Mode débloqué : ${MODES.find(x => x.id === m).n.replace(/^\S+\s+/, '')} ! H, puis « Modes de jeu ».`, 'Véloticé'); return true; };
setInterval(() => { const m = player.inV?.deblo; if (m && started && !modeOuvert(m)) debloquer(m); }, 1000);
const BORNES = []; // { x, y : l'écriteau, qui ne bouge pas ; txt ; places : [{ v, x, y, a }] les véhicules et leur place }
{ // les véhicules qui débloquent, près de leur écriteau
  const borne = (txt, deblo, l) => { if (l.length) BORNES.push({ x: l[0].x + 1.8, y: l[0].y - 1.4, txt, places: l.map(v => { v.deblo = deblo; return { v, x: v.x, y: v.y, a: v.a }; }) }); };
  borne('🛎 Ding Dông', 'dingdong', vehicles.filter(v => v.m === 'cargo' && v.color === '#1f8a5b' && !v.ai).slice(0, 1));
  for (const n of ['Le Bout du Monde', 'Rocking Chair']) { const p = M.pois.find(p => p.n === n), s = p && nearest(p.x, p.y + 4, (x, y) => walkable(x, y) && !(cell(x, y) & ROAD), 20);
    if (s) { const v = newVehicle('charrette', s[0], s[1], 0, '#f2c12e'); vehicles.push(v); borne('🎉 Soirée Léon', 'leon', [v]); } }
  // station de taxis : quatre taxis en file sur leur voie (VOIE_TAXI, monde.js), l'avant vers la sortie
  const [[ax, ay], [bx, by]] = VOIE_TAXI, a = Math.atan2(by - ay, bx - ax);
  borne('🚕 Taxis', 'taxi', [16.4, 11.4, 6.4, 1.4].map(d => { const v = Object.assign(newVehicle('car', ax + Math.cos(a) * d, ay + Math.sin(a) * d, a, '#f2c230'), { m: 'taxi' }); vehicles.push(v); return v; }));
}
setInterval(() => { // un véhicule emprunté puis laissé revient à sa place, mais jamais sous nos yeux
  const loin = (x, y) => Math.hypot(x - player.x, y - player.y) > 70 && Math.hypot(x - cam.x, y - cam.y) > 70;
  for (const b of BORNES) for (const p of b.places) { const v = p.v; if (v === player.inV || v.pris > performance.now() - 5000 || Math.hypot(v.x - p.x, v.y - p.y) < 1 || !loin(v.x, v.y) || !loin(p.x, p.y)) continue;
    if (vehicles.some(o => o !== v && Math.hypot(o.x - p.x, o.y - p.y) < 3)) continue; // quelqu'un s'est mis là
    Object.assign(v, { x: p.x, y: p.y, a: p.a, vx: 0, vy: 0, prise: false }); if (!vehicles.includes(v)) vehicles.push(v); }
}, 1000);
function dessinerBornes(x0, x1, y0, y1) { // écriteaux sur piquet (rendu.js)
  for (const b of BORNES) if (b.x > x0 && b.x < x1 && b.y > y0 && b.y < y1) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.fillStyle = '#6b4a2a'; ctx.fillRect(-0.07, 0, 0.14, 1); ctx.fillStyle = '#fffbe8'; ctx.strokeStyle = '#26272b'; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.roundRect(-1.5, -0.55, 3, 1, 0.15); ctx.fill(); ctx.stroke(); ctx.scale(0.04, 0.04); ctx.fillStyle = '#26272b'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.txt, 0, -1); ctx.restore(); }
}

// ---------- menu : « Modes de jeu » (page 3) et « Entrer un code » ----------
{ const i = ACCUEIL.findIndex(a => a.id === 'leon'); if (i >= 0) ACCUEIL.splice(i, 1); } // la Soirée Léon passe dans les modes
ACCUEIL.splice(1, 0, { id: 'modes', t: () => '🎮  Modes de jeu' + (MODE ? ` (${MODES.find(m => m.id === MODE).n.replace(/^\S+\s+/, '')})` : '') });
const pageModes = () => [...(MODE || epure ? [{ id: 'quitter', t: () => `✕  Quitter ${epure ? 'la Soirée Léon' : MODES.find(m => m.id === MODE).n.replace(/^\S+\s+/, '')}` }] : []), { id: 'depart', t: () => '📍  Revenir au départ' + (MODE === 'dingdong' || MODE === 'taxi' ? ' du mode' : '') }, ...MODES.map(m => ({ id: 'mode:' + m.id, t: () => (modeOuvert(m.id) ? m.n : '🔒  ' + m.n.replace(/^\S+\s+/, '') + ` (${DEBLOCAGE[m.id]})`) + (MODE === m.id ? '  ✓' : '') })), { id: 'code', t: () => '🔑  Mot de passe…' }, { id: 'retour', t: () => '← Retour' }];
function champTexte(titre, val, maj, ok) { // champ de texte DOM par-dessus le menu (pas de prompt()) ; maj = 'mdp' : mot de passe masqué
  const mdp = maj === 'mdp'; if (mdp) maj = false;
  const f = document.createElement('form'); f.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.55);z-index:20';
  f.innerHTML = `<div style="background:#20232a;color:#fff;padding:18px;border-radius:14px;font:600 17px system-ui;display:grid;gap:10px;width:min(90vw,340px)"><span></span><input autocomplete="off" ${mdp ? 'type="password" ' : ''}${maj ? 'autocapitalize="characters" ' : ''}maxlength="20" style="font:600 20px system-ui;padding:10px;border-radius:10px;border:0${maj ? ';text-transform:uppercase' : ''}"><div style="display:flex;gap:8px"><button style="flex:1;padding:10px;border-radius:10px;border:0;background:#ffd23a;font:700 16px system-ui">Valider</button><button type="button" style="padding:10px;border-radius:10px;border:0;font:16px system-ui">Annuler</button></div></div>`;
  const fin = () => f.remove(), inp = f.querySelector('input'); f.querySelector('span').textContent = titre; inp.value = val || '';
  f.querySelector('[type=button]').onclick = fin;
  f.addEventListener('keydown', e => e.stopPropagation()); // les touches ne pilotent pas le jeu pendant la saisie
  f.onsubmit = e => { e.preventDefault(); fin(); ok(inp.value); };
  document.body.appendChild(f); inp.focus();
}
function saisieCode() {
  champTexte('Mot de passe d\'un mode', '', true, v => { const c = v.normalize('NFD').replace(/[\u0300-\u036f\s-]/g, '').toUpperCase(), m = CODES[c];
    if (!m) return banner('Code inconnu.', 'Véloticé');
    if (!debloquer(m)) banner('Ce mode est déjà débloqué.', 'Véloticé'); });
}
{ const menuAct1 = menuAct;
  menuAct = id => {
    if (id === 'modes') { page = 3; sel = 0; return; }
    if (id === 'code') return saisieCode();
    if (id === 'quitter') { page = 0; sel = 0; if (player.inV) player.inV = null; tpFoot(player.x, player.y); return lancerMode(''); } // la Soirée Léon finit quand on lâche le paquet
    if (id === 'depart') { page = 0; sel = 0; if (MODE === 'dingdong' || MODE === 'taxi') return lancerMode(MODE); tpFoot(M.start[0], M.start[1]); showHelp = false; started = true; return banner('Retour au point de départ.', 'Véloticé'); }
    if (id.startsWith('mode:')) { const m = id.slice(5); if (!modeOuvert(m)) return banner(`Mode verrouillé : ${DEBLOCAGE[m]}, ou entre son mot de passe.`, 'Véloticé'); page = 0; sel = 0; if (m === 'leon') { MODE = ''; return menuAct1('leon'); } return lancerMode(m); }
    return menuAct1(id);
  }; }

// ---------- lancer un mode ----------
function monter(type, m, x, y) { // un véhicule neuf, garé au bord de la route la plus proche, et le joueur dedans
  const v = Object.assign(newVehicle(type, 0, 0, 0), { m }); if (m === 'cargo') enCargo(v); if (m === 'taxi') v.color = '#f2c230';
  const s = nearest(x, y, (X, Y) => onRoad(X, Y) && !vehicles.some(o => Math.hypot(o.x - X, o.y - Y) < 5) && fits(v, X, Y, 0), 60) || [x, y];
  [v.x, v.y] = s; v.a = 0; vehicles.push(v); player.inV = v; player.x = v.x; player.y = v.y; cam.x = v.x; cam.y = v.y; ex.on = false; sound.porte();
}
function lancerMode(m) {
  MODE = m; const pa = partenaires(); for (const p of places) p.dd = m === 'dingdong' && pa.includes(p); // Ding Dông : les partenaires en gros sur la carte
  mission = null; missionWait = 1; showHelp = false; started = true;
  if (m === 'dingdong') { const h = places.find(p => /Grenette/.test(p.n)) || places.find(p => p.n === PARTENAIRES[0].n); if (h) { tpFoot(h.tx, h.ty); monter('bike', 'cargo', h.tx, h.ty); }
    return banner('Ding Dông Riviera ! Ton vélo cargo t\'attend au hub de la Grenette. Les commerçant·es partenaires comptent sur toi.', 'Ding Dông'); }
  if (m === 'taxi') { const g = garePt(); tpFoot(g.tx, g.ty); monter('car', 'taxi', g.tx, g.ty);
    return banner('Station de taxis de la gare : tant que tu es au volant du taxi, que des client·es.', 'Taxi Charlot'); }
  if (m === 'balade') return banner('Balade : pas de chrono, pas d\'amende. Profite de Vevey.', 'Véloticé');
  banner('Retour au jeu normal.', 'Véloticé');
}

// ---------- missions selon le mode ----------
const partenaires = () => places.filter(p => p.cargo && PARTENAIRES.some(f => (f.lieu || f.n) === p.n));
function courseDingDong() {
  const L = partenaires(), here = L.filter(p => Math.hypot(p.tx - player.x, p.ty - player.y) < 500);
  for (let k = 0; k < 30; k++) {
    const from = pick(here.length > 2 ? here : L), it = pick(from.cargo[1]), to = addrTarget(from, 120, 900); if (!to || recent.includes(it[0])) continue;
    recent.push(it[0]); if (recent.length > 8) recent.shift();
    mission = new Livraison({ from, to, item: it[0], kind: it[1] || '', cris: it[2], criT: 4, txt: [`Ding Dông ! Va chercher ${it[0]} chez « ${from.n} »`, `Livre ${it[0]} chez « ${to.n} »`] });
    Object.defineProperty(mission, 'app', { value: 'Ding Dông' });
    return banner(`Nouvelle course : ${minus(mission.txt[0].replace(/^Ding Dông ! /, ''))}.`, 'Ding Dông');
  }
  return newMission0();
}
const newMission0 = newMission;
newMission = want => {
  if (!want && player.inV?.m === 'taxi' && !leger(player.inV) && newTaxi()) return; // au volant d'un taxi : que des client·es (tous modes)
  if (!want && MODE === 'dingdong') return courseDingDong();
  return newMission0(want);
};
{ const prise0 = Mission.prototype.prise; Mission.prototype.prise = function () { prise0.call(this); if (MODE === 'balade') this.time = 1e9; }; } // balade : pas de chrono
