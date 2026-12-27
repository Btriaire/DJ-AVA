# Ténébreux : enregistrements réels

Le module Ténébreux joue ces fichiers quand ils existent, et retombe sur ses sons synthétisés (orages) quand un fichier manque.
Dépose des fichiers OGG, WAV ou MP3 renommés avec ces noms, puis relance l'app : elle sert directement ce dossier. Les numéros se suivent sans trou (1, 2, 3...) ; le module s'arrête au premier numéro manquant.

| Fichier                  | Utilisé pour                             | Versions max |
|--------------------------|------------------------------------------|--------------|
| `orage/crack-N.ogg`      | Coup sec                                 | 4            |
| `orage/rumble-N.ogg`     | Grondement                               | 4            |
| `orage/roll-N.ogg`       | Roulement                                | 3 à 4        |
| `orage/distant-N.ogg`    | Lointain                                 | 4            |
| `orage/boom-N.ogg`       | Tonnerre grave                           | 3 à 4        |
| `pluie.ogg`              | Nappe de pluie (en boucle)               | 1            |
| `voix/chant-N.ogg`       | Chant grave (choeur d'hommes)            | 6            |
| `voix/cri-N.ogg`         | Cris d'hommes                            | 8            |
| `voix/hurlement-N.ogg`   | Hurlements                               | 8            |
| `voix/foule-N.ogg`       | Foule qui crie                           | 5            |
| `voix/angoisse-N.ogg`    | Nappe angoissante                        | 5            |

À chaque lancement, le module tire une version au hasard (jamais la même deux fois de suite) et varie la vitesse de lecture ; l'option « Grave » l'abaisse encore.

## Sources et licences

Les versions `-1` sont les enregistrements d'origine, les suivantes sont des variantes fabriquées à partir d'eux (hauteur et vitesse changées, filtrage, écho, lecture à l'envers, extraits différents).

- **Rain + Long Thunder** (orage et pluie), OpenGameArt, **CC0** : https://opengameart.org/content/rain-long-thunder
- **Chant** (chant grave), OpenGameArt, **CC0** : https://opengameart.org/content/chant
- **Crowd Shouting/Speaking Ambience** (foule), OpenGameArt, **CC0** : https://opengameart.org/content/crowd-shoutingspeaking-ambience
- **Ambient horror** (angoisse), OpenGameArt, **CC0** : https://opengameart.org/content/ambient-horror
- **Male Grunt/Yelling sounds** (cris), OpenGameArt, licences indiquées : OGA-BY 3.0 et CC0 ; utilisé sous la licence **CC0** : https://opengameart.org/content/male-gruntyelling-sounds
- **Aargh! (male screams)** (hurlements), OpenGameArt : https://opengameart.org/content/aargh-male-screams . Ce pack mélange des licences, d'après son fichier `aargh.txt` :
  - « Helmut Scream », par creativeheroes (Freesound 84353), **CC-BY 3.0** ;
  - « Male_Thijs_loud_scream », par thanvannispen (Freesound 9432), **CC-BY 3.0** ;
  - « human male scream multi », par JohnsonBrandEditing (Freesound 173944), **CC0**.
  La licence CC-BY 3.0 exige de citer les auteurs : creativeheroes et thanvannispen, ci-dessus.


Des tonnerres et des variantes supplémentaires (rumble-2 à rumble-4, roll-2 et roll-3, distant-2 à distant-4) ont été découpés dans l'enregistrement « Dark Rainy Night (ambience) » de l'auteur sur OpenGameArt, sous licence CC0 (aucune attribution requise) : [Rain and Thunders](https://opengameart.org/content/rain-and-thunders). Les segments sont choisis autour des pics de basses fréquences (les tonnerres) de cet enregistrement ; le filtrage passe-bas est appliqué sur les versions « lointain ». Les fichiers sont normalisés en volume.

## Nappes (public/tenebres/nappes/)

Toutes CC0 (domaine public), converties en ogg 96 kbit/s stéréo, sauf les fichiers repris tels quels :

- drone-loop : Dark Ambient Drone (opengameart.org/content/dark-ambient-drone)
- searching : Searching (opengameart.org/content/searching)
- insistent : Insistent Background Loop (opengameart.org/content/insistent-background-loop)
- freezer : Abandoned Passages Horror Ambience Loop (opengameart.org/content/abandoned-passages-horror-ambience-loop)
- ambient-01 : Ambient Horror Track 01 (opengameart.org/content/ambient-horror-track-01)
- paranoia : Paranoid Truth (opengameart.org/content/paranoid-truth)
- boucle-horreur : Horror Loop (opengameart.org/content/horror-loop)
- cliche : Horror Cliche (opengameart.org/content/horror-cliche)
- cryptide, enfers, surreel, infestation, journal : Ambience Pack 1 Sci-Fi Horror (opengameart.org/content/ambience-pack-1-sci-fi-horror)
- texture-1 à texture-5 : Dark Ambiences (opengameart.org/content/dark-ambiences)

Haunted Woods (CC-BY-SA 3.0) n'est pas inclus.

## Cornemuse (FreePats Bagpipe, CC0 1.0)

- Dossiers `cornemuse/full/` (SFZ + FLAC, 26 echantillons) et `cornemuse/small/` (SFZ + FLAC, 14 zones) : enregistrement d'une cornemuse en sol, par Gilles Sadowski, instrument de Remy Dubois, facture Olle Geris.
- Source : freepats.zenvoid.org/Ethnic/bagpipe.html — release 2026-08-06 sur github.com/freepats/bagpipe.
- Licence : CC0 1.0 (domaine public), texte dans `cornemuse/full/LICENSE.txt` et `cornemuse/small/LICENSE.txt`.
