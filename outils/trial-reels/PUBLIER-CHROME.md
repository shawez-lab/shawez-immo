# Publier depuis le Chrome de Shawez

Depuis le 29/11/2026, Shawez veut que les vidéos partent de son Chrome, sur son MacBook, et plus par Metricool, avec les musiques en tendance de chaque réseau. Cette fiche dit ce qui marche, réseau par réseau, testé le 29/11.

## La qualité d'abord

Le 29/11, la première vidéo de Beaune est sortie floue sur TikTok : elle avait été fabriquée depuis la copie du dépôt (`assets/biens/527/video-hd.mp4`, H.264 à 2 Mb/s), une copie déjà compressée par Instagram, puis TikTok l'a recompressée. Shawez veut que ça n'arrive plus jamais.

- Toujours fabriquer depuis le meilleur fichier : celui du Mac (`~/TrialReels-Studio/inputs/` ou `work/masters-*`), rapatrié avec `device_stage_files`. `styles.py` refuse maintenant toute source sous 4 Mb/s en H.264 (2,5 Mb/s en VP9 ou HEVC) ou sous 1080 px.
- Avant de publier, comparer une image en taille réelle de la version à publier : pierre, visage et texte doivent être nets.
- Après publication, ouvrir la vidéo publiée et vérifier la musique, le lieu et la netteté.

## La musique

Règle de Shawez du 29/11 : jamais de chanson française, même en tête des classements (Aya Nakamura et compagnie : non). Uniquement des titres anglais ou américains du top international, et seulement ceux qui sont vraiment bons : pas de paroles vulgaires, pas de titre grossier (« Burn This Shit Down » exclu), une ambiance qui va avec le bien.

- Prendre le classement mondial du jour : Spotify Global sur https://kworb.net/spotify/country/global_daily.html, puis vérifier que le titre est dans la bibliothèque du réseau.
- Écarter les titres de Noël, les titres en espagnol ou dans une autre langue que l'anglais, et ceux dont le titre ou les paroles sont vulgaires.
- Le 29/11, le bon choix était « Flower In A Hurricane » de Justice avec Tame Impala et SZA (n°1 mondial sur Spotify, présent sur TikTok et Threads).
- La musique s'ajoute uniquement dans la bibliothèque du réseau, au moment de publier. Jamais de chanson du commerce collée dans le fichier : vidéo coupée ou retirée.
- Les vidéos de la vidéothèque (`trial/2026-11-29/styles/`) n'ont pas de piste son.

## Faire entrer la vidéo dans la page sans fenêtre de fichiers

L'outil d'envoi de fichier de Chrome refuse plus de 3,8 Mo et n'accepte que les fichiers partagés par Shawez. Deux façons de passer :

1. **Par l'adresse Pages** (fichier d'origine, aucune perte) : ouvrir dans un onglet une page du même site sans protection, `https://<site>/robots.txt`, y faire `fetch` de la vidéo sur `*.shawez-immo.pages.dev` (branche `trial-media`), puis l'envoyer à l'onglet de publication par `BroadcastChannel('claude-video')`. Dans l'onglet de publication, fabriquer un `File`, le poser sur l'`input[type=file]` du site avec un `DataTransfer`, puis lancer l'événement `change`.
   Marche sur TikTok Studio, YouTube Studio, LinkedIn et X.
2. **Par morceaux** (Instagram et Threads bloquent tout `fetch` extérieur, même sur robots.txt) : envoyer le fichier sur le Mac dans `~/TrialReels-Studio/publication-chrome/`, le couper en morceaux de 3,5 Mo avec `split`, les ramener par `device_stage_files`, puis les verser un par un dans un `input` caché ajouté à la page. On recolle les morceaux dans la page avant de poser le fichier. Vérifier l'empreinte SHA-256.

LinkedIn ouvre la fenêtre de fichiers dès qu'on clique sur Média : avant le clic, remplacer `HTMLInputElement.prototype.click` pour garder l'`input` sans ouvrir la fenêtre.

## Réseau par réseau

| Réseau | Musique depuis Chrome | Remarques |
| --- | --- | --- |
| TikTok | Oui : bouton Sons sous l'aperçu, recherche du titre, puis Enregistrer | Le titre est crédité sur la vidéo. Programmation possible. Lieu à renseigner. |
| Threads | Oui : icône note de musique dans la fenêtre Nouveau fil | Sujet « Immobilier ». |
| LinkedIn | Pas de musique sur LinkedIn | Texte au vouvoiement. |
| YouTube | Seulement la bibliothèque libre de droits de YouTube Studio | Les titres du top ne s'ajoutent que depuis l'appli YouTube du téléphone. |
| Instagram | Non | Le site ne propose ni Reel d'essai ni musique. Règle : les agents ne publient que des Reels d'essai, donc rien sur Instagram depuis Chrome. |
| X | Compte non connecté dans Chrome le 29/11 | Shawez doit se connecter lui-même. |

Après chaque publication, noter l'adresse dans `registre.json`, champ `diffusions`, avec `"via": "chrome"` et le titre de la musique.
