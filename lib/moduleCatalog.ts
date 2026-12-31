// Every module once: what it is for, where it lives, and how the rack that shows them is arranged.
export const GROUPS = [
  { id: "mix", label: "Enchaîner deux morceaux", hint: "Les deux decks ensemble", accent: "oklch(0.84 0.13 70)" },
  { id: "remix", label: "Remixer le morceau", hint: "Rejouer, couper, relancer ses parties", accent: "oklch(0.80 0.10 300)" },
  { id: "pads", label: "Le morceau en pads", hint: "Un module par instrument du morceau", accent: "oklch(0.80 0.10 340)" },
  { id: "voix", label: "Voix", hint: "Transformer et doubler le chant", accent: "oklch(0.80 0.10 20)" },
  { id: "jouer", label: "Rythmes et instruments", hint: "Ajouter batterie, basse et synthés", accent: "oklch(0.82 0.10 165)" },
  { id: "ambiance", label: "Écoute et ambiance", hint: "Calme, acoustique, atmosphères", accent: "oklch(0.82 0.09 200)" },
  { id: "outils", label: "Préparer et finir", hint: "Stems, mastering, contrôleur", accent: "oklch(0.88 0.06 110)" },
  { id: "effets", label: "Effets des decks", hint: "Apparaissent sur chaque deck", accent: "oklch(0.78 0.14 45)" },
  { id: "son", label: "Régler le son des decks", hint: "Apparaissent sur chaque deck", accent: "oklch(0.80 0.10 235)" },
] as const;
export type GroupId = (typeof GROUPS)[number]["id"];

// place: in the rack under the decks (wide: a full row by default), on each deck, in the mixer, or in AVA Studio only
export interface ModuleDef { key: string; name: string; what: string; group: GroupId; place: "rack" | "deck" | "mixer" | "studio"; wide?: boolean; words?: string }
const R = (group: GroupId, key: string, name: string, what: string, words = "", wide = false): ModuleDef => ({ key, name, what, group, place: "rack", words, wide });
const V = (group: GroupId, key: string, name: string, what: string, words = ""): ModuleDef => ({ key, name, what, group, place: "studio", words, wide: true }); // an instrument: it opens in AVA Studio, the console keeps to the mix
const D = (group: GroupId, key: string, name: string, what: string, words = ""): ModuleDef => ({ key, name, what, group, place: "deck", words });

// the order here is the order of the rack until the user moves something
export const MODULES: ModuleDef[] = [
  R("outils", "stemprep", "Préparation des stems", "Sépare batterie, basse, voix et autres sons d'un morceau", "separation bibliotheque pistes", true),
  R("mix", "copilot", "Copilote", "Lance et mixe le morceau suivant tout seul, au bon moment", "auto automatique phrase transition sync calage", true),
  R("mix", "stemswap", "Échange de stems", "La batterie de A sous la voix de B, partie par partie", "mashup pistes transition", true),
  R("mix", "mashup", "Mashup", "La voix d'un deck sur l'instrumental de l'autre", "acapella tonalite tempo"),
  R("mix", "gel", "Gel", "Fige l'instant en nappe infinie, et passe à n'importe quel morceau", "freeze paulstretch ambient drone transition tempo tonalite", true),
  R("mix", "croise", "Croisement", "Deux sons se tordent l'un l'autre : les deux decks, ou la voix et la batterie", "ring modulator anneau warps mutable metal robot bits", true),
  R("mix", "harmony", "Harmonie", "Tonalité des deux decks et accords qui vont ensemble", "key camelot transposer"),
  R("mix", "scratch", "Scratch", "18 techniques sur pads, disque à la main, rolls et freins", "vinyle platine censor backspin", true),
  R("remix", "maker", "Compositeur", "Crée un morceau dans l'esprit d'une playlist, ou refait celui du deck dans un autre style", "ava studio music audiocraft musicgen ia generer creer composer chanson paroles prolonger remixer", true),
  R("remix", "remix", "Remix auto", "Réarrange le morceau : intro, montée, drop, break", "club dub hip-hop arrangement"),
  R("remix", "microstems", "Micro-stems", "Les plus petites pièces du morceau, en kit et en boucles", "granulaire texture"),
  R("remix", "nuages", "Nuages", "Le morceau en pluie de grains : le figer, l'étirer, le noyer", "granulaire clouds mutable freeze ambient texture grains begaiement", true),
  R("remix", "samplepad", "Stem Sample Pad", "5 samples par stem, prêts à jouer", "boucle echantillon", true),
  R("remix", "launcher", "Lanceur", "Impacts, montées, fills et phrases lancés sur le temps", "clip scene ableton", true),
  R("remix", "solos", "Solos", "Une piste seule, ou tout sauf elle, puis retour sur le temps", "isoler acapella instrumental"),
  R("remix", "dance", "Montée & Drop", "Build-up de 4, 8 ou 16 temps et drop sur le temps", "build riser pompe sidechain"),
  R("remix", "slicer", "Slicer", "Découpe la mesure en tranches et la rejoue autrement", "decoupe tranche glitch"),
  R("remix", "djkbd", "Clavier DJ", "Tranches du morceau, effets et drops au clavier", "touches"),
  R("remix", "supersampler", "Super Sampler", "Échantillonneur : stems, YouTube, enregistrement", "mpc sample wav"),
  R("pads", "drumlab", "Batterie du morceau", "Kick, caisse et charley du morceau, roulements", "drum stem roll"),
  R("pads", "voicechop", "Voix du morceau", "Les 8 syllabes les plus nettes, bégaiement, écho", "chop vocal chant"),
  R("pads", "bassslice", "Basse du morceau", "Ses 8 notes les plus nettes et des boucles", "stem"),
  R("pads", "otherslice", "Autres du morceau", "Synthés, guitares et nappes en 8 pads", "stem"),
  R("pads", "guitarslice", "Guitare du morceau", "Ses 8 notes les plus nettes (préparation en 6 pistes)", "stem"),
  R("pads", "pianoslice", "Piano du morceau", "Ses 8 notes les plus nettes (préparation en 6 pistes)", "stem"),
  R("voix", "jamvox", "Vox FX", "Jets en rythme sur la voix, harmonie à la tierce", "vocal chant"),
  R("voix", "voicelab", "Voix humaines", "Doublage, harmonies, octave, chuchoté, foule", "choeur vocal chant", true),
  R("voix", "vocoder", "Vocodeur", "La voix fait parler un accord : robot, chœur, talk", "daft punk vocal", true),
  R("jouer", "jambeat", "Beat Lab", "Boîte à rythmes qui rejoue la batterie du morceau", "808 linndrum drum rythme"),
  R("jouer", "drums", "Boîte à rythmes", "Pas à pas, kits et motifs", "drum 808 909 sequenceur"),
  R("jouer", "jambass", "Bass Lab", "Sub sur les notes de basse, pompe sur les kicks, wobble", "basse"),
  R("jouer", "acid", "Acid 303", "Ligne acide dans la tonalité, motifs inventés à la demande", "tb303 techno basse sequenceur squelch rave", true),
  R("jouer", "kicklab", "Kick Lab", "Kick techno sur mesure, accordé au morceau, avec grondement", "techno rumble hardcore gabber batterie 909", true),
  R("jouer", "kontra", "Kontra", "Tes instruments et ceux de DJSynth, empilés sur un clavier", "echantillonneur sampler sfz sf2 soundfont decentsampler hydrogen kontakt piano orchestre clavier rack bibliotheque split", true),
  R("jouer", "billes", "Billes", "Des mélodies inventées dans la tonalité, sur cordes, cloches et verre", "generatif aleatoire marbles rings mutable corde cloche marimba harpe arpege resonateur", true),
  R("jouer", "breaks", "Breaks", "40 batteries jungle et drum and bass à la place de celle du morceau", "amen breakbeat dnb hardcore ragga neuro hacher", true),
  R("jouer", "metal", "Percussions d'usine", "Cloches, barres, verre et câbles frappés, en boucles décalées", "techno industriel metal polyrythmie euclide", true),
  R("mix", "dub", "Dub Techno", "Accords profonds et écho à bande où jeter le morceau", "delay echo bande stab chord reggae berlin", true),
  R("jouer", "djsynth", "Synthé DJ", "Basse et stabs à jouer par-dessus", "clavier"),
  R("jouer", "jamsynth", "Synth", "Arpèges, stabs et nappes dans la tonalité du morceau", "clavier accord"),
  R("jouer", "synth", "Synthé", "Un synthé classique au clavier", "clavier oscillateur"),
  R("jouer", "dx7", "DX7", "Synthé FM : stabs, accords tenus, basse doublée", "yamaha clavier annees 80", true),
  R("jouer", "solar42", "Solar 42F", "Nappe qui suit les accords et s'efface sous la voix", "drone pad ambient", true),
  V("jouer", "vstserum", "Serum X (VST)", "Synthé Wavetable & Supersaw live synchronisé aux platines", "vst synthe wavetable serum fl studio fruity loops harmor supersaw wobble arpege remix"),
  V("jouer", "vstjuno", "Juno-106 Pro (VST)", "Synthé polyphonique analogique & Chorus BBD I/II en tonalité", "vst synthe juno roland logic pro retro chorus analogique accords arpege remix"),
  V("jouer", "vstmoog", "Sub-37 Moog (VST)", "Basse & lead mono Ladder avec Glide, Drive et séquenceur 16 pas", "vst synthe moog sub37 basse mono fl studio 3xosc glide sidechain remix"),
  V("jouer", "vstalchemy", "Alchemy Pad (VST)", "Nappes spectrales 2D X/Y & Shimmer synchronisées aux decks", "vst synthe alchemy logic pro pad nappe granulaire shimmer morphing xy ambient remix"),
  V("jouer", "vsttb303", "TB-303 Acid Pro (VST)", "Ligne acide Diode-Ladder avec Accent, Slide et Fuzz synchronisée aux decks", "vst synthe tb303 acid roland fl studio transistor bass rave techno squelch slide accent remix"),
  V("jouer", "vstfm8", "Sytrus FM-8 (VST)", "Synthèse FM 2-opérateurs (Ratio, Index, Decay) : donk, growl, cloches et basses UK", "vst synthe fm8 sytrus fl studio logic efm1 fm donk garage growl epiano cloche remix"),
  V("jouer", "vstorgan", "Hammond B3 Pro (VST)", "Orgue à 9 tirettes harmoniques, Rotary Leslie Lent/Rapide et percussion 3e", "vst synthe hammond b3 orgue logic pro vintage leslie tirettes drawbars house gospel clav remix"),
  V("jouer", "vstpluck", "CMI / Sakura Pluck (VST)", "Modélisation physique cordes Karplus-Strong · Chassis Fairlight CRT 1981", "vst synthe pluck harpe koto sakura arturia cmi fairlight sculpture kalimba guitare marimba cordes remix"),
  V("jouer", "vstprophet", "Prophet-5 V (VST)", "Polyphonique analogique Sequential Noyer 1978 · Poly-Mod, cuivres & nappes", "vst synthe prophet arturia sequential circuits 1978 80s analogique poly cuivres blade runner remix"),
  V("jouer", "vstobxa", "OB-Xa V (VST)", "Oberheim 1981 rayures bleues · Cuivres Jump, DM & nappes stéréo", "vst synthe obxa oberheim arturia 1981 80s jump brass synthpop depeche mode poly remix"),
  V("jouer", "vstcs80", "CS-80 V (VST)", "Yamaha Vangelis Bronze 1977 · Cuivres expressifs, Ring-Mod & Blade Runner", "vst synthe cs80 yamaha arturia vangelis blade runner 1977 80s brass ring mod ribbon pad remix"),
  V("jouer", "vstsolina", "Solina & Mellotron V (VST)", "Ensemble cordes BBD Triple-Chorus & chœurs bande · Teck 1974", "vst synthe solina mellotron arturia string ensemble cordes choeur flute tape bbd chorus 70s 80s remix"),
  V("jouer", "vstarp", "ARP 2600 V (VST)", "Semi-modulaire patch noir & orange 1971 · S&H, leads & séquences", "vst synthe arp2600 arp arturia 1971 modulaire patch orange tangerine r2d2 sequence remix"),
  V("jouer", "vstpiano", "Stage-73 & Piano V (VST)", "Fender Rhodes, Wurlitzer 200A, Clavinet D6 & Piano Club · Chrome 1975", "vst synthe stage73 rhodes wurlitzer piano clavinet arturia 1975 ep tremolo vibrato house remix"),
  V("jouer", "vstms20", "MS-20 V (VST)", "Double filtre résonant Korg HP+LP 1978 · Da Funk, Acid & Industrial", "vst synthe ms20 korg arturia 1978 daft punk da funk filtre acid industrial basse remix"),
  V("jouer", "vstbuchla", "Buchla Easel V (VST)", "Wavefolder West-Coast & Low-Pass Gate · Bleu Cobalt & Jaune 1973", "vst synthe buchla easel arturia 1973 west coast wavefolder lpg bongo krell plucks remix"),
  V("jouer", "vstjup8", "JUP-8 V / Jupiter-8 (VST)", "Roland Jupiter-8 1981 · Flancs Alu, Touches Multicolores & Poly Brass", "vst synthe jupiter8 jup8 roland arturia 1981 80s poly brass duran thriller crossmod remix"),
  V("jouer", "vstsync", "Synclavier V (VST)", "NED Synclavier II 1980 · Partiels Additifs + FM, Alu Champagne & Bois", "vst synthe synclavier ned arturia 1980 80s additif fm beat it gong genesis bell remix"),
  V("jouer", "vstemu", "Emulator II V (VST)", "E-mu 12-Bit 1984 · Bleu Ardoise, Disquettes 5.25\" & Crunch Analogique", "vst synthe emulator emu arturia 1984 80s 12bit floppy depeche mode shakuhachi choeur remix"),
  V("jouer", "vstmello", "Mellotron M400 V (VST)", "Lecteur de Bandes 1970 · Cabinet Ivoire, Bobines Animées & Flûte/Cordes", "vst synthe mellotron m400 arturia 1970 tape bande flute strawberry violons choeur remix"),
  V("jouer", "vstpigments", "Pigments Polychrome V (VST)", "Arturia Flagship Hybride · Châssis Obsidienne & 4 Macros Polychromes", "vst synthe pigments arturia moderne polychrome wavetable granulaire macros afterlife festival remix"),
  V("jouer", "vstwave", "Wavestation / Prophet VS (VST)", "Synthèse Vectorielle 4 Coins A/B/C/D · Rack Noir & Or 1990", "vst synthe wavestation korg prophet vs arturia 1990 vector joystick jarre pad bell remix"),
  V("jouer", "vstppg", "PPG Wave 2.2 V · DM (VST)", "Wavetables 8-Bit Bleu Prusse 1982 · Everything Counts, Stripped & Black Celebration", "vst synthe ppg wave depeche mode arturia 1982 80s new wave synthpop everything counts stripped"),
  V("jouer", "vstbasildon", "DM · Basildon Analog (VST)", "System-100M / Pro-One · Just Can't Get Enough, Enjoy the Silence, Personal Jesus", "vst synthe depeche mode basildon violator speak spell pro one system 100m sh101 enjoy silence personal jesus"),
  V("jouer", "vsthansa", "Hansa Industrial Clang · DM (VST)", "Percussions métalliques, enclumes & rails Berlin 1983 · People Are People & Pipeline", "vst synthe depeche mode hansa berlin industrial clang fairlight emax people are people pipeline metal"),
  V("jouer", "vstviolator", "Violator Dark Choir & Strings · DM (VST)", "Chœurs gothiques, nappes D-50/M1 & cordes 1990 · Halo, Strangelove & Waiting for the Night", "vst synthe depeche mode violator choir strings d50 m1 halo strangelove enjoy silence gothique"),
  V("jouer", "vstsub", "Subtractor · Reason (VST)", "Le synthé bleu canard du rack : deux oscillateurs, phase, FM et anneau", "vst synthe reason propellerhead rack subtractif bass analog remix"),
  V("jouer", "vstmal", "Malström · Reason (VST)", "Table de grains : des sons vivants, du chœur à la gorge de fer", "vst synthe reason propellerhead rack graintable malstrom granulaire nappe remix"),
  V("jouer", "vstthor", "Thor · Reason (VST)", "Oscillateur analogique, table d'ondes ou FM au choix, matrice et 16 pas", "vst synthe reason propellerhead rack polysonic modulaire sequenceur remix"),
  V("jouer", "vstnnxt", "NN-XT · Reason (VST)", "Échantillonneur : pianos, cordes, chœurs, et les sons de tes morceaux", "vst synthe reason propellerhead rack sampler echantillon piano cordes remix"),
  V("jouer", "vsteuropa", "Europa · Reason (VST)", "Synthé rouge à formes mouvantes : trois moteurs, unisson et harmoniques", "vst synthe reason propellerhead rack wavetable supersaw trance remix"),
  V("jouer", "vstgrain", "Grain · Reason (VST)", "Le son découpé en grains : nappes étirées et poussières d'étoiles", "vst synthe reason propellerhead rack granulaire texture ambiance remix"),
  V("jouer", "vsthumana", "Humana · Reason (VST)", "Ensemble de voix sur parchemin : ah, ou, moines et murmures", "vst synthe reason propellerhead rack choeur voix choir vocal remix"),
  V("jouer", "vstsh101", "SH-101 · Roland (VST)", "Le synthé mono gris : basses et séquences sèches, sous-oscillateur, arpège", "vst synthe roland sh101 mono basse electro house acid 1982 remix"),
  V("jouer", "vstsys100", "System-100M · Roland (VST)", "Modulaire à câbles : synchro, anneau, hasard, métal", "vst synthe roland system 100m modulaire cables industriel 1979 remix"),
  V("jouer", "vstvp330", "VP-330 · Roland (VST)", "Chœurs humains et cordes à ensemble", "vst synthe roland vp330 vocoder plus choeur cordes 1979 remix"),
  V("jouer", "vstd50", "D-50 · Roland (VST)", "Nappes cristallines et attaques soufflées, quatre sons au joystick", "vst synthe roland d50 numerique la synthesis nappe cloche 1987 remix"),
  V("jouer", "vstjd800", "JD-800 · Roland (VST)", "Un curseur par réglage : pianos house et nappes brillantes", "vst synthe roland jd800 house rave piano 1991 remix"),
  V("jouer", "vstjp8000", "JP-8000 · Roland (VST)", "Les scies empilées de la trance", "vst synthe roland jp8000 supersaw trance hoover 1996 remix"),
  V("jouer", "vstgtre", "Guitares électriques (VST)", "Stratocaster, Telecaster, Les Paul, Gretsch, ES-335, Rickenbacker et Jazzmaster, avec leurs amplis", "vst guitare electrique fender gibson gretsch rickenbacker ampli rock blues remix"),
  V("jouer", "vstgtra", "Guitares acoustiques (VST)", "Folk, jumbo, cordes nylon et résonateur", "vst guitare acoustique folk martin gibson nylon classique dobro national remix"),
  V("jouer", "vstgtrb", "Basses (VST)", "Precision, Jazz Bass, StingRay et contrebasse", "vst basse guitare fender music man contrebasse remix"),
  V("jouer", "vstcordes", "Cordes d'orchestre (VST)", "Violons, altos, violoncelles, contrebasses et grand orchestre : vrais enregistrements, tenus, trémolo, pizzicato, spiccato", "vst cordes strings violon alto violoncelle contrebasse orchestre classique pizzicato tremolo cinema"),
  V("jouer", "vstdrum", "Boîtes à rythmes (VST)", "Treize machines avec leur vraie façade, de la TR-808 à la SP-1200, 33 kits, vraies machines, huit motifs, et la batterie du morceau rejouée coup pour coup", "vst drum batterie tr808 tr909 linndrum dmx sequenceur 32 pas roulement remix depeche mode"),
  V("jouer", "vstfeed", "Vrais sons vers VST", "Prend les vraies notes, nappes, basses et voix d'un morceau et les pose dans n'importe quel VST", "vst vrai son real sound sampler echantillon nourrir feed deck platine stems prep reason arturia"),
  R("jouer", "vstfx", "Effets VST", "Quarante-cinq façades d'effets sur le morceau ou sur un seul stem. Les mêmes sont sur chaque platine, bouton Effets", "vst effets stems voix batterie basse reverb echo delay filtre compresseur chorus phaser vocoder rack logic arturia", true),
  V("jouer", "vstplay", "Recréer un morceau", "Un de tes morceaux ou un fichier MIDI rejoué en entier par les VST : chaque partie a son instrument, son volume et son son", "vst midi partition recreer refaire morceau multipiste instruments depeche mode alan acw stems fichier mid"),
  V("jouer", "vstremix", "Remix DM", "Choisis un album : le morceau est joué par ses machines, batterie, basse, mélodie, nappe et voix", "vst depeche mode remix album violator speak spell stems nappe batterie basse one click"),
  R("jouer", "sampler", "Sculpteur de son", "Façonne un son à partir d'un échantillon", "sampler echantillon", true),
  R("jouer", "soundfx", "FX Sonores", "Sirènes, impacts et bruitages à lancer", "effet bruitage"),
  R("jouer", "rhythm", "Liaisons rythmiques", "Batterie, basse et voix pilotent les autres modules", "modulation patch", true),
  R("ambiance", "session", "Acoustique", "Salle de concert et fondus pour piano, guitare, zen", "classique handpan minuteur"),
  R("ambiance", "serenite", "Sérénité", "Pour la musique ultra-calme : ni pic ni agression", "sommeil relaxation respiration meditation"),
  R("ambiance", "tenebres", "Ténébreux", "Orages, marche militaire, chants et foules", "horreur orage dark", true),
  R("ambiance", "vj", "Écran VJ", "Des images conduites par le mix, en plein écran ou au projecteur", "visuel visualizer milkdrop video projecteur fete film", true),
  R("outils", "studio", "Studio", "Assistant de mastering, effets pas à pas, capture", "logic pro mastering enregistrer", true),
  R("outils", "djmidi", "Clavier et contrôleur MIDI", "Ton clavier MIDI joue les VST et les effets, ta platine pilote les decks", "midi pioneer traktor arturia minilab launchkey clavier maitre controleur dj pads", true),
  R("outils", "phone", "Téléphone", "Ton téléphone devient une surface d'effets et de mix", "telecommande remote iphone android wifi qr", true),
  D("effets", "fxpad", "Effets", "DJ FX, Perfo, Rack et Retouche", "echo filtre roll"),
  { key: "boss", name: "Boss Master FX", what: "Effets sur tout le mix", group: "effets", place: "mixer", words: "pedale master" },
  D("effets", "delay", "Delay Stéréo", "Des répétitions qui passent de gauche à droite", "echo"),
  D("effets", "reverb", "Reverb Hall", "Le son d'une grande salle", "reverberation espace"),
  D("effets", "shimmer", "Shimmer Reverb", "Une réverbération qui monte à l'octave", "reverberation"),
  D("effets", "surround", "Surround Panner", "Le son tourne autour de toi", "8d panoramique spatial"),
  D("effets", "glitch", "Glitch Repeater", "Le son se répète et se casse en rythme", "stutter begaiement"),
  D("effets", "autowah", "Auto-Wah", "Un filtre qui s'ouvre avec le volume", "wah funk"),
  D("effets", "resonator", "Résonateur", "Le son fait vibrer une corde ou un tube", "peigne comb"),
  D("effets", "voyelle", "Filtre Voyelle", "Le son dit A, E, I, O", "formant talkbox"),
  D("effets", "autotune", "Auto-Tune", "Corrige la hauteur de la voix", "pitch justesse"),
  D("effets", "drive", "Overdrive", "Sature chaudement", "distorsion saturation"),
  D("effets", "wavefold", "Wavefolder", "Replie l'onde : métallique et riche", "distorsion"),
  D("effets", "crush", "Bitcrusher", "Son de vieille console de jeu, ou de robot", "lofi distorsion 8 bits"),
  D("effets", "ringmod", "Ring Modulator", "Sons de cloche et de robot", "anneau"),
  D("son", "eq", "EQ 15 bandes", "Règle chaque zone du grave à l'aigu", "egaliseur"),
  D("son", "isolator", "Isolateur Voix", "Fait ressortir ou recule la voix", "karaoke"),
  D("son", "comp", "Compresseur", "Resserre les écarts de volume", "dynamique"),
  D("son", "multiband", "Comp Multi-bandes", "Compresse graves, médiums et aigus séparément", "dynamique"),
  D("son", "loudness", "Loudness", "Plus fort sans dépasser", "limiteur volume"),
  D("son", "gate", "Noise Gate", "Coupe les bruits entre les sons", "bruit porte"),
  D("son", "transient", "Transient Shaper", "Plus ou moins d'attaque sur les coups", "punch attaque"),
  D("son", "exciter", "Exciter", "Ajoute de la brillance", "harmonique aigu"),
];
export const STEM_REQUIRED_KEYS = new Set<string>([
  "stemswap", "mashup", "samplepad", "solos",
  "drumlab", "voicechop", "bassslice", "otherslice", "guitarslice", "pianoslice",
  "jamvox", "voicelab", "vocoder", "jambeat", "jambass", "jamsynth", "rhythm",
]);
export const STEM_ENHANCED_KEYS = new Set<string>([
  "stemprep", "gel", "croise", "maker", "kicklab", "breaks", "kontra", "scratch",
  "vstserum", "vstjuno", "vstmoog", "vstalchemy", "vsttb303", "vstfm8", "vstorgan", "vstpluck",
  "vstprophet", "vstobxa", "vstcs80", "vstsolina", "vstarp", "vstpiano", "vstms20", "vstbuchla",
  "vstjup8", "vstsync", "vstemu", "vstmello", "vstpigments", "vstwave",
  "vstppg", "vstbasildon", "vsthansa", "vstviolator", "vstdrum", "vstplay", "vstremix", "vstfeed", "vstfx",
  "vstsub", "vstmal", "vstthor", "vstnnxt", "vsteuropa", "vstgrain", "vsthumana", "vstgtre", "vstgtra", "vstgtrb", "vstcordes",
  "vstsh101", "vstsys100", "vstvp330", "vstd50", "vstjd800", "vstjp8000",
]);
export const stemsRequirement = (key: string): "required" | "enhanced" | null =>
  STEM_REQUIRED_KEYS.has(key) ? "required" : STEM_ENHANCED_KEYS.has(key) ? "enhanced" : null;

export const RACK = MODULES.filter((m) => m.place === "rack").map((m) => m.key);
export const OPEN_AT_FIRST = ["stemprep", "fxpad", "jambass", "jamvox", "vocoder", "jamsynth", "jambeat", "rhythm"];
export const PICKED = MODULES.filter((m) => m.place !== "studio"); // what the console offers
const byKey = new Map(MODULES.map((m) => [m.key, m]));
export const moduleDef = (key: string): ModuleDef | undefined => byKey.get(key);
export const accentOf = (key: string): string => GROUPS.find((g) => g.id === byKey.get(key)?.group)?.accent ?? "oklch(0.8 0.02 250)";

// ready-made layouts: these modules open, in this order, the others close (the stem preparation stays as it is)
export const SETUPS = [
  { id: "mix", name: "Mix DJ", what: "Enchaîner des morceaux", open: ["copilot", "stemswap", "scratch", "harmony", "fxpad"] },
  { id: "remix", name: "Remix en direct", what: "Rejouer les parties du morceau", open: ["samplepad", "launcher", "drumlab", "voicechop", "solos", "dance", "fxpad"] },
  { id: "voix", name: "Voix", what: "Travailler le chant", open: ["jamvox", "voicechop", "vocoder", "voicelab"] },
  { id: "production", name: "Production", what: "Ajouter rythmes et synthés", open: ["jambeat", "jambass", "jamsynth", "djsynth", "rhythm", "studio"] },
  { id: "clavier", name: "Au clavier", what: "Jouer de vrais instruments sur le morceau", open: ["kontra", "jamsynth", "harmony", "fxpad"] },
  { id: "techno", name: "Live techno", what: "Kick, acid et montées sur le morceau", open: ["kicklab", "acid", "dance", "scratch", "fxpad"] },
  { id: "jungle", name: "Jungle", what: "Breaks sur le morceau, basse et écho", open: ["breaks", "jambass", "dub", "launcher"] },
  { id: "entrepot", name: "Entrepôt", what: "Techno industrielle : kick, métal et dub", open: ["kicklab", "metal", "dub", "acid"] },
  { id: "nuit", name: "Nuit étoilée", what: "Grains, cloches et cordes qui résonnent", open: ["nuages", "billes", "gel", "dub"] },
  { id: "fete", name: "Soirée", what: "Mix automatique et images", open: ["copilot", "gel", "vj", "phone"] },
  { id: "calme", name: "Écoute calme", what: "Écouter sans mixer", open: ["serenite", "session"] },
  { id: "nu", name: "Decks seuls", what: "Aucun module", open: [] as string[] },
] as const;

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// every word must be found; modules whose name matches come first
export function findModules(q: string): ModuleDef[] {
  const words = plain(q).split(/\s+/).filter(Boolean);
  if (!words.length) return PICKED;
  const hit = PICKED.filter((m) => { const t = plain(`${m.name} ${m.what} ${m.words} ${GROUPS.find((g) => g.id === m.group)!.label}`); return words.every((w) => t.includes(w)); });
  const named = (m: ModuleDef) => (words.every((w) => plain(m.name).includes(w)) ? 0 : 1);
  return hit.sort((a, b) => named(a) - named(b));
}

// ---- the skins of the racks (their looks are in components/rackSkins.css) ----
export const SKINS = [
  { id: "technic", name: "Technic", what: "Plaque d'aluminium brossé, façade noire, voyants cyan" },
  { id: "berlin", name: "Entrepôt", what: "Béton brut, acier noir, lampe rouge" },
  { id: "acide", name: "Acide", what: "Boîtier argent, lampes jaune acide" },
  { id: "neuf", name: "909", what: "Boîtier crème, touches orange" },
  { id: "detroit", name: "Detroit", what: "Aluminium bleu nuit, affichage cyan" },
  { id: "gabber", name: "Gabber", what: "Bandes de chantier jaunes et noires" },
  { id: "rave", name: "Rave UV", what: "Lumière noire, magenta et vert" },
  { id: "tunnel", name: "Tunnel", what: "Tout noir, un trait de lumière" },
  { id: "phosphore", name: "Phosphore", what: "Vieux terminal vert" },
  { id: "usine", name: "Usine", what: "Tôle rouillée, lampes ambre" },
  { id: "titane", name: "Titane", what: "Métal poli, lumière glacée" },
  { id: "modulaire", name: "Modulaire", what: "Rails d'aluminium, câbles et voyants orange" },
  { id: "carbone", name: "Fibre", what: "Fibre de carbone tressée, bleu électrique" },
  { id: "sang", name: "Sang", what: "Laque rouge et noire" },
  { id: "or", name: "Or noir", what: "Laque noire et laiton" },
  { id: "camo", name: "Camouflage", what: "Surplus militaire, voyants verts" },
  { id: "aurore", name: "Aurore", what: "Rose, orange et violet du petit matin" },
  { id: "holo", name: "Holo", what: "Film irisé, lumière lilas" },
  { id: "glacier", name: "Glacier", what: "Glace bleue et givre" },
  { id: "kontra", name: "Kontra", what: "Graphite mat, angles vifs, lampe bleu pâle" },
  { id: "electro", name: "Électro", what: "Noir mat, traits fins, une couleur néon par famille" },
  { id: "melange", name: "Mélange", what: "Une façade par famille de modules" },
] as const;
const skinId = (x: unknown): string | null => SKINS.find((k) => k.id === x)?.id ?? null;
// what one module wears: its own skin, else the one of the rack; undefined is Technic, the look of the app itself (app/technic.css)
export function skinOf(s: Pick<RackState, "skin" | "skins">, id: string): string | undefined {
  const k = s.skins[id] ?? (s.skin === "melange" ? SKINS[1 + (Math.max(0, GROUPS.findIndex((g) => g.id === byKey.get(id)?.group)) % (SKINS.length - 2))].id : s.skin);
  return k === "technic" ? undefined : k;
}

// ---- the arrangement of the rack ----
export interface RackState { order: string[]; folded: string[]; wide: Record<string, boolean>; single: boolean; focus: string; favs: string[]; skin: string; skins: Record<string, string>; skinDecks: boolean; look: number }

// the look of the whole rack: raising it dresses every module in Technic once, then the choices of the user stay
export const LOOK = 3;

// the saved order, with modules added to the app since then put after their usual neighbour
export function mergeOrder(saved: readonly unknown[], all: readonly string[] = RACK): string[] {
  const out = [...new Set(saved)].filter((k): k is string => typeof k === "string" && all.includes(k));
  all.forEach((k, i) => { if (!out.includes(k)) out.splice(i ? out.indexOf(all[i - 1]) + 1 : 0, 0, k); });
  return out;
}
const list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((k): k is string => typeof k === "string" && byKey.has(k)) : []);
export function cleanRack(raw: unknown): RackState {
  const o = (typeof raw === "object" && raw ? raw : {}) as Record<string, unknown>, w = (typeof o.wide === "object" && o.wide ? o.wide : {}) as Record<string, unknown>;
  return { order: mergeOrder(Array.isArray(o.order) ? o.order : []), folded: list(o.folded), wide: Object.fromEntries(Object.entries(w).filter(([k, v]) => byKey.has(k) && typeof v === "boolean")) as Record<string, boolean>, single: o.single === true, focus: typeof o.focus === "string" ? o.focus : "", favs: list(o.favs), skin: (o.look === LOOK && skinId(o.skin)) || "technic", look: LOOK, skins: o.look !== LOOK ? {} : Object.fromEntries(Object.entries((typeof o.skins === "object" && o.skins ? o.skins : {}) as Record<string, unknown>).filter(([k, v]) => byKey.has(k) && v !== "melange" && skinId(v))) as Record<string, string>, skinDecks: o.skinDecks !== false };
}
// a module takes the place of another, the ones between shift
export function moveTo(order: string[], id: string, over: string): string[] {
  const to = order.indexOf(over);
  if (id === over || to < 0 || !order.includes(id)) return order;
  const out = order.filter((k) => k !== id);
  out.splice(to, 0, id);
  return out;
}
export const isWide = (s: RackState, id: string): boolean => s.wide[id] ?? !!byKey.get(id)?.wide;
export function shown(s: RackState, open: (id: string) => boolean): string[] {
  const all = s.order.filter(open);
  if (s.single) return all.includes(s.focus) ? [s.focus] : all.slice(0, 1);
  return all.filter((k) => !s.folded.includes(k));
}
// the modules that take a whole row: the wide ones, and a narrow one left without a neighbour
export function fullRows(s: RackState, ids: string[]): Set<string> {
  const full = new Set<string>();
  for (let i = 0; i < ids.length; i++) { if (isWide(s, ids[i])) full.add(ids[i]); else if (i + 1 < ids.length && !isWide(s, ids[i + 1])) i++; else full.add(ids[i]); }
  return full;
}

export function selfTest(rackPanels?: string[]): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`moduleCatalog: ${what}`); };
  must(byKey.size === MODULES.length && MODULES.every((m) => m.what && m.name), "each module once, with its description");
  must(GROUPS.every((g) => MODULES.some((m) => m.group === g.id)), "no empty group");
  must([...SETUPS.flatMap((s) => [...s.open]), ...OPEN_AT_FIRST].every((k) => byKey.has(k)), "the ready-made layouts name real modules");
  if (rackPanels) must(rackPanels.slice().sort().join() === MODULES.filter((m) => m.place === "studio" || RACK.includes(m.key)).map((m) => m.key).sort().join(), "every rack module has its panel in the app, and the other way round");
  must(mergeOrder(["c", "a", "x", "c"], ["a", "b", "c"]).join() === "c,a,b" && mergeOrder([], ["a", "b"]).join() === "a,b", "a new module keeps the user's order");
  must(moveTo(["a", "b", "c"], "a", "c").join() === "b,c,a" && moveTo(["a", "b", "c"], "c", "a").join() === "c,a,b" && moveTo(["a"], "a", "z").join() === "a", "move");
  const s = cleanRack({ order: ["mashup", "copilot", "harmony", "dance", "solos"], folded: ["dance", 3, "nope"], wide: { mashup: false, solos: 2 }, single: false });
  must(s.folded.join() === "dance" && Object.keys(s.wide).join() === "mashup", "unknown entries dropped");
  const open = (k: string) => ["mashup", "harmony", "copilot", "dance", "solos"].includes(k), v = shown(s, open);
  must(v.join() === "mashup,copilot,harmony,solos" && [...fullRows(s, v)].join() === "mashup,copilot", "two narrow neighbours share a row, a lone one takes it all");
  must(shown({ ...s, single: true, focus: "dance" }, open).join() === "dance" && shown({ ...s, single: true, focus: "dx7" }, open).join() === "mashup", "one at a time");
  const dressed = cleanRack({ look: LOOK, skin: "berlin", skins: { mashup: "technic", harmony: "rave", solos: "x", nope: "rave" } });
  must(skinOf(dressed, "mashup") === undefined && skinOf(dressed, "harmony") === "rave" && skinOf(dressed, "solos") === "berlin" && cleanRack({ look: LOOK, skin: "zz" }).skin === "technic" && cleanRack({ look: LOOK, skin: "electro" }).skin === "electro" && cleanRack({ skin: "berlin", skins: { mashup: "rave" } }).skin === "technic" && !cleanRack({ skins: { mashup: "rave" } }).skins.mashup, "skins");
  must(MODULES.every((m) => !!skinOf({ skin: "melange", skins: {} }, m.key)) && skinOf({ skin: "melange", skins: {} }, "gel") !== skinOf({ skin: "melange", skins: {} }, "vj"), "mixed skins");
  must(PICKED.length < MODULES.length && SETUPS.every((x) => x.open.every((k) => byKey.get(k)!.place !== "studio")) && !findModules("tb303 acid pro").some((m) => m.place === "studio"), "the instruments live in AVA Studio");
  must(findModules("egaliseur")[0]?.key === "eq" && findModules("SCRATCH")[0]?.key === "scratch" && findModules("batterie morceau")[0]?.key === "drumlab" && !findModules("zzz").length, "search");
}
