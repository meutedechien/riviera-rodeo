'use strict';
// Riviera Rodéo — missions, messages et son (partie 4/8, voir CLAUDE.md)
// ---------- missions : livraisons entre vrais commerces ----------
// [motif, [objet, contrainte, cri]...] ; contraintes : renverse (jauge qui baisse dans les virages et les chocs),
// casse (un choc et c'est fini), presse (moins de temps), vivant (ça parle pendant le trajet)
const CARGO = [
  [/bakery|pastry/, [['une fournée de croissants'], ['un gâteau de mariage à cinq étages', 'casse'], ['une baguette de deux mètres'], ['une tresse encore tiède', 'presse']]],
  [/^restaurant$/, [['deux plats du jour', 'presse'], ['une tarte maison'], ['un plateau de desserts', 'casse'], ['une marmite de soupe du jour', 'renverse']]],
  [/fast_food/, [['un menu à emporter', 'presse'], ['un seau de frites', 'renverse']]],
  [/^cafe$/, [['un thermos de café bouillant', 'renverse'], ['une tour de tasses en porcelaine', 'casse'], ['le chat du café, qui a fugué', 'vivant', ['Miaou !', 'Mrrraou…', 'Pfffft !']]]],
  [/^(bar|pub)$/, [['un fût de bière', 'renverse'], ['36 verres à pied', 'casse'], ['un client endormi', 'vivant', ['Zzz…', 'Encore une petite…', 'On est où ?']]]],
  [/pharmacy|chemist/, [['des médicaments urgents', 'presse'], ['un squelette de démonstration', 'casse']]],
  [/florist/, [['un bouquet de roses', 'casse'], ['un cactus géant'], ['une plante carnivore affamée', 'vivant', ['Grrr…', 'J\'ai faim !', 'Miam ?']]]],
  [/books|library/, [['une pile de romans'], ['un dictionnaire de 12 kilos']]],
  [/clothes|boutique/, [['une robe de mariée', 'presse'], ['un costume de Père Noël', 'presse']]],
  [/hairdresser|beauty/, [['une perruque de concours'], ['un caniche fraîchement toiletté', 'vivant', ['Wouf !', 'Pas les cheveux !', 'Wouf wouf !']]]],
  [/^bank$/, [['une mallette scellée'], ['un sac de pièces de 5 centimes']]],
  [/supermarket|convenience|butcher/, [['des courses'], ['36 œufs bio', 'casse'], ['un aquarium avec un poisson rouge', 'renverse'], ['une meule de raclette']]],
  [/ice_cream/, [['des glaces qui fondent', 'presse']]],
  [/kiosk/, [['les journaux du jour', 'presse'], ['un billet de loto (gagnant ?)']]],
  [/post_office/, [['un colis qui fait tic-tac', 'casse'], ['une lettre d\'amour recommandée']]],
  [/hotel/, [['la valise d\'une star'], ['un plateau du room service', 'renverse']]],
  [/theatre|cinema/, [['des costumes de scène'], ['un acteur en retard', 'vivant', ['Plus vite, j\'entre en scène !', 'Mes répliques !', 'Être ou ne pas être…']]]],
  [/jewelry|watch/, [['une bague de fiançailles', 'casse']]],
  [/bicycle/, [['une roue de vélo']]],
  [/chocolate|confectionery/, [['des pralinés', 'presse'], ['une fontaine à chocolat pleine', 'renverse']]],
  [/wine|alcohol/, [['des caisses de chasselas', 'casse'], ['une bonbonne de vin chaud', 'renverse']]],
  // ajoutés le 21/12 pour les partenaires Ding Dông ; 'gros' = vélo cargo, remorque, camionnette ou camion obligatoire
  [/florist|garden_centre|doityourself/, [['un sapin de Noël de trois mètres', 'gros'], ['une haie de buis en pots', 'gros']]],
  [/theatre|music_venue/, [['une contrebasse dans sa housse', 'gros']]],
  [/musical_instrument|music_school/, [['un piano droit', 'gros'], ['une contrebasse dans sa housse', 'gros'], ['un tuba qui fait des bruits', 'vivant', ['Pouêt !', 'Prrrout…', 'Pouêêêt ?']]]],
  [/interior_decoration|furniture|antiques|second_hand/, [['une armoire vaudoise', 'gros'], ['un lustre en cristal', 'casse'], ['une tête de cerf en peluche']]],
  [/optician|hearing_aids/, [['des lunettes sur mesure', 'presse'], ['un appareil auditif réglé pile pour ce soir', 'presse'], ['des lunettes de soleil de glacier']]],
  [/outdoor|sports/, [['une tente quatre places'], ['des skis de randonnée', 'gros'], ['une corde d\'escalade de 80 mètres']]],
  [/deli|cheese|greengrocer|tea|coffee/, [['un panier de produits du coin'], ['une meule de gruyère', 'gros'], ['du thé en vrac qui sent très fort'], ['un pot de miel qui coule', 'renverse']]],
  [/gift|toys/, [['un jeu de société géant'], ['un cheval à bascule', 'gros'], ['une boîte de 5000 pièces de puzzle', 'renverse']]],
  [/pet/, [['un sac de croquettes de 15 kilos'], ['un hamster en vacances', 'vivant', ['Couic !', 'Couic couic ?', '…']]]],
  [/computer|electronics|video_games/, [['un ordinateur réparé', 'casse'], ['une console rétro dans son carton d\'origine', 'casse']]],
  [/rental/, (typeof BOB !== 'undefined' ? BOB : ['Perceuse visseuse']).map(o => [`le prêt « ${o} »`])], // 1800 trucs : vrais objets du catalogue
  [/tailor|dressmaker|sewing|fabric|bookbinder|craft/, [['un costume retouché', 'presse'], ['un livre ancien relié à la main', 'casse'], ['une robe brodée pour un mariage', 'presse']]],
  [/hardware|paint/, [['un bidon de peinture', 'renverse'], ['une échelle de quatre mètres', 'gros'], ['une boîte de 1000 vis']]],
  [/marketplace|social_facility/, [['des cageots de légumes', 'gros'], ['un carton de courses pour une famille'], ['un panier garni']]],
];
// restos : le plat dépend de la cuisine (tag OSM cuisine, sinon le nom) ; la fondue seulement chez les Suisses
const CUISINE = [
  [/pizz|italian|pasta|trattoria|osteria/, [['trois pizzas', 'presse'], ['une pizza de 60 centimètres'], ['des lasagnes brûlantes', 'renverse']]],
  [/kebab|döner|doner|turkish|kebap/, [['des kebabs encore chauds', 'presse'], ['une assiette de falafels'], ['un dürüm sauce blanche', 'renverse']]],
  [/lebanese|greek|syrian|middle_eastern|liban|damas|mezz/, [['un plateau de mezzés'], ['un seau de houmous', 'renverse'], ['des baklavas qui collent']]],
  [/indian|nepal|pakistan|curry|tandoor|himalaya|masala|bombay|delhi/, [['un butter chicken', 'renverse'], ['une pile de naans au fromage'], ['un curry très, très épicé', 'presse']]],
  [/japanese|sushi|ramen|japon|izakaya/, [['un plateau de sushis', 'casse'], ['un bol de ramen', 'renverse']]],
  [/chinese|asian|thai|vietnam|korean|wok|pho|bao|dim.?sum/, [['des nouilles sautées'], ['une soupe pho bouillante', 'renverse'], ['des raviolis vapeur', 'presse']]],
  [/burger|american|steak|grill|smash/, [['une tour de burgers', 'presse'], ['un seau de frites', 'renverse']]],
  [/regional|swiss|fondue|raclette|chalet|vaudois|caveau|carnotzet|french|brasserie/, [['une fondue moitié-moitié', 'renverse'], ['un caquelon de soupe aux pois', 'renverse'], ['un plateau de filets de perche'],
    ['une raclette pour huit'], ['un homard vivant', 'vivant', ['Clac clac !', 'Tu vas où là ?', 'Je pince !']]]],
  [/mexican|latin|brazil|tex|taco|burrito/, [['des tacos', 'presse'], ['un bol de guacamole', 'renverse']]],
  [/portuguese|spanish|tapas|paella/, [['une paella géante', 'renverse'], ['des pastéis de nata', 'casse']]],
  [/crepe|crêpe|galette/, [['une pile de crêpes'], ['des galettes complètes', 'presse']]],
  [/sandwich|salad|bagel|deli|poke/, [['des sandwichs pour tout un bureau'], ['un saladier géant', 'renverse']]],
  [/coffee|café/, [['un thermos de café bouillant', 'renverse'], ['des croissants pour une réunion']]],
];
const cargoFor = p => (/^(restaurant|fast_food)$/.test(p.k) && CUISINE.find(c => c[0].test((p.c || '') + ' ' + p.n.toLowerCase()))) || (m => m.length ? [m[0][0], m.flatMap(c => c[1])] : undefined)(CARGO.filter(c => c[0].test(p.k))); // toutes les lignes qui vont (fleuriste : bouquets + sapin)
// point de collecte devant l'entrée : sur la rue de l'adresse, au droit du numéro (EGID), pas dans la cour intérieure
const ADDR = new Map(); for (const [x, y, a] of M.addr || []) { const k = a.replace(/\.\d+$/, ''); if (!ADDR.has(k)) ADDR.set(k, [x, y]); }
const STREETS = new Map(); for (const r of M.roads) if (r.n) (STREETS.get(r.n) || STREETS.set(r.n, []).get(r.n)).push(r);
function frontSpot(p) {
  const m = /^(.*?)\s+\d+\w?(\.\d+)?$/.exec(p.a || ''), rs = m && STREETS.get(m[1]); if (!rs) return null;
  let [ax, ay] = ADDR.get(p.a.replace(/\.\d+$/, '')) || [p.x, p.y]; if (Math.hypot(ax - p.x, ay - p.y) > 80) [ax, ay] = [p.x, p.y]; // adresse OSM douteuse : on garde le point du commerce
  let best = null, bd = 70;
  for (const r of rs) for (let i = 1; i < r.p.length; i++) {
    const [x1, y1] = xy(r.p[i - 1]), [x2, y2] = xy(r.p[i]), dx = x2 - x1, dy = y2 - y1, t = clamp(((ax - x1) * dx + (ay - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const qx = x1 + dx * t, qy = y1 + dy * t, d = Math.hypot(ax - qx, ay - qy); if (d < bd) { bd = d; best = [qx, qy, r.w]; }
  }
  if (!best || !walkable(best[0], best[1])) return null;
  let [qx, qy, w] = best; const d = Math.hypot(ax - qx, ay - qy) || 1; // on se pousse vers le bâtiment, jusqu'au trottoir
  for (let k = 0.5; k < Math.min(d, w / 2 + 1.5); k += 0.5) { const x = qx + (ax - qx) / d * k, y = qy + (ay - qy) / d * k; if (!walkable(x, y)) break; best = [x, y]; }
  return best;
}
// bord de la route carrossable la plus proche (rmax m) : on y ramasse les gens et les colis sans quitter la voiture
function curbSpot(x, y, rmax) {
  let best = null, bd = rmax;
  for (const r of carRoads) for (let i = 1; i < r.p.length; i++) {
    const [x1, y1] = xy(r.p[i - 1]), [x2, y2] = xy(r.p[i]); if (Math.min(x1, x2) - bd > x || Math.max(x1, x2) + bd < x || Math.min(y1, y2) - bd > y || Math.max(y1, y2) + bd < y) continue;
    const dx = x2 - x1, dy = y2 - y1, t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1), qx = x1 + dx * t, qy = y1 + dy * t, d = Math.hypot(x - qx, y - qy);
    if (d < bd && walkable(qx, qy)) { bd = d; best = [qx, qy, r.w]; }
  }
  if (!best) return null;
  const [qx, qy, w] = best, d = bd || 1; let out = [qx, qy]; // vers le trottoir côté adresse, en restant sur la chaussée
  for (let k = 0.5; k < Math.min(d, w / 2 - 0.5); k += 0.5) { const px = qx + (x - qx) / d * k, py = qy + (y - qy) / d * k; if (!onRoad(px, py)) break; out = [px, py]; }
  return out;
}
// où l'on peut se présenter : au bord de la route (en voiture), à la porte sur la rue, ou à la porte dans la cour ; n'importe lequel compte
const ouvert = accessibles(sx, sy);
function reperes(p) {
  const rue = (s => s && ouvert(...s) ? s : null)(frontSpot(p)), porte = nearest(p.x, p.y, ouvert, 40), d = s => Math.hypot(s[0] - p.x, s[1] - p.y); if (!rue && !porte) return null;
  const pied = rue && (!porte || d(rue) < d(porte) + 8) ? rue : porte, auto = curbSpot(...(rue || porte), 45) || pied;
  let lieu = ''; if (pied === porte && /\d/.test(p.a || '') && M.roads.length && !M.roads.some(r => r.n && r.p.some((q, i) => i && (() => { const [ax, ay] = xy(r.p[i - 1]), [bx, by] = xy(q), dx = bx - ax, dy = by - ay, t = clamp(((pied[0] - ax) * dx + (pied[1] - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(ax + dx * t - pied[0], ay + dy * t - pied[1]) < r.w / 2 + 8; })()))) {
    let murs = 0; for (let k = 0; k < 12; k++) for (let m = 2; m < 25; m++) if (cell(pied[0] + Math.cos(k * 0.5236) * m, pied[1] + Math.sin(k * 0.5236) * m) & BUILD) { murs++; break; }
    lieu = murs > 8 ? 'dans la cour' : 'en retrait de la rue'; }
  return { tx: auto[0], ty: auto[1], curb: auto !== pied, auto, pied, spots: [auto, pied, rue, porte].filter(Boolean), lieu };
}
const ecart = l => Math.min(...(l.spots || [[l.tx, l.ty]]).map(s => Math.hypot(s[0] - player.x, s[1] - player.y))); // distance du joueur à l'entrée la plus proche
const places = M.pois.map(p => {
  if (!dansVevey(p.x, p.y)) return null; // on reste à Vevey : rien à La Tour-de-Peilz, Corsier ni Corseaux
  const pts = reperes(p); if (!pts) return null;
  if (/</.test(p.a || '')) p = { ...p, a: '' }; // adresse polluée par du HTML dans la source
  return { ...p, ...pts, cargo: cargoFor(p) };
}).filter(Boolean);
const sources = places.filter(p => p.cargo);
const recent = [];
let mission = null, money = 0, deliveries = 0, missionWait = 1.5;
// ---------- classes : une mission = un objet (les champs gardent leurs noms : rendu, menu, entrees, simulation les lisent) ----------
// Mission = livraison en deux temps (stage 0 : aller chercher, stage 1 : livrer) ; les sous-classes ne changent que ce qui diffère
class Mission {
  constructor(f) { Object.assign(this, { kind: '', lvl: 100, stage: 0, time: 0 }, f); }
  get app() { return 'Véloticé'; } // expéditeur des notifications
  cible() { return this.stage ? this.to : this.from; }
  texteTemps() { return `Trop tard ! « ${this.to.n} » ne veut plus ${this.item}.`; }
  contrainte(dt) { return false; } // true si la contrainte a fait échouer la course
  pret() { return true; } // conditions pour prendre / livrer (taxi : voiture arrêtée)
  step(dt) {
    const d = ecart(this.cible());
    if (this.stage === 1) {
      this.time -= dt;
      if (this.time <= 0) return this.echec(this.texteTemps());
      if (this.contrainte(dt)) return;
      if (this.cris && (this.criT -= dt) <= 0) { this.criT = rnd(4, 8); player.say = pick(this.cris); player.sayT = 3; } // la bulle sort de la voiture
    }
    if (d > 7 || !this.pret()) return;
    this.stage === 0 ? this.prise() : this.livree();
  }
  prise() { // 0 -> 1 : colis (ou client) à bord, le chrono démarre
    const dist = Math.hypot(this.to.tx - this.from.tx, this.to.ty - this.from.ty);
    this.stage = 1; this.time = Math.round((25 + dist / 6) * (hard ? 1.6 : 1) * (this.kind === 'presse' ? 0.7 : 1)); this.dist = dist;
    banner(`${this.txt[1]}${hard && this.to.a ? ', ' + this.to.a : ''}${{ casse: ' (fragile !)', renverse: ' (ne renverse pas !)', presse: ' (vite !)', gros: ' (encombrant !)' }[this.kind] || ''}`, this.app);
    sound.pickup();
  }
  gain() { return Math.round((40 + this.dist / 8 + this.time) * (this.kind === 'renverse' ? this.lvl / 100 : 1) * (this.kind ? 1.3 : 1)); }
  livree() {
    let gain = this.gain();
    const bonus = hard && !this.hint ? Math.round(gain * 0.6) : 0; gain += bonus;
    money += gain; deliveries++;
    this.arrivee();
    banner(`${this.libelleFin} ! +${gain} CHF${bonus ? ` (dont ${bonus} de bonus difficile)` : ''}`, this.app); sound.win();
    mission = null; missionWait = 3;
  }
  get libelleFin() { return 'Livré'; }
  arrivee() {}
  echec(texte) { banner(texte, this.app); sound.fail(); mission = null; missionWait = 3.5; }
}
const porteur = v => !!v && (v.type === 'van' || v.type === 'truck' || v.type === 'bike' && (v.m === 'cargo' || v.motif === 'remorque'));
const PAS_MANGER = /^(le chat|un client|une tour de tasses|36 verres|un aquarium|un fût de bière vide|la guirlande|un plateau du room)|contrebasse|ampli|bâche|banderole/i; // vient d'un resto ou d'une épicerie, mais ne se mange pas
class Livraison extends Mission { // colis chez un commerce ; contraintes selon kind : casse (simulation.js), presse (chrono), vivant (cris), renverse, gros (porteur obligatoire)
  pret() { if (this.kind !== 'gros' || porteur(player.inV)) return true;
    if (!this.warned || this.warned !== this.stage + 1) { this.warned = this.stage + 1; banner(`${this.item[0].toUpperCase() + this.item.slice(1)}, c'est trop gros : il faut un vélo cargo, une remorque (garage vélo) ou une camionnette.`, this.app); } return false; }
  get app() { // plats préparés : Hubert Mange ; produits frais et épicerie : Ding Dông ; objets et le reste : Véloticé
    const k = this.from.k || ''; if (PAS_MANGER.test(this.item)) return 'Véloticé';
    return /restaurant|fast_food|cafe|^(bar|pub)$|bakery|pastry|ice_cream|chocolate|confectionery/.test(k) ? 'Hubert Mange' : /supermarket|convenience|butcher|deli|cheese|greengrocer|tea|coffee|wine|alcohol|beverages|farm|marketplace|social_facility/.test(k) ? 'Ding Dông' : 'Véloticé'; }
  contrainte(dt) { return this.kind === 'renverse' && this.renverse(dt); }
  renverse(dt) { // ça déborde dans les virages et les coups de frein
    const v = player.inV, ax = v ? (v.vx - (this.pvx ?? v.vx)) / dt : 0, ay = v ? (v.vy - (this.pvy ?? v.vy)) / dt : 0;
    if (v) { this.pvx = v.vx; this.pvy = v.vy; }
    this.lvl -= Math.max(0, Math.hypot(ax, ay) - 7) * dt * 3;
    if (this.lvl <= 0) { this.echec(`Tout renversé ! ${this.item[0].toUpperCase() + this.item.slice(1)}, c'est sur les sièges maintenant.`); return true; }
    return false;
  }
}
class Taxi extends Mission { // un client à prendre au bord de la route, voiture obligatoire et arrêtée
  get app() { return 'Taxi Charlot'; }
  texteTemps() { return `Trop tard ! ${this.item[0].toUpperCase() + this.item.slice(1)} ne paiera pas.`; }
  get libelleFin() { return 'Course terminée'; }
  pret() {
    const v = player.inV;
    if (!v || leger(v) || v.type === 'boat') { if (!this.warned) { this.warned = 1; banner('Pas à pied ni à vélo ! Viens avec une voiture.', this.app); } return false; }
    return Math.hypot(v.vx, v.vy) <= 3;
  }
  prise() { peds.splice(peds.indexOf(this.taxi), 1); super.prise(); }
  arrivee() { const p = newPed(this.to.tx, this.to.ty); p.shirt = this.taxi.shirt; if (placePed(p)) { p.x = this.to.tx; p.y = this.to.ty; } peds.push(p); say(p, 'Merci !', 2); }
  echec(texte) { if (this.stage) { const p = newPed(player.x, player.y); peds.push(p); say(p, 'Je descends ici !', 2); } super.echec(texte); }
}
class Incendie extends Mission { // au feu ! depuis la caserne (SDIS Riviera) ou un camion de pompiers volé : s'arrêter devant avec le camion et arroser 4 s
  get app() { return 'SDIS Riviera'; }
  get libelleFin() { return 'Feu éteint'; }
  texteTemps() { return `Trop tard : « ${this.to.n} » a brûlé. Les voisins s'en souviendront.`; }
  pret() { const v = player.inV;
    if (v?.m !== 'pompiers') { if (!this.warned) { this.warned = 1; banner('Il faut le camion de pompiers pour éteindre ! Va le chercher (caserne, rue du Musée).', this.app); } return false; }
    return Math.hypot(v.vx, v.vy) < 3; }
  step(dt) {
    if ((this.time -= dt) <= 0) return this.echec(this.texteTemps());
    this.arrose = ecart(this.to) < 18 && this.pret();
    if (this.arrose && (this.eau += dt) > 4) this.livree();
  }
  gain() { return Math.round(60 + this.dist / 6 + this.time); }
}
let caserneT = 0; const CASERNE = places.find(p => p.k === 'fire_station');
function camionCaserne() { // toujours un camion de pompiers garé devant la caserne (remis hors de vue s'il a été pris)
  if (!CASERNE || Math.hypot(CASERNE.tx - player.x, CASERNE.ty - player.y) < 60 && vehicles.some(v => v.m === 'pompiers')) return;
  if (vehicles.some(v => v.m === 'pompiers' && !v.ai && v !== player.inV && Math.hypot(v.x - CASERNE.tx, v.y - CASERNE.ty) < 30)) return;
  const v = Object.assign(newVehicle('truck', 0, 0, 0, '#c8201e'), { m: 'pompiers' });
  const s = nearest(CASERNE.tx, CASERNE.ty, (X, Y) => !onRoad(X, Y) && !vehicles.some(o => Math.hypot(o.x - X, o.y - Y) < 7) && fits(v, X, Y, 0), 30);
  if (s) { [v.x, v.y] = s; vehicles.push(v); }
}
function auFeu() { if (player.inV?.m !== 'pompiers' || mission instanceof Incendie) return; mission = null; newIncendie(); } // R ou ○ de la manette, au volant du camion
function newIncendie() {
  const c = places.filter(p => { const d = Math.hypot(p.tx - player.x, p.ty - player.y); return d > 200 && d < 700 && !p.home; }); if (!c.length) return;
  const to = pick(c), dist = Math.hypot(to.tx - player.x, to.ty - player.y);
  mission = new Incendie({ from: to, to, stage: 1, eau: 0, dist, item: 'feu', kind: '', time: Math.round((30 + dist / 6) * (hard ? 1.6 : 1)), txt: ['', `Incendie chez « ${to.n} » : fonce avec le camion !`] });
  banner(`🔥 Au feu ! Ça brûle chez « ${to.n} », ${to.a}.`, 'SDIS Riviera'); sound.fail();
}
class Pause extends Mission { // pause au bureau Véloticé : +15 CHF en arrivant
  step(dt) { if (Math.hypot(this.from.tx - player.x, this.from.ty - player.y) < 7) { money += 15; banner('☕ Pause au bureau : un café, les potins des collègues et +15 CHF de prime. On repart !', 'Véloticé'); sound.win(); mission = null; missionWait = 6; } }
}
class DefiPong extends Mission { // défi à une table (pas de chrono) puis match : tout est dans les fonctions pong* plus bas
  step(dt) { if (this.match) pongStep(dt); } // sans match : il démarre quand on arrive à la table (pongNear)
}
// défis vagues : on te dit quoi trouver, pas où ; n'importe quel bon endroit compte, le jeu le reconnaît quand tu arrives devant
// [appli, phrase, types de lieux (ou points), réplique d'arrivée]
const ENVIES = [
  ['Taxi Charlot', 'Trouve une station-service : la jauge clignote, et l\'employeur aussi', /^fuel$/, 'Plein fait. Le prix du litre, par contre, ne l\'est pas.'],
  ['Véloticé', 'Va chez un coiffeur : ta coupe fait peur aux pigeons', /hairdresser/, 'Voilà. Les pigeons reviennent, les compliments aussi.'],
  ['Hubert Mange', 'Ramène-toi dans une boulangerie, ça sent le pain jusque dans le casque', /bakery|pastry/, 'Un croissant « pour goûter ». Puis trois.'],
  ['Véloticé', 'Trouve une pharmacie : le patron a encore éternué sur le planning', /pharmacy|chemist/, 'Mouchoirs, sirop, et une leçon sur le coude.'],
  ['Véloticé', 'File chez un·e dentiste : ce caramel n\'était pas un caramel', /dentist/, 'Ouvrez grand ! C\'était un bouton de veste.'],
  ['Véloticé', 'Trouve un·e fleuriste : on a oublié l\'anniversaire de quelqu\'un (mais de qui ?)', /florist/, 'Bouquet « pardon », taille XL. Bon choix.'],
  ['Véloticé', 'Passe chez un opticien : tu as salué un horodateur ce matin', /optician/, 'Ah, donc les arbres ont des feuilles !'],
  ['Véloticé', 'Va dans une banque : demander si 12.40 CHF, c\'est un portefeuille d\'investissement', /^bank$/, 'Le conseiller a ri. Puis pleuré.'],
  ['Hubert Mange', 'Trouve une glace, peu importe la saison, peu importe la dignité', /ice_cream/, 'Deux boules en décembre. Respect.'],
  ['Véloticé', 'Entre dans une bibliothèque ou une librairie : le GPS dit « lisez »', /library|books/, 'Chuuut. Mission accomplie (à voix basse).'],
  ['Véloticé', 'Cherche un musée : il faut occuper belle-maman jusqu\'à 17 h', () => places.filter(p => p.k === 'museum' || /^Musée/.test(p.n)), 'Elle adore. Tu as gagné deux heures.'],
  ['Véloticé', 'Trouve un cinéma : tu as promis « juste la bande-annonce »', /cinema/, 'Trois heures plus tard…'],
  ['Véloticé', 'Va confesser ton dernier excès de vitesse dans une église', /place_of_worship/, 'Trois Ave et un clignotant.'],
  ['Véloticé', 'Déniche un magasin de vélos : la chaîne chante du Wagner', /bicycle/, 'Une goutte d\'huile. Wagner s\'est tu.'],
  ['Véloticé', 'Trouve un magasin de chaussures : la gauche a démissionné', /shoes/, 'La droite est soulagée.'],
  ['Hubert Mange', 'Trouve un kebab, un burger, n\'importe quoi de rapide : le client pleure au téléphone', /fast_food/, 'Sauce blanche. Il a arrêté de pleurer.'],
  ['Véloticé', 'Va chez le vétérinaire ou l\'animalerie : le poisson rouge a l\'air pensif', /veterinary|shop:pet/, 'Diagnostic : c\'est un poisson.'],
  ['Véloticé', 'Poste cette carte postale de l\'été dernier', /post_office/, 'Elle arrivera pour l\'été prochain.'],
  ['Véloticé', 'Va prendre l\'air au bord du lac, tu parles aux rétroviseurs', () => lakePts(), 'Ahhh. Le rétroviseur attendra.', 'le lac'],
  ['Véloticé', 'Remplis ta gourde à une fontaine : le budget boissons a été « optimisé »', () => (M.fountains || []).map(([x, y]) => ({ x, y })), 'Eau fraîche, zéro note de frais.', 'une fontaine'],
  ['Véloticé', 'Trouve un court de tennis : on a perdu une balle en 2019', () => (M.areas || []).filter(a => /^tennis$/.test(a.s || '')).map(a => ({ x: a.p.reduce((s, q) => s + q[0], 0) / a.p.length, y: a.p.reduce((s, q) => s + q[1], 0) / a.p.length, R: 24 })), 'La balle est là. Elle a pris du ventre.', 'un court de tennis'],
];
const lakePts = () => (M.lake || []).slice(0, -2).filter((_, i) => i % 4 === 0).map(([x, y]) => ({ x, y }));
class Envie extends Mission { // pas de cible affichée : le joueur choisit l'endroit
  get app() { return this.appli; }
  proche() { let b = null, bd = Infinity; for (const l of this.lieux) { const d = ecart(l); if (d < bd) { bd = d; b = l; } } this.d = bd; return b; }
  cible() { return this.from; } // le plus proche (flèche seulement après l'indice)
  chaud() { return `${this.d < 60 ? '🔥 Tout près !' : this.d < 180 ? '🌤 Tu chauffes…' : '❄️ Plutôt froid par ici'}  ·  I : indice`; }
  step(dt) {
    this.age = (this.age || 0) + dt; this.from = this.to = this.proche();
    if (this.d < (this.from.R || 9)) return this.trouve();
    const p = places.find(p => ecart(p) < 5), sp = player.inV ? Math.hypot(player.inV.vx, player.inV.vy) : 0;
    if (p && sp < 2 && p !== this.vu) { this.vu = p; if (Math.random() < 0.6) { player.say = pick([`« ${p.n} » ? Pas vraiment, non.`, 'Joli, mais ce n\'est pas ça.', 'On m\'a regardé bizarrement.', 'Euh… je me suis trompé de porte.']); player.sayT = 3; } }
  }
  trouve() { const g = Math.round(Math.max(40, 130 - this.age * 0.6) * (this.hint ? 0.5 : 1)), l = this.from; money += g; deliveries++;
    banner(`${l.n ? `« ${l.n} » : parfait ! ` : ''}${this.fin} +${g} CHF`, this.app); sound.win(); mission = null; missionWait = 4; hintBtn(); }
}
let envieVue = [];
function newEnvie(i) {
  const tous = ENVIES.map((e, k) => k).filter(k => !envieVue.includes(k));
  for (let n = 0; n < 12; n++) { const k = i ?? pick(tous), [appli, txt, quoi, fin, nom] = ENVIES[k];
    const lieux = quoi instanceof RegExp ? places.filter(p => quoi.test(p.k)) : quoi().filter(p => dansVevey(p.x, p.y)).map(p => { if (p.spots) return p; const s = nearest(p.x, p.y, ouvert, 25); return s && { ...p, tx: s[0], ty: s[1], n: '', a: nom, icon: 'marker', col: '#e85aa8' }; }).filter(Boolean);
    const m = lieux.length && new Envie({ kind: 'envie', envie: true, appli, lieux, item: '', fin, txt: [txt, txt] }); if (!m) { if (i != null) return false; continue; }
    m.from = m.to = m.proche(); if (i == null && (m.d < 40 || m.d > 900)) continue; // déjà devant, ou vraiment trop loin
    envieVue.push(k); if (envieVue.length > 10) envieVue.shift();
    mission = m; hintBtn(); banner(`${txt}. N'importe où en ville, à toi de trouver !`, m.app); return true; }
  return false;
}
const PAX = [ // [qui, contrainte, phrases]
  ['un touriste perdu', '', ['C\'est où, le Chaplin\'s World ?', 'Is this Montreux ?', 'Joli lac !']],
  ['une mariée en retard', 'presse', ['Plus vite, il va croire que je me dégonfle !', 'Attention à la robe !']],
  ['un vigneron de Lavaux', '', ['Le chasselas n\'attend pas !', 'Vous viendrez à la prochaine Fête ?']],
  ['le Père Noël (en avance)', 'presse', ['Ho ho ho !', 'Mon traîneau est au garage…']],
  ['une influenceuse', '', ['Attends, je fais une story !', 'Tu peux repasser devant le lac ?']],
  ['un coloc qui a raté le dernier bus', '', ['Merci, je te dois une bière !', 'On passe par le kebab ?']],
  ['un chef cuisinier', 'presse', ['Ma sauce va tourner !', 'Pas de virage, j\'ai un soufflé !']],
  ['une mamie qui va au loto', 'casse', ['Pas trop vite, mon petit !', 'J\'ai mes cartons porte-bonheur !']],
  ['un joueur de cor des Alpes', 'casse', ['Attention au cor !', 'Tuuuuut !']],
  ['un mime', '', ['…', '… !', '(il mime un virage)']],
];
function newTaxi() {
  const near = places.filter(p => { const d = Math.hypot(p.tx - player.x, p.ty - player.y); return d > 50 && d < 260 && p.curb; });
  if (!near.length) return false;
  const at = pick(near), [n, kind, cris] = pick(PAX);
  const tos = places.filter(p => { const d = Math.hypot(p.tx - at.tx, p.ty - at.ty); return d > 180 && d < 700 && p.curb; });
  if (!tos.length) return false;
  const ped = Object.assign(newPed(at.tx, at.ty), { hail: true, shirt: pick(SHIRTS) }); peds.push(ped);
  const from = { n: at.n, a: at.a, tx: at.tx, ty: at.ty, icon: 'taxi', col: '#e0a800' };
  mission = new Taxi({ from, to: pick(tos), item: n, kind, cris, taxi: ped, criT: 3,
    txt: [`Prends ${n} devant « ${at.n} »`, ''] });
  mission.txt[1] = `Dépose ${n} à « ${mission.to.n} »`;
  banner(`Taxi ! ${n[0].toUpperCase() + n.slice(1)} attend devant « ${at.n} ». Il te faut une voiture.`, mission.app);
  return true;
}
// ---------- ping-pong : tables de pingpongmap.net + OSM ; défis (mini-jeu à la touche Espace) et raquettes à livrer ----------
const tables = (M.pingpong || []).filter(([x, y]) => dansVevey(x, y)).map(([x, y, n], i) => ({ x, y, tx: x, ty: y, n: 'la table de ping-pong', nb: n, rot: (i * 2.399) % Math.PI, icon: 'ping-pong', col: '#1f8a5b' }));
// indication pour la trouver sans flèche : repère proche (parc, école, église…), eau, rue la plus proche
const REPERE = /^(park|garden|playground|school|kindergarten|sports_centre|sports_hall|pitch|place_of_worship|library|museum|marketplace)$/;
for (const tb of tables) {
  const dd = p => Math.hypot(p.x - tb.x, p.y - tb.y), rep = places.filter(p => p.n && REPERE.test(p.k) && dd(p) < 130).sort((a, b) => dd(a) - dd(b))[0];
  const segD = (pts, R) => pts.some((q, i) => i && (() => { const [ax, ay] = pts[i - 1], [bx, by] = q, dx = bx - ax, dy = by - ay, t = clamp(((tb.x - ax) * dx + (tb.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(ax + dx * t - tb.x, ay + dy * t - tb.y) < R; })());
  const eau = (M.streams || []).some(st => st.w >= 5 && segD(st.p, 35)) ? 'au bord de la Veveyse' : segD(M.lake, 50) ? 'au bord du lac' : '';
  let rue = ''; for (const R of [9, 25, 60]) { rue = (() => { let best = '', bd = R; for (const r of M.roads) if (r.n && r.car) segD(r.p.map(xy), bd) && (() => { for (let i = 1; i < r.p.length; i++) { const [ax, ay] = xy(r.p[i - 1]), [bx, by] = xy(r.p[i]), dx = bx - ax, dy = by - ay, t = clamp(((tb.x - ax) * dx + (tb.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(ax + dx * t - tb.x, ay + dy * t - tb.y); if (d < bd) { bd = d; best = r.n; } } })(); return best; })(); if (rue) break; }
  tb.a = [rep && `près de « ${rep.n} »`, eau, rue && `côté ${rue}`].filter(Boolean).join(', ');
}
for (const tb of tables) { tb.ped = Object.assign(newPed(tb.x + Math.cos(tb.rot) * 2.1, tb.y + Math.sin(tb.rot) * 2.1), { hail: true, pong: true, table: tb, shirt: pick(SHIRTS) }); peds.push(tb.ped); }
function startMatch(tb) {
  const prev = mission && mission.kind !== 'pong' ? mission : null;
  mission = new DefiPong({ from: tb, to: tb, item: 'un match', kind: 'pong', op: tb.ped, prev, stage: 1, match: { me: 0, op: 0, b: 0.5, dir: 1, sp: 0.7, wait: 2, y0: 0, y1: 0.2 },
    txt: ['', 'Ping-pong : frappe quand ton côté devient vert'] });
  tb.ped.x = tb.x + Math.cos(tb.rot) * 1.95; tb.ped.y = tb.y + Math.sin(tb.rot) * 1.95;
  notifs.length = 0; // la table doit rester visible
  banner(`Premier à 3 points. ${TOUCH ? 'Touche l\'écran' : 'Espace ou clic'} quand ton côté devient vert, au dernier moment pour smasher.`, 'Ping-pong');
}
let pongT = null; // table à portée : une bulle propose le défi, on accepte avec Espace ou en la touchant
const pongTable = () => pongT;
function pongNear() {
  pongT = player.inV || mission?.match || mission?.taxi && mission.stage ? null : tables.find(tb => Math.hypot(tb.x - player.x, tb.y - player.y) < 6 && !(tb.cool > performance.now())) || null;
}
function newPong(defi) {
  const near = tables.filter(t => { const d = Math.hypot(t.x - player.x, t.y - player.y); return d > 40 && d < 700; });
  if (!near.length) return false;
  const tb = pick(near);
  if (defi || Math.random() < 0.6) { // défi : quelqu'un t'attend à la table
    const op = tb.ped;
    mission = new DefiPong({ from: tb, to: tb, item: 'un match', kind: 'pong', op, txt: [`Défi ping-pong : rejoins ${tb.n}`, 'Match'] });
    banner(`Défi ping-pong ! On t'attend à ${tb.n}${tb.a ? ', ' + tb.a : ''}. Viens à pied.`, 'Ping-pong');
  } else {
    const from = pick(sources.filter(p => { const d = Math.hypot(p.tx - tb.x, p.ty - tb.y); return d > 150 && d < 650; })) || pick(sources);
    const it = pick(['une raquette oubliée', 'une boîte de balles neuves', 'un filet de rechange', 'des raquettes pour un tournoi']);
    mission = new Livraison({ from, to: tb, item: it, criT: 4, txt: [`Va chercher ${it} chez « ${from.n} »`, `Livre ${it} à ${tb.n}`] });
    banner(`Nouvelle course : ${minus(mission.txt[0])}, pour ${tb.n}.`);
  }
  return true;
}
function pongStep(dt) { // balle : b va de 0 (ton côté) à 1 (l'adversaire)
  const m = mission.match, tb = mission.from, ax = Math.cos(tb.rot), ay = Math.sin(tb.rot);
  player.x = tb.x - ax * 1.95; player.y = tb.y - ay * 1.95; player.a = tb.rot; mission.op.a = tb.rot + Math.PI;
  if (m.wait > 0) { m.wait -= dt; return; }
  m.b += m.dir * m.sp * dt;
  if (m.net && m.dir > 0 && m.b >= 1) { m.b = 1; if ((m.att = (m.att || 0) + dt) > 6) pongEnd('', `${m.nom} ne répond plus.`); return; } // en ligne : l'autre frappe chez soi, on attend son message (jeux.js)
  if (m.dir > 0 && m.b >= 1) { // l'adversaire renvoie (de moins en moins bien quand ça va vite)
    if (Math.random() < 0.97 - (m.sp - 0.8) * 0.22) { pongVise(m); m.dir = -1; m.b = 1; m.tapOp = 1; m.sp = Math.min(2.2, m.sp * 1.04); sound.pong(); if (Math.random() < 0.3) say(mission.op, pick(['Ping !', 'Hop !', 'Tiens !'])); }
    else pongPoint(1);
  }
  if (m.dir < 0 && m.b < -0.12) pongPoint(0);
}
// nouvelle trajectoire de côté : part d'où est la balle, arrive ailleurs sur la table
function pongVise(m) { const q = m.dir > 0 ? m.b : 1 - m.b, y = m.y0 + (m.y1 - m.y0) * q, r = Math.max(0, Math.min(0.9, 1 - q)); m.y1 = rnd(-0.6, 0.6); m.y0 = (y - m.y1 * r) / (1 - r); } // la balle repart d'où elle est
function pongHit() {
  const m = mission.match; if (m.wait > 0 || m.dir > 0) return;
  if (m.b > 0.25) return pongPoint(0, 'Trop tôt !');
  pongVise(m); m.tap = 1;
  m.dir = 1; m.sp = Math.min(2.2, m.sp * (m.b < 0.1 ? 1.25 : 1.06)); m.att = 0; if (m.net) jeuEnvoi('coup', [MOI, m.net, m.y0 * 1000, m.sp * 10, m.y1 * 100, m.b * 100]); sound.pong(); if (m.b < 0.1) say(mission.op, 'Smash !?', 1);
}
function pongPoint(me, why) {
  const m = mission.match; if (m.net && !me) jeuEnvoi('point', [MOI, m.net]); me ? m.me++ : m.op++; Object.assign(m, { b: 0.5, dir: Math.random() < 0.5 ? 1 : -1, sp: 0.7, wait: 1.1, y0: 0, y1: rnd(-0.5, 0.5) });
  if (m.net) { m.dir = me ? 1 : -1; m.y1 = 0.25 * m.dir; if (why) banner(why, 'Ping-pong'); } // même service des deux côtés : la balle part vers qui vient de perdre le point
  if (why) say(mission.op, why, 1.2);
  if (m.me < 3 && m.op < 3) return;
  const win = m.me === 3, gain = win ? 80 + 10 * (3 - m.op) : 0; money += gain; if (win) deliveries++;
  const op = mission.op, cadeau = win && !opts.skate && !m.net;
  pongEnd(win ? 'Bien joué, revanche un jour !' : 'Hé hé, entraîne-toi !', win ? `Gagné ${m.me}–${m.op} ! +${gain} CHF` : `Perdu ${m.me}–${m.op}. Pas de sous, mais l'honneur est sauf.`);
  if (cadeau) { // première victoire : l'adversaire offre sa planche, gardée d'une partie à l'autre
    opts.skate = true; saveOpts(); poserSkate(); say(op, 'Tiens, prends ma planche à roulettes !', 5);
    banner(`Planche à roulettes débloquée ! ${TOUCH ? 'Menu : sortir ou ranger ma planche.' : 'K : la sortir ou la ranger.'}`, 'Ping-pong'); }
  win ? sound.win() : sound.fail();
}
function pongEnd(mot, notif) { // fin du match : on s'écarte de la table et on reprend la course en cours
  const tb = mission.from, prev = mission.prev; say(mission.op, mot, 2.5); banner(notif + (prev ? ' On reprend ta course.' : ''), 'Ping-pong');
  tb.cool = performance.now() + 20000; player.x -= Math.cos(tb.rot) * 2.5; player.y -= Math.sin(tb.rot) * 2.5;
  mission = prev; missionWait = 3;
}
// destination d'une livraison : un vrai lieu (commerce, café, atelier…) pas trop loin, jamais une simple adresse (introuvable sans enseigne)
function addrTarget(from, dmin = 150, dmax = 650) {
  const c = places.filter(p => { const d = Math.hypot(p.tx - from.tx, p.ty - from.ty); return d > dmin && d < dmax && p.n !== from.n; });
  return c.length ? pick(c) : null;
}
const geoXY = (lat, lon) => { const [W, N, KX, KY] = M.geo; return [(lon - W) * KX, (N - lat) * KY]; };
const spotAt = (x, y, n, a, icon, col) => { const s = nearest(x, y, walkable, 60); return s && { x, y, tx: s[0], ty: s[1], n, a, icon, col }; };
const NESTLE = [spotAt(...(((M.addr || []).find(a => a[2] === 'Avenue Nestlé 55')) || geoXY(46.4636, 6.8366)), 'Nestlé (siège)', 'Avenue Nestlé 55', 'industry', '#5b6f82')].filter(Boolean);
let garePl; const GAREPL = () => garePl ??= (() => { const [gx, gy] = GARE.split(',').map(Number); let b = [gx, gy + 10], bd = 1e9; // la place côté rue (sud), pas côté rails
  for (const r of M.roads) if (r.n === 'Place de la Gare' && !r.nc) for (const i of r.p) { const q = xy(i), d = Math.hypot(q[0] - gx, q[1] - gy); if (d < bd) { bd = d; b = q; } } return b; })();
const garePt = () => spotAt(...GAREPL(), 'la gare', 'Place de la Gare', 'rail', '#d8232a');
// Véloticé, les coursiers à vélo (rue Louis-Meyer 7, entrée côté rue des Jardins) : une pause au bureau toutes les 3 livraisons
const VELO = (() => { const a = (M.addr || []).find(a => a[2] === 'Rue Louis-Meyer 7'); return a && spotAt(PORTE_VELO[0] - 1.8, PORTE_VELO[1] - 1, 'Véloticé', 'Rue Louis-Meyer 7, entrée rue des Jardins', 'bicycle', '#ff8a1f'); })();
let pauseAt = 0;
const kinds = re => places.filter(p => re.test(p.k) || re.test(p.n));
const MUSEES = [ // [musée, d'où vient l'objet (types OSM ou 'gare'), objets, [aller, livrer]] ; expositions vérifiées le 21/12/2026
  [/Jenisch/, 'gare', ['un Dubuffet emballé dans trois couches de papier bulle', 'un dessin de Paul Klee (assuré pour une fortune)', 'une gouache de Jean Planque lui-même'], ['Une œuvre de la Collection Jean Planque arrive par le train : récupère $ à @', 'Livre $ au @ pour l\'exposition « Le roman d\'un collectionneur »']],
  [/Alimentarium/, /supermarket|convenience|greengrocer|deli|butcher|bakery/, ['un panier de courses avec tous ses tickets', 'un kilo de tomates hors saison', 'une tablette de chocolat et sa vraie facture'], ['Achète $ chez « @ »', 'Apporte $ à l\'@ : l\'expo Systema Alimentarium montre le vrai prix de nos aliments']],
  [/appareil photographique/, /photo|second_hand|antiques|camera/, ['un vieux Bolex à manivelle', 'un appareil à soufflet de 1910', 'un flash à magnésium (ne pas le déclencher)'], ['Va chercher $ chez « @ »', 'Livre $ au @, sans le secouer']],
  [/Musée historique/, /^school$|kindergarten|college/, ['un vieux pupitre en bois gravé de cœurs', 'une ardoise et ses craies de 1920', 'un globe terrestre d\'école tout cabossé'], ['Une école prête $ : passe le prendre à « @ »', 'Livre $ au @ pour l\'exposition « Bâtir pour instruire » sur les écoles de Vevey']],
  [/Chaplin/, /costume|clothes|second_hand/, ['un chapeau melon', 'une canne en bambou', 'une paire de chaussures bien trop grandes'], ['Va chercher $ chez « @ »', 'Apporte $ à @ : Charlot en a besoin pour la photo']],
  [/Musée des Contes/, /books|library/, ['un énorme livre de contes', 'une citrouille (pour le carrosse)', 'une pantoufle de verre, taille 36'], ['Va chercher $ chez « @ »', 'Apporte $ au @, avant minuit']],
];
const DECHETS = [['un frigo des années 70', 'gros'], ['un canapé qui a trop vécu', 'gros'], ['un matelas à ressorts (qui saute tout seul)', 'gros'], ['une télé à tube', 'casse'], ['douze néons grillés', 'casse'], ['un bidon d\'huile de friture', 'renverse'], ['des pots de peinture entamés', 'renverse'], ['200 capsules de café'], ['un sac de piles usagées'], ['un sapin de Noël tout sec', 'gros'], ['des sagex plus gros que toi'], ['un aspirateur qui recrache', 'vivant', ['Pfff…', 'Vrrr ?', 'Atchoum !']]];
function special(kind) { // missions à thème ; renvoie false si la ville n'a pas ce qu'il faut
  const pr = (from, to, it, k, txt) => { mission = new Livraison({ from, to, item: it, kind: k || '', cris: DECHETS.find(d => d[0] === it)?.[2], criT: 4, txt }); banner(`Nouvelle course : ${minus(txt[0])}.`, mission.app); return true; };
  if (kind === 'nestle' && NESTLE.length) { const n = pick(NESTLE), g = garePt(), it = pick(['un petit sachet mystérieux', 'une enveloppe « top secret »', 'un échantillon de cacao très rare', 'une capsule prototype']);
    return g && pr(g, n, it, 'casse', [`${n.n} : va chercher ${it} à la gare, sans poser de questions`, `Rapporte ${it} à ${n.n}`]); }
  if (kind === 'art') { const m = kinds(/museum|gallery|^arts_centre$/); if (m.length < 2) return false; const a = pick(m), b = pick(m.filter(x => x.n !== a.n)), it = pick(['un tableau de maître', 'une sculpture en verre', 'une momie (prêtée)', 'une installation vidéo', 'un vase Ming (probablement)']);
    return pr(a, b, it, 'casse', [`Va chercher ${it} chez « ${a.n} »`, `Livre ${it} chez « ${b.n} », sans la moindre rayure`]); }
  if (kind === 'musee') { // une course par musée, sur son exposition (relevé du 21/12/2026)
    const L = MUSEES.map(([re, de, its, txt]) => [kinds(re).sort((a, b) => (b.k === 'museum') - (a.k === 'museum'))[0], de, its, txt]).filter(([m, de]) => m && (de === 'gare' || kinds(de).length)); if (!L.length) return false;
    const [m, de, its, [t1, t2]] = pick(L), a = de === 'gare' ? garePt() : pick(kinds(de)), it = pick(its);
    return a && pr(a, m, it, 'casse', [t1.replace('$', it).replace('@', a.n), t2.replace('$', it).replace('@', m.n)]); }
  if (kind === 'scene') { const v = kinds(/nightclub|events_venue|music_venue|concert|Rocking|Castillo|Salle/i), t = kinds(/^theatre$/); if (!v.length || !t.length) return false;
    const a = pick(v), b = pick(t.filter(x => x.n !== a.n)) || pick(t), it = pick(['une console de mixage', 'six projecteurs', 'une machine à fumée', 'un piano droit', 'des kilomètres de câbles']);
    return pr(a, b, it, it.includes('piano') || it.includes('console') ? 'casse' : 'presse', [`Va chercher ${it} chez « ${a.n} »`, `Apporte ${it} chez « ${b.n} », la générale commence bientôt`]); }
  if (kind === 'fleurs') { const f = kinds(/florist/), c = (M.cemeteries || []).filter(([x, y]) => dansVevey(x, y)); if (!f.length || !c.length) return false;
    const a = pick(f), [x, y, n] = pick(c), to = spotAt(x, y, n === 'le cimetière' ? 'le cimetière' : n, '', 'cemetery', '#6b7280'), it = pick(['une couronne de fleurs', 'des chrysanthèmes', 'un bouquet de roses blanches']);
    return to && pr(a, to, it, 'casse', [`Va chercher ${it} chez « ${a.n} »`, `Dépose ${it} au ${to.n.replace(/^le /, '')}`]); }
  if (kind === 'dechet') { const d = places.find(p => p.k === 'recycling'); if (!d) return false;
    const [it, k] = pick(DECHETS), a = pick(sources.filter(p => { const l = Math.hypot(p.tx - d.tx, p.ty - d.ty); return l > 150 && l < 1200; })); if (!a) return false;
    return pr(a, d, it, k, [`Débarrasse « ${a.n} » : va chercher ${it}`, `Porte ${it} à la déchèterie, avenue Reller`]); }
  if (kind === 'favori') { // commerces et ateliers préférés (favoris.js)
    const lieu = (q, ici) => q === 'ici' ? ici : q === 'gare' ? garePt() : q === 'client' ? addrTarget(ici) : pick(kinds(q).filter(p => p !== ici));
    const L = FAVORIS.flatMap(f => { const ici = places.find(p => p.n === f.n); return ici ? f.courses.map(c => [ici, ...c]) : []; });
    for (const [ici, de, vers, its, [t1, t2], fragile] of L.sort(() => Math.random() - 0.5)) {
      const a = lieu(de, ici), b = lieu(vers, ici), it = pick(its); if (!a || !b || a === b) continue;
      return pr(a, b, it, fragile === true ? 'casse' : fragile || '', [t1.replace('$', it).replace('@', (de === 'ici' ? b : a).n), t2.replace('$', it).replace('@', (vers === 'ici' ? a : b).n)]); }
    return false; }
  return false;
}
function newMission(want) {
  if (!want && VELO && deliveries - pauseAt >= 3) { pauseAt = deliveries; mission = new Pause({ from: VELO, to: VELO, item: '', kind: 'pause', txt: ['Pause au bureau Véloticé (entrée rue des Jardins)', ''] });
    return banner('Bien roulé ! Passe au bureau pour une pause, il y a du café.', 'Véloticé'); }
  if (!want) { let r = Math.random(); for (const [k, p] of [['dechet', 0.08], ['nestle', 0.07], ['art', 0.07], ['musee', 0.08], ['favori', 0.1], ['scene', 0.07], ['fleurs', 0.06]]) { if (r < p) { if (special(k)) return; break; } r -= p; } } // tirage cumulé (avant, seul Nestlé sortait)
  if (want === 'envie') { newEnvie(); return; }
  if (!want && Math.random() < 0.25 && newEnvie()) return;
  if (want && want !== 'renverse') return special(want) || newMission();
  if (!want && Math.random() < 0.15 && newPong()) return;
  if (!want && Math.random() < 0.3 && newTaxi()) return;
  const ok = p => !want || p.cargo[1].some(i => i[1] === want);
  const here = sources.filter(p => ok(p) && Math.hypot(p.tx - player.x, p.ty - player.y) < 300), all = sources.filter(ok);
  let from, it, k = 0;
  do { from = pick(here.length > 3 ? here : all); it = pick(from.cargo[1]); } while ((recent.includes(it[0]) || want && it[1] !== want) && ++k < 60); // pas deux fois la même de suite
  recent.push(it[0]); if (recent.length > 8) recent.shift();
  const to = addrTarget(from) || pick(places.filter(p => { const d = Math.hypot(p.tx - from.tx, p.ty - from.ty); return d > 180 && d < 650 && p.n !== from.n; }));
  mission = new Livraison({ from, to, item: it[0], kind: it[1] || '', cris: it[2], criT: 4,
    txt: [`Va chercher ${it[0]} chez « ${from.n} »`, to.home ? `Livre ${it[0]} chez un·e client·e, ${to.a}` : `Livre ${it[0]} chez « ${to.n} »`] });
  banner(`Nouvelle course : ${minus(mission.txt[0])}.`, mission.app);
}
function missionTarget() { // en voiture on vise le bord de la route, à pied ou à vélo la porte
  const t = mission && mission.cible(); if (t?.pied) [t.tx, t.ty] = player.inV && !leger(player.inV) ? t.auto : t.pied; return t;
}
let tcR = null;
function stepMission(dt) {
  if ((caserneT -= dt) <= 0) { caserneT = 5; camionCaserne(); }
  const fb = tc && (tcR ||= tc.querySelector('[data-k="KeyR"]')), fd = player.inV?.m === 'pompiers' ? '' : 'none'; if (fb && fb.style.display !== fd) fb.style.display = fd; // 🔥 seulement au volant du camion (bouton cherché une fois)
  if (player.inV?.m === 'pompiers' && !(mission instanceof Incendie) && !player.inV.dit) { player.inV.dit = 1; banner(`🚒 Camion des pompiers : ${TOUCH ? 'touche 🔥' : [...(navigator.getGamepads?.() || [])].some(Boolean) ? '○' : 'R'} pour partir au feu.`, 'SDIS Riviera'); }
  if (!mission) { if ((missionWait -= dt) <= 0) { missionWait = 3; player.inV?.m === 'pompiers' ? newIncendie() : newMission(); } return; } // au volant du camion de pompiers, sans course en cours : un incendie
  mission.step(dt);
}
function failMission(text) { mission.echec(text); }

// ---------- messages ----------
// minuscule en tête de phrase, sauf pour un nom propre des favoris (« Adrien Moretti attend… », « Félixette… »)
const PROPRES = new Set((typeof FAVORIS !== "undefined" ? FAVORIS : []).flatMap(f => `${f.n} ${f.qui || ''}`.split(/[\s,]+/)).filter(w => /^[A-ZÀ-Ý]/.test(w)));
const minus = s => PROPRES.has(s.split(/[\s,]/)[0]) ? s : s[0].toLowerCase() + s.slice(1);
// notifications façon téléphone, sous la mission en haut
const notifs = [];
function banner(t, from = 'Véloticé') { notifs.unshift({ t, from, T: 5.5, age: 0 }); notifs.length = Math.min(notifs.length, 3); sound.ping?.(); }

// ---------- son : bruitages enregistrés (jeu/sons, chargés au premier geste) ----------
const sound = (() => {
  let ac = null, out = null, muted = false, eng = null, sir = null, accT = 0, lent = true, majT = 0; // majT : réglages du moteur et de la sirène 10 fois par seconde (avant : à chaque image)
  const B = {}, NOMS = ['ralenti', 'accelere', 'moto', 'bateau', 'klaxon', 'tuttut', 'dring', 'sirene', 'choc', 'crash', 'pas', 'portiere', 'colis', 'livre', 'rate', 'ping',
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(i => 'pong' + i), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => 'aie' + i)];
  function start() {
    if (ac) return;
    ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.55; out.connect(ac.destination);
    for (const n of NOMS) fetch(`sons/${n}.mp3`).then(r => r.arrayBuffer()).then(d => ac.decodeAudioData(d)).then(b => B[n] = b).catch(() => {});
  }
  function play(n, vol = 1, rate = 1) {
    if (!ac || muted || !B[n]) return;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = B[n]; s.playbackRate.value = rate; g.gain.value = vol;
    s.connect(g).connect(out); s.start(); return s;
  }
  function sansCouture(b) { // boucle continue : on retire l'attaque et la fin de la prise, puis la fin se fond dans le début
    const r = b.sampleRate, a = Math.round(0.3 * r), n = b.length - 2 * a, X = Math.min(Math.round(0.6 * r), n >> 2);
    const o = ac.createBuffer(b.numberOfChannels, n - X, r);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const i0 = b.getChannelData(c).subarray(a, a + n), d = o.getChannelData(c);
      for (let i = 0; i < n - X; i++) d[i] = i < X ? i0[i] * Math.sqrt(i / X) + i0[n - X + i] * Math.sqrt(1 - i / X) : i0[i];
    }
    return o;
  }
  function boucle(n) { // une boucle muette qu'on règle à chaque image
    B[n + '~'] ||= sansCouture(B[n]);
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = B[n + '~']; s.loop = true; g.gain.value = 0;
    s.connect(g).connect(out); s.start(); return { n, s, g };
  }
  const hasard = (p, k) => p + (1 + Math.random() * k | 0);
  return {
    start, get ok() { return !!ac; }, get muted() { return muted; }, toggle() { muted = !muted; }, set muted(m) { muted = m; },
    engine(on, speed, kind) { // à chaque image : moteur du véhicule du joueur + sirène la plus proche
      if (!ac) return;
      const t = ac.currentTime, n = kind === 'boat' ? 'bateau' : kind === 'moto' ? 'moto' : 'ralenti';
      if (B[n] && eng?.n !== n) { eng?.s.stop(); eng = boucle(n); majT = 0; }
      if (on && n === 'ralenti' && lent && speed > 3 && t > accT) { play('accelere', 0.35); accT = t + 6; } // démarrage franc
      lent = speed < 1.5;
      if (t < majT) return; majT = t + 0.1;
      if (eng) {
        eng.g.gain.setTargetAtTime(on && !muted ? 0.3 : 0, t, 0.1);
        eng.s.playbackRate.setTargetAtTime(Math.min(2.2, 0.8 + speed * 0.06), t, 0.1);
      }
      if (!B.sirene) return;
      sir ||= boucle('sirene');
      let d = Infinity; for (const v of vehicles) if (sirene(v) && v !== player.inV) d = Math.min(d, Math.hypot(v.x - player.x, v.y - player.y));
      sir.g.gain.setTargetAtTime(muted ? 0 : 0.22 * Math.max(0, 1 - d / 70) ** 3, t, 0.4); // crescendo : très faible de loin, monte vraiment dans les 30 derniers mètres
    },
    horn: () => play('klaxon', 0.6),
    tut: velo => play(velo ? 'dring' : 'tuttut', velo ? 0.4 : 0.5), // tut-tut d'une voiture bloquée, dring d'un vélo
    crash: v => v < 8 ? play('choc', Math.min(0.7, 0.25 + v / 15)) : play('crash', Math.min(0.9, v / 25)),
    step: () => play('pas', 0.35, 0.9 + Math.random() * 0.2),
    pong: () => play(hasard('pong', 8), 0.6), // un rebond au hasard
    aie: () => play(hasard('aie', 9), 0.8), // passant·e heurté·e
    porte: () => play('portiere', 0.6),
    clic: () => { if (!ac || muted) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.value = 880; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); o.connect(g).connect(out); o.start(); o.stop(t + 0.06); }, // menus
    melodie: notes => { if (!ac || muted) return; let t = ac.currentTime; for (const [f, d, f2] of notes) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.02); g.gain.setValueAtTime(0.13, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d); t += d; } }, // klaxons du garage
    pickup: () => play('colis', 0.6),
    ping: () => play('ping', 0.4),
    win: () => play('livre', 0.6),
    fail: () => play('rate', 0.6),
  };
})();
// ---------- radio : flux en direct dans les zones « radio » du tableau de bord (ou partout en voiture, selon le réglage) ----------
const STATIONS = { 'Rouge FM': 'https://rougefm.ice.infomaniak.ch/rougefm-high.mp3', 'Radio Chablais': 'https://radiochablais.ice.infomaniak.ch/radiochablais-high.mp3',
  'Radio Lac': 'https://radiolac.ice.infomaniak.ch/radiolac-high.mp3', 'LFM': 'https://lausannefm.ice.infomaniak.ch/lausannefm-high.mp3',
  'One FM': 'https://onefm.ice.infomaniak.ch/onefm-high.mp3', 'GRRIF': 'https://grrif.ice.infomaniak.ch/grrif-128.aac' };
const radio = (() => { let a = null, k = 0, refus = false; // refus : lecture refusée, on ne réessaie qu'après être sorti·e de la zone
  const stop = () => { if (a) { a.pause(); a.removeAttribute('src'); a.load(); a = null; } }; // coupe aussi le téléchargement du flux
  return { stop, get on() { return !!a; }, step(dt) {
    if ((k -= dt) > 0) return; k = 0.5;
    const mode = RV.radio || 'dans les zones radio', nom = STATIONS[RV.station] ? RV.station : 'Rouge FM';
    const z = mode === 'dans les zones radio' ? zonesDe('radio').find(z => dansZone(player.x, player.y, z.pts)) : null;
    const veut = sound.ok && !sound.muted && !paused && (mode === 'partout en voiture' ? !!player.inV && !leger(player.inV) && player.inV.type !== 'boat' : !!z);
    if (!veut) { refus = false; return stop(); }
    if (!a && !refus) { a = new Audio(STATIONS[nom]); a.volume = (RV.volume_radio ?? 60) / 100 * 0.7; a.play().catch(() => { refus = true; stop(); }); banner(`📻 ${nom} en direct${z?.nom ? ' · ' + z.nom : ''}`, 'Radio'); }
  } }; })();
// ---------- les gens des favoris, devant leur porte : ils saluent quand on passe (même système que Génio, `fixed`) ----------
{ const p = { n: 'Bureau de la durabilité', k: 'townhall', a: 'Rue du Simplon 16', x: 1026.1, y: 2079.4 }, r = M.roads.length && reperes(p); if (r) places.push({ ...p, ...r, pied: r.auto, spots: [r.auto], lieu: '' }); } // service de la Ville (adresse publique), Lisa devant : tournees.js
{ const p = { n: 'Déchèterie de Vevey', k: 'recycling', a: 'Avenue Reller', x: DECHETERIE[0], y: DECHETERIE[1] }, r = M.roads.length && reperes(p); if (r) places.push({ ...p, ...r, lieu: '' }); }
for (const [lieu, shirt, mots] of [
  ['Bureau de la durabilité', '#3ba55c', ['Salut, moi c\'est Lisa !', 'Salut ! Un bon de livraison ?', 'Hello ! On parle compost ?']],
  ['Déchèterie de Vevey', '#ff8a1f', ['Salut ! C\'est pour quelle benne ?', 'Le bois à gauche, la ferraille au fond !', 'Non, pas le verre dans le carton…', 'Il marche encore, ce grille-pain ?', 'Le sagex, c\'est par là !']],
  ['Félixette', '#d86fa8', ['Bonjour !', 'Bonjour, bienvenue chez Félixette !', 'Bonjour ! Une vieille bâche à me donner ?']],
  ['Le Bachibouzouk', '#2f6fd2', ['Salut, moi c\'est Adrien !', 'Salut ! Tu viens au Bachi ce soir ?', 'Hé, salut !']],
]) {
  const l = places.find(p => p.n === lieu); if (!l) continue;
  let s = [l.tx, l.ty]; const d = Math.hypot(l.x - s[0], l.y - s[1]) || 1; // du bord de la rue vers la façade, jusqu'au mur
  for (let k = 0.5; k < d; k += 0.5) { const x = l.tx + (l.x - l.tx) / d * k, y = l.ty + (l.y - l.ty) / d * k; if (!walkable(x, y)) break; s = [x, y]; }
  peds.push(Object.assign(newPed(...s), { fixed: true, home: s, shirt, mots, chez: lieu }));
}
