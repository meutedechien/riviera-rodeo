'use strict';
// Riviera Rodéo — commerces et ateliers préférés (liste personnelle, à compléter au fur et à mesure)
// Chaque favori : nom, qui c'est, adresse, position sur la carte (m), type (choisit l'icône), et ses courses.
// Une course : [départ, arrivée, objets, [texte aller, texte livraison], contrainte] ; contrainte : true = fragile, ou 'gros', 'presse', 'renverse'
//   départ / arrivée : 'ici' (le favori), 'gare', 'client' (une adresse au hasard, @ = l'adresse), ou un motif de types de lieux (ex. /hardware/) ; $ = l'objet, @ = l'autre lieu
// Objets du catalogue de 1800 trucs (bob.1800trucs.ch, relevé le 21/12/2026) ; BOB_GROS : encombrants (porteur obligatoire)
const BOB = ["Adaptateur électrique EU - CH", "Adaptateur électrique EU - CH (1m)", "Agrafeuse à long bras (A3)", "Appareil de mise sous vide", "Appareil reflex", "Appareil à croque (2 places)", "Appareil à hot-dogs", "Atem Mini Pro ISO", "Autocuiseur (29L)", "Balance de cuisine (3kg)", "Banc (3 places)", "Barbecue portable", "Bol à gâcher", "Boîte à outils", "Boîte à outils (grande)", "Béquilles (taille réglable)", "Bêche", "Caméra 3d et 360", "Caméras robotisées", "Caquelon", "Chaise pliable légère", "Chariot de transport", "Chauffe-plats (1 + 2 plaques)", "Ciseaux à bois (léger)", "Clef à molette", "Cocotte minute", "Coupe pizza / tarte", "Coupe-tube", "Coussin de voyage", "Couteau à silicone", "Couteaux à lames", "Couverts pliables", "Couvertures de déménagement", "Crampons", "Cuillères à glace", "Câble HDMI (5m)", "Câle à poncer", "Défonceuse (6/8mm)", "Défonceuse (6mm)", "Dérive chaîne", "Enceinte Bluetooth portable", "Enceinte portable", "Enregistreur audio", "Extracteur de jus", "Extracteur de jus à vapeur", "Fontaine à boisson (4L)", "Fourchette téléscopique", "Furet d'évier", "Gadget à raclette", "Gamelle 2p", "Gants de protection", "Gourde filtrante", "Hache (légère)", "Kit d'embouts d'extraction", "Kit de clefs imbus", "Kit de crochetage", "Kit de tournevis de précision", "Kit de tournevis de réparation", "Levier et roulettes", "Machine à coudre", "Machine à cupcakes", "Machine à sorbet et glace (1L)", "Manche aimanté", "Marteau", "Matelas gonflable (180cm)", "Matelas gonflable (195cm)", "Matelas isolant", "Matériel de lissage", "Meuleuse d'angle", "Microphone", "Mixeur (5 vitesses)", "Mixeur vidéo digital", "Moulin à café", "Multi-crêpes party", "Multimètre", "Multiprise 3", "Mètre dérouleur 5m", "Mètre dérouleur (3m)", "Natte de plage (2p)", "Niveau 25cm", "Outil multifonction (scie)", "Outils de sculpture sur bois", "Pack arva (partiel)", "Passe rapide", "Perceuse", "Perceuse visseuse", "Pic pour cornichons", "Pied de biche (30cm)", "Pince à dénuder", "Pince à sertir", "Pinceau large", "Pinces et cisailles (divers formats)", "Pistolet à cartouche", "Plastifieuse", "Pompe à vélo (voyage)", "Ponceuse à bande (65mm)", "Ponceuse électrique", "Porte-documents", "Presse-agrumes électrique", "Projecteur vidéo", "Présentoirs", "Pulvérisateur à pression (2L)", "Pulvérisateur à pression (3L)", "Pèlerine pour vélo (M)", "Rabot de paume", "Rabot électrique", "Rallonge USB (5m)", "Rallonge câble audio (5m, 6.3 mm, stéréo)", "Rallonge électrique (enrouleur, 10m)", "Rallonge électrique (enrouleur, 25m)", "Raquettes de neige", "Riveteuse", "Robot de cuisine", "Rouleau de peinture et bac", "Râteau à crêpes rond", "Réchaud à gaz", "Réchaud à gaz (compact)", "Réchaud électrique", "Sac de couchage 3 saisons", "Sac de transport de vélo", "Sac de voyage (85L)", "Sac à dos de pique-nique (4p)", "Sac à dos de voyage (ultra léger)", "Sac étanche (13L)", "Sac étanche (1L)", "Sac étanche (20L)", "Sac étanche (22L)", "Sac étanche (30L)", "Sac étanche (5L)", "Sacoche de selle", "Sangle 2.5m", "Scie circulaire", "Scie de poche", "Scie japonaise", "Scie japonaise (42cm)", "Scie japonaise (60cm)", "Scie pliable", "Scie à chantourner", "Scie à chantourner (légère)", "Serre-joint (50×150)", "Serre-joint (diverses tailles)", "Serre-joints d'angle", "Slackline (12m)", "Souffleuse", "Spot halogène", "Support de téléphone (trépied)", "Support de téléphone (vélo)", "Surjeteuse", "Sécateur (40cm)", "Séchoir alimentaire électrique (ø30cm)", "Table pliable (1)", "Table pliable (4)", "Taloche caoutchouc", "Tarauds et filières", "Tente 2p", "Tente 2p (légère)", "Tente 4p", "Thermos (2L)", "Thermos (3L)", "Tire-lame et maillet", "Trancheuse alimentaire, pliable", "Trépied AV léger", "Trépied AV solide", "Tréteau", "Ustensiles de barbecue", "Vidéo projecteur", "Visseuse", "Yaourtière", "Sac à dos 40L", "Échenilloir", "Éponges", "Équerre à chapeau"];
const BOB_GROS = ["Autocuiseur (29L)", "Banc (3 places)", "Barbecue portable", "Chariot de transport", "Couvertures de déménagement", "Table pliable (4)", "Tente 4p", "Tréteau"];
const FAVORIS = [
  { n: 'Atelier Midi XIII', qui: 'Adrien Moretti, scénographe et décorateur de théâtre', a: 'Rue du Midi 13', x: 385.9, y: 1642.7, k: 'atelier:theatre',
    courses: [
      [/hardware|doityourself|paint/, 'ici', ['trois pots de peinture pour faux marbre', 'une caisse de clous géants', 'dix rouleaux de toile à décor'],
        ['Adrien Moretti attend $ : passe chez « @ »', 'Livre $ à l\'atelier Midi XIII, rue du Midi 13']],
      ['ici', /^theatre$/, ['une pantoufle géante en polystyrène', 'une porte de décor fraîchement peinte (ne touche pas)', 'la maquette d\'un décor au 1/20'],
        ['Passe à l\'atelier Midi XIII prendre $', 'Livre $ chez « @ », la répétition commence bientôt'], true],
      ['gare', 'ici', ['un tronc d\'arbre en carton pour un opéra', 'une caisse d\'accessoires de la Fête des Vignerons'],
        ['Un décor arrive en train : récupère $ à @', 'Apporte $ à l\'atelier Midi XIII, Adrien Moretti a une idée']],
    ] },
  { n: 'Félixette', qui: 'accessoires de mode en bâche recyclée', a: 'Rue du Jura 3', x: 626.4, y: 1362.5, k: 'shop:boutique',
    courses: [
      [/Rayon X/, 'ici', ['un carton de vieilles chambres à air'],
        ['Félixette récupère les chambres à air de ses voisins : passe chercher $ chez « @ »', 'Apporte $ à Félixette, juste à côté : ce seront des sangles de sac']],
      [/events_venue|music_venue|nightclub|arts_centre|theatre/, 'ici', ['une vieille bâche de festival', 'une banderole de concert', 'une bâche publicitaire géante'],
        ['Récupère $ chez « @ » avant qu\'elle parte à la benne', 'Apporte $ à Félixette, rue du Jura : elle en fera des sacs']],
      ['ici', /clothes|boutique|gift|second_hand/, ['trois bananes en bâche', 'un cabas en bâche de camion', 'une trousse taillée dans une affiche'],
        ['Félixette a fini $ : passe à son atelier, rue du Jura', 'Livre $ chez « @ »']],
    ] },
  { n: '1800 trucs', qui: 'bibliothèque d\'objets de Vevey (Le Marronnier) ; vrais objets de son catalogue bob.1800trucs.ch, relevé le 21/12/2026', a: 'Rue des Marronniers 3b', x: 727.2, y: 1366, k: 'shop:rental',
    courses: [
      ['ici', 'client', BOB.map(o => `le prêt « ${o} »`), ['Un·e membre a réservé $ : passe le prendre à 1800 trucs, rue des Marronniers', 'Livre $ chez @, prêt d\'une semaine']],
      ['client', 'ici', BOB.map(o => `le prêt « ${o} »`), ['Retour de prêt : récupère $ chez un·e membre, @', 'Rapporte $ à 1800 trucs avant la permanence de mercredi']],
      ['ici', 'client', BOB_GROS.map(o => `le prêt « ${o} »`), ['Grosse réservation chez 1800 trucs : $', 'Livre $ chez @ pour sa fête'], 'gros'],
      ['ici', /theatre|arts_centre|community_centre|events_venue/, ['le projecteur vidéo', 'la sono portable', 'les caméras robotisées'], ['1800 trucs prête $ pour un spectacle : passe le prendre', 'Livre $ à « @ », la générale commence bientôt'], true],
    ] },
  { n: 'Logon Games', qui: 'magasin de jeux vidéo', a: 'Rue des Chenevières 21', x: 1239.8, y: 2090.7, k: 'shop:video_games',
    courses: [
      ['gare', 'ici', ['un carton de jeux rétro', 'une Game Boy jaune introuvable'], ['Une livraison pour Logon Games arrive en train : récupère $ à @', 'Apporte $ à Logon Games, rue des Chenevières']],
      ['ici', 'client', ['une console rétro réparée', 'une manette réglée aux petits oignons', 'un jeu de 1998 encore sous blister'], ['Logon Games a une commande : passe prendre $', 'Livre $ chez @'], true],
      ['ici', /^(bar|pub|cafe)$|events_venue|community_centre/, ['une borne d\'arcade'], ['Logon Games prête $ pour un tournoi : passe la prendre', 'Livre $ chez « @ », le tournoi commence ce soir'], 'gros'],
    ] },
  { n: 'Lido', qui: 'boutique de mode, plusieurs marques de vêtements', a: 'Rue de l\'Hôtel-de-Ville 17', x: 1000.4, y: 2157.4, k: 'shop:clothes',
    courses: [
      [/tailor/, 'ici', ['des ourlets terminés', 'une veste retouchée'], ['Le Lido attend $ : passe chez « @ »', 'Rapporte $ au Lido, rue de l\'Hôtel-de-Ville'], 'presse'],
      ['ici', 'client', ['un manteau d\'hiver', 'trois chemises à essayer', 'une robe pour un mariage'], ['Le Lido livre $ : passe à la boutique', 'Livre $ chez @']],
      ['gare', 'ici', ['les cartons de la nouvelle collection'], ['La nouvelle collection du Lido arrive en train : récupère $ à @', 'Apporte $ au Lido'], 'gros'],
    ] },
  { n: 'Le Bachibouzouk', qui: 'bar et salle de concerts, rue des Jardins', a: 'Rue des Jardins 12', x: 445.8, y: 1957.7, k: 'bar',
    courses: [
      [/supermarket|alcohol|beverages/, 'ici', ['trois caisses de bière', 'des bouteilles de sirop pour les sans-alcool'], ['Le Bachibouzouk a soif : passe prendre $ chez « @ »', 'Apporte $ au Bachibouzouk, rue des Jardins'], true],
      ['gare', 'ici', ['la contrebasse du groupe de ce soir', 'l\'ampli du guitariste'], ['Le groupe du concert arrive en train : récupère $ à @', 'Apporte $ au Bachibouzouk, la balance commence'], 'gros'],
      ['ici', 'client', ['un fût de bière vide à rendre', 'la guirlande lumineuse prêtée'], ['Le Bachibouzouk rend $ : passe le prendre', 'Livre $ chez @']],
    ] },
];
for (const f of FAVORIS) if (!MAP.pois.some(p => p.n === f.n)) MAP.pois.push({ x: f.x, y: f.y, n: f.n, k: f.k, a: f.a });
