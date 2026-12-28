"""Export ODA that donors earmark through the UN, by recipient country and sector.

Source: OECD "Providers' total use of the multilateral system" (MUTS), official
SDMX API, no key. One request per year returns the UN channel total (41000) by
donor, recipient and sector. Run with --fetch to refresh, or without it to
replay the retained CSV extracts. See docs/methodology/oda.md.
"""
from __future__ import annotations

import argparse
import csv
from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import urllib.request

from dac_sectors import sector_group, sector_labels
from utils import UN_COUNTRY_NAMES_BY_ISO3, un_country_name

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/oda"
OUT = ROOT / "public/data"
YEARS = range(2020, 2026)
URL = (
    "https://sdmx.oecd.org/dcd-public/rest/data/OECD.DCD.FSD,DSD_MULTI@DF_MULTI,/"
    "...20.41000.D.V._T..USD?startPeriod={year}&endPeriod={year}&format=csvfile"
)
# The query fixes these: earmarked, UN organizations, disbursements, current prices.
EXPECTED = {"MEASURE": "20", "CHANNEL": "41000", "FLOW_TYPE": "D", "PRICE_BASE": "V", "UNIT_MEASURE": "USD", "UNIT_MULT": "6"}
COLUMNS = ["DONOR", "RECIPIENT", "SECTOR", "TIME_PERIOD", "OBS_VALUE"]
DONOR_GROUPS = {"DAC", "WXDAC", "DAC_EC", "ALLD"}
ALL_RECIPIENTS, UNSPECIFIED, ALL_SECTORS = "DPGC", "DPGC_X", "1000"
ISO3 = {"XKV": "XKX"}
KNOWN_AREAS: set[str] = set()  # three-letter codes that are not countries
TOLERANCE = Decimal("0.01")  # USD million; the source publishes rounded cells


def donor_name(code: str) -> str:
    return "European Union" if code == "4EU001" else un_country_name(code)


def is_country(code: str) -> bool:
    return ISO3.get(code, code) in UN_COUNTRY_NAMES_BY_ISO3


def reduce_source(text: str) -> str:
    """Keep the columns in use and drop zero cells, so the extract can be tracked."""
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(COLUMNS)
    rows = []
    for row in csv.DictReader(io.StringIO(text)):
        for column, value in EXPECTED.items():
            if row[column] != value:
                raise ValueError(f"OECD returned {column}={row[column]!r}, expected {value!r}")
        if row["OBS_VALUE"] and Decimal(row["OBS_VALUE"]) != 0:
            rows.append([row[column] for column in COLUMNS])
    writer.writerows(sorted(rows))
    return out.getvalue()


def fetch() -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    files = {}
    extracts = {}
    for year in YEARS:
        url = URL.format(year=year)
        # The API rejects Python's default client name; this one says what we are.
        request = urllib.request.Request(url, headers={"User-Agent": "data-pipeline/1.0"})
        with urllib.request.urlopen(request, timeout=300) as response:
            raw = response.read()
        extracts[year] = reduce_source(raw.decode("utf-8-sig"))
        build_year(year, extracts[year])  # validate before anything is replaced
        files[str(year)] = {"url": url, "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw)}
    for year, extract in extracts.items():
        (DATA / f"earmarked-un-{year}.csv.gz").write_bytes(gzip.compress(extract.encode(), mtime=0))
    (DATA / "source-manifest.json").write_text(json.dumps({
        "source": "OECD, Providers' total use of the multilateral system (DSD_MULTI@DF_MULTI)",
        "retrievedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "files": files,
    }, indent=2) + "\n")


def build_year(year: int, extract: str) -> dict:
    """Donor -> total, countries, regional and unspecified amounts, sector groups."""
    cells: dict[str, dict[tuple[str, str], Decimal]] = defaultdict(dict)
    for row in csv.DictReader(io.StringIO(extract)):
        if row["TIME_PERIOD"] != str(year):
            raise ValueError(f"Row for {row['TIME_PERIOD']} in the {year} extract")
        key = (row["RECIPIENT"], row["SECTOR"])
        if key in cells[row["DONOR"]]:
            raise ValueError(f"Duplicate OECD cell: {year} {row['DONOR']} {key}")
        cells[row["DONOR"]][key] = Decimal(row["OBS_VALUE"])
    donors = {}
    for code, values in cells.items():
        if code in DONOR_GROUPS:
            continue
        total = values.get((ALL_RECIPIENTS, ALL_SECTORS))
        if total is None:
            raise ValueError(f"{year} {code}: no published total")
        countries = {ISO3.get(r, r): v for (r, s), v in values.items() if s == ALL_SECTORS and is_country(r)}
        unspecified = values.get((UNSPECIFIED, ALL_SECTORS), Decimal(0))
        sectors: dict[str, Decimal] = defaultdict(Decimal)
        purpose_total = Decimal(0)
        for (recipient, sector), value in values.items():
            if recipient == ALL_RECIPIENTS and re.fullmatch(r"\d{5}", sector):
                sectors[sector_group(sector)] += value
                purpose_total += value
        # Purposes must add up to the OECD's own total for the donor.
        if abs(purpose_total - total) > TOLERANCE:
            raise ValueError(f"{year} {code}: purposes sum to {purpose_total}, OECD total is {total}")
        unknown = sorted({r for r, _ in values if re.fullmatch(r"[A-Z]{3}", r) and not is_country(r)} - KNOWN_AREAS)
        if unknown:
            raise ValueError(f"{year} {code}: recipients without a reviewed UN name: {unknown}")
        regional = total - unspecified - sum(countries.values())
        if regional < -TOLERANCE:
            raise ValueError(f"{year} {code}: countries exceed the OECD total by {-regional}")
        usd = lambda value: int((value * 1_000_000).to_integral_value())
        donors[donor_name(code)] = {
            "total": usd(total),
            "countries": [[iso3, usd(v)] for iso3, v in sorted(countries.items(), key=lambda item: (-item[1], item[0]))],
            "regional": max(0, usd(regional)),
            "unspecified": usd(unspecified),
            "sectors": [[key, usd(v)] for key, v in sorted(sectors.items(), key=lambda item: (-item[1], item[0]))],
        }
    group_total = cells["DAC"].get((ALL_RECIPIENTS, ALL_SECTORS)) if "DAC" in cells else None
    if group_total is None:
        raise ValueError(f"{year}: the published total of DAC members is missing")
    return dict(sorted(donors.items()))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fetch", action="store_true")
    if parser.parse_args().fetch:
        fetch()
    manifest = json.loads((DATA / "source-manifest.json").read_text())
    for year in YEARS:
        extract = gzip.decompress((DATA / f"earmarked-un-{year}.csv.gz").read_bytes()).decode()
        donors = build_year(year, extract)
        portal = json.loads((OUT / f"donors-{year}.json").read_text())
        missing = [name for name in donors if name not in portal]
        if missing:
            print(f"{year}: no CEB contributor profile for {missing}")
        iso3s = {iso3 for donor in donors.values() for iso3, _ in donor["countries"]}
        payload = {
            "year": year,
            "retrievedAt": manifest["retrievedAt"],
            "sectors": sector_labels(),
            "countries": {iso3: un_country_name(iso3) for iso3 in sorted(iso3s)},
            "donors": donors,
        }
        (OUT / f"oda-earmarked-{year}.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(year, len(donors), "donors", round(sum(d["total"] for d in donors.values()) / 1e9, 3), "USD bn")


if __name__ == "__main__":
    main()
