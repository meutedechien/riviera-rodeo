'use strict';
// Riviera Rodéo — modes de jeu et codes (chargé après soiree.js, voir CLAUDE.md)
// Un mode se débloque en allant au bon endroit ou dans le bon véhicule (DEBLOCAGE), ou avec un mot de passe dans « Modes de jeu » ; gardé dans localStorage rr-modes. Version maison : Soirée Léon débloquée d'office.
const MODES = [
  { id: '', n: '🚲  Coursier·ère Vélocité (normal)', d: 'Courses, taxi, ping-pong, défis : tout le jeu.' },
  { id: 'dingdong', n: '🛎  Ding Dông Riviera', d: 'Livraisons à vélo cargo pour les vrais commerces partenaires, chez les client·es.' },
  { id: 'taxi', n: '🚕  Taxi Charlot', d: 'Tu prends un taxi à la station de la gare : que des client·es tant que tu es au volant.' },
  { id: 'leon', n: '🎉  Simulateur de Soirée Léon', d: 'Le cadeau, la foule, la fête.' },
  { id: 'balade', n: '🌤  Balade', d: 'Pas de chrono, pas d\'amende : on livre à son rythme.' },
];
const DEBLOCAGE = { // id → comment le débloquer : monter dans le véhicule marqué v.deblo (avec son écriteau)
  dingdong: 'monte dans le vélo cargo vert devant Vélocité',
  taxi: 'monte dans le taxi de la borne de la gare',
  leon: 'monte dans la charrette devant le Bout du Monde ou le Rocking Chair',
};
const CODES = { DINGDONG: 'dingdong', TAXI: 'taxi', LEON: 'leon', BALADE: 'balade' }; // code (sans accents ni espaces) → mode
let MODE = '';
const debloques = () => { try { return JSON.parse(localStorage.getItem('rr-modes')) || []; } catch { return []; } };
const modeOuvert = id => !id || id === 'balade' || debloques().includes(id) || id === 'leon' && !window.PUBLIC;
const debloquer = m => { const d = debloques(); if (d.includes(m)) return false; localStorage.setItem('rr-modes', JSON.stringify([...d, m])); sound.win(); banner(`Mode débloqué : ${MODES.find(x => x.id === m).n.replace(/^\S+\s+/, '')} ! H, puis « Modes de jeu ».`, 'Vélocité'); return true; };
setInterval(() => { const m = player.inV?.deblo; if (m && started && !modeOuvert(m)) debloquer(m); }, 1000);
{ // les véhicules qui débloquent, chacun avec son écriteau
  const marque = (v, deblo, panneau) => v && Object.assign(v, { deblo, panneau });
  marque(vehicles.find(v => v.m === 'cargo' && v.color === '#1f8a5b' && !v.ai), 'dingdong', '🛎 Ding Dông');
  for (const n of ['Le Bout du Monde', 'Rocking Chair']) { const p = M.pois.find(p => p.n === n), s = p && nearest(p.x, p.y + 4, (x, y) => walkable(x, y) && !(cell(x, y) & ROAD), 20);
    if (s) vehicles.push(marque(newVehicle('charrette', s[0], s[1], 0, '#f2c12e'), 'leon', '🎉 Soirée Léon')); }
  const t = Object.assign(newVehicle('car', 0, 0, 0, '#f2c230'), { m: 'taxi' }), [gx, gy] = GAREPL(), s = nearest(gx, gy, (x, y) => onRoad(x, y) && !vehicles.some(o => Math.hypot(o.x - x, o.y - y) < 5) && fits(t, x, y, 0), 40);
  if (s) { [t.x, t.y] = s; vehicles.push(marque(t, 'taxi', '🚕 Taxis')); }
  const drawCar0 = drawCar;
  drawCar = v => { drawCar0(v); if (!v.panneau) return; // écriteau sur un piquet, à côté
    ctx.save(); ctx.translate(v.x + 1.8, v.y - 1.4); ctx.fillStyle = '#6b4a2a'; ctx.fillRect(-0.07, 0, 0.14, 1); ctx.fillStyle = '#fffbe8'; ctx.strokeStyle = '#26272b'; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.roundRect(-1.5, -0.55, 3, 1, 0.15); ctx.fill(); ctx.stroke(); ctx.scale(0.04, 0.04); ctx.fillStyle = '#26272b'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(v.panneau, 0, -1); ctx.restore(); };
}

// ---------- menu : « Modes de jeu » (page 3) et « Entrer un code » ----------
{ const i = ACCUEIL.findIndex(a => a.id === 'leon'); if (i >= 0) ACCUEIL.splice(i, 1); } // la Soirée Léon passe dans les modes
ACCUEIL.splice(1, 0, { id: 'modes', t: () => '🎮  Modes de jeu' + (MODE ? ` (${MODES.find(m => m.id === MODE).n.replace(/^\S+\s+/, '')})` : '') });
const pageModes = () => [...MODES.map(m => ({ id: 'mode:' + m.id, t: () => (modeOuvert(m.id) ? m.n : '🔒  ' + m.n.replace(/^\S+\s+/, '') + ` (${DEBLOCAGE[m.id]})`) + (MODE === m.id ? '  ✓' : '') })), { id: 'code', t: () => '🔑  Mot de passe…' }, { id: 'retour', t: () => '← Retour' }];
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
    if (!m) return banner('Code inconnu.', 'Vélocité');
    if (!debloquer(m)) banner('Ce mode est déjà débloqué.', 'Vélocité'); });
}
{ const menuAct1 = menuAct;
  menuAct = id => {
    if (id === 'modes') { page = 3; sel = 0; return; }
    if (id === 'code') return saisieCode();
    if (id.startsWith('mode:')) { const m = id.slice(5); if (!modeOuvert(m)) return banner(`Mode verrouillé : ${DEBLOCAGE[m]}, ou entre son mot de passe.`, 'Vélocité'); page = 0; sel = 0; if (m === 'leon') { MODE = ''; return menuAct1('leon'); } return lancerMode(m); }
    return menuAct1(id);
  }; }

// ---------- lancer un mode ----------
function monter(type, m, x, y) { // un véhicule neuf, garé au bord de la route la plus proche, et le joueur dedans
  const v = Object.assign(newVehicle(type, 0, 0, 0), { m }); if (m === 'cargo') enCargo(v); if (m === 'taxi') v.color = '#f2c230';
  const s = nearest(x, y, (X, Y) => onRoad(X, Y) && !vehicles.some(o => Math.hypot(o.x - X, o.y - Y) < 5) && fits(v, X, Y, 0), 60) || [x, y];
  [v.x, v.y] = s; v.a = 0; vehicles.push(v); player.inV = v; player.x = v.x; player.y = v.y; cam.x = v.x; cam.y = v.y; ex.on = false; sound.porte();
}
function lancerMode(m) {
  MODE = m; const pa = partenaires(); for (const p of places) p.dd = m === 'dingdong' && pa.includes(p); // Ding Dông : les partenaires en gros sur la carte mission = null; missionWait = 1; showHelp = false; started = true;
  if (m === 'dingdong') { const h = places.find(p => /Grenette/.test(p.n)) || places.find(p => p.n === PARTENAIRES[0].n); if (h) { tpFoot(h.tx, h.ty); monter('bike', 'cargo', h.tx, h.ty); }
    return banner('Ding Dông Riviera ! Ton vélo cargo t\'attend au hub de la Grenette. Les commerçant·es partenaires comptent sur toi.', 'Ding Dông'); }
  if (m === 'taxi') { const g = garePt(); tpFoot(g.tx, g.ty); monter('car', 'taxi', g.tx, g.ty);
    return banner('Station de taxis de la gare : tant que tu es au volant du taxi, que des client·es.', 'Taxi Charlot'); }
  if (m === 'balade') return banner('Balade : pas de chrono, pas d\'amende. Profite de Vevey.', 'Vélocité');
  banner('Retour au jeu normal.', 'Vélocité');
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
