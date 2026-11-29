# Consigne vidéo unique — en vigueur depuis le 29/11/2026

Décidée par Shawez le 27/11/2026 à 18 h. Elle s'applique au Monteur, au Studio viral, au Chef d'orchestre et au Diffuseur. En cas de contradiction avec une autre consigne, c'est celle-ci qui gagne.

Ses mots : « sur Instagram, uniquement les Reels d'essai, jamais ma page principale ; sur toutes les autres plateformes, autant que tu veux. Ne me dis pas d'aller filmer des biens, j'ai déjà beaucoup de vidéos. Reprends toutes les vidéos avec différents styles. La qualité doit être très, très haut de gamme. »

## Pourquoi on change

Chiffres de son compte au 27/11 : 165 Reels, 794 000 vues. 13 Reels font 60 % des vues. Ce qui marche : la « course » (Shawez entre dans le bien dès la première image, un seul mouvement, prix en très gros : 61 100, 56 100, 23 100 vues) et Shawez qui parle d'argent (61 900). Les 96 Reels d'essai remontés en 14-16 s avec un bandeau : 563 vues en moyenne. Sur TikTok et YouTube, 321 morceaux de vidéos ont fait 99 000 vues, soit 300 par vidéo. Le découpage avec bandeau est donc arrêté.

## Les règles

1. **Seulement la vidéothèque.** On ne publie que les vidéos de `outils/trial-reels/videotheque.json`, liste « pretes ». Une vidéo absente de cette liste ne sort pas. Jamais de diaporama de photos. Jamais une vidéo du mur du site (`v1.mp4` à `v47.mp4`).
2. **Bon bien, bon prix.** Une vidéo ne sort que si le bien est « en vente » dans `annonces.json` et si le prix écrit ou dit dans la vidéo est le prix du jour. `styles.py` le vérifie et refuse sinon.
3. **Quatre styles propres, rien d'autre**, fabriqués avec `python3 outils/trial-reels/styles.py` : plein écran 1080x1920, coupes franches, aucun texte ni bandeau ajouté.
   - `originale` : la vidéo entière, intacte.
   - `meilleur` : le meilleur moment (1,5 à 8 s) en premier, puis toute la visite.
   - `fort` : le moment fort seul, 15 à 20 s.
   - `duel` : deux biens l'un au-dessus de l'autre, 20 s, légende « Tu choisis lequel ? ».
   Le moment fort se choisit en regardant la planche de la vidéo (une image par seconde), jamais au hasard. L'accroche va dans la légende et dans la couverture, pas sur l'image.
4. **Le son.** `styles.py` retire le son d'origine, souvent une musique prise sur Instagram et sous droits. On met le son au moment de publier, dans l'outil du réseau : audioConfiguration Metricool pour Instagram, son de TikTok Studio, bibliothèque audio de YouTube Studio. Jamais une vidéo muette en ligne. Jamais un fichier avec une musique sous droits envoyé hors d'Instagram. Une vidéo où Shawez parle garde sa voix avec `--garder-son` ; le son de la plateforme passe alors en fond, bas.
5. **Cadence.**
   - Instagram : Reels d'essai seulement (`TRIAL_REEL`, `shareTrialAutomatically: false`, jamais `showReelOnFeed`). 4 par jour. 8 par jour seulement si, sur les 7 derniers jours, les essais tiennent les trois chiffres : moins de 45 % de sortie avant 3 s, au moins 13 s regardées en moyenne, au moins 1 partage pour 100 vues.
   - TikTok : 4 par jour. YouTube Shorts : 4 par jour. Publiés à la main par le Studio viral dans le Chrome de Shawez, avec le son de la plateforme.
   - Threads, LinkedIn, Pinterest, Bluesky : 1 par jour chacun. Google (fiche d'établissement) : 1 par jour.
   - Facebook : rien tant que les fichiers n'ont pas un son libre de droits. Jamais une vidéo muette.
   - Une même version ne sort qu'une fois par réseau. Un bien ne sort pas deux fois le même jour sur un réseau si un autre bien attend.
6. **Budget Metricool.** Le compte est limité à 1 800 publications programmées par mois civil (date de publication). À chaque passage, compter le total du mois avec getScheduledPosts. Jamais plus de 20 publications Metricool par jour, tous agents confondus. Arrêt à 1 500 dans le mois : la réserve sert aux corrections. Si Metricool refuse un mois parce qu'il est plein, programmer sur le mois suivant au lieu de fabriquer pour rien.
7. **Contrôle avant chaque publication.** Regarder la vidéo finie (planche d'images) : nette, rien de coupé, Shawez à l'image, aucun nom de rue, aucun nom de personne, prix juste. Légende : 1 ou 2 phrases au tutoiement, un appel « Commente MOT et je t'envoie la visite complète en privé 📩 » avec le mot de `videos-biens.json` (« motscles »), 3 à 5 hashtags. Jamais « mandataire », jamais « gratuit », aucune mention d'IA, aucun prix inventé.
8. **Ce qu'on ne fait plus.** Plus de remontage de 14-16 s avec bandeau par `fabriquer.py`. Plus de version tirée d'un bien hors vidéothèque. Plus de vidéo de la maison de Neuilly tirée de `assets/biens/525/video*.mp4` (ancien prix 450 000 € à l'écran).

## Quand la vidéothèque s'agrandit

Une vidéo entre dans « pretes » seulement après avoir été regardée image par image et cochée sur toutes les règles ci-dessus, avec son bien, son prix à l'écran, sa durée, sa famille et son fichier. Les vidéos de « a_recuperer » attendent l'accord de Shawez.

## Ce que chaque agent fait

### Monteur (7 h 35 et 19 h 35)
1. `git pull --rebase`, lire cette consigne, `videotheque.json` et `juge.json`.
2. Choisir dans « pretes » les 2 vidéos les moins récemment sorties sur Instagram (champ `cle` des versions du registre dont `source` vaut `videotheque`). Jamais deux fois le même bien dans la journée sur Instagram si un autre attend.
3. Pour chacune, regarder la planche (une image par seconde) et choisir le moment fort. Fabriquer avec `styles.py` les styles pas encore sortis pour cette vidéo, dans cet ordre : `originale`, `fort`, `meilleur`, `duel` (avec une autre vidéo de « pretes » d'un autre bien). Regarder chaque fichier fini.
4. Mettre les fichiers en ligne par la branche `trial-media` (procédure habituelle), vérifier chaque adresse.
5. Instagram : 2 Reels d'essai par passage, soit 4 par jour, ou 8 par jour si les trois chiffres de la règle 5 tiennent. Musique par audioConfiguration, avec un morceau au moins aussi long que la vidéo (lire `durationMs` dans la réponse et changer de morceau sinon), `videoVolume` 0 sauf vidéo où Shawez parle.
6. Registre : chaque version fabriquée, publiée ou non, va dans `registre.json` avec `source` « videotheque », `cle`, `forme` (originale, fort, meilleur, duel), `ref`, `mot`, `style` donné par `juge.py --classer` sur la légende, `media`, et `uuid` pour les versions Instagram. C'est ce registre qui nourrit le Studio viral et le Diffuseur.
7. Plus de `choisir.py`, plus de `fabriquer.py`, plus de 16 versions avec bandeau.

### Studio viral (11 h 13 et 17 h 13, lundi à samedi)
Prendre dans le registre les versions `source` « videotheque » pas encore sorties sur le réseau. 2 TikTok et 2 Shorts YouTube par passage, soit 4 et 4 par jour, chacune avec un son de la plateforme ajouté dans l'éditeur et vérifié après publication. Durée libre jusqu'à 90 s : la règle des 7 à 30 s et des sous-titres obligatoires ne s'applique plus aux vidéos de la vidéothèque, qui n'ont pas de texte ajouté.

### Diffuseur (7 h 50, 11 h 50, 15 h 50, 19 h 50)
Ne diffuse plus que les versions `source` « videotheque ». 1 publication par jour et par réseau sur Threads, LinkedIn, Pinterest, Bluesky, et 1 sur Google Business (type photo). Rien sur TikTok, YouTube et Facebook (TikTok et YouTube sont au Studio viral, Facebook attend un son libre de droits). Les plafonds plus hauts de `diffusion.py` ne sont plus utilisés.

### Chef d'orchestre (8 h 47, lundi à samedi)
Mesure chaque jour les trois chiffres de la règle 5 sur les Reels d'essai de la vidéothèque et écrit dans `juge.json` : `max_par_jour` 4, ou 8 quand les trois chiffres tiennent sur 7 jours. Il ne demande plus au Monteur de versions avec bandeau ni de biens hors vidéothèque. Il compte le budget Metricool du mois et l'écrit dans sa trace.

### Surveillance publications (toutes les 3 heures)
Le plafond de huit publications par 24 heures est remplacé par la règle 6 : 20 par jour au plus, arrêt à 1 500 dans le mois. La vraie cause des échecs « account limit » de novembre était la limite de 1 800 publications par mois. Si la file Instagram est vide, il ne la remplit plus lui-même : il le note pour le Monteur.
