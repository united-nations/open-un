"""IATI activities: amounts, tidied text and what is withheld."""
import importlib.util
import json
from pathlib import Path
import sys
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
spec = importlib.util.spec_from_file_location("iati", ROOT / "python/35-export_iati.py")
iati = importlib.util.module_from_spec(spec)
sys.modules["iati"] = iati
spec.loader.exec_module(iati)


def activity(transactions, ref="XM-DAC-41122", countries=("KE",), attributes=""):
    body = "".join(
        f'<transaction><transaction-type code="{kind}"/><transaction-date iso-date="{date}"/>'
        f'<value currency="{currency}">{value}</value></transaction>'
        for kind, date, value, currency in transactions
    )
    places = "".join(f'<recipient-country code="{code}"/>' for code in countries)
    return ET.fromstring(
        f'<iati-activity {attributes}><iati-identifier>X-1</iati-identifier><reporting-org ref="{ref}"/>'
        f"<title><narrative>HEALTH</narrative></title>{places}{body}</iati-activity>"
    )


class AmountTests(unittest.TestCase):
    def test_reversals_net_within_the_year_and_disbursements_follow_the_rule(self):
        rows = [("4", "2024-09-30", "100", "USD"), ("4", "2024-10-31", "-40", "USD"), ("3", "2024-05-01", "500", "USD")]
        self.assertEqual(iati.read_activity(activity(rows), "unicef")["amounts"], {2024: 60})
        self.assertEqual(iati.read_activity(activity(rows, ref="XM-DAC-928"), "who")["amounts"], {2024: 560})

    def test_unclear_amounts_stop_the_import(self):
        with self.assertRaisesRegex(ValueError, "conversion rule"):
            iati.read_activity(activity([("4", "2025-01-01", "1", "EUR")]), "unicef")
        with self.assertRaisesRegex(ValueError, "not reviewed"):
            iati.read_activity(activity([("4", "2025-01-01", "600000000", "USD")]), "unicef")
        with self.assertRaisesRegex(ValueError, "several countries"):
            iati.read_activity(activity([("4", "2025-01-01", "5", "USD")], countries=("KE", "UG")), "unicef")

    def test_other_reporters_levels_and_years_are_left_out(self):
        row = [("4", "2025-01-01", "5", "USD")]
        self.assertIsNone(iati.read_activity(activity(row, ref="OTHER"), "unicef"))
        self.assertIsNone(iati.read_activity(activity(row, ref="XM-DAC-41114", attributes='hierarchy="1"'), "undp"))
        self.assertIsNone(iati.read_activity(activity([("4", "2026-01-01", "5", "USD")]), "unicef"))


class TextTests(unittest.TestCase):
    def test_titles(self):
        title = iati.readable_title
        self.assertEqual(title("OUTPUT 1.2: WASH IN SOUTH SUDAN", "unicef"), "WASH in South Sudan")
        self.assertEqual(title("2015 - 2018 PLAN", "unicef"), "2015 - 2018 plan")
        self.assertEqual(title("PMU", "unicef"), "PMU")
        self.assertEqual(title("1.1 lifesaving assistance", "wfp"), "Lifesaving assistance")
        self.assertEqual(title("RÃ©silience", "undp"), "Résilience")

    def test_people_are_not_published(self):
        self.assertTrue(iati.PERSONAL.search("P4 Secondment from the Ministry"))
        self.assertTrue(iati.PERSONAL.search("Support by Dr. Example"))
        self.assertEqual(iati.readable_description("Example Person - JPO 2023", "unicef"), "")
        for name in ("Example Person", "Ana Maria de la Example", "Jane For Example"):
            self.assertEqual(iati.readable_funders([name], "undp"), ["Other donors"], name)
        self.assertEqual(iati.readable_funders(["Children&amp;apos;s Fund"], "undp"), ["Children's Fund"])
        for text in ("MR JOHN EXAMPLE", "Ms.Example", "Sr. Example", "JPO - Example", "Junior Professional Officer Example", "Salary of staff member Example"):
            self.assertTrue(iati.PERSONAL.search(text), text)
        self.assertFalse(iati.PERSONAL.search("Crisis in eastern DR Congo"))
        self.assertFalse(iati.PERSONAL.search("UNHCR Junior Professional Officers Scheme (2024)"))
        self.assertEqual(iati.readable_funders(["SIDA - Sweden", "SAUDI ARABIA"], "undp"), ["SIDA - Sweden", "Saudi Arabia"])

    def test_support_costs(self):
        for title in ("Programme Support and Administration", "Operations", "Direct support costs", "UNHCR Regional Bureau for Europe (2025)"):
            self.assertTrue(iati.SUPPORT.search(title), title)
        for title in ("UNHCR operation in Kenya (2025)", "Health", "Countries operationally ready to assess risks"):
            self.assertFalse(iati.SUPPORT.search(title), title)

    def test_links_lead_to_the_activity_year(self):
        links = ["https://open.unicef.org/country-info/1?year=2026", "https://open.unicef.org/country-info/1?year=2025"]
        self.assertEqual(iati.own_page(links, "unicef", {2024: 1, 2025: 1}), links[1])
        guidance = "https://www.unhcr.org/media/refugee-coordination-guidance"
        report = "https://www.unhcr.org/media/kenya-annual-results-report-2024"
        self.assertEqual(iati.own_page([guidance, report], "unhcr", {2024: 1}), report)
        self.assertIsNone(iati.own_page([guidance], "unhcr", {2024: 1}))


class ExportTests(unittest.TestCase):
    def test_every_listed_activity_has_its_details(self):
        details = {}
        for path in iati.DETAILS.glob("*.json"):
            for key, value in json.loads(path.read_text()).items():
                self.assertEqual(iati.shard(key), int(path.stem))
                details[key] = value
        listed = set()
        for year in iati.YEARS:
            for key, title, _, country, _, amount, _, _ in json.loads((iati.OUT / f"iati-activities-{year}.json").read_text())["activities"]:
                self.assertEqual(details[key]["amounts"][str(year)], amount)
                self.assertEqual((details[key]["title"], details[key].get("country", "")), (title, country))
                listed.add(key)
        self.assertEqual(listed, set(details))

    def test_country_checks_hold(self):
        # Recomputed from the exported rows, so that a new CEB release is noticed.
        exceptions = iati.CONFIG["reviewedCountryExceptions"]
        for year in iati.YEARS:
            data = json.loads((iati.OUT / f"iati-activities-{year}.json").read_text())
            ceb = json.loads((iati.OUT / f"country-expenses-{year}.json").read_text())
            for rule in iati.PUBLISHERS.values():
                name = rule["organization"]
                left_out = exceptions.get(name, {}).get(str(year), {}).get("countries", [])
                control = {c["iso3"]: c["entities"][name] for c in ceb if c["entities"].get(name) and c["iso3"] not in left_out}
                shown = iati.Counter()
                for _, _, index, country, _, amount, _, _ in data["activities"]:
                    if data["organizations"][index]["name"] == name:
                        shown[country] += amount
                error = sum(abs(shown[c] - amount) for c, amount in control.items()) / sum(control.values())
                self.assertLessEqual(error, rule["countryTolerance"], f"{name} {year}")
        tolerance = {rule["organization"]: rule["countryTolerance"] for rule in iati.PUBLISHERS.values()}
        for row in json.loads((iati.DATA / "validation.json").read_text())["countryChecks"]:
            self.assertLessEqual(row["countryDifference"], tolerance[row["organization"]])
            self.assertLessEqual(row["otherCountries"], iati.OTHER_COUNTRIES_LIMIT)


if __name__ == "__main__":
    unittest.main()
