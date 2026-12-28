# IATI activities

The [International Aid Transparency Initiative](https://iatistandard.org/) (IATI) is a format in which organizations publish their activities. The Activities page shows the files of six UN organizations: WFP, UNHCR, UNICEF, UNDP, WHO and FAO, for 2024 and 2025. The `activities` flag enables the page, its links and its data files (extended profile only).

## Refresh

```
uv run python python/35-export_iati.py --fetch
uv run python python/99-generate_manifest.py
```

`--fetch` downloads about 500 files from the [IATI Bulk Data Service](https://bulk-data.iatistandard.org/) (no key; about two minutes) into `data/iati/raw`, which git ignores. Without it, the script replays the cached files and checks their hashes against `data/iati/source-manifest.json`. A download replaces the cache only after the checks below pass. The script stops when a dataset disappears or has no file, and warns when the service holds a copy older than 30 days.

Every import replaces all earlier records, so a record that its publisher withdraws also leaves the site.

## What one activity is

Each organization decides what it publishes as one activity. Counts and amounts per activity cannot be compared between organizations, so the page groups its lists by organization and gives no total across them. The breakdowns by country and sector appear for one organization at a time.

| Organization | One activity                                            | Transactions used                        | Accepted country difference |
| ------------ | ------------------------------------------------------- | ---------------------------------------- | --------------------------- |
| WFP          | A part of a country strategic plan                      | Expenditure (4)                          | 5%                          |
| UNHCR        | The operation in one country in one year                | Disbursements (3) and expenditure (4)    | 5%                          |
| UNICEF       | A planned output of a country programme                 | Expenditure (4); disbursements repeat it | 10%                         |
| UNDP         | A project output (hierarchy level 2)                    | Expenditure (4)                          | 20%                         |
| WHO          | A planned output of the programme budget in one country | Disbursements (3) and expenditure (4)    | 20%                         |
| FAO          | A project                                               | Expenditure (4)                          | 25%                         |

`data/iati/publishers.json` holds these rules. Whether types 3 and 4 add up or repeat each other was tested by comparing each type, and their sum, with the CEB amounts by country.

## Checks

The script stops when one of these fails:

- The differences from the CEB country amounts, added without sign, exceed the accepted share of the CEB total. The results are in `data/iati/validation.json`.
- More than 5% of an organization's amount is in countries for which CEB has none. This finds headquarters amounts booked under the host country. Two WFP records with that property (published under Italy) are shown without a country.
- A country has less than a quarter of its CEB amount (from USD 5 million) and is not in the reviewed list `reviewedGaps`. The page names only the reviewed cases in `named`. The cases in `notNamed` are published under a regional office or without a country. For example, the 2024 UNHCR record for Hungary (USD 24.9 million) is close to the sum of the CEB amounts for Hungary, Slovakia and Czechia. Other cases are offices that, as far as we can tell, raise funds rather than run programmes.
- An amount is not in US dollars, an activity names several countries, an identifier occurs twice, or a single posting of USD 500 million or more is not reviewed. UNDP booked and reversed USD 14,989 million and USD 2,238 million on two project outputs in September and October 2024; amounts are therefore net by year.

These comparisons are internal. Do not show them on the site. They are consistency checks and not independent proof, because both sources probably draw on the same accounts.

Notes from the review of 28 December 2026:

- WHO 2024: Hungary, India and Iran are left out of the comparison, because the CEB amounts for them break with the other years (`reviewedCountryExceptions`).
- WHO 2025: the IATI amounts are about 16% above CEB in nearly every country. The cause is not known.

## Text, sectors and personal data

- Titles in capitals become sentence case and internal numbering is removed. The panel gives the original title where it differs. Text is not translated.
- The list names the sector group with the largest share; the panel lists up to six sectors. The breakdown by sector splits each amount by the published shares. `python/dac_sectors.py` maps the DAC purpose codes to 14 groups. An activity without purpose codes is in "Other or not specified".
- Programme support and administration is recognized from the title. The list leaves it out at first; a switch adds it. The rule is approximate.
- Activities whose title names a person or describes one seconded post are withheld (18 of FAO). A description that names a person or a post is left out.
- Funder names come from the source without amounts. A name of several words without an institution word is shown as "Other donors" unless it is in `reviewed-institutions.json`. These rules find patterns; they are no proof that no person is named. The names of implementing partners are not shown.

## Not included

- 2026: the organizations publish the current year at different speeds.
- UNOPS: more than half of its 2025 expenditure is on activities that other multilateral organizations fund, so those projects can appear twice; its files also have no records for Myanmar.
- Other organizations: see the [source research](../research/aid-transparency-standards.md).

The activities overlap with CEB, UNINFO, MPTF Office and OCHA data. Do not add them to other totals.
