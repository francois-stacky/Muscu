// Programmes de départ. Ils sont copiés dans le Google Sheet à sa création ;
// ensuite, c'est l'onglet « Programmes » du Sheet qui fait foi.
const COL_PROGRAMMES = ['programme', 'ordre', 'bloc', 'format', 'exercice', 'mesure', 'series', 'cible_min', 'cible_max', 'minutes', 'repos_s', 'pas_kg', 'consigne'];
const COL_SUGGESTIONS = ['programme', 'exercice', 'action', 'charge_kg', 'commentaire', 'date'];
const COL_HISTORIQUE = ['id', 'seance', 'date', 'heure', 'programme', 'exercice', 'serie', 'charge_kg', 'reps', 'duree_s', 'tours', 'ressenti', 'note'];

const PROGRAMMES_DEPART = [
  ['Salle', 1, 'Échauffement', 'info', 'Échauffement', '', '', '', '', 8, '', '', 'Rameur ou corde à sauter, puis mobilité des épaules, des hanches et des chevilles.'],
  ['Salle', 2, 'Squat', 'series', 'Squat avant ou gobelet', 'charge', 4, 6, 8, '', 120, 2.5, 'Garde environ 2 répétitions en réserve.'],
  ['Salle', 3, 'Développé couché', 'series', 'Développé couché haltères', 'charge', 4, 8, 10, '', 120, 2, 'Note la charge d’un seul haltère.'],
  ['Salle', 4, 'Soulevé roumain', 'series', 'Soulevé de terre roumain', 'charge', 3, 8, 10, '', 120, 2.5, 'Charge totale, barre comprise.'],
  ['Salle', 5, 'Rowing', 'series', 'Rowing ou tirage horizontal', 'charge', 3, 10, 10, '', 60, 2.5, 'À un bras ou à la poulie.'],
  ['Salle', 6, 'Finisseur', 'circuit', 'Fentes marchées', 'charge', 3, 10, 10, '', '', 2, '10 par jambe.'],
  ['Salle', 7, 'Finisseur', 'circuit', 'Développé épaules', 'charge', 3, 10, 10, '', '', 2, ''],
  ['Salle', 8, 'Finisseur', 'circuit', 'Gainage', 'temps', 3, 40, 40, '', '', '', ''],
  ['Maison', 1, 'AMRAP 20 min', 'amrap', 'Tractions', 'reps', '', 5, 5, 20, '', '', 'Trop facile : descente en 3 secondes. Trop dur : tractions en négatif.'],
  ['Maison', 2, 'AMRAP 20 min', 'amrap', 'Pompes sur poignées', 'reps', '', 10, 10, 20, '', '', ''],
  ['Maison', 3, 'AMRAP 20 min', 'amrap', 'Squats sautés ou lents', 'reps', '', 15, 15, 20, '', '', ''],
  ['Maison', 4, 'AMRAP 20 min', 'amrap', 'Relevés de jambes', 'reps', '', 10, 10, 20, '', '', 'Ou 30 secondes de gainage.']
];

// Mode d'emploi écrit dans l'onglet « Lisez-moi » pour le Claude de chaque utilisateur.
const LISEZ_MOI = [
  ['Muscu : mode d’emploi du classeur'],
  ['Ce classeur est lu et rempli par l’appli Muscu. Ne renomme ni les onglets ni les en-têtes de colonnes.'],
  ['PROGRAMMES : une ligne par exercice, dans l’ordre de « ordre ». Les lignes qui se suivent avec le même « bloc » en format circuit ou amrap forment un seul écran.'],
  ['format : series (séries classiques), circuit (« series » = nombre de tours), amrap (« minutes » = durée), info (consigne et minuteur, rien n’est enregistré).'],
  ['mesure : charge (kg et répétitions), reps (répétitions seules), temps (cible_min et cible_max en secondes).'],
  ['Garde le même nom d’exercice d’un programme à l’autre : c’est lui qui relie le programme, l’historique et la courbe.'],
  ['SUGGESTIONS : une ligne par exercice. action = augmenter, garder ou baisser ; charge_kg = charge conseillée ; date au format AAAA-MM-JJ. « programme » vide = tous.'],
  ['Règle : si toutes les séries atteignent cible_max avec un ressenti de 7 ou moins, augmenter d’un pas_kg. Si une série passe sous cible_min, ou si le ressenti est de 9 ou 10, garder ou baisser.'],
  ['HISTORIQUE : une ligne par série, écrite par l’appli. Pour un AMRAP : « tours » = tours complets, « reps » = répétitions du tour en cours. Ne modifie jamais « id ».'],
  ['FORME : score de forme générale, écrit par l’appli pour le widget (jour au format AAAAMMJJ, 90 jours à venir calculés sans nouvelle séance). Ne pas modifier.'],
  ['Une charge de 0 veut dire poids du corps. Le ressenti va de 1 (facile) à 10 (à bout) et vaut pour tout l’exercice.']
];
