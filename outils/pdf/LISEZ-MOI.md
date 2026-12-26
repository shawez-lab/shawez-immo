# Le PDF d'estimation et d'avis de valeur : un seul gabarit

Tous les PDF d'estimation de Shawez sortent du même fichier : `functions/_lib/pdf-estimation.js`.
Même couverture, mêmes pages, mêmes polices, mêmes couleurs, au point près. Deux genres :

| Genre | Qui le fabrique | Quand | Pages |
|---|---|---|---|
| `estimation` | le site, tout seul | à chaque estimation faite sur shawez-immo.com | 10 (8 quand aucune vente n'est publiée, 7 pour un fonds de commerce) |
| `avis` | l'outil ci-dessous | après la visite, avec les photos, les biens en vente et les trois prix | 10 à 14 |

Les pages de l'estimation, dans l'ordre : la couverture (la photo aérienne de l'adresse, sa parcelle entourée), le bien
(avec sa parcelle au cadastre), le marché, les ventes, le prix, **la visite** (l'écart de la fourchette en euros, les
prochains créneaux, les acheteurs inscrits), **les films** de biens du même genre, **le suivi** (l'espace du vendeur
sur un téléphone, les délais promis), la suite (avec le calendrier calculé depuis son délai), l'agent (les avis de sa
fiche Google). Chaque page intérieure a le même pied : téléphone, WhatsApp et créneau, d'un toucher.

## Fabriquer un PDF à la main

```
node outils/pdf/estimation.mjs donnees.json sortie.pdf
```

Rien à installer : ni navigateur, ni module. Deux modèles de données à copier :
`exemple-estimation.json` et `exemple-avis.json` (photos en JPEG, données par leur chemin, dans `exemple-photos/`).

## Les données

```
{
  "genre": "estimation" | "avis",
  "reference": "E-20261206-ABCDEF",
  "date": "2026-12-06",
  "client": { "civilite": "Mme", "prenom": "Claire", "nom": "Exemple" },
  "bien": {
    "type": "appartement" | "maison" | "autre",
    "autre_type": "commerce" | "murs" | "immeuble" | "terrain" | "autre",   // seulement si type = autre
    "type_libelle": "Fonds de commerce",                                     // facultatif
    "adresse": "12 Rue de l'Exemple 21000 Dijon", "code_postal": "21000", "commune": "Dijon",
    "surface": 74, "pieces": 3, "chambres": 2, "etage": 2, "etages_immeuble": 4, "terrain": null, "niveaux": null,
    "epoque": "Entre 1948 et 1974", "etat": "À rafraîchir", "atouts": ["Balcon", "Cave"],
    "delai": "Dans les 3 mois", "prix_ideal": 215000,
    "lignes": [["Taxe foncière", "1 240 €"]],          // lignes en plus dans le tableau du bien (DPE, charges, parcelles…)
    "notes": "Ce que j'ai vu sur place…"                // avis de valeur
  },
  "estimation": { "fourchette": true, "bas": 172000, "haut": 198000, "prix_m2": 2498, "m2_quartier": 2603,
                  "comparables": 40, "rayon": 450, "ajustements": [{ "libelle": "État général", "pct": -5 }] },
  "marche": { "comparables": 40, "rayon": 450, "m2_median": 2603, "m2_bas": 2290, "m2_haut": 2910, "annees": [2023, 2024, 2025],
              "donnees_du": "2025-12", "points": [2110, 2240, …], "par_annee": [{ "annee": 2025, "ventes": 13, "m2_median": 2650 }],
              "texte": "Analyse rédigée (avis de valeur)", "sources": ["Source : …"] },
  "ventes":   [{ "mois": "2025-11", "voie": "Rue de l'Exemple", "commune": "Dijon", "surface": 71, "pieces": 3, "prix": 189000, "prix_m2": 2662, "distance": 60, "source": "DVF" }],
  "en_vente": [{ "libelle": "T3 avec balcon, 2e étage", "commune": "Dijon", "surface": 72, "pieces": 3, "prix": 199000, "source": "Annonce du 02/12/2026" }],
  "prix": { "presentation": 198000, "marche": 185000, "plancher": 172000 },     // avis de valeur ; sinon tirés de la fourchette
  "forces": ["…"], "reserves": ["…"], "justification": "…", "strategie": [{ "titre": "…", "texte": "…" }],
  "photos": [{ "fichier": "exemple-photos/photo-1.jpg", "legende": "Le séjour" }],
  "avis_google": { "note": 5.0, "nombre": 28, "releve": "2026-11-27", "lien": "https://…" },

  // ce qui donne envie d'appeler ; chaque rubrique absente ne laisse aucun vide
  "vue": { "fichier": "exemple-photos/vue-du-ciel.jpg", "donnees": "exemple-photos/vue-du-ciel.json" },   // ou { "lat": …, "lon": … }
  "creneaux": [{ "debut": "2026-12-08T09:00:00.000Z", "jour": "mardi 8 décembre", "heure": "10 h" }],      // 3 au plus
  "agenda": "relie",                                   // seulement si les créneaux sortent de son agenda
  "liens": { "rdv": "https://shawez-immo.com/visite/?c=<clé>&r=<référence>" },
  "contenu": { … }                                     // functions/_lib/pdf-contenu.js ; l'outil le charge tout seul
}
```

`"origine": "agent"` : estimation faite à la main, avec ce que le vendeur a dit au téléphone ou par message. Le PDF ne parle
alors ni du questionnaire en ligne, ni de l'espace du vendeur, qui n'existent pas pour lui. Le site ne met jamais ce champ.

`bien.delai_cle` (`asap`, `6mois`, `plus6mois`…) est la réponse du vendeur à « quand voulez-vous vendre ? » : le
calendrier de la page « la suite » en sort. `node outils/pdf/vue.mjs <lat> <lon> <type> <terrain> <dossier>` écrit la
photo aérienne et la parcelle d'une adresse en fichiers, pour un PDF fait à la main.

## Les règles du gabarit

- Rien n'est inventé : chaque chiffre vient des données. Sans fourchette, la page du prix dit pourquoi, et aucun prix n'est écrit.
- Net vendeur : prix moins les honoraires du barème publié sur `/honoraires/` (`honoraires()` dans le gabarit ; un test compare les deux).
- Un avis de valeur cite au moins 5 biens vendus et 4 biens en vente, chacun avec sa source.
- Preuve sociale : la note de la fiche Google de Shawez, telle que `avis.json` la donne, avec la date du relevé, et les
  extraits d'avis rangés dans `functions/_lib/pdf-contenu.js` : ses vrais avis, mot pour mot, quatorze mots au plus,
  un seul extrait par avis, le prénom seulement. Rien d'autre.
- Ce qui n'appartient qu'à Shawez est dans `functions/_lib/pdf-contenu.js` et nulle part ailleurs : les extraits d'avis,
  le lien de son message vidéo, la phrase de sa garantie, les recherches d'acheteurs de son fichier (des critères, jamais
  un nom). **Une rubrique vide ne s'imprime pas.** La garantie ne s'écrit qu'avec sa phrase exacte, validée par l'agence
  et inscrite au mandat. Le nombre d'acheteurs ne s'imprime que si le relevé a moins de 21 jours, et seulement ceux dont
  le genre de bien, le secteur et le budget correspondent à l'estimation.
- La photo aérienne vient de l'IGN, la parcelle du cadastre (services publics, sans clé, Licence Ouverte 2.0), crédit
  imprimé. Une parcelle qui ne colle pas avec le terrain déclaré n'est pas tracée. Sans réponse en 3,5 s : l'ancienne
  couverture, et le PDF part quand même.
- Les créneaux imprimés sont ceux de `/api/espace/creneaux` au moment de la fabrication ; « libres dans mon agenda »
  ne s'écrit que si son agenda est relié. Chaque créneau ouvre `/visite/` : le vendeur confirme sans rien ressaisir.
- Les films montrés sont ceux de la galerie de l'accueil (`FILMS_DU_BIEN` : trois par genre de bien). Jamais écrit
  qu'il filme lui-même : c'est son équipe.
- Vocabulaire : « agent immobilier », « offert ». Aucun nom d'outil.
- Un fonds de commerce se vend dans la discrétion : ni film ni annonce à l'adresse dans son PDF.
- Le même dossier donne le même fichier, à l'octet près (`fabrique_le` fixe la date inscrite dans le fichier).

## Changer le gabarit

- Le texte et la mise en page : `functions/_lib/pdf-estimation.js`. Regarder chaque page après un changement :
  `node outils/pdf/estimation.mjs outils/pdf/exemple-estimation.json /tmp/e.pdf && pdftoppm -png -r 60 /tmp/e.pdf /tmp/e`.
- Les polices, le logo, le portrait, la couverture, les images des films : `python3 outils/pdf/preparer.py` refait
  `assets/pdf/gabarit.bin` (polices de la marque réduites aux lettres utiles, logo vectoriel, images) et le logo des
  e-mails (`assets/pdf/logo-courriel.png`).
- Les extraits d'avis, la vidéo, la garantie, les acheteurs : `functions/_lib/pdf-contenu.js` (mode d'emploi en tête).
- Les tests : `cd outils/tests-espace && npm run test:node` (`estimation-pdf.test.mjs` relit le texte de chaque page,
  `estimation-suite.test.mjs` suit une estimation du formulaire jusqu'aux e-mails).

## Ce que le site fait à chaque estimation (shawez-immo.com)

1. L'alerte part tout de suite à l'agence, avec une invitation d'agenda « Rappeler … » qui dit tout du dossier. Elle n'attend rien.
2. Dès que le résultat s'affiche, la page lance l'estimation complète (`POST /api/espace/estimation/suite`) : le site lit
   en même temps les ventes, la photo aérienne de l'adresse et les trois prochains créneaux, puis le PDF est fabriqué et
   rangé dans le dossier (rôle `estimation`). Le vendeur l'ouvre depuis la page de résultat et depuis son espace.
3. Le vendeur le reçoit par e-mail, quand le site peut lui écrire. Sinon le courrier prêt est gardé au journal du dossier
   (`suite_estimation`, champ `courrier`) pour partir de la boîte de l'agence.
4. L'agence reçoit le PDF dans un second message, sous le même sujet que l'alerte.
5. Tout est noté au journal du dossier. Si la page ne lance pas la suite ou si un envoi s'interrompt, la reprise
   (visiteurs suivants, puis `/api/espace/taches` chaque heure) le finit. Jamais deux fois.

Deux requêtes plutôt qu'une : chacune garde un temps de calcul court (le site tourne sur l'offre sans abonnement de
Cloudflare), et ni le résultat ni l'alerte ne dépendent du PDF.

Le PDF part en pièce jointe quand le service d'envoi sait la porter (`peutJoindre` dans `functions/_lib/mail.js` : Resend, ou
le Worker `shawez-mailer` à jour, qui se redéploie depuis `outils/mailer/`). Sinon l'e-mail donne un lien vers le PDF :
jamais un « PDF joint » annoncé sans le PDF.

Chaque PDF pèse environ 530 ko avec la photo aérienne, rangés dans la base du site tant qu'aucun espace de fichiers n'y
est relié (`functions/_lib/fichiers.js`, plafond de 400 Mo pour tous les fichiers) : de la place pour 700 estimations
environ. Au-delà, relier un espace de fichiers (liaison `FICHIERS`).

## Le créneau de visite, depuis le PDF ou l'e-mail

`/visite/?c=<clé>&r=<référence>` (et `&h=<créneau>` depuis un créneau imprimé) : le vendeur est reconnu par la clé de sa
demande, sans compte ni mot de passe, choisit son créneau et confirme. `GET /api/espace/estimation/visite` dit bonjour et
donne les créneaux, `POST` enregistre la demande de visite (journal `visite_demandee`, alerte à l'agence). Une clé
inconnue retombe sur le rendez-vous ordinaire en deux clics. L'e-mail de l'estimation porte le même lien.

L'adresse de cette page porte la clé du dossier : aucune mesure d'audience ne la reçoit. La balise Metricool n'y est
posée que sans paramètre, la mesure des annonces n'y est jamais (`outils/build.py` : `SANS_PARAM`, `SANS_ANNONCES`), et
la page n'appelle aucun autre site (tests `16-visite-estimation` et `node/unitaires.test.mjs`).

Réglage du site : `VUE_DU_CIEL` (`0` : pas de photo aérienne ; une adresse `http…` : un autre service, pour les tests).

## L'avis de valeur de l'espace agence

Dans `/admin/`, « Préparer l'avis de valeur » puis « Enregistrer et créer le PDF » fabrique le PDF avec ce même gabarit
(`POST /api/espace/admin/avis/pdf`) : notes de visite, points forts, points à pondérer, ventes choisies, valeur basse et
valeur haute, prix de marché s'il est donné, stratégie. Il n'a ni photos ni biens en vente : pour un avis de valeur
complet (au moins 5 biens vendus, 4 biens en vente, les trois prix, les photos), utiliser l'outil ci-dessus.
