# IATI, OECD ODA and TOSSD: should the portal use them?

Research of 28 December 2026, with a prototype. Figures were measured on that
day's downloads unless marked as an inference. Model for the idea: the
[German transparency portal](https://www.transparenzportal.bund.de/).

## Recommendation

| Source                                          | Verdict                                           | What it would add                                                                                                                                                  |
| ----------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| IATI files published by UN organizations        | **Add, for a reviewed list of organizations**     | Individual activities: title, description, funders, sector, dates, and a link to the organization's own page (all six except FAO; about half of the UNHCR records) |
| OECD use of the multilateral system (MUTS)      | **Add to contributor profiles**                   | Which countries and sectors a donor earmarks its UN funding for; the UN share of the donor's ODA                                                                   |
| OECD Creditor Reporting System (CRS) activities | Later                                             | Titles of the earmarked contributions behind MUTS (1.2 GB download)                                                                                                |
| Donor governments' own IATI files               | Skip                                              | Overlaps CEB contributors; most records carry no UN activity ID, so they cannot be joined to UN activities                                                         |
| TOSSD                                           | Link only, look again after its governance review | UN activity data to 2024 only, no documented API, overlaps CEB                                                                                                     |

Neither source may become a new financial total. Do not add either one to CEB,
Secretariat, UNINFO, MPTF Office or OCHA figures.

## What the prototype contains

- **Activities**, a new UN System page: search and filters over about 21,000
  activities a year of six organizations, a panel for each activity, links from
  the country and organization panels. See [iati.md](../methodology/iati.md).
- **Development assistance earmarked through the UN**, a section of the
  contributor panel. See [oda.md](../methodology/oda.md).

Both are in the extended profile only, behind the flags `activities` and `oda`.

## The German portal

- One ministry's register (BMZ), read automatically each month from the
  ministry's own IATI file. Its FAQ says ODA statistics are deliberately not the
  basis, because they are annual and thinner per project. The Federal Foreign
  Office publishes separately, so most German humanitarian funding is absent
  (inference).
- Structure: search with facets, chips and a shareable URL; list and dashboard
  tabs; a page per project; a definition next to most terms; a visible data date.
- Weak points: a 10-step tour on first visit, free text as the last facet, ten
  tall cards per page (about 9,000 px on a phone), implementers under several
  spellings, and no link from a project to the UN organization's own page.
- 573 of its activities (EUR 7.3 billion) go to UN organizations; 379 of them
  name no country. Core and earmarked cannot be separated by the coded aid type.
- It runs a live query service. This portal is a static export, so the design
  has to use precomputed files.

We found no live site with curated project browsing across UN organizations. A
search result describes an earlier one, open.undg.org; the host did not resolve
from our network. Ask DCO why it ended.

## IATI: which organizations are usable

Source: the [IATI Bulk Data Service](https://bulk-data.iatistandard.org/), which
needs no key. IATI expenditure as a ratio of CEB expenditure, and the country
error for 2025 (sum of absolute country differences divided by the CEB country
total):

| Organization        | 2023         | 2024         | 2025         | Country error 2025 | What one record is            |
| ------------------- | ------------ | ------------ | ------------ | ------------------ | ----------------------------- |
| WFP                 | .99          | .98          | .97          | 1%                 | Country plan or part of one   |
| UNHCR               | .97          | 1.01         | .96          | 3%                 | Country operation in one year |
| UNICEF              | .92          | .90          | .87          | 8%                 | Output of a country programme |
| UNDP                | .78          | .86          | .89          | 11%                | Project output                |
| WHO (types 3 and 4) | not measured | .47 | .60 | 16%                | Budget output in a country    |
| UNOPS               | 1.89         | 1.62         | .84          | 18%                | Project                       |
| FAO                 | .78          | .75          | .68          | 19%                | Project                       |

The match is a consistency check, not independent proof: both sources probably
draw on the same accounts (inference). Not usable now: UN Women (stops January
2023), IOM and UNFPA for 2025, UNEP, UN-Habitat, UNCDF, UNESCO, IFAD (loans). We
found no publisher for UNODC, PAHO, ITU, WMO, IAEA, UNFCCC, UNV, OHCHR, or for
the Secretariat and peacekeeping as a whole.

Traps found:

- **UNICEF** reports disbursements that repeat its expenditure. Use expenditure only.
- **UNDP** repeats projects at two hierarchy levels, drops closed projects over
  time, and in 2024 booked and reversed USD 15.0 and 2.2 billion on two outputs. Use level 2, net by
  year, and draw no historical trend.
- **"Activity" means something different in each organization.** Never compare
  counts of activities between organizations.
- **UNOPS** is left out: 58% of its 2025 expenditure is on activities that only multilateral
  organizations fund, so they can appear twice, and it has no Myanmar records
  (USD 290 million in CEB).
- **WHO** splits its expenditure between disbursements and expenditure. With both,
  the 2024 country error falls from 20% to 8%.
- **2026** is not usable yet: the organizations publish the current year at different speeds.
- **Personal data** occurs in titles, descriptions and funder names. The import has
  to withhold it.
- **FAO** has large negative adjustments and no SDG tags.

## OECD: donor to UN organization to country and sector

Source: OECD [MUTS](https://sdmx.oecd.org/dcd-public/rest/data/OECD.DCD.FSD,DSD_MULTI@DF_MULTI,/),
2011-2025, released 18 December 2026. USD millions, gross disbursements:

| To the UN | 2020   | 2021   | 2022   | 2023   | 2024   | 2025   |
| --------- | ------ | ------ | ------ | ------ | ------ | ------ |
| Core      | 8,675  | 8,657  | 9,117  | 8,157  | 8,660  | 7,191  |
| Earmarked | 22,573 | 26,315 | 24,938 | 24,475 | 24,288 | 18,522 |

- Core contributions match DAC1 line 2101 within USD 0.05 million per donor from
  2020, except Romania 2021, Israel 2022 (no control) and Korea 2023.
- 36% of earmarked UN funding in 2025 names no single country (22% nothing, 13%
  a region). The share depends on the donor: 46% of Germany's names a country,
  83% of the USA's.
- Pooled 2020-2024, the ratio to CEB revenue is .73-1.06 for the ten donors and
  nine organizations compared. Single years
  differ widely, because ODA counts only the eligible part of core contributions
  (WHO 76%, peacekeeping 15%) and records payments, not recognized revenue. Never
  present the difference between ODA and CEB for one year as a discrepancy.
- China and India do not appear. Absence from this source is not absence of funding.

## TOSSD

[TOSSD](https://www.tossd.org/) (Total Official Support for Sustainable
Development) covers 2019-2024 and about 25-30 UN reporters. Its default view
leaves out payments into multilateral organizations. Germany's data is partly
estimated from OECD records. In October 2026 its assembly agreed to set up a
working group on its future and hosting. The CEB Secretariat is an observer and
co-leads [work to connect these systems](https://iatistandard.org/en/get-involved/ffd/).
We take TOSSD to be the "new standard" meant in the request.

## Open questions for the owner

1. Do the organizations agree to be shown this way, and to the review of the list?
2. Which activities must be withheld for protection reasons? The import never
   keeps a record that its publisher has removed.
3. Is the OECD licence confirmed? OECD content has been CC BY 4.0 by default
   since July 2024, but we could not open the terms page for this dataset.
4. Who refreshes the data, and how often? IATI is updated daily, most of the
   organizations update monthly or quarterly.
