import copy
import json
import unittest
from pathlib import Path

from gate import Invalid, inspect

BASE = json.loads((Path(__file__).resolve().parents[1] / "examples/public-case.json").read_text())


class GateTests(unittest.TestCase):
    def setUp(self):
        self.p = copy.deepcopy(BASE)

    def test_ready_for_owner(self):
        self.assertEqual(inspect(self.p), [])

    def test_cutoff(self):
        self.p["evidence"][0]["published_at"] = "2025-02-01T04:00:00Z"
        self.assertIn("FUTURE_EVIDENCE", inspect(self.p))

    def test_missing_review(self):
        self.p["council"].pop()
        self.assertIn("INCOMPLETE_PANEL", inspect(self.p))

    def test_self_approval(self):
        self.p["chair"]["session"] = self.p["work"]["trader"]["session"]
        self.assertIn("REVIEW_NOT_INDEPENDENT", inspect(self.p))

    def test_minority_blocks(self):
        self.p["council"][2]["unresolved"] = True
        self.assertIn("MATERIAL_OBJECTION", inspect(self.p))

    def test_missing_ref(self):
        self.p["work"]["bull"]["refs"] = ["missing"]
        self.assertIn("UNSUPPORTED_CLAIM", inspect(self.p))

    def test_policy(self):
        for status in ("unknown", "block"):
            self.p["local_risk"] = status
            self.assertTrue(inspect(self.p))

    def test_unexpected_data(self):
        self.p["private_ledger"] = {}
        with self.assertRaises(Invalid):
            inspect(self.p)

    def test_run_recorded(self):
        for key in ("run_id", "harness_version"):
            p = copy.deepcopy(BASE)
            p[key] = ""
            with self.assertRaises(Invalid):
                inspect(p)

    def test_point_in_time_fields(self):
        del self.p["evidence"][0]["revision_id"]
        with self.assertRaises(Invalid):
            inspect(self.p)

    def test_model_recorded(self):
        del self.p["work"]["fundamental"]["model"]
        with self.assertRaises(Invalid):
            inspect(self.p)

    def test_model_names_vendor(self):
        self.p["council"][0]["model"] = "codex"
        with self.assertRaises(Invalid):
            inspect(self.p)

    def test_single_vendor_council(self):
        for row in self.p["council"]:
            row["model"] = "anthropic/demo"
        self.assertIn("SINGLE_VENDOR_COUNCIL", inspect(self.p))
