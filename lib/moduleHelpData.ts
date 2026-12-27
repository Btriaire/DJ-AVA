// Generated from the module descriptions and the help texts written in each panel. Detailed guides are in lib/moduleHelp.ts.
export const MODULE_BASE_HELP: Record<string, { name: string; desc: string; texts: string[] }> = {
 "samplepad": {
  "name": "Stem Sample Pad",
  "desc": "5 samples par stem trouvés à la préparation (boucles qui se répètent, coups coupés dans les blancs)",
  "texts": [
   "Les samples sont trouvés à la préparation dans chaque stem : des boucles sur les mesures qui se répètent vraiment, et des coups coupés dans les petits blancs. Une rangée par stem, cinq pads. Les boucles partent calées sur la grille ; les coups partent au double croche. Chaque stem a sa bande avec le signal réel du morceau : chaque pad y marque sa zone, la partie qu'il joue vraiment (après la découpe) en couleur avec son numéro et son nom, s'allume quand il sonne et montre où il en est ; à côté, le signal en sortie des pads, les faders Niveau et Filtre et les potards Réverb, Écho, Satur., Gate et Crush. Chaque pad montre la forme d'onde de son sample, et la petite barre sous le pad dit où se trouve cette partie dans le morceau. Pour retoucher un son sauvé (bouton Sauver), ouvre Atelier > Cellules sauvées."
  ]
 },
 "drumlab": {
  "name": "Batterie du morceau",
  "desc": "Kick, caisse et charley du morceau en pads, roulements, roll, double, demi-tempo (préparés à l'avance)",
  "texts": [
   "Kick, caisse et charley sont les vrais coups de la batterie de ce morceau, découpés à la préparation : joue-les par-dessus, ou en roulement. Les effets du bas travaillent sur le stem batterie : roll, double, demi-tempo, frein, éparpille. Au clavier, les huit premiers pads se jouent sur 7 8 9 0 - = ` \\ (rangée des chiffres, sans pavé numérique) ; Maj + Z X C pour demi-tempo, frein et éparpille. Niveau de boucle règle la vitesse de la répétition (1/4 à 1/32), Boucle verrouillée garde la boucle après le relâchement, Feel ajoute un jeu humain."
  ]
 },
 "voicechop": {
  "name": "Voix du morceau",
  "desc": "Les 8 syllabes les plus nettes en pads, bégaiement, écho à chaque fin de phrase (préparés à l'avance)",
  "texts": [
   "Les huit pads Phrase sont des phrases ou des groupes de mots complets de la voix de ce morceau, du début à la fin d'un mot, jamais coupés au milieu : joue-les par-dessus, calées sur la grille. Un pad coupe le précédent. Bégaiement répète la syllabe en cours, Écho de fin lance un écho à chaque fin de phrase. Au clavier : K L ; {\"'\"} pour les phrases 1 à 4, O P [ ] pour 5 à 8, / bégaiement, . écho de fin, Maj + V inverse. Niveau de boucle choisit la part de la phrase qui boucle, Boucle verrouillée garde la boucle après le relâchement, Inverse joue les phrases à l'envers."
  ]
 },
 "session": {
  "name": "Acoustique",
  "desc": "Ambiances, salle de concert, minuteur, dynamique et fondu entre morceaux pour piano, guitare, handpan, zen et classique",
  "texts": [
   "Pour les musiques acoustiques, du piano au handpan et du zen au classique. Pas de grille ni de tempo : choisis un instrument pour régler d'un coup ambiances, tonalité et salle, affine ensuite à la main. Un minuteur termine la séance en fondu, une jauge montre si la dynamique est préservée, et un fondu long enchaîne deux morceaux. L'harmonie joue l'accord le plus fort de chaque mesure du morceau, au piano, aux cordes, en nappe sombre ou à la guitare flamenco. Le chœur sur paroles récupère les paroles minutées du morceau et joue nappe, cordes et chœur sur chaque phrase chantée, dans l'accord du moment."
  ]
 },
 "solos": {
  "name": "Solos",
  "desc": "Une piste reste seule ou tout sauf elle, réverbération, retour sur le temps fort, ou avant le prochain refrain des paroles",
  "texts": [
   "Un clic sur une piste la laisse seule : les autres s'effacent en quelques mesures et une réverbération monte sur elle. « Tout sauf » fait l'inverse, pour faire chanter la salle sans la voix. Tout revient d'un coup sur le prochain temps fort, seul ou avec Retour. « Prochain refrain » attend le refrain repéré dans les paroles minutées : la voix part juste avant et revient à sa fin."
  ]
 },
 "mashup": {
  "name": "Mashup",
  "desc": "La voix d'une platine sur l'instrumental de l'autre : tempo, tonalité et mesure calés",
  "texts": [
   "Charge un morceau sur chaque platine, lance les deux, puis choisis quelle voix passe sur quel instrumental. Le tempo de la platine voix se cale sur l'autre, la voix est transposée dans la tonalité de l'instrumental, ses autres pistes se coupent, la voix de l'autre morceau aussi, et le crossfader passe au centre. Recaler remet la voix sur la mesure si elle a glissé. Les deux morceaux doivent avoir leurs stems : ils sont séparés à la demande."
  ]
 },
 "launcher": {
  "name": "Lanceur",
  "desc": "Les éléments préparés du morceau à lancer sur le temps : impacts, montées, fills, phrases de voix entières, passages solo",
  "texts": [
   "Prépa Remix (dans Préparation, ou la première lecture du morceau) lit les stems en profondeur et en tire des éléments à lancer : les impacts (la première mesure d'un drop, un bond de niveau de 6 dB sur la médiane des mesures d'avant), les montées qui y mènent (2 à 8 mesures qui grimpent, sans la basse), les fills de batterie (la fin de mesure se remplit d'attaques), les phrases de voix entières (coupées dans les repos, 0,8 à 6 s : aucun mot n'est coupé) et les passages où une piste est seule ou manque (voix seule, batterie seule, sans basse, sans batterie). Un clic lance l'élément sur le prochain temps (phrase) ou la prochaine mesure (le reste), coupé dans les stems du morceau avec de courts fondus ; un second clic l'arrête. Remplace : l'élément prend la place de ses propres pistes, qui baissent le temps qu'il joue (jamais de batterie doublée) ; Solo : tout le reste baisse. Dans le Remix, le bouton Lancer sous une colonne lance la scène à la prochaine mesure, avec sa transition, et le bouton File d'attente la met après la scène qui joue."
  ]
 },
 "serenite": {
  "name": "Sérénité",
  "desc": "Pour la musique ultra-calme : niveau lu d'avance qui baisse avant un pic, ton adouci, voile de silence, halo, respiration guidée, descente de sommeil, écran de veille",
  "texts": [
   "Pour écouter une musique très calme (ambient, piano, méditation, sommeil) sans qu'un pic ou un changement de niveau te sorte de l'écoute. Niveleur préparé : le niveau du morceau est lu d'avance (par demi-secondes) ; le gain baisse deux secondes avant un pic soudain (6 dB de plus que les dix secondes d'avant), monte lentement après (6 s), ne bouge pas tant que le niveau reste à 1,5 dB de son milieu (aucun pompage sur les nappes) et ne change jamais de plus de 1,5 dB par seconde ; la courbe jaune montre le gain, les traits rouges les pics à venir, le pourcentage de calme dit la régularité du morceau. Un garde lent en insert limite les passages forts. Ton : les aigus sont adoucis (jusqu'à -8 dB au-dessus de 5,5 kHz), les graves réchauffés, les infra-graves coupés. Voile de silence : un bruit rose très bas (-72 à -60 dBFS) pour que le silence ne soit jamais nu. Halo : une réverbération de 10 s, sombre, jusqu'à 15 % du son. Respiration : un cercle guide (4/6, 4/8 ou 5/5) et un couplage de volume de quelques centièmes de dB, imperceptible. Descente de sommeil : sur 20 à 90 minutes le niveau baisse de 18 dB sur une courbe douce, le filtre passe-bas glisse de 16 kHz à 3 kHz, les 12 dernières secondes s'effacent, puis les platines s'arrêtent. Écran de veille : presque noir, un cercle qui respire et le temps restant ; Échap ou un toucher pour revenir. Module fermé : tout est coupé."
  ]
 },
 "tenebres": {
  "name": "Ténébreux",
  "desc": "Orages, basses graves, marches militaires et voix ténébreuses pour une ambiance sombre et puissante.",
  "texts": [
   "L'onglet Orage lance des tonnerres en plusieurs versions (jamais la même deux fois de suite), la distance les rend sourds, réverbérés et en retard, l'orage automatique, la pluie sombre ; les onglets Basse, Marche et Voix arrivent ensuite ; les sons sont pour l'instant synthétisés."
  ]
 },
 "microstems": {
  "name": "Micro-stems",
  "desc": "Les plus petites pièces du morceau : ses coups de batterie en kit, son rythme réécrit en cinq humeurs, des boucles d'ambiance sans raccord par piste",
  "texts": [
   "Micro-stems découpe la batterie du morceau en ses coups. Calque du morceau rejoue les vrais coups à leur vraie place, avec le potard Fidélité : à gauche, recale sur la grille ; à droite, le jeu d'origine. Choisis une longueur de 1, 2 ou 4 mesures ; Suivre le morceau prend la mesure en cours. Grooves et Humeurs rejouent un rythme réécrit avec le kit du morceau. Chaque voix dispose de Niveau, Accord, Longueur et Muet. Les effets batterie sont Punch, Compression, Saturation, Filtre, Lo-fi, Pièce, Sub, Swing et Humaniser. Règle un Fill toutes les 4 ou 8 mesures et un Roll à tenir. Les ambiances proposent les boucles des pistes Reste, Voix et Basse, avec les potards Niveau, Reverb, Filtre et Echo."
  ]
 },
 "remix": {
  "name": "Remix auto",
  "desc": "Un plan d'arrangement écrit sur les stems du morceau : intro, couplet, montée, drop, break, quatre recettes (Club, Dub, Hip-hop, Ambient)",
  "texts": [
   "Le morceau est découpé en blocs de 8 mesures (intro, couplet, montée, drop, break, outro). Chaque style écrit pour chaque bloc le niveau des quatre pistes, une réverbération, un kit de batterie ou un chœur. Durée : ×1,5, ×2 ou ×3 réordonne et répète les blocs du morceau (cycles couplet, montée, drop, break, avec un drop final plus long) pour le prolonger. Sons ajoutés : le jam du style (batterie, basse, accords, harmonies) comble les pistes retirées ; ouvre Beat Lab, Basse, Synthé et Voix pour les entendre. Entre deux scènes, le saut vers un autre endroit du morceau se fait sans coupure (fondu enchaîné calé sur la grille, le rythme ne glisse pas), les pistes changent de niveau par des courbes lissées, et le trou avant un drop dure une demi-mesure de temps avec batterie et basse seulement baissées. Une tranche du morceau qui finit ou commence par un silence n'est utilisée qu'avant ou après une montée. Clique une scène pour la désactiver (le morceau revient à l'original). Les cellules : clique pour changer le niveau d\'une piste dans une scène, Maj + clic pour sa forme (constant, montée, descente, respiration, crescendo répété, hachée), Alt + clic pour la durée du cycle (1, 2, 4 ou 8 mesures). Le cercle et le point montrent où en est la cellule dans la scène ; sur la colonne qui joue, la luminosité suit le niveau réellement entendu. Tes réglages de cellules sont gardés pour ce morceau, ce style et ces options. Cellules : clique une cellule pour la sélectionner (elle change aussi de niveau) ; le panneau en dessous règle son niveau, sa forme, son cycle, son chevauchement (la piste continue 1 temps, 1 mesure ou 2 mesures dans la scène suivante au lieu de s'arrêter net), la copie vers d'autres cellules ou toutes les scènes du même rôle, et en direct : couper cette piste pour la scène qui joue ou la garder pour la suivante. Transitions : entre deux colonnes, un lien (FO fondu, FI filtre, EC écho, FR frein, RO roll, RE réverb, MO montée, CO coupe ; en pointillé : choisi automatiquement) ouvre le choix du style et de la durée (1 temps à 4 mesures) et « Écouter la transition » joue la frontière deux mesures avant. L'automatique tient compte des deux scènes et de la voix : jamais de coupe sèche, de frein ou de roll au milieu d'un mot. Lecture des stems : Préparation > Prépa Remix (ou la première lecture du morceau) lit les stems en profondeur et la garde : les repos de la voix (les coupes et les fins de mot tombent entre les mots), la fiche de chaque stem, chaque coup de batterie. Pendant la lecture, tu as la main : à côté du nom de chaque piste, M la maintient telle qu'elle est (le plan n'y touche plus : la voix reste pendant le break), X la coupe, S la joue seule ; un second clic rend la piste au plan. « Boucler la scène » fait recommencer la scène qui joue jusqu'à ce que tu relâches, « Scène suivante » passe à la suivante à la prochaine mesure. Quand le morceau saute d'un endroit à l'autre pendant que la voix chante, la voix en cours finit son mot (elle s'efface sur 0,35 s) dans une courte réverbération, et la nouvelle entre en 0,15 s. Lance le remix et enregistre le résultat avec REC. Pour le chœur, ouvre Acoustique."
  ]
 },
 "bassslice": {
  "name": "Basse du morceau",
  "desc": "Les 8 notes les plus nettes de la basse en pads, boucles à plusieurs niveaux (détectées au chargement des stems)",
  "texts": [
   "Les 8 pads sont les notes les plus fortes de ce stem, coupées là où chaque note commence, jouées en temps sur la grille. Avec Répéter allumé, un pad maintenu se répète. Les touches sont Maj + chiffres 1 à 8 pour la basse (9 frein, 0 demi-tempo), Maj + A S D F G H J K pour les autres (L frein, ; demi-tempo). Niveau de boucle choisit la partie de la note qui boucle, Boucle verrouillée conserve la boucle après relâchement. Samples basse remplace les notes par les samples du Stem Sample Pad (boucles et coups préparés à l'avance). Répéter est coupé par défaut : un appui joue la note une fois. Les 3 pads Live prennent, pendant que le morceau joue, les derniers temps de ce stem seul (la durée se choisit dans Live) ; ensuite ils se jouent comme les autres pads. Vider Live les remet à zéro pour ce morceau. Sous chaque pad, le petit curseur découpe la note : la poignée de gauche la fait démarrer plus tard, celle de droite la raccourcit (double-clic pour revenir à la note entière). Répét. 1×, 2×, 4×, 8× ou ∞ dit combien de fois un pad répété joue avant de s'arrêter seul.{role === \"guitar\" || role === \"piano\" ? \" La guitare et le piano n'existent que sur les morceaux préparés en 6 pistes.\" : \"\"}"
  ]
 },
 "otherslice": {
  "name": "Autres du morceau",
  "desc": "Les 8 coups les plus nets des autres sons (synthés, guitares, nappes) en pads, boucles à plusieurs niveaux",
  "texts": [
   "Les 8 pads sont les notes les plus fortes de ce stem, coupées là où chaque note commence, jouées en temps sur la grille. Avec Répéter allumé, un pad maintenu se répète. Les touches sont Maj + chiffres 1 à 8 pour la basse (9 frein, 0 demi-tempo), Maj + A S D F G H J K pour les autres (L frein, ; demi-tempo). Niveau de boucle choisit la partie de la note qui boucle, Boucle verrouillée conserve la boucle après relâchement. Samples basse remplace les notes par les samples du Stem Sample Pad (boucles et coups préparés à l'avance). Répéter est coupé par défaut : un appui joue la note une fois. Les 3 pads Live prennent, pendant que le morceau joue, les derniers temps de ce stem seul (la durée se choisit dans Live) ; ensuite ils se jouent comme les autres pads. Vider Live les remet à zéro pour ce morceau. Sous chaque pad, le petit curseur découpe la note : la poignée de gauche la fait démarrer plus tard, celle de droite la raccourcit (double-clic pour revenir à la note entière). Répét. 1×, 2×, 4×, 8× ou ∞ dit combien de fois un pad répété joue avant de s'arrêter seul.{role === \"guitar\" || role === \"piano\" ? \" La guitare et le piano n'existent que sur les morceaux préparés en 6 pistes.\" : \"\"}"
  ]
 },
 "guitarslice": {
  "name": "Guitare du morceau",
  "desc": "Les 8 notes les plus nettes de la guitare en pads, pads Live, boucles à plusieurs niveaux (morceaux préparés en 6 pistes)",
  "texts": [
   "Les 8 pads sont les notes les plus fortes de ce stem, coupées là où chaque note commence, jouées en temps sur la grille. Avec Répéter allumé, un pad maintenu se répète. Les touches sont Maj + chiffres 1 à 8 pour la basse (9 frein, 0 demi-tempo), Maj + A S D F G H J K pour les autres (L frein, ; demi-tempo). Niveau de boucle choisit la partie de la note qui boucle, Boucle verrouillée conserve la boucle après relâchement. Samples basse remplace les notes par les samples du Stem Sample Pad (boucles et coups préparés à l'avance). Répéter est coupé par défaut : un appui joue la note une fois. Les 3 pads Live prennent, pendant que le morceau joue, les derniers temps de ce stem seul (la durée se choisit dans Live) ; ensuite ils se jouent comme les autres pads. Vider Live les remet à zéro pour ce morceau. Sous chaque pad, le petit curseur découpe la note : la poignée de gauche la fait démarrer plus tard, celle de droite la raccourcit (double-clic pour revenir à la note entière). Répét. 1×, 2×, 4×, 8× ou ∞ dit combien de fois un pad répété joue avant de s'arrêter seul.{role === \"guitar\" || role === \"piano\" ? \" La guitare et le piano n'existent que sur les morceaux préparés en 6 pistes.\" : \"\"}"
  ]
 },
 "pianoslice": {
  "name": "Piano du morceau",
  "desc": "Les 8 notes les plus nettes du piano en pads, pads Live, boucles à plusieurs niveaux (morceaux préparés en 6 pistes)",
  "texts": [
   "Les 8 pads sont les notes les plus fortes de ce stem, coupées là où chaque note commence, jouées en temps sur la grille. Avec Répéter allumé, un pad maintenu se répète. Les touches sont Maj + chiffres 1 à 8 pour la basse (9 frein, 0 demi-tempo), Maj + A S D F G H J K pour les autres (L frein, ; demi-tempo). Niveau de boucle choisit la partie de la note qui boucle, Boucle verrouillée conserve la boucle après relâchement. Samples basse remplace les notes par les samples du Stem Sample Pad (boucles et coups préparés à l'avance). Répéter est coupé par défaut : un appui joue la note une fois. Les 3 pads Live prennent, pendant que le morceau joue, les derniers temps de ce stem seul (la durée se choisit dans Live) ; ensuite ils se jouent comme les autres pads. Vider Live les remet à zéro pour ce morceau. Sous chaque pad, le petit curseur découpe la note : la poignée de gauche la fait démarrer plus tard, celle de droite la raccourcit (double-clic pour revenir à la note entière). Répét. 1×, 2×, 4×, 8× ou ∞ dit combien de fois un pad répété joue avant de s'arrêter seul.{role === \"guitar\" || role === \"piano\" ? \" La guitare et le piano n'existent que sur les morceaux préparés en 6 pistes.\" : \"\"}"
  ]
 },
 "jambass": {
  "name": "Bass Lab",
  "desc": "Sub sur les notes de basse, pompe sur les kicks, wobble, drop",
  "texts": [
   "Sub double les vraies notes de basse du morceau. Reprise rejoue sa partie de basse sur le synthé de basse ; les autres lignes sont tirées de ses accords (Acid glisse et accentue comme une 303). Remplacer coupe la basse d'origine en une mesure et lance la Reprise, ou la ligne choisie. Pump fait respirer la basse sur chaque kick. Relance joue un petit motif sur le dernier temps de la 4e ou 8e mesure. Scènes garde tout le module en un clic."
  ]
 },
 "jamvox": {
  "name": "Vox FX",
  "desc": "Jets en rythme sur la voix, harmonie à la tierce",
  "texts": [
   "Maintiens un jet : il part en rythme et s'arrête au relâché. Capturer prend les dernières mesures chantées : rejoue-les en morceaux, toujours en rythme ; en Mélodie, le dernier morceau joué chante sur les 8 notes de la gamme. Harmonie (bouton ou pad) chante une tierce, une quinte, un accord complet ou en dessous de la voix, dans la tonalité, dès que la voix chante ; choisir une voix l’allume aussi."
  ]
 },
 "vocoder": {
  "name": "Vocodeur",
  "desc": "La voix fait parler un accord du morceau, 7 variantes (Studio, Robot, Chœur, Talk, Murmure, Cristal, Grave)",
  "texts": [
   "Allume le vocodeur : la voix du morceau fait parler un accord de synthé qui suit les accords du morceau. Choisis une variante : elle règle aussi les boutons, que tu peux retoucher ensuite. Remplacer coupe la voix d'origine pour n'entendre que le vocodeur. Il faut les stems du morceau. Accord suit les accords du morceau, Mélodie chante les notes de la voix, Les deux pose la mélodie sur l'accord."
  ]
 },
 "jamsynth": {
  "name": "Synth",
  "desc": "Arpèges, stabs et nappes dans la tonalité du morceau",
  "texts": []
 },
 "jambeat": {
  "name": "Beat Lab",
  "desc": "Boîte à rythmes (LinnDrum, TR-808, CR-8000, acoustique…) qui rejoue la batterie du morceau avec Remplacer, kick et clap sur ses coups, charleston, rolls",
  "texts": [
   "Kick+ et Clap+ renforcent les coups du morceau, exactement sur ses temps. Le séquenceur ajoute ton propre motif par-dessus, calé sur la mesure.",
   "Depuis la batterie du morceau : une fois les stems préparés, le Beat Lab écoute la batterie du morceau et en lit le rythme sur 16 pas. « Rythme du morceau » est ce que la batterie joue le plus ; les variantes sont les passages qui jouent autre chose. Caler écrit ce rythme et son swing dans le séquenceur ; Caler + kit du morceau le joue avec les propres coups du morceau. Les puces « Les plus proches » classent les 40 motifs prêts par ressemblance avec ce rythme (la grosse caisse, l'endroit des autres coups, puis leur nature) : un clic applique le motif. Une stem ne livre qu'une partie des coups et se trompe parfois de nature : le pourcentage dit à quel point le motif colle, pas qu'il est exact. Mélange : choisis un kit différent pour chaque pièce (grosse caisse, caisse claire, clap, charleys, tom, percussion), y compris les coups du morceau."
  ]
 },
 "rhythm": {
  "name": "Liaisons rythmiques",
  "desc": "Batterie, basse, voix pilotent les modules",
  "texts": [
   "Les notes détectées ne sont pas jouées : elles pilotent les modules que tu branches."
  ]
 },
 "djkbd": {
  "name": "Clavier DJ",
  "desc": "Tranches du morceau, effets, drops",
  "texts": []
 },
 "dance": {
  "name": "Montée & Drop",
  "desc": "Build-up sur 4, 8 ou 16 temps, drop sur le temps, pompe des stems",
  "texts": []
 },
 "supersampler": {
  "name": "Super Sampler",
  "desc": "Carbone, LCD, stems, YouTube, WAV 24 bits",
  "texts": [
   "Trois étapes en haut du module. 1, choisis un son : tout le morceau d'une platine, un de ses stems, les dernières mesures entendues (Capturer, la platine doit jouer) ou un fichier. 2, Écouter joue le son entier une fois. 3, joue-le : les Pads (16 tranches du son, au clic ou aux touches), le Clavier (touches A à K, comme un piano, [ et ] changent d'octave) ou la Séquence (un motif en boucle). Sans son chargé, rien ne sonne. Réglages du son (accord, filtre, saturation, enveloppe, délai, réverb, sortie) se déplie sous la zone de jeu."
  ]
 },
 "drums": {
  "name": "Boîte à rythmes",
  "desc": "Rythmes : 12 kits, 50 motifs, la batterie du morceau remplacée en un appui",
  "texts": [
   "Remplacer la batterie du morceau : la batterie de la platine maître baisse et la machine joue son rythme à sa place, calée sur la platine (il faut les stems du morceau). Le fader Morceau / Machine dose les deux ; un second appui rend la batterie. Son rythme : la machine lit la batterie du morceau (le rythme le plus joué et ses variantes, avec son swing). Motifs les plus proches : les motifs de la machine et du Beat Lab qui ressemblent le plus à ce rythme, déjà calés sur lui. Motif d'avant remet le motif d'avant. Kit et Motif : un bouton par kit et par motif, Bibliothèque ouvre les 40 motifs du Beat Lab. La grille montre les 8 voix sur 16 pas : clic sur une case pour coup, accent, rien ; M coupe une voix ; clic sur un nom choisit la voix des potards."
  ]
 },
 "djsynth": {
  "name": "Synthé DJ",
  "desc": "Basse & Stab",
  "texts": []
 },
 "slicer": {
  "name": "Slicer",
  "desc": "Remix de mesure",
  "texts": [
   "Chaque touche joue la tranche écrite dessus. La lumière montre où on en est.",
   "Glisse une touche vers le haut ou le bas pour changer sa tranche (le bas, c'est le silence), glisse sur la rangée pour recopier, double-clic pour le silence, maintiens pour boucler la tranche."
  ]
 },
 "harmony": {
  "name": "Harmonie",
  "desc": "Tonalité & Key",
  "texts": []
 },
 "synth": {
  "name": "Synthé",
  "desc": "",
  "texts": []
 },
 "sampler": {
  "name": "Sculpteur de son",
  "desc": "",
  "texts": [
   "Tape un pad (souris ou touches 1 à 9) : il joue et devient le pad choisi. Charger et Capter y mettent un son. Sur la forme d'onde, glisse les poignées pour rogner, Set CUE pose des repères, Slices coupe le sample. Poly ou Mono et le mode d'appui règlent la lecture. En bas, un séquenceur par pad ; Grille montre plusieurs sons par pas."
  ]
 },
 "soundfx": {
  "name": "FX Sonores",
  "desc": "",
  "texts": []
 },
 "dx7": {
  "name": "DX7",
  "desc": "Synthé FM : stabs en rythme sur les accords, accords tenus, basse doublée, pads d'accords",
  "texts": [
   "Choisis ce que joue le DX7 : des stabs en rythme sur les accords du morceau, les accords tenus, ou la basse du morceau doublée. Les pads jouent les accords de la tonalité à la main, en rythme, tant que tu les tiens. Chaque son est une vraie synthèse FM à six opérateurs (le schéma d'algorithme est dessiné sous l'afficheur) ; Brillance pousse les modulateurs, Durée règle la longueur des stabs."
  ]
 },
 "solar42": {
  "name": "Solar 42F",
  "desc": "Nappe dans la tonalité du morceau, suit ses accords, s'efface sous la voix, Gel d'un stem",
  "texts": [
   "Appuie sur Joue : une nappe tenue dans la tonalité du morceau, qui change d'accord avec lui et s'efface quand la voix chante. Gel fige quelques secondes d'un stem en nappe ; Montée et Drop préparent les retours."
  ]
 },
 "voicelab": {
  "name": "Voix humaines",
  "desc": "Doublage, harmonies, octave, voix femme, homme, enfant, chuchoté, foule (préparées à l'avance)",
  "texts": [
   "Chaque bouton ajoute une autre version de la voix du morceau, calée au millième sur elle : doublage, harmonies dans sa gamme, octave, voix de femme, d'homme ou d'enfant, chuchoté, foule. Les voix sont calculées une fois à la préparation, donc sans effet robot. Combine-les ; Remplacer coupe la voix d'origine pour n'entendre que les nouvelles."
  ]
 }
};
