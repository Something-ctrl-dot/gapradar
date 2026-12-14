#!/usr/bin/env python3
"""Run against the supplied synthetic CSV; all progress uses temporary storage."""
import contextlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('research_label', Path(__file__).with_name('research-label.py'))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
FIXTURE = Path(sys.argv.pop(1))

class ResearchLabelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.digest, cls.items = mod.cohort(FIXTURE)

    def test_same_cohort_as_analytics(self):
        metrics = mod.analytics.analyze(FIXTURE)['metrics']
        self.assertEqual(len(self.items), 63)
        self.assertEqual(len({i['id'] for i in self.items}), 63)
        self.assertEqual(sum(i['kind']=='experience' for i in self.items), metrics['experience_texts_pending_manual_labelling'])
        self.assertEqual(sum(i['kind']=='improvement' for i in self.items), metrics['improvement_texts_pending_manual_labelling'])

    def test_provenance_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/'invalid.csv'
            p.write_bytes(FIXTURE.read_bytes().replace(b'SYNTHETIC_TEST_DATA',b'PRIMARY_RESEARCH'))
            with self.assertRaises(ValueError): mod.cohort(p)

    def test_empty_aggregate(self):
        out = mod.aggregate(self.items,{})
        self.assertEqual(out['pending_answers'],63)
        self.assertIsNone(out['groups']['experience']['distributions']['theme']['categories'][0]['percent'])

    def test_resume_and_export(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d)/'progress.json'
            labels = {}
            with patch('builtins.input', side_effect=['1','1','1','q']), contextlib.redirect_stdout(io.StringIO()):
                mod.label_items(self.items, labels, path, self.digest)
            self.assertEqual(len(labels),1)
            resumed = mod.load_state(path,self.digest,self.items)
            self.assertEqual(resumed,labels)
            with patch('builtins.input', side_effect=['2','2','2','q']), contextlib.redirect_stdout(io.StringIO()):
                mod.label_items(self.items,resumed,path,self.digest)
            self.assertEqual(len(resumed),2)
            report=mod.aggregate(self.items,resumed)
            self.assertEqual(report['labelled_answers'],2)
            self.assertEqual(report['pending_answers'],61)
            self.assertEqual(sum(g['labelled_answers'] for g in report['groups'].values()),2)
            for group in report['groups'].values():
                for dist in group['distributions'].values():
                    self.assertEqual(sum(c['count'] for c in dist['categories']), group['labelled_answers'])
            encoded=json.dumps(report,ensure_ascii=False)
            self.assertNotIn(self.digest,encoded)
            self.assertFalse(any(i['text'] in encoded for i in self.items if len(i['text'])>10))

    def test_skip_does_not_save_partial(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'progress.json'; labels={}
            with patch('builtins.input',side_effect=['1','s','q']),contextlib.redirect_stdout(io.StringIO()):
                mod.label_items(self.items,labels,path,self.digest)
            self.assertFalse(path.exists()); self.assertEqual(labels,{})

    def test_edit(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'progress.json'; labels={}
            for choices in (['1','1','1'],['2','2','2']):
                with patch('builtins.input',side_effect=choices),contextlib.redirect_stdout(io.StringIO()):
                    mod.label_items(self.items,labels,path,self.digest,edit=1)
            self.assertEqual(len(labels),1)
            self.assertEqual(labels[self.items[0]['id']]['sentiment'],'Negative')

    def test_progress_integrity(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'progress.json'
            mod.save_state(p,'wrong',{})
            with self.assertRaises(ValueError): mod.load_state(p,self.digest,self.items)
            mod.save_state(p,self.digest,{'unknown':{'sentiment':'Positive','theme':'Price','unmet_need':'Yes'}})
            with self.assertRaises(ValueError): mod.load_state(p,self.digest,self.items)
            mod.save_state(p,self.digest,{self.items[0]['id']:{'sentiment':'bad','theme':'Price','unmet_need':'Yes'}})
            with self.assertRaises(ValueError): mod.load_state(p,self.digest,self.items)

if __name__=='__main__': unittest.main()
