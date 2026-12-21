import {
  assessmentsForDisplay,
  assessmentTotals,
  CEB_ASSESSMENT_COLORS,
} from "@/lib/cebAssessments";
import { withPrintedLabels } from "@/lib/budgetLabels";
import { CEB_ASSESSMENT_YEAR_RANGE } from "@/lib/useYearRanges";
import { UN_FUNCTIONS, type FunctionExpenses } from "@/lib/functions";
import {
  TRUST_FUND_CONTRIBUTOR_GROUP_STYLES,
  trustFundReportingData,
  trustFundScheduleGroups,
} from "@/lib/trustFundReporting";
import { FEATURES } from "@/lib/featureFlags";
import { UNCATEGORIZED_SYSTEM_GROUP } from "@/lib/entities";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { LINK_DESCRIPTIONS } from "@/components/SectionLinkCards";
import {
  getSystemGroupingStyle,
  systemGroupingTrailingRank,
} from "@/lib/systemGroupings";
import { SYSTEM_ASSESSMENTS_PATH } from "@/lib/navigation";
import { layoutBalancedTreemap } from "@un-eosg/ui/grouped-treemap-layout";
import { squarifyDense, type Rect as TreemapBounds } from "@/lib/treemapLayout";
import { pooledFundColor } from "@/lib/pooledFunds";
import { OCHA_TYPES } from "@/lib/ochaFunds";
import { HOME_MAP_LAND_PATH, projectHomeMapPoint } from "@/lib/home-map";
import { getFinancingInstrumentColor } from "@/lib/financingInstruments";
import { fundingShade } from "@/lib/budgetGroupings";
import { SDG_COLORS } from "@/lib/sdgs";
import {
  REGULAR_BUDGET_STATUS_ORDER,
  REGULAR_BUDGET_STATUS_STYLES,
} from "@/lib/regularBudgetContributors";
import { PEACEKEEPING_ASSESSMENT_COLOR } from "@/lib/peacekeepingBudget";
import { buildFieldMissionModel } from "@/lib/fieldMissions";
import {
  PALETTE,
  PART_BAND_COLORS,
  budgetPartStyles,
  priorityAreaColor,
  TRUST_FUND_GROUP_COLORS,
  TRUST_FUND_SOURCE_COLORS,
} from "@/lib/secretariatGroupings";
import type {
  BudgetData,
  CebAssessmentsData,
  BudgetFundingSource,
  Entity,
  SecretariatEntitiesData,
  SecretariatOverviewData,
  RegularBudgetContributorsData,
  PeacekeepingContributorsData,
  TrustFundContributorsData,
  PooledFundsIndex,
} from "@/types";
import type { OchaIndex } from "@/types/ocha";

type Tile = {
  label: string;
  value: number;
  color?: string;
  borderColor?: string;
  /**
   * Assessments page: as its tiles, the payments fill the tile from the
   * bottom, and the outline marks the assessed part (`value` is the larger
   * of the assessment and all payments, as the page's layout value).
   */
  assessment?: {
    assessed: number;
    current: number;
    unknown: number;
    prior: number;
  };
};
type Country = { lat: number; long: number; total: number };
type FundingYear = {
  year: number;
  assessed: number;
  voluntary_unearmarked: number;
  voluntary_earmarked: number;
  other: number;
};
const FUNDING_SERIES = [
  { key: "assessed", label: "Assessed" },
  { key: "voluntary_unearmarked", label: "Voluntary core" },
  { key: "voluntary_earmarked", label: "Voluntary earmarked" },
  { key: "other", label: "Other" },
] as const;
type Trend = {
  /** A null value is not reported: the year is a gap in the thumbnail. */
  years: { year: number; values: (number | null)[] }[];
  series: { label: string; color: string }[];
};
/**
 * How the page's GroupedTreemap arranges its rows (its `layout` prop):
 * - `value`: largest row first; the trailing rows whose tiles would be too
 *   short merge into one "Other" row (the default);
 * - `input`: the given order, every row on its own (no merging);
 * - `ordered-bands`: the given order; neighbours too small for their own
 *   strip share one strip side by side (`orderedBands`, `minBandHeight`).
 */
type RowArrangement = "value" | "input" | "ordered-bands";
/** One treemap of rows: each row is one box, without its subdivisions. */
type RowPanel = {
  rows: Tile[];
  arrangement: RowArrangement;
};
type Preview = {
  tiles?: Tile[];
  /** Treemaps with rows; two panels sit side by side, as on the page. */
  panels?: RowPanel[];
  countries?: Country[];
  goals?: boolean;
  trend?: Trend;
  /** Dense treemaps without row labels (`showRowLabels={false}` pages). */
  bands?: "entities";
  /** Lay the tiles out as GroupedTreemap lays out one row's leaves. */
  balanced?: boolean;
};
type Rect = Tile & TreemapBounds & { key?: string };

// Read the existing exports on the server so these navigation thumbnails add
// neither chart-library JavaScript nor multi-megabyte data fetches to the page.
// A static export freezes the previews alongside the rest of the site.
async function readData<T>(filename: string): Promise<T> {
  return JSON.parse(
    await readFile(path.join(process.cwd(), "public/data", filename), "utf8"),
  ) as T;
}

const loadPreviews = cache(async (): Promise<Record<string, Preview>> => {
  const manifest =
    await readData<Record<string, { default: number; years?: number[] }>>(
      "manifest.json",
    );
  // Each page opens on its latest year; so does each preview.
  const year = (key: string) => {
    const years = manifest[key].years;
    return years?.length ? Math.max(...years) : manifest[key].default;
  };
  const [
    entities,
    spending,
    contributorTrends,
    countries,
    overview,
    programme,
    peacekeeping,
    funds,
    missionMetadata,
    functions,
    assessments,
    regularContributors,
    peacekeepingContributors,
    trustFundContributors,
    pooledFunds,
    ochaFunds,
  ] = await Promise.all([
    readData<Entity[]>("entities.json"),
    readData<{ entity: string; amount: number }[]>(
      `entity-spending-${year("entitySpending")}.json`,
    ),
    readData<{ aggregates: { all: FundingYear[] } }>("contributor-trends.json"),
    readData<Country[]>(`country-expenses-${year("countryExpenses")}.json`),
    readData<SecretariatOverviewData>(
      `secretariat-overview-${year("secretariatOverview")}.json`,
    ),
    FEATURES.programmeBudget
      ? readData<BudgetData>(
          `budget-ppb-expenditure-${year("budgetPpb")}.json`,
        ).then(withPrintedLabels)
      : null,
    FEATURES.peacekeepingBudget
      ? readData<BudgetData>(`budget-pko-expenditure-${year("budgetPko")}.json`)
      : null,
    FEATURES.trustFunds
      ? readData<BudgetData>(
          `budget-trust-funds-${year("budgetTrustFunds")}.json`,
        ).then((data) => trustFundReportingData(data))
      : null,
    FEATURES.peacekeepingBudget
      ? readData<SecretariatEntitiesData>("secretariat-entities.json")
      : null,
    readData<FunctionExpenses>("function-expenses.json"),
    readData<CebAssessmentsData>(
      `ceb-assessments-${CEB_ASSESSMENT_YEAR_RANGE.default}.json`,
    ).then(assessmentsForDisplay),
    FEATURES.programmeBudget
      ? readData<RegularBudgetContributorsData>(
          `regular-budget-contributors-${year("regularBudgetContributors")}.json`,
        )
      : null,
    FEATURES.peacekeepingBudget
      ? readData<PeacekeepingContributorsData>(
          `peacekeeping-contributors-${year("peacekeepingContributors")}.json`,
        )
      : null,
    FEATURES.trustFunds
      ? readData<TrustFundContributorsData>(
          `trust-fund-contributors-${year("trustFundContributors")}.json`,
        )
      : null,
    FEATURES.pooledFunds
      ? readData<PooledFundsIndex>("pooled-funds.json")
      : null,
    FEATURES.pooledFunds ? readData<OchaIndex>("ocha-funds.json") : null,
  ]);
  const entityGroups = new Map(
    entities.map((entity) => [entity.entity, entity.system_grouping]),
  );
  const missionLocations = new Map(
    (missionMetadata?.locations ?? []).map((location) => [
      location.code,
      location,
    ]),
  );
  const peacekeepingPoints = (peacekeeping?.nodes ?? [])
    .filter((node) => node.tier === "mission")
    .flatMap((node): Country[] => {
      const code = node.code ?? node.id;
      const location = missionLocations.get(
        missionMetadata?.aliases[code] ?? code,
      );
      return location
        ? [{ lat: location.lat, long: location.long, total: node.amount }]
        : [];
    });
  const trustFundFlows = (trustFundContributors?.contributors ?? []).flatMap(
    (contributor) =>
      (contributor.flows ?? []).map((flow) => ({
        label: contributor.name,
        value: flow.amount_usd,
        group: flow.group,
      })),
  );
  return {
    "/system/organizations": {
      panels: [
        {
          arrangement: "ordered-bands",
          rows: organizationRows(spending, entityGroups),
        },
      ],
    },
    "/system/contributors": {
      trend: {
        years: [...contributorTrends.aggregates.all]
          .sort((a, b) => a.year - b.year)
          .map((row) => ({
            year: row.year,
            values: FUNDING_SERIES.map((series) => row[series.key]),
          })),
        series: FUNDING_SERIES.map((series) => ({
          label: series.label,
          color: getFinancingInstrumentColor(series.label),
        })),
      },
    },
    [SYSTEM_ASSESSMENTS_PATH]: {
      balanced: true,
      tiles: assessmentPreviewTiles(assessments),
    },
    "/system/locations": { countries },
    "/system/functions": { trend: functionsTrend(functions) },
    "/system/goals": {
      goals: true,
    },
    "/system/pooled-funds":
      pooledFunds && ochaFunds
        ? pooledFundPanels(pooledFunds, ochaFunds, year("pooledFunds"))
        : {},
    "/secretariat": {
      panels: [
        {
          arrangement: "ordered-bands",
          rows: overviewRows(overview),
        },
      ],
    },
    "/secretariat/programme-budget": {
      panels: programme
        ? [
            {
              arrangement: "ordered-bands",
              rows: programmeRows(programme),
            },
          ]
        : [],
    },
    "/secretariat/programme-budget/contributors": {
      panels: [
        {
          arrangement: "input",
          rows: REGULAR_BUDGET_STATUS_ORDER.map((status) =>
            contributorBand(
              REGULAR_BUDGET_STATUS_STYLES[status],
              (regularContributors?.contributors ?? [])
                .filter((contributor) => contributor.payment_status === status)
                .map((contributor) => ({
                  label: contributor.name,
                  value: contributor.assessment_amount,
                })),
            ),
          ),
        },
      ],
    },
    "/secretariat/peacekeeping-budget": {
      countries: peacekeepingPoints,
    },
    "/secretariat/peacekeeping-budget/contributors": {
      bands: "entities",
      tiles: (peacekeepingContributors?.contributors ?? [])
        .map((contributor) => ({
          label: contributor.name,
          value: contributor.net_assessment,
          color: PEACEKEEPING_ASSESSMENT_COLOR,
        }))
        .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)),
    },
    "/secretariat/peacekeeping-budget/peace-operations": {
      countries: missionMetadata
        ? buildFieldMissionModel(overview, missionMetadata, [
            "pko",
            "spm",
          ]).locatedMissions.map(({ location, amount }) => ({
            lat: location.lat,
            long: location.long,
            total: amount,
          }))
        : [],
    },
    "/secretariat/trust-funds": {
      panels: funds
        ? [
            {
              arrangement: "value",
              rows: trustFundRows(funds),
            },
          ]
        : [],
    },
    "/secretariat/trust-funds/contributors": {
      panels: [
        {
          arrangement: "value",
          rows: Object.entries(TRUST_FUND_CONTRIBUTOR_GROUP_STYLES).map(
            ([group, style]) =>
              contributorBand(
                style,
                trustFundFlows.filter((flow) => flow.group === group),
              ),
          ),
        },
      ],
    },
  };
});

/**
 * The current CEB classification only. The legacy Other function ends before
 * it, so it is not a series here: a series without values would make every
 * year a gap and leave the thumbnail empty.
 */
function functionsTrend(functions: FunctionExpenses): Trend {
  const years = functions.data
    .filter((row) => row.year >= functions.meta.classificationStartYear)
    .sort((a, b) => a.year - b.year);
  const shown = UN_FUNCTIONS.filter((item) =>
    years.some((row) => row.functions[item.key] != null),
  );
  return {
    years: years.map((row) => ({
      year: row.year,
      values: shown.map((item) => row.functions[item.key] ?? null),
    })),
    series: shown.map((item) => ({ label: item.label, color: item.color })),
  };
}

function contributorBand(
  style: { label: string; color: string; borderColor?: string },
  tiles: Pick<Tile, "label" | "value">[],
): Tile {
  return {
    label: style.label,
    value: positiveSum(tiles.map((tile) => tile.value)),
    color: style.color,
    borderColor: style.borderColor,
  };
}

/** The sum of the positive, finite values (the tiles a page draws). */
function positiveSum(values: number[]): number {
  return values.reduce(
    (sum, value) => (Number.isFinite(value) && value > 0 ? sum + value : sum),
    0,
  );
}

function assessmentPreviewTiles(data: CebAssessmentsData): Tile[] {
  // The page's default view (by contributor, both payment measures shown),
  // with the same fill rules as CebAssessmentsTreemap.
  return data.contributors
    .map((contributor): Tile => {
      const totals = assessmentTotals([contributor]);
      const assessed = Math.max(0, totals.assessed.value ?? 0);
      const unknown = Math.min(totals.unknownCurrent, assessed);
      const current = Math.min(totals.paidWithinAssessment, assessed - unknown);
      const prior = Math.max(0, totals.prior.value ?? 0);
      return {
        label: contributor.name,
        value: Math.max(assessed, current + unknown + prior),
        color: "white",
        assessment: { assessed, current, unknown, prior },
      };
    })
    .filter((tile) => tile.value > 0);
}

/** Organizations page: system groupings, largest first, in ordered bands. */
function organizationRows(
  spending: { entity: string; amount: number }[],
  entityGroups: Map<string, string>,
): Tile[] {
  const groups = new Map<string, number>();
  for (const row of spending) {
    if (!Number.isFinite(row.amount) || row.amount <= 0) continue;
    const group = entityGroups.get(row.entity) || UNCATEGORIZED_SYSTEM_GROUP;
    groups.set(group, (groups.get(group) ?? 0) + row.amount);
  }
  const order = (row: Tile) => getSystemGroupingStyle(row.label).order;
  return [...groups]
    .map(([group, value]) => ({
      label: group,
      value,
      color: getSystemGroupingStyle(group).hexColor,
    }))
    .sort(
      (a, b) =>
        systemGroupingTrailingRank(a.label) -
          systemGroupingTrailingRank(b.label) ||
        b.value - a.value ||
        order(a) - order(b),
    );
}

/**
 * Secretariat overview: one box per priority area, in the source order and
 * in the page's ordered bands. Its size is the sum of the entity tiles that
 * the page draws in that area (an entity split across areas counts in each).
 */
function overviewRows(overview: SecretariatOverviewData): Tile[] {
  return overview.meta.priorities.map((priority) => ({
    label: priority,
    value: overview.entities.reduce((sum, entity) => {
      const cells = entity.split_across_priorities
        ? entity.cells.filter((cell) => cell.priority_area === priority)
        : entity.primary_priority === priority
          ? entity.cells
          : [];
      const value = cells.reduce((total, cell) => total + cell.amount, 0);
      return value > 0 ? sum + value : sum;
    }, 0),
    color: priorityAreaColor(priority),
  }));
}

/**
 * Programme budget: one box per part, in the budget order. The page opens on
 * the regular budget.
 */
function programmeRows(data: BudgetData): Tile[] {
  const source: BudgetFundingSource = "regular_budget";
  return data.nodes
    .filter((node) => node.tier === "part")
    .sort(
      (a, b) =>
        (budgetPartStyles[a.code ?? ""]?.order ?? 999) -
        (budgetPartStyles[b.code ?? ""]?.order ?? 999),
    )
    .map((part, index) => ({
      label: part.code ?? part.label,
      value: part.values?.[source] ?? 0,
      color:
        PART_BAND_COLORS[part.code ?? ""]?.bg ??
        `var(--color-${PALETTE[index % PALETTE.length].bgColor.slice(3)})`,
    }));
}

/** Trust funds: one box per schedule group (the page's default grouping). */
function trustFundRows(data: BudgetData): Tile[] {
  const scheduleRows = trustFundScheduleGroups(data).map((group) => ({
    label: `schedule:${group.code}`,
    value: group.amount,
    color: fundingShade(
      TRUST_FUND_GROUP_COLORS[group.code] ?? "#495057",
      "extrabudgetary",
    ),
  }));
  // The separately reported entities (extended profile) are one more box.
  const separate = data.meta.sourceGroups?.find(
    (group) => group.id === "separate_entities",
  );
  if (!FEATURES.additionalTrustFunds || !separate) return scheduleRows;
  return [
    ...scheduleRows,
    {
      label: "separate_entities",
      value: positiveSum(
        data.nodes
          .filter(
            (node) =>
              node.tier === "budget_unit" &&
              node.sourceGroup === "separate_entities",
          )
          .map((node) => node.amount),
      ),
      color: fundingShade(
        TRUST_FUND_SOURCE_COLORS.separate_entities,
        "extrabudgetary",
      ),
    },
  ];
}

/**
 * Pooled funds: the two portfolios side by side, each on the page's default
 * measure, with one box per MPTF category and per OCHA fund type.
 */
function pooledFundPanels(
  mptf: PooledFundsIndex,
  ocha: OchaIndex,
  year: number,
): Preview {
  const mptfAnnual = mptf.annual.find((row) => row.year === year);
  const ochaAnnual = ocha.annual.find((row) => row.year === year);
  if (!mptfAnnual || !ochaAnnual)
    throw new Error(`Pooled fund data has no ${year} summary for the preview`);
  const mptfFunds = Object.values(mptfAnnual.funds);
  const ochaFunds = Object.entries(ochaAnnual.funds);
  const mptfRows = [
    ...new Set(mptfFunds.map((fund) => fund.category ?? "Not specified")),
  ].map((category) => ({
    label: category,
    value: positiveSum(
      mptfFunds
        .filter((fund) => (fund.category ?? "Not specified") === category)
        .map((fund) => fund.deposits ?? 0),
    ),
    color: pooledFundColor(category),
  }));
  const ochaRows = (["CERF", "CBPF"] as const).map((type) => ({
    label: type,
    value: positiveSum(
      ochaFunds
        .filter(([id]) => ocha.funds[id].type === type)
        .map(([, fund]) => fund.paid ?? 0),
    ),
    color: OCHA_TYPES[type].color,
  }));
  // Stylized: each portfolio fills the thumbnail height, unlike the page's
  // fixed scale, so the card reads like the others.
  return {
    panels: [
      { arrangement: "value", rows: mptfRows },
      { arrangement: "value", rows: ochaRows },
    ],
  };
}

function layoutDensePreview(
  tiles: Tile[],
  { x, y, width, height }: TreemapBounds,
): Rect[] {
  if (width <= 0 || height <= 0) return [];
  return squarifyDense(
    tiles.map((tile) => ({ value: tile.value, data: tile })),
    x,
    y,
    width,
    height,
  ).map((rect) => ({
    ...rect.data,
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  }));
}

const VIEW_WIDTH = 320;
const VIEW_HEIGHT = 168;
/** Gap between two side-by-side panels, in thumbnail units. */
const PANEL_GAP = 10;
/**
 * Smallest strip height in thumbnail units. Higher than the pages' 28 px
 * (7 units), so small rows merge sooner and the thumbnail stays calm.
 */
const MIN_STRIP_HEIGHT = 12;

/** A row's boxes: the row itself, or the merged rows of the other row. */
type LayoutRow = { tile: Tile; leaves: Tile[]; value: number };

/**
 * A stylized thumbnail of GroupedTreemap's row layout. It keeps the page's
 * row order and its kind of rule for small rows, but leaves out the label
 * bands, row gaps and subdivisions, so the rows read as one area of boxes.
 */
function layoutRowPanel(
  { rows, arrangement }: RowPanel,
  bounds: TreemapBounds,
): Rect[] {
  let items: LayoutRow[] = rows
    .filter((tile) => Number.isFinite(tile.value) && tile.value > 0)
    .map((tile) => ({ tile, leaves: [tile], value: tile.value }));
  if (arrangement === "value")
    items.sort(
      (a, b) => b.value - a.value || a.tile.label.localeCompare(b.tile.label),
    );
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0 || bounds.width <= 0 || bounds.height <= 0) return [];

  let strips: LayoutRow[][];
  if (arrangement === "value") {
    const kept = separateRowCount(
      items.map((item) => item.value),
      bounds.height,
      MIN_STRIP_HEIGHT,
    );
    if (kept < items.length) {
      const merged = items.slice(kept);
      // The other row keeps each merged row as a block of its own colour.
      items = [
        ...items.slice(0, kept),
        {
          // Grey is only a fallback for merged rows without a colour.
          tile: {
            label: "Other",
            value: 0,
            color: "var(--color-shuttle-gray)",
          },
          leaves: merged.map((item) => item.tile),
          value: merged.reduce((sum, item) => sum + item.value, 0),
        },
      ];
    }
    strips = items.map((item) => [item]);
  } else if (arrangement === "ordered-bands") {
    // Neighbours too small for their own strip share one, side by side.
    const minimum = (MIN_STRIP_HEIGHT / bounds.height) * total;
    strips = [];
    for (let start = 0; start < items.length; ) {
      let end = start;
      let value = 0;
      do value += items[end++].value;
      while (end < items.length && value < minimum);
      const strip = items.slice(start, end);
      if (value < minimum && strips.length)
        strips[strips.length - 1].push(...strip);
      else strips.push(strip);
      start = end;
    }
  } else {
    strips = items.map((item) => [item]);
  }

  const tiles: Rect[] = [];
  let y = bounds.y;
  strips.forEach((strip, stripIndex) => {
    const stripValue = strip.reduce((sum, item) => sum + item.value, 0);
    // The last strip and the last tile take the rest: no seam from rounding.
    const height =
      stripIndex === strips.length - 1
        ? bounds.y + bounds.height - y
        : (stripValue / total) * bounds.height;
    let x = bounds.x;
    strip.forEach((item, index) => {
      const width =
        index === strip.length - 1
          ? bounds.x + bounds.width - x
          : (item.value / stripValue) * bounds.width;
      tiles.push(
        ...layoutDensePreview(
          item.leaves.map((leaf) => ({
            ...leaf,
            color: leaf.color ?? item.tile.color,
          })),
          { x, y, width, height },
        ).map((tile) => ({ ...tile, key: `${item.tile.label}:${tile.label}` })),
      );
      x += width;
    });
    y += height;
  });
  return tiles;
}

/**
 * How many rows (largest first) keep their own strip; the rest merge into
 * one other row. GroupedTreemap's `chooseSeparateRowCount` rule without
 * label bands or gaps: the shortest separate row must reach `minContent`;
 * a single short row is never merged.
 */
function separateRowCount(
  values: number[],
  height: number,
  minContent: number,
): number {
  const count = values.length;
  const total = values.reduce((sum, value) => sum + value, 0);
  if (count === 0 || total <= 0) return count;
  for (let kept = count; kept > 1; kept -= 1) {
    if (count - kept === 1) continue;
    const shortest = kept === count ? count - 2 : kept - 1;
    if (shortest < 0 || (values[shortest] / total) * height >= minContent)
      return kept;
  }
  return Math.min(1, count);
}

function MiniTreemap({ preview }: { preview: Preview }) {
  const rects: Rect[] = [];
  if (preview.panels) {
    // Side-by-side panels (pooled funds) each fill the thumbnail height.
    const count = preview.panels.length;
    const gap = count > 1 ? PANEL_GAP : 0;
    const width = (VIEW_WIDTH - (count - 1) * gap) / count;
    preview.panels.forEach((panel, index) => {
      rects.push(
        ...layoutRowPanel(panel, {
          x: index * (width + gap),
          y: 0,
          width,
          height: VIEW_HEIGHT,
        }),
      );
    });
  } else {
    // Dense pages without row labels keep their largest-first order.
    const tiles = (preview.tiles ?? []).filter(
      (tile) => Number.isFinite(tile.value) && tile.value > 0,
    );
    const bounds = { x: 0, y: 0, width: VIEW_WIDTH, height: VIEW_HEIGHT };
    rects.push(
      ...(preview.balanced
        ? // The leaf layout of GroupedTreemap, as on the page.
          layoutBalancedTreemap(
            tiles.map((tile) => ({ ...tile, key: tile.label })),
            bounds,
          ).map(({ rect, ...tile }) => ({ ...tile, ...rect }))
        : layoutDensePreview(
            preview.bands === "entities"
              ? tiles
              : tiles.sort((a, b) => b.value - a.value),
            bounds,
          )),
    );
  }
  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      {rects.map((tile) => (
        <g key={tile.key ?? tile.label}>
          <rect
            x={tile.x + 0.5}
            y={tile.y + 0.5}
            width={Math.max(0, tile.width - 1)}
            height={Math.max(0, tile.height - 1)}
            rx="1"
            fill={tile.color}
            stroke={tile.borderColor}
            strokeWidth={tile.borderColor ? 1.5 : undefined}
          />
          {tile.assessment &&
            (() => {
              // Leave room for the thicker outline on every edge at thumbnail scale.
              const width = Math.max(0, tile.width - 4);
              const height = Math.max(0, tile.height - 4);
              const assessment = tile.assessment;
              const scale = (amount: number) => (height * amount) / tile.value;
              const bottom = tile.y + 2 + height;
              let top = bottom;
              return (
                <>
                  {/* Payments fill from the bottom, as on the page. */}
                  {(["current", "unknown", "prior"] as const).map((key) => {
                    const segmentHeight = scale(assessment[key]);
                    top -= segmentHeight;
                    return (
                      <rect
                        key={key}
                        x={tile.x + 2}
                        y={top}
                        width={width}
                        height={segmentHeight}
                        fill={CEB_ASSESSMENT_COLORS[key]}
                      />
                    );
                  })}
                  <rect
                    x={tile.x + 2}
                    y={bottom - scale(assessment.assessed)}
                    width={width}
                    height={scale(assessment.assessed)}
                    fill="none"
                    stroke={CEB_ASSESSMENT_COLORS.assessed}
                    strokeWidth="2"
                  />
                </>
              );
            })()}
        </g>
      ))}
    </svg>
  );
}

function MiniMap({ countries }: { countries: Country[] }) {
  const points = countries.flatMap((country) => {
    const position = projectHomeMapPoint(country.long, country.lat);
    return position && Number.isFinite(country.total) && country.total > 0
      ? [{ ...country, position }]
      : [];
  });
  const max = Math.max(...points.map((country) => country.total));
  return (
    <svg
      viewBox="0 0 320 184"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <path d={HOME_MAP_LAND_PATH} fill="#cbd9df" />
      {points
        .sort((a, b) => b.total - a.total)
        .map((country, index) => (
          <circle
            key={index}
            cx={country.position[0]}
            cy={country.position[1]}
            r={Math.max(1.4, Math.sqrt(country.total / max) * 10)}
            fill="#009edb"
            fillOpacity="0.35"
            stroke="#009edb"
            strokeWidth="0.7"
          />
        ))}
    </svg>
  );
}

/** Consecutive years in which every series has a value; a null is a gap. */
function reportedRuns(years: Trend["years"]) {
  const runs: { year: number; values: number[] }[][] = [];
  let run: { year: number; values: number[] }[] = [];
  for (const row of years) {
    const values = row.values;
    if (values.every((value): value is number => value !== null)) {
      run.push({ year: row.year, values });
    } else {
      if (run.length) runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
}

function MiniTrend({ years, series }: Trend) {
  if (years.length < 2) return null;
  const runs = reportedRuns(years).filter((run) => run.length > 1);
  if (!runs.length) return null;
  const totals = runs
    .flat()
    .map((row) => row.values.reduce((sum, value) => sum + value, 0));
  const max = Math.max(...totals);
  if (max <= 0) return null;
  const firstYear = years[0].year;
  const span = years[years.length - 1].year - firstYear;
  // Share the treemap's viewport and one-unit inset so its bottom edge and
  // this baseline stay aligned even when SVGs letterbox at different widths.
  const x = (year: number) => 1 + ((year - firstYear) / span) * 318;
  const y = (amount: number) => 167 - (amount / max) * 166;
  const paths = runs.flatMap((run, runIndex) => {
    const baseline = run.map(() => 0);
    return series.map((item, seriesIndex) => {
      const lower = baseline.map((amount, index) => [
        x(run[index].year),
        y(amount),
      ]);
      run.forEach((row, index) => {
        baseline[index] += row.values[seriesIndex];
      });
      const upper = baseline.map((amount, index) => [
        x(run[index].year),
        y(amount),
      ]);
      const points = [...upper, ...lower.reverse()];
      return {
        key: `${runIndex}-${item.label}`,
        label: item.label,
        color: item.color,
        d: `M${points.map((point) => point.map((value) => value.toFixed(2)).join(",")).join("L")}Z`,
      };
    });
  });
  return (
    <svg
      viewBox="0 0 320 168"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      {[41, 83, 125, 167].map((height) => (
        <path
          key={height}
          d={`M1 ${height}H319`}
          stroke="#dbe9ee"
          strokeWidth="0.5"
        />
      ))}
      {paths.map((series) => (
        <path
          key={series.key}
          d={series.d}
          fill={series.color}
          stroke="white"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function MiniGoals() {
  return (
    <svg
      viewBox="0 0 320 168"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      {Object.entries(SDG_COLORS).map(([goal, color], index) => {
        const x = 13 + (index % 6) * 50;
        const y = 11 + Math.floor(index / 6) * 50;
        return (
          <g key={goal}>
            <rect x={x} y={y} width="44" height="44" rx="2" fill={color} />
          </g>
        );
      })}
    </svg>
  );
}

export async function HomeChartCards({
  links,
  layout = "home",
  listClassName,
}: {
  /** `page`: the path for the preview and description when `href` has a query. */
  links: readonly {
    href: string;
    page?: string;
    label: string;
    scope?: string;
  }[];
  layout?: "home" | "related";
  /** Replaces the grid classes of the card list. */
  listClassName?: string;
}) {
  const previews = await loadPreviews();
  const compact = layout === "related";
  return (
    <ul
      className={
        listClassName ??
        (compact
          ? "grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3"
          : "grid grid-cols-1 gap-3 md:row-span-[var(--card-rows)] md:grid-rows-subgrid")
      }
    >
      {links.map((link) => {
        const page = link.page ?? link.href;
        const preview = previews[page];
        return (
          <li key={link.href} className="flex min-w-0 flex-col">
            <Link
              href={link.href}
              className="group flex flex-1 flex-row overflow-hidden rounded-md border border-gray-200 bg-white shadow-xs transition-[border-color,box-shadow] hover:border-un-blue hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-un-blue"
            >
              {preview && (
                <div
                  className={`relative ${compact ? "w-20" : "w-1/3"} shrink-0 overflow-hidden border-r border-gray-100 bg-[#f6fafb] p-2 max-[379px]:hidden [&>svg]:opacity-60 [&>svg]:saturate-50 [&>svg]:transition-[opacity,filter] [&>svg]:duration-200 group-hover:[&>svg]:opacity-100 group-hover:[&>svg]:saturate-100 group-focus-visible:[&>svg]:opacity-100 group-focus-visible:[&>svg]:saturate-100`}
                  aria-hidden="true"
                >
                  {preview.trend ? (
                    <MiniTrend {...preview.trend} />
                  ) : preview.goals ? (
                    <MiniGoals />
                  ) : preview.countries ? (
                    <MiniMap countries={preview.countries} />
                  ) : (
                    <MiniTreemap preview={preview} />
                  )}
                </div>
              )}
              <div
                className={`flex min-w-0 flex-1 items-start gap-2 ${compact ? "p-2" : "p-3"}`}
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  {link.scope && (
                    <span className="mb-1 text-xs font-medium text-gray-500">
                      {link.scope}
                    </span>
                  )}
                  <span
                    className={`${compact ? "text-base leading-5" : "text-lg max-[379px]:text-base"} font-semibold text-gray-900 group-hover:text-un-blue-dark group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4`}
                  >
                    {link.label}
                  </span>
                  <span
                    className={`mt-1 ${compact ? "text-xs" : "text-sm leading-5"} text-gray-600`}
                  >
                    {LINK_DESCRIPTIONS[page]}
                  </span>
                </div>
                {/* Always at the top right corner, above the scope line when
                    there is one. */}
                <span
                  className={`flex ${compact ? "size-6" : "size-7"} shrink-0 items-center justify-center rounded-full bg-un-blue/10 text-un-blue-dark transition-colors group-hover:bg-un-blue-dark group-hover:text-white`}
                  aria-hidden="true"
                >
                  <ArrowRight className="size-4" />
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
