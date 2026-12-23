'use strict';
// Riviera Rodéo — menu (partie 8/8, voir CLAUDE.md)
// ---------- menu (H ou Échap) : lignes à cocher, flèches + Entrée ou souris ----------
const ACCUEIL = [
  { id: 'jouer', t: () => (started ? '▶  Reprendre la partie' : '▶  Jouer') },
  { id: 'explore', t: () => '🔎  Explorer la ville librement' },
  { id: 'skate', si: () => opts.skate, t: () => player.inV?.type === 'skate' ? '🛹  Ranger ma planche' : '🛹  Sortir ma planche' + (TOUCH ? '' : ' (touche K)') }, // n'apparaît qu'une fois gagnée
  { id: 'reglages', t: () => '⚙  Réglages' },
  ...(window.PUBLIC ? [] : [{ id: 'journal', t: () => '📰  Nouveautés à essayer' }]), // version publique : pas de relecture
  { id: 'avis', t: () => '💬  Commenter le jeu, signaler un bug' },
];
const MAIN_MENU = [
  { id: 'son', t: () => 'Son', on: () => opts.son },
  { id: 'pas', t: () => 'Bruits de pas', on: () => opts.pas },
  { id: 'bulles', t: () => 'Les passants parlent de l\'actu de Vevey', on: () => opts.bulles },
  { id: 'enfant', t: () => 'Mode enfant (rien de violent, pas d\'alcool)', on: () => opts.enfant },
  { id: 'difficile', t: () => 'Mode difficile (pas de flèche, +60 %, I = indice)', on: () => opts.difficile },
  { id: 'zoomVitesse', t: () => 'La caméra recule avec la vitesse', on: () => opts.zoomVitesse },
  { id: 'icones', t: () => 'Icônes au-dessus des boutiques', on: () => opts.icones },
  { id: 'relief', t: () => 'Ombrage du relief', on: () => opts.relief },
  { id: 'nuit', t: () => 'La nuit tombe de temps en temps', on: () => opts.nuit },
  { id: 'hd', t: () => `Image nette toujours (là ${Math.round(qual * 100)} %)`, on: () => opts.hd },
  { id: 'nord', t: () => 'Le nord reste en haut (sinon la vue tourne)', on: () => opts.nord },
  { id: 'padDir', t: () => 'Manette : le stick montre où aller', on: () => opts.padDir },
  ...(TOUCH ? [] : [{ id: 'commandes', t: () => (showKeys ? 'Cacher les commandes' : 'Voir les commandes') }]),
  { id: 'retour', t: () => '← Retour' },
];
const archive = j => { if (!j.go) return false; const r = revue()[slug(j.t().replace(/^\S+ · /, ''))]; return j.rem === 0 || r?.v === 'ok' && !r.txt?.trim(); }; // validée sans commentaire, ou remplacée par une V2
let sel = 0, started = false, showKeys = false, menuRows = [], page = 0;
const L = () => page === 3 ? pageModes() : page === 1 ? JOURNAL.filter(j => !archive(j)) : page === 2 ? MAIN_MENU : ACCUEIL.filter(a => !a.si || a.si());
// journal des modifications : chaque ligne place le joueur là où on peut voir la nouveauté
const tpFoot = (x, y) => { if (mission?.match) mission = mission.prev || null; if (player.inV) player.inV = null; const s = nearest(x, y, walkable, 40) || [x, y]; player.x = s[0]; player.y = s[1]; cam.x = s[0]; cam.y = s[1]; ex.on = false; };
const tpExplore = (x, y, z) => { if (mission?.match) mission = mission.prev || null; ex.on = true; Object.assign(ex, { x, y, z }); };
const JOURNAL = [
  ['23/12', 'Manette dessinée dans Réglages (Voir les commandes) : un trait de chaque bouton vers son action, touche du clavier entre parenthèses ; Nouveautés plus fluides', 'menu', () => { page = 2; sel = 0; showKeys = true; showHelp = true; }, 'un dessin de la manette avec des petits traits'],
  ['23/12', 'Plus fluide V2 : image deux fois plus rapide à dessiner (mini-carte, nuit, souterrains, eau et sol limités à l\'écran) et trafic allégé', 'rendu', () => banner(`Qualité actuelle : ${Math.round(qual * 100)} %`), 'ça saccade pas mal en local'],
  ['23/12', 'Souterrains V2 : sous terre, ta silhouette passe sous les véhicules d\'en haut, plus par-dessus', 'rendu', () => { const r = M.roads.find(r => r.ug && r.car); if (r) { const [ax, ay] = xy(r.p[0]), [bx, by] = xy(r.p.at(-1)); tpExplore((ax + bx) / 2, (ay + by) / 2, 8); } }, 'la voiture du dessous ne doit pas passer par-dessus les véhicules'],
  ['23/12', 'Manette = clavier : les mêmes actions des deux côtés, ○ lance le feu, l\'aide à l\'écran montre les boutons de la manette branchée', 'entrees', () => { page = 2; sel = 0; showKeys = true; showHelp = true; }, 'les boutons doivent être équitables pour le clavier et la manette'],
  ['23/12', 'La Fourchette plantée dans le lac, vue d\'en haut, avec son ombre', 'rendu', () => tpFoot(FOURCHETTE.x - 4, FOURCHETTE.y - 18), 'dessine la fourchette vue de haut sur le lac'],
  ['23/12', 'Modes de jeu V2 : Balade ouverte d\'office ; monte dans le vélo cargo vert devant Vélocité (Ding Dông), le taxi de la borne de la gare (Taxi) ou la charrette devant le Bout du Monde ou le Rocking Chair (Soirée Léon) ; ou mot de passe dans « Modes de jeu »', 'menu', () => { const v = vehicles.find(v => v.deblo === 'taxi'); if (v) tpFoot(v.x + 3, v.y + 3); }, 'se déverrouiller en allant à un endroit ou dans certains véhicules, mot de passe dans mode de jeu'],
  ['23/12', 'Mode enfant (Réglages) : on ne bouscule personne, pas d\'amende, les voitures se prêtent gentiment, pas d\'alcool ni de faits divers dans les bulles', 'menu', () => { page = 2; sel = 0; showHelp = true; }, 'un mode enfant qui évite tout ce qui est violent'],
  ['23/12', 'Ding Dông : tous les commerces partenaires en gros pictos sur la carte', 'missions', () => menuAct('mode:dingdong'), 'les commerces partenaires ont un logo sur la carte, pictogrammes plus gros'],
  ['23/12', 'Gros objets plus grands et bien visibles ; la gare, c\'est la Place de la Gare côté rue', 'missions', () => { monter('bike', 'cargo', player.x, player.y); mission = new Livraison({ from: places.find(p => p.n === 'Le Bachibouzouk') || places[0], to: garePt(), item: 'un piano droit', kind: 'gros', txt: ['Va chercher un piano droit au Bachibouzouk', 'Livre-le à la gare'] }); }, 'voir un peu plus les objets ; la place de la gare est côté rue'],
  ['23/12', 'Courses de lieu en lieu : toujours vers un commerce ou un lieu connu, plus d\'adresse sans enseigne', 'missions', () => { mission = null; newMission(); }, 'une adresse qui ne correspond à aucun commerce'],
  ['22/12', 'Image nette : la qualité ne baisse plus à tort sur Mac, et option « Image nette toujours » dans Réglages', 'rendu', () => { page = 2; sel = 0; showHelp = true; }, 'saccadé et pixelisé sur mon ordinateur'],
  ['22/12', 'Pompiers V2 : camion garé sur la cour grise devant la caserne ; au volant, R (○ à la manette) lance l\'incendie', 'missions', () => { const c = vehicles.find(v => v.m === 'pompiers' && !v.ai); if (c) tpFoot(c.x + 3, c.y); }, 'la mission doit s’enclencher avec une touche'],
  ['22/12', 'Profil en ligne affiché en haut à gauche quand on est connecté·e', 'menu', () => menuAct('enligne'), 'le profil doit être affiché en haut à gauche'],
  ['22/12', 'Vélocité : deux vélos cargo en plus des six vélos', 'vehicules', () => tpFoot(VELO.tx, VELO.ty), 'ajoute des cargos'],
  ['22/12', 'Radio mise de côté pour le moment', 'son', () => banner('📻 Plus de radio pour l’instant : on réfléchit aux endroits où l’entendre.'), 'mettons cette histoire de radio de côté'],
  ['22/12', 'Souterrains : on passe sous les véhicules d\'en haut, et par-dessus quand on est dessus', 'simulation', () => { const r = M.roads.find(r => r.ug && r.car); if (r) { const [ax, ay] = xy(r.p[0]), [bx, by] = xy(r.p.at(-1)); tpExplore((ax + bx) / 2, (ay + by) / 2, 8); } }, 0],
  ['22/12', 'Pompiers : un camion attend toujours devant la caserne ; la mission part en montant dedans, sans remplacer la course en cours', 'missions', () => tpFoot(CASERNE.tx, CASERNE.ty), 0],
  ['22/12', 'Jouer en ligne : prénom + mot de passe, la partie (argent, livraisons, modes, planche) se retrouve sur n\'importe quel appareil', 'multi', () => menuAct('enligne'), 'il suffit d\'inventer un mot de passe pour pouvoir reprendre son profil plus tard'],
  ['22/12', 'Plus fluide : calcul des voitures et piétons 4 fois plus léger, résolution adaptée aux grands écrans et à l\'iPad', 'simulation', () => banner(`Qualité actuelle : ${Math.round(qual * 100)} %`), 0],
  ['22/12', 'Actualités de Vevey et de la Riviera mises à jour chaque matin (élection de Valérie Zonca)', 'pietons', () => { const p = peds.filter(p => !p.fixed && !p.hail).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (p) say(p, newsLine(), 6); }, 'mettre à jour tous les matins les actualités'],
  ['22/12', 'Pause (P) : la radio continue', 'menu', () => { paused = true; }, 0],
  ['21/12', 'Ruelle de l\'Ancienne-Monneresse : les voitures ne s\'empilent plus au bout du cul-de-sac', 'simulation', () => tpExplore(820, 1972, 6), 'beaucoup de voitures qui bloquent à la ruelle de l’ancienne Monneresse'],
  ['21/12', 'Réglages : le nord reste en haut, ou la vue tourne avec le véhicule ; le stick de la manette tourne le volant ou montre où aller', 'menu', () => { page = 2; sel = 0; showHelp = true; }, 'choisir si le nord est toujours au nord et si le joystick dirige le volant ou montre la direction'],
  ['21/12', 'Sirènes : seulement quand le véhicule est en intervention, et le son monte vraiment en s\'approchant', 'missions', () => { const c = vehicles.filter(v => v.urgence).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (c) tpFoot(c.x, c.y); }, 'on l’entend constamment et le bruit est un peu pénible'],
  ['21/12', 'Mission incendie : monte dans le camion de pompiers ou passe devant la caserne, éteins le feu avec le camion', 'missions', () => { if (CASERNE) tpFoot(CASERNE.tx, CASERNE.ty); }, 0],
  ['21/12', 'Skatepark du quai de la Veveyse (bowl, funbox, courbe, rail) : figures payées en planche', 'monde', () => { tpFoot(SKATE.x, SKATE.y); if (opts.skate) sortirSkate(); else banner('La planche se gagne au ping-pong. Ensuite : K dans le skatepark.'); }, 'un skatepark d’après photo satellite, avec un bonus de figure en skate'],
  ['21/12', 'Cimetières : moins de tombes, en carrés avec des allées, quelques-unes de travers', 'monde', () => tpExplore(1048, 1676, 6), 'les tombes sont toutes dans le même sens, fais des allées et mets-en moins'],
  ['21/12', 'Place du Marché : chantier plus grand, passant·es autour de la Grenette, en bas vers le lac et partout sur la place', 'monde', () => { if (MARCHE) { const [x, y] = MARCHE.at(0, 0); tpExplore(x, y, 4.5); } }, 'les travaux doivent prendre plus de place ; les passants autour de la Grenette, un peu en bas et partout'],
  ['21/12', 'L\'Animambule : charrette jaune tirée par une personne, dans la cour derrière la rue du Conseil 6', 'soiree', () => tpFoot(858, 2097), 'l’animambule de l’animation jeunesse, une charrette jaune tirée par une personne'],
  ['21/12', 'Manette façon GTA : R2 gaz, L2 frein et marche arrière, R1 frein à main, R3 klaxon, L3 courir, pavé tactile carte', 'entrees', () => { page = 2; sel = 0; showKeys = true; showHelp = true; }, 0],
  ['21/12', 'Réglages : les touches de la manette PS à côté de celles du clavier (Voir les commandes)', 'menu', () => { page = 2; sel = 0; showKeys = true; showHelp = true; }, 'que les touches de manette PlayStation s’affichent aussi dans les réglages'],
  ['21/12', 'Manette PS4 : △ monter, ✕ frein, ○ klaxon, R2/L2 gaz et frein, ▢ courir, Options menu', 'entrees', () => banner('Branche la manette (USB ou Bluetooth), puis appuie sur un bouton.'), 0],
  ['21/12', 'Taxis jaunes, police, poste, ambulance, pompiers (gyrophares) et motos', 'vehicules', () => { const c = vehicles.filter(v => v.urgence || v.type === 'moto').sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (c) tpExplore(c.x, c.y, 9); }, 'des véhicules de la poste, de police, des ambulances, des camions de pompiers, ainsi que des motos'],
  ['21/12', 'Trains : chacun part de son vrai quai (voie 1, 2, 4…)', 'rendu', () => { const [x, y] = GARE.split(',').map(Number); tpExplore(x + 10, y - 12, 6); }, 'le bon quai, ça serait super'],
  ['21/12', 'Veveyse : on la traverse à pied (ronds dans l’eau), pas en voiture', 'monde', () => tpFoot(257, 1905), 'la traverser à pied avec des effets d’eau, mais pas en voiture'],
  ['21/12', 'Cimetières : des rangées de tombes', 'monde', () => { const c = (M.cemeteries || [])[0]; if (c) tpExplore(c[0], c[1], 7); }, 'mets des tombes'],
  ['21/12', 'Chantiers : formes biscornues sur la Place du Marché, et en ville les vrais travaux (Crosets, quai de la Veveyse…)', 'monde', () => tpExplore(1236, 819, 8), 'les autres en ville doivent correspondre aux travaux réels'],
  ['21/12', 'Jardins nets (contours dessinés), relief plus discret', 'monde', () => tpExplore(1000, 1400, 4), 'trop flou et pixelisé'],
  ['21/12', 'Voies ferrées : ballast uni, sans pixels', 'monde', () => { const [x, y] = GARE.split(',').map(Number); tpExplore(x, y, 10); }, 'le terrain est fou et pixelisé'],
  ['21/12', 'Passages sous les immeubles : on voit légèrement à travers, sans trou', 'rendu', () => { const p = passages.find(p => p.r.n === 'Ruelle de l\'Ancien Port') || passages[0]; tpFoot(...xy(p.r.p[0])); }, 'on dirait que le toit a un trou'],
  ['21/12', 'Souterrains : on ne ressort que par les bouches (fini les murs du pont de la gare)', 'simulation', () => tpFoot(738, 1672), 'on peut sortir du souterrain contre les murs'],
  ['21/12', 'Sous les arbres : la silhouette apparaît en fondu', 'rendu', () => banner('Passe sous un arbre : ta silhouette apparaît doucement.'), 'ça doit se faire progressivement'],
  ['21/12', 'Vélocité : 6 vélos de couleurs différentes', 'vehicules', () => tpFoot(VELO.tx, VELO.ty), 0],
  ['21/12', 'Police Riviera et Taxi Charlot', 'missions', () => banner('Piéton bousculé : amende de 20 CHF (pour de faux)', 'Police Riviera'), 'Police Riviera ; Taxi Charlot'],
  ['21/12', 'Bulles d’action plus légères', 'vehicules', () => banner('Approche-toi d’un véhicule : la bulle est plus discrète.'), 'plus léger'],
  ['21/12', 'Joystick : marche arrière en tirant vers le bas à l’arrêt', 'simulation', () => banner('Au téléphone : arrête-toi et tire le joystick vers l’arrière.'), 'il n’y a pas de marche arrière'],
  ['21/12', 'Téléphone : boutons redessinés (icône + mot, translucides)', 'entrees', () => banner('Ouvre le jeu sur ton téléphone pour voir les nouveaux boutons.'), 'les boutons ne sont pas beaux'],
  ['21/12', 'Musées : une course par musée, sur son exposition du moment (Planque au Jenisch, vrai prix des aliments à l’Alimentarium…)', 'missions', () => { mission = null; special('musee'); }, 'des missions en rapport avec chaque musée et exposition'],
  ['21/12', 'Bruitages enregistrés : moteurs, moto, bateau, sirène qui approche, klaxon, sonnette, portières, crashs, cris des passant·es, rebonds de ping-pong', 'son', () => { sound.start(); sound.horn(); }, 'les bruitages enregistrés à la place des sons synthétisés'],
  ['21/12', 'Moteurs et sirène en continu : la boucle ne s\'entend plus', 'son', () => { sound.start(); }, 'le son des véhicules en continu'],
  ['21/12', 'Foules : du monde devant la Fourchette et sur la Place du Marché', 'pietons', () => { const f = FOULES[0]; if (f) tpFoot(f.x, f.y); }, 0],
  ['21/12', 'Au bout d\'une rue, les voitures font demi-tour (ou se garent) au lieu de disparaître', 'vehicules', () => {}, 'les véhicules qui disparaissent au bout des rues'],
  ['21/12', 'Favoris : courses pour l\'atelier Midi XIII (Adrien Moretti, scénographe) et Félixette (bâche, rue du Jura)', 'missions', () => { const p = places.find(p => p.n === 'Félixette'); if (p) tpFoot(p.tx, p.ty); }, 'des missions pour l\'atelier de M. Moretti et Félixette'],
  ['21/12', 'Tableau de bord : zones dessinées (foules, terrasses) et réglages de la ville (trafic, passant·es, amende, heure, chantiers)', 'monde', () => { const z = TERRASSES[0]; if (z) tpFoot(z.x, z.y); }, 'construire un dashboard des modifs, choisir des réglages de la ville'],
  ['21/12', 'Radio en direct (Rouge FM par défaut) dans les zones radio : Place du Marché pour commencer', 'missions', () => tpFoot(706, 2072), 0],
  ['21/12', 'Cygnes et canards le long du quai : ils s\'écartent quand on approche', 'pietons', () => { const o = OISEAUX.find(o => o.cygne) || OISEAUX[0]; if (o) { const c = nearest(o.x, o.y, (x, y) => walkable(x, y) && !(cell(x, y) & WATER), 60); if (c) tpFoot(c[0], c[1]); } }, 0],
  ['21/12', 'Expressions vaudoises dans les bulles des passant·es (« Y a pas le feu au lac… »)', 'pietons', () => {}, 0],
  ['21/12', 'Modes de jeu (Ding Dông, Taxi, Soirée Léon, Balade) et codes secrets dans le menu', 'menu', () => { page = 3; sel = 0; showHelp = true; }, 0],
  ['21/12', 'Ding Dông Riviera : les vrais commerces partenaires, en vélo cargo depuis la Grenette', 'missions', () => { const d = debloques(); if (!d.includes('dingdong')) localStorage.setItem('rr-modes', JSON.stringify([...d, 'dingdong'])); lancerMode('dingdong'); }, 'le mode ding-dong qui parodierait dring-dring avec ces vrais commerçants'],
  ['21/12', 'Taxi : au volant d\'un taxi, que des client·es ; mode Taxi depuis la station de la gare', 'missions', () => { const d = debloques(); if (!d.includes('taxi')) localStorage.setItem('rr-modes', JSON.stringify([...d, 'taxi'])); lancerMode('taxi'); }, 'un mode taxi en prenant un taxi à la station, à la gare'],
  ['21/12', 'Gros objets (sapin, contrebasse, piano, armoire…) : vélo cargo, remorque (garage vélo) ou camionnette', 'missions', () => { monter('bike', 'cargo', player.x, player.y); mission = new Livraison({ from: places.find(p => p.n === 'Le Bachibouzouk') || places[0], to: garePt(), item: 'la contrebasse du groupe de ce soir', kind: 'gros', txt: ['Prends la contrebasse', 'Livre la contrebasse à la gare'] }); }, 0],
  ['21/12', 'Favoris : 1800 trucs (vrais objets du catalogue), Logon Games, Lido, Bachibouzouk', 'missions', () => { const p = places.find(p => p.n === '1800 trucs'); if (p) tpFoot(p.tx, p.ty); mission = null; special('favori'); }, 0],
  ['21/12', 'Qualité automatique : moins de pixels si l\'ordinateur peine (jeu fluide sur les petits PC)', 'rendu', () => banner(`Qualité actuelle : ${Math.round(qual * 100)} %`), 0],
  ['21/12', 'Multijoueur : « 👥 Jouer en ligne » dans le menu, on se croise en ville avec son prénom', 'menu', () => menuAct('enligne'), 'un jeu multijoueur où tout le monde peut se connecter et se croiser'],
  ['20/12', 'Chargement : barre de progression, démarrage plus rapide', 'index', () => location.reload(), 'mettre une barre de progression aussi pour le chargement'],
  ['20/12', 'iPad : plus de saccades en roulant (le sol se prépare à l’avance)', 'rendu', () => banner('Roule un moment : plus d’à-coups.'), 'il saccade un peu de temps en temps'],
  ['19/12', 'Soirée Léon : écran épuré pour projeter, P ouvre les réglages (commentaires, vue, circulation, pilote automatique)', 'soiree', () => menuAct('leon'), 'un mode épuré pour montrer la soirée à l’écran'],
  ['19/12', 'Passages sous les immeubles : seul le couloir s’ouvre, l’immeuble reste plein', 'monde', () => { const p = passages.find(p => p.r.n === 'Ruelle de l\'Ancien Port') || passages[0]; tpFoot(...xy(p.r.p[0])); banner('Entre dans le passage, juste à côté.'); }, 'passages sous les immeubles : à revoir'],
  ['19/12', 'Aide à l’écran : klaxon, frein, courir, explorer, planche', 'rendu', () => banner('Monte dans un véhicule : les touches affichées changent.'), 'rajoute l’aide klaxonne et autre'],
  ['19/12', 'Tunnels : véhicules et passants encore plus transparents', 'rendu', () => tpFoot(738, 1672), 'encore plus transparent les véhicules dessous'],
  ['19/12', 'Vélocité : entrée rue des Jardins, avec les vélos garés devant', 'vehicules', () => tpFoot(VELO.tx, VELO.ty), 'le bureau de Vélocité donne sur la rue des Jardins'],
  ['19/12', 'Terrasses du Bachibouzouk et du Bout du Monde : ça trinque', 'pietons', () => { const b = terrasses.filter(t => Math.hypot(t.x - player.x, t.y - player.y) > 60); const t = pick(b); tpFoot(t.x + 1.5, t.y + 1.5); }],
  ['19/12', 'Ping-pong : la première victoire débloque une planche à roulettes', 'missions', () => { const tb = [...tables].sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; tpFoot(tb.x - Math.cos(tb.rot) * 3.5, tb.y - Math.sin(tb.rot) * 3.5); }],
  ['19/12', 'Soirée Léon : on choisit jour ou nuit', 'soiree', () => menuAct('leon'), 'dans le simulateur de la soirée Léon, on peut choisir jour ou nuit'],
  ['19/12', 'Bord de carte : la ville se perd dans la brume', 'rendu', () => tpExplore(GW - 60, GH * 0.4, 5), 'c’est un peu brutal, la fin de la carte'],
  ['19/12', 'Astra Hotel et 220 autres bâtiments : façades et bords de toit', 'monde', () => tpExplore(765, 1790, 9), 'le toit se confond, il n’y a pas de façade à l’hôtel Astra'],
  ['19/12', 'Voies ferrées : cailloux, traverses et vrais rails', 'monde', () => { const [x, y] = GARE.split(',').map(Number); tpExplore(x, y, 14); }, 'le revêtement des rails est une espèce de gris'],
  ['19/12', 'Voiture bloquée : tut-tut, puis elle nous renverse', 'simulation', () => { const c = vehicles.filter(v => v.ai && v.type === 'car').sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (c) tpFoot(c.x + Math.cos(c.a) * 12, c.y + Math.sin(c.a) * 12); banner('Reste devant la voiture sans bouger.'); }],
  ['19/12', 'Vélos cargo : enfants, colis, légumes ou chien dans la caisse', 'vehicules', () => { const c = vehicles.filter(v => v.m === 'cargo' && !v.ai).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (c) tpFoot(c.x + 1.5, c.y); }],
  ['19/12', 'Plus de cortège par défaut ; hors Soirée Léon, il parle de manifs', 'soiree', () => { banner('Personne derrière toi. Pour un cortège : touche V, puis « Qui court derrière ? ».'); }, 'par défaut, pas de cortège ; hors Soirée Léon, il parle de manifs, pas de boire des verres'],
  ['19/12', 'Vélos dans les ruelles : on glisse le long des murs au lieu de se coincer', 'simulation', () => { const r = M.roads.find(r => r.n === 'Passage des Pionnières'); if (r) tpFoot(...xy(r.p[0])); }, 'ça bloque dans le passage des Pionnières'],
  ['19/12', 'Réglages : masquer les icônes des boutiques', 'menu', () => { menuAct('icones'); banner(opts.icones ? 'Icônes affichées.' : 'Icônes masquées. Pour les remettre : H, Réglages.', 'Vélocité'); }],
  ['19/12', 'Monter dans une voiture (E) ne fige plus le jeu', 'entrees', () => { const c = vehicles.filter(v => v.ai && v.type === 'car').sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (c) tpFoot(c.x + 3, c.y); }, 'le jeu fige quand j’appuie sur E'],
  ['19/12', 'Parkings remplis de voitures garées', 'vehicules', () => { const a = M.areas.filter(a => a.k === 'parking').map(a => [placesDe(a).length, a.p[0]]).sort((a, b) => b[0] - a[0])[0]; tpExplore(...a[1], 7); }],
  ['19/12', 'Trafic : les voitures se cèdent le passage au lieu de rester plantées', 'simulation', () => { const r = M.roads.find(r => r.n === 'Avenue du Général-Guisan' && r.car); if (r) tpFoot(...xy(r.p[r.p.length >> 1])); }, 'pas mal de véhicules stagnent'],
  ['19/12', 'Livraisons : moins de camions, colis au hasard et éparpillés', 'vehicules', () => { const c = vehicles.filter(v => v.livre).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (c) tpFoot(c.x + 5, c.y + 3); }, 'moins de camions, des colis en nombre aléatoire et plus dispersés'],
  ['19/12', 'Nouveautés : les validées s’archivent, tes réclamations portent un V2', 'menu', () => {}],
  ['19/12', 'Arrivée reconnue devant la porte, dans la cour ou au bord de la route (Le Rubis)', 'missions', () => { const p = places.find(p => p.n === 'Le Rubis'); mission = new Livraison({ from: p, to: pick(places), item: 'une tarte maison', criT: 4, txt: ['Va chercher une tarte maison chez « Le Rubis »', 'Livre la tarte'] }); tpFoot(p.pied[0] + 14, p.pied[1] - 6); }, 'devant le restaurant, ça ne marchait pas'],
  ['19/12', 'Touches utiles affichées sous le compteur (H menu)', 'rendu', () => {}, 0],
  ['19/12', 'Tunnels : voitures et passants en transparence, sans phares', 'rendu', () => tpFoot(738, 1672), 0],
  ['19/12', 'Stade de Copet : la vraie piste, d\'après la photo aérienne', 'monde', () => tpExplore(1205, 892, 4.6), 'va voir la vraie forme de ce terrain'],
  ['19/12', 'Ping-pong en 3 points', 'missions', () => { const t = [...tables].sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (t) { t.cool = 0; tpFoot(t.x + 4, t.y); } }, 'le score doit aller jusqu’à 3'],
  ['19/12', 'Défi musée : tous les musées, et rien que les musées', 'missions', () => { mission = null; newEnvie(ENVIES.findIndex(e => /musée/.test(e[1]))); const p = places.find(p => /appareil photo/.test(p.n)); tpFoot(p.pied[0] + 25, p.pied[1] + 15); }, 'le musée de l’appareil photo n’est pas accepté, une petite galerie oui'],
  ['19/12', 'Pont de la rue du Dévin : les murs ne traversent plus la route', 'monde', () => tpFoot(1305, 803), 'le pont rue du Dévin est étrange'],
  ['19/12', 'Lo Police envoie les amendes', 'missions', () => banner('Piéton bousculé : amende de 20 CHF (pour de faux, cette fois)', 'Lo Police'), 'c’est Lo Police qui envoie les amendes'],
  ['19/12', 'Lac : hauts-fonds turquoise, houle, éclats de soleil et écume', 'rendu', () => tpExplore(560, 2190, 5), 'Vevey est super, le lac peut mieux faire'],
  ['18/12', 'Ponts de la Veveyse : plus de murs en travers', 'monde', () => tpFoot(186, 1915)],
  ['18/12', 'Pont de la rue Aimé-Steinlen dégagé', 'monde', () => tpFoot(612, 1809)],
  ['18/12', 'Souterrains sous la route (rue du Torrent)', 'rendu', () => tpFoot(480, 1875)],
  ['18/12', 'Ponts du train : le sol normal, la rue passe dessous', 'rendu', () => tpFoot(738, 1672), 0],
  ['18/12', 'Lignes au sol : foot, athlétisme, tennis, basket…', 'monde', () => tpExplore(1110, 985, 2.6), 0],
  ['18/12', 'Ping-pong en gros plan, on accepte le défi avec Espace', 'missions', () => { const t = [...tables].sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (t) { t.cool = 0; tpFoot(t.x + 4, t.y); } }, 0],
  ['18/12', 'Toits : beaucoup moins de cheminées', 'monde', () => tpExplore(820, 2080, 5)],
  ['18/12', 'Défis vagues : trouve un coiffeur, une station-service…', 'missions', () => { mission = null; newEnvie(); }, 0],
  ['18/12', 'Plus de trafic, et les voitures ne restent plus bloquées', 'simulation', () => { const r = M.roads.find(r => r.n === 'Avenue du Général-Guisan' && r.car); if (r) tpFoot(...xy(r.p[r.p.length >> 1])); }],
  ['18/12', 'Jeu plus fluide (sol en cache, collisions allégées)', 'rendu', () => banner('Roule un peu en ville : ça ne doit plus saccader.', 'Vélocité')],
  ['18/12', 'Cyclistes : les bras sur le guidon', 'rendu', () => { const b = vehicles.filter(v => v.type === 'bike' && v.ai).sort((a, c) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(c.x - player.x, c.y - player.y))[0]; if (b) tpFoot(b.x + 4, b.y + 4); }],
  ['18/12', 'Tunnels opaques : on passe dessous comme sous les arbres', 'rendu', () => { const r = M.roads.find(r => r.ug && r.n === 'Avenue de Gilamont') || M.roads.find(r => r.ug); if (r) { const [ax, ay] = xy(r.p[0]), [bx, by] = xy(r.p[r.p.length - 1]); tpFoot((ax + bx) / 2, (ay + by) / 2); } }],
  ['18/12', 'Immeuble transparent quand on passe dessous', 'rendu', () => { const r = M.roads.find(r => r.tu && r.car) || M.roads.find(r => r.tu); if (!r) return; const [x, y] = xy(r.p[0]); let b = null, bd = 1e9; for (let i = 0; i < grid.length; i++) if (grid[i] & UB) { const d = Math.hypot(i % GW - x, (i / GW | 0) - y); if (d < bd) { bd = d; b = [i % GW + 0.5, (i / GW | 0) + 0.5]; } } tpFoot(...(b || [x, y])); }, 0],
  ['18/12', 'Notifications : Hubert Mange, Ding Dông, Taxi Charlotte', 'missions', () => { mission = null; newMission(); }],
  ['18/12', 'Indice : la flèche reste affichée', 'entrees', () => { if (!hard) { hard = opts.difficile = true; hintBtn(); } mission = null; newMission(); banner('Appuie deux fois sur I : la flèche doit rester.', 'Vélocité'); }, 'quand on réappuie, ça disparaît'],
  ['18/12', 'Missions réécrites en classes (rien ne doit changer)', 'missions', () => { mission = null; newMission(); }],
  ['18/12', 'Passages sous les voies (souterrains)', 'monde', () => { const r = M.roads.find(r => r.ug && r.n === 'Avenue de Gilamont') || M.roads.find(r => r.ug && !r.car); if (r) { const [ax, ay] = xy(r.p[0]), [bx, by] = xy(r.p[r.p.length - 1]); tpFoot((ax + bx) / 2, (ay + by) / 2); } }, 0],
  ['18/12', 'Bulles d’action : monter, descendre, garage, ping-pong', 'entrees', () => banner('Approche-toi d’un véhicule ou arrête-toi : une bulle jaune t’indique la touche (ou touche-la sur téléphone).', 'Vélocité')],
  ['18/12', 'Garage : couleur et motifs de ta voiture ou ton vélo', 'vehicules', () => { const g = places.find(p => p.k === 'fuel' && p.curb); const c = vehicles.find(v => v.type === 'car' && !v.ai); if (g && c) { c.x = g.tx; c.y = g.ty; c.vx = c.vy = 0; tpFoot(g.tx, g.ty); player.x = c.x; player.y = c.y; toggleVehicle(); } }],
  ['18/12', 'Joystick : le véhicule va où tu pousses (téléphone)', 'entrees', () => banner('Sur téléphone, pousse le joystick dans la direction voulue : la voiture tourne et y va toute seule.', 'Vélocité')],
  ['18/12', 'Filets de courant sur la Veveyse, sous les ponts', 'rendu', () => { const q = (M.streams || []).filter(r => r.w === 7).flatMap(r => r.p).filter(([x, y]) => x > 0 && x < GW && y > 0 && y < GH).sort((a, b) => b[1] - a[1])[25]; if (q) tpExplore(q[0], q[1], 9); }, 0],
  ['18/12', 'Petits bâtiments sous les arbres (Jardin Doret)', 'rendu', () => tpExplore(...geoXY(46.4617, 6.8362), 7)],
  ['18/12', 'Bulles des passager·ères au-dessus de la voiture', 'rendu', () => { mission = null; newTaxi(); }, 0],
  ['18/12', 'Points de collecte devant l\'entrée (Gingembre Café, Coop Simplon)', 'missions', () => { const g = places.find(p => /Gingembre/.test(p.n)); if (g) tpFoot(g.tx, g.ty + 15); }, 0],
  ['18/12', 'Version téléphone : joystick et boutons', 'entrees', () => { banner('Joystick à gauche, boutons à droite, ☰ pour le menu. En exploration : glisse et pince.', 'Vélocité'); }],
  ['18/12', 'Effets d\'eau sur le lac et la Veveyse', 'rendu', () => tpExplore(...geoXY(46.4588, 6.8418), 4), 0],
  ['18/12', 'Nouveau point de départ', 'monde', () => tpFoot(M.start[0], M.start[1])],
  ['18/12', 'Bois et jardins (coteau des Bosquets, Nestlé)', 'monde', () => tpExplore(...geoXY(46.4655, 6.8475), 3)],
  ['18/12', 'Ponts du train au-dessus des routes (Gilamont)', 'rendu', () => { const b = railPonts.sort((a, c) => Math.hypot(a.x0 - 800, a.y0 - 1700) - Math.hypot(c.x0 - 800, c.y0 - 1700))[0]; if (b) tpExplore((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 7); }],
  ['18/12', 'Passages sous les immeubles', 'monde', () => { const r = M.roads.find(r => r.tu && r.car) || M.roads.find(r => r.tu); if (r) tpFoot(...xy(r.p[0])); }, 0],
  ['18/12', 'Garage : bouton « modifier » et voiture visible à côté du panneau', 'vehicules', () => JOURNAL.find(j => /Garage : couleur/.test(j.t()))?.go()],
  ['18/12', 'Mode difficile : indice (I) qui rend la flèche, +60 % sans indice', 'missions', () => { if (!opts.difficile) menuAct('difficile'); }, 0],
  ['18/12', 'Les passant·es parlent du lac, de la météo et du coucher du soleil', 'pietons', () => { newsBag = [...LIVE]; newsT = 0; }],
  ['18/12', 'Ping-pong : indications pour trouver la table', 'missions', () => { mission = null; newPong(true); }],
  ['18/12', 'Cimetière de Saint-Martin : plus de trafic dans les allées, toi tu passes', 'monde', () => tpExplore(1054, 1690, 6)],
  ['18/12', 'Véhicule à peine visible sous les arbres', 'rendu', () => tpExplore(261, 1926, 11)],
  ['18/12', 'Porches dessinés dans les façades', 'rendu', () => { const r = M.roads.find(r => r.tu && r.car) || M.roads.find(r => r.tu); if (r) { const [x, y] = xy(r.p[0]); tpExplore(x - 30, y + 25, 11); } }],
  ['18/12', 'Phares et lampadaires cachés par les arbres et les ponts (nuit)', 'rendu', () => { opts.nuit = true; saveOpts(); dayT = 300; tpExplore(261, 1926, 9); }],
  ['18/12', 'Jardins des villas vus du ciel (orthophoto swisstopo)', 'monde', () => tpExplore(1750, 900, 3.5)],
  ['18/12', 'Nouvelle Place du Marché (plan VWA) et travaux autour', 'monde', () => { if (MARCHE) { const [x, y] = MARCHE.at(0, 0); tpExplore(x, y, 4.5); } }],
  ['18/12', 'Ping-pong : on t\'appelle, approche-toi', 'missions', () => { const t = tables.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (t) tpFoot(t.x + 12, t.y); }],
  ['18/12', 'Plats selon le resto (plus de fondue chez l\'Indien)', 'missions', () => { mission = null; newMission(); }],
  ['18/12', 'Nestlé : le sachet mystérieux', 'missions', () => { mission = null; special('nestle'); }],
  ['18/12', 'Œuvres d\'art entre musées', 'missions', () => { mission = null; special('art'); }],
  ['18/12', 'Matériel de scène vers un théâtre', 'missions', () => { mission = null; special('scene'); }],
  ['18/12', 'Fleurs au cimetière', 'missions', () => { mission = null; special('fleurs'); }],
  ['18/12', 'Pause chez Vélocité', 'missions', () => { mission = null; pauseAt = deliveries - 3; newMission(); }],
  ['18/12', 'Voiture volée : le conducteur tombe', 'simulation', () => { const c = vehicles.filter(v => v.ai && v.type === 'car').sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (c) { tpFoot(c.x, c.y); player.x = c.x; player.y = c.y; toggleVehicle(); } }],
  ['18/12', 'Exploration : nom et adresse sous le viseur', 'rendu', () => tpExplore(player.x, player.y, 6)],
  ['18/12', 'Trains en temps réel (départs de la gare)', 'rendu', () => { const [x, y] = GARE.split(',').map(Number); tpFoot(x, y); banner(`Gare de Vevey : ${trainsLive ? 'horaires en direct' : 'pas de réseau, horaire type'}. Les trains passent avec leur ligne et leur destination.`, 'Vélocité'); }],
  ['18/12', 'Eau de la Veveyse', 'monde', () => { const w = (M.water || []).sort((a, b) => b.p.length - a.p.length)[0]; if (w) { const q = w.p[w.p.length >> 1]; tpExplore(q[0], q[1], 4); } else banner('Pas encore de données d\'eau'); }],
  ['18/12', 'Téléportation depuis l\'exploration (Entrée)', 'entrees', () => { tpExplore(player.x, player.y, 6); banner('Vise une voiture avec le viseur et appuie sur Entrée pour monter dedans.', 'Vélocité'); }],
  ['18/12', 'Génio Délices : « Salut, salut ! »', 'pietons', () => { const g = peds.find(p => p.fixed); if (g) tpFoot(g.x + 14, g.y); }],
  ['18/12', 'Les passants parlent du Vibiscum', 'pietons', () => { const p = peds.filter(p => !p.fixed && !p.hail).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (p) say(p, VIBISCUM[Math.random() * VIBISCUM.length | 0], 6); }],
  ['18/12', 'Actualité de Vevey dans les bulles', 'pietons', () => { const p = peds.filter(p => !p.fixed && !p.hail).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0]; if (p) say(p, newsLine(), 6); }],
  ['18/12', 'Toute la ville de Vevey', 'monde', () => tpExplore(GW / 2, GH / 2, 0.9)],
  ['18/12', 'Ping-pong : défi à la table', 'missions', () => { mission = null; newPong(true); }],
  ['18/12', 'Missions taxi', 'missions', () => { mission = null; newTaxi(); }],
  ['18/12', 'Mode nuit', 'rendu', () => { opts.nuit = true; saveOpts(); dayT = 300; }],
  ['18/12', 'Notifications façon téléphone', 'missions', () => banner('Ceci est une notification de test. Les missions arrivent comme ça.', 'Vélocité')],
  ['18/12', 'Rues piétonnes sous les routes', 'monde', () => { const r = carRoads.find(r => r.pz); if (r) { const [x, y] = xy(r.p[0]); tpExplore(x, y, 7); } }],
  ['18/12', 'Cheminées moins nombreuses et orientées', 'monde', () => tpExplore(player.x, player.y, 9)],
  ['18/12', 'Vélo : cercle jaune, sans contour', 'rendu', () => { const b = vehicles.filter(v => v.type === 'bike' && !v.ai).sort((a, c) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(c.x - player.x, c.y - player.y))[0]; if (b) { tpFoot(b.x, b.y); player.x = b.x; player.y = b.y; toggleVehicle(); } }],
  ['17/12', 'Missions absurdes : « ne renverse pas »', 'missions', () => { mission = null; newMission('renverse'); }],
  ['17/12', 'Voitures redessinées par modèles', 'rendu', () => { const c = vehicles.find(v => v.type === 'car' && !v.ai && Math.hypot(v.x - player.x, v.y - player.y) < 300) || vehicles.find(v => v.type === 'car'); tpExplore(c.x, c.y, 14); }],
].map(([d, t, p, go, rem], i) => ({ id: 'j' + i, t: () => `${d} · ${t}`, p, go, rem })); // p : partie du jeu = fichier jeu/<p>.js ; rem : ta remarque, reprise ici (V2), ou 0 = remplacée par une V2 (archivée)
JOURNAL.push({ id: 'retour', t: () => '← Retour au menu' });
// lien direct depuis la page de relecture : …/#nouveaute=<slug du titre>
const slugs = new Map(), slug = t => slugs.get(t) ?? (slugs.set(t, slug0(t)), slugs.get(t)), slug0 = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
{ const h = decodeURIComponent(location.hash).match(/nouveaute=([\w-]+)/); const j = h && JOURNAL.find(j => j.go && slug(j.t().replace(/^\S+ · /, '')) === h[1]);
  if (j) setTimeout(() => menuAct(j.id), 300); }
const AVIS_URL = 'https://claude.ai/artifact/M85WYWTJsR3xt4Xyn59c3x#avis';
// panneau latéral des nouveautés : reste ouvert une fois une nouveauté choisie, on passe à la suivante d'un clic
// retours de relecture tapés dans le panneau (version locale seulement) : localStorage rr-revue {slug: {v: ok|no, txt}}
const revue = r => { try { if (r) { localStorage.setItem('rr-revue', JSON.stringify(r)); clearTimeout(revue.t); revue.t = setTimeout(revueEnvoi, 1500); } /* copie au relais (multi.js) : Claude la lit sans copier-coller */ return revue.c = r || revue.c || JSON.parse(localStorage.getItem('rr-revue') || '{}'); } catch { return r || {}; } };
function sidePanel(cur, fold) {
  let d = document.getElementById('nouv');
  if (!d) { d = document.createElement('div'); d.id = 'nouv'; document.body.appendChild(d); if (TOUCH) d.dataset.f = 1; // téléphone : replié en barre « ‹ nouveauté › » en bas, entre joystick et boutons
    d.style.cssText = (TOUCH ? 'left:50%;transform:translateX(-50%);bottom:calc(56px + env(safe-area-inset-bottom));width:min(380px,52vw);max-height:calc(100% - 120px);font:13px system-ui;'
      : 'right:8px;top:60px;width:270px;max-height:calc(100% - 120px);font:12px system-ui;') + 'position:fixed;overflow:auto;background:rgba(10,10,14,.85);color:#eee;border:1px solid #444;border-radius:8px;padding:6px;z-index:5;user-select:none;-webkit-user-select:none';
    d.addEventListener('pointerdown', e => { if (!/TEXTAREA|BUTTON/.test(e.target.tagName)) e.preventDefault(); e.stopPropagation(); });
    d.addEventListener('keydown', e => e.stopPropagation()); d.addEventListener('keyup', e => e.stopPropagation()); }
  if (fold != null) { if (fold) d.dataset.f = 1; else delete d.dataset.f; }
  const tout = JOURNAL.filter(j => j.go), cj = tout.find(j => j.id === cur), js = tout.filter(j => !archive(j)), arch = tout.filter(archive), V2 = '<b style="background:#ffd23a;color:#111;border-radius:4px;padding:0 4px;font-size:10px">V2</b> ';
  const nav = `<div style="display:flex;align-items:center;gap:6px"><span data-n="-1" style="padding:4px 10px;font-size:18px;cursor:pointer">‹</span><span data-r style="flex:1;text-align:center;color:#ffd23a;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cj ? (cj.rem ? V2 : '') + cj.t() : '📰 Nouveautés'}</span><span data-n="1" style="padding:4px 10px;font-size:18px;cursor:pointer">›</span><span data-x style="padding:4px 6px;cursor:pointer">✕</span></div>`;
  const R = revue(), key = j => slug(j.t().replace(/^\S+ · /, '')), mark = j => ({ ok: ' ✅', no: ' ✏️' })[R[key(j)]?.v] || '';
  const avis = cj ? (r => `<div style="padding:6px;border-top:1px solid #444;margin-top:4px">${cj.rem ? `<div style="color:#bbb;margin-bottom:6px">Ta remarque : « ${cj.rem} »</div>` : ''}<div style="display:flex;gap:6px"><button data-v="ok" style="flex:1;padding:6px;border-radius:6px;border:0;cursor:pointer;background:${r.v === 'ok' ? '#38d16a' : '#333'};color:${r.v === 'ok' ? '#111' : '#eee'}">✓ C'est bon</button><button data-v="no" style="flex:1;padding:6px;border-radius:6px;border:0;cursor:pointer;background:${r.v === 'no' ? '#ff6a55' : '#333'};color:${r.v === 'no' ? '#111' : '#eee'}">✎ À revoir</button></div>
    <textarea data-txt placeholder="Ce qu'il faudrait changer…" style="width:100%;box-sizing:border-box;margin-top:6px;min-height:52px;background:#1b1d20;color:#eee;border:1px solid #555;border-radius:6px;font:13px system-ui;padding:6px">${(r.txt || '').replace(/</g, '&lt;')}</textarea>
    <button data-copy style="width:100%;margin-top:4px;padding:6px;border-radius:6px;border:0;background:#ffd23a;color:#111;cursor:pointer">📋 Copier tous mes retours</button></div>`)(R[key(cj)] || {}) : '';
  const ligne = j => `<div data-j="${j.id}" style="padding:${TOUCH ? 8 : 5}px 6px;border-radius:5px;cursor:pointer;${j.id === cur ? 'background:rgba(255,210,58,.25);color:#ffd23a' : ''}">${j.rem ? V2 : ''}${j.t()}${mark(j)}</div>`;
  d.innerHTML = nav + avis + (d.dataset.f ? '' : js.map(ligne).join('') + (arch.length ? `<div data-a style="padding:8px 6px;color:#aaa;cursor:pointer">🗄 Archives (${arch.length}) ${d.dataset.arch ? '▾' : '▸'}</div>${d.dataset.arch ? arch.map(ligne).join('') : ''}` : ''));
  const ta = d.querySelector('[data-txt]'); if (ta) ta.oninput = () => { const r = revue(); (r[key(cj)] ||= {}).txt = ta.value; revue(r); };
  const go = j => { sidePanel(j.id, TOUCH ? 1 : null); j.go(); };
  d.onclick = e => { const t = e.target.closest('[data-j],[data-x],[data-r],[data-n],[data-v],[data-copy],[data-a]'); if (!t) return; if (t.dataset.x != null) return d.remove();
    if (t.dataset.a != null) { if (d.dataset.arch) delete d.dataset.arch; else d.dataset.arch = 1; return sidePanel(cur); }
    if (t.dataset.v) { const r = revue(), o = (r[key(cj)] ||= {}); o.v = o.v === t.dataset.v ? null : t.dataset.v; revue(r); return sidePanel(cur); }
    if (t.dataset.copy != null) { const r = revue(); const txt = js.map(j => { const o = r[key(j)]; return j !== cj && archive(j) ? '' : o && (o.v || o.txt) ? `- ${j.p ? '[' + j.p + '] ' : ''}${j.t()} : ${o.v === 'ok' ? 'bon' : o.v === 'no' ? 'à revoir' : ''}${o.txt ? ' — ' + o.txt : ''}` : ''; }).filter(Boolean).join('\n');
      if (!txt) { t.textContent = 'Aucun retour pour l’instant'; return; }
      const all = 'Riviera Rodéo, mes retours :\n' + txt, ok = () => { t.textContent = '✓ Copié, colle-le à Claude'; };
      const vieux = () => { // http (HP de la maison) : navigator.clipboard n'existe pas hors https, on passe par une zone de texte
        const a = document.createElement('textarea'); a.value = all; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(a);
        a.select(); a.setSelectionRange(0, all.length); const c = document.execCommand('copy'); a.remove(); c ? ok() : (t.textContent = 'Copie refusée'); };
      navigator.clipboard ? navigator.clipboard.writeText(all).then(ok, vieux) : vieux(); return; }
    if (t.dataset.r != null) return sidePanel(cur, !d.dataset.f);
    if (t.dataset.n) { const n = +t.dataset.n, k = tout.indexOf(cj), L = n > 0 ? js : [...js].reverse(), s = L.find(j => (tout.indexOf(j) - k) * n > 0) || L[0]; return s && go(s); }
    go(JOURNAL.find(j => j.id === t.dataset.j)); };
}
sound.muted = !opts.son;
function menuAct(id) {
  if (id === 'journal' && TOUCH) { showHelp = false; started = true; page = 0; return sidePanel(null, 0); } // téléphone : liste qui défile
  if (id === 'journal') { page = 1; sel = 0; return; }
  if (id === 'reglages') { page = 2; sel = 0; return; }
  if (id === 'avis') { const a = document.createElement('a'); a.href = AVIS_URL; a.target = '_blank'; a.rel = 'noopener'; a.click(); return; }
  if (id === 'retour') { page = 0; sel = 0; return; }
  if (id[0] === 'j' && id.length < 4) { const j = JOURNAL.find(j => j.id === id); page = 0; showHelp = false; started = true; if (!window.PUBLIC) sidePanel(j.id); return j.go(); }
  if (id === 'jouer') { showHelp = false; started = true; return; }
  if (id === 'explore') {
    ex.on = showHelp ? true : !ex.on; Object.assign(ex, { x: cam.x, y: cam.y, z: Math.min(cam.z, 6) }); showHelp = false; started = true; page = 0;
    return banner(ex.on ? (TOUCH ? 'Exploration : glisse pour bouger, pince pour zoomer' : 'Exploration : flèches ou souris pour bouger, molette pour zoomer, C pour revenir') : 'Retour au jeu');
  }
  if (id === 'skate') { showHelp = false; started = true; ex.on = false; return sortirSkate(); }
  if (id === 'commandes') { showKeys = !showKeys; return; }
  opts[id] = !opts[id]; saveOpts();
  if (id === 'hd') { qual = 1; resize(); }
  if (id === 'son' && sound.muted === opts.son) sound.toggle();
  if (id === 'difficile') { hard = opts.difficile; hintBtn(); if (!showHelp) banner(hard ? 'Mode difficile : trouve les adresses toi-même' : 'Mode normal : la flèche te guide'); }
}
function menuKey(code) {
  if (['ArrowUp', 'KeyW'].includes(code)) sel = (sel + L().length - 1) % L().length;
  else if (['ArrowDown', 'KeyS'].includes(code)) sel = (sel + 1) % L().length;
  else if (['Enter', 'Space', 'KeyE', 'ArrowLeft', 'ArrowRight'].includes(code)) { menuAct(L()[sel].id); sound.clic(); }
  else if (['Escape', 'KeyH'].includes(code)) { if (page) { page = 0; sel = 0; } else { showHelp = false; started = true; } }
}
function menuClick(x, y) { const r = menuRows.find(r => y > r.y0 && y < r.y1 && x > r.x0 && x < r.x1); if (r) { sel = r.i; menuAct(L()[r.i].id); } }
const INTRO = ['Bienvenue à Vevey ! Tu es coursier·ère chez Vélocité.', 'Livre plats, fleurs, œuvres d\'art et sachets mystérieux', 'dans la vraie ville. Emprunte une voiture, un vélo, un bateau…', 'ou promène-toi librement et découvre les commerces.'];
function manetteDessin(cx, y0) { // même correspondance que manette() dans entrees.js ; un bouton appuyé s'allume
  const cy = y0 + 200, on = n => padVus.split(' ').includes(String(n)), g = '#262a33', c = ctx;
  c.save(); c.textBaseline = 'middle';
  c.fillStyle = '#4d5462'; c.beginPath(); c.roundRect(cx - 120, cy - 62, 240, 84, 26); c.fill(); for (const k of [-1, 1]) { c.beginPath(); c.ellipse(cx + 88 * k, cy + 32, 36, 52, -0.35 * k, 0, 7); c.fill(); } // corps et poignées
  const bt = (n, f) => { c.fillStyle = on(n) ? '#ffd23a' : g; f(); };
  bt(6, () => c.fillRect(cx - 105, cy - 84, 40, 12)); bt(4, () => c.fillRect(cx - 107, cy - 70, 44, 7)); bt(7, () => c.fillRect(cx + 65, cy - 84, 40, 12)); bt(5, () => c.fillRect(cx + 63, cy - 70, 44, 7)); // L2 L1 R2 R1
  bt(17, () => { c.beginPath(); c.roundRect(cx - 44, cy - 58, 88, 42, 6); c.fill(); }); // pavé tactile
  bt(8, () => { c.beginPath(); c.roundRect(cx - 62, cy - 58, 9, 16, 4); c.fill(); }); bt(9, () => { c.beginPath(); c.roundRect(cx + 53, cy - 58, 9, 16, 4); c.fill(); }); // Share, Options
  for (const [n, dx, dy] of [[12, 0, -1], [13, 0, 1], [14, -1, 0], [15, 1, 0]]) bt(n, () => c.fillRect(cx - 85 + dx * 13 - 6, cy - 22 + dy * 13 - 6, 12, 12)); // croix
  c.fillStyle = g; c.fillRect(cx - 91, cy - 28, 12, 12);
  for (const [n, dx, dy, s, col] of [[3, 0, -20, '△', '#5ad1b0'], [1, 20, 0, '○', '#e8684a'], [0, 0, 20, '✕', '#7fa8ff'], [2, -20, 0, '▢', '#e889c8']]) { const x = cx + 85 + dx, y = cy - 22 + dy; c.fillStyle = on(n) ? '#ffd23a' : '#1c1f26'; c.beginPath(); c.arc(x, y, 10, 0, 7); c.fill(); c.fillStyle = col; c.font = 'bold 12px system-ui'; c.textAlign = 'center'; c.fillText(s, x, y + 1); }
  for (const [n, x] of [[10, cx - 42], [11, cx + 42]]) { c.fillStyle = '#1c1f26'; c.beginPath(); c.arc(x, cy + 14, 17, 0, 7); c.fill(); c.fillStyle = on(n) ? '#ffd23a' : '#4a505d'; c.beginPath(); c.arc(x, cy + 14, 11, 0, 7); c.fill(); } // sticks
  bt(16, () => { c.beginPath(); c.arc(cx, cy + 8, 6, 0, 7); c.fill(); }); // PS
  const lab = [ // [x, y du bouton, côté (-1 gauche, 1 droite, 0 dessus/dessous), y de l'étiquette, bouton, action]
    [cx - 85, cy - 80, -1, y0 + 18, 'L2', 'frein, arrière (S)'], [cx - 85, cy - 67, -1, y0 + 42, 'L1', 'indice (I)'], [cx - 58, cy - 50, -1, y0 + 66, 'Share', 'explorer (C)'],
    [cx - 98, cy - 22, -1, y0 + 178, 'Croix', 'menus, tourner'], [cx - 42, cy + 14, -1, y0 + 300, 'Stick G', 'bouger (flèches)'], [cx - 42, cy + 24, -1, y0 + 324, 'L3', 'courir (Maj)'],
    [cx + 85, cy - 80, 1, y0 + 18, 'R2', 'gaz (W)'], [cx + 85, cy - 67, 1, y0 + 42, 'R1', 'frein à main (Espace)'], [cx + 58, cy - 50, 1, y0 + 66, 'Options', 'menu (H)'],
    [cx + 85, cy - 42, 1, y0 + 120, '△', 'monter, descendre (E)'], [cx + 105, cy - 22, 1, y0 + 148, '○', 'au feu, camion (R)'], [cx + 85, cy - 2, 1, y0 + 176, '✕', 'frein, valider'],
    [cx + 65, cy - 22, 1, y0 + 204, '▢', 'planche (K)'], [cx + 42, cy + 24, 1, y0 + 324, 'R3', 'klaxon (Q)'],
    [cx, cy - 58, 0, y0 + 92, 'Pavé', 'grande carte (M)'], [cx, cy + 14, 0, y0 + 352, 'PS', 'pause (P)']];
  for (const [bx, by, cote, ly, b, t] of lab) {
    const ex = cote < 0 ? 128 : cote > 0 ? 392 : cx; c.strokeStyle = 'rgba(255,210,58,0.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(bx, by); c.lineTo(cote ? bx + (ex - bx) * 0.25 : bx, ly); c.lineTo(ex, ly); c.stroke();
    c.fillStyle = '#ffd23a'; c.beginPath(); c.arc(bx, by, 2, 0, 7); c.fill();
    c.font = 'bold 12px system-ui'; const wb = c.measureText(b).width; c.font = '12px system-ui'; const wt = c.measureText(t).width;
    const x0 = cote < 0 ? 12 : cote > 0 ? 396 + (112 - wb - wt - 5) : cx - (wb + wt + 5) / 2; c.textAlign = 'left';
    if (!cote) { c.fillStyle = '#20232a'; c.fillRect(x0 - 4, ly - 9, wb + wt + 13, 18); }
    c.font = 'bold 12px system-ui'; c.fillStyle = '#ffd23a'; c.fillText(b, x0, ly); c.font = '12px system-ui'; c.fillStyle = '#ddd'; c.fillText(t, x0 + wb + 5, ly); }
  c.textAlign = 'left'; c.font = '11px system-ui'; c.fillStyle = '#888'; c.fillText('Clavier seul : N son · X difficile' + (padVus ? ` · appuyés : ${padVus}` : ''), 12, y0 + 372);
  c.restore();
}
function help() {
  const W = innerWidth, H = innerHeight, bw = 520, rh = 34, top = page ? 100 : 100 + INTRO.length * 19 + 10;
  const bh = top + L().length * rh + (showKeys && page === 2 ? 405 : 0) + 20, sc = Math.min(1, (W - 16) / bw, (H - 16) / bh);
  const X = (W - bw * sc) / 2, Y = Math.max(8, (H - bh * sc) / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(X, Y); ctx.scale(sc, sc);
  box(0, 0, bw, bh);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23a'; ctx.font = 'italic 900 34px system-ui'; ctx.fillText('RIVIERA RODÉO', bw / 2, 38);
  ctx.fillStyle = '#bbb'; ctx.font = '13px system-ui';
  if (page) ctx.fillText(page === 1 ? 'Nouveautés : choisis-en une, le jeu t\'y emmène.' : page === 3 ? 'Modes de jeu' : 'Réglages', bw / 2, 70);
  else { ctx.fillStyle = '#ddd'; ctx.font = '14px system-ui'; INTRO.forEach((t, i) => ctx.fillText(t, bw / 2, 72 + i * 19)); }
  menuRows = [];
  L().forEach((m, i) => {
    const y = top + i * rh, on = m.on && m.on(), hi = i === sel, big = !page;
    if (hi) { ctx.fillStyle = 'rgba(255,210,58,0.18)'; ctx.beginPath(); ctx.roundRect(16, y, bw - 32, rh - 4, 6); ctx.fill(); }
    ctx.textAlign = big ? 'center' : 'left'; ctx.font = (hi || big ? 'bold ' : '') + (big ? '18px' : '16px') + ' system-ui'; ctx.fillStyle = hi ? '#ffd23a' : '#eee';
    ctx.fillText(big ? m.t() : (hi ? '▶ ' : '   ') + m.t(), big ? bw / 2 : 30, y + rh / 2 - 2);
    if (m.on) { // case à cocher
      const cx = bw - 52, cy = y + 6; ctx.strokeStyle = hi ? '#ffd23a' : '#aaa'; ctx.lineWidth = 2; ctx.strokeRect(cx, cy, 20, 20);
      if (on) { ctx.strokeStyle = '#38d16a'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(cx + 4, cy + 10); ctx.lineTo(cx + 9, cy + 15); ctx.lineTo(cx + 17, cy + 4); ctx.stroke(); }
    }
    menuRows.push({ i, x0: X + 16 * sc, x1: X + (bw - 16) * sc, y0: Y + y * sc, y1: Y + (y + rh - 4) * sc });
  });
  if (showKeys && page === 2) manetteDessin(260, top + 10 + L().length * rh); // la manette, des traits vers ce que fait chaque bouton (touche du clavier entre parenthèses)
  ctx.textAlign = 'center'; ctx.fillStyle = '#888'; ctx.font = '12px system-ui';
  ctx.fillText(TOUCH ? 'Touche une ligne pour choisir' : '↑ ↓ pour choisir · Entrée pour valider · Échap pour reprendre', bw / 2, bh - 14);
  ctx.restore(); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
}

// ---------- vérifications au démarrage ----------
const water = grid.reduce((s, c) => s + (c & WATER ? 1 : 0), 0) / grid.length;
console.assert(water > 0.03 && water < 0.6, 'part de lac bizarre', water);
console.assert(onRoad(player.x, player.y), 'départ hors de la route');
console.assert(vehicles.filter(o => o.ai).length >= 15, 'pas assez de trafic');
console.assert(vehicles.some(o => !o.ai && o.type !== 'boat' && Math.hypot(o.x - player.x, o.y - player.y) < 40), 'pas de voiture près du départ');
console.assert(vehicles.filter(o => o.type === 'boat').length >= 3, 'pas assez de bateaux');
console.assert(peds.length > 50 && sources.length > 20, 'monde trop vide');
console.log('monde ok', { lac: water.toFixed(2), trafic: vehicles.filter(o => o.ai).length, garees: vehicles.filter(o => !o.ai && o.type !== 'boat').length,
  bateaux: vehicles.filter(o => o.type === 'boat').length, pietons: peds.length, commerces: sources.length });
window.__jeu = { get qual() { return qual; }, get dpr() { return dpr; }, places, LIVE, newsLine, tables, special, get NESTLE() { return NESTLE; }, garePt, VELO, JOURNAL, menuAct, get ex() { return ex; }, teleport, get departs() { return departs; }, ROUTES, trainsVisibles, set dayT(v) { dayT = v; }, newPong, newTaxi, tables, get notifs() { return notifs; }, set mission(m) { mission = m; }, pongHit, busLines, snap, shortest, lineRoute,  player, vehicles, peds, keys, get mission() { return mission; }, toggleVehicle, update };

let last = performance.now();
function frame(now) {
  const t0 = performance.now(); // Safari : now (horodatage rAF) peut précéder l'appel de plusieurs ms, ce qui faisait baisser la qualité à tort
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  requestAnimationFrame(frame); // demandée d'abord : une erreur ne fige plus le jeu
  try { if (!paused && !showHelp) update(dt); else { garageBtn.style.display = 'none'; if (showHelp) radio.stop(); } // en pause (P), la radio continue // pas de bulle d'action sur le menu ou la pause
  } finally { render(); if (started && !showHelp && !paused) qualite(performance.now() - t0); } // résolution automatique (rendu.js)
}
requestAnimationFrame(frame);
