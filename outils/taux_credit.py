#!/usr/bin/env python3
"""Taux de crédit du simulateur et des fiches de biens : les changer partout d'un coup.

    python3 outils/taux_credit.py 2026-11 3,44 3,69 3,72    # mois, puis 15, 20 et 25 ans
    python3 outils/taux_credit.py --controle                # partout le même taux ? depuis quand ?

Source unique : le tableau de bord mensuel de l'Observatoire Crédit Logement / CSA, ligne du dernier mois,
colonnes « sur 15 ans », « sur 20 ans », « sur 25 ans » (taux moyens du secteur concurrentiel, hors assurance
et coût des sûretés). Il sort au début du mois suivant, celui de décembre avec le bilan de l'année en janvier :
https://lobservatoire.creditlogement.fr/publications/
Ne jamais prendre le taux d'un courtier : il affiche le sien, pas la moyenne.

Le simulateur porte la valeur de référence, outils/biens/build_biens.py la relit pour fabriquer une fiche.
"""
import calendar, datetime, glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'simulateur-pret-immobilier-dijon', 'index.html')
SOURCE = 'https://lobservatoire.creditlogement.fr/publications/'
MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split()
JS = re.compile(r'(var TAUX=\{)15:([\d.]+),20:([\d.]+),25:([\d.]+)(\};)')
JOUR = re.compile(r"(var TAUX_DATE=')([^']+)(')")
FICHE = re.compile(r"data-taux='([^']*)' data-date=\"([^\"]*)\"")
AGE_MAX = 50        # jours : le mois suivant est alors publié depuis longtemps


def lire(f):
    with open(f, encoding='utf-8', newline='') as o:
        return o.read()


def ecrire(f, s):
    with open(f, 'w', encoding='utf-8', newline='') as o:
        o.write(s)


def fr(x, d=2):
    return ('%.*f' % (d, x)).replace('.', ',')


def euros(x):
    return '{:,.0f}'.format(x).replace(',', '\u202f')


def fiches():
    return sorted(f for f in glob.glob(os.path.join(ROOT, 'biens', '*', 'index.html')) if "data-taux='" in lire(f))


def exemple(taux):
    """200 000 € sur 20 ans : mensualité, mensualité avec une assurance à 0,34 % du capital, intérêts."""
    r = taux / 1200
    m = 200000 * r / (1 - (1 + r) ** -240)
    return euros(m), euros(m + 200000 * .0034 / 12), euros(m * 240 - 200000)


def une_fois(motif, neuf, s, quoi, attendu=1):
    s, n = re.subn(motif, neuf, s)
    if n != attendu:
        raise SystemExit('RIEN N\'EST ÉCRIT : %s trouvé %d fois au lieu de %d.' % (quoi, n, attendu))
    return s


def simulateur(s, mois, t):
    an, m = int(mois[:4]), int(mois[5:])
    jour = '%02d/%02d/%d' % (calendar.monthrange(an, m)[1], m, an)
    nom = '%s %d' % (MOIS[m - 1], an)
    s = une_fois(JS, lambda x: '%s15:%.2f,20:%.2f,25:%.2f%s' % (x.group(1), *t, x.group(5)), s, 'les taux')
    s = une_fois(JOUR, lambda x: x.group(1) + jour + x.group(3), s, 'la date')
    s = une_fois(r'/\* Taux indicatifs par durée[^*]*\*/',
                 '/* Taux moyens par durée (en %%), %s, Observatoire Crédit Logement : les changer avec outils/taux_credit.py. */' % nom, s, 'la note du script')
    s = une_fois(r'(id="sim-taux" inputmode="decimal" placeholder=")[\d,]+', lambda x: x.group(1) + fr(t[1]), s, 'le taux proposé')
    a, b, c = exemple(t[1])
    s = une_fois(r"(200\u202f?[ \u00a0\u202f]?000[ \u00a0]€ sur 20 ans à )[\d,]+( %, c'est )[^€]+?([ \u00a0]€ par mois hors assurance, )[^€]+?([ \u00a0]€ avec une assurance à 0,34 %, et )[^€]+?([ \u00a0]€ d'intérêts)",
                 lambda x: x.group(1) + fr(t[1]) + x.group(2) + a + x.group(3) + b + x.group(4) + c + x.group(5), s, 'l\'exemple des données')
    h = lambda v: v.replace('\u202f', '&#8239;')
    s = une_fois(r"(200&#8239;000&nbsp;€ sur 20 ans à )[\d,]+( %, c&#x27;est )[\d&#;]+(&nbsp;€ par mois hors assurance, )[\d&#;]+(&nbsp;€ avec une assurance à 0,34 %, et )[\d&#;]+(&nbsp;€ d&#x27;intérêts)",
                 lambda x: x.group(1) + fr(t[1]) + x.group(2) + h(a) + x.group(3) + h(b) + x.group(4) + h(c) + x.group(5), s, 'l\'exemple affiché')
    phrase = ('Les taux proposés par défaut sont les moyennes de %s de l’<a class="link" href="%s">Observatoire Crédit Logement</a>, hors assurance. '
              'Le taux d’assurance de l’exemple est une hypothèse.' % (nom, SOURCE))
    return une_fois(r'Les taux de crédit et d’assurance utilisés dans les exemples sont des hypothèses\.|'
                    r'Les taux proposés par défaut sont les moyennes de .{5,20} de l’<a [^>]*>Observatoire Crédit Logement</a>, hors assurance\. '
                    r'Le taux d’assurance de l’exemple est une hypothèse\.', phrase, s, 'la source')


def controle():
    s = lire(PAGE)
    m, d = JS.search(s), JOUR.search(s)
    if not m or not d:
        print('TAUX : introuvables dans le simulateur.')
        return 10
    ref = {k: float(v) for k, v in zip(('15', '20', '25'), m.group(2, 3, 4))}
    faux = []
    for f in fiches():
        x = FICHE.search(lire(f))
        if not x or json.loads(x.group(1)) != ref or x.group(2) != d.group(2):
            faux.append(os.path.basename(os.path.dirname(f)))
    age = (datetime.date.today() - datetime.datetime.strptime(d.group(2), '%d/%m/%Y').date()).days
    print('TAUX : %s sur 15, 20 et 25 ans au %s, %d jours, %d fiches.' % (' / '.join(fr(v) for v in ref.values()), d.group(2), age, len(fiches())))
    if faux:
        print('PAS LE MÊME TAUX dans : ' + ', '.join(faux))
    if age > AGE_MAX:
        print('TROP VIEUX : prendre le dernier mois sur %s puis relancer ce script.' % SOURCE)
    return 10 if faux or age > AGE_MAX else 0


def main():
    a = sys.argv[1:]
    if a == ['--controle']:
        return controle()
    if len(a) != 4 or not re.match(r'20\d\d-(0[1-9]|1[0-2])$', a[0]):
        print(__doc__)
        return 1
    t = [float(x.replace(',', '.')) for x in a[1:]]
    if not (0.5 < t[0] <= t[1] <= t[2] < 9):
        raise SystemExit('RIEN N\'EST ÉCRIT : les taux doivent monter de 15 à 25 ans, vérifier la ligne lue.')
    page = simulateur(lire(PAGE), a[0], t)
    jour = JOUR.search(page).group(2)
    neuf = json.dumps({'15': t[0], '20': t[1], '25': t[2]})
    lot = [(f, FICHE.sub(lambda x: "data-taux='%s' data-date=\"%s\"" % (neuf, jour), lire(f))) for f in fiches()]
    ecrire(PAGE, page)
    for f, s in lot:
        ecrire(f, s)
    return controle()


if __name__ == '__main__':
    sys.exit(main())
