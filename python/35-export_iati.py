"""Export activities that UN organizations publish in the IATI Standard.

Run with --fetch to download the reviewed publishers' files from the IATI Bulk
Data Service (no key), or without it to replay the cached files in
data/iati/raw (ignored in git; hashes are in source-manifest.json).

Rules for each publisher are in data/iati/publishers.json and explained in
docs/methodology/iati.md. IATI amounts never enter CEB or other totals.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from datetime import datetime, timezone
import gzip
import hashlib
import html
import io
import json
from pathlib import Path
import re
import shutil
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

import pycountry

from dac_sectors import sector_group, sector_labels
from utils import UN_COUNTRY_NAMES_BY_ISO3, un_country_name

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/iati"
RAW = DATA / "raw"
OUT = ROOT / "public/data"
DETAILS = OUT / "iati-activities"
INDEX_URL = "https://bulk-data.iatistandard.org/datasets-full"
SECTOR_URL = "https://codelists.codeforiati.org/api/json/en/Sector.json"
CONFIG = json.loads((DATA / "publishers.json").read_text())
PUBLISHERS = CONFIG["publishers"]
# Complete calendar years that every listed publisher reports.
YEARS = (2024, 2025)
SHARDS = 256  # src/lib/iatiActivities.ts uses the same number
LARGE_POSTING = 500_000_000
GAP_MINIMUM = 5_000_000  # USD in CEB
OTHER_COUNTRIES_LIMIT = 0.05
GAP_SHARE = 0.25  # IATI below this share of CEB counts as a gap
DESCRIPTION_LIMIT = 700
FUNDER_LIMIT = 12
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"

# ---- Reading ---------------------------------------------------------------


def narrative(element: ET.Element | None) -> str:
    """English text if the publisher gives it, otherwise the first language."""
    if element is None:
        return ""
    first = ""
    for item in element.findall("narrative"):
        text = " ".join((item.text or "").split())
        if text and (item.get(XML_LANG) or "").lower().startswith("en"):
            return text
        first = first or text
    return first


def number(text: str | None) -> float:
    return float((text or "0").replace(",", "").strip() or 0)


def read_activity(node: ET.Element, publisher: str) -> dict | None:
    """One activity with its net amounts in YEARS, or None when it has none."""
    rule = PUBLISHERS[publisher]
    reporter = node.find("reporting-org")
    if reporter is None or reporter.get("ref") != rule["ref"]:
        return None
    if "hierarchy" in rule and node.get("hierarchy") != rule["hierarchy"]:
        return None
    identifier = (node.findtext("iati-identifier") or "").strip()
    amounts: dict[int, float] = defaultdict(float)
    funders: Counter[str] = Counter()
    for transaction in node.findall("transaction"):
        kind = transaction.find("transaction-type").get("code")
        value = transaction.find("value")
        if kind in ("1", "11"):
            name = narrative(transaction.find("provider-org"))
            if name:
                funders[name] += 1
        if kind not in rule["transactionTypes"]:
            continue
        date = transaction.find("transaction-date").get("iso-date")
        year = int(date[:4])
        if year not in YEARS:
            continue
        currency = value.get("currency") or node.get("default-currency")
        if currency != "USD":
            raise ValueError(f"{identifier}: {currency} posting; add a conversion rule first")
        if transaction.find("recipient-country") is not None:
            raise ValueError(f"{identifier}: country on a transaction; add an allocation rule first")
        amount = number(value.text)
        if abs(amount) >= LARGE_POSTING and identifier not in CONFIG["reviewedLargePostings"]:
            raise ValueError(f"{identifier}: posting of {amount:,.0f} on {date} is not reviewed")
        amounts[year] += amount
    amounts = {year: round(value) for year, value in amounts.items() if round(value)}
    if not amounts:
        return None
    countries = {c.get("code") for c in node.findall("recipient-country")}
    if len(countries) > 1:
        raise ValueError(f"{identifier}: several countries; add an allocation rule first")
    for organization in node.findall("participating-org"):
        if organization.get("role") == "1" and narrative(organization):
            funders[narrative(organization)] += 1
    sectors: dict[str, float] = defaultdict(float)
    purposes = [s for s in node.findall("sector") if s.get("vocabulary") in (None, "1")]
    for sector in purposes:
        share = number(sector.get("percentage")) if sector.get("percentage") else 100 / len(purposes)
        if share > 0:
            sectors[sector.get("code")] += share
    goals = {tag.get("code").split(".")[0] for tag in node.findall("tag") if tag.get("vocabulary") in ("2", "3")}
    goals |= {s.get("code").split(".")[0] for s in node.findall("sector") if s.get("vocabulary") in ("7", "8")}
    descriptions = [narrative(item) for item in node.findall("description")]
    status = node.find("activity-status")
    return {
        "id": identifier,
        "publisher": publisher,
        "title": narrative(node.find("title")),
        "description": max(descriptions, key=len, default=""),
        "country": next(iter(countries), None),
        "amounts": amounts,
        "sectors": dict(sectors),
        "sdgs": sorted(int(goal) for goal in goals if goal.isdigit() and 1 <= int(goal) <= 17),
        "funders": [name for name, _ in funders.most_common()],
        "status": status.get("code") if status is not None else None,
        "dates": {d.get("type"): (d.get("iso-date") or "")[:10] for d in node.findall("activity-date")},
        "links": [d.get("url") for d in node.findall("document-link") if d.get("url")],
    }


def read_file(path: Path) -> tuple[list[dict], list[str]]:
    """Activities with amounts, and every identifier for the duplicate check."""
    publisher = path.parent.name
    activities, identifiers = [], []
    with gzip.open(path) as stream:
        for _, node in ET.iterparse(stream):
            if node.tag != "iati-activity":
                continue
            activity = read_activity(node, publisher)
            if activity:
                activities.append(activity)
                identifiers.append(activity["id"])
            node.clear()
    return activities, identifiers


# ---- Presentation ----------------------------------------------------------

KEEP_CAPITALS = set(
    "WASH HIV AIDS UN UNICEF UNDP FAO WHO WFP UNHCR EU GBV SBC ECD MHPSS PSEA IPC EPI PMTCT EMTCT MNH "
    "MNCH MNCAH RMNCAH PHC ICT DRR NGO CSO TB SDG SDGS COVID CRC CRPD CRVS EMIS HMIS DHIS HACT IDP IDPS MICS "
    "OOSC SAM MAM IYCF HPV AMR CBO CP CPIMS AAP PME MRM II III IV VI USA UK ASEAN SADC ECOWAS GAVI C4D T4D".split()
)
ABBREVIATIONS = {"NUT": "Nutrition", "EDU": "Education", "MALNUTR": "Malnutrition"}
_COUNTRY_WORDS = {
    word.upper(): word
    for name in UN_COUNTRY_NAMES_BY_ISO3.values()
    for word in re.findall(r"[^\W\d_]{4,}", name)
    if word[0].isupper() and word.lower() not in {"republic", "democratic", "united", "state", "states", "islands", "people", "federation", "kingdom", "plurinational", "bolivarian", "islamic", "arab", "northern", "south", "central", "territory"}
}
_FULL_NAMES = {name.lower(): name for name in UN_COUNTRY_NAMES_BY_ISO3.values()}
_COUNTRY_NAMES = re.compile(r"\b(?:" + "|".join(map(re.escape, sorted(_FULL_NAMES, key=len, reverse=True))) + r")\b", re.I)
# Titles that carry money for running an office or a programme, not an activity.
SUPPORT = re.compile(
    r"non activity specific|direct support cost|apoyo directo|appui directs?|programme support and admin|staff (cost|salar)|"
    r"^(governance and systems|human resources?( management)?|programme (coordination|support)( \d+.*)?|technical support|"
    r"financial (and administrative management|resources and stewardship)|special purpose outcome: other|"
    r"operations|ops support|.*\b(operations|operational|ops) support.*|technical (staff )?costs?|technical support-operations|"
    r"program(me)? support operations|efficient and effective field offices management|.*\bbureau management plan|"
    r"unhcr .*(country operational technical support|regional bureau).*|programme planning and monitoring|organizational effectiveness|"
    r"project management|management (and|&) operations?.*)\.?$|^jpo\b|portfolio oversight account|"
    r"account for administrative facility|unhcr headquarters|safe and secure environment, with efficient infrastructure|"
    r"sound financial practices and oversight|effective and efficient management and development of human resources|"
    r"effective, innovative and secure digital platforms|the secretariat operates in an accountable",
    re.I,
)
# A post or a named person in a title. The activity is counted, never shown.
PERSONAL = re.compile(
    r"(?i:\bsecond(?:ment|ed|ee)\b|\bstaff member\b|\bjunior professional officer\b)|\bJPO\s*[-–:]|"
    r"\b(?:Mr|Mrs|Ms|Mme|Dr|Prof|Sr|Sra|MR|MRS|MS|MME|DR|PROF|SR|SRA)\b\.?\s*(?!Congo|CONGO)[A-Z]|\b[PD]-?[1-5]\b.*\bOfficer\b|\bOfficer\b.*\b[PD]-?[1-5]\b"
)


def repaired(text: str) -> str:
    """Undo UTF-8 text that the publisher read as Windows-1252 ("vulnÃ©rable")."""
    if not re.search(r"Ã|â€", text):
        return text
    try:
        return text.encode("cp1252").decode("utf-8")
    except UnicodeError:
        return text


def sentence_case(title: str) -> str:
    """Sentence case for titles in capitals; keep acronyms and country names."""
    letters = [c for c in title if c.isalpha()]
    if not letters or sum(c.isupper() for c in letters) / len(letters) < 0.7:
        return title

    def word(match: re.Match[str]) -> str:
        text = match.group()
        before, after = title[:match.start()][-1:], title[match.end():][:1]
        # A short code stays when it stands alone, in brackets or beside a slash.
        if len(text) <= 5 and (text == title.strip() or before == "(" and after == ")"):
            return text
        if len(text) <= 3 and "/" in (before, after):
            return text
        if text in ABBREVIATIONS:
            return ABBREVIATIONS[text].lower()
        if text in KEEP_CAPITALS:
            return text
        return _COUNTRY_WORDS.get(text, text.lower())

    return _COUNTRY_NAMES.sub(lambda m: _FULL_NAMES[m.group().lower()], re.sub(r"[^\W_]+", word, title))


def readable_title(title: str, publisher: str) -> str:
    text = title.strip()
    if publisher == "wfp" and re.fullmatch(r"non activity specific", text, re.I):
        return "Direct support costs"
    if publisher in ("wfp", "unicef"):
        # Internal numbering: "OUTPUT 1.2:", "1.2 ", "01 ".
        text = re.sub(r"^(?:(?:OUTPUT|OUTCOME|OP|OC)\s*)?(?!(?:19|20)\d\d\b)\d+(?:\.\d+)*\s*[:.)-]*\s+", "", text, flags=re.I) or text
        text = text.replace("_", " ")
    text = sentence_case(repaired(" ".join(text.split()))) or "Untitled activity"
    return text[:1].upper() + text[1:]


def readable_description(text: str, publisher: str) -> str:
    if publisher == "unicef":
        text = re.sub(r"^\d{3}/\d{3}\s+", "", text)
        if text.strip().lower() in {"new element", "staff costs", ""}:
            return ""
    # Descriptions can name a member of staff; those are left out.
    if PERSONAL.search(text) or re.search(r"\bJPO\b", text):
        return ""
    text = repaired(" ".join(text.split()))
    if len(text) <= DESCRIPTION_LIMIT:
        return text
    return text[:DESCRIPTION_LIMIT].rsplit(" ", 1)[0].rstrip(",;:") + " …"


INSTITUTION = re.compile(
    r"\b(?:fund|foundation|ministry|government|agency|bank|union|commission|committee|council|office|department|"
    r"organi[sz]ation|association|programme|program|institute|university|trust|company|corporation|centre|center|"
    r"group|limited|ltd|inc|gmbh|partnership|alliance|facility|cooperation|donors?|resources|society|secretariat|"
    r"international|global|national|united|nations|republic|kingdom|unicef|undp|unhcr|who|wfp|fao|un|usa|uk|gef|gavi|mptfo?|"
    r"go[vb]\w*|min\w*|dep\w*|inst\w*|univ\w*|fed\w*|sec\w*|serv\w*|agen\w*|assoc\w*|asoc\w*|admin\w*|autor\w*|authority|"
    r"banco|banque|bbva|empres\w*|fund[aão]\w*|fond\w*|consejo|conselho|consorcio|camara|cámara|alcald[ií]a|alc|municip\w*|"
    r"prefeitura|tribunal|superintend\w*|corp\w*|coop\w*|compan\w*|gesellschaft|school|college|academy|embassy|"
    r"presidencia|defensor[ií]a|colegio|centro|bureau|directorate|direction|dirección|state|province|city|project|"
    r"community|market|initiative|coalition|network|platform|window|country|mdtfo?|abc|holding|srl|sas|spa|gmbh|"
    r"energy|electric\w*|biotech\w*|technolog\w*|humanitarian|development|desarrollo|health|education)\b|"
    r"\bS\.? ?A\.?(?: ?[A-Z]\.)*(?:$|\W)|\bMDTFO|_",
    re.I,
)
_COUNTRIES_FOLDED = {name.lower() for name in UN_COUNTRY_NAMES_BY_ISO3.values()}
# Names that a reviewer found to be institutions. A name of several words that
# is not here and has no institution word is shown as "Other donors". A person's
# name inside such a name ("Jane Example Trust") is still shown.
REVIEWED_INSTITUTIONS = set(json.loads((DATA / "reviewed-institutions.json").read_text()))


def could_be_person(name: str) -> bool:
    words = re.findall(r"[^\W\d_]+", name)
    return (
        len(words) >= 2
        and not INSTITUTION.search(name)
        and name.lower() not in _COUNTRIES_FOLDED
        and name not in REVIEWED_INSTITUTIONS
    )


OWN_NAMES = {
    "wfp": {"wfp", "world food programme"},
    "unhcr": {"unhcr", "united nations high commissioner for refugees (unhcr)"},
    "unicef": {"unicef", "unicef regular resources", "unicef (for gr allocations only)"},
    "undp": {"undp", "united nations development programme"},
    "who": {"who", "world health organization"},
    "fao": {"fao", "food and agriculture organization (fao)"},
}


def readable_funders(names: list[str], publisher: str) -> list[str]:
    """Institutions only: a name that could be a person becomes "Other donors"."""
    result: list[str] = []
    for name in names:
        # Some publishers escape names twice.
        name = repaired(html.unescape(html.unescape(name))).strip()
        if name.lower() in OWN_NAMES[publisher]:
            label = "The organization itself"
        else:
            label = "Other donors" if could_be_person(name) else sentence_or_name(name)
        if label not in result:
            result.append(label)
    return result


def sentence_or_name(name: str) -> str:
    """Names in capitals become title case; short acronyms stay."""
    if not name.isupper() or len(name) <= 6:
        return name
    small = {"OF", "AND", "FOR", "THE", "TO", "IN", "ON"}
    return " ".join(
        w if re.fullmatch(r"\W*(?:UN\w*|[A-Z]{1,5})\W*", w) and (w.strip("()") in KEEP_CAPITALS or w.startswith("("))
        else w.lower() if i and w in small else w.capitalize()
        for i, w in enumerate(name.split())
    )


def own_page(links: list[str], publisher: str, years: dict[int, int]) -> str | None:
    """The organization's own page about this activity or its country plan."""
    latest = max(years)
    pattern = {
        "undp": r"^https?://open\.undp\.org/projects/",
        "unicef": r"^https?://open\.unicef\.org/country-info",
        "who": r"^https?://open\.who\.int/",
        "wfp": r"^https?://www\.wfp\.org/operations/",
        # The other documents are the same general guidance for every country.
        "unhcr": rf"^https?://www\.unhcr\.org/media/.*annual-results-report.*{latest}",
    }.get(publisher)
    found = [link for link in links if pattern and re.match(pattern, link)]
    # One page per year where the address has a year: the latest year shown.
    found.sort(key=lambda link: f"year={latest}" not in link)
    return found[0].strip().replace("http://", "https://", 1).replace(" ", "%20") if found else None


def country_iso3(code: str | None) -> str | None:
    if not code:
        return None
    # FAO codes outside ISO 3166: KO is Kosovo (usually XK), GZ is Gaza.
    iso3 = {"XK": "XKX", "KO": "XKX", "GZ": "PSE"}.get(code) or getattr(pycountry.countries.get(alpha_2=code), "alpha_3", None)
    if iso3 not in UN_COUNTRY_NAMES_BY_ISO3:
        raise ValueError(f"IATI country code without a reviewed UN name: {code}")
    return iso3


def shard(identifier: str) -> int:
    """FNV-1a over UTF-8, the same as shardOf() in src/lib/iatiActivities.ts."""
    value = 0x811C9DC5
    for byte in identifier.encode():
        value = ((value ^ byte) * 0x01000193) & 0xFFFFFFFF
    return value % SHARDS


# ---- Fetch, checks, export -------------------------------------------------


def download(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "data-pipeline/1.0"})
    with urllib.request.urlopen(request, timeout=300) as response:
        return response.read()


def fetch() -> None:
    """Download to a staging folder and check it before anything is replaced."""
    staging = DATA / "raw.new"
    shutil.rmtree(staging, ignore_errors=True)
    index = [d for d in json.loads(download(INDEX_URL))["datasets"] if d["reporting_org_short_name"] in PUBLISHERS]
    without_file = [d["short_name"] for d in index if not d["last_known_good_dataset"]["cached_dataset_zip_url"]]
    if set(without_file) - set(CONFIG["reviewedEmptyDatasets"]):
        raise ValueError(f"Datasets without a file: {without_file}")
    datasets = [d for d in index if d["short_name"] not in without_file]
    manifest_file = DATA / "source-manifest.json"
    if manifest_file.exists():
        before = {row["dataset"] for row in json.loads(manifest_file.read_text())["files"]}
        gone = before - {d["short_name"] for d in datasets} - set(CONFIG["reviewedRemovedDatasets"])
        if gone:
            raise ValueError(f"Datasets that disappeared since the last download: {sorted(gone)}")

    def one(dataset: dict) -> dict:
        good = dataset["last_known_good_dataset"]
        folder = staging / dataset["reporting_org_short_name"]
        folder.mkdir(parents=True, exist_ok=True)
        content = download(good["cached_dataset_zip_url"])
        # The service stores its archives without compression.
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            xml = archive.read(next(n for n in archive.namelist() if n.endswith(".xml")))
        packed = gzip.compress(xml, 1, mtime=0)
        (folder / f"{dataset['short_name']}.xml.gz").write_bytes(packed)
        return {
            "publisher": dataset["reporting_org_short_name"], "dataset": dataset["short_name"],
            "url": good["cached_dataset_zip_url"], "sha256": hashlib.sha256(packed).hexdigest(),
            "sourceHash": good["hash"], "downloadedByIati": good["downloaded"], "licence": dataset["licence_id"],
        }

    with ThreadPoolExecutor(8) as pool:
        files = sorted(pool.map(one, datasets), key=lambda row: (row["publisher"], row["dataset"]))
    now = datetime.now(timezone.utc)
    for row in files:
        # The service keeps the last good file when a publisher's file fails.
        if (now - datetime.fromisoformat(row["downloadedByIati"])).days > 30:
            print(f"Warning: {row['dataset']} is a copy from {row['downloadedByIati'][:10]}")
    names = {row["code"]: row["name"] for row in json.loads(download(SECTOR_URL))["data"]}
    staged = load(staging)
    check_sectors(staged, names)
    check_countries(staged)
    if RAW.exists():
        shutil.rmtree(RAW)
    staging.rename(RAW)
    (DATA / "sector-names.json").write_text(json.dumps(names, indent=1, ensure_ascii=False, sort_keys=True) + "\n")
    manifest_file.write_text(json.dumps(
        {"index": INDEX_URL, "retrievedAt": now.isoformat(timespec="seconds"), "files": files}, indent=1) + "\n")


def load(folder: Path) -> list[dict]:
    """Every activity with amounts, with checked identifiers and countries."""
    with ProcessPoolExecutor() as pool:
        results = list(pool.map(read_file, sorted(folder.glob("*/*.xml.gz")), chunksize=4))
    activities = [activity for found, _ in results for activity in found]
    duplicates = [i for i, n in Counter(i for _, ids in results for i in ids).items() if n > 1]
    if duplicates:
        raise ValueError(f"{len(duplicates)} identifiers occur twice, for example {duplicates[:3]}")
    for activity in activities:
        # Headquarters money that the publisher books under its host country.
        activity["country"] = None if activity["id"] in CONFIG["headquarters"] else country_iso3(activity["country"])
    return activities


def check_sectors(activities: list[dict], names: dict[str, str]) -> None:
    """Every purpose code has a published name and a reader-facing group."""
    for code in {code for activity in activities for code in activity["sectors"]}:
        sector_group(code)
        if code not in names:
            raise ValueError(f"DAC sector code without a name: {code}")


def check_countries(activities: list[dict]) -> tuple[list[dict], dict[int, dict[str, list[str]]]]:
    """Compare each publisher with CEB by country; fail outside the reviewed tolerance."""
    report = []
    unreviewed: list[str] = []
    gaps: dict[int, dict[str, list[str]]] = {year: {} for year in YEARS}
    for year in YEARS:
        ceb = json.loads((OUT / f"country-expenses-{year}.json").read_text())
        for publisher, rule in PUBLISHERS.items():
            entity = rule["organization"]
            control = {c["iso3"]: c["entities"][entity] for c in ceb if c["entities"].get(entity)}
            iati: Counter[str] = Counter()
            for activity in activities:
                if activity["publisher"] == publisher and activity["country"]:
                    iati[activity["country"]] += activity["amounts"].get(year, 0)
            # Amounts where CEB has none: headquarters or a regional office booked
            # under its host country would otherwise pass unseen.
            elsewhere = sum(amount for iso3, amount in iati.items() if iso3 not in control)
            total = sum(a["amounts"].get(year, 0) for a in activities if a["publisher"] == publisher)
            if elsewhere / total > OTHER_COUNTRIES_LIMIT:
                raise ValueError(f"{entity} {year}: {elsewhere / total:.1%} is in countries without a CEB amount")
            excepted = CONFIG["reviewedCountryExceptions"].get(entity, {}).get(str(year), {}).get("countries", [])
            control = {iso3: amount for iso3, amount in control.items() if iso3 not in excepted}
            # Countries that the published files may leave out. Only reviewed cases
            # are named on the page: others are booked under a regional office.
            for iso3, amount in control.items():
                if amount >= GAP_MINIMUM and iati[iso3] < GAP_SHARE * amount:
                    key = f"{entity} {iso3} {year}"
                    if key in CONFIG["reviewedGaps"]["named"]:
                        gaps[year].setdefault(iso3, []).append(entity)
                    elif key not in CONFIG["reviewedGaps"]["notNamed"]:
                        unreviewed.append(f"{key}: IATI {iati[iso3]:,.0f}, CEB {amount:,.0f}")
            error = sum(abs(iati[iso3] - amount) for iso3, amount in control.items()) / sum(control.values())
            report.append({"year": year, "organization": entity, "countryDifference": round(error, 3),
                           "otherCountries": round(elsewhere / total, 3), "iatiCountries": sum(iati[iso3] for iso3 in control), "cebCountries": round(sum(control.values())), "leftOut": excepted})
            if error > rule["countryTolerance"]:
                raise ValueError(f"{entity} {year}: country difference {error:.1%} is above {rule['countryTolerance']:.0%}")
    if unreviewed:
        raise ValueError("Review these gaps and add them to publishers.json:\n" + "\n".join(unreviewed))
    return report, gaps


def export(activities: list[dict], retrieved_at: str, gaps: dict[int, dict[str, list[str]]]) -> dict:
    sector_names = json.loads((DATA / "sector-names.json").read_text())
    organizations = [rule["organization"] for rule in PUBLISHERS.values()]
    withheld = Counter()
    shown = []
    for activity in activities:
        title = activity["title"]
        if PERSONAL.search(title) and title not in CONFIG["reviewedNotPersonal"]:
            withheld[PUBLISHERS[activity["publisher"]]["organization"]] += 1
            continue
        shown.append(activity)

    shards: dict[int, dict] = defaultdict(dict)
    rows: dict[int, list] = {year: [] for year in YEARS}
    for activity in shown:
        publisher = activity["publisher"]
        organization = PUBLISHERS[publisher]["organization"]
        title = readable_title(activity["title"], publisher)
        groups: Counter[str] = Counter()
        for code, share in activity["sectors"].items():
            groups[sector_group(code)] += share
        # Shares of the sector groups in percent, largest first; whole for one group.
        total = sum(groups.values())
        # A few publishers' shares add up to more or less than 100.
        sectors = [[sector_names[code], round(100 * share / total, 1)] for code, share in sorted(activity["sectors"].items(), key=lambda i: -i[1])[:6]]
        split = [[key, round(100 * share / total, 1)] for key, share in groups.most_common()] or [["other", 100]]
        end = activity["dates"].get("4") or activity["dates"].get("3") or ""
        support = int(bool(SUPPORT.search(title) or SUPPORT.search(activity["title"])))
        for year, amount in activity["amounts"].items():
            rows[year].append([activity["id"], title, organizations.index(organization), activity["country"] or "",
                               split[0][0] if len(split) == 1 else split, amount, support, int(end[:4]) if end and int(end[:4]) < year else 0])
        funders = readable_funders(activity["funders"], publisher)
        details = {
            "title": title, "organization": organization, "country": activity["country"],
            "amounts": {str(y): a for y, a in sorted(activity["amounts"].items())},
            "status": activity["status"],
            "start": activity["dates"].get("2") or activity["dates"].get("1") or None,
            "end": end or None,
            "description": readable_description(activity["description"], publisher),
            "sectors": sectors,
            "sdgs": activity["sdgs"],
            "funders": funders[:FUNDER_LIMIT],
            "moreFunders": max(0, len(funders) - FUNDER_LIMIT) or None,
            "page": own_page(activity["links"], publisher, activity["amounts"]),
        }
        if title != activity["title"]:
            details["sourceTitle"] = activity["title"]
        shards[shard(activity["id"])][activity["id"]] = {k: v for k, v in details.items() if v not in (None, "", [])}

    countries = json.loads((OUT / f"country-expenses-{YEARS[-1]}.json").read_text())
    regions = {c["iso3"]: c["region"] for c in countries}
    compact = {"ensure_ascii": False, "separators": (",", ":")}
    # The countries of all years, so that a year change keeps a country filter.
    used = sorted({row[3] for table in rows.values() for row in table if row[3]}, key=un_country_name)
    for year, table in rows.items():
        table.sort(key=lambda row: (-row[5], row[0]))
        payload = {
            "year": year, "retrievedAt": retrieved_at,
            "organizations": [{"name": rule["organization"], "unit": rule["unit"]} for rule in PUBLISHERS.values()],
            "sectors": sector_labels(),
            "gaps": gaps[year],
            "countries": [[iso3, un_country_name(iso3), regions.get(iso3, "Other")] for iso3 in used],
            "columns": ["id", "title", "organization", "country", "sectors", "amount", "support", "endedEarlier"],
            "activities": table,
        }
        (OUT / f"iati-activities-{year}.json").write_text(json.dumps(payload, **compact) + "\n")
    shutil.rmtree(DETAILS, ignore_errors=True)
    DETAILS.mkdir(parents=True)
    for number_, content in shards.items():
        (DETAILS / f"{number_}.json").write_text(json.dumps(dict(sorted(content.items())), **compact) + "\n")
    return {"withheldForPersonalData": dict(withheld), "activities": {str(y): len(r) for y, r in rows.items()}}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fetch", action="store_true")
    if parser.parse_args().fetch:
        fetch()
    manifest = json.loads((DATA / "source-manifest.json").read_text())
    for row in manifest["files"]:
        path = RAW / row["publisher"] / f"{row['dataset']}.xml.gz"
        if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != row["sha256"]:
            raise ValueError(f"{path} does not match source-manifest.json; run with --fetch")
    if len(manifest["files"]) != len(list(RAW.glob("*/*.xml.gz"))):
        raise ValueError(f"{RAW} has files that source-manifest.json does not list")
    activities = load(RAW)
    check_sectors(activities, json.loads((DATA / "sector-names.json").read_text()))
    checks, gaps = check_countries(activities)
    validation = {"retrievedAt": manifest["retrievedAt"], "countryChecks": checks, "gaps": gaps}
    validation |= export(activities, manifest["retrievedAt"], gaps)
    (DATA / "validation.json").write_text(json.dumps(validation, indent=1) + "\n")
    print(json.dumps(validation, indent=1))


if __name__ == "__main__":
    main()
