'use strict';
// Riviera Rodéo — commerces et ateliers préférés (liste personnelle, à compléter au fur et à mesure)
// Chaque favori : nom, qui c'est, adresse, position sur la carte (m), type (choisit l'icône), et ses courses.
// Une course : [départ, arrivée, objets, [texte aller, texte livraison], fragile]
//   départ / arrivée : 'ici' (le favori), 'gare', ou un motif de types de lieux (ex. /hardware/) ; $ = l'objet, @ = l'autre lieu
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
  { n: 'Félixette', qui: 'accessoires de mode en bâche recyclée', a: 'Rue du Jura 5', x: 623, y: 1349, k: 'shop:boutique',
    courses: [
      [/Rayon X/, 'ici', ['un carton de vieilles chambres à air'],
        ['Félixette récupère les chambres à air de ses voisins : passe chercher $ chez « @ »', 'Apporte $ à Félixette, juste à côté : ce seront des sangles de sac']],
      [/events_venue|music_venue|nightclub|arts_centre|theatre/, 'ici', ['une vieille bâche de festival', 'une banderole de concert', 'une bâche publicitaire géante'],
        ['Récupère $ chez « @ » avant qu\'elle parte à la benne', 'Apporte $ à Félixette, rue du Jura : elle en fera des sacs']],
      ['ici', /clothes|boutique|gift|second_hand/, ['trois bananes en bâche', 'un cabas en bâche de camion', 'une trousse taillée dans une affiche'],
        ['Félixette a fini $ : passe à son atelier, rue du Jura', 'Livre $ chez « @ »']],
    ] },
];
for (const f of FAVORIS) if (!MAP.pois.some(p => p.n === f.n)) MAP.pois.push({ x: f.x, y: f.y, n: f.n, k: f.k, a: f.a });
