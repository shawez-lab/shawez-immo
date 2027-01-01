"""Charte 2027 de Shawez Ali (1er janvier 2027) : papier, encre, nuit, ciel, et une seule lampe.

Dernier passage des couleurs, après l'ancienne table de maison.py. Aucune couleur d'arrivée n'est une
couleur de départ : relancer ne change plus rien. Étiquettes énergie, erreurs et réussites ne sont pas touchées.
Écritures : Montserrat (titres), Figtree (textes), Reenie Beanie (deux ou trois notes à la main par page).
"""
import re

COULEURS = {
    '100B0B': '201F1D', '12070A': '201E1C', '1A0D13': '22211F', '1C1214': '242220', '1C1613': '242220', '1D100D': '23211F', '210C15': '2B3D42',
    '211019': '242321', '23181A': '262422', '24110A': '242220', '241E1A': '272523', '250E17': '2C4044', '25130F': '2D4045', '251710': '252321',
    '251E1A': '2A2826', '271C17': '272523', '281513': '2F4247', '28221E': '282624', '2B1913': '2F4448', '2C111A': '2F4348', '2C131C': '304449',
    '30151E': '32474C', '30171E': '32474C', '301822': '32474C', '302720': '2A2826', '322222': '2C2A28', '322622': '2C2A28', '33141F': '32474C',
    '332722': '2C2A28', '34151F': '32474C', '341522': '32474C', '34161F': '32474C', '35161E': '32474C', '351720': '32474C', '351722': '32474C',
    '351A22': '32474C', '352923': '2E2C29', '38101C': '32474C', '391327': '32474C', '391421': '32474C', '391822': '32474C', '392D28': '32302D',
    '3A1C17': '32474C', '3D2227': '32474C', '3F0F1E': '32474C', '3F2029': '32474C', '40202A': '3C616B', '40282E': '32474C', '412029': '32474C',
    '421324': '1E2D31', '421425': '32474C', '42222B': '32474C', '431320': '32474C', '44231D': '32474C', '453A32': '3C3A36', '461121': '32474C',
    '463934': '3E3B37', '463B34': '3E3B37', '482532': '32474C', '482733': '32474C', '483833': '32474C', '4A3230': '32474C', '4F1724': '32474C',
    '4F1B30': '32474C', '4F2834': '32474C', '501326': '32474C', '512132': '32474C', '523A3C': '32474C', '54182A': '32474C', '542C36': '4A707A',
    '551828': '32474C', '56423A': '494640', '56483F': '4C4843', '571B2D': '32474C', '571C30': '32474C', '573F38': '32474C', '57483E': '4C4843',
    '581A2A': '32474C', '591A2B': '32474C', '59423C': '344D54', '594940': '4E4B45', '5B1D30': '32474C', '5D5150': '5A564F', '601D30': '32474C',
    '601F34': '32474C', '611B31': '32474C', '611C2E': '32474C', '61534C': '5A564F', '61554E': '5B5750', '621B32': '32474C', '631C34': '32474C',
    '631D31': '32474C', '631D32': '32474C', '635349': '59554F', '63574E': '5C5851', '641E32': '32474C', '641F34': '32474C', '642137': '32474C',
    '64544B': '5B5750', '651E34': '32474C', '652237': '32474C', '655654': '615D55', '65574F': '5E5A53', '661C31': '32474C', '662038': '32474C',
    '662139': '32474C', '664F43': '58544D', '66574E': '5E5A53', '675852': '615D55', '675B52': '6B665E', '681E36': '32474C', '682337': '32474C',
    '68444B': '3E636D', '685C54': '6B665E', '6B2035': '32474C', '6B6B66': '6F6A61', '6C3542': '395A62', '70645A': '6B665E', '71655B': '6B665E',
    '72655A': '6C675F', '74665E': '6B665E', '79293F': '3C616B', '806A5F': '767168', '85766C': '7F7A70', '865866': '587A84', '896F68': '63848C',
    '8C6B60': '60818A', '8E7C6A': '837D73', '90837A': '8C867B', '957D6C': 'B4A992', '968373': '8B857B', '977355': '8A5A2B', '977B77': '749299',
    '97897E': '918B80', '985024': '8A5A2B', '9C7981': '79959D', 'A55D29': '8A5A2B', 'A77C49': '8A5A2B', 'A86A76': '77949B',
    'A87B56': '8A5A2B', 'A9A297': 'A7A297', 'AB998F': 'A49E94', 'AD8062': 'B4A992', 'AE774B': '8A5A2B', 'AF928A': '8EA7AD', 'B28B87': '8EA7AD',
    'B49A94': '97AFB4', 'B59C92': 'ABA59B', 'B8A99A': 'B0ABA0', 'BCA798': 'C3D1D3', 'BF9B79': 'B4A992', 'BFAD98': 'C3D1D3', 'C0AF9F': 'B7B2A7',
    'C3B19F': 'C3D1D3', 'C5B4AA': 'BFBAB0', 'CABAAC': 'C3BEB3', 'CEBCAC': 'C3D1D3', 'D3B897': 'C3D1D3', 'D5C7B6': 'CEC9BF', 'D5C8BC': 'D0CBC2',
    'D5C9BA': 'D0CBC1', 'D5CABC': 'D0CBC2', 'D5CCBD': 'D1CCC2', 'D6C5B3': 'DCE5E6', 'D6C5B9': 'D0CBC1', 'D6C6B8': 'CFCAC0', 'D6CBC1': 'D3CEC4',
    'D6CEC2': 'D3CFC5', 'D6CEC3': 'D4CFC5', 'D7C6B6': 'CFCAC0', 'D7CABE': 'D2CDC3', 'D7CCBD': 'D2CDC3', 'D8BDB0': 'DCE5E6', 'D8CDBF': 'D3CEC4',
    'D9CCBD': 'D3CEC4', 'DAD1C4': 'D6D1C8', 'DCD0C2': 'D6D1C8', 'DED5C9': 'DAD5CC', 'E1CFC3': 'D8D4CB', 'E2D5C7': 'DBD6CD', 'E2D5CE': 'DED9D0',
    'E3CAB7': 'DCE5E6', 'E4D9C9': 'DCD8CF', 'E5D7CA': 'DDD9D0', 'E6D6C6': 'DCD7CF', 'E6D9CD': 'DFDBD2', 'E6DBC9': 'DDD9D0', 'E7C8AD': 'DCE5E6',
    'E7DBCC': 'DFDBD2', 'E8792B': 'B4A992', 'E8D2C4': 'DCE5E6', 'E8DFD1': 'DFE3E8', 'EBC399': 'DCE5E6', 'EBCEAA': 'DCE5E6', 'EBD5B8': 'DCE5E6',
    'ECE4D9': 'E7E3DB', 'EDE2D7': 'E6E2DA', 'EEE7DC': 'EAECF0', 'EFD9BE': 'DCE5E6', 'EFE0DE': 'EAE7DF', 'EFE5D6': 'E7E3DB', 'EFE6DB': 'E9E5DE',
    'EFE8DD': 'EAE6DF', 'EFE8DE': 'EAE7DF', 'F0D7B6': 'DCE5E6', 'F0E2D9': 'E8E5DD', 'F0EADE': 'EBE7E0', 'F1E9DF': 'ECE8E1', 'F1EADF': 'EAECF0',
    'F1EBE0': 'EAECF0', 'F1EBE1': 'EAECF0', 'F2CCAB': 'DCE5E6', 'F2DCBC': 'DCE5E6', 'F2EBE1': 'EDEAE3', 'F2EDE4': 'EFECE5', 'F3CDA9': 'DCE5E6',
    'F3D9AC': 'DCE5E6', 'F3E7DD': 'ECE8E1', 'F3E8DF': 'EDEAE3', 'F3ECE1': 'EEEBE4', 'F3EDE3': 'EFECE5', 'F3EDE4': 'EFECE6', 'F3EEE6': 'F0EDE7',
    'F4D0AA': 'DCE5E6', 'F4DFC3': 'DCE5E6', 'F4F3EF': 'F5F3ED', 'F5EBDF': 'EEEBE4', 'F6DEBD': 'DCE5E6', 'F6E8D8': 'EBE7E0', 'F8D3AD': 'DCE5E6',
    'F9E5D1': 'DCE5E6', 'FAEEDF': 'F0EDE7', 'FAF7F0': 'F8F6F1', 'FAF7F1': 'F7F5F0', 'FBF2E7': 'F5F2ED', 'FF8A80': 'B6C7C9', 'FFDFBD': 'DCE5E6',
    'FFE1C5': 'DCE5E6', 'FFE7C0': 'DCE5E6', 'FFEBC9': 'DCE5E6', 'FFECD7': 'DCE5E6', 'FFEDDC': 'DCE5E6', 'FFEFDA': 'DCE5E6', 'FFF3DB': 'DCE5E6',
    'FFF3DD': 'DCE5E6', 'FFF4DF': 'F3F0EA', 'FFF4E6': 'F6F4EF', 'FFF5E7': 'F6F4EF', 'FFF6EB': 'F8F6F1', 'FFF7E9': 'F7F5F0', 'FFF7ED': 'F8F7F2',
    'FFF8F1': 'F9F8F4', 'FFF9ED': 'F8F7F2', 'FFF9EF': 'F9F7F3', 'FFF9F0': 'F9F7F3', 'FFFAF0': 'F9F7F3', 'FFFAF1': 'F9F8F4', 'FFFAF3': 'FAF8F5',
    'FFFAF4': 'FAF9F5', 'FFFBEF': 'F9F7F3', 'FFFDF8': 'FBFAF7', 'FFFDF9': 'FBFAF7', 'FFFEFA': 'FCFAF8'
}
TRIPLETS = {'42,29,25': '42,40,38', '235,206,170': '220,229,230', '100,30,50': '50,71,76', '250,247,241': '247,245,240', '48,21,30': '50,71,76'}
FAMILLES = {'Newsreader': 'Montserrat', 'Manrope': 'Figtree'}
POLICES = ('montserrat', 'figtree')
_HEX = re.compile(r'#([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?\b')
_RGB = re.compile(r'(?<=\()(' + '|'.join(TRIPLETS) + r')(?=[,)])')


def convertir(css):
    css = _HEX.sub(lambda m: '#' + COULEURS[m[1].upper()] + (m[2] or '') if m[1].upper() in COULEURS else m[0], css)
    css = re.sub(r'(?<![\w/-])(Newsreader|Manrope)(?=,)', lambda m: FAMILLES[m[1]], css)
    css = re.sub(r'letter-spacing:\s*-[\d.]+em', 'letter-spacing:0', css)  # Montserrat ne se resserre pas
    return _RGB.sub(lambda m: TRIPLETS[m[1]], css)


def attributs(html):
    """Les couleurs écrites dans les attributs style, comme les vignettes des guides."""
    return re.sub(r'(?<=\sstyle=")[^"]*', lambda m: convertir(m[0]), html)
