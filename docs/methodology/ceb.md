# CEB financial statistics

The portal uses the current release of [CEB Financial Statistics](https://unsceb.org/statistics/financial-statistics/). The [UN Data Standards for system-wide financial reporting](https://www.unsceb.org/data-standards-united-nations-system-wide-reporting-financial-data/) describe the participating entities and classifications. The [source register](../../public/data/ceb-source.json) records the retrieval date for the release.

The quoted CEB notes are not silently rewritten to match one downloaded file.
For example, the 2023 IRMCT entity revenue control is available while CEB's
published note excludes its contributor breakdown. The current files contain
nominal $1 entries in the government and category presentations; their presence
does not establish complete contributor detail. Coverage qualifications are
separate from the source quotation.

## Current data contract

- Use the current CEB release for all available historical years. Do not combine
  different vintages to preserve previous headline figures. Current file hashes,
  retrieval information, missing cells and coverage are in
  [public/data/ceb-source.json](../../public/data/ceb-source.json); available view
  years are in [public/data/manifest.json](../../public/data/manifest.json).
- Preserve downloaded source files and source wording. Parsing and presentation
  mappings do not authorize changing reported amounts or source categories.
- Use CEB classifications without donor-name overrides or inferred categories.
  A contributor may have records in multiple source categories. Keep contributor
  identity, observation category and financing type as separate attributes.
- Match contributor detail to the explicitly reported recipient and the same
  year's revenue controls. Full downloaded observations remain in raw sources.
- Reconcile known detail against reported revenue controls, with signed category
  and financing balances. Keep reported named contributors, reported aggregates
  and calculated balances distinguishable and inspectable. Where a category has
  no contributor breakdown for the organization/year, show its reported total
  under the category name; reserve **{category} (not itemized)** for balances
  alongside reported detail.
- Display historical contributor amounts without a supported financing allocation
  in the gray **Other financing instruments** category, without guessing a main
  financing type. In affected organization-years, the remaining unattributed
  balance also has unresolved financing, keeping the
  contributor ledger additive. Reported organization financing totals retain
  CEB's four types. Show the additional filter only where unresolved data exists.
- Keep system expenses CEB-only; Secretariat and UNINFO remain separately sourced.
  Only use cross-dimensions actually reported together by a source.
- Display nominal source USD. CPI adjustment is disabled.

## Detailed implementation references

- [Revenue processing](ceb.md#ceb-revenue-processing)
- [Expense, SDG, function and geographic processing](ceb.md#ceb-expense-function-geography-and-sdg-processing)
- [Data availability](../data-availability.md)
- [Historical legacy-code investigation](../research/ceb-legacy-revenue-codes/README.md)

Dated audits, investigations and old content concepts are retained as historical
evidence. They do not supersede the central methodology or current processing
contract. Changes to processing require corresponding changes to the relevant implementation
document. Update the frontend summary when a change affects the meaning or
interpretation of displayed figures; do not turn it into a decision log or an
implementation inventory.

## Assessments and receipts data

The UN System's Contributors → Assessed Contributions view includes the separately sourced
[CEB assessments and receipts data](https://unsceb.org/assessments-voted-assessments-received-current-year-and-prior-years-assessments-received/).
The exporter reads the Data sheet and preserves all financial observations,
including repeated organization–contributor rows, signed amounts, zeroes and
blanks. Identified contributor rows are retained even when all three dollar
fields are blank. It groups contributors using the source's category and identifier.
When a name is absent, the export uses a name reported for the same identifier
elsewhere in the same file, or labels the row with its source identifier. Four
blank-name rows with identifiers that are not used elsewhere are grouped under
a Member State through a reviewed list (see below). Display
labels use the portal's existing entity and contributor mappings.

Run `uv run python/25-export_ceb_assessments.py` followed by
`uv run python/99-generate_manifest.py`. The annual files record the source file
URL and SHA-256. The exporter can also read a local copy of the file (see its `--help`).

Display scope (owner decision of 17 December 2026). The system trend shows
every year of the source, 2020–2025. The treemap, the contributor and
organization sidebars, the downloads and the search index show 2024 and 2025
only (`CEB_ASSESSMENT_DETAIL_YEARS`). Earlier years have larger gaps inside
some organizations (for example, all UNFCCC same-year receipts in 2022). The
sidebars have no trend chart. IRMCT is excluded from every view in all years:
it has no rows for 2020, 2021 and 2023, blank payment fields in 2022 and 2024,
and literal zeros in 2025 although members paid (see the review below). No
other organization is excluded. Original observations remain in the annual
exports. Among included organizations, the views sum all reported values for
each measure, including receipts reported on rows with blank assessments.

The trend leaves out blank same-year payments (no "unknown" area). Its note
gives the largest share of any year's assessments with blank same-year
payments, rounded up: 0.6% (2022). By year, after excluding IRMCT: 2020 0.00%,
2021 0.03% (ICAO, ITU), 2022 0.56% (WHO, UNFCCC, FAO, UNCCD), 2023 0.23% (WMO,
PAHO, ICAO, UNFCCC), 2024 0.02% (ICAO), 2025 none. The page throws an error,
and a test fails, if the share passes `MAX_UNKNOWN_PAYMENT_SHARE` (1%).
After the exclusion, the views cover 26 organizations in 2020, 29 in 2021,
2022 and 2023, 28 in 2024 and 27 in 2025. Organizations of the 2020–2025
series without rows in a year: 2020 ISA, UNCCD, UNITAID, UNITAR; 2021 and
2022 UNITAR; 2023 ISA; 2024 PAHO, UNITAR; 2025 UNITAID, UNITAR, UNOPS.

External check of the blank same-year payments (December 2026). Each case was
compared with the organization's official per-member status of contributions
at 31 December. In each, the blank rows are members with nothing received
towards that year's assessment in that year, and the CEB totals match the
official totals when blanks count as zero. The CEB printed collection rates
(Table 7, A/77/507, A/79/494, A/81/408) also match.

- ICAO 2021, 2023, 2024: Docs 10175, 10210, 10216, Table B, pp. IV-3 to IV-5.
  In 2021 the source swaps the payments of Dominica and the Dominican Republic.
- WHO 2022: [A76/21](https://apps.who.int/gb/ebwha/pdf_files/WHA76/A76_21-en.pdf), Annex 1.
- PAHO 2023: [CE174/21](https://paho.org/sites/default/files/2024-06/ce174-21-e-assessed-contributions-report.pdf), Annexes A and B.
- FAO 2022: [FC 195/INF/2](https://www.fao.org/3/nl232en/nl232en.pdf), Appendix B.
- WMO 2023: Q4 2023 report on the financial situation of WMO (04252/2024/GS/FIN).
- UNCCD 2022: status of contributions as of 31 December 2022 (94 of 96 blank
  rows unpaid; the Russian Federation is shown as paid but was unpaid).
- UNFCCC 2023 blanks are unpaid (FCCC/SBI/2023/INF.6, FCCC/SBI/2024/INF.5).
  UNFCCC 2022 is different: Parties paid (FCCC/SBI/2022/INF.9; 77% received
  by 31 December per FCCC/SBI/2023/6), and the 2022 assessed values are EUR,
  not USD. 2022 is outside the detail years.
- IRMCT: assessment notices ST/ADM/SER.B/1040, 1054, 1069 and 1085; the
  Controller's October 2025 briefing lists China, Germany, Japan and Andorra
  as fully paid at 30 September 2025. In 2024 the source has no United States
  row, and for 48 members the assessed value is the staff-assessment credit.
- UNEP's same-year rate in the source is 20–30 points above CEB's printed
  Table 7 rate in every year, 2024 and 2025 included. Not yet explained.

The source file of 18 November 2026 (`...-2020-2025.xlsx`, which replaces the
earlier `...-2020-2021-2022-2023-2024-2025.xlsx`) adds the UN Secretariat
receipts for 2022 and 2023 and no longer has the ITC 2024 and UN Women 2025
rows, which were allocations from assessments that the UN Secretariat also
reports. Its two receipt columns are in the order current year, then prior
years; the exporter accepts only this header.

Grey shows assessed amounts with blank current-year receipts. This amount
is capped at the assessment less current-year receipts reported on rows with
an assessment, for each contributor, organization and year. Positive earlier-year
receipts are shown as a separate fill, and tiles can expand to fit that fill.
The blue outline marks the reported assessment. The list preserves all records,
including those without a drawable area. The trend shows receipts in the year
they were received, including signed adjustments. The source groups all
earlier assessment years together.

Both treemaps use the same observations: the organizations view groups the
contributor observations by recipient organization. Organization sidebars show
the contributor breakdown, and contributor sidebars show the organization
breakdown. Unknown current-year payments and the capped current-year tile fill
are calculated within each contributor–organization pair before aggregation, so
one member's overpayment cannot offset another member's unknown payment status.
Organization totals and trends are not calculated by reconciling these
assessments against the separate CEB revenue series.

The Assessed Contributions view contains a treemap with contributor and
organization views, with the reported payment trend and reported outstanding
balances in two columns below. Organizations and Contributors
retain the revenue views and link to Assessed Contributions with a note that assessed
revenue is recognized in organizations' accounts and can include unpaid amounts.
The view reuses the existing combined sidebars in place; assessment details
are scrolled into view inside the panel when opened there, with the same section
order and broader financial information as on the other tabs. Contributor and
entity hashes include the selected year, so sharing or
reloading opens the same record without changing tabs or scrolling the page.
Existing links on Organizations and Contributors remain supported.

## Outstanding assessments from financial-situation reports

`python/26-export_ceb_assessment_outstanding.py` extracts the **Amount
outstanding** columns of Table 7 from CEB's financial-situation reports:

| Report | Observation years | PDF pages |
| --- | --- | --- |
| [A/77/507](https://unsceb.org/assets/media/reports/report-3755-A77507-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-5-Oct-2022.pdf) | 2020–2021 | 140–141 |
| [A/79/494](https://unsceb.org/assets/media/reports/report-3825-A79494-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-2024.pdf) | 2022–2023 | 29–30 |
| [A/81/408](https://www.unsceb.org/assets/media/reports/report-3983-A81408-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-2026.pdf) | 2024–2025 | 28 |

These are organization-level stocks of uncollected assessed contributions for
current and prior years, in full nominal US dollars. They are not annual
assessments less annual receipts, and they do not identify member-state debts.
They remain separate from the annual assessments-and-receipts dataset. The
Assessed Contributions view shows these as a separate ranked bar chart beside
the annual payment trend, below the organization treemap. Each organization
sidebar shows the selected reported balance and its history for 2020–2025.
The overview keeps dates in tooltips. A separate half-width plot covers the same years
(2020–2025) and has a searchable organization selector, initially showing the UN
Secretariat. It reuses the sidebar plot, preserves missing observations as gaps,
and displays repeated balances as separate points without connecting them across
reports. IRMCT remains excluded throughout this trend. Reporting dates and source citations appear in point tooltips. Sidebars
show dates next to the balance. The plots reuse the Secretariat outstanding-dues
colour. A small collapsed expander below the ranked chart and in sidebars
shows the selected year's original CEB Table 7 footnotes, with markers
and a source-page link. Footnotes explicitly about one observation year are
limited to that year; general notes and reporting-history notes apply to both
years in a report. PDF-generated spaces inside words are suppressed during
footnote extraction, without rewriting the source wording.
No combined total owed is calculated across different dates and accounting
bases, and the balances are not stacked with annual receipts.

Run `uv run python/26-export_ceb_assessment_outstanding.py` and then regenerate
the manifest. `--reports-dir PATH` accepts local copies named `2022.pdf`,
`2024.pdf` and `2026.pdf`. The six annual
`ceb-assessment-outstanding-{year}.json` files preserve source URLs, PDF hashes,
table notes, original organization labels, row ordinals, PDF pages and original
amount text. Missing balances remain null, distinct from reported zeroes.
Labels use the shared organization mapping, with contextual UN/UN-DPO aliases.

`data/ceb-assessment-outstanding-basis.json` holds cited organization/year
accounting reviews. The exporter requires each review to match exactly one
CEB balance and its expected reported amount, then attaches audit context
without changing the source amount. Verified audit dates can resolve an
uncertain table date, while retaining the original header and a separate audit
citation. This external audit context is retained as internal research only.
The public interface shows CEB's amounts, source-header dates (with explicit
CEB date footnotes taking precedence) and original footnotes, without external
accounting-basis classifications, audit explanations or research disclaimers.
Trend lines connect reported balances unless CEB supplies separate budget
rows; repeated UNFCCC budget rows are not merged or connected across reports.

The percentage column divides each reported outstanding balance by the same
organization's annual assessments from the separate assessments-and-receipts
dataset in the selected year. This is a scale comparison, not the unpaid share
of that year's bills: balances include earlier years and may have a different
scope, reporting date or gross/net basis. It can exceed 100%. When any
assessment amount for that organization/year is blank, the denominator is
incomplete and no percentage is displayed. No missing denominator is replaced
with zero or inferred from the report.

Retained source limitations:

- A reported outstanding amount is not necessarily the gross amount members
  owe. For IRMCT in 2025, the Table 7 amount of $36.127 million matches the
  **net** assessed-contribution receivable in [A/81/5/Add.15, Note 7, printed
  page 62 / PDF page 64](https://documents.un.org/doc/undoc/gen/n26/149/61/pdf/n2614961.pdf#page=64):
  $64.710 million gross less a $28.583 million loss allowance. The gross balance
  includes ICTR and ICTY receivables as well as IRMCT. Preserve reported values;
  verify and disclose accounting basis and scope before presenting these as
  gross debts or combining them with annual assessment-and-receipt amounts.
- Two unlabeled UNFCCC rows occur in each 2020–2023 table. Their report-local
  occurrence numbers distinguish rows, without assuming a budget identity or
  matching scope between reports. Do not join these records using organization
  name alone.
- Peacekeeping table notes explicitly refer to 30 June in 2023 and 2025.
  The 2024 balance is independently confirmed as 30 June by the comparative
  audit table in [A/80/5 Vol. II, Note 7, PDF page 183](https://documents.un.org/doc/undoc/gen/n26/008/40/pdf/n2600840.pdf#page=183).
  The original December header is retained. The actual dates of the 2020–2022
  balances remain unconfirmed (`asOf: null`, `asOfBasis: "uncertain"`).
- ITU's reported 2020 balance of $154,906,002 is unusually large compared with
  $4,528,961 in 2021. The export preserves it and records the anomaly.

### Review of annual assessment source quality

A full multiset comparison of 28,365 observations against the source confirms
that the annual exporter preserves the observations exactly. The following
upstream issues remain in the reported figures; no inferred corrections have
been applied:

- IRMCT 2025 has literal zeros in both payment fields across all 193 contributor
  rows. The exports preserve these source values. The website excludes IRMCT
  from assessment displays in all years. The CEB financial-situation
  report leaves collection rates unavailable, and the [9 October 2025 briefing, PDF page 6](https://www.un.org/en/ga/fifth/80/C5_80_0m_2025_10_09_Item138_Improving_Financial_situation_USG_DMSPC.pdf#page=6)
  reports payments across the Mechanism and predecessor tribunals without
  supplying a matching current/prior receipt split.
- OPCW 2022 current-year receipts appear misassigned among Tajikistan,
  Thailand, Timor-Leste, Togo, Trinidad and Tobago, Tunisia and Türkiye.
  Tajikistan's reported $621,248.14 equals Türkiye's assessment; Timor-Leste's
  $270,555.91 equals Thailand's. The [official year-end ledger, Annex 5,
  PDF pages 7–8](https://www.opcw.org/sites/default/files/documents/2023/02/s-2126-2023(e).pdf#page=7)
  contradicts the assigned payment statuses. A permutation can preserve the
  organization total while corrupting individual contributors' figures.
- Tuvalu's 2025 peacekeeping row reports $5,546 assessed and $8,181,165 in
  current-year receipts (source cells G26062 and H26062). This is an unresolved
  source anomaly, not a verified correction opportunity.
- Four rows have a blank contributor name and an identifier that the file uses
  for no other contributor: WTO `SW` in 2024 and 2025, OPCW `YU` in 2025 and
  UPU `GBD` in 2025. The reviewed list
  `data/ceb-assessments-identifier-mappings.json` groups them under Sweden
  (`SE`), Serbia (`RS`) and the United Kingdom (`GB`), with the sheet row, rate,
  amount and matching CEB revenue row of each. Amounts are not changed. WTO
  `SW`: Sweden has `SE` WTO rows in 2020–2023 and none in 2024–2025, and the
  2024 rate of 1.032% matches the
  [official WTO scale](https://www.wto.org/english/thewto_e/secre_e/budget_e/budget2024_member_contribution_e.pdf#page=2).
  OPCW `YU`: Serbia has `RS` OPCW rows in 2020–2024 and none in 2025; the CEB
  revenue data give Serbia OPCW assessed contributions of exactly this amount.
  UPU `GBD` is the assessment of the United Kingdom overseas territories, a
  separate UPU contribution unit (four contribution units compared with the
  UK's 50, [UPU budget, PDF page 62](https://www.upu.int/UPU/media/upu/Finances/dfiProgrammeEtBudget2026En.pdf#page=62)).
  The file reports this unit as a second `GB` row in 2020–2023, and the CEB
  revenue data give the United Kingdom a second UPU assessed-contributions row
  of exactly this amount in 2025. The row stays a separate observation within
  the United Kingdom. The export fails if the file or a listed or cited row
  changes.
- PAHO has no annual observations for 2024, and IRMCT has none for 2020, 2021
  or 2023. Entire missing organization-years cannot be represented as grey
  unknown payment amounts without an assessment denominator; aggregate trends
  have changing coverage.

## CEB expense, function, geography and SDG processing

### CEB-only system expenses

System organization totals use CEB `expenses_sub_agency.csv`. They do not replace
`UN`/`UN-DPO` with separately reconstructed Secretariat expenses, and they do not
add Secretariat-assessed amounts for UNEP or UNODC. Step 06
(`python/06-export_ceb_expenses.py`) exports CEB organization totals directly;
there is no Secretariat fusion mode. Secretariat and UNINFO views remain
separately sourced; their scopes and accounting bases are not interchangeable with CEB.

Adjusted organization labels and explicit parent relationships follow the shared
maps described in [revenue processing](ceb.md#organization-identity-and-reporting-scope).
A reporting parent and its detail are not added together as separate totals.
Each exported figure keeps the CEB organization codes as the source files print
them (`source_codes` / `sourceCodes`), and each contributor keeps its CEB
spellings (`sourceNames`). One Open UN organization can have more than one code:
a sub-unit that reports through its parent, or a different spelling in another
source file. The data downloads show these codes on each row.
Signed source amounts remain included. The portal does not independently remove
inter-agency transfers or infer an alternative consolidated accounting basis.

### Selecting expense observations

- Geography uses **E06** total-expense records. E06A/B/C are overlapping components
  and are excluded from the geographic total.
- Locations, the function × geography chart and the flows start in **2012**
  (`GEOGRAPHIC_FIRST_YEAR` in `python/ceb_data.py`). The location file covers only
  30 organizations in 2010, with no organization totals to compare, and in 2011 it
  is USD 8.2 billion (20 per cent) below the organization totals, with no
  peacekeeping. From 2012 the system-wide totals of the location and organization
  files are within USD 10 of each other in six of the 14 years (2016, 2020–2022,
  2024, 2025). In the other eight years (2012–2015, 2017–2019, 2023) they differ
  by USD 46 to USD 213,986 (2015).
- The flows use the country names and display regions of Locations (M49 region;
  the source parent stays in `sourceRegion`). Where the geographic `UN` code
  includes another organization (UN-Habitat in 2012–2017, peacekeeping in
  2018–2019), the region and country flows show the two organizations as one node
  with the Locations label, for example “UN Secretariat incl. peacekeeping”, and
  compare its geography with the total of both. The flows by function and by goal
  keep them separate.
- Goals includes **EXP** accrual expenses and **BUD** / historical **BUG**
  budgetary-basis expenditure. These represent reported expenditure under different
  accounting bases, not planned budgets. Preserve the original codes in goal
  exports (`financialInformationTypes`), including mixed-basis entity-years.
- Function totals use the CEB function classification on organization expenses.
- The function × geography chart uses the dimensions jointly reported in the
  geographic source. It does not estimate the intersection from separate totals.

Do not sum independent source presentations as if they supplied additional money.
Each view retains its own available source years. Missing reports and unavailable
breakdowns are not zeros and are not filled by another year. Updated source
coverage is derived from the current inputs rather than hardcoded in prose.

### SDG reconciliation

Reported allocations to SDGs 1–17 are retained. Two separate non-goal entries
preserve reported classification versus calculated coverage:

- **Non-SDG** (`non_sdg`) is CEB's explicitly reported **x00** actual expenditure.
- **Not specified** (`sdg_not_specified`) is total CEB entity expenditure minus
  reported SDGs 1–17 and reported Non-SDG actual expenditure.

The signed calculated difference includes missing reporting and source
reconciliation differences. It does not establish whether expenditure is relevant
to an SDG and is not distributed among individual goals. Source-provided x00 is
never added twice. A blank SDG year is unavailable; do not create an empty year
to match the organization dataset's selector.

CEB Standard V (March 2024 edition, printed p. 38) permits a budgetary-basis
exception to accrual reporting, subject to reconciliation with financial
statements, full operational coverage, donor-reporting consistency and consistent
use over time. The February 2026 code list's Miscellaneous sheet defines EXP as
"Expense (IPSAS/IFRS)" and BUG as "Budgetary expenditure"; the SDG CSV uses BUD
as well as historical BUG. BUD is treated as the source's budgetary-expenditure
variant. An entity may have both bases in one year (IMO in 2021); retain all
reported amounts rather than assuming the two codes duplicate each other.

Sources: [CEB Standard V](https://unsceb.org/assets/media/pages/UN-Data-Standards-for-system-wide-reporting-of-financial-data.pdf#page=39)
and [CEB code lists](https://unsceb.org/data-standards-united-nations-system-wide-reporting-financial-data/).
Small net system balances can conceal offsetting entity discrepancies. Keep
signed Not specified balances; do not discard or redistribute them as rounding.
Run `uv run python python/sdg_reconciliation.py` for all available SDG years:
it reports separate revenue and expenditure gaps and the gross entity differences
before positive and negative balances offset. Revenue sums known source amounts
using the portal's financing controls and reports missing source cells separately.

### Historical functions

Retain the exact source category **Other (combined Normative and Technical
Cooperation)** separately from the current four CEB functions. Historical totals
and trends include that category without redistribution. Comparisons spanning
the classification change are qualified. Source name variants differing only in
Specialised/Specialized spelling can share a matching key while source wording
is retained for display and traceability.

### Geographic reporting levels

The reviewed `GEOGRAPHIC_AREA_TYPES` list corrects known regions/subregions that
CEB coded **COU**. Matching permits whitespace and case variants of explicit
reviewed names; it does not fuzzy-match arbitrary locations. This prevents
**Southern Africa** and **Micronesia** from being assigned to the individual
countries South Africa and the Federated States of Micronesia.

Raw CSV files are unchanged. Prepared records retain the original reporting code
in `source_location_type`; geographic exports retain source labels/codes and
correction information. The correction changes the reporting-level breakdown,
not the signed total. Existing classifications outside the reviewed correction
remain source observations. Conflicting parent-region labels are preserved with
source-region metadata and a conflict note. When country records merge by ISO3,
`sourceRegions` retains every parent with its signed total and entity amounts.
Competing parents leave `sourceRegion` null and place the country in
**Unresolved geographic classification**, rather than assigning the combined
amount to the first parent. Unresolved display grouping does not silently
reassign the record to another named region. Ambiguous and unresolved locations retain their
money without being guessed into a country. Regional and global amounts are
not distributed among countries.

Country labels are resolved to ISO3 using `country_converter` for map/sidebar
lookup. Country-only exports use the converter’s short names and round aggregate
amounts to cents; geographic marker exports retain source labels apart from
explicit encoding, terminology and reviewed region-name normalization. The agreed Taiwan terminology override
also applies to geographic labels. Contributor and location naming conventions
otherwise remain separate. Display marker positions are navigation aids, not
source evidence for expenditure at a coordinate or territorial boundaries.
Existing regional/fallback placements remain illustrative display metadata.
The map shows the global amount in a box beside the map, not at a map position.

### Independent dimensions and presentation

Organization revenue by contributor and organization expenditure by location,
function and goal remain independent reported dimensions. A flow chart does not
trace a donor's money to a country or SDG. No donor × country, donor × SDG or
SDG × country allocation is constructed through proportional splitting. UNINFO
cross-dimensional information is separately identified as UNINFO.

All displayed source amounts are nominal USD; CPI adjustment is disabled. The
notes published by CEB appear, in a section that opens, on About and in "About
the data" on every CEB data page. Data pages link to About and keep
selected-year data details locally. The general CEB note includes the source's Kosovo qualification; there is no separate
Kosovo-specific notice on individual records.

### Pipeline and checks

- Step 06 exports CEB-only organization expenses.
- Step 07 exports organization, country and SDG views.
- Step 18 exports organization function totals.
- Step 19 exports independent reported flow dimensions and signed differences.
- Step 20 exports geographic records at their reporting levels.
- Step 21 exports the jointly reported function/geography dimension.
- Step 99 derives available years from exports when coverage changes.

Run `uv run python -m unittest discover -s python/tests` and applicable frontend
checks. Tests preserve signed source amounts, source classifications, non-goal
SDG distinctions, historical functions, valid organization aliases, reporting
parents and unavailable-year semantics. Do not assert geographic/entity equality
beyond the source's own reported precision and coverage.

## CEB revenue processing

### Inputs and authoritative totals

All available historical years use the current CEB release. The source register
`public/data/ceb-source.json` records the actual retrieval information, hashes,
coverage, missing amount cells and differences between source presentations.
Available export years come from validated inputs and the manifest, not fixed
year constants.

| File | Use |
| --- | --- |
| `revenue.csv` | Entity × year × main-financing-type controls |
| `revenue_government_donors.csv` | Reported government donor detail |
| `revenue_non_gov_donors.csv` | Reported non-government detail, with partial historical coverage |
| `revenue_contrib_type.csv` | Reported contributor-category controls where available |
| `revenue_by_financing_instruments_and_government_contributors.csv` | Source detail retained for independent checks |

Revenue controls are the sums of reported amounts in `revenue.csv`, grouped by
organization, year and main financing type. Source blanks remain unchanged;
a group with no reported amount fails validation. Signed adjustments retain
their signs. Source-only observations before system-wide revenue controls remain
partial records and are not published as complete system totals.

### Printed-report controls and reviewed corrections

The CEB data files can differ from the tables printed in the CEB
financial-statistics reports to the General Assembly. `data/ceb/printed-controls.csv`
holds the latest printing of each organization × year cell of the revenue table
by financing type (Table 2, or Tables 2C and 4 where they print the cell later;
a printed dash is a control of 0) and of the expense table (Table 3A), from
A/67/215 to A/81/408. Peacekeeping expenses for 2011–2013 are not printed and
have no control. `data/ceb/printed-detail-controls.csv` holds the printed cells
of USD 50 million or more of Table 2A (earmarked revenue by government
contributor) from 2013; the data files have no government detail for 2011–2012.

After the exports, step 07 compares the published figures with these cells.
Printed cells are in thousands: CEB rounds some and cuts others to thousands,
so a cell matches when the difference is USD 500 or less, or when the printed
value is the published value cut to thousands; a total matches within USD 3,000.
Each other difference must be in the reviewed lists
`data/ceb/printed-control-differences.csv` and
`data/ceb/printed-detail-differences.csv`, with both values, a class and a
reason. An unlisted difference, or a listed difference that changed or
disappeared, stops the pipeline. The listed differences keep the values of the
data files. Their classes: the data file differs from the latest printing;
the data file keeps an earlier printing (restatement); another split between
financing types with the same total; UNRISD inside the UN Secretariat in
2017–2018; an out-of-date printed total (IFAD 2011); differences under USD 2,000;
and one suspect printing (UNOPS 2011, below).

Only clear errors in the data files are corrected, in step 02, from
`data/ceb/reviewed-source-corrections.json`, and only where an officially
issued CEB report gives the value with certainty. Each correction cites the
printed source and must match the raw rows exactly, or the step fails. Rows
that are withheld become unknown, not deleted, and are listed in
`data/ceb/clean/withheld_rows.csv`:

- 2015 government contributions to IAEA, UNIDO, UN Tourism, ICAO, IMO, ITU,
  WIPO, WMO and WTO, other than assessed contributions (391 rows): the rows are
  in the organization's own currency although they are labelled USD. A/71/583,
  page 10, states that CEB converts the amounts of organizations that report in
  another currency at the year-end UN operational rate of exchange, and names
  the currency of each: euro (IAEA, UNIDO, UN Tourism), Canadian dollar (ICAO),
  pound sterling (IMO) and Swiss franc (ITU, WIPO, WMO and WTO; also ILO and
  UPU, whose 2015 rows are already in US dollars). In 2014 and 2016 the raw rows
  of these organizations equal the printed Table 2A cells. All 391 rows are
  converted (action `convert_currency_rows`): amount = raw amount / rate, with
  one rate per currency in units per US dollar: EUR 0.914, CAD 1.385, GBP 0.675,
  CHF 0.991. Each rate comes from the printed rows of A/71/583, Table 2A
  (pages 15–42, thousands of US dollars): the rates at which every printed row
  of the currency (cells of more than USD 500) is reproduced within USD 500
  form a narrow interval, and the rate is the only value with three decimals,
  the precision of the UN operational rates, in it. The 358 rows with a printed
  cell then reproduce it within USD 500 (largest difference USD 499); each
  keeps its page. 33 rows have no printed value and are converted at the same
  rate, each with its reason: 23 WMO un-earmarked rows (Table 2A prints
  earmarked contributions only; USD 6.51 million), 8 rows where the print has a
  dash (each converts to less than USD 500), and WTO from Sweden and
  Switzerland (USD 1.25 million), where the printed cells (page 38) have a
  wider scope than the raw rows, as in 2014, when the raw rows are in US
  dollars. Step 02 fails if the raw rows, a rate, a converted amount or a
  printed value changes, or if a printed row is not reproduced.
- FAO 2016, Ecuador: a second earmarked row of USD 130.9 million has no printed
  counterpart (A/73/460, Table 2A, page 21, prints USD 0.56 million, equal to the
  other row). It stays unknown.
- UN Secretariat 2016, assessed: the raw file has two Australia rows
  (58,146,547 and 17,985,774) and no Austria row. A/73/460, Table 6, page 75,
  prints Australia 58,147 and Austria 17,986 thousand; the second row is
  Austria's (action `set_donor`: the contributor changes, the amount stays).
- WTO 2018, assessed: the row of 5,991,767.98 is under the Democratic People's
  Republic of Korea, and the Republic of Korea has no row. A/75/373, Table 6,
  prints 5,992 thousand for the Republic of Korea (page 106) and a dash for the
  Democratic People's Republic of Korea (page 85) (`set_donor`). The
  un-earmarked row of the same name (299,641.34) has no printed table and stays.
- PAHO 2016, assessed: the raw government rows add up to USD 106.1 million;
  the PAHO assessed control is 102.4 million. A/73/460, Table 6 (pages 75–123),
  prints PAHO 2016 assessments that add up to the control (102,389 thousand)
  and equal the 2017 amounts. Eight rows differ from the print (Argentina, which
  adds the 2015 arrears; Aruba, Brazil, Colombia, Costa Rica, El Salvador,
  France and the United States) and get the printed values (`set_amount_rows`).
  Curaçao, Puerto Rico, Sint Maarten, Suriname and Venezuela have printed
  amounts but no raw row; no row is added.

The organization controls do not change; the unknown amounts are in the
Unattributed balance. Owner decision (December 2026): the site and the data
downloads show no notes on CEB data quality. There is no note on withheld rows,
on differences from the printed reports, on negative category totals or on
missing contributor records, and the panels do not repeat blank-cell counts.
The reviewed lists below are internal records for the build check.
`ceb-printed-differences.json` and its panel notes were removed. The record
of reviewed differences: the UNEP 2021
financing-type split (printed un-earmarked USD -5.4 million and earmarked
USD 489.5 million against 88.2 and 400.0 million in the data files; the
total agrees, and which split is right is not known), ITC 2025 (the printed
tables have a dash; CEB added ITC's 2025 data to the data files on
20 November 2026, and the note says that the report prints no figure), the UNICEF 2016
restatement (A/73/460, Table 2, note h), UNFPA 2022 (A/79/494), United States
to UNFPA 2024 (CEB's Table 2A data USD 118.3 million against 195.9 million)
and UNOPS 2011 (below). None of these has a note on the site.

A reported category total can be a large negative amount, for example
**Other contributors** at WHO in 2024 (USD -514.7 million) and at the UN
Secretariat in 2025 (USD -347.1 million of assessed contributions). The other
contributor rows of that financing type, mostly assessed amounts reported by
Member State, add up to more than the organization's revenue of that type
(UN Secretariat 2025: USD 3,754.2 million against assessed revenue of USD
3,407.1 million), and the negative category carries the difference. The
signed category total is shown as reported, without a note.

The CEB contributor data have no row for **Côte d'Ivoire** in 2013–2017 under
any spelling (45–55 rows a year from 2018). The contributor panel shows the
general text that no contribution data is available for that year.

Other source issues that the issued reports do not resolve stay as the data
files give them; `notCorrected` in the corrections file lists them with the
reason. FAO and IMO 2015 assessed rows of Cabo Verde, Cambodia, Cameroon and
Canada are rotated by one name, and A/71/583 (Tables 5 and 6) prints the same
rotation. Peacekeeping 2014 assessed rows of Cabo Verde and Cameroon do not
continue their series, and no issued report prints peacekeeping assessments by
member for 2014. FAO 2018 (Ukraine, United Arab Emirates and others) and FAO
2023 assessed rows differ from Table 6, but the raw rows add up to the printed
Table 4 control while Table 6 is on another basis, so the value on the basis of
the data files is not printed.

UNOPS 2011 expenses are not corrected. The data files give USD 76.0 million,
as in the first printing (A/67/215). A/69/305 and A/71/583 print UNOPS 2010
and 2011 at exactly ten times the first printing (654,280 and 760,420
thousand), but UNOPS 2011 revenue (USD 77.5 million) and its location detail
(USD 72.3 million) agree with the data files. The difference is a reviewed
difference and an open question.

`public/data/ceb-source.json` lists the applied corrections under
`reviewedCorrections`.

### Organization identity and reporting scope

The shared organization map uses adjusted labels consistently: `UN` → **UN
Secretariat**; `UN-DPO`/`DPKO` → **Peacekeeping Operations**; `UNHABITAT`/
`UN-HABITAT` → **UN-Habitat**; `UNWOMEN`/`UN-Women` → **UN Women**;
`UNWTO` → **UN Tourism**. Raw source codes remain available.

CEB's `DPO` alias resolves to the peacekeeping aggregate only in the relevant
CEB paths. The Secretariat department code `DPO` has a different scope and is
not globally renamed. Contributor detail is joined to the explicitly reported
recipient and same-year revenue controls. For the UN Secretariat, the donor
source recipient is `UN` and its Secretariat units (below). Independently reported units retain their own identity.
Source category totals explicitly reported under `UN` supply the category
controls, and missing contributor detail is reconciled through signed balances.
Full reporting-unit detail remains available in the tracked raw files.

The non-government contributor file also has records for Secretariat units
(`UN-OCHA`, `UN-OHCHR`, `UN-UNDRR`, `UN-UNIDIR`, `UN-UNRISD`, `UN-DCO` and
others in `CEB_SECRETARIAT_REPORTING_UNITS`), and in 2017–2018 the government
and non-government files have `UNRISD` rows while UNRISD has no revenue
control of its own (it reports through `UN` in those years). These units have
no control of their own, so their rows count under the UN Secretariat
(`select_contributor_reporting_entities`, owner decision of December 2026).
The download keeps the unit code in the source-code field. The UN
Secretariat totals do not change; the rows reduce its **(not itemized)** and
**Unattributed** balances by the same amounts.

Where CEB reports a contributor-category control for the UN and the rows
labelled `UN` alone already equal it (within USD 1), the unit rows of that
category and financing type repeat amounts inside the `UN` rows and are not
counted again (`drop_secretariat_unit_duplicates` in step 03). This applies
only in 2025: 9 rows, USD 5,202,846.17 (European Union to UNDRR 1.53 million
and UNIDIR 1.38 million; private sector to UNDRR 0.99 million, UNIDIR 0.20
million and UNRISD 0.96 million, earmarked; private sector other revenue to
UNRISD 0.13 million, and three amounts under USD 0.01 million). The other 2025
unit rows fill categories that the `UN` rows do not (World Bank Group 4.11
million, MPTF Office 1.06 million, Asian Development Bank 0.05 million).

Amounts moved to the UN Secretariat: 2017 USD 1.90 million (UNRISD), 2018
56.22 million, 2020 390.53 million, 2021 282.35 million, 2022 831.92
million, 2024 13.67 million and 2025 5.23 million. European Union
contributions to the UN Secretariat are now USD 78.23 million in 2020, 67.27
million in 2021 and 96.67 million in 2022 (before: 10.58, 14.64 and 10.29
million). The printed T2A cell for Germany to the UN Secretariat in 2018
(A/75/373) shows UNRISD separately; it is a reviewed scope difference.

The same rule applies to geographic expenses and the expenditure flows: UNRISD
2017 (USD 2,046,362: Switzerland 1,986,362, global 60,000) has no expense
control of its own and no published parent in that year's expense file, so it
counts under the UN Secretariat, whose 2017 total already contains it
(`resolve_geographic_reporting_entities`). The source code stays in the
source-code field.

### Contributor identities and categories

Consolidation is limited to confirmed name aliases and the user-approved generic
private label:

| Source labels | Common label |
| --- | --- |
| World Bank Group; The World Bank Group | World Bank Group |
| Gavi Alliance; GAVI, The Vaccine Alliance | GAVI, The Vaccine Alliance |
| Global Fund to Fight; The Global Fund | The Global Fund |
| Multi Donor Trust Funds; Multi Donor trust funds | Multi Donor Trust Funds |
| Private Donors; Private donor; Private Sector | Private Donors / Private Sector |
| UNDP; United Nations Development Programme; Programme des Nations Unies pour le Développement (PNUD)/The United Nations Development Programme (ITC 2025) | United Nations Development Programme |
| IOM (PAHO 2024); Organizacion Internacional para las Migraciones (OIM)/International Organization for Migration (ITC 2025) | International Organization for Migration |
| United Nations; United Nations Secretariat (ITC 2025, CEB contributor file only) | United Nations |
| Miscellaneous (2014–2017); MISC (2025) | Miscellaneous |
| BLOOMBERG PHILANTHROPIES; Bloomberg Philanthropies | Bloomberg Philanthropies |
| AFRICAN EXPORT IMPORT BANK (ITC 2025) | African Export-Import Bank |
| SWISS CONTACT (ITC 2025) | Swisscontact |

In the current CEB contributor file, the generic private donor label is
**Private Donors** in 2015–2021 and 2023–2024, **Private donor** in 2022, and
**Private Sector** in 2025. These labels share the display name above while
reported amounts and observation-level contributor categories are preserved.

**USA National Committee** remains one contributor across recipients. The
source label covers the United States national committees of several
organizations (UNICEF, UN Women and UNRWA, 2016–2021), so it is not merged with
**United States Fund for UNICEF** (2022). The government label **JUNIOR
PROFESSIONAL OFFICERS PROGRAMME** (UNFPA) keeps its source category; it is not
reclassified as an aggregate. **United Nations Secretariat** is mapped to
**United Nations** only in the CEB contributor data (`CEB_DONOR_MAPPING`): it
is ITC's assessed share from the UN regular budget, which CEB names **United
Nations** in 2010–2014; the trust-fund schedules use the name in their own scope. The
source label **Global Environment Facility (thru UNDP or UNEP)** (2015–2018) is
mapped to **Global Environment Facility** by the shared contributor map; the
source label stays in the contributor's source names. Other source
names are retained when no consolidation is needed. Parentheses are preserved.
Known Taiwan aliases use **Taiwan Province of China**. The known `Kosovo**`
marker is removed from the contributor name, with CEB's Kosovo note reproduced
in the shared methodology; unfamiliar asterisks are not removed indiscriminately.
Contributor and location wording are not otherwise forced to match.

Every explicit contributor category stays attached to its source observation.
There are no donor-name-based category overrides or historical category
inferences. Missing detailed categories remain unspecified, while the broad
source government/non-government scope is retained. One contributor may span
several categories, and the export must preserve those separate category amounts
instead of overwriting a donor-level category field. Category display labels use
CEB wording rather than portal-created abbreviations.

### Four financing types and historical code limits

The portal uses the four main financing types reported by CEB: **Assessed
contributions**, **Voluntary core (un-earmarked) contributions**, **Voluntary
non-core (earmarked) contributions**, and **Revenue from other activities**.
Subtype detail remains in downloaded sources rather than forming additional
portal financing types.

The [legacy-code investigation](../research/ceb-legacy-revenue-codes/README.md)
found no authoritative crosswalk for historical R05/R07–R12 contributor codes.
Their original amounts and codes remain intact. Contributor views group these
amounts in a fifth category, **Other financing instruments**, shown in gray.
Filters and legend entries appear only when the displayed data contains it.

For affected organization-years, the additive contributor ledger comprises
classified donor amounts, unresolved donor amounts, and a signed Unattributed
balance assigned to that category. The balance is organization revenue minus
all reported contributor amounts. No financing type is guessed for these amounts.
The entity revenue export's `by_type` comes independently from CEB's main revenue
file and retains its four reported types; donor rows include the fifth display
category. Both presentations retain the same organization revenue total. The
All contributors financing trend uses the four main revenue controls directly;
filtered contributor/group financing trends use the additive contributor ledger.
The internal `Unresolved` key remains stable; its user-facing label is
**Other financing instruments**. Source-code records remain in the exports and
raw data, but are not displayed in separate explanatory tables.

### Signed reconciliation

For organization-years without unresolved contributor financing, within each
controlled entity × year × main financing type:

Category labels come from `data/ceb/contrib_types_mapping.csv` (`label`; the
CEB name stays in `name`). Most labels are the CEB names. Four differ, so that
labels read clearly and do not collide with a named contributor: C04E
**Multilateral - Other institutions** (CEB: Multilateral - Others), C08A **EU
and European Commission** (CEB: Other - European Union; the named contributor
European Union stays separate), C08B **Other contributors** (CEB: Other - Other
Contributor) and C09 **Revenue from activities** (CEB: No contributor; the
label shortens CEB's own description of the code, "Revenue from activities
(not from contributors)").

1. Retain known reported government and non-government detail.
2. Where a CEB contributor-category control exists but no contributor records
   identify that category for the organization/year, retain the source total
   under its category name as a reported aggregate, e.g. **Revenue from
   activities** (CEB code C09).
   Check presence of detail across financing types, including zero, blank and
   unresolved records; a net-zero breakdown is still a breakdown.
3. Where category detail exists, calculate **{category} (not itemized)** as the category
   control minus all resolved reported detail in that category, including
   reported generic aggregates.
4. Calculate **Unattributed** as the remaining signed difference to the main
   entity/financing control.

The approach preserves reported totals, not a claim that every source
presentation agrees. A negative balance is a reconciliation difference and is
not clipped or asserted to be negative missing funding. **Private Donors /
Private Sector** contains reported records; **Private Sector (not itemized)** is
the calculated C06 balance. Do not infer category or financing allocations to erase a
source discrepancy.

Reported named contributors, reported aggregate buckets, and calculated balances
are represented distinctly. Aggregate records remain visible and explorable by
recipient and year. Calculated balances remain visible with an explanation and
are not presented as named institutions. Per-category contributor amounts and
unresolved-financing observations are retained in exports so that a shared donor
identity cannot overwrite source classification.

### Validation and exports

The pipeline validates controlled totals, signed balances, source categories,
financing coverage, reporting-unit relationships and observed years. The donor
contract preserves `categories` and `categoryContributions` per source category,
`record_kind` for reported named/aggregate/calculated entries, and separate
`unresolvedContributions`, `unresolvedTotal`, `financingIncomplete` and
`unresolvedFinancingRecords` where a known donor amount has no supported main
financing allocation. Unresolved records retain source code, source entity,
amount, category and source-row reference. Category-specific trend series remain
separate from whole-contributor series. Donor,
entity-revenue and contributor-trend exports derive from the same validated
records. Finite known records for eligible reporting units remain included;
source missingness and unavailable reports are disclosed. Independent source tests must test classifications as well
as numerical reconciliation: a balancing residual alone cannot prove attribution.

Rebuild CEB inputs and dependent exports through steps 02, 03, 05 and the relevant
expense/flow stages, followed by 99 when coverage changes. Run
`uv run python -m unittest discover -s python/tests` and the applicable frontend
checks after changing the export contract.

## Assessments, receipts and outstanding balances

The [CEB assessments and receipts](<https://unsceb.org/assessments-voted-assessments-received-current-year-and-prior-years-assessments-received/>) report assessments and receipts in nominal US dollars for the organizations and contributors covered. The portal keeps these figures separate from assessed revenue in CEB Financial Statistics. The trend over time shows 2020–2025. The details by contributor and organization show 2024 and 2025. The portal sums the reported amounts for each measure, including payments on rows with blank assessment amounts. Blank values are unknown. In the details, a total is marked partial if some observations are missing. The Committee on Contributions publishes regular-budget payment dates in its [honour rolls](<https://www.un.org/en/ga/contributions/previous_honourrolls.shtml>).

The organization and contributor views use the same assessment observations, grouped by organization or by contributor. Unknown payment amounts are calculated for each contributor and organization before aggregation. The treemap uses assessed amounts to size tiles and can expand them to show positive earlier-year payments. The list and totals include reported amounts that have no tile area.

After the exclusion below, the views cover 26 to 29 organizations a year. Changes over time can reflect differences in reporting coverage.

The portal excludes IRMCT in all years from assessments, payments and outstanding-balance displays, because its payment data is unavailable. In earlier years, some payment amounts are not reported for some contributors to some organizations. In each year they concern less than 0.6% of total assessments. The trend does not show these amounts.

Totals sum the organizations’ reported figures.

The reported trend shows receipts in the year CEB records them, with payments toward that year and earlier years shown separately. CEB groups earlier-year receipts together by year received.

Peacekeeping budgets run from 1 July to 30 June, and assessments are issued separately for each operation, at different times in the year. Contributions for peacekeeping are due within 30 days of receipt of the assessment letters ([A/80/440, para. 10](<https://documents.un.org/api/symbol/access?s=A/80/440&l=en&t=pdf#page=5>)). The Secretary-General notes that “owing to the unpredictable amount and timing of peacekeeping assessments throughout the year, it can be difficult for Member States to remain fully current with them” ([A/75/387, para. 11](<https://documents.un.org/api/symbol/access?s=A/75/387&l=en&t=pdf#page=4>)). CEB reports peacekeeping by calendar year. The share paid towards peacekeeping, and contributors’ totals that include it, can therefore differ from 100% also for Member States that paid in full.

Reported outstanding assessments come from Table 7 of CEB’s reports on the budgetary and financial situation of the UN system. They include current and prior assessment years. The portal preserves CEB’s reported amounts and displays the original table footnotes for the selected year below the charts. A separate organization-filtered trend shows reported balances for 2020–2025, with reporting dates and source citations in tooltips. IRMCT is excluded throughout this trend. Missing balances remain gaps, and separate reported balances are shown as separate points without connecting them across reports.

Outstanding-balance sources: [A/77/507 (2020–2021)](<https://unsceb.org/assets/media/reports/report-3755-A77507-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-5-Oct-2022.pdf#page=140>), [A/79/494 (2022–2023)](<https://unsceb.org/assets/media/reports/report-3825-A79494-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-2024.pdf#page=29>), and [A/81/408 (2024–2025)](<https://www.unsceb.org/assets/media/reports/report-3983-A81408-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-2026.pdf#page=28>).

## Notes published by CEB

Source: [CEB Financial Statistics](<https://unsceb.org/statistics/financial-statistics/?tab=revenue>)

1. The revenue and expenses amounts reflect data as reported by organizations in their respective financial statements, without adjustments for revenue and/or expenses associated with transfers of funding between UN organizations.

2. Data and charts are updated annually, on conclusion of individual management survey reporting cycles, figures are quality assured and validated with the organizations’ audited financial statements wherever possible.

3. The data presented include additional six entities (CTBTO, ICC, UNCDF, UNFCCC, UNRISD, UNSSC) from 2017, three more entities (OPCW, UNITAID, IARC) from 2018, from 2019, (ITLOS) and two more from 2021 (UNCCD, ISA).

4. 2023 revenue by contributor data does not include contributions to IRMCT.

5. Chinese Taipei is WTO terminology for the territory referred to by the United Nations as Taiwan Province of China. Please also refer to the official announcement by WTO at [https://www.wto.org/english/news_e/pres01_e/pr253_e.htm](<https://www.wto.org/english/news_e/pres01_e/pr253_e.htm>)

   Portal terminology note: [The United Nations name, Taiwan Province of China, is used on this site.]

6. References to Kosovo shall be understood to be in the context of Security Council resolution 1244 (1999).

## Processing and presentation

The UN System pages use CEB Financial Statistics, compiled from financial information reported by UN organizations. We use the latest release, including revisions to earlier years. Amounts are in US dollars at the prices of the year reported.

CEB totals include transfers between UN organizations, so combined amounts can count the same funding more than once. Reporting coverage and source revisions affect comparisons over time. Missing observations and blank amounts remain unavailable.

### Names and grouping

We standardize contributor and organization names and use readable labels for organization codes. Geographic records are grouped for display using UN M49 regions, with reviewed corrections to location names and reporting levels.

### Revenue and contributors

We combine reported revenue totals with the available contributor and financing breakdowns. Differences between a total and its identified contributors appear as a balance within a known contributor category, labelled “{category} (not itemized)” (for example “Government (not itemized)”), or as Unattributed. These calculated balances can be positive or negative. Historical financing instruments not matched to the four main categories are grouped under Other financing instruments.

### Expenditure

We use reported organization totals and their geographic, function and SDG breakdowns. SDG figures include expenditure reported on accrual and budgetary accounting bases. Non-SDG is a reported category; Not specified is the calculated difference between total expenditure and the reported SDG and Non-SDG amounts. Functions retain the earlier classification before the change in 2018.

### Charts

Negative amounts remain in totals and details; treemap areas show positive amounts. Flow diagrams place each organization’s contributor breakdown alongside its expenditure breakdowns.

## 2025 SDG and geographic review

WMO’s $88,660,000 Non-SDG record closely matches its final regular budget. The underlying survey entry is needed to confirm its basis. The portal retains the reported Non-SDG figure.

IOM’s reported SDG and Non-SDG amounts together exceed its organization expenditure by $106,300,000. The bridge between budgetary and accrual expenditure leaves the excess unexplained. The negative Not specified balance shows the difference.

Function-by-geography figures use CEB’s E06 expenditure records. Function attribution is incomplete before 2020; amounts without a reported function stay under Function not reported. We do not infer functions from separate totals. Areas show positive totals; negative amounts remain in the reported totals. Flow ribbons show positive net connections, while node edges retain signed totals.

Geographic totals use E06. In 2025, UNHCR’s financing detail shifts about $12,530,000 between two global locations while their combined amounts agree within cents. The IMO financing detail also differs by location. The geographic view uses the reported location totals for both organizations.

[Download the CEB geographic source data](<https://unsceb.org/assets/data/FS/expenses_by_country_region_sub_agency.csv>)
