// The "?" guide of every module: what it is for, how to use it, what each control does. The detailed guides are written here;
// the others are built from the module's description and the help written in its panel (lib/moduleHelpData.ts).
import { MODULE_BASE_HELP } from "./moduleHelpData";

export interface HelpBlock { h: string; p: string }
export interface ModuleHelp { name: string; blocks: HelpBlock[] }

const COMMON: HelpBlock = {
  h: "Bon à savoir",
  p: "Un module fermé dans le sélecteur ne produit aucun son. RAZ remet ses réglages d'origine. Les modules « sur le stem » travaillent sur les pistes préparées du morceau (batterie, basse, autres, voix) : prépare-les dans la bibliothèque. Les potards se règlent en glissant vers le haut ou le bas (Maj pour le réglage fin), à la molette ou aux flèches du clavier ; un double-clic les remet à leur valeur d'origine.",
};

const SYNTH: HelpBlock[] = [ // the same on every VST synthesizer
  { h: "Choisir un son", p: "« Cet instrument » montre ses propres sons. « Mes stems » : choisis un de tes morceaux, tu retrouves les sons que tu en as gardés et tous ceux qu'on peut y découper ; « Garder » en sauve un, il est alors dans tous les synthés. « DM » : choisis un album, puis une chanson. Ou tape un mot : « nappe 1986 », « basse ». L'étoile garde un son dans les favoris. Flèches haut et bas pour écouter à la suite." },
  { h: "Vrai son", p: "Un échantillon tiré d'une vidéo. « À préparer » : la vidéo est lue et séparée au premier clic, une à trois minutes ; ensuite tous ses sons sont immédiats. « Revenir au synthé » le retire." },
  { h: "Séquences DM", p: "Les flèches passent d'une séquence à l'autre, l'écran ouvre la liste (basses, arpèges, riffs, nappes, cloches…). « Son idéal » allumé, chacune arrive avec le son de cet instrument qui lui va le mieux ; « Jouer sur » l'envoie à l'instrument le mieux placé de toute la collection. Éteint, elle garde ton son." },
  { h: "Tempo et rythme", p: "Sans morceau, la séquence arrive au tempo de sa chanson ou de son album. Avec un morceau, elle suit la platine et double ou divise ses pas s'il le faut. « Tempo de la chanson », - 1, + 1, « Deux fois moins vite » et « Deux fois plus vite » le changent. « Avec le rythme de l'album » fait jouer la boîte à rythmes en même temps." },
  { h: "Volume et Stop", p: "Le potard Volume est le même sur tous les VST. Il ne bouge pas quand tu changes de son. Double-clic : 100 %. Stop coupe tout." },
];

const DETAILED: Record<string, ModuleHelp> = {
  copilot: {
    name: "Copilote",
    blocks: [
      { h: "À quoi ça sert", p: "Enchaîner deux morceaux au bon moment sans surveiller : il compte les phrases, règle le tempo, fait partir l'autre deck pile sur le temps, puis passe de l'un à l'autre." },
      { h: "Mixer vers l'autre deck", p: "Charge le morceau suivant sur le deck libre et clique « Mixer vers B ». Le départ attend le moment choisi (temps, mesure, 4 mesures ou phrase de 8 mesures). Clique encore pour annuler. À la fin, l'ancien morceau s'arrête." },
      { h: "Lancer seulement", p: "« Lancer B » fait partir l'autre deck calé et te laisse le crossfader." },
      { h: "Les phrases", p: "Chaque bande montre 32 temps. Si une nouvelle partie du morceau ne tombe pas au début de la bande, clique « Le 1 est ici » à ce moment-là : c'est retenu pour ce morceau." },
      { h: "Calage", p: "L'aiguille montre l'écart entre les deux decks en lecture. « Recaler » remet le deck suivant sur le même temps et la même mesure." },
    ],
  },
  stemswap: {
    name: "Échange de stems",
    blocks: [
      { h: "À quoi ça sert", p: "Construire un mélange de deux morceaux : la batterie de l'un, la basse de l'autre, la voix de ton choix." },
      { h: "Démarrer", p: "Charge un morceau sur chaque deck et clique « Démarrer ». Les pistes sont séparées si besoin (cela peut prendre quelques minutes la première fois), puis le deuxième deck part en silence, au même tempo et sur la même mesure." },
      { h: "Les pads", p: "Chaque colonne est une partie : clique A ou B pour choisir d'où elle vient. Le changement attend la mesure suivante, le pad est entouré en attendant. Reclique le pad allumé pour couper cette partie." },
      { h: "Terminer", p: "« Finir sur A » ou « Finir sur B » garde un seul morceau. « Passer partie par partie » fait toute la transition seul, un changement toutes les 4 mesures." },
      { h: "Accorder et Recaler", p: "« Accorder » transpose le deuxième morceau dans la tonalité du premier. « Recaler » remet les deux batteries ensemble." },
    ],
  },
  scratch: {
    name: "Scratch",
    blocks: [
      { h: "À quoi ça sert", p: "Scratcher le morceau d'un deck, en rythme et sans rien dérégler : pendant que tu scratches, le morceau continue en silence, et quand tu lâches il reprend là où il en serait." },
      { h: "Les pads", p: "Tiens un pad : la technique joue, calée sur les temps. Le dessin montre le geste de la main ; la partie orange est ce qu'on entend. « Roll & freins » répète un bout de temps, passe le son à l'envers (Censor) ou arrête le disque. « Solos » joue deux mesures toutes prêtes à partir de la mesure suivante." },
      { h: "Le disque", p: "Attrape-le et tourne : tu scratches à la main. « Transformer » ou « Crab » font couper le fader en rythme pendant que tu tournes. Morceau à l'arrêt, le disque sert à chercher un endroit précis." },
      { h: "Le son", p: "« Attaque » prend le son le plus fort des quatre derniers temps ; tu peux aussi choisir le début de la mesure ou un repère du deck. Avec les stems du deck actifs, tu peux ne scratcher que la voix : la batterie continue dessous." },
      { h: "D'autres sons", p: "« Quel son scratcher » remplace le morceau par un son de battle, un fichier à toi, ou un bout de morceau pris avec « Garder le son sous l'aiguille »." },
      { h: "Ton solo", p: "Onglet Solos : clique des techniques, elles s'enchaînent dans l'ordre et le pad « Ton solo » les joue." },
      { h: "Scratcher par-dessus un autre morceau", p: "Laisse jouer le deck A, charge un morceau à l'arrêt sur le deck B et choisis « Deck B » : le scratch suit le tempo du deck A. Le crossfader et le volume du deck B restent actifs." },
    ],
  },
  gel: {
    name: "Gel",
    blocks: [
      { h: "À quoi ça sert", p: "Garder l'instant que tu entends sous forme de nappe qui ne finit jamais. Tu peux la poser sous un morceau, tenir un silence, ou passer à un morceau qui ne va ni en tempo ni en tonalité." },
      { h: "Les quatre pads", p: "Un pad vide prend le son du deck et le joue. Un pad plein démarre et s'arrête. « Vider » le libère. Les nappes sont oubliées quand l'app se ferme." },
      { h: "Passer par le gel", p: "Charge le morceau suivant sur le deck arrêté et clique « Passer au deck ». Le morceau s'efface dans sa propre nappe, la nappe glisse vers la tonalité du suivant, puis le suivant part de son repère 1, ou de son premier temps." },
      { h: "Quoi geler", p: "« Un instant » tient un seul son, immobile. « Un passage étiré » ralentit les deux dernières mesures : la nappe bouge encore." },
      { h: "Le bon son", p: "Avec les stems, « Sans batterie » donne la nappe la plus belle. Sans stems, tout le morceau est gelé et la batterie devient du souffle." },
    ],
  },
  vj: {
    name: "Écran VJ",
    blocks: [
      { h: "À quoi ça sert", p: "Montrer des images animées par le mix : 100 scènes de MilkDrop, le visualiseur de Winamp." },
      { h: "Au bon moment", p: "L'image change toutes les 4, 8 ou 16 mesures du morceau qu'on entend, et aussi au drop, quand la basse revient d'un coup." },
      { h: "Projecteur", p: "« Sur le projecteur » ouvre une deuxième fenêtre : glisse-la sur l'autre écran et double-clique dessus pour la mettre en grand. « Plein écran » se quitte avec Échap." },
      { h: "Filmer", p: "Enregistre les images avec le son du mix. La vidéo est téléchargée quand tu arrêtes." },
      { h: "Attention", p: "Certaines images clignotent fort et peuvent gêner les personnes photosensibles : « Ne plus montrer » les écarte pour de bon. « Seulement mes images » ne garde que celles que tu aimes." },
    ],
  },
  phone: {
    name: "Téléphone",
    blocks: [
      { h: "À quoi ça sert", p: "Mixer loin de l'ordinateur : le téléphone montre les deux decks, le mixeur, les stems et une surface d'effets." },
      { h: "Se connecter", p: "Mets le téléphone sur le même Wi-Fi que ce Mac et scanne le code avec l'appareil photo. Si macOS demande d'accepter les connexions, accepte." },
      { h: "La surface d'effets", p: "Choisis un effet : rien ne change encore. Pose le doigt : plus haut, il est plus fort. Lève le doigt : il s'arrête." },
      { h: "Les faders", p: "Ils bougent autant que ton doigt, sans sauter. Touche deux fois pour revenir au milieu." },
      { h: "Sécurité", p: "Qui a le code peut piloter le mix. « Nouveau code » coupe les téléphones déjà connectés, et fermer le module coupe tout." },
    ],
  },
  acid: {
    name: "Acid 303",
    blocks: [
      { h: "À quoi ça sert", p: "Une ligne de basse acide jouée par-dessus le morceau, à son tempo et dans sa tonalité. Sans morceau, elle joue seule." },
      { h: "Inventer", p: "« Inventer un motif » en propose un nouveau à chaque clic, d'après un modèle qui a appris sur beaucoup de motifs acid. « Varier » change seulement trois pas. « Nouveau motif tout seul » le fait toutes les 2, 4 ou 8 mesures." },
      { h: "Écrire", p: "Glisse dans une colonne pour choisir la note, touche la note pour l'enlever. A donne un accent, G glisse vers le pas suivant, 8 change d'octave. Au clavier : flèches et espace." },
      { h: "Le son", p: "Tourne Coupure et Résonance pendant que ça joue : c'est le geste de l'acid. L'accent ouvre plus le filtre." },
      { h: "Mémoires", p: "Huit motifs sont gardés, même quand l'app se ferme." },
    ],
  },
  vstserum: {
    name: "Serum X (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé virtuel Wavetable & Supersaw inspiré de Serum / FL Studio Harmor pour remixer en direct par-dessus les platines, calé sur le BPM et la tonalité Camelot du deck actif." },
      { h: "Oscillateurs & Unison", p: "Choisis deux tables d'ondes (Saw, Supersaw, Wavetable, FM Bell, Acid, Sub…), dose le morphing entre Osc A et B, et épaissis jusqu'à 5 voix Unison stéréo avec Detune." },
      { h: "Accords & Séquenceur", p: "Les 7 pads d'accords sont automatiquement accordés à la tonalité du deck. Lance le séquenceur 16 pas ou l'arpégiateur (Up/Down/Up-Down/Random) et règle le Sidechain Pump pour faire respirer le synthé sur le kick." },
    ],
  },
  vstjuno: {
    name: "Juno-106 Pro (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé polyphonique analogique inspiré du Roland Juno-106 et de Logic Pro Retro Synth : accords chaleureux, stabs house, nappes synthwave et arpèges en tonalité." },
      { h: "Chorus BBD I / II", p: "Active le chorus stéréo analogique (OFF, I doux, II large) qui fait la signature sonore du Juno, puis sculpte le filtre passe-bas 24 dB et l'enveloppe ADSR." },
      { h: "Jouer sur le mix", p: "Utilise les 7 pads d'accords diatoniques ou le clavier 2 octaves (les points lumineux indiquent les notes justes dans la gamme du deck)." },
    ],
  },
  vstmoog: {
    name: "Sub-37 Moog (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé monophonique de basse et lead façon Moog Sub-37 / FL 3xOsc : sub-oscillateur massif, filtre Ladder, saturation Multidrive et Glide (portamento)." },
      { h: "Basses qui groovent", p: "Monte le Drive et l'Env Mod du filtre, règle le Glide pour faire glisser les notes entre elles, et pousse le Sidechain Pump pour coller au kick du deck." },
      { h: "Séquenceur 16 pas", p: "Clique les 16 pas pour dessiner ta ligne de basse, puis utilise « Motif auto » ou « Varier » pour générer des variations en direct." },
    ],
  },
  vstalchemy: {
    name: "Alchemy Pad (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé de nappes spectrales inspiré de Logic Pro Alchemy : transitions cinématiques, breaks ambient, drones et textures Shimmer calés sur la tonalité du morceau." },
      { h: "Pad X/Y Morphing", p: "Glisse sur le pad 2D X/Y pour morpher en direct entre 4 couches (Brillant / Sombre sur X, Dense / Aérien sur Y) et active « Maintien (Hold) » pour laisser la nappe flotter pendant le mix." },
      { h: "Shimmer & Sidechain", p: "Dose la Reverb Shimmer (harmoniques à l'octave supérieure) et le Sidechain Pump pour des montées euphoriques avant un drop." },
    ],
  },
  vsttb303: {
    name: "TB-303 Acid Pro (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Ligne de basse acide façon Roland TB-303 / FL Studio Transistor Bass, synchronisée au BPM et à la tonalité du deck actif." },
      { h: "Accent & Slide", p: "Dans le séquenceur 16 pas, clique « ! » pour accentuer un pas (ouvre le filtre et booste la présence) et « ~ » pour glisser vers la note suivante." },
      { h: "Boucle WAV", p: "Clique « Boucle WAV » pour enregistrer ta séquence en fichier stéréo calé au BPM et la réimporter sur une platine ou dans AVA Studio." },
    ],
  },
  vstfm8: {
    name: "Sytrus FM-8 (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé à modulation de fréquence 2-opérateurs inspiré de FL Studio Sytrus et Logic Pro EFM1 : basses UK Donk, growls neuro, pianos électriques et cloches cristallines." },
      { h: "Ratio & FM Index", p: "Choisis le ratio harmonique (0.5x à 7x), pousse le FM Index pour durcir le timbre métallique et règle le FM Decay pour l'attaque percussive." },
      { h: "A/B & Clavier PC", p: "Compare deux sons avec le bouton A/B et active « Clavier PC » pour jouer directement avec les touches du clavier." },
    ],
  },
  vstorgan: {
    name: "Hammond B3 Pro (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Orgue électromécanique à 9 tirettes harmoniques inspiré du Logic Pro Vintage B3 : accords house M1, gospel, reggae dub et clavinet funk." },
      { h: "9 Tirettes & Rotary Leslie", p: "Tire chaque harmonique de 0 à 8 en direct, bascule la cabine rotative Leslie entre Off / Lent / Rapide et dose la percussion 3e harmonique." },
    ],
  },
  vstpluck: {
    name: "CMI / Sakura Pluck (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthèse physique Karplus-Strong inspirée de Fairlight CMI / FL Studio Sakura : harpe céleste, koto, kalimba afro-house, guitare nylon et marimba." },
      { h: "Amorti & Brillance", p: "Règle « Amorti » pour passer d'une harpe longue à un pizzicato sec, et « Brillance » pour sculpter l'attaque de la corde." },
    ],
  },
  vstprophet: {
    name: "Prophet-5 V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé polyphonique analogique 5 voix inspiré du Sequential Prophet-5 (boîtier noyer 1978) : cuivres chauds, cordes analogiques, sync leads et stabs 80s." },
      { h: "Suivi Stems", p: "Active « Suivi Stems » (Batterie, Basse, Mélodie ou Voix) pour que le Prophet-5 joue automatiquement les notes ou le rythme du morceau en cours." },
    ],
  },
  vstobxa: {
    name: "OB-Xa V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé polyphonique légendaire inspiré de l'Oberheim OB-Xa 1981 (rayures bleues) : cuivres Jump, synthpop façon DM et nappes stéréo géantes." },
      { h: "Suivi Stems & Accords", p: "Joue les 7 pads d'accords verrouillés dans la tonalité Camelot du deck ou laisse-le suivre le stem Mélodie." },
    ],
  },
  vstcs80: {
    name: "CS-80 V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé flagship inspiré du Yamaha CS-80 de Vangelis (1977) : cuivres cinématiques Blade Runner, cloches Ring-Mod et nappes cosmiques." },
      { h: "Expression & Shimmer", p: "Utilise le bouton Hold et les longs temps d'attaque/relâche pour poser des transitions épiques entre deux morceaux." },
    ],
  },
  vstsolina: {
    name: "Solina & Mellotron V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Machine à cordes analogiques BBD Triple-Chorus & bandes magnétiques Mellotron (1974) : ensembles de cordes, chœurs M400 et flûtes vintage." },
    ],
  },
  vstarp: {
    name: "ARP 2600 V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé semi-modulaire 1971 noir & orange : séquences Tangerine Dream, basses Sample & Hold, effets modulaires et leads analogiques." },
    ],
  },
  vstpiano: {
    name: "Stage-73 & Piano V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Pianos électriques Fender Rhodes, Wurlitzer 200A, Clavinet D6 et pianos club/gospel avec Auto-Pan vibrato stéréo." },
    ],
  },
  vstms20: {
    name: "MS-20 V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé Korg 1978 à double filtre agressif : leads acides façon Da Funk, basses industrielles et zaps auto-oscillants." },
    ],
  },
  vstbuchla: {
    name: "Buchla Easel V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthèse West-Coast 1973 à Wavefolder harmonique et Low-Pass Gate : bongos organiques, plucks métalliques et arpèges Krell." },
    ],
  },
  vstjup8: {
    name: "JUP-8 V / Jupiter-8 (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Roland Jupiter-8 de 1981 : flancs alu brossé, 8 touches patch multicolores, cuivres polyphoniques, arpèges Rio et nappes géantes." },
    ],
  },
  vstsync: {
    name: "Synclavier V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "NED Synclavier II de 1980 : synthèse hybride additive 9 partiels + FM cristalline (gongs Beat It, cloches NED, nappes métalliques)." },
    ],
  },
  vstemu: {
    name: "Emulator II V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Sampler E-mu 12-bit de 1984 avec lecteur de disquettes 5.25\" : pincés DM, flûte Shakuhachi, cordes Marcato et Orchestra Hit." },
    ],
  },
  vstmello: {
    name: "Mellotron M400 V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Lecteur de bandes magnétiques 1970 en cabinet ivoire avec bobines animées et wow/flutter analogique : flûte Strawberry, 3-Violins et chœurs." },
    ],
  },
  vstpigments: {
    name: "Pigments Polychrome V (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé moderne Arturia à 4 macros polychromes temps réel (Bright, Motion, Space, Grit) : leads festival, basses Afterlife et shimmers." },
    ],
  },
  vstwave: {
    name: "Wavestation / Prophet VS (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthèse vectorielle 4 coins A/B/C/D à joystick 2D (Saw, Bell, Vocal, Metal) pour nappes évolutives et séquences 1990." },
    ],
  },
  vstppg: {
    name: "PPG Wave 2.2 V · DM (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Le synthé allemand bleu prusse 8-bit de 1982 au cœur d'Everything Counts, Stripped, Shake the Disease et Black Celebration." },
    ],
  },
  vstbasildon: {
    name: "DM-101 Basildon Analog · DM (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Synthé analogique noir & rouge Violator inspiré du System-100M et Pro-One : Just Can't Get Enough, Enjoy the Silence, World in My Eyes, Personal Jesus." },
    ],
  },
  vsthansa: {
    name: "Hansa Industrial Clang · DM (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "6 pads métalliques et moteur FM inharmonique façon Hansa Tonstudio Berlin 1983 (People Are People, Pipeline, enclumes et rails d'acier)." },
    ],
  },
  vstviolator: {
    name: "Violator Dark Choir & Strings · DM (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Chœurs gothiques, cordes sombres et nappes aériennes 1987–1993 façon Violator / Music for the Masses avec 4 interrupteurs de couches live." },
    ],
  },
  vstsub: { name: "Subtractor · Reason (VST)", blocks: [{ h: "À quoi ça sert", p: "Le synthé de base du rack Reason : deux oscillateurs avec réglage de phase, FM, modulation en anneau et souffle. Bon pour les basses, les cordes et les arpèges." }] },
  vstmal: { name: "Malström · Reason (VST)", blocks: [{ h: "À quoi ça sert", p: "Chaque onde est découpée en grains. « motion » règle la vitesse des grains, « index » passe d'une matière à l'autre. Le « shaper » plie ou écrase le son." }] },
  vstthor: { name: "Thor · Reason (VST)", blocks: [{ h: "À quoi ça sert", p: "Trois oscillateurs au choix (analogique, table d'ondes, FM), quatre filtres, une matrice qui dit qui fait bouger quoi, et seize pas dont chaque bouton règle la note." }] },
  vstnnxt: { name: "NN-XT · Reason (VST)", blocks: [{ h: "À quoi ça sert", p: "Un échantillonneur : clique un son dans le grand écran, ou « SAMPLE » pour en prendre un dans tes morceaux et le jouer au clavier." }] },
  vsteuropa: { name: "Europa · Reason (VST)", blocks: [{ h: "À quoi ça sert", p: "Trois moteurs qui s'ajoutent, une onde qui change de forme, des harmoniques et un unisson large. Bon pour les nappes, les solos et les murs de son." }] },
  vstgrain: { name: "Grain · Reason (VST)", blocks: [{ h: "À quoi ça sert", p: "Le son est joué en petits morceaux. « SPEED » et « JITTER » déplacent la lecture, « GRAIN LEVEL » passe de l'onde aux grains. Il peut prendre un son dans tes morceaux." }] },
  vstsh101: { name: "SH-101 (VST)", blocks: [{ h: "À quoi ça sert", p: "Un synthé mono : une seule note à la fois, très nette. Monte SUB OSC pour les basses, RES pour l'acid ; les touches ARPEGGIO rejouent tes accords note par note." }] },
  vstsys100: { name: "System-100M (VST)", blocks: [{ h: "À quoi ça sert", p: "Un modulaire : clique une prise pour brancher ou débrancher un câble. SYNC et RING donnent les sons métalliques, le LFO au hasard fait les séquences qui bougent." }] },
  vstvp330: { name: "VP-330 (VST)", blocks: [{ h: "À quoi ça sert", p: "Des chœurs et des cordes. VOWEL change la voyelle, ENSEMBLE donne le grand mouvement d'époque. Tiens des accords longs." }] },
  vstd50: { name: "D-50 (VST)", blocks: [{ h: "À quoi ça sert", p: "Quatre sons mêlés au joystick : promène le point pour passer du souffle à la cloche ou à la nappe." }] },
  vstjd800: { name: "JD-800 (VST)", blocks: [{ h: "À quoi ça sert", p: "Un curseur par réglage. Les touches A à D changent l'onde de base. Bon pour les pianos house et les nappes brillantes." }] },
  vstjp8000: { name: "JP-8000 (VST)", blocks: [{ h: "À quoi ça sert", p: "SUPER SAW empile jusqu'à sept scies ; DETUNE les écarte. Le ruban plie la note." }] },
  vsthumana: { name: "Humana · Reason (VST)", blocks: [{ h: "À quoi ça sert", p: "Un ensemble de voix. La voyelle va de « ou » à « i », le souffle rend la voix plus proche. Bon pour les chœurs calmes." }] },
  vstgtre: { name: "Guitares électriques (VST)", blocks: [{ h: "À quoi ça sert", p: "Sept guitares célèbres et leurs amplis. Clique une corde sur le manche, ou joue au clavier : un accord se gratte de lui-même. « Paume » étouffe les cordes, le sélecteur choisit le micro. Dans « Stems du morceau », la guitare du morceau se rejoue sur celle-ci." }] },
  vstgtra: { name: "Guitares acoustiques (VST)", blocks: [{ h: "À quoi ça sert", p: "Folk, jumbo, nylon et résonateur, avec leur caisse. « Doigt » ou « médiator » change l'attaque ; près du chevalet le son est sec, vers le manche il est rond." }] },
  vstgtrb: { name: "Basses (VST)", blocks: [{ h: "À quoi ça sert", p: "Trois basses électriques et une contrebasse. Pour refaire la basse d'un morceau : « Stems du morceau », puis « Basse » et « Notes »." }] },
  vstcordes: { name: "Cordes d'orchestre (VST)", blocks: [{ h: "À quoi ça sert", p: "De vrais violons, altos, violoncelles et contrebasses. Choisis le pupitre sur la scène, puis le jeu de l'archet : tenu, trémolo, pizzicato ou spiccato. Joue doucement ou fort : ce sont d'autres enregistrements." }] },
  vstdrum: {
    name: "Boîtes à rythmes (VST)",
    blocks: [
      { h: "À quoi ça sert", p: "Treize machines célèbres, chacune avec sa façade, son rythme et ses sons : touche leur nom en haut. Les potards, les pas et START marchent sur la façade. « Ouvrir la grille complète » montre les huit voix d'un coup. En tout 33 kits et 65 rythmes, sur 16 ou 32 pas." },
      { h: "Avec le morceau", p: "« Sa batterie, mes sons » rejoue la batterie du morceau coup pour coup avec ton kit. « Écrire sa batterie dans les pas » recopie la mesure en cours. Dans « Kits et rythmes », une machine arrive avec un rythme à elle. « Prendre ses sons » pose les vrais coups du morceau sur les huit voix. Le curseur dose l'original et la machine." },
      { h: "Les pas", p: "Un clic change la frappe. Choisis Roulement pour 2 à 4 coups dans un pas, Chance pour un pas qui ne joue pas à chaque fois, « Régler un pas » pour sa hauteur, son décalage et sa condition (un tour sur deux, seulement en cassure)." },
      { h: "Huit motifs", p: "Les lettres A à H gardent huit rythmes. « Motifs, cassures, outils » les enchaîne, pose des cassures, fait rouler une voix tant que tu tiens le doigt, répartit des coups, copie une voix, et sort un fichier MIDI. « Annuler » revient en arrière." },
      { h: "Vraies machines", p: "Un clic remplace les huit voix par les sons enregistrés d'une machine de ton dossier. Tu peux aussi prendre chaque voix dans une machine différente." },
    ],
  },
  vstfeed: {
    name: "Vrais sons vers VST",
    blocks: [
      { h: "À quoi ça sert", p: "Prend un morceau (platine, bibliothèque ou fichier du Mac), y découpe ses vraies notes, et les pose sur le clavier de n'importe lequel des 33 VST." },
      { h: "Comment faire", p: "Choisis le morceau. En face de chaque son (nappes, mélodie, basse, voix, riffs, effets, batterie), choisis le VST, écoute, puis « Nourrir ». « Nourrir d'un coup » pose tous les sons allumés." },
      { h: "Avec la platine", p: "« Joue sa partie » fait rejouer la ligne du morceau par le VST. « Suivre la platine » pose les sons tout seul à chaque nouveau morceau, avec tes choix gardés titre par titre (aussi dans Préparation, VST Prep)." },
      { h: "Vidéos de sons", p: "Des musiciens recréent ces sons dans leurs vidéos YouTube. Choisis une vidéo, cherche ou colle un lien : l'application sépare ses instruments, lit ses notes et la divise en moments. Choisis un moment, écoute, puis « Nourrir » le VST voulu. Les paroles du présentateur vont dans « Voix ». Ces sons restent sur ton Mac et appartiennent à leurs auteurs : garde-les pour ton usage." },
    ],
  },
  vstfx: {
    name: "Effets VST",
    blocks: [
      { h: "À quoi ça sert", p: "Pose des boîtes d'effet sur un morceau entier ou sur un seul de ses instruments : voix, basse, batterie, synthés, guitare, piano. Aucun synthé à ouvrir." },
      { h: "Comment faire", p: "Choisis la platine, puis « + Effet » sur une tranche : la façade de l'effet s'ouvre, tourne les boutons pendant que ça joue. Glisse un effet pour changer l'ordre, le voyant le met hors circuit. Clique un bouton et tape un nombre pour une valeur exacte. « Chaînes prêtes » pose plusieurs effets d'un coup sur la tranche allumée." },
      { h: "Bon à savoir", p: "Les effets rythmés suivent le tempo du morceau. Tes tranches restent en place quand tu changes de titre. Pour traiter un instrument seul, le morceau doit avoir ses stems (Préparation)." },
    ],
  },
  vstplay: {
    name: "Recréer un morceau",
    blocks: [
      { h: "À quoi ça sert", p: "Rejouer un morceau entier avec les VST. La batterie, la basse, la mélodie, les accords et le chant deviennent des pistes, chacune avec son instrument, son volume et son son." },
      { h: "Commencer", p: "Choisis un de tes morceaux préparés, ou dépose un fichier .mid que tu possèdes. Appuie sur « Lecture »." },
      { h: "Changer un son", p: "Sur chaque piste, la première liste choisit l'instrument, la seconde le son. « Seule » fait entendre une piste sans les autres." },
      { h: "Garder", p: "Envoie le résultat sur une platine, en fichier WAV, ou garde la partition en fichier MIDI." },
      { h: "D'où viennent les notes", p: "De tes propres morceaux, lues dans leurs stems, ou de ton fichier MIDI. Aucune partition n'est fournie avec l'application. Une lecture automatique peut se tromper sur quelques notes." },
    ],
  },
  vstremix: {
    name: "Remix DM",
    blocks: [
      { h: "À quoi ça sert", p: "Choisis un album et appuie sur « Jouer avec… » : la batterie, la basse, la mélodie et les accords du morceau sont rejoués par les machines de cet album. Le morceau doit avoir ses stems (Préparation)." },
      { h: "Chaque partie", p: "Le nom allume ou rend la partie, les flèches changent le son, le curseur dose l'original et la machine. Pour la batterie, les flèches passent aussi aux rythmes de l'album." },
      { h: "D'où viennent les sons", p: "Ils sont programmés dans l'esprit de chaque disque, sans enregistrement du groupe. Pour leur vrai son, ouvre un VST, « Choisir un son » : les lignes marquées « Vrai son »." },
    ],
  },
  kicklab: {
    name: "Kick Lab",
    blocks: [
      { h: "À quoi ça sert", p: "Fabriquer un kick techno et le jouer sur les temps du morceau, à la place du sien ou en plus." },
      { h: "Commencer", p: "Choisis un kick tout fait, clique « Écouter », puis « Lancer ». Il tombe tout seul sur les temps du deck qu'on entend." },
      { h: "Le grondement", p: "Le kick résonne dans une salle sombre et revient entre les coups : c'est le rumble de la techno de Berlin. Baisse « Clarté » pour ne garder que le grave." },
      { h: "Laisser la place", p: "« Pompe » écarte le morceau à chaque coup. « Cacher son kick » baisse la batterie du morceau sur chaque temps : il faut ses stems." },
      { h: "La note", p: "La queue du kick s'accorde à la tonalité du morceau. « Note - » et « Note + » la règlent à la main." },
      { h: "Garder", p: "« Garder en WAV » télécharge le kick pour l'utiliser ailleurs." },
    ],
  },
  breaks: {
    name: "Breaks",
    blocks: [
      { h: "À quoi ça sert", p: "Poser une batterie jungle, drum and bass ou hardcore sur le morceau, à son tempo." },
      { h: "Commencer", p: "Choisis un style, puis un break, et clique « Lancer ». Sur un morceau lent (80 à 90 BPM), active « Vitesse double »." },
      { h: "Jouer avec", p: "Tiens « Roulement » ou « Fill » appuyé. « Hacher » mélange les tranches du break, « Remettre droit » revient à l'original." },
      { h: "Le kit", p: "Douze boîtes à rythmes, ou les coups du morceau lui-même quand ses stems sont prêts." },
      { h: "Remplacer", p: "« Remplacer sa batterie » fait taire celle du morceau pendant que le break joue. Il faut ses stems." },
    ],
  },
  nuages: {
    name: "Nuages",
    blocks: [
      { h: "À quoi ça sert", p: "Les cinq dernières secondes du morceau sont rejouées en petits grains : brume, pluie, bégaiement ou orgue." },
      { h: "Commencer", p: "Lance un morceau, puis clique un ciel. Glisse le doigt sur l'image : à droite le présent, à gauche le passé, en haut les gros grains." },
      { h: "Figer", p: "« Figer » arrête la mémoire. Tu peux alors baisser ou changer le morceau : le nuage reste." },
      { h: "Les gestes", p: "Octave, Rafale, Noyer et Reculer agissent tant que tu appuies." },
      { h: "Au rythme", p: "Pluie laisse tomber les grains au hasard. Noires, Croches, Doubles et Syncopes les posent sur les temps du morceau." },
      { h: "Seul", p: "« Efface le morceau » fait taire les decks : il ne reste que le nuage. Tout revient quand tu arrêtes." },
    ],
  },
  maker: {
    name: "Compositeur",
    blocks: [
      { h: "À quoi ça sert", p: "Créer un morceau original dans l'esprit d'une de tes playlists, refaire un passage du deck dans un autre style, ou inventer sa suite. Tout se calcule sur ton Mac, rien n'est envoyé." },
      { h: "Nouveau morceau", p: "Clique une playlist : son style, son tempo et sa tonalité les plus courants sont repris. Choisis la durée, puis « Créer ». Les réglages viennent des noms, thèmes, groupes, étiquettes et artistes connus de tes sets, pas d'une écoute." },
      { h: "Chanté", p: "Écris tes paroles. [Verse] annonce un couplet et [Chorus] un refrain. Choisis la langue." },
      { h: "Affiner", p: "Change le style, l'humeur, le tempo et la tonalité, ou ajoute quelques mots. L'anglais est mieux compris." },
      { h: "AVA Rapide ou AVA Studio", p: "À « Moteur », AVA Rapide calcule vite. AVA Studio est plus abouti et plus long à calculer, jusqu'à trois minutes. « Refaire », à côté d'une création, relance la même demande pour obtenir une autre version." },
      { h: "Remixer un deck", p: "Place la tête de lecture au début du passage, choisis un style et la ressemblance. Le moteur refait la musique ; les paroles d'origine ne sont pas gardées." },
      { h: "Prolonger", p: "AudioCraft écoute les dix secondes avant la tête de lecture et invente la suite, en mono. Ce modèle est réservé à un usage non commercial." },
      { h: "Le résultat", p: "Écoute-le, pose-le sur un deck en pause, ou garde-le dans ta bibliothèque. Les six derniers restent là tant que l'app est ouverte." },
    ],
  },
  kontra: {
    name: "Kontra",
    blocks: [
      { h: "À quoi ça sert", p: "Jouer jusqu'à quatre vrais instruments en même temps, superposés ou partagés sur le clavier. L'organisation vient de KONTRA, un échantillonneur libre (DerpcatMusic, licence Apache 2.0)." },
      { h: "Commencer", p: "Clique un ensemble « Prêts à jouer », ou ouvre une tuile et choisis un instrument. Joue ensuite sur le clavier en bas : chaque touche porte la couleur de l'instrument qui répond." },
      { h: "Tes instruments", p: "Onglet « Les miens » : dépose un SFZ, une SoundFont SF2, un DecentSampler ou une batterie Hydrogen, en dossier ou en zip. Ils sont rangés dans Musique > DJSynth Instruments, et apparaissent aussi dans les sons du Synth et de Bass Lab." },
      { h: "Empiler et partager", p: "« Empiler un autre instrument » en ajoute un. « De » et « À » limitent sa zone : une basse à gauche, un piano à droite." },
      { h: "Joué par", p: "« La basse » ou « La mélodie » : Kontra joue les notes du morceau à la place du stem, qui se tait puis revient quand tu repasses sur « Moi ». Il faut les stems. « Les deux » va bien avec l'ensemble « Basse et Rhodes ». « Synth » : les accords et arpèges du Synth jouent tout ton empilement." },
      { h: "Vers les effets", p: "Dans Nuages, Billes ou Croisement, choisis « Kontra » comme source. Dans Dub Techno, « Kontra » le branche dans l'écho à bande." },
      { h: "Tonalité", p: "Allumé, aucune fausse note : chaque touche tombe sur une note du morceau en cours." },
      { h: "Limites", p: "Les banques Kontakt (.nki) ne se lisent pas ici. Un très gros instrument est allégé pour tenir en mémoire." },
    ],
  },
  billes: {
    name: "Billes",
    blocks: [
      { h: "À quoi ça sert", p: "Trois billes (grave, milieu, aigu) tirent des notes au sort dans la tonalité du morceau et frappent une corde, une cloche ou un verre." },
      { h: "Commencer", p: "Clique « Autre idée » : une nouvelle mélodie part et se répète. Recommence jusqu'à ce qu'elle te plaise." },
      { h: "Déjà vu", p: "À zéro, rien ne se répète. Au milieu, la boucle est fixe. Au bout, les mêmes notes reviennent dans un autre ordre." },
      { h: "Tri des notes", p: "Peu trié, toute la gamme joue. Plus trié, il ne reste que l'accord, puis une seule note." },
      { h: "Le morceau dans les cordes", p: "Choisis la batterie ou la voix : quatre cordes accordées au morceau se mettent à vibrer avec elle. Éteins « Mélodie » pour n'entendre que cela." },
    ],
  },
  croise: {
    name: "Croisement",
    blocks: [
      { h: "À quoi ça sert", p: "Deux sons en tordent un troisième : métal, cloche, robot ou bits." },
      { h: "Commencer", p: "Fais jouer les deux decks, clique « Lancer », puis glisse le doigt sur l'image. Avec les stems, un seul morceau suffit : voix et synthés, par exemple." },
      { h: "L'image", p: "De gauche à droite, six façons de croiser. De bas en haut, un son de plus en plus dur." },
      { h: "Au rythme", p: "« Quand » alterne le croisement et les decks : en croches, à contretemps, ou une mesure sur deux." },
      { h: "Rien ne sort", p: "Les anneaux ont besoin des deux sons en même temps. Si l'un se tait, les decks reviennent d'eux-mêmes." },
    ],
  },
  metal: {
    name: "Percussions d'usine",
    blocks: [
      { h: "À quoi ça sert", p: "Des objets frappés, en métal, verre ou bois, qui tournent autour du morceau comme des machines." },
      { h: "Le principe", p: "Chaque objet a sa longueur de boucle. Avec 16, 12 et 5 pas, les boucles se décalent et le motif met longtemps à revenir." },
      { h: "Commencer", p: "Choisis une scène, clique « Lancer », puis « Autre machine » pour en essayer d'autres." },
      { h: "Régler un objet", p: "Coups les répartit sur la boucle, Décalage les fait tourner, Note suit la tonalité du morceau, Étouffé enlève les aigus." },
      { h: "La salle", p: "Hangar ajoute l'écho des murs, Rouille salit le son, Vie enlève et ajoute des coups au hasard." },
    ],
  },
  dub: {
    name: "Dub Techno",
    blocks: [
      { h: "À quoi ça sert", p: "Un accord profond dans la tonalité du morceau, et un écho à bande qui sert aussi pour le mix." },
      { h: "Jeter dans l'écho", p: "Tiens « Le morceau » appuyé sur un temps, puis lâche : seules les répétitions restent. Avec les stems, jette juste la voix, la batterie ou les synthés." },
      { h: "Emballer", p: "Tant que tu appuies, l'écho grossit tout seul. Il ne peut pas dépasser un certain niveau. « Couper l'écho » arrête tout net." },
      { h: "L'accord", p: "Clique un pas : fort, doux, puis silence. « Jouer l'accord » éteint, il ne reste que l'écho." },
      { h: "La bande", p: "« Bande usée » fait flotter la hauteur, comme une vieille machine. Changer le temps de l'écho fait glisser le son." },
    ],
  },
  djmidi: {
    name: "Clavier et contrôleur MIDI",
    blocks: [
      { h: "À quoi ça sert", p: "Jouer les VST, la boîte à rythme, les sons d'effet et les effets des decks avec un clavier MIDI, ou piloter les decks avec un contrôleur DJ." },
      { h: "Jouer un VST", p: "Branche le clavier, clique « Clavier MIDI » sur le VST voulu : c'est tout. Touche un autre instrument à l'écran pour y passer. Vélocité, pédale, molettes et potards agissent dessus. Dans AVA Studio, les notes jouées s'enregistrent sur la piste." },
      { h: "Onglet Clavier", p: "Découpe le clavier en une, deux ou trois zones : par exemple une basse à gauche et des effets à droite. Choisis aussi ce que jouent les pads. Les effets d'un deck durent tant que tu tiens la touche. Sans clavier, clique les touches pour essayer." },
      { h: "Autres onglets", p: "Clique une fonction puis bouge un bouton, un pad ou un fader : lecture, volume, effets, stems coupés, séquence, son suivant. « Tout apprendre à la suite » les demande l'une après l'autre. Une commande apprise ne joue plus de note." },
      { h: "Reprise en douceur", p: "Si un fader n'est pas à la même place que celui de l'écran, il n'agit qu'une fois arrivé dessus : le son ne saute pas." },
      { h: "À savoir", p: "Tout est gardé pour la prochaine fois et reste actif module fermé." },
    ],
  },
  studio: {
    name: "Studio",
    blocks: [
      { h: "À quoi ça sert", p: "Trois outils inspirés de Logic Pro, posés sur la sortie générale : ils agissent sur tout ce que tu entends et sur ce que tu enregistres." },
      { h: "Mastering", p: "Lance le passage le plus fort du morceau et clique « Masteriser ce son ». L'assistant écoute 10 secondes, puis règle l'équilibre des fréquences, la largeur et le niveau selon le style : Propre (-14 LUFS), Club (-9), Chaud, Brillant. « Comparer » fait entendre le son d'origine au même volume. « Retenir comme modèle » écoute un morceau que tu aimes ; le style Modèle rapproche ensuite les autres de sa couleur. Tout reste réglable à la main ; un double-clic remet une bande à zéro." },
      { h: "Lire les mesures", p: "LUFS dit la force ressentie ; le trait jaune est le niveau visé. L'image stéréo est une ligne debout en mono et un nuage large en stéréo. « phase ! » prévient qu'une partie du son disparaîtra sur une enceinte mono." },
      { h: "Step FX", p: "Une grille de 16 pas sur la mesure du morceau : chaque ligne est un effet, chaque case un moment où il agit. Glisse pour en peindre plusieurs ; le curseur à droite dose l'effet. « Lancer » le laisse tourner, « Tenir pour jouer » ne l'applique que pendant l'appui. Le morceau doit jouer et avoir un tempo." },
      { h: "Capture", p: "La dernière minute est toujours en mémoire quand le module est ouvert. Choisis un nombre de mesures : elles sont coupées juste sur la mesure. « Garder » les met dans la Bibliothèque de sons, « WAV » télécharge le fichier." },
    ],
  },
  jam: {
    name: "Jams prêts à jouer",
    blocks: [
      { h: "À quoi ça sert", p: "Un jam règle d'un seul clic les quatre instruments qui jouent par-dessus le morceau : le Beat Lab (batterie), le Bass Lab (basse), le Synth (accords) et les Vox FX (harmonies de la voix). Au lieu de régler chacun, tu choisis un style et tout est prêt, avec quatre scènes pour faire évoluer le morceau." },
      { h: "En trois temps", p: "1) Charge un morceau sur une platine et active ses stems (bouton Stems du deck). 2) Clique un jam (Afro Sunset, Acid Warehouse, Dub Cave, Jungle Rinse, Night Drive, Boom Bap Dust, Drill Night) ou Surprends-moi, qui tire un genre cohérent au hasard. 3) Lance le morceau et joue les scènes." },
      { h: "Les scènes A, B, C, D", p: "A est l'intro (grosse caisse et charleston, pas de basse), B le groove complet, C le drop (le synthé joue, la voix chante en harmonie), D le break (sans grosse caisse, nappe et harmonie). Quand le morceau joue, la scène choisie arrive à la mesure suivante, jamais en plein milieu." },
      { h: "Si tu n'entends rien", p: "Les quatre modules doivent être ouverts dans le sélecteur de modules : un module fermé ne joue rien. L'état de chacun s'affiche sous les jams. Le tempo du jam est un tempo conseillé : le jam suit le tempo du morceau." },
    ],
  },
  remix: {
    name: "Remix auto",
    blocks: [
      { h: "À quoi ça sert", p: "Le Remix réécrit le morceau en direct à partir de ses quatre pistes. Il découpe le morceau en blocs de 8 mesures, devine leur rôle (intro, couplet, montée, drop, break, outro) et, pour chaque rôle, règle le niveau de chaque piste, des effets (filtre, réverbération, chœur) et, si tu veux, des sons ajoutés (batterie, basse, accords)." },
      { h: "Lire la grille", p: "Chaque colonne est une scène, chaque ligne une piste. La couleur dit le rôle de la scène (bleu intro, vert couplet, jaune montée, rouge drop, violet break, cyan outro) ; plus la cellule est lumineuse, plus la piste est forte. La colonne qui pulse est celle qui joue, au rythme du morceau. Clique l'en-tête d'une colonne pour désactiver la scène (le morceau revient à l'original), clique une cellule pour changer le niveau de la piste dans cette scène (éteint, un tiers, deux tiers, plein). Sous une colonne : FIL = filtre, KIT = batterie remplacée, CHO = chœur, + = sons ajoutés." },
      { h: "L'analyse des stems", p: "En plus de la préparation des niveaux, chaque stem est mesuré mesure par mesure dès son chargement : puissance, luminosité (le côté aigu) et nombre d'attaques, chacune relative au niveau fort de son propre stem, pour que « actif » veuille dire la même chose d'un morceau à l'autre. Le panneau liste ce que l'analyse trouve, avec les mesures et les secondes : le Drop (batterie et basse actives, puissance, aigus et attaques les plus hauts), le Refrain le plus répété à boucler, un Break ou un Breakdown instrumental (batterie absente, la fin d'un morceau qui s'éteint n'en est pas un), une Montée naturelle (le mix grimpe sur plusieurs mesures), la Voix seule ou la Batterie seule, et les passages Sans basse (le retour de la basse est un drop qui vient tout seul). Écouter place la lecture au début de la proposition. L'option Sources « Selon l'analyse » prend le drop, le break, la montée et le refrain du plan là où l'analyse les place ; « Ordre simple » reprend l'ordre habituel des blocs." },
      { h: "La préparation", p: "Dès que les stems du morceau sont chargés, bien avant de lancer le remix, le plan est préparé : la vraie puissance de chaque stem est mesurée toutes les demi-secondes, chaque scène est estimée avec ses niveaux, et un réglage de niveau est calculé pour que le morceau garde un volume régulier d'une scène à l'autre (un drop un peu au-dessus d'un couplet, un break en dessous). Pendant le remix, ce plan remplace la compensation automatique de gain : rien ne gonfle une transition. Le panneau indique combien de scènes ont été corrigées." },
      { h: "Les anneaux et les formes", p: "Sur la colonne qui joue, chaque cellule affiche un anneau qui se remplit du début à la fin de la scène. Une cellule peut aussi évoluer dans la scène : Montée (le niveau monte), Descente, Respiration (un cycle toutes les deux mesures). La forme est dessinée dans la cellule ; Maj + clic la change. Par défaut une montée ouvre l'autre et la voix, un break fait respirer l'autre, une outro laisse tout descendre." },
      { h: "Les réglages", p: "Style : dix manières d'arranger (Club, House, Techno, Trance, Drum and bass, Dub, Hip-hop, Trap, Lo-fi, Ambient). Durée : « Morceau » garde l'ordre d'origine ; ×1,5, ×2, ×3 réordonne et répète les blocs pour prolonger (cycles couplet, montée, drop, break, avec un drop final plus long). Contraste : à quel point les pistes tombent entre les scènes. Sons ajoutés : « Combler » fait jouer le jam du style là où une piste a été retirée, « Riche » ajoute aussi une couche de batterie, des accords et des harmonies sur les drops ; ouvre Beat Lab, Basse, Synthé et Voix pour les entendre. Voix : telle quelle, lavée (noyée de réverbération) ou retirée. Transitions : filtres, sourdine des breaks et silence avant le drop." },
      { h: "Les transitions", p: "Un changement de scène dure un temps (même rôle) ou deux temps (autre section), centré sur la frontière, avec une loi de puissance constante entre les niveaux : jamais de trou ni de bosse. Les pistes ne partent pas toutes ensemble : à la montée la batterie arrive d'abord, puis la basse, le reste et la voix ; à la descente, c'est l'inverse. Avant un drop, le trou ne coupe que la batterie et la basse : la voix et les harmonies restent, et tout revient échelonné (batterie 8 ms, basse 25 ms, reste 60 ms, voix 120 ms)." },
      { h: "Lancer et enregistrer", p: "Lancer le remix démarre à la position courante, Depuis le début part du début, Arrêt rend le morceau comme avant (niveaux, filtres, sons ajoutés). Enregistrer le remix lance tout depuis le début et télécharge un fichier WAV à la fin ; l'enregistrement est limité à 10 minutes." },
    ],
  },
  samplepad: {
    name: "Stem Sample Pad",
    blocks: [
      { h: "À quoi ça sert", p: "Chaque stem du morceau (batterie, basse, autre, voix) donne cinq samples trouvés à la préparation : des boucles qui se répètent et des coups coupés dans les blancs. Ils deviennent des pads que tu joues en rythme, calés sur le tempo." },
      { h: "Jouer", p: "Appuie sur un pad pour lancer son sample (une boucle repart sur la mesure, un coup part tout de suite). ● Live sur un pad vide prend les dernières mesures jouées du stem. Refresh propose les cinq samples suivants du stem sans couper ceux qui jouent. Clavier joue les pads au clavier de l'ordinateur." },
      { h: "Renommer", p: "Renommer fait apparaître sur chaque pad un bouton « Renommer » et rend les noms de stems cliquables. Clique, tape le nom, Entrée pour garder, Échap pour annuler ; un nom vide remet le nom d'origine. Les noms sont gardés pour ce morceau, et un nom suit son sample même si Refresh le déplace sur un autre pad." },
    ],
  },
  dx7: {
    name: "DX7",
    blocks: [
      { h: "À quoi ça sert", p: "Un synthé FM à six opérateurs, comme les claviers numériques des années 80. Il joue les accords du morceau en rythme (stabs), tenus, ou double la basse. Chaque son est calculé par modulation de phase : six oscillateurs sinusoïdaux qui se modulent entre eux selon un algorithme." },
      { h: "Les sons", p: "Douze voix rangées par famille (claviers, cuivres, basses, percussions, orgues, nappes, vents, danse). L'afficheur donne le numéro et le nom, l'algorithme (ALG) et le taux de rétroaction (FB). Le schéma dessiné dessous montre quels opérateurs sont entendus (en orange) et lesquels modulent les autres (en noir)." },
      { h: "Jouer", p: "Joue : « Stabs » frappe des accords sur le rythme choisi, « Accords tenus » les tient une mesure, « Double la basse » rejoue la basse du morceau avec le son choisi. Les pads du bas jouent à la main les accords de la tonalité (maintiens-les) et Stab déclenche un accord tout de suite. Octave décale tout d'une octave. Remplacer fait disparaître la partie d'origine (le stem « autre », ou la basse) et Douceur règle combien elle reste dessous." },
      { h: "Les potards", p: "Niveau : volume. Brillance : à quel point les modulateurs poussent, donc la richesse en harmoniques (0 = son rond, 200 % = métallique). Durée : longueur des stabs. Réverb et Écho : espace autour du son. Les vumètres montrent le niveau de sortie générale." },
    ],
  },
  jambass: {
    name: "Bass Lab",
    blocks: [
      { h: "À quoi ça sert", p: "Un instrument de basse numérique posé sur la basse du morceau : il peut la doubler d'un sub, rejouer sa partie note par note avec un autre son, ou jouer une ligne de basse tirée des accords du morceau, toujours dans la tonalité." },
      { h: "Le son", p: "Son : synthé (neuf caractères : Acid, Reese, 808, Funk, Moog, FM pop, Hoover, Donk, Berlin), une basse réelle (aux doigts, contrebasse, slap, fretless, tuba, piano) ou l'Orchestre : contrebasses, violoncelles, cordes et cors qui jouent tous la même note de basse." },
      { h: "La ligne", p: "Off : aucune ligne. Reprise : la partie de basse du morceau rejouée note par note. Racine, Contretemps, Octaves, Rebond, Galop, Acid : des motifs tirés des accords. Relance ajoute un petit trait tous les 4 ou 8 temps." },
      { h: "Les potards", p: "Voix : Niveau, Timbre (clarté), Env (profondeur du filtre), Sustain (notes plus longues) et Relâche (queue après la note). Effets : Réverb et Écho colorent la ligne et le Sub (pas la basse d'origine du morceau), avec le temps de l'écho. Clavier D\'Essai : un petit piano de deux octaves pour entendre le son avec tous ses réglages sans lancer le morceau. Modulation : LFO vitesse et LFO prof. font osciller le filtre du synthé, ou la hauteur (vibrato) d'un instrument réel ; Réso règle la résonance du filtre du synthé. Stem : Sub double les notes du morceau, Drive sature, Tone filtre, Wobble et Pompe (la basse s'efface à chaque kick)." },
      { h: "Remplacer", p: "Remplacer coupe la basse d'origine et la remplace par le module ; Douceur règle la part d'original gardée dessous (0 = brut, 50 % = l'ancienne Douce, au-delà le son se ferme davantage)." },
    ],
  },
  slicer: {
    name: "Slicer",
    blocks: [
      { h: "À quoi ça sert", p: "Le Slicer prend la mesure en cours, la découpe en 8 ou 16 tranches égales numérotées, et les rejoue dans l'ordre que tu écris, calé sur le tempo. Avec un ordre normal tu n'entends rien de différent ; avec un ordre inversé, bégayé ou haché, la mesure se transforme." },
      { h: "Le principe en une phrase", p: "Chaque touche joue la tranche écrite dessus. Les touches sont les pas de la mesure, de gauche à droite ; le chiffre sur la touche est la tranche qu'elle joue (01 = le début de la mesure). La lumière au-dessus montre le pas qui joue en ce moment." },
      { h: "Pour commencer", p: "1) Lance un morceau sur la platine. 2) Appuie sur Slice : le voyant s'allume. 3) Tourne Motif : Inverse joue la mesure à l'envers, Bégaie répète le début de chaque temps, Demi la ralentit, Double l'accélère, Saut fait un accroc, Aléa mélange, Hache alterne son et silence. 4) Pour écrire ton propre ordre, glisse une touche vers le haut ou le bas pour changer sa tranche (tout en bas, --, c'est le silence), glisse le long de la rangée pour recopier une valeur, double-clique pour le silence, maintiens une touche pour boucler sa tranche." },
      { h: "Les réglages", p: "Source : tout le morceau ou une seule piste (batterie, basse, autre, voix) si les stems sont actifs. Décalage : décale le début de la mesure si le découpage n'est pas calé sur le bon temps. Porte : quelle part de chaque pas sonne (court = percussif). Swing : retarde un pas sur deux. Trou : chance qu'un pas soit muet, tirée une fois par mesure. Hauteur : transpose le Slicer de ±12 demi-tons. Douceur : combien de l'original reste sous les tranches (0 = coupé). Tranches : 8 ou 16." },
      { h: "La carte de la mesure", p: "Sous la phrase d'accueil, le Slicer dessine ce qu'il fait. La rangée du haut est la mesure en cours telle qu'elle est, découpée en tranches numérotées, chacune avec sa forme d'onde et sa couleur. La rangée du dessous est ce que tu entends, pas à pas : la tranche jouée à chaque pas, avec la même couleur et le même numéro. Un motif inversé se lit donc comme les mêmes couleurs dans l'ordre contraire ; un bégaiement comme une même couleur répétée ; un silence comme une case vide. Une phrase dessous décrit le motif (dans l'ordre, à l'envers, bégayé, haché, mélangé), et le pas qui joue est entouré."},
      { h: "L'afficheur", p: "Au repos il montre la source, le motif, la position (>05) et la tranche entendue (TR12). Quand tu touches une touche il affiche le pas et sa tranche ; quand tu tournes un potard il affiche la valeur pendant deux secondes. SLICE OFF veut dire que le morceau joue tel quel." },
    ],
  },
  voicelab: {
    name: "Voix humaines",
    blocks: [
      { h: "À quoi ça sert", p: "Ajoute à la voix du morceau d'autres voix humaines calculées à l'avance : un doublage, des harmonies dans la gamme (tierce, quinte), l'octave grave, une voix de femme, d'homme, d'enfant, un chuchotement, une foule. Elles jouent calées sur le morceau, dans la chaîne de la voix." },
      { h: "Utiliser", p: "Prépare les stems du morceau : les voix se calculent ensuite toutes seules (environ 30 secondes). Allume les pads de ton choix, ils se cumulent. Le potard Niveau règle le volume de l'ensemble." },
      { h: "Doublage et foule", p: "Le doublage et la foule sont la même voix légèrement en retard avec un retard qui respire lentement, comme plusieurs prises : pas de transposition, donc pas de grésillement. Les harmonies, l'octave et les voix de femme, d'homme et d'enfant sont des transpositions qui gardent le timbre." },
    ],
  },
  vocoder: {
    name: "Vocodeur",
    blocks: [
      { h: "À quoi ça sert", p: "La voix du morceau fait parler un accord du morceau : le timbre de la voix est imprimé sur un son de synthé qui joue les notes de l'accord. Sept variantes : Studio, Robot, Chœur, Talk, Murmure, Cristal, Grave." },
      { h: "Utiliser", p: "Prépare les stems du morceau. Allumer lance le vocodeur sur la voix. Remplacer fait disparaître la voix d'origine pour n'entendre que la version vocodée ; Douce (potard Douceur) arrondit le son. Choisis une variante, puis règle Niveau, Timbre et Souffle." },
    ],
  },

  drums: {
    name: "Boîte à rythmes",
    blocks: [
      { h: "À quoi ça sert", p: "Une boîte à rythmes à pads, comme un sampleur de studio : tu joues les sons à la main sur 16 pads, ou tu écris un motif de 16 pas qui tourne en boucle. C'est une batterie de la machine, indépendante de celle du morceau." },
      { h: "Lancer", p: "Start lance le motif, Stop l'arrête. Suivre est allumé quand une platine est maître : la boîte à rythmes suit son tempo (l'afficheur montre EXT). Sans platine maître, les boutons - et + règlent le tempo." },
      { h: "Kit et motif", p: "Kit choisit parmi douze modèles : 808, 909, techno, 707, Linn, CR-78, Simmons, SP-1200, acoustique, DMX, 606, moderne (le texte sous les boutons décrit le son). Motif charge un des dix rythmes tout prêts (house, techno, électro, hip-hop, trap, drum and bass, reggaeton, disco, breakbeat, minimal), avec son tempo si aucune platine n'est maître. L'afficheur donne le kit, le motif et le tempo." },
      { h: "Les deux modes des pads", p: "En mode Jeu, les pads 1 à 8 jouent les huit sons (kick, snare, clap, charleston fermé et ouvert, tom, rim, perc) doucement, et les pads 9 à 16 les mêmes plus fort. 16 Niveaux fait jouer les 16 pads avec la voix choisie, de très doux à plein. Repeat répète le pad maintenu à la division choisie (1/4 à 1/32), de plus en plus doucement. En mode Pas, les 16 pads sont les 16 pas de la voix choisie dans la colonne de gauche : appuie pour allumer un coup, encore pour l'accent, encore pour l'éteindre ; le voyant au-dessus d'un pad montre le pas qui joue." },
      { h: "Les réglages", p: "La colonne Voix choisit le son à jouer ou à écrire ; M coupe un son. Niveau voix, Accord (± 6 demi-tons) et Durée règlent la voix choisie. Swing retarde un pas sur deux. Niveau est le volume général. Fill maintenu lance un remplissage, Break maintenu coupe le rythme, Aléa invente un motif, Vider l'efface, Quantifier cale les coups joués à la main sur la grille, Effets ouvre le rack d'effets de la machine." },
    ],
  },
  djsynth: {
    name: "Synthé DJ",
    blocks: [
      { h: "À quoi ça sert", p: "Un petit synthé de basse et de stabs pour jouer à la main par-dessus le morceau, dans sa tonalité. Il est pensé pour le live : sons directs, gamme du morceau, effets simples." },
      { h: "Comment s'en servir", p: "Joue avec le clavier de l'écran ou celui de l'ordinateur. Choisis entre Basse et Stab, règle la brillance et la durée, et laisse le morceau te donner la tonalité : les notes jouées restent justes avec lui." },
    ],
  },
  harmony: {
    name: "Harmonie",
    blocks: [
      { h: "À quoi ça sert", p: "Elle lit la tonalité des deux morceaux (système Camelot) et te dit s'ils vont bien ensemble pour un mixage harmonique. Elle propose aussi le décalage de hauteur qui les accorde." },
      { h: "Comment s'en servir", p: "Charge un morceau sur chaque platine : la clé, le tempo et la compatibilité s'affichent. Quand les deux sont compatibles (même clé, clé voisine, relative), le mixage sonne juste ; sinon utilise le décalage proposé, ou un mouvement d'harmonie pour passer d'une clé à l'autre." },
    ],
  },
  synth: {
    name: "Synthé",
    blocks: [
      { h: "À quoi ça sert", p: "Le synthé complet de l'application : oscillateurs, filtre, enveloppe, effets, arpégiateur, accords et instruments réels. Il joue à la main ou suit les accords du morceau." },
      { h: "Comment s'en servir", p: "Choisis un son dans la liste (synthés, claviers, cordes, cuivres, guitares...), joue au clavier, puis règle l'attaque, le relâchement, le sustain, l'octave, l'écho et l'arpégiateur. Les panneaux « Paramètres sonores », « Contrôles de jeu » et « Accords » regroupent les réglages par usage." },
    ],
  },
  soundfx: {
    name: "FX Sonores",
    blocks: [
      { h: "À quoi ça sert", p: "Des bruitages et effets de scène à déclencher : impacts, risers, balayages, sirènes, pour souligner un passage ou annoncer un drop." },
      { h: "Comment s'en servir", p: "Appuie sur un pad pour déclencher l'effet. Les potards règlent le volume et la durée. Place un riser avant un drop et un impact sur le premier temps." },
    ],
  },
  jamsynth: {
    name: "Synth (jam)",
    blocks: [
      { h: "À quoi ça sert", p: "Un synthé qui joue tout seul dans la tonalité du morceau : arpèges, stabs ou nappes, calés sur les accords et le tempo." },
      { h: "Comment s'en servir", p: "Trois grands potards, les macros, changent le caractère d'un seul geste : Timbre (le ton et la richesse des accords : triades, septièmes, neuvièmes), Mouvement (la souplesse du jeu, la durée des notes, la vitesse, la pompe sur les kicks) et Espace (largeur, écho et relâche). Chaque macro règle plusieurs potards plus bas, que tu peux retoucher un par un ; à leur position de départ, rien ne change. Choisis un mode (Arp, Stab, Nappe, Accords...), un son et une cadence ; il suit les accords du morceau. Remplacer fait disparaître le stem « autre » d'origine pour n'entendre que le synthé, et Douceur règle la part d'original gardée dessous. Les scènes A à D mémorisent des réglages que tu rappelles sur la mesure suivante." },
    ],
  },
  djkbd: {
    name: "Clavier DJ",
    blocks: [
      { h: "À quoi ça sert", p: "Un clavier de performance pour jouer le morceau : tranches du morceau, effets et drops sur les touches." },
      { h: "Comment s'en servir", p: "Chaque touche déclenche une action calée sur le tempo : une tranche du morceau, un effet, un drop. Joue-les au clavier de l'ordinateur ou en cliquant." },
    ],
  },
  dance: {
    name: "Montée & Drop",
    blocks: [
      { h: "À quoi ça sert", p: "Construit une montée d'énergie sur 4, 8 ou 16 temps puis lâche le drop pile sur le temps, avec une pompe sur les pistes." },
      { h: "Comment s'en servir", p: "Choisis la longueur de la montée, lance-la : le module filtre, accélère et tend le son, puis le drop remet tout en place sur le temps suivant." },
    ],
  },
  supersampler: {
    name: "Super Sampler",
    blocks: [
      { h: "À quoi ça sert", p: "Un sampleur complet : tu charges un son (stems du morceau, YouTube, fichier WAV 24 bits), tu le découpes en pads et tu le rejoues." },
      { h: "Comment s'en servir", p: "Charge une source, place les repères de découpe, puis joue les pads. Chaque pad a sa hauteur, son enveloppe et son sens de lecture. L'afficheur montre la forme d'onde." },
    ],
  },
  sampler: {
    name: "Sculpteur de son",
    blocks: [
      { h: "À quoi ça sert", p: "Il transforme le son en direct : tu en sculptes le timbre avec des réglages de forme d'onde et de filtres." },
      { h: "Comment s'en servir", p: "Charge le son, puis règle les paramètres de sculpture et écoute le résultat en temps réel." },
    ],
  },
  solar42: {
    name: "Solar 42F",
    blocks: [
      { h: "À quoi ça sert", p: "Une nappe de synthé dans la tonalité du morceau qui suit ses accords et s'efface quand la voix chante. Le Gel fige un stem pour le faire durer." },
      { h: "Comment s'en servir", p: "Allume la nappe, choisis son ouverture (Ouverture) et laisse-la suivre les accords. Gel maintient un stem du morceau figé comme un drone." },
    ],
  },
  rhythm: {
    name: "Liaisons rythmiques",
    blocks: [
      { h: "À quoi ça sert", p: "Le module écoute le rythme détecté dans le morceau (batterie, basse, voix, kick, snare, charleston, temps, mesure, phrases) et s'en sert pour piloter d'autres modules : un coup de kick peut faire pomper la basse, chaque note de basse jouer un synthé, chaque mesure déclencher un effet. Les notes détectées ne sont pas jouées : elles commandent." },
      { h: "La baie de brassage", p: "À gauche, les sources ; à droite, les cibles (synthèse, boîte à rythmes, sampleur, filtre, pompe, effets, clavier DJ, presets). Tire un câble d'une source vers une cible, ou clique la source puis la cible : la liaison existe, avec des réglages par défaut. Le point lumineux d'une source ou d'une cible montre qu'elle a au moins une liaison. Choisis la platine (A ou B) en haut." },
      { h: "Lire un câble", p: "La couleur du câble est celle de la cible. Son épaisseur est l'intensité, ses tirets sont la grille (trait plein : un temps, tirets longs : deux par temps, points : quatre par temps), sa transparence est la probabilité qu'un coup passe. Un câble grisé est en sourdine. Passe la souris sur une source pour mettre en avant ses câbles." },
      { h: "Régler une liaison", p: "Clique un câble. Intensité est le grand potard. Grille cale chaque coup sur le temps, le demi-temps ou le quart de temps. Probabilité donne la chance qu'un coup passe. Décalage avance ou retarde de ± 50 ms. Transposition apparaît pour les cibles mélodiques, Motif pour les cibles rythmiques (un coup sur deux, un sur trois, un sur quatre). Double-clique un câble pour le couper, Supprimer pour l'effacer." },
      { h: "Le reste", p: "Sous la baie, les recettes (le morceau transformé en un clic : pompe house, gate trance, tension de breakdown, dub, drop qui claque), les scènes et la liste détaillée de chaque platine donnent accès aux dizaines de réglages fins." },
    ],
  },
};

export function moduleHelp(key: string): ModuleHelp {
  const d = DETAILED[key];
  if (d) return { name: d.name, blocks: [...d.blocks, ...(/^vst(?!drum|feed|remix)/.test(key) ? SYNTH : []), COMMON] };
  const b = MODULE_BASE_HELP[key];
  if (!b) return { name: key, blocks: [COMMON] };
  const blocks: HelpBlock[] = [];
  if (b.desc) blocks.push({ h: "À quoi ça sert", p: b.desc });
  if (b.texts.length) blocks.push({ h: "Comment s'en servir", p: b.texts.join(" ") });
  blocks.push(COMMON);
  return { name: b.name || key, blocks };
}

export const HELPED_MODULES = Object.keys(MODULE_BASE_HELP);
