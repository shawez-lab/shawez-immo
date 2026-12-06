# Le PDF d'estimation et d'avis de valeur : un seul gabarit

Tous les PDF d'estimation de Shawez sortent du même fichier : `functions/_lib/pdf-estimation.js`.
Même couverture, mêmes pages, mêmes polices, mêmes couleurs, au point près. Deux genres :

| Genre | Qui le fabrique | Quand | Pages |
|---|---|---|---|
| `estimation` | le site, tout seul | à chaque estimation faite sur shawez-immo.com | 7 (5 quand aucune vente n'est publiée ou pour un bien qui ne se calcule pas) |
| `avis` | l'outil ci-dessous | après la visite, avec les photos, les biens en vente et les trois prix | 9 à 12 |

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
  "avis_google": { "note": 5.0, "nombre": 28, "releve": "2026-11-27" }
}
```

## Les règles du gabarit

- Rien n'est inventé : chaque chiffre vient des données. Sans fourchette, la page du prix dit pourquoi, et aucun prix n'est écrit.
- Net vendeur : prix moins les honoraires du barème publié sur `/honoraires/` (`honoraires()` dans le gabarit ; un test compare les deux).
- Un avis de valeur cite au moins 5 biens vendus et 4 biens en vente, chacun avec sa source.
- Preuve sociale : la note de la fiche Google de Shawez, telle que `avis.json` la donne, avec la date du relevé. Rien d'autre.
- Vocabulaire : « agent immobilier », « offert ». Aucun nom d'outil.
- Un fonds de commerce se vend dans la discrétion : ni film ni annonce à l'adresse dans son PDF.
- Le même dossier donne le même fichier, à l'octet près (`fabrique_le` fixe la date inscrite dans le fichier).

## Changer le gabarit

- Le texte et la mise en page : `functions/_lib/pdf-estimation.js`. Regarder chaque page après un changement :
  `node outils/pdf/estimation.mjs outils/pdf/exemple-estimation.json /tmp/e.pdf && pdftoppm -png -r 60 /tmp/e.pdf /tmp/e`.
- Les polices, le logo, le portrait, la couverture : `python3 outils/pdf/preparer.py` refait `assets/pdf/gabarit.bin`
  (polices de la marque réduites aux lettres utiles, logo vectoriel, images) et le logo des e-mails (`assets/pdf/logo-courriel.png`).
- Les tests : `cd outils/tests-espace && npm run test:node` (`estimation-pdf.test.mjs` relit le texte de chaque page,
  `estimation-suite.test.mjs` suit une estimation du formulaire jusqu'aux e-mails).

## Ce que le site fait à chaque estimation (shawez-immo.com)

1. L'alerte part tout de suite à l'agence, avec une invitation d'agenda « Rappeler … » qui dit tout du dossier. Elle n'attend rien.
2. Dès que le résultat s'affiche, la page lance l'estimation complète (`POST /api/espace/estimation/suite`) : le PDF est
   fabriqué et rangé dans le dossier (rôle `estimation`). Le vendeur l'ouvre depuis la page de résultat et depuis son espace.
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

Chaque PDF pèse environ 340 ko, rangés dans la base du site tant qu'aucun espace de fichiers n'y est relié
(`functions/_lib/fichiers.js`, plafond de 400 Mo pour tous les fichiers) : de la place pour un millier d'estimations.

## L'avis de valeur de l'espace agence

Dans `/admin/`, « Préparer l'avis de valeur » puis « Enregistrer et créer le PDF » fabrique le PDF avec ce même gabarit
(`POST /api/espace/admin/avis/pdf`) : notes de visite, points forts, points à pondérer, ventes choisies, valeur basse et
valeur haute, prix de marché s'il est donné, stratégie. Il n'a ni photos ni biens en vente : pour un avis de valeur
complet (au moins 5 biens vendus, 4 biens en vente, les trois prix, les photos), utiliser l'outil ci-dessus.
