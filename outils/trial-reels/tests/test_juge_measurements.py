"""Targeted, offline tests; all judge writes are redirected to a temporary directory."""
import contextlib
import datetime as dt
import importlib.util
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[1]

def module(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m

fixed = module(ROOT / 'juge.py', 'fixed_juge')

def run(m, versions, previous=None, tsv='', now='2026-12-02T06:52', twice=False):
    with tempfile.TemporaryDirectory(prefix='audit_juge_') as t:
        p = Path(t)
        (p/'registre.json').write_text(json.dumps({'versions': versions}))
        (p/'juge.json').write_text(json.dumps(previous or {}))
        (p/'mesures.tsv').write_text(tsv)
        old = m.REGISTRE, m.JUGE
        m.REGISTRE, m.JUGE = str(p/'registre.json'), str(p/'juge.json')
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                args = SimpleNamespace(maintenant=now, mesures=str(p/'mesures.tsv'), leads=None)
                m.juger(args)
                if twice:
                    m.juger(args)
            return json.loads((p/'registre.json').read_text()), json.loads((p/'juge.json').read_text())
        finally:
            m.REGISTRE, m.JUGE = old

def base(i, views=100, style='autre', measured='2026-12-02T06:52'):
    return {'id':f'TEST-{i}', 'date':'2026-11-30', 'heure':'06:00', 'statut':'publie',
            'style':style, 'ref':'TEST-PROPERTY', 'vues':views, 'mesure_le':measured,
            'url':f'https://www.instagram.com/reel/TEST{i}/',
            'partages':0, 'enregistrements':0, 'commentaires':0}

def only_tiktok():
    return [{'id':f'TT-{i}', 'date':'2026-11-30', 'heure':'06:00', 'statut':'publie',
             'style':'autre', 'ref':'TEST-PROPERTY',
             'reseaux':{'tiktok':{'vues':100+i*10,'mesure_le':'2026-12-02T06:52',
                                  'partages':0, 'enregistrements':0, 'commentaires':0}}}
            for i in range(4)]

class MeasurementIntegrity(unittest.TestCase):
    def test_instagram_publication_time_overrides_earlier_creation_time(self):
        v=base(1,10000)
        v['publication_instagram']='2026-12-01T18:30'
        reg, verdict=run(fixed,[v]+[base(i) for i in range(2,6)])
        self.assertEqual(reg['versions'][0]['verdicts']['instagram'],'en_cours')
        self.assertEqual(verdict['seuils']['par_reseau']['instagram']['versions_mures_mesurees'],4)

    def test_instagram_generic_publication_and_specific_precedence(self):
        v=base(1,10000)
        v['publication']='2026-12-01T18:30'
        now=dt.datetime(2026,12,2,6,52)
        self.assertAlmostEqual(fixed.age_observation_h(v,'instagram',now),12+22/60)
        v['publication_instagram']='2026-12-01T20:30:00+00:00'
        self.assertAlmostEqual(fixed.age_observation_h(v,'instagram',now),9+22/60)

    def test_invalid_explicit_publication_never_falls_back_to_creation(self):
        v=base(1,10000)
        for value in ('invalid','2026-12-01',''):
            v['publication_instagram']=value
            self.assertIsNone(fixed.age_observation_h(v,'instagram',dt.datetime(2026,12,2,6,52)))

    def test_each_network_uses_its_own_diffusion_date(self):
        v=base(1,10000)
        v['publication_instagram']='2026-12-03T12:30'
        v['diffusions']={'tiktok':{'date':'2026-11-30','heure':'06:00'},
                         'youtube':{'date':'2026-12-01','heure':'18:30'}}
        v['reseaux']={r:{'vues':100,'mesure_le':'2026-12-02T06:52'} for r in ('tiktok','youtube')}
        now=dt.datetime(2026,12,2,6,52)
        self.assertGreater(fixed.age_observation_h(v,'tiktok',now),48)
        self.assertAlmostEqual(fixed.age_observation_h(v,'youtube',now),12+22/60)
        self.assertIsNone(fixed.age_observation_h(v,'instagram',now))
        v['diffusions']['tiktok']={'url':'https://example.invalid/video'}
        self.assertIsNone(fixed.age_observation_h(v,'tiktok',now))

    def test_explicit_operational_instructions_and_cap_survive_recalculation(self):
        previous={'consigne_monteur':'Consigne actuelle : 4 essais, aucun duel supplémentaire.',
                  'consigne_codex':'Médias autorisés seulement; garder la voix.',
                  'max_par_jour':4,
                  'interdits':{'pov':{'source':'boss','raison':'Décision existante'}}}
        reg, verdict=run(fixed,[base(i) for i in range(4)],previous)
        for field in ('consigne_monteur','consigne_codex','max_par_jour','interdits'):
            self.assertEqual(verdict[field],previous[field])
        self.assertNotIn('15 Trial Reels',verdict['regles']['quota_du_jour'])
        self.assertIn('CONSIGNE-VIDEO.md',verdict['regles']['quota_du_jour'])

    def test_unavailable_refresh_does_not_erase_or_redate_previous_valid_measure(self):
        v=base(1,120,measured='2026-11-30T07:00')
        v['reseaux']={'tiktok':{'vues':80,'mesure_le':'2026-11-30T07:00'}}
        tsv='TEST-1\t\t\t\t\t\tinstagram\nTEST-1\t\t\t\t\t\ttiktok\n'
        reg, verdict=run(fixed,[v]+[base(i) for i in range(2,6)],tsv=tsv)
        saved=reg['versions'][0]
        self.assertEqual(saved['vues'],120)
        self.assertEqual(saved['mesure_le'],'2026-11-30T07:00')
        self.assertEqual(saved['reseaux']['tiktok']['vues'],80)
        self.assertEqual(saved['reseaux']['tiktok']['mesure_le'],'2026-11-30T07:00')
        self.assertEqual(saved['verdicts']['instagram'],'en_cours')
        self.assertEqual(verdict['qualite_donnees']['mesures_ignorees_sans_vues'],2)

    def test_non_instagram_never_creates_instagram_view(self):
        reg, verdict = run(fixed, only_tiktok(), twice=True)
        self.assertEqual(verdict['seuils']['par_reseau']['instagram']['versions_mesurees'],0)
        self.assertIsNone(verdict['seuils']['mediane_vues'])
        self.assertTrue(all('vues' not in v for v in reg['versions']))

    def test_preexisting_synthetic_zero_is_not_a_measure(self):
        versions=only_tiktok()
        for v in versions: v['vues']=0
        reg, verdict=run(fixed,versions)
        self.assertEqual(verdict['seuils']['par_reseau']['instagram']['versions_mesurees'],0)
        self.assertEqual(verdict['qualite_donnees']['instagram_sans_preuve_exclus'],4)

    def test_immature_cannot_win_from_views_or_reactions(self):
        self.assertEqual(fixed.verdict_reseau(10000,1,100,'instagram',10),'en_cours')

    def test_age_is_age_at_observation_not_age_now(self):
        v=base(1,10000,measured='2026-11-30T07:00')
        reg, verdict=run(fixed,[v]+[base(i) for i in range(2,6)])
        self.assertEqual(reg['versions'][0]['verdicts']['instagram'],'en_cours')

    def test_absent_views_are_not_zero(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'input.tsv';p.write_text('TR-X\t\t\t\t\t\tinstagram\n')
            m=fixed.lire_mesures(p)['instagram']['TR-X']
            self.assertIsNone(m['vues']);self.assertIsNone(m['commentaires'])

    def test_real_zero_remains_zero(self):
        v=base(1,0)
        self.assertEqual(fixed.mesure_verifiee(v,'instagram')['vues'],0)

    def test_existing_valid_threshold_formula_is_unchanged(self):
        reg, verdict=run(fixed,[base(i,v) for i,v in enumerate([50,100,200,1000])])
        self.assertEqual(verdict['seuils']['mediane_vues'],150)
        self.assertEqual(verdict['seuils']['gagnant_des'],450)
        self.assertEqual(verdict['seuils']['perdant_sous'],75)
        self.assertEqual(reg['versions'][-1]['verdicts']['instagram'],'gagnant')

    def test_too_few_measurements_withholds_performance_verdict(self):
        reg, verdict=run(fixed,[base(1,10000)])
        self.assertIsNone(verdict['seuils']['mediane_vues'])
        self.assertEqual(reg['versions'][0]['verdicts']['instagram'],'donnees_insuffisantes')

    def test_fake_saves_are_not_strong_tiktok_or_youtube_reactions(self):
        m={'enregistrements':10,'commentaires':1,'partages':0}
        self.assertEqual(fixed.reactions_fortes(m,'tiktok'),1)
        self.assertEqual(fixed.reactions_fortes(m,'youtube'),1)
        self.assertEqual(fixed.reactions_fortes(m,'instagram'),11)

    def test_unknown_leads_do_not_pause_property(self):
        reg, verdict=run(fixed,[base(i) for i in range(4)])
        self.assertIsNone(verdict['biens']['TEST-PROPERTY']['messages_prives'])
        self.assertNotIn('TEST-PROPERTY',verdict['biens_en_pause'])

    def test_existing_manual_ban_and_cap_preserved(self):
        previous={'interdits':{'pov':{'source':'boss','raison':'existing policy'}},'max_par_jour':4}
        reg, verdict=run(fixed,[base(i) for i in range(4)],previous)
        self.assertIn('pov',verdict['interdits'])
        self.assertEqual(verdict['max_par_jour'],4)

    def test_empty_input_and_null_thresholds_serialize_and_print(self):
        reg, verdict=run(fixed,[])
        self.assertEqual(reg['versions'],[])
        self.assertIsNone(verdict['seuils']['mediane_vues'])
        self.assertIsNone(verdict['seuils']['gagnant_des'])
        self.assertIsNone(verdict['seuils']['perdant_sous'])
        self.assertEqual(verdict['seuils']['versions_jugees'],0)
        for row in verdict['seuils']['par_reseau'].values():
            self.assertFalse(row['baseline_valide'])
            self.assertIsNone(row['mediane_vues'])

if __name__=='__main__':
    unittest.main(verbosity=2)

