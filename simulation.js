'use strict';
// Riviera Rodéo — simulation (partie 6/8, voir CLAUDE.md)
// ---------- simulation ----------
function move(v, dt) {
  const nx = v.x + v.vx * dt, ny = v.y + v.vy * dt, sp = Math.hypot(v.vx, v.vy);
  if (fits(v, nx, ny, v.a)) { v.x = nx; v.y = ny; return; }
  if (v === player.inV && v.w < 1) for (const d of [0.08, -0.08, 0.2, -0.2, 0.4, -0.4]) { // vélo, chariot : ils glissent le long du mur au lieu de s'y coincer
    const c = Math.cos(d), z = Math.sin(d), vx = v.vx * c - v.vy * z, vy = v.vx * z + v.vy * c;
    if (fits(v, v.x + vx * dt, v.y + vy * dt, v.a + d)) { v.x += vx * dt; v.y += vy * dt; v.a += d; v.vx = vx * 0.97; v.vy = vy * 0.97; return; }
  }
  if (fits(v, nx, v.y, v.a)) { v.x = nx; v.vy *= -0.25; }
  else if (fits(v, v.x, ny, v.a)) { v.y = ny; v.vx *= -0.25; }
  else { v.vx *= -0.3; v.vy *= -0.3; }
  if (sp > 5) hit(v, sp);
}
function hit(v, sp) {
  if (v !== player.inV) return;
  shake = Math.max(shake, Math.min(1, sp / 18)); sound.crash(sp);
  if (!mission || mission.stage !== 1) return;
  if (sp > 9 && mission.kind === 'casse') failMission(`Patatras ! ${mission.item[0].toUpperCase() + mission.item.slice(1)} : en miettes.`);
  if (mission.kind === 'renverse') mission.lvl -= sp * 2.5;
}
// joystick : le véhicule tourne vers la direction montrée et avance ; il freine pour faire demi-tour
function stickDrive(v) {
  const [sx, sy] = versMonde(stick.x, stick.y), d = Math.atan2(Math.sin(Math.atan2(sy, sx) - v.a), Math.cos(Math.atan2(sy, sx) - v.a)), f = v.vx * Math.cos(v.a) + v.vy * Math.sin(v.a);
  if (f < 0.5 && Math.abs(d) > (f < -0.5 ? 1.4 : 2.3)) { const r = Math.atan2(Math.sin(d - Math.PI), Math.cos(d - Math.PI)); return { up: false, down: true, steer: clamp(-r * 2.5, -1, 1), hand: down('Space') }; } // tiré vers l'arrière, à l'arrêt : marche arrière
  return { up: Math.abs(d) < 1.6 || f < 3, down: Math.abs(d) > 1.6 && f > 6, steer: Math.abs(d) < 0.04 ? 0 : clamp(d * 2.5, -1, 1), hand: down('Space') };
}
function decale(v) { // virage serré : un petit pas de côté pour que le nez ou l'arrière passe
  for (const r of [0.15, 0.35, 0.6]) for (let k = 0; k < 8; k++) { const x = v.x + Math.cos(k * 0.785) * r, y = v.y + Math.sin(k * 0.785) * r; if (fits(v, x, y, v.a)) { v.x = x; v.y = y; return true; } }
  return false;
}
function drive(v, dt, inp) {
  let T = v.m === 'pompiers' ? POMPIERS : v.T || TYPES[v.type]; const hx = Math.cos(v.a), hy = Math.sin(v.a);
  if (v.type === 'charrette' && inp && down('ShiftLeft', 'ShiftRight')) T = { ...T, max: 13, acc: 9 }; // on court avec l'Animambule
  if (v.m === 'tandem') T = { ...T, max: T.max * (v.deux ? 1.35 : 0.9), acc: T.acc * (v.deux ? 1.6 : 0.8) }; // à deux, ça file ; seul·e, c'est lourd
  let f = v.vx * hx + v.vy * hy, s = -v.vx * hy + v.vy * hx;
  const f0 = f, nit = !!(T.nitro && inp?.up && f > 1 && (v.nit ??= 1) > 0 && down('ShiftLeft', 'ShiftRight')); // nitro : 3 s de réserve, 12 s pour la refaire
  if (T.nitro) { v.nit = nit ? v.nit - dt / 3 : Math.min(1, (v.nit ?? 1) + dt / 12); if (v.nit <= 0) v.nit = -0.15; } v.flam = nit;
  if (inp) {
    if (nit) f += T.acc * 1.5 * dt;
    if (inp.up) f += (f < -0.5 ? T.brake : T.acc * (T.prog ? 1 - 0.6 * Math.max(0, f) / T.max : 1)) * dt; // vélo : démarre fort, plafonne en douceur
    if (inp.down) f -= (f > 0.5 ? T.brake : T.acc * 0.5) * dt;
    const a0 = v.a;
    v.a += inp.steer * T.turn * dt * clamp(f / 5, -1, 1) * (inp.hand ? 1.5 : 1);
    if (!fits(v, v.x, v.y, v.a) && !(v.w < 1 && decale(v))) v.a = a0;
  }
  const rough = v.type !== 'boat' && !(cell(v.x, v.y) & ROAD) ? (v.type === 'bike' ? 0.1 : 0.7) * (T.terrain ?? 1) : 0;
  f *= Math.max(0, 1 - (T.drag + rough + (inp && inp.hand ? 1.2 : 0)) * dt);
  f = clamp(f, -T.max * 0.35, nit ? T.max * 1.35 : Math.max(T.max, f0 - 14 * dt)); // fin de nitro : la vitesse retombe en douceur
  s *= Math.max(0, 1 - T.grip * (inp && inp.hand ? 0.12 : 1) * dt);
  v.vx = hx * f - hy * s; v.vy = hy * f + hx * s;
  move(v, dt);
}
function ahead(v, ox, oy, range, half) {
  const rx = ox - v.x, ry = oy - v.y, c = Math.cos(v.a), s = Math.sin(v.a), al = rx * c + ry * s;
  return al > 0 && al < range && Math.abs(-rx * s + ry * c) < half;
}
function renverse(v) { // une voiture bloquée force le passage : on tombe, on se relève (pas en mode enfant)
  const b = player.inV; if (opts.enfant || player.down > 0 || b && !leger(b)) return;
  if (b) { b.vx = v.vx * 0.5; b.vy = v.vy * 0.5; player.inV = null; }
  const c = Math.cos(v.a), s = Math.sin(v.a), k = -(player.x - v.x) * s + (player.y - v.y) * c >= 0 ? 1 : -1; // projeté sur le côté, hors de ses roues
  player.down = 2.2; player.dx = c * 3 - s * 6 * k; player.dy = s * 3 + c * 6 * k; player.spin = 8 * k;
  player.say = pick(['Aïe !', 'Non mais ça va pas ?!', 'Chauffard !', 'Mes lunettes !']); player.sayT = 2.5; shake = Math.max(shake, 0.6); sound.crash(6);
}
let aiNo = 0;
function aiStep(v, dt) {
  const ai = v.ai;
  if (ai.wait > 0) { ai.wait -= dt; drive(v, dt, null); ai.sp = 0; return; }
  if (ai.ka !== ai.a || ai.kb !== ai.b) { ai.ka = ai.a; ai.kb = ai.b; [ai.tx, ai.ty] = lanePoint(ai.a, ai.b, laneOff(v, edgeRoad.get(ai.a + ',' + ai.b))); } // point visé : recalculé au changement de tronçon seulement
  const tx = ai.tx, ty = ai.ty;
  if (Math.hypot(tx - v.x, ty - v.y) < (v.type === 'bus' ? 5 : 3)) {
    const R = v.line && v.line.route;
    if (R && ++ai.i >= R.length - 1) { ai.i = 0; if (R[R.length - 1] !== R[0]) return placeAI(v, null, true); }
    const c = R ? R[ai.i + 1] : nextNode(carAdj, ai.a, ai.b);
    if (v.line && (ai.stop -= 1) <= 0 && M.stops.some(s => Math.hypot(s.x - v.x, s.y - v.y) < 14)) { ai.wait = 3; ai.stop = 6; }
    if (c === null) { // bout de rue : demi-tour si on peut, sinon elle repart ailleurs, hors de vue (avant : elle se garait là, et les culs-de-sac à sens unique, comme la ruelle de l'Ancienne-Monneresse, s'empilaient)
      if ((carAdj.get(ai.b) || []).includes(ai.a)) { [ai.a, ai.b] = [ai.b, ai.a]; return; }
      if (!v.line && placeAI(v, player)) return;
      v.ai = null; v.vx = v.vy = 0; const w = newVehicle(v.type === 'bike' ? 'bike' : 'car', 0, 0, 0); if (placeAI(w, player)) vehicles.push(w); return;
    }
    ai.a = ai.b; ai.b = c; return;
  }
  const da = angDiff(v.a, Math.atan2(ty - v.y, tx - v.x)), a0 = v.a;
  v.a += clamp(da, -2.4 * dt, 2.4 * dt);
  let want = TYPES[v.type].cruise * (Math.abs(da) > 0.5 ? 0.4 : 1);
  const range = v.l / 2 + 5 + ai.sp * 0.7;
  let blocked = false, moi = false; // moi : c'est le joueur qui bouche la rue
  if (ai.force > 0) { ai.force -= dt; want = Math.min(want, player.inV && !leger(player.inV) ? 2 : 5); } // elle passe quand même ; un gros véhicule est poussé doucement
  if (ai.ghost > 0) ai.ghost -= dt;
  else {
    for (const o of proches(v.x, v.y)) {
      if (o === v || o.type === 'boat' || Math.abs(o.x - v.x) > range + 8 || Math.abs(o.y - v.y) > range + 8) continue; // trop loin
      const frole = o !== player.inV && (o.ai ? Math.abs(angDiff(v.a, o.a)) > 2.5 : !o.vx && !o.vy); // garée ou en sens inverse : on la frôle, on ne s'arrête que si elle est vraiment sur la voie
      if (ahead(v, o.x, o.y, range + o.l / 2, frole ? (v.w + o.w) / 2 + 0.1 : 2 + o.w / 2)) {
        if (o.ai && (o.ai.no ||= ++aiNo) > (ai.no ||= ++aiNo) && ahead(o, v.x, v.y, range + v.l / 2, 2 + v.w / 2)) continue; // elles se bloquent l'une l'autre : une seule cède
        blocked = true; moi = o === player.inV; break; }
    }
    if (!blocked && !player.inV && !(player.down > 0) && ahead(v, player.x, player.y, range, 2)) blocked = moi = true;
    if (!blocked) for (const p of peds) if (!p.down && Math.abs(p.x - v.x) < range && Math.abs(p.y - v.y) < range && ahead(v, p.x, p.y, range, v.w / 2 + 0.4)) { blocked = true; break; }
  }
  if (!blocked) ai.stuck = ai.tut = 0;
  else { want = 0; ai.stuck += dt;
    if (moi && !ex.on && !mission?.match) { // tut-tut au bout de 2,5 s, encore à 4,5 s, puis elle fonce
      if (player.inV && Math.hypot(player.inV.vx, player.inV.vy) > 1.5) ai.stuck = ai.tut = 0; // on roule devant elle : elle suit
      else if (ai.stuck > 2.5 + 2 * (ai.tut || 0) && (ai.tut || 0) < 2) { ai.tut = (ai.tut || 0) + 1; sound.tut(v.type === 'bike'); v.tutT = 0.9; }
      else if (ai.stuck > 6) { ai.ghost = ai.force = 4; ai.stuck = ai.tut = 0; }
    } else if (ai.stuck > 2) { ai.ghost = 2.5; ai.stuck = 0; } }
  if (v.tutT > 0) v.tutT -= dt;
  ai.sp += clamp(want - ai.sp, -14 * dt, 4 * dt);
  v.vx = Math.cos(v.a) * ai.sp; v.vy = Math.sin(v.a) * ai.sp;
  const nx = v.x + v.vx * dt, ny = v.y + v.vy * dt;
  for (const o of proches(v.x, v.y)) { // dernier garde-fou : jamais l'une sur l'autre, même en se faufilant ; s'éloigner reste permis
    if (o === v || o.type === 'boat' || !o.sous !== !v.sous || o === player.inV && ai.force > 0 || !touche(v, o, -0.05, nx, ny)) continue;
    if (touche(v, o, -0.05, v.x, v.y, a0) && Math.hypot(o.x - nx, o.y - ny) > Math.hypot(o.x - v.x, o.y - v.y)) continue;
    v.a = a0; v.vx = v.vy = ai.sp = 0; ai.coince = (ai.coince || 0) + dt;
    const vue = Math.min(Math.hypot(v.x - player.x, v.y - player.y), Math.hypot(v.x - cam.x, v.y - cam.y)) < 60;
    if (ai.coince > (vue ? 10 : 2) && o !== player.inV) { ai.coince = 0; placeAI(v, v.line ? null : player); } // bloquée pour de bon : elle repart ailleurs ; ponytail: sous nos yeux elle disparaît au bout de 10 s, une vraie marche arrière si ça se voit trop
    return; }
  if (ai.sp > 1) ai.coince = 0;
  v.x = nx; v.y = ny;
}
// collisions entre véhicules : chaque véhicule = une rangée de cercles
function circles(v) {
  const n = Math.max(1, Math.round(v.l / v.w)), c = Math.cos(v.a), s = Math.sin(v.a), out = [];
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (v.l - v.w); out.push([v.x + c * t, v.y + s * t]); }
  return out;
}
let vehN = 0;
function collideVehicles() { // chaque véhicule qui roule contre ses voisins de la grille (garés compris), chaque paire une fois
  const roule = o => o.ai || o.vx || o.vy;
  for (const a of vehicles) { if (!roule(a)) continue; a.id ||= ++vehN;
  for (const b of proches(a.x, a.y)) { // pas de copie : rien dans cette boucle ne rappelle proches()
    if (b === a || roule(b) && (b.id ||= ++vehN) < a.id) continue;
    if (a !== player.inV && b !== player.inV && (a.ai?.ghost > 0 || b.ai?.ghost > 0 || a.ai && b.ai && Math.abs(angDiff(a.a, b.a)) > 2.5)) continue; // elles se faufilent
    if ((a.type === 'boat') !== (b.type === 'boat') || !a.sous !== !b.sous || Math.hypot(a.x - b.x, a.y - b.y) > (a.l + b.l) / 2 + 1) continue;
    const ra = a.w / 2, rb = b.w / 2;
    let best = null;
    for (const p of circles(a)) for (const q of circles(b)) {
      const dx = p[0] - q[0], dy = p[1] - q[1], d = Math.hypot(dx, dy), pen = ra + rb - d;
      if (pen > 0 && (!best || pen > best.pen)) best = { pen, nx: d ? dx / d : 1, ny: d ? dy / d : 0 };
    }
    if (!best) continue;
    if (player.inV && (a === player.inV && b.ai?.force > 0 || b === player.inV && a.ai?.force > 0) && leger(player.inV)) { renverse(a === player.inV ? b : a); continue; }
    const ma = a.l * a.w, mb = b.l * b.w, { pen, nx, ny } = best;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel < 0) {
      const jmp = -1.3 * rel / (1 / ma + 1 / mb);
      a.vx += nx * jmp / ma; a.vy += ny * jmp / ma; b.vx -= nx * jmp / mb; b.vy -= ny * jmp / mb;
      for (const o of [a, b]) if (o.ai && -rel > 2) { o.ai.wait = 0.8; }
      if (a === player.inV || b === player.inV) hit(player.inV, -rel);
    }
    const ka = mb / (ma + mb), kb = ma / (ma + mb);
    if (fits(a, a.x + nx * pen * ka, a.y + ny * pen * ka, a.a)) { a.x += nx * pen * ka; a.y += ny * pen * ka; }
    if (fits(b, b.x - nx * pen * kb, b.y - ny * pen * kb, b.a)) { b.x -= nx * pen * kb; b.y -= ny * pen * kb; }
  }
}}

function pedStep(p, dt) {
  if (p.sayT > 0) p.sayT -= dt;
  if (p.hail && !p.down) {
    p.a = Math.atan2(player.y - p.y, player.x - p.x);
    const dP = Math.hypot(player.x - p.x, player.y - p.y);
    if (p.pong) { if (p.sayT <= 0 && !mission?.match && dP < 25 && !(p.table.cool > performance.now())) say(p, pick(['Psst, viens par ici !', 'Psst… une petite partie ?', 'Hé, toi ! Ping-pong ?', 'T\'as peur de perdre ?', 'Viens, j\'ai deux raquettes !']), 2.5), p.sayT += 5; }
    else if (p.sayT <= 0 && dP < 70) say(p, pick(['Taxi !', 'Taxiii !', 'Hé, taxi !']), 1.6), p.sayT += 1.5;
    return;
  }
  if (p.fixed && !p.down) {
    p.a = Math.atan2(player.y - p.y, player.x - p.x);
    [p.x, p.y] = p.home; // toujours à sa place devant la boutique
    const near = Math.hypot(player.x - p.x, player.y - p.y) < 10;
    if (near && !p.near) say(p, pick(p.mots || ['Salut, salut !', 'Bonjour, bonjour !', 'Salut, salut ! Bonjour, bonjour !']), 2.2); // à chaque passage
    p.near = near;
    return;
  }
  if (p.down > 0) {
    if (p.fixed) { p.down = 0; return; }
    p.down -= dt; p.spin *= 1 - 3 * dt; p.a += p.spin * dt;
    const nx = p.x + p.dx * dt, ny = p.y + p.dy * dt;
    if (walkable(nx, ny)) { p.x = nx; p.y = ny; } else { p.dx = p.dy = 0; }
    p.dx *= 1 - 4 * dt; p.dy *= 1 - 4 * dt;
    return;
  }
  // une voiture fonce dessus ? on saute de côté
  for (const v of proches(p.x, p.y)) {
    if (!v.vx && !v.vy) continue; // garée
    const sp = Math.hypot(v.vx, v.vy);
    if (v.type === 'boat' || sp < 3 || !v.sous !== !p.sous) continue; // l'un dans le souterrain, l'autre dessus
    const d = Math.hypot(p.x - v.x, p.y - v.y);
    if (d < v.l / 2 + 0.6 && sp > 2.5 && opts.enfant) { const side = (-(p.x - v.x) * v.vy + (p.y - v.y) * v.vx) > 0 ? 1 : -1; p.dx = -v.vy / sp * 6 * side; p.dy = v.vx / sp * 6 * side; p.dodge = 0.45; continue; } // mode enfant : il saute de côté, personne ne tombe
    if (d < v.l / 2 + 0.6 && sp > 2.5) { // touché : il tombe, rien de grave
      p.down = 2.5; p.dx = v.vx * 0.6; p.dy = v.vy * 0.6; p.spin = rnd(-10, 10);
      say(p, pick(['Aïe !', 'Ouille !', 'Chauffard !', 'Hé ho !']));
      if (v === player.inV) { const a = MODE === 'balade' ? 0 : RV.amende ?? 20; money = Math.max(0, money - a); banner(a ? `Piéton bousculé : amende de ${a} CHF` : 'Piéton bousculé : la Police Riviera ferme les yeux… pour cette fois', 'Police Riviera'); sound.crash(6); sound.aie(); }
      return;
    }
    if (p.dodge <= 0 && d < 14 && ahead({ x: v.x, y: v.y, a: Math.atan2(v.vy, v.vx) }, p.x, p.y, 3 + sp * 0.8, 2.4) && Math.random() < dt * 8) {
      const side = (-(p.x - v.x) * v.vy + (p.y - v.y) * v.vx) > 0 ? 1 : -1, l = sp;
      p.dx = -v.vy / l * 5 * side; p.dy = v.vx / l * 5 * side; p.dodge = 0.45;
      if (Math.random() < 0.3) say(p, pick(['!', 'Attention !', 'Waouh !']));
    }
  }
  if (p.dodge > 0) {
    p.dodge -= dt;
    const nx = p.x + p.dx * dt, ny = p.y + p.dy * dt;
    if (walkable(nx, ny)) { p.x = nx; p.y = ny; p.a = Math.atan2(p.dy, p.dx); }
    return;
  }
  if (p.flane) { // foule : on va vers un point de la zone, on s'arrête un moment, on repart
    if (p.pause > 0) { p.pause -= dt; p.sp = 0; return; }
    const dx = p.goal[0] - p.x, dy = p.goal[1] - p.y, d = Math.hypot(dx, dy);
    if (d < 0.5) { p.pause = rnd(2, 9); p.goal = pointFoule(p.flane) || p.goal; p.a += rnd(-1, 1); return; }
    p.sp = p.sp0; p.a = Math.atan2(dy, dx);
    const nx = p.x + dx / d * p.sp * dt, ny = p.y + dy / d * p.sp * dt;
    if (walkable(nx, ny)) { p.x = nx; p.y = ny; } else p.goal = pointFoule(p.flane) || p.goal;
    return;
  }
  if (p.from === null) { // conducteur éjecté : il retrouve un trottoir
    let best = null, bd = Infinity;
    for (const [a, b] of footEdges) { const [x, y] = xy(b), d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; best = [a, b]; } }
    p.from = best[0]; p.to = best[1];
  }
  if (p.kf !== p.from || p.kt !== p.to) { p.kf = p.from; p.kt = p.to; const q = trottoir(p, p.from, p.to); p.fin = q[1]; [p.tx, p.ty] = q[0]; } // d'abord le début du trottoir (la traversée, s'il y en a une, est courte), puis son bout
  const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
  if (d < 0.8) {
    if (p.fin) { [p.tx, p.ty] = p.fin; p.fin = null; return; }
    const n = suiteTrottoir(p);
    if (n === null) { if (!placePed(p, player)) p.from = null; return; }
    p.from = p.to; p.to = n; return;
  }
  p.a = Math.atan2(dy, dx);
  const nx = p.x + dx / d * p.sp * dt, ny = p.y + dy / d * p.sp * dt;
  if (walkable(nx, ny) || !walkable(p.x, p.y)) { p.x = nx; p.y = ny; } else placePed(p, player);
}

let shake = 0, streetName = '', streetT = 0;
function currentStreet(px = player.x, py = player.y) {
  let best = '', bd = 9;
  for (const r of M.roads) if (r.n) for (let i = 1; i < r.p.length; i++) {
    const [ax, ay] = xy(r.p[i - 1]), [bx, by] = xy(r.p[i]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1), d = Math.hypot(ax + dx * t - px, ay + dy * t - py);
    if (d < bd) { bd = d; best = r.n; }
  }
  return best;
}

// grille de 32 m : chaque véhicule ne regarde que ses voisins (1 600 véhicules × 80 voitures et 150 piétons, c'était le gros du calcul)
const GC = 32, grille = new Map(), pres = [];
function remplirGrille() { for (const a of grille.values()) a.length = 0; for (const o of vehicles) { const k = Math.floor(o.x / GC) * 4096 + Math.floor(o.y / GC); let a = grille.get(k); if (!a) grille.set(k, a = []); a.push(o); } }
function proches(x, y) { // tableau partagé : ne pas imbriquer deux boucles sur proches()
  pres.length = 0; const cx = Math.floor(x / GC), cy = Math.floor(y / GC);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = grille.get((cx + i) * 4096 + cy + j); if (a) for (const o of a) pres.push(o); }
  return pres;
}
function update(dt) {
  remplirGrille();
  if (ex.on) { // la caméra se promène, le joueur ne bouge plus
    const k = (down('ShiftLeft', 'ShiftRight') ? 900 : 350) / ex.z * dt;
    ex.x = clamp(ex.x + ((down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0)) * k, 0, GW);
    ex.y = clamp(ex.y + ((down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0)) * k, 0, GH);
  }
  if (showMap && !showHelp) carteBouge(((down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0)) * 700 * dt, ((down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0)) * 700 * dt); // carte ouverte : les flèches la déplacent, pas nous
  const v = player.inV, ctl = !ex.on && !showMap, steer = ctl ? (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) : 0;
  for (const o of vehicles) {
    if (o === v) drive(o, dt, !ctl ? null : stick && stick.m > 0.25 ? stickDrive(o) : { up: down('KeyW', 'ArrowUp'), down: down('KeyS', 'ArrowDown'), steer, hand: down('Space') });
    else if (o.suivi) { o.x += o.vx * dt; o.y += o.vy * dt; } // multijoueur : position envoyée par l'hôte
    else if (o.ai) aiStep(o, dt);
    else if (o.vx || o.vy) drive(o, dt, null);
  }
  // les voitures qui sortent de la carte réapparaissent ailleurs
  for (const o of vehicles) if (o.ai && !o.suivi && !o.line && (o.x < -30 || o.y < -30 || o.x > GW + 30 || o.y > GH + 30)) placeAI(o, player);
  if ((crowdT -= dt) <= 0) { crowdT = 0.5; // trafic et passant·es trop loin : ils reviennent autour du joueur
    const ici = [player, ...(typeof JOUEURS !== 'undefined' ? JOUEURS.values() : [])]; // en ligne : le trafic reste autour de tout le monde
    for (const o of vehicles) if (o.ai && !o.suivi && !o.line && o !== player.inV && ici.every(j => Math.hypot(o.x - j.x, o.y - j.y) > 260)) { const j = pick(ici); placeAI(o, j); }
    for (const p of peds) if (!p.fixed && !p.hail && !p.flane && Math.hypot(p.x - player.x, p.y - player.y) > 280) placePed(p, player); }
  collideVehicles();
  garageCheck(v);
  if (player.inV) { player.x = player.inV.x; player.y = player.inV.y; }
  else if (player.down > 0) {
    player.down -= dt; player.spin *= 1 - 3 * dt; player.a += player.spin * dt;
    const nx = player.x + player.dx * dt, ny = player.y + player.dy * dt; if (walkable(nx, ny)) { player.x = nx; player.y = ny; } else player.dx = player.dy = 0;
    player.dx *= 1 - 4 * dt; player.dy *= 1 - 4 * dt;
  } else {
    const st = ctl && stick && stick.m > 0.2, [mx, my] = versMonde(st ? stick.x : steer, st ? stick.y : ctl ? (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0) : 0);
    if (mx || my) {
      const sp = (down('ShiftLeft', 'ShiftRight') ? 7 : 4) * (player.tonus > 0 ? 1.4 : 1) * (cell(player.x, player.y) & GUE ? 0.5 : 1), l = Math.hypot(mx, my); // dans la rivière : on avance à moitié
      player.a = Math.atan2(my, mx);
      const nx = player.x + mx / l * sp * dt, ny = player.y + my / l * sp * dt;
      const pas = (x, y) => walkable(x, y) && (!player.sous || underTunnel(x, y) || presBouche(x, y)); // sous terre : sortie par les bouches seulement
      if (pas(nx, player.y)) player.x = nx;
      if (pas(player.x, ny)) player.y = ny;
      const st = player.step || 0; player.step = st + dt * sp;
      if (opts.pas && Math.floor(player.step / 1.4) !== Math.floor(st / 1.4)) sound.step(); // un pas tous les 1,4 m
    }
    for (const o of proches(player.x, player.y)) if (Math.abs(o.x - player.x) < 8 && Math.abs(o.y - player.y) < 8 && !o.sous === !player.sous) for (const [cx, cy] of circles(o)) { // on ne traverse pas les voitures
      const dx = player.x - cx, dy = player.y - cy, d = Math.hypot(dx, dy), m = o.w / 2 + 0.35;
      if (d < m + 0.3 && o.ai?.force > 0 && o.type !== 'bike') { renverse(o); break; }
      if (d < m && d > 0 && walkable(cx + dx / d * m, cy + dy / d * m)) { player.x = cx + dx / d * m; player.y = cy + dy / d * m; }
    }
  }
  for (const p of peds) pedStep(p, dt);
  for (const o of OISEAUX) if (Math.abs(o.x - player.x) < 200 && Math.abs(o.y - player.y) < 200) oiseauStep(o, dt);
  terrasseStep(dt);
  pongNear();
  if (opts.bulles && (newsT -= dt) <= 0) { // de temps en temps, un passant commente l'actualité
    newsT = rnd(14, 26);
    const near = peds.filter(p => !p.fixed && !p.down && p.sayT <= 0 && Math.hypot(p.x - player.x, p.y - player.y) < 30);
    if (near.length) { const l = newsLine(); say(pick(near), l, 3 + l.length / 20); }
  }
  stepMission(dt); if (typeof jeuxStep === 'function') jeuxStep(dt); // jeux à plusieurs (jeux.js)
  const sp = v ? Math.hypot(v.vx, v.vy) : 0;
  sound.engine(!!v && !leger(v), sp, v?.type); // radio.step(dt) : radio mise de côté (retours du 22/12)
  if ((streetT -= dt) <= 0) { streetName = currentStreet(); streetT = 0.4; }
  if (player.sayT > 0) player.sayT -= dt;
  if (player.tonus > 0) player.tonus -= dt; // en-cas (boutique.js)
  if (v?.type === 'skate') { if (v.spin > 0) v.spin -= dt; // skatepark du quai de la Veveyse : une figure toutes les 2 s en roulant, plus payée dans le bowl
    const [bx, by] = skP(355, 468), sk = Math.hypot(v.vx, v.vy);
    if (Math.hypot(v.x - SKATE.x, v.y - SKATE.y) < SKATE.r && sk > 3 && (v.figT = (v.figT || 0) + dt) > 2) {
      const bowl = Math.hypot(v.x - bx, v.y - by) < 4, [nom, g] = pick(bowl ? [['Frontside air', 12], ['Rock to fakie', 10], ['Carve dans le bowl', 8], ['Axle stall', 9]] : [['Ollie', 3], ['Kickflip', 6], ['Pop shove-it', 5], ['Heelflip', 6], ['Boardslide sur le rail', 8], ['Manual', 4], ['360 flip', 10]]);
      v.figT = 0; v.spin = 0.6; money += g; player.say = `${nom} ! +${g} CHF`; player.sayT = 1.8; sound.win(); } }
  for (const n of notifs) { n.T -= dt; n.age += dt; } while (notifs.length && notifs.at(-1).T <= 0) notifs.pop(); shake *= 1 - 5 * dt;
  if (opts.nuit) dayT += dt;
}

