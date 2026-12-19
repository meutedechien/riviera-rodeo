'use strict';
// Riviera Rodéo — commandes (partie 5/8, voir CLAUDE.md)
// ---------- commandes ----------
const keys = new Set(), TOUCH = matchMedia('(pointer: coarse)').matches;
const ex = { on: false, x: 0, y: 0, z: 6 };
let epure = null, bouge = 0; // écran épuré de la Soirée Léon ({ bulles, gros, zoom }) ; dernier mouvement de souris
addEventListener('pointermove', () => bouge = performance.now());
let showMap = false, showHelp = true, paused = false, hard = opts.difficile;
const hideTg = () => (hard || mission?.envie) && !mission?.hint; // mode difficile : flèche cachée tant qu'on n'a pas pris l'indice (I)
const hintBtn = () => { const b = document.querySelector('#tc [data-k="KeyI"]'); if (b) b.style.display = hard || mission?.envie ? '' : 'none'; };
addEventListener('keydown', e => {
  sound.start();
  keys.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (showHelp) return menuKey(e.code);
  if (e.code === 'Space' && mission?.match) return pongHit();
  if (e.code === 'Space' && !showMap && !ex.on && !player.inV && pongTable()) return startMatch(pongTable());
  if (e.code === 'KeyE' && mission?.match) return pongEnd('Déjà ? Bon…', 'Match abandonné.');
  if (e.code === 'KeyX') return menuAct('difficile');
  if (e.code === 'KeyI' && (hard || mission?.envie) && mission?.hint) return banner('💡 Indice déjà pris : la flèche reste affichée pour cette course.', mission.app);
  if (e.code === 'KeyI' && (hard || mission?.envie) && mission && !mission.hint && !mission.match) { mission.hint = true; sound.pickup(); return banner(mission.envie ? '💡 Indice : la flèche montre le plus proche. Pourboire divisé par deux !' : '💡 Indice : la flèche est revenue. Tarif normal pour cette course.', mission.app); }
  if (e.code === 'KeyC') return menuAct('explore');
  if (ex.on) { if (e.code === 'Enter' || e.code === 'KeyE') teleport(); if (e.code === 'KeyH' || e.code === 'Escape') showHelp = true; return; }
  if (['KeyE', 'KeyF', 'Enter'].includes(e.code)) toggleVehicle();
  if (e.code === 'KeyM') showMap = !showMap;
  if (e.code === 'KeyH' || e.code === 'Escape' && !showMap) { showHelp = true; return; }
  if (e.code === 'KeyK') sortirSkate();
  if (e.code === 'KeyN') menuAct('son');
  if (e.code === 'KeyP') paused = !paused;
  if (e.code === 'Escape') showMap = false;
  if (e.code === 'KeyQ' && player.inV && player.inV.type !== 'boat') honk();
});
addEventListener('keyup', e => keys.delete(e.code));
let drag = null; const ptr = new Map();
addEventListener('pointerdown', e => { if (e.target.tagName !== 'CANVAS') return; sound.start(); if (showHelp) return menuClick(e.clientX, e.clientY); if (mission?.match) return pongHit(); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ex.on) drag = [e.clientX, e.clientY]; });
addEventListener('pointerup', e => { ptr.delete(e.pointerId); drag = null; });
addEventListener('pointercancel', e => { ptr.delete(e.pointerId); drag = null; });
addEventListener('pointermove', e => {
  if (ptr.size === 2 && ptr.has(e.pointerId) && ex.on) { // pincer pour zoomer
    const [a, b] = [...ptr.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); ptr.set(e.pointerId, [e.clientX, e.clientY]);
    const [c, f] = [...ptr.values()]; ex.z = clamp(ex.z * Math.hypot(c[0] - f[0], c[1] - f[1]) / (d0 || 1), 1.5, 40); return; }
  if (ptr.has(e.pointerId)) ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (!drag) return; ex.x -= (e.clientX - drag[0]) / cam.z; ex.y -= (e.clientY - drag[1]) / cam.z; drag = [e.clientX, e.clientY]; });
addEventListener('wheel', e => { if (!ex.on) return; e.preventDefault(); ex.z = clamp(ex.z * Math.exp(-e.deltaY * 0.0015), 1.5, 40); }, { passive: false });
addEventListener('blur', () => keys.clear());
const down = (...c) => c.some(k => keys.has(k));
// ---------- commandes tactiles (téléphone) : joystick à gauche, boutons à droite ----------
const key = (code, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
let tc = null, stick = null; // stick : direction du joystick tactile {x, y, m} (écran = carte, nord en haut)
if (TOUCH) {
  tc = document.createElement('div'); document.body.appendChild(tc);
  tc.innerHTML = `<style>
    #tc{position:fixed;inset:0;pointer-events:none;z-index:4;font:600 15px system-ui;color:#fff}
    #tc .j{position:absolute;left:calc(18px + env(safe-area-inset-left));bottom:calc(22px + env(safe-area-inset-bottom));width:130px;height:130px;border-radius:50%;background:rgba(0,0,0,.25);border:2px solid rgba(255,255,255,.35);pointer-events:auto;touch-action:none}
    #tc .k{position:absolute;left:41px;top:41px;width:48px;height:48px;border-radius:50%;background:rgba(255,210,58,.75)}
    #tc .bs{position:absolute;right:calc(14px + env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(2,64px);gap:10px;pointer-events:auto}
    #tc button{width:64px;height:64px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(18,20,26,.6);color:#fff;font:600 13px system-ui;touch-action:none;-webkit-user-select:none;user-select:none}
    #tc .menu{position:absolute;left:calc(10px + env(safe-area-inset-left));top:calc(58px + env(safe-area-inset-top));width:44px;height:44px;pointer-events:auto}
    @media (orientation:portrait){#nouv{bottom:calc(190px + env(safe-area-inset-bottom)) !important;width:calc(100% - 24px) !important;max-height:calc(100% - 280px) !important}}
    #tc[data-ep="1"] .jeu:not([data-k="Space"]):not([data-k="KeyQ"]){display:none}
    #tc[data-ex="1"] .j,#tc[data-ex="1"] .jeu,#tc:not([data-ex="1"]) .exb{display:none}
  </style><div class="j"><div class="k"></div></div>
  <div class="bs"><button class="jeu" data-k="KeyE">Monter<br>sortir</button><button class="jeu" data-k="Space" data-h>Frein</button>
  <button class="jeu" data-k="KeyQ">Klaxon</button><button class="jeu" data-k="KeyM">Carte</button><button class="jeu" data-k="KeyI">💡<br>Indice</button>
  <button class="exb" data-k="Enter">Aller<br>ici</button><button class="exb" data-k="KeyC">Retour</button></div>
  <button class="menu" data-k="KeyH">☰</button>`;
  tc.id = 'tc'; setTimeout(hintBtn);
  tc.querySelectorAll('button').forEach(b => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sound.start(); key(b.dataset.k, true); if (b.dataset.h == null) key(b.dataset.k, false); });
    if (b.dataset.h != null) for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => key(b.dataset.k, false));
  });
  const J = tc.querySelector('.j'), K = tc.querySelector('.k'), DIRS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft'];
  const stickAt = e => {
    const r = J.getBoundingClientRect(), R = r.width / 2; let dx = e.clientX - r.left - R, dy = e.clientY - r.top - R; const m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; } K.style.transform = `translate(${dx}px,${dy}px)`;
    stick = { x: dx / R, y: dy / R, m: Math.min(1, m / R) };
    if (m > R * 0.95) keys.add('ShiftLeft'); else keys.delete('ShiftLeft');
  };
  let jid = null;
  J.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sound.start(); jid = e.pointerId; try { J.setPointerCapture(jid); } catch {} stickAt(e); });
  addEventListener('pointermove', e => { if (e.pointerId === jid) stickAt(e); });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (e.pointerId !== jid) return; jid = null; K.style.transform = ''; stick = null; for (const k of DIRS) keys.delete(k); });
}

function honk() {
  leger(player.inV) ? sound.tut(true) : sound.horn();
  const v = player.inV;
  for (const p of peds) if (!p.down && Math.hypot(p.x - v.x, p.y - v.y) < 16) {
    const a = Math.atan2(p.y - v.y, p.x - v.x);
    p.dx = Math.cos(a) * 4; p.dy = Math.sin(a) * 4; p.dodge = 0.5;
    if (Math.random() < 0.5) say(p, pick(['Oh là !', 'Ça va, ça va…', 'Pas si fort !', '!']));
  }
}

function nearVehicle() { // véhicule à portée du joueur à pied (le plus proche)
  let best = null, bd = Infinity;
  for (const o of vehicles) {
    const d = Math.hypot(o.x - player.x, o.y - player.y);
    if (d < o.l / 2 + (o.type === 'boat' ? 5 : 2.2) && d < bd) { best = o; bd = d; }
  }
  return best;
}
function toggleVehicle() {
  if (player.down > 0) return; // encore par terre
  const v = player.inV;
  if (v) {
    const c = Math.cos(v.a), s = Math.sin(v.a);
    for (let r = v.w / 2 + 0.8; r < 9; r += 0.6) for (const [dx, dy] of [[s, -c], [-s, c], [-c, -s], [c, s]]) {
      const x = v.x + dx * r, y = v.y + dy * r;
      if (walkable(x, y)) { player.x = x; player.y = y; player.inV = null; return; }
    }
    return banner('Impossible de sortir ici : approche-toi du bord');
  }
  const best = nearVehicle();
  if (!best) return banner('Aucun véhicule à portée');
  if (best.ai) { // on emprunte une voiture qui roule : le conducteur descend
    const c = Math.cos(best.a), s = Math.sin(best.a), q = newPed(best.x - s * 2.2, best.y + c * 2.2);
    if (walkable(q.x, q.y)) {
      q.from = q.to = null; q.dx = -s * 5; q.dy = c * 5; q.down = 1.8; q.spin = 7; // éjecté, il roule par terre
      say(q, pick(['Hé ! Ma voiture !', 'Au voleur !', 'Non mais ça va pas ?!', 'Je vais le dire à la commune !']));
      peds.push(q);
    }
    best.ai = null;
  }
  if (best.type !== 'boat' && !fits(best, best.x, best.y, best.a)) { // coincée contre un mur : on la dégage, sinon elle ne bougerait plus
    const a0 = best.a, s = nearest(best.x, best.y, (x, y) => [0, 0.3, -0.3, 0.8, -0.8, Math.PI / 2].some(d => fits(best, x, y, a0 + d) && (best.a = a0 + d, true)), 15);
    if (s) [best.x, best.y] = s;
  }
  best.livre = false; player.inV = best;
}

function underCross() { return vehicles.find(o => Math.hypot(o.x - ex.x, o.y - ex.y) < o.l / 2 + 1.2); }
function teleport() { // exploration : Entrée sur un véhicule = on monte dedans ; ailleurs = on y va à pied
  const o = underCross();
  if (player.inV) player.inV = null;
  if (o) { player.x = o.x; player.y = o.y; toggleVehicle(); if (player.inV !== o) { o.ai = null; player.inV = o; } }
  else { const s = nearest(ex.x, ex.y, walkable, 30); if (!s) return banner('Rien où se poser ici'); player.x = s[0]; player.y = s[1]; }
  cam.x = player.x; cam.y = player.y; ex.on = false; banner(o ? 'Téléporté dans le véhicule, à toi de jouer !' : 'Téléporté à pied ici.');
}
