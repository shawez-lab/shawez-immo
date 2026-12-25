"""Repères publics à l'échelle de chaque commune. Aucun renseignement sur la
position du bien, la carte scolaire ou le temps de trajet depuis le logement.
Sources vérifiées le 13 décembre 2026. INSEE BPE 2025, tables EQUIP T1 et T3.
Les plans sont cités pour leurs tracés, sans promesse de fréquence."""
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import quote, urlsplit

_DONNEES = json.loads(Path(__file__).with_name('secteurs-biens.json').read_text(encoding='utf-8'))
_RESEAUX = {'www.viamobigo.fr','www.bourgognefranchecomte.fr','www.beaunecoteetsud.com','static.divia.fr'}

def reperes(annonce):
    nom = annonce.get('commune')
    data = _DONNEES.get(nom)
    # Qui reprend un commerce ne cherche ni école ni quartier pour y vivre.
    if (not data or annonce.get('type') == 'Fonds de commerce'
            or annonce.get('status') not in ('en vente', 'sous offre', 'sous compromis')):
        return ''
    reseau = urlsplit(data['url'])
    if (reseau.scheme != 'https' or reseau.netloc not in _RESEAUX
            or not re.fullmatch(r'(?:21|71)[0-9]{3}',data['code'])):
        return ''
    # Ne pas présenter de statistiques résidentielles comme des loyers professionnels.
    equip = 'https://www.insee.fr/fr/statistiques/2011101?geo=COM-' + data['code']
    lien = '/biens-a-vendre-dijon/?commune=' + quote(nom)
    liens = [(equip+'#tableau-EQUIP_T1','Commerces · Insee'),
             (equip+'#tableau-EQUIP_T3','Écoles · Insee'),
             (data['url'],data['ancre']+(' (PDF)' if reseau.path.endswith('.pdf') else '')),
             (lien,'Annonces à '+nom)]
    sources = ''.join('<a href="'+escape(h)+'" style="color:inherit;text-decoration:underline;text-underline-offset:4px;padding-block:9px;overflow-wrap:anywhere">'+escape(t)+'</a>' for h,t in liens)
    return ('<section class="bf-sec" aria-labelledby="h-secteur-bien">'
            '<h2 id="h-secteur-bien">Écoles, commerces et transports à '+escape(nom)+'</h2>'
            '<p>'+escape(data['texte'])+'</p>'
            '<nav aria-label="Repères communaux et annonces" style="display:flex;flex-wrap:wrap;gap:4px 20px;font-size:.95rem">'
            +sources+'</nav></section>')
