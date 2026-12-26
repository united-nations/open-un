![WIP](https://img.shields.io/badge/status-WIP-yellow)

# Open UN

**[open.un.org](https://open.un.org)**

Open UN makes financial data from across the UN System accessible through interactive visualizations. Explore who contributes, which organizations receive funding, where resources are deployed, and which Sustainable Development Goals they support.

## Features

- UN System
  - **Contributors** — Treemaps and trends showing government and donor contributions by financing instrument
  - **Entities** — Expenditure breakdowns for 48+ UN organizations
  - **Countries** — Interactive world map with geographic expenditure data
  - **Functions** — Expenditure treemap and compact trends across the four CEB functions
  - **Goals** — SDG expenditure treemap; annual snapshots are not directly comparable
- UN Secretariat
  - **Regular-budget contributors** — Member State assessments and paid-in-full status
  - **Overview** — Resources by department, office, mission and priority, from the
    compilation for the Secretary-General's annual report
  - **Programme Budget**, **Peacekeeping Budget** and **Extrabudgetary** — Separate
    pages from the budget documents and the trust-fund schedules

The Functions and Goals tabs use separate routes (`/system/functions/` and
`/system/goals/`). Function deep links shared on the former combined Goals page
continue to open on Functions. A function-by-financing-mechanism chart is deferred:
the current CEB function expenditure export does not report that cross-dimension,
and organization revenue proportions are not treated as function financing.

## Site variants

The same branch supports three build profiles, configured centrally in
`config/features.json`:

- `landing`: a homepage-only teaser that announces the portal and serves the
  preserved legacy datasets; all System, Secretariat and About routes are disabled.
- `public`: the main portal, deployed to open.un.org (GitHub Pages), including
  outstanding regular-budget assessments; UNINFO is disabled.
- `extended`: every feature flag enabled, including UNINFO, outstanding regular-budget
  assessments, additional trust funds, Peace Operations, sorting controls, entity
  impacts. The function/geography plot is available in public and extended.

Set `SITE_VARIANT` to select a profile. An unset variable defaults to `public`;
an invalid value fails the build. Selection happens at build time, so changing
profiles requires rebuilding or restarting the development server.

```bash
SITE_VARIANT=landing pnpm build
SITE_VARIANT=public pnpm dev
SITE_VARIANT=extended pnpm dev
SITE_VARIANT=extended pnpm build
SITE_VARIANT=extended node scripts/check-feature-export.mjs
```

The `routes` map associates route prefixes with their flags. Page flags govern
the entire route subtree, Secretariat navigation, and homepage shortcuts.
Disabled routes return 404. Use `pnpm build` so post-export pruning removes
disabled route files (Next.js otherwise exports 404 HTML at those URLs).

The `uninfo` flag controls data loading, sidebar sections, and source disclosures
in Locations and Goals; it is enabled only in `extended`. The `additionalTrustFunds`
flag adds separately reported UNEP, UNODC, UN-Habitat and ITC data to the
Extrabudgetary page for the years that have it (2023 and 2024; 2025 without ITC). It is disabled in
`landing` and `public`: those profiles use only the Secretariat Volume I
schedules, and the page intro does not name the four entities.
The parent `trustFunds` flag controls the whole route.
The `peaceOperations` flag enables a Peace Operations subtab under Peacekeeping
Budget only in `extended`. It combines peacekeeping operations (PKO) with special
political missions (SPM); SPM are programme-budget-funded, outside the peacekeeping
budget. Source JSON remains
available regardless of the selected profile.

GitHub Actions builds and checks the `public` profile and deploys it to
open.un.org; a separate manual workflow validates the `public` and `extended`
profiles. For another preview deployment (for example Vercel), set
`SITE_VARIANT` to the profile you want, run `pnpm build`, and serve the static
`out` output.

`node scripts/check-feature-export.mjs` checks the current export against the
selected profile. With a static server running, use
`SITE_VARIANT=extended PORTAL_URL=http://localhost:8766 node tests/browser/feature-profiles.mjs`
(or `public`) to check direct URLs and UNINFO requests. Run the complete
feature browser suite against an `extended` build.

## Data Sources

| Source                                                                             | Coverage                                               | Description                                                 |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------- |
| [CEB Financial Statistics](https://unsceb.org/financial-statistics)                | Dataset-specific coverage through 2025                 | Current CEB release; audited-statement-based UN System data |
| UN Secretariat Expenditure                                                         | 2019–2025                                              | Breakdown into about 130–140 departments, offices and missions a year |
| [Programme Budget Data](https://github.com/united-nations/programme-budget-data)   | PPB expenditure 2019–2025; PKO expenditure 2022/23–2024/25, approved 2023/24–2026/27, proposed 2024/25–2026/27 | PPB hierarchy plus separately assessed mission budgets      |
| [Committee on Contributions](https://www.un.org/en/ga/contributions/)              | Regular-budget assessments and honour rolls, 2019–2026 | Member State assessments and paid-in-full status            |
| [Schedule of Individual Trust Funds](https://digitallibrary.un.org/record/4125943) | 2017–2025                                              | Audited fund statements and contributor schedules           |
| [UNINFO](https://uninfo.org/)                                                      | 2024                                                   | Cooperation Framework data for 154 countries and territories |

The Secretariat Overview uses the annual-report compilation. The Programme
Budget and Peacekeeping Budget pages use the budget documents. These sources
are shown on separate pages and are not merged, because they use different
scopes and accounting bases and peacekeeping follows a July–June fiscal cycle.
In the Overview, support-account resources are assigned to the departments that
use them, not to missions.

## CEB methodology and nominal values

[The methodology guides](docs/methodology/README.md) document source scope, processing and validation. About lists the sources, general reading notes and disclaimer. Each data page links to the original sources above its FAQ. Figure-level citations are in the detail panels.

System financial totals remain CEB-only. Contributor classifications follow the
source, reported aggregates stay distinct from calculated balances, and
unresolved historical financing records are disclosed without guessed main types.
The portal uses nominal source USD; CPI adjustment is disabled. See
[the current methodology contract](docs/methodology/ceb.md).

## Tech Stack

**Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Recharts, [UNDP Data Visualization Library](https://github.com/UNDP-Data/undp-visualization-library) (for map component)

**Data Processing:** Python 3.14+, pandas, requests

## Project Structure

```
src/
├── app/                 # Next.js app router (single-page app)
├── components/          # React components
│   ├── *Treemap.tsx     #   Interactive treemap visualizations
│   ├── *Sidebar.tsx     #   Detail panels for selections
│   ├── *TrendsChart.tsx #   Time series charts
│   ├── charts/          #   Reusable chart primitives
│   └── ui/              #   Base UI components (shadcn)
├── lib/                 # Data loading, entity/SDG/region mappings
├── hooks/               # Custom React hooks
└── types/               # TypeScript interfaces

python/                  # Data pipeline scripts (numbered, run in order)

public/data/             # Processed JSON served to frontend
├── {view}-{year}.json   #   Year-specific data per visualization
├── uninfo-countries/    #   Per-country UNINFO data (154 files)
└── manifest.json        #   Data availability metadata

data/                    # Source/intermediate data; caches selectively ignored
├── ceb/{raw,clean,fused}/ # CEB data processing stages
└── uninfo/raw/          #   Cached UNINFO API responses

docs/                    # Methodology documentation
└── research/            # Data source research notes
```

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Data Pipeline

Python scripts in `python/` fetch and process raw data into JSON. Run them in numbered order with `uv run <script>.py`.

## Documentation

See [`docs/`](docs/) for detailed documentation:

- [Data Availability](docs/data-availability.md) — What data exists for which years
- [CEB Methodology](docs/methodology/ceb.md) — Shared source notes and agreed transformation contract
- [Revenue Processing](docs/methodology/ceb.md#ceb-revenue-processing) — Source classifications, controls and signed reconciliation
- [Expense Processing](docs/methodology/ceb.md#ceb-expense-function-geography-and-sdg-processing) — CEB-only system expenses, geographic levels, functions and SDGs
- [Regular-budget Contributors](docs/methodology/programme-budget.md) — Assessment and payment-status methodology
- [Trust-fund Schedules](docs/methodology/trust-funds.md) — PDF extraction, schema, validation gates, and entity crosswalk
- [Research Notes](docs/research/) — Background research and data source analysis

## License

MIT
