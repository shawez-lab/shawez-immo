# Tests de l'espace estimation

Playwright, sur deux appareils : iPhone 13 et ordinateur. Rien n'est envoyé à qui que ce soit pendant les tests.

## En local (rien n'est écrit dans la vraie base)

```
cd outils/tests-espace
npm ci && npx playwright install chromium
node serveur.mjs          # dans un terminal : le site ×2 et une fausse boîte d'envoi
npx playwright test       # dans un autre : toute la série
node lighthouse.mjs       # Lighthouse mobile sur /estimer/, médiane de 3 passages, seuil 90
node avis-apercu.mjs avis.pdf   # l'avis de valeur PDF avec des données d'exemple, pour relire la mise en page
```

`serveur.mjs` lance : le site avec e-mails aux clients (port 8788 ; les e-mails tombent dans la fausse boîte du port 8790),
et le site comme en production aujourd'hui, sans e-mail aux clients et avec les vrais plafonds de débit (port 8789).
La recherche d'adresses est remplacée par des adresses de test (`tests/aides.mjs`).

| Fichier | Ce qu'il vérifie |
|---|---|
| `01-parcours` | chaque étape, Retour, erreurs de saisie, rechargement, double clic, réseau lent ou coupé, accents et bis/ter, appartement, maison, commerce, moins de 5 ventes, résultat immédiat sans mot de passe, estimation complète en PDF prête sous la fourchette |
| `02-connexion` | **le parcours qui échouait** (estimation → accueil → pictogramme → connecté), pictogramme sur toutes les pages, lien de connexion (30 min, usage unique), mot de passe facultatif, mot de passe oublié, déconnexion, e-mails au client et à l'agence, protection contre l'ouverture d'un compte avec l'e-mail d'un autre |
| `03-suivi` | /admin/ refusé aux non-admins, statut, « rappeler avant », notes, filtres, export CSV, avis de valeur PDF, photos et documents (types, 10 Mo), flux Google Sheet, liens à transmettre |
| `04-sans-email` | le site sans e-mail aux clients : résultat immédiat, mot de passe en option après ; champ leurre, envoi trop rapide, limites de débit |
| `05-api` | origine des requêtes, validation, texte jamais exécuté, droits sur les fichiers |
| `06-accessibilite` | règles WCAG A et AA (axe-core) sur chaque écran, libellés, parcours au clavier, focus visible |
| `07-gravelin` | le même module à la charte de l'agence (`outils/espace-estimation-gravelin/`) |
| `08-visite-statuts` | visite d'estimation : 3 créneaux proposés après le résultat, alerte à l'agence, confirmation d'un clic, e-mail de confirmation (quoi préparer, plan de l'agence), déplacement, rappel la veille à 18 h (une seule fois) ; les 10 statuts : frise du vendeur, prochaine action et retard, e-mail court à chaque changement, sorties sans e-mail, journal, Google Sheet ; droits et validation |
| `09-avis-de-valeur` | avis de valeur : ventes DVF réelles (prix signés), choix des ventes citées, PDF de 6 à 10 pages fabriqué par le site avec le gabarit unique, brouillon invisible pour le vendeur, validation en un clic (statut, espace, e-mail, journal) ; moins de 5 ventes : pas de fourchette proposée, rien sans celle de l'agent |
| `10-accessibilite-etape2` | règles WCAG A et AA sur les nouveaux écrans ; choix d'un créneau au clavier |
| `11-apres-mandat` | après le mandat : comptes rendus de visite (brouillon, publié, corrigé, supprimé ; le dossier passe à « Visites en cours »), offres (le dossier passe à « Offre reçue », prochaine action chiffrée et datée, acceptée ou refusée), notaire (étapes, date de l'acte), documents (nature) ; ce que voit le vendeur ; droits ; **heures calmes** (rien ne part au vendeur entre 21 h et 8 h, tout part à 8 h, une seule fois) ; /admin/ ouvert par un lien reçu par e-mail ; règles WCAG A et AA ; captures `etape3-*` |
| `12-promesses` | la mesure des 7 promesses : les règles sur un jeu de dossiers écrit à la main (chaque chiffre attendu est compté à la main) ; un vrai dossier suivi de l'estimation au mandat dans l'export CSV (tenue, en cours, ratée, avec l'heure du serveur de test avancée) ; la page `/admin/promesses/` (sept cartes, 7 et 30 jours, ce qu'il faut regarder, export), y compris nourrie par le jeu compté à la main (capture d'exemple `etape4-*-exemple`) ; le flux à clé pour le Google Sheet (sept lignes, aucun nom) ; droits ; règles WCAG A et AA ; captures `etape4-*` |
| `13-rdv-express` | rendez-vous en 2 clics sans estimation (accueil, /contact/, /merci/) : « Prendre rendez-vous » sur l'accueil, créneau libre (clic 1), confirmation (clic 2), erreurs de saisie, alerte à l'agence, demande et visite dans /admin/, créneau retiré pour les autres (demandé ou fixé), créneau pris entre-temps, dimanche refusé ; agenda Google iCal (moments pris, marge de trajet, répétitions, annulations) ; réglage réservé à l'agence ; WCAG A et AA ; rien ne dépasse de l'écran ; captures `rdv-*` |
| `90-captures` | captures de chaque étape et du résultat → `captures/` ; rien ne dépasse de l'écran |
| `16-visite-estimation` | le créneau de visite choisi depuis le PDF ou l'e-mail (`/visite/`) : vendeur reconnu par la clé de sa demande, rien à ressaisir, visite retrouvée dans son espace, créneau déjà demandé rappelé et retiré, créneau touché dans le PDF déjà choisi, créneau du PDF qui n'est plus libre ; avec la clé dans l'adresse, la page n'appelle aucun autre site (ni mesure d'audience, ni mesure des annonces) ; sans clé valable, le rendez-vous ordinaire en 2 clics ; page hors des moteurs de recherche ; captures `visite-*` |
| `14-dossier-agence` | dossier ouvert à la main par l'agence (vendeur venu par téléphone, recommandation, mandat déjà signé) : le formulaire de /admin/, les 10 statuts de départ, jamais de fourchette ; l'espace du vendeur ouvert avec son e-mail, le lien à lui envoyer par WhatsApp, SMS ou e-mail (message déjà écrit, 7 jours, une seule ouverture), l'e-mail « Votre espace est ouvert » (jamais entre 21 h et 8 h) ; dossier sans espace puis ouvert ; espace déjà existant (adresse jamais prouvée : le dossier attend le lien, un intrus ne le voit jamais) ; promesses 1 et 2 hors mesure ; Google Sheet ; droits, validation, double envoi ; règles WCAG A et AA ; captures `dossier-*` |

## Tests node : connexion, sessions et droits (sans navigateur)

```
cd outils/tests-espace
npm ci
npm run test:node     # lance son propre site local (port 8893, base D1 neuve) et sa fausse boîte d'envoi
```

`node/unitaires.test.mjs` (règles de `functions/_lib/base.js`, des pages privées, et de la page `/visite/` dont l'adresse
porte une clé : aucune mesure d'audience) et `node/auth-droits.test.mjs` :
origine des requêtes, cookie de session, un client ne voit jamais l'agence ni les données d'un autre client, adresse de
l'agence sans preuve par e-mail, lien à usage unique, trop d'essais de mot de passe, déconnexion de tous les appareils,
export RGPD, en-têtes des pages privées (nonce sur chaque script, pas de mesure d'audience), fichiers internes jamais
servis, migration du 18/10/2026 (ajouts seulement). Lancés aussi par GitHub Actions (`tests-espace.yml`, job `node-local`).

`node/estimation-pdf.test.mjs` relit le texte de chaque page du PDF d'estimation (gabarit unique, `functions/_lib/pdf-estimation.js`) :
estimation de 10 pages, variantes sans fourchette, biens qui ne se calculent pas, avis de valeur, net vendeur égal au barème de la
page /honoraires/, invitation d'agenda ; la page de la visite (écart en euros, créneaux, contact sur chaque page), les films, le
suivi et le calendrier, la photo aérienne et la parcelle (cadre, services en panne, parcelle écartée), le contenu propre à Shawez
(rien d'imprimé tant qu'il ne l'a pas donné, acheteurs comptés sur leurs critères, relevé périmé au bout de 21 jours). `node/estimation-suite.test.mjs` suit une estimation du formulaire jusqu'aux e-mails,
sur trois sites locaux (ports 8893, 8897 et 8901) : alerte immédiate avec le rappel d'agenda, PDF rangé dans le dossier, e-mail
au vendeur avec le PDF, PDF à l'agence dans le fil de l'alerte, rien en double, reprise horaire, courrier gardé prêt quand le
site ne peut pas écrire au vendeur, lien à la place de la pièce jointe quand le service d'envoi ne la porte pas ; la photo
aérienne lue par le site (faux service local), le créneau de visite par la clé de la demande, le lien du créneau dans l'e-mail.

## Sur le site en ligne

`tests/apercu.spec.mjs` (configuration `apercu.config.mjs`), lancé par GitHub Actions (`.github/workflows/tests-espace.yml`)
à chaque poussée qui touche l'espace estimation : sur l'aperçu pour la branche `espace-estimation`, sur shawez-immo.com pour `main`.
Vraie recherche d'adresses, vraie base ; e-mails d'essai en `@test.invalid` (le site ne leur écrit jamais, n'alerte pas l'agence,
ne les met pas dans le Google Sheet) ; chaque essai supprime son compte. Le journal contient le tableau des 10 adresses.
