import json
import unittest
from offline_report_summary import summarize, MAX_BYTES

class OfflineReportTests(unittest.TestCase):
    def test_sarif(self):
        raw = json.dumps({"version": "2.1.0", "runs": [{"results": [
            {"level": "warning"}, {"level": "error"}, {"level": "other"}]}]}).encode()
        s = summarize(raw)
        self.assertEqual(s["by_severity"], {"high": 1, "medium": 1, "unknown": 1})
        self.assertEqual(s["verification"], "imported_unverified")
        self.assertEqual(s["records"], 3)

    def test_error_is_not_a_vulnerability(self):
        raw = json.dumps({"findings": [
            {"severity": "high"}, {"evidence": "ENOENT: open config.json"}]}).encode()
        s = summarize(raw)
        self.assertEqual(s["findings"], 1)
        self.assertEqual(s["operational_errors"], {"CONFIG_NOT_FOUND": 1})

    def test_bad_input(self):
        for raw in (b"{}", b'{"findings":null}', b'{"findings":[1]}', b"not-json", b"x" * (MAX_BYTES + 1)):
            with self.assertRaises(ValueError):
                summarize(raw)

if __name__ == "__main__":
    unittest.main()
