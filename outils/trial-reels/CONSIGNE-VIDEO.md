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
