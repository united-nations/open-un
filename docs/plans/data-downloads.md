# Data downloads

Status: agreed, 2026-12-13.

## Goal

Each in-scope data page offers a download of the data that the page shows:

- **Official source**: a link to the data owner's page. Authoritative, in the source's format.
- **Open UN files**: Excel (styled), CSV (in a ZIP with a README) and JSON. Same content as the page. Open UN names, Open UN calculated balances, not authoritative.

The disclaimer, the source credit, the citation advice and the page's reading notes go into every file.

## Settled decisions (user, 2026-12-13)

1. Scope: the five CEB System pages, Assessed Contributions, and all Secretariat pages except Peace Operations. Out of scope: Pooled Funds (MPTF, OCHA), staff, UNINFO, Peace Operations. These pages get no Open UN files and no download button. Secretariat extracted figures are verified separately.
2. Calculated rows stay, with a required `row_type` column.
3. CSV ships in a ZIP with `README.txt`. Excel has an About sheet first. JSON has a `metadata` object.
4. Files are made at build time (see A below).
5. One download for each page, all years, long format (one row for each observation, with a year column).
6. Content is what the page shows, at its finest level. No internal helper fields. Each row has the Open UN name and the source name or code.
7. Full nominal USD, not rounded. Negative values stay negative. Missing is blank, never 0. Excel uses `#,##0` with frozen header and filters.
8. A "Download data" call to action in "About the data". It opens the `@un-eosg/ui` `Modal` with the source links and the three Open UN formats, and explains the difference.
9. Downloads follow the feature flags of the build profile.
10. Reviews: plan review, then an accuracy review and a usability review (Playwright for the browser part).

Terms of use: the user accepts the risk (the old open.un.org already offered downloads).

## Decisions after plan review (user, 2026-12-13)

A. **Node build step, before `next build`.** It imports the page's own `src/lib` code (with `moduleAt`). First, move the page rules that are now in `.tsx` components to `src/lib`, with no change in behaviour: `buildRows` (PeacekeepingBudgetView), the `volume_i` trust-fund filter (BudgetTreemap), the reading-note bullets (Methodology). The step clears `public/downloads/data/`, reads `SITE_VARIANT`, writes the files and an `index.json` (sizes, variant, input hashes). A check after the build compares the variant with `.next/site-variant.json`. Files are git-ignored.

B/C. **Budget trees as published.** One row for each node, stage and year: `stage`, `node_id`, `parent_id`, `level`, `path`, `is_leaf`, `regular_budget_usd`, `other_assessed_usd`, `extrabudgetary_usd`, `all_sources_usd`, `{funding source}_children_sum_usd`, `{funding source}_children_difference_usd`, `source_edition`, `source_document`, `separate_budget`, the printed `entity`. Only `budget-ppb-{stage}-YYYY` and `budget-pko-{stage}-YYYY`. A separate `sources` table: `node_id, stage, funding_source, document_symbol, url, pdf_page`. The modal and the README say that the page's "By entity" view is an Open UN projection that the file does not include. Rule: do not add across stages or levels.

D. **Source codes in the pipeline.** The CEB export scripts add `source_code` (organization) and `source_names` (contributor spellings) to each row of the existing JSON files. Regenerate the CEB files; the diff must add fields only. If any other value changes, stop and report.

E. **CEB assessment data: 2024 and 2025 only, on every view** (main charts, trends, sidebars) and in the downloads. One shared first-year constant. Data files stay.

Review fixes accepted:

- Years come from the page's own year logic (`pageYears`), not the manifest alone. Peacekeeping uses cycle keys.
- Each registry table has an optional `flag` (for example `regularBudgetOutstanding`). Flag tests use the public and extended profiles (landing has no portal).
- `assessment_rate_percent` with format `0.000`.
- Trust-fund contributions: adjustments and the residual are rows; test against `statement_total_usd`.
- `row_type` uses the data's `record_kind` words (`reported_named`, `reported_aggregate`, `calculated_balance`) plus `derived_total` and `memo`.
- "Other financing instruments": label `Unresolved` rows, R-codes in the source-code column, no `unresolvedContributions` (double count). No `financing_incomplete` column: the `Unresolved` rows already show it.
- README names the overlaps: CEB assessments of "UN Secretariat" and "Peacekeeping Operations" overlap the Secretariat assessment files; trust-fund flows include MPTF transfers.
- `location_expenditure` from `geographic-expenses` only, with `reporting_level`.
- Data version: each dataset's `as_of` / `retrievedAt` plus an input hash, not the git commit.
- Peacekeeping assessments: gross, net and tax equalization.
- Amounts written to the cent, to remove float noise. Columns `amount_usd`, `amount_chf`. Each sheet is a named Excel table.
- File names use the full route: `open-un_secretariat_programme-budget_contributors.xlsx`.
- The "spending" test covers Open UN headers and text only, not source values.
- Browser test checks internal links only.
- One column dictionary, rendered into all three formats.

Open for later: what happens to `public/downloads/legacy` at launch.

## Page tables

Row counts are for all years in the manifest.

| Page | Tables | Rows |
| --- | --- | --- |
| /system/organizations | `organization_finance` (expenditure; revenue by the four CEB financing types) | 2.6k |
| /system/contributors | `contributor_revenue` (from `categoryContributions`, so a contributor with several categories is split as on the page) | 101.6k |
| /system/locations | `location_expenditure`; `function_by_location_level` | 36.4k; 126 |
| /system/functions | `function_expenditure` | 1k |
| /system/goals | `goal_expenditure` (with the accounting basis of each reported figure) | 2.6k |
| /system/contributors/assessments | `assessments`; `outstanding_assessments` (2024–2025 only) | ~9k; ~60 |
| /secretariat | `secretariat_expenditure` (records, not cells) | 2.5k |
| /secretariat/programme-budget | `programme_budget` (node × stage × year, with the document and page of each figure) | 11.7k |
| /secretariat/programme-budget/contributors | `regular_budget_assessments`; `regular_budget_outstanding` | 1.5k; 1.7k |
| /secretariat/peacekeeping-budget | `peacekeeping_budget` | 2.9k |
| /secretariat/peacekeeping-budget/contributors | `peacekeeping_assessments` | 8.5k |
| /secretariat/trust-funds | `trust_fund_expenses` (funds; `volume_i` only while `additionalTrustFunds` is off) | 1.3k |
| /secretariat/trust-funds/contributors | `trust_fund_contributions` (contributor × fund × flow) | 13.5k |

### `row_type` values

- `reported`: a named figure as the source reports it.
- `reported_aggregate`: a bucket that the source reports (for example "Private Donors / Private Sector", Non-SDG).
- `calculated_balance`: Open UN calculates it so that parts equal a reported control ("Unattributed", "{category} (not itemized)", SDG "Not specified").
- `derived_total`: Open UN adds reported parts (for example tree totals with basis `derived*`, entity totals in trust funds).
- `memo`: a control figure that is not additive with the other rows (for example a published total that differs from the sum, an unitemized amount).

### Rules for each table

- Use years from `manifest.json`, not a file glob.
- Use the same display scope as the page: drop IRMCT, and ICAO 2024, from assessments; `volume_i` trust funds; peacekeeping rows from `buildRows` (accounts replace their mission node, so UNMISS 2023 is not counted twice); in-kind as `memo`.
- Keep rows with zero and negative amounts. Pages hide them in tiles but count them in totals.
- Keep the source key and add the display label where they differ (financing instruments: "Voluntary un-earmarked" → "Voluntary core").
- Fiscal-year data: columns `cycle` ("2024/25"), `cycle_start`, `cycle_end`. No single calendar year label.
- CHF: export `chf_amount`, `chf_per_usd`, `rate_source` next to the USD figure. Do not convert again.
- Contributors 2011–2012: the README says that government revenue is in Unattributed for these years.
- Headers say "expenditure", never "spending".

## File contents

File names: `open-un_<page-slug>.xlsx`, `open-un_<page-slug>_csv.zip`, `open-un_<page-slug>.json`. Stable URLs; the date is inside.

**README and About sheet** (one text source, made from `content/notes`):

1. Title and page URL.
2. Data owner and source links; source retrieval dates (for example `ceb-source.json` `retrievedAt`).
3. Disclaimer: the `disclaimer` note in full, plus `extraction-notice` where the page shows it.
4. How to cite (`how-to-cite`).
5. The page's reading notes (the same bullets as in `Methodology.tsx`; move them to shared data so the page and the files cannot drift).
6. `row_type` definitions; "do not add rows across tables, levels or files".
7. Column dictionary for each table.
8. Generated date and Open UN data version (git commit).

**Excel**: About sheet first (wrapped text, wide column), then one sheet for each table. Header row bold and frozen, filters, column widths, `#,##0` for USD (full value kept), `0.00%` for rates, ISO dates.

**CSV**: UTF-8 with BOM (so Excel shows accents), comma, header row, blank for missing. One CSV for each table, plus `README.txt`.

**JSON**: `{ "metadata": {…README fields…, "columns": {…}}, "tables": { "<name>": [ {…}, … ] } }`. Numbers as numbers, missing as `null`.

## Interface

- `PageFaq` gets a `download` prop. "About the data" shows a "Download data" call to action next to the "Explore …" buttons, in the same style.
- It opens the `@un-eosg/ui` `Modal`:
  - "From the source": the page's `explore` links. "Authoritative figures, in the source's own format."
  - "Open UN files": Excel, CSV (ZIP), JSON, each with file size. "The figures on this page, all years. Open UN names, calculated balances marked. Not authoritative."
  - A link to the disclaimer.
- Update the FAQ `download-data`. Mark the internal note `downloads-per-chart` as done.

## Build and profiles

- A registry (`src/lib/downloads/registry.ts`) lists each page, its tables and its route. A page gets a download only if its route is enabled in the build profile. Nothing for staff, UNINFO, Pooled Funds or Peace Operations.
- Data behind a disabled flag (for example `regular-budget-vintage-estimate.json`, `secretariat-xb-contributors.json`, `separate_entities` trust-fund nodes) never goes into a file.

## Tests

Node tests (`src/lib/tests/downloads*.test.mjs`):

- For each table and year, sums agree with the controls in the data: CEB revenue `by_type` and `by_donor` totals, donors = entity revenue, SDG keys and functions = entity expenditure, overview records = `meta.total`, programme budget root = sum of parts (known exception expenditure 2025: 100 USD), peacekeeping rows = `meta.total`, trust funds = root, trust-fund flows = `meta.contributor_total_usd`, regular-budget assessments = `meta.assessment_total`, peacekeeping assessments + unitemized = `meta.total_net_assessment`.
- Negative and zero rows are present; missing values are blank or null, not 0.
- Every file has the disclaimer, the source, the citation and the page's notes.
- No header or text uses "spending" or "workbook".
- The public profile has no file for a disabled route.

Browser test (Playwright, `tests/browser/downloads.mjs`): the button is on each in-scope page and absent elsewhere; the modal opens and closes with the keyboard; every link answers 200; the files download and parse.

## Reviews

1. This plan: one independent reviewer.
2. After the build: an accuracy reviewer (recalculates totals from `public/data` without our code, checks signs, blanks, scopes) and a usability reviewer (opens the files in openpyxl and pandas, reads the text, drives the modal with Playwright).

## Risks

- Users add files or levels together. Mitigation: `row_type`, `level`, README warnings.
- The page logic changes and the export does not follow. Mitigation: the export imports the page's own `src/lib` functions (decision A1) and the control tests.
- Large files: contributors is about 10 MB CSV, 4 MB Excel. Acceptable.
