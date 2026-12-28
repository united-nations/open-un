"""Earmarked ODA through the UN: controls against the OECD's own totals."""
import gzip
import importlib.util
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
spec = importlib.util.spec_from_file_location("oda", ROOT / "python/36-export_oda.py")
oda = importlib.util.module_from_spec(spec)
spec.loader.exec_module(oda)

HEADER = "DONOR,RECIPIENT,SECTOR,TIME_PERIOD,OBS_VALUE\n"
GOOD = """DAC,DPGC,1000,2024,10
DEU,DPGC,1000,2024,10
DEU,KEN,1000,2024,6
DEU,DPGC_X,1000,2024,1
DEU,DPGC,12220,2024,10
"""


class OdaTests(unittest.TestCase):
    def test_regional_is_the_rest_of_the_published_total(self):
        donor = oda.build_year(2024, HEADER + GOOD)["Germany"]
        self.assertEqual(donor["countries"], [["KEN", 6_000_000]])
        self.assertEqual((donor["regional"], donor["unspecified"], donor["total"]), (3_000_000, 1_000_000, 10_000_000))
        self.assertEqual(donor["sectors"], [["health", 10_000_000]])

    def test_mismatches_stop_the_import(self):
        for change, message in (
            (("DEU,DPGC,12220,2024,10", "DEU,DPGC,12220,2024,9"), "purposes"),
            (("DEU,KEN,1000,2024,6", "DEU,KEN,1000,2024,16"), "exceed"),
            (("DEU,KEN", "DEU,QQQ"), "without a reviewed UN name"),
        ):
            with self.assertRaisesRegex(ValueError, message):
                oda.build_year(2024, HEADER + GOOD.replace(*change))

    def test_every_exported_donor_has_a_contributor_panel(self):
        for year in oda.YEARS:
            data = json.loads((oda.OUT / f"oda-earmarked-{year}.json").read_text())
            source = oda.build_year(year, gzip.decompress((ROOT / f"data/oda/earmarked-un-{year}.csv.gz").read_bytes()).decode())
            self.assertEqual({n: d["total"] for n, d in data["donors"].items()}, {n: d["total"] for n, d in source.items()})
            contributors = json.loads((oda.OUT / f"donors-{year}.json").read_text())
            self.assertLessEqual(set(data["donors"]), set(contributors))
            for name, donor in data["donors"].items():
                places = sum(amount for _, amount in donor["countries"]) + donor["regional"] + donor["unspecified"]
                self.assertAlmostEqual(places, donor["total"], delta=len(donor["countries"]) + 3, msg=f"{year} {name}")


if __name__ == "__main__":
    unittest.main()
