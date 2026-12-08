import contextlib
import importlib.util
import io
import json
from pathlib import Path
import socket
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import urllib.error

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / 'skills/api-recon/scripts'

def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

harvest = module('harvest', SCRIPTS / 'harvest_static.py')
prepare = module('prepare', ROOT / 'scripts/nandutest_prepare_recon.py')

class ReliabilityTests(unittest.TestCase):
    def run_harvest(self, responses):
        with tempfile.TemporaryDirectory() as d:
            with patch.object(harvest.sys, 'argv', ['harvest', 'https://example.test', d]), patch.object(harvest, 'fetch', side_effect=responses), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                rc = harvest.main()
            return rc, json.loads((Path(d) / 'harvest_status.json').read_text())

    def test_dns_error_is_visible(self):
        with patch.object(harvest.urllib.request, 'urlopen', side_effect=urllib.error.URLError(socket.gaierror(-2, 'no host'))), contextlib.redirect_stderr(io.StringIO()) as log:
            self.assertEqual(harvest.fetch('https://example.test'), ('', 0))
            self.assertIn('category=dns', log.getvalue())

    def test_entry_failures_are_not_success(self):
        for response in [('', 0), ('', 200), ('denied', 403), ('error', 500)]:
            with self.subTest(response=response):
                rc, status = self.run_harvest([response])
                self.assertEqual(rc, 2)
                self.assertEqual(status['state'], 'inconclusive')
                self.assertNotIn('api_endpoints', status)

    def test_legitimate_empty_static_surface(self):
        rc, status = self.run_harvest([('<html>Welcome</html>', 200)])
        self.assertIsNone(rc)
        self.assertEqual(status['state'], 'completed')
        self.assertEqual(status['dynamic_coverage'], 'not_evaluated')

    def test_missing_referenced_script_is_partial(self):
        rc, status = self.run_harvest([('<script src="/app.js"></script>', 200), ('', 403)])
        self.assertEqual(rc, 2)
        self.assertEqual(status['missing_scripts'], 1)

    def test_successful_script_is_parsed(self):
        rc, status = self.run_harvest([('<script src="/app.js"></script>', 200), (b'fetch("/api/users")', 200)])
        self.assertIsNone(rc)
        self.assertEqual(status['api_endpoints'], 1)

    def test_readonly_templates_become_editable_without_source_changes(self):
        with tempfile.TemporaryDirectory() as d:
            src, dst = Path(d) / 'source', Path(d) / 'dest'
            src.mkdir()
            for name in prepare.TEMPLATES:
                (src / name).write_text('original')
                (src / name).chmod(0o444)
            prepare.prepare(src, dst)
            target = dst / 'harvest_static.py'
            self.assertEqual(target.stat().st_mode & 0o777, 0o600)
            target.write_text('edited')
            target.chmod(0o444)
            prepare.prepare(src, dst)
            self.assertEqual(target.read_text(), 'edited')
            self.assertTrue(target.stat().st_mode & 0o200)
            self.assertEqual((src / 'harvest_static.py').stat().st_mode & 0o777, 0o444)

    def test_symlink_template_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            src, dst = Path(d) / 'source', Path(d) / 'dest'
            src.mkdir(); dst.mkdir()
            (dst / prepare.TEMPLATES[0]).symlink_to('/etc/passwd')
            with self.assertRaises(ValueError):
                prepare.prepare(src, dst)

    def test_config_validation_requires_no_browser_or_dependencies(self):
        for content, rc in [('{}', 2), ('{broken', 2), ('{"url":"https://example.test"}', 2), ('{"baseUrl":"file:///etc/passwd"}', 2), ('{"baseUrl":"https://example.test","routes":{}}', 2), ('{"baseUrl":"https://example.test"}', 0)]:
            with self.subTest(content=content), tempfile.TemporaryDirectory() as d:
                cfg = Path(d) / 'config.json'; cfg.write_text(content)
                result = subprocess.run(['node', str(SCRIPTS / 'runtime_harvest.js'), '--validate-config', str(cfg)], capture_output=True, text=True)
                self.assertEqual(result.returncode, rc, result.stderr)

if __name__ == '__main__':
    unittest.main()
