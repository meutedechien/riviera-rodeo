'use strict';
// Riviera Rodéo — paquet cadeau, foule, Soirée Léon. Chargé en dernier, il complète le jeu sans que les autres fichiers le connaissent. Le choix des véhicules (panneau) n'existe que dans la version maison : absent si window.PUBLIC.
{
  const OR = '#e2b13c', OR_HAUT = '#f6cf5e', ARGENT = '#dfe4ea';
  TYPES.cadeau = { l: 4.6, w: 0.7, acc: 10, brake: 22, max: 24, drag: 0.4, turn: 3, grip: 8, cruise: 5, nom: 'le paquet cadeau', hud: 'Cadeau' };
  TYPES.charrette = { l: 3.6, w: 0.8, acc: 6, brake: 18, max: 8, drag: 0.5, turn: 2.6, grip: 8, cruise: 4, nom: 'l\'Animambule', hud: 'Animambule' }; // charrette jaune de l'animation jeunesse, tirée par une personne
  { const s = nearest(858, 2100, (x, y) => walkable(x, y) && !(cell(x, y) & ROAD), 15); if (s) vehicles.push(newVehicle('charrette', s[0], s[1], 0.4, '#f2c12e')); } // garée dans la cour derrière la rue du Conseil 6 (animation jeunesse) ; devant, la ruelle est sous les toits
  // [icône, nom, type, modèle de voiture]
  const CHOIX = [['🎁', 'Paquet cadeau', 'cadeau'], ['🚲', 'Vélo', 'bike'], ['📦', 'Vélo cargo', 'bike', 'cargo'], ['🚗', 'Berline', 'car', 'berline'], ['🏎', 'Sport', 'car', 'sport'], ['🌞', 'Cabriolet', 'car', 'cabrio'], ['🚙', 'Compacte', 'car', 'compacte'], ['🚕', 'Taxi', 'car', 'taxi'], ['🚐', 'Camionnette', 'van'], ['🚚', 'Camion', 'truck'], ['🚌', 'Bus', 'bus']];
  const P3 = (x, y, z) => { const H = Math.max(innerHeight / cam.z * 0.8, 80), k = H / (H - z); return [cam.x + (x - cam.x) * k, cam.y + (y - cam.y) * k]; }; // même perspective que les immeubles

  function choisir([, , type, m]) {
    const old = player.inV, v = Object.assign(newVehicle(type, 0, 0, 0), { perso: true, m }); if (m === 'cargo') enCargo(v);
    const a0 = old ? old.a : player.a, libre = (X, Y) => !vehicles.some(o => o !== old && !o.perso && Math.hypot(o.x - X, o.y - Y) < (o.l + v.l) / 2)
      && [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].some(d => fits(v, X, Y, a0 + d) && (v.a = a0 + d, true));
    const s = nearest(player.x, player.y, (X, Y) => onRoad(X, Y) && libre(X, Y), 40) || nearest(player.x, player.y, libre, 40);
    if (!s) return banner('Pas assez de place ici : avance un peu et recommence.');
    for (let i = vehicles.length; i--;) if (vehicles[i].perso || vehicles[i] === old) vehicles.splice(i, 1); // un seul véhicule perso à la fois
    if (mission?.match) mission = mission.prev || null;
    [v.x, v.y] = s; vehicles.push(v); player.inV = v; player.x = v.x; player.y = v.y; ex.on = false; sound.pickup();
  }

  // ---------- panneau ----------
  let div = null;
  const fermer = () => { div?.remove(); div = null; if (paused === 'leon') paused = false; };
  function panneau() {
    if (div) return fermer();
    showHelp = false; started = true; page = 0;
    div = document.createElement('div'); document.body.appendChild(div);
    div.style.cssText = 'position:fixed;left:12px;top:108px;max-height:calc(100% - 134px);overflow:auto;width:min(300px,80vw);box-sizing:border-box;background:rgba(18,20,26,.94);color:#eee;font:14px system-ui;border:1px solid #555;border-radius:12px;padding:12px;z-index:7;user-select:none;-webkit-user-select:none';
    div.addEventListener('pointerdown', e => e.stopPropagation());
    const puce = (attr, txt, on) => `<span data-${attr} style="display:inline-block;padding:7px 10px;margin:3px;border-radius:14px;cursor:pointer;background:${on ? '#ffd23a' : '#333'};color:${on ? '#111' : '#eee'}">${txt}</span>`;
    const rond = (attr, c, on) => `<span data-${attr}="${c}" style="display:inline-block;width:26px;height:26px;margin:3px;border-radius:50%;cursor:pointer;background:${c};border:3px solid ${on ? '#ffd23a' : '#0000'}"></span>`;
    const draw = () => { const v = player.inV, k = v && (v.type === 'bike' ? 'bike' : /^(car|van)$/.test(v.type) ? 'car' : null);
      div.innerHTML = `<div style="display:flex;font-weight:bold;color:#ffd23a;font-size:16px;margin-bottom:6px"><span style="flex:1">🎁 Mes véhicules</span><span data-x style="cursor:pointer;padding:0 6px">✕</span></div>
        ${CHOIX.map((c, i) => puce(`v="${i}"`, c[0] + ' ' + c[1], v?.type === c[2] && (v.m || '') === (c[3] || ''))).join('')}
        ${k ? `<div style="margin-top:8px">Couleur</div>${PAINT.map(c => rond('c', c, c === v.color)).join('')}<div style="margin-top:8px">${k === 'car' ? 'Motif' : 'Accessoire'}</div>${MOTIFS[k].map(([m, n]) => puce(`m="${m}"`, n, (v.motif || '') === m)).join('')}${v.motif ? `<div>${PAINT.map(c => rond('mc', c, c === v.motifCol)).join('')}</div>` : ''}` : ''}
        <div style="margin-top:10px;border-top:1px solid #444;padding-top:8px"><div>Qui court derrière ?</div>${[[0, 'Personne'], [20, '🏃 Petite foule (20)'], [40, '🏃 Moyenne (40)'], [80, '🏃🏃 Grande (80)']].map(([n, t]) => puce(`f="${n}"`, t, nbFoule() === n)).join('')}</div>`; };
    div.onclick = e => { const t = e.target.closest('[data-v],[data-c],[data-m],[data-mc],[data-f],[data-x]'), v = player.inV; if (!t) return; const d = t.dataset;
      if (d.x != null) return fermer();
      if (d.v) choisir(CHOIX[d.v]); else if (d.f != null) { if (leon) nLeon = +d.f; else nCortege = +d.f; }
      else if (v) { if (d.c) v.color = d.c; if (d.mc) v.motifCol = d.mc; if (d.m != null) { v.motif = d.m || null; v.motifCol ||= '#f0f0ec'; } }
      draw(); };
    draw();
  }
  // ---------- simulateur de Soirée Léon : le paquet cadeau, la foule, la nuit, et pas de courses ----------
  let leon = null; // le paquet cadeau de la soirée ; elle se termine quand on change de véhicule
  const ecran = { paroles: 1, bulles: false, gros: 1, zoom: 1, auto: 0, trafic: true }; // réglages de la soirée : commentaires du cortège (0 à 2), des passants, taille des bulles, vue, pilote (0 clavier, 1 balade, 2 boucle des trois lieux), circulation
  const moment = () => { nuitFixe = nuitLeon; dayT = nuitLeon ? 300 : 0; };
  let nuitLeon = true, nLeon = 40, nCortege = 0; // deux foules séparées, jamais enregistrées : hors soirée, personne derrière tant qu'on ne le demande pas (touche V)
  const finLeon = () => { leon = epure = null; trafic(); dayT = 0; nuitFixe = null; sac = []; for (const f of foule) f.sayT = 0; };
  const LIEUX = [['🎭 Le Reflet', 'Théâtre Le Reflet'], ['🍺 Le Bout du Monde', 'Le Bout du Monde'], ['🎸 Le Rocking Chair', 'Rocking Chair']];
  function soiree() { // réglages : au départ, puis à chaque pause (P) ; le jeu attend derrière
    fermer(); showHelp = showMap = false; started = true; page = 0; paused = 'leon'; nLeon ||= 40;
    const d = div = document.createElement('div'); document.body.appendChild(d);
    d.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,94vw);max-height:96vh;overflow:auto;box-sizing:border-box;background:rgba(18,20,26,.96);color:#eee;font:15px system-ui;border:1px solid #555;border-radius:14px;padding:16px 18px;z-index:7;text-align:center;user-select:none;-webkit-user-select:none';
    d.addEventListener('pointerdown', e => e.stopPropagation());
    const b = (attr, t, on, st) => `<button data-${attr} style="font:inherit;padding:9px 12px;margin:3px;border:0;border-radius:10px;cursor:pointer;background:${on ? '#ffd23a' : '#333'};color:${on ? '#111' : '#eee'};${st || ''}">${t}</button>`, titre = t => `<div style="margin:12px 0 4px">${t}</div>`;
    const ligne = (t, attr, v, l) => `<div style="display:flex;align-items:center;margin:5px 0;text-align:left"><span style="flex:1">${t}</span><span style="text-align:right">${l.map(([k, n]) => b(`${attr}="${k}"`, n, v === k)).join('')}</span></div>`;
    const draw = () => { const haut = d.scrollTop; d.innerHTML = `<div style="text-align:left">${b('x', '← Jeu normal')}</div><div style="font:italic 900 22px system-ui;color:#ffd23a;margin-top:6px">🎉 Simulateur de Soirée Léon</div>
      ${leon ? b('go', '▶ Reprendre la soirée (P)', true, 'display:block;width:100%;margin:12px 0 0;font-weight:bold') : ''}
      <div style="height:8px"></div>${ligne('Moment', 'j', +nuitLeon, [[0, '☀️ Jour'], [1, '🌙 Nuit']])}
      ${ligne('Cortège', 'n', nLeon, [[20, 'Petit'], [40, 'Moyen'], [80, 'Grand']])}
      ${ligne('Commentaires du cortège', 'paroles', ecran.paroles, [[0, 'Aucun'], [1, 'Un peu'], [2, 'Beaucoup']])}
      ${ligne('Commentaires des passants', 'bulles', +ecran.bulles, [[0, 'Non'], [1, 'Oui']])}
      ${ligne('Taille des bulles', 'gros', ecran.gros, [[1, 'Normale'], [1.5, 'Grande'], [2.2, 'Géante']])}
      ${ligne('Conduite', 'auto', ecran.auto, [[0, 'Au clavier'], [1, '🤖 Balade']])}
      ${ligne('', 'auto', ecran.auto, [[2, '🔁 Boucle Reflet → Bout du Monde → RKC']])}
      ${ligne('Circulation', 'trafic', +ecran.trafic, [[0, 'Rues vides'], [1, '🚗 Normale']])}
      ${ligne('Vue', 'zoom', ecran.zoom, [[1.5, 'Proche'], [1, 'Normale'], [0.6, 'Large']])}
      <div style="margin-top:6px">${document.fullscreenEnabled ? b('f', '⛶ Plein écran', !!document.fullscreenElement) : ''}${b('s', '🔊 Son', opts.son)}</div>
      ${titre(leon ? 'On repart d’où ?' : 'Le cortège part d’où ?')}${LIEUX.map(([t], i) => b(`l="${i}"`, t, false, 'font-weight:bold')).join('')}`; d.scrollTop = haut; };
    d.onclick = async e => { const t = e.target.closest('button'); if (!t) return; const k = t.dataset;
      if (k.x != null) { if (leon) finLeon(); if (document.fullscreenElement) document.exitFullscreen(); return fermer(); }
      if (k.go != null) return lancer();
      if (k.l) return depart(LIEUX[k.l]);
      if (k.n) nLeon = +k.n; if (k.j) { nuitLeon = k.j === '1'; if (leon) moment(); } // la soirée en cours change aussitôt
      for (const q of ['paroles', 'zoom', 'gros', 'auto']) if (k[q]) ecran[q] = +k[q]; for (const q of ['bulles', 'trafic']) if (k[q]) ecran[q] = k[q] === '1'; if (k.auto) pilote = null;
      if (k.trafic && leon) trafic(); if (k.s != null) menuAct('son');
      if (k.f != null) await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
      if (div !== d) return; const a = [...t.attributes].find(a => a.name.startsWith('data-')); draw(); d.querySelector(a.value ? `[${a.name}="${a.value}"]` : `[${a.name}]`)?.focus(); };
    draw(); d.tabIndex = -1; d.style.outline = 'none'; d.focus(); // pas un bouton : l'appui sur Entrée du menu le validerait aussitôt
  }
  const lancer = () => { fermer(); bouge = performance.now(); document.getElementById('c').focus(); navigator.wakeLock?.request('screen').catch(() => {}); }; // l'écran ne s'éteint pas (https seulement)
  function depart([, nom]) {
    const p = places.find(p => p.n === nom); lancer(); sac = []; player.inV = null; [player.x, player.y] = p.auto; ex.on = false; choisir(CHOIX[0]); if (player.inV?.type !== 'cadeau') return;
    leon = player.inV; epure = ecran; mission = null; notifs.length = 0; cam.x = player.x; cam.y = player.y; moment(); trafic(); pilote = null;
  }
  let ranges = []; // véhicules en circulation mis de côté quand on veut des rues vides
  function trafic() {
    if (leon && !ecran.trafic) { for (let i = vehicles.length; i--;) if (vehicles[i].ai && vehicles[i] !== leon) ranges.push(...vehicles.splice(i, 1)); }
    else { for (const o of ranges) if (placeAI(o, player)) vehicles.push(o); ranges = []; }
  }
  // pilote automatique : la tournée des trois lieux, avec un détour au hasard entre deux ; une touche de conduite reprend la main, il repart dès qu'on la lâche
  let pilote = null;
  const noeud = (x, y) => { let b = null, bd = Infinity; for (const n of busNodes) { const [X, Y] = xy(n), d = Math.hypot(X - x, Y - y); if (d < bd && onMap(n)) { bd = d; b = n; } } return b; };
  function etape(P) { // allonge le trajet jusqu'au prochain but
    const R = P.route, ici = R.at(-1), [x, y] = xy(ici), boucle = ecran.auto === 2, p = places.find(p => p.n === LIEUX[(boucle ? P.n : P.n >> 1) % LIEUX.length][1]);
    const but = P.n++ % 2 && !boucle ? pick(busNodes.filter(n => onMap(n) && Math.hypot(xy(n)[0] - x, xy(n)[1] - y) < 400)) : noeud(...p.auto), s = but != null && shortest(ici, but, 6000);
    if (s && s[1].length > 1) R.push(...s[1].slice(1)); else if (!s || !boucle) R.push(nextNode(busAdj, R.at(-2), ici) ?? R.at(-2)); // pas de chemin : au hasard, ou demi-tour
  }
  const drive0 = drive; drive = (v, dt, inp) => {
    if (v !== leon || !ecran.auto || !inp) return drive0(v, dt, inp);
    if (inp.up || inp.down || inp.steer || inp.hand) { pilote = null; return drive0(v, dt, inp); }
    if (!pilote) { const L = LIEUX.map(([, n]) => places.find(p => p.n === n).auto), ici = L.map(([x, y]) => Math.hypot(x - v.x, y - v.y)), prochain = (ici.indexOf(Math.min(...ici)) + 1) % 3 * (ecran.auto === 2 ? 1 : 2); // le lieu qui suit le plus proche
      const b = noeud(v.x + Math.cos(v.a) * 12, v.y + Math.sin(v.a) * 12), d = n => Math.hypot(xy(n)[0] - v.x, xy(n)[1] - v.y), a = [...footAdj.get(b)].sort((p, q) => d(p) - d(q))[0];
      pilote = { n: prochain, route: [a, b], ai: { a, b, i: 0, sp: 0, wait: 0, stuck: 0, ghost: 0, stop: 1e9 } }; }
    while (pilote.route.length - pilote.ai.i < 5) etape(pilote);
    v.ai = pilote.ai; v.line = pilote; aiStep(v, dt); v.ai = v.line = null;
  };
  // pendant la soirée : P ouvre les réglages, et les touches qui casseraient le spectacle (descendre, carte, véhicules…) ne font rien
  const PERMIS = /^(Arrow.*|Key[WASDQNH]|Shift.*|Space|Escape)$/;
  addEventListener('keydown', e => {
    if (paused === 'leon') { if (['KeyP', 'Escape', 'KeyH'].includes(e.code)) (leon ? lancer : fermer)(); if (e.code !== 'KeyH') e.stopImmediatePropagation(); return; }
    if (!leon || showHelp) return;
    if (e.code === 'KeyP') { e.stopImmediatePropagation(); if (!e.repeat) soiree(); }
    else if (player.inV === leon && !ex.on && !PERMIS.test(e.code)) e.stopImmediatePropagation();
  }, true);
  const stepMission0 = stepMission; stepMission = dt => { if (leon && (!vehicles.includes(leon) || player.inV && player.inV !== leon)) finLeon(); if (!leon || mission) return stepMission0(dt); moment(); };
  ACCUEIL.splice(2, 0, { id: 'leon', t: () => '🎉 Simulateur de Soirée Léon' }, ...(window.PUBLIC ? [] : [{ id: 'perso', t: () => '🎁 Mes véhicules (touche V)' }]));
  const menuAct0 = menuAct; menuAct = id => id === 'perso' ? panneau() : id === 'leon' ? soiree() : menuAct0(id);
  addEventListener('keydown', e => { if (e.code === 'KeyV' && !window.PUBLIC && !e.repeat && !showHelp) panneau(); else if (e.code === 'Escape') fermer(); });

  // ---------- la foule : 20 ou 80 petits bonhommes qui suivent la trace du véhicule ----------
  const nbFoule = () => leon ? nLeon : window.PUBLIC ? 0 : nCortege;
  // phrases de partout, puis celles de la soirée (boire, manger, cadeau), puis celles de la manif
  const COMMUN = ['C\'est encore loin ?', 'J\'ai préféré le cortège des années d\'avant.', 'On peut faire une pause ? Je dois fermer mes lacets.', 'J\'ai un point de côté.', 'On est déjà passés ici, non ?', 'Qui a le plan ?', 'J\'aurais dû mettre des baskets.', 'Poussez pas derrière !', 'Moins vite devant !', 'J\'ai perdu ma cousine.', 'Quelqu\'un a vu mon bonnet ?', 'Moi, je suis juste sorti acheter du pain.', 'Attendez, je fais une photo !', 'Et pourquoi on prend pas le bus ?', 'C\'est bon pour le cardio.'];
  const FETE = { chant: 'Popolo popo !', phrases: ['J\'ai soif.', 'Vivement qu\'on arrive.', 'Je veux boire des cornishots !', 'Y a quoi dans le paquet ?', 'C\'est pour qui, le cadeau ?', 'Quelqu\'un a pris des sandwichs ?', 'On m\'avait dit dix minutes…', 'Il y aura des merveilles à l\'arrivée ?', 'On court après quoi, au fait ?', 'L\'an prochain, je fais le char.', 'Y a des toilettes par ici ?', 'On est combien ? J\'ai perdu le compte.', 'Léon ! Léon ! Léon !', 'C\'est ici, la Soirée Léon ?', 'Il est où, Léon ?', 'Eh Arthur, doucement avec la bière !', 'Quelqu\'un a vu Grégoire ?', 'Arrête de grimper au lampadaire, Jérôme !'] };
  const MANIF = { chant: 'On lâche rien !', phrases: ['Tous ensemble, tous ensemble !', 'La rue est à nous !', 'Qui a le mégaphone ?', 'Ma pancarte a pris la pluie.', 'On manifeste pour quoi, déjà ?', 'Y a une faute sur ta banderole.', 'On est mille ! Enfin, au moins vingt.', 'Il est autorisé, ce parcours ?', 'C\'est qui, le service d\'ordre ?', 'Tu tiens l\'autre bout de la banderole ?', 'Le discours, il dure combien de temps ?', 'Ma première manif, c\'était en poussette.', 'Plus de bancs au bord du lac !', 'Des pistes cyclables, pas des excuses !', 'Les loyers montent, nous aussi !', 'Libérez les mouettes !', 'Non au vent de face !', 'On passera dans le journal, tu crois ?', 'Tu as vu la neige sur les Dents du Midi ?', 'Le train avait encore du retard ce matin.', 'Il faut que je rende mes livres à la bibliothèque.'] };
  let sac = [], bavT = 2;
  function papote(dt, F) { // de temps en temps, quelqu'un lâche une phrase ; le chant part à plusieurs
    for (const f of foule) if (f.sayT > 0) f.sayT -= dt;
    if ((bavT -= dt) > 0) return;
    bavT = F.length > 20 ? rnd(1.8, 4) : rnd(4, 8); if (leon) bavT *= ecran.paroles > 1 ? 0.5 : 1.3;
    const G = leon ? FETE : MANIF;
    if (!sac.length) sac = [G.chant, G.chant, ...G.phrases, ...COMMUN].sort(() => Math.random() - 0.5); // sans remise : tout passe avant qu'une phrase revienne
    const t = sac.pop(), libres = F.filter(f => !(f.sayT > 0));
    for (let n = t === G.chant ? Math.ceil(F.length / 20) + 2 : 1; n-- && libres.length;) say(libres.splice(Math.random() * libres.length | 0, 1)[0], t, 2.4 + t.length / 25);
  }
  const PAS = 0.5, foule = Array.from({ length: 80 }, (_, i) => ({ sayT: 0, cortege: true, lampion: i % 4 === 1, d: (i < 20 ? 1.3 + (i >> 2) * 1.5 : 8.8 + ((i - 20) / 6 | 0) * 1.4) + rnd(0, 0.8), o: (i < 20 ? (i % 4) - 1.5 : (i - 20) % 6 - 2.5) * 0.85 + rnd(-0.2, 0.2), shirt: pick(COLORS), skin: pick(['#f1c9a5', '#e0b48c', '#b98058', '#7a4f33']), bonnet: pick(['#d8232a', '#2f9e4f', '#f0f0ec', '#8d4fd1']), step: rnd(0, 6) }));
  bavards.push(...foule);
  let chef = null, trace = []; // trace : points tous les 50 cm, le plus récent à la fin
  function fouleStep(dt) {
    const v = player.inV || (vehicles.includes(chef) ? chef : null);
    const F = foule.slice(0, nbFoule()); for (const f of foule.slice(F.length)) { f.x = null; f.sayT = 0; }
    if (!F.length || !v || v.type === 'boat') { chef = null; for (const f of F) f.sayT = 0; return; }
    if (leon && !ecran.paroles) for (const f of F) f.sayT = 0; else papote(dt, F);
    const c = Math.cos(v.a), s = Math.sin(v.a), bx = v.x - c * v.l / 2, by = v.y - s * v.l / 2;
    if (v !== chef || Math.hypot(trace.at(-1)[0] - bx, trace.at(-1)[1] - by) > 12) { // nouveau véhicule ou téléportation : tout le monde derrière
      chef = v; trace = Array.from({ length: 50 }, (_, i) => [bx - c * (49 - i) * PAS, by - s * (49 - i) * PAS]); for (const f of foule) f.x = null;
    }
    const [ux, uy] = trace.at(-1), dx = bx - ux, dy = by - uy, n = Math.floor(Math.hypot(dx, dy) / PAS);
    if (n && dx * c + dy * s > 0) for (let i = 1; i <= n; i++) { trace.push([ux + dx * i / n, uy + dy * i / n]); trace.shift(); }
    else for (let i = 0; i < n; i++) { trace.pop(); const [p, q] = trace; trace.unshift([2 * p[0] - q[0], 2 * p[1] - q[1]]); } // marche arrière : la foule recule aussi
    const vmax = Math.max(6, Math.hypot(v.vx, v.vy) * 1.25) * dt;
    for (const f of F) {
      let i = Math.max(1, trace.length - 1 - Math.round(f.d / PAS)); while (i < trace.length - 1 && !walkable(...trace[i])) i++; // jamais dans une maison
      const p = trace[i], q = trace[i - 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, nx = -(p[1] - q[1]) / l, ny = (p[0] - q[0]) / l;
      let o = f.o; while (Math.abs(o) > 0.1 && !walkable(p[0] + nx * o, p[1] + ny * o)) o *= 0.5; // ruelle étroite : ils se serrent
      const tx = p[0] + nx * o, ty = p[1] + ny * o;
      if (f.x == null) { f.x = tx; f.y = ty; f.a = v.a; }
      const gx = tx - f.x, gy = ty - f.y, e = Math.hypot(gx, gy), m = Math.min(e, vmax);
      if (e > 0.05) { f.x += gx / e * m; f.y += gy / e * m; f.a += angDiff(f.a, Math.atan2(gy, gx)) * 0.3; }
      f.step += e > 0.05 ? Math.min(m * 1.5, 0.25) : 0; f.saut = e > 0.05 ? 0 : Math.max(0, Math.sin(performance.now() / 130 + f.d * 5)) * 0.12; // à l'arrêt, ils sautillent
    }
  }
  const update0 = update; update = dt => { update0(dt); fouleStep(dt);
    const v = player.inV; if (v?.type !== 'charrette' || v.prise) return; v.prise = true; // on prend la place de la personne qui tirait : elle s'écarte
    const c = Math.cos(v.a), s = Math.sin(v.a); for (const w of [1.6, -1.6, 2.6, -2.6]) { const x = v.x + c * 1.9 - s * w, y = v.y + s * 1.9 + c * w; if (!walkable(x, y)) continue;
      const q = Object.assign(newPed(x, y), { shirt: '#2f6fd2', skin: '#d9a07a' }); peds.push(q); say(q, pick(['Je te laisse les brancards !', 'À toi de tirer !', 'Merci, j\'ai les bras en compote.']), 3); break; } };
  const engine0 = sound.engine; sound.engine = (on, ...r) => engine0.call(sound, on && !['cadeau', 'charrette'].includes(player.inV?.type), ...r); // ça pédale, ça tire

  // ---------- dessin ----------
  const drawCar0 = drawCar;
  drawCar = v => {
    if (v === chef) for (const f of foule) if (f.x != null) { const k = 0.85 + f.saut; ctx.save(); ctx.translate(f.x, f.y); ctx.scale(k, k);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0.15 + f.saut, 0.18 + f.saut, 0.4, 0.4, 0, 0, 7); ctx.fill();
      drawPerson(0, 0, f.a, f.shirt, f.skin, false, f.step); ctx.fillStyle = f.bonnet; ctx.beginPath(); ctx.arc(0, 0, 0.15, 0, 7); ctx.fill();
      if (f.lampion && nightK()) { ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(Math.cos(f.a) * 0.5, Math.sin(f.a) * 0.5, 0.2, 0, 7); ctx.fill(); ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(Math.cos(f.a) * 0.5, Math.sin(f.a) * 0.5, 0.09, 0, 7); ctx.fill(); } // lampion la nuit
      ctx.restore(); }
    if (v.type === 'charrette') { // Animambule : caisse jaune ouverte sur deux grandes roues, brancards, une personne devant qui tire
      const c = Math.cos(v.a), s = Math.sin(v.a), W = (u, w) => [v.x + u * c - w * s, v.y + u * s + w * c], Z0 = 0.6, Z1 = 1.35, A = -1.8, B = 0.2, D = 0.75, J = '#ffd21f';
      const poly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); for (const [u, w, z] of pts) ctx.lineTo(...P3(...W(u, w), z)); ctx.closePath(); ctx.fill(); };
      ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(v.a);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.roundRect(A + 0.35, -D + 0.4, B - A, 2 * D, 0.15); ctx.fill();
      ctx.fillStyle = '#1b1b1d'; for (const w of [-D - 0.08, D + 0.08]) ctx.fillRect(-1.3, w - 0.1, 1.1, 0.2); // deux grandes roues
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 0.1; ctx.beginPath(); for (const w of [-0.4, 0.4]) { ctx.moveTo(B, w); ctx.lineTo(1.75, w); } ctx.moveTo(1.75, -0.45); ctx.lineTo(1.75, 0.45); ctx.stroke(); ctx.restore(); // brancards
      poly([[A, -D, Z0], [B, -D, Z0], [B, D, Z0], [A, D, Z0]], shade(J, 0.85)); // fond de la caisse
      for (const [p, q, gx, gy, face] of [[[A, -D], [B, -D], [0, -1]], [[B, -D], [B, D], [1, 0]], [[B, D], [A, D], [0, 1]], [[A, D], [A, -D], [-1, 0]]].map(([p, q, n]) => { // parois du fond d'abord, puis celles tournées vers la caméra
        const gx = n[0] * c - n[1] * s, gy = n[0] * s + n[1] * c, e = W((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); return [p, q, gx, gy, gx * (e[0] - cam.x) + gy * (e[1] - cam.y) < 0]; }).sort((a, b) => a[4] - b[4]))
        poly([[...p, Z0 - 0.25], [...q, Z0 - 0.25], [...q, Z1], [...p, Z1]], shade(J, face ? 1 + 0.1 * (gx * -0.5 + gy * -0.8) : 0.9));
      ctx.strokeStyle = shade(J, 0.5); ctx.lineWidth = 0.12; ctx.beginPath(); for (const [u, w] of [[A, -D], [B, -D], [B, D], [A, D]]) ctx.lineTo(...P3(...W(u, w), Z1)); ctx.closePath(); ctx.stroke(); // rebord
      v.pas = (v.pas || 0) + Math.hypot(v.x - (v.px ?? v.x), v.y - (v.py ?? v.y)); v.px = v.x; v.py = v.y;
      ctx.save(); ctx.translate(...W(1.9, 0)); ctx.scale(1.25, 1.25); if (v === player.inV) drawPerson(0, 0, v.a, '#ffcc00', '#f1c9a5', false, v.pas); else if (!v.prise || v.pris > performance.now() - 1000) drawPerson(0, 0, v.a, '#2f6fd2', '#d9a07a', false, v.pas); ctx.restore(); return; } // c'est toi qui tires ; une fois prise puis laissée, plus personne aux brancards
    if (v.type !== 'cadeau') return drawCar0(v);
    const c = Math.cos(v.a), s = Math.sin(v.a), W = (u, w) => [v.x + u * c - w * s, v.y + u * s + w * c], Z0 = 0.4, Z1 = 3.4, A = -2, B = 0.6, D = 0.85; // 1,7 m de large ; sa largeur de conduite est celle d'un vélo, pour se faufiler
    const poly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); for (const [u, w, z] of pts) ctx.lineTo(...P3(...W(u, w), z)); ctx.closePath(); ctx.fill(); };
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(v.a); // ombre, roues, attelage
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.roundRect(A + 0.4, -D + 0.5, B - A, 2 * D, 0.2); ctx.fill();
    ctx.fillStyle = '#151517'; for (const u of [-1.4, 0]) for (const w of [-D, D]) ctx.fillRect(u - 0.32, w - 0.1, 0.64, 0.2);
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 0.1; ctx.beginPath(); for (const w of [-0.78, 0, 0.78]) { ctx.moveTo(B, w * 0.8); ctx.lineTo(2.5, w); } ctx.moveTo(2.5, -0.85); ctx.lineTo(2.5, 0.85); ctx.stroke(); ctx.restore();
    const [mx, my] = W((A + B) / 2, 0), R = 0.17; // ruban : demi-largeur
    for (const [p, q, n] of [[[A, -D], [B, -D], [0, -1]], [[B, -D], [B, D], [1, 0]], [[B, D], [A, D], [0, 1]], [[A, D], [A, -D], [-1, 0]]]) { // côtés tournés vers la caméra, avec leur bande de ruban
      const gx = n[0] * c - n[1] * s, gy = n[0] * s + n[1] * c, e = W((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      if (gx * (e[0] - cam.x) + gy * (e[1] - cam.y) >= 0) continue;
      const t = 0.72 + 0.16 * (gx * -0.5 + gy * -0.8), at = k => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], r = R / Math.hypot(q[0] - p[0], q[1] - p[1]);
      poly([[...p, Z0], [...q, Z0], [...q, Z1], [...p, Z1]], shade(OR, t)); poly([[...at(0.5 - r), Z0], [...at(0.5 + r), Z0], [...at(0.5 + r), Z1], [...at(0.5 - r), Z1]], shade(ARGENT, t)); }
    const M = (A + B) / 2, h = (u0, w0, u1, w1, col, z = Z1) => poly([[u0, w0, z], [u1, w0, z], [u1, w1, z], [u0, w1, z]], col);
    h(A, -D, B, D, shade(OR, 0.85)); h(A + 0.07, -D + 0.07, B - 0.07, D - 0.07, OR_HAUT); // couvercle doré
    poly([[A + 0.07, -D + 0.07, Z1], [A + 0.9, -D + 0.07, Z1], [A + 0.07, D - 0.4, Z1]], 'rgba(255,255,255,0.28)'); // reflet
    h(A, -R, B, R, ARGENT); h(M - R, -D, M + R, D, ARGENT); h(A, -0.03, B, 0.03, '#fff'); h(M - 0.03, -D, M + 0.03, D, '#fff'); // ruban argenté satiné
    const [nx, ny] = P3(mx, my, Z1 + 0.5); ctx.save(); ctx.translate(nx, ny); ctx.rotate(v.a); ctx.scale(0.75, 0.75); // nœud
    ctx.strokeStyle = '#8b94a0'; ctx.lineWidth = 0.06;
    for (const a of [2.5, -2.5]) { ctx.save(); ctx.rotate(a); ctx.fillStyle = shade(ARGENT, 0.88); ctx.beginPath(); ctx.moveTo(0, -0.12); ctx.lineTo(1.15, -0.22); ctx.lineTo(0.95, 0); ctx.lineTo(1.15, 0.22); ctx.lineTo(0, 0.12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
    for (const a of [0.9, -0.9, 2.24, -2.24]) { ctx.save(); ctx.rotate(a); ctx.fillStyle = ARGENT; ctx.beginPath(); ctx.ellipse(0.55, 0, 0.52, 0.27, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = shade(ARGENT, 0.72); ctx.beginPath(); ctx.ellipse(0.62, 0, 0.27, 0.11, 0, 0, 7); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 0.2, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
    v.pas = (v.pas || 0) + Math.hypot(v.x - (v.px ?? v.x), v.y - (v.py ?? v.y)); v.px = v.x; v.py = v.y;
    for (const [w, t, p, o] of [[-0.45, '#d8232a', '#f1c9a5', 0], [0.45, '#2f9e4f', '#b98058', 0.7]]) { ctx.save(); ctx.translate(...W(2.15, w)); ctx.scale(1.25, 1.25); drawPerson(0, 0, v.a, t, p, false, v.pas + o); ctx.restore(); } // deux personnes côte à côte qui tirent, comme des chevaux
  };
}
