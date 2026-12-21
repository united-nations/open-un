"use client";
import { distinctLineColors } from "@/lib/lineColors";
import { niceLineAxis, yearTicks } from "@/components/charts/niceTicks";
import { cn } from "@/lib/utils";
import { formatBudgetTick } from "@un-eosg/ui/format-budget";
import { ChartHeading } from "@/components/ContentHeading";
import {
  contributorYearAvailable,
  categoryYearAvailable,
  CONTRIBUTOR_CATEGORY_BREAK_YEAR,
  revenueCoverage,
} from "@/lib/revenueCoverage";
import { contributorFinancingPoint } from "@/lib/contributors";
import {
  TREND_CHART_HEIGHT,
  TREND_CHART_MARGIN,
  trendYAxisProps,
} from "@/components/charts/trendLayout";
import { FinancialChartTooltip } from "./charts/FinancialChartTooltip";
import { hasLineGaps } from "./charts/trendCoverage";
import { TrendGapNote } from "./charts/TrendGapNote";

import * as React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { ResponsiveContainer } from "@/components/charts/ResponsiveContainer";
import {
  HierarchicalMultiSelect,
  HierarchicalGroup,
} from "@/components/ui/hierarchical-multi-select";
import {
  HierarchicalSingleSelect,
  HierarchicalGroup as SingleSelectGroup,
} from "@/components/ui/hierarchical-single-select";
import {
  FinancingInstrumentChart,
  FinancingInstrumentDataPoint,
  type FinancingSeries,
} from "@/components/charts/FinancingInstrumentChart";

// Type for the contributor trends data
interface ContributorYearData {
  year: number;
  available?: boolean;
  financingIncomplete?: boolean;
  unresolved?: number;
  total: number | null;
  assessed: number;
  other: number;
  voluntary_earmarked: number;
  voluntary_unearmarked: number;
}

interface ContributorTrendsData {
  meta: {
    years: number[];
    governmentContributors: string[];
    nonGovContributors: string[];
    nonGovCategories?: Record<string, string[]>; // category -> donors
  };
  aggregates: Record<string, ContributorYearData[]>; // includes gov, non-gov, all, cat:X
  contributors: Record<string, ContributorYearData[]>;
  categoryContributors?: Record<string, Record<string, ContributorYearData[]>>;
}

const CONTRIBUTOR_TYPE_SERIES: FinancingSeries[] = [
  { key: "gov", label: "Government", color: "var(--color-un-blue)" },
  { key: "non-gov", label: "Non-Government", color: "var(--color-smoky)" },
  {
    key: "unattributed",
    label: "Unattributed",
    color: "var(--color-dusty-gray)",
  },
];

export function ContributorTrendsChart() {
  const [data, setData] = React.useState<ContributorTrendsData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set());
  const [financingContributor, setFinancingContributor] =
    React.useState<string>("all");

  // Load data on mount
  React.useEffect(() => {
    async function loadData() {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/data/contributor-trends.json`,
        );
        const json = await response.json();
        setData(json);
      } catch (error) {
        console.error("Failed to load contributor trends:", error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const contributorTypeData = React.useMemo(() => {
    if (!data) return [];

    return data.meta.years.flatMap((year, index) => {
      // Aggregate exports may have zero placeholders for unavailable sources.
      const coverage = revenueCoverage(year);
      if (
        coverage &&
        !(coverage.controls && coverage.government && coverage.nonGovernment)
      )
        return [];

      const point: FinancingInstrumentDataPoint = { year: String(year) };
      for (const { key } of CONTRIBUTOR_TYPE_SERIES) {
        const row = data.aggregates[key]?.[index];
        point[key] = row?.available === false ? null : (row?.total ?? null);
      }
      return [point];
    });
  }, [data]);

  // Build hierarchical groups for compare chart (multi-select)
  const groups: HierarchicalGroup[] = React.useMemo(() => {
    if (!data) return [];

    const nonGovSubgroups = data.meta.nonGovCategories
      ? Object.entries(data.meta.nonGovCategories).map(([cat, donors]) => ({
          id: `cat:${cat}`,
          label: cat,
          children: donors.map((donor) => `${donor} — ${cat}`),
        }))
      : [];

    return [
      {
        id: "gov",
        label: "Government",
        bgColor: "bg-un-blue",
        children: data.meta.governmentContributors,
      },
      {
        id: "non-gov",
        label: "Non-Government",
        bgColor: "bg-smoky",
        children: [],
        subgroups: nonGovSubgroups,
      },
      {
        id: "unattributed",
        label: "Unattributed",
        bgColor: "bg-dusty-gray",
        children: [],
      },
      {
        id: "all",
        label: "All contributors",
        bgColor: "bg-un-blue",
        children: [],
      },
    ];
  }, [data]);

  // Build hierarchical groups for financing instrument chart (single-select)
  const financingSingleSelectGroups: SingleSelectGroup[] = React.useMemo(() => {
    if (!data) return [];

    return [
      { id: "all", label: "All contributors", children: [] },
      {
        id: "gov",
        label: "Government",
        children: data.meta.governmentContributors,
      },
      {
        id: "non-gov",
        label: "Non-Government",
        children: data.meta.nonGovContributors,
      },
      { id: "unattributed", label: "Unattributed", children: [] },
    ];
  }, [data]);

  const getFinancingLabel = React.useCallback((id: string) => {
    if (id === "all") return "All contributors";
    if (id === "gov") return "Government";
    if (id === "non-gov") return "Non-Government";
    if (id === "unattributed") return "Unattributed";
    return id;
  }, []);

  // Transform data for the chart based on selection
  const chartData = React.useMemo(() => {
    if (!data) return [];

    const years = data.meta.years;
    const points = years.map((year, idx) => {
      const point: Record<string, number | string | null> = {
        year: year.toString(),
      };

      // Add data for each selected item
      Array.from(selected).forEach((id) => {
        if (id === "gov") {
          point["Government"] = contributorYearAvailable(
            id,
            year,
            data.meta.governmentContributors,
          )
            ? (data.aggregates.gov[idx]?.total ?? null)
            : null;
        } else if (id === "non-gov") {
          const value = data.aggregates["non-gov"][idx];
          point["Non-Government"] = value?.total ?? null;
        } else if (id === "unattributed" || id === "all") {
          point[id === "all" ? "All contributors" : "Unattributed"] =
            contributorYearAvailable(id, year, data.meta.governmentContributors)
              ? (data.aggregates[id][idx]?.total ?? null)
              : null;
        } else if (id.startsWith("cat:") && data.aggregates[id]) {
          // Category aggregate - prefix to avoid collision with individual donors
          const category = id.replace("cat:", "");
          const row = data.aggregates[id][idx];
          point[category + " (all)"] = categoryYearAvailable(
            id,
            row,
            Object.values(data.categoryContributors?.[category] ?? {}).map(
              (series) => series[idx],
            ),
          )
            ? row.total
            : null;
        } else if (
          data.categoryContributors &&
          Object.entries(data.categoryContributors).some(([category, donors]) =>
            Object.keys(donors).some(
              (donor) => `${donor} — ${category}` === id,
            ),
          )
        ) {
          for (const [category, donors] of Object.entries(
            data.categoryContributors,
          )) {
            for (const [donor, series] of Object.entries(donors)) {
              if (`${donor} — ${category}` === id)
                point[id] =
                  series[idx]?.available === false
                    ? null
                    : (series[idx]?.total ?? null);
            }
          }
        } else if (data.contributors[id]) {
          point[id] =
            contributorYearAvailable(
              id,
              year,
              data.meta.governmentContributors,
            ) && data.contributors[id][idx]?.available !== false
              ? (data.contributors[id][idx]?.total ?? null)
              : null;
        }
      });

      return point;
    });
    return points.filter((point) => Number(point.year) >= 2013);
  }, [data, selected]);

  // Get line configurations and color map based on selection
  const { lines, colorMap } = React.useMemo(() => {
    const result: { dataKey: string; color: string; name: string }[] = [];
    const colors = distinctLineColors(Array.from(selected), (id) =>
      id === "unattributed" ? "#777777" : undefined,
    );

    Array.from(selected).forEach((id) => {
      let name: string;
      if (id === "gov") {
        name = "Government";
      } else if (id === "non-gov") {
        name = "Non-Government";
      } else if (id === "unattributed") {
        name = "Unattributed";
      } else if (id === "all") {
        name = "All contributors";
      } else if (id.startsWith("cat:")) {
        name = id.replace("cat:", "") + " (all)";
      } else {
        name = id;
      }

      const color = colors[id];

      result.push({
        dataKey: name,
        color,
        name,
      });
    });

    return { lines: result, colorMap: colors };
  }, [selected]);

  // Get color for a selected item (passed to HierarchicalMultiSelect for legend chips)
  const getItemColor = React.useCallback(
    (id: string) => colorMap[id],
    [colorMap],
  );

  // Data for stacked area chart (financing instruments, filtered by selected contributor)
  const financingInstrumentData: FinancingInstrumentDataPoint[] =
    React.useMemo(() => {
      if (!data) return [];

      // Get the appropriate data based on selection
      let sourceData: ContributorYearData[] | undefined;
      if (financingContributor === "all") {
        sourceData = data.aggregates.all;
      } else if (
        financingContributor === "gov" ||
        financingContributor === "non-gov" ||
        financingContributor === "unattributed"
      ) {
        sourceData = data.aggregates[financingContributor];
      } else {
        sourceData = data.contributors[financingContributor];
      }

      if (!sourceData) return [];

      return sourceData.map((item) =>
        contributorFinancingPoint(
          item,
          contributorYearAvailable(
            financingContributor,
            item.year,
            data.meta.governmentContributors,
          ),
        ),
      );
    }, [data, financingContributor]);

  // Controls depend on the asynchronously loaded contributor groups. Mount
  // them with the data so their generated IDs are not hydrated across a
  // changing sibling tree while the other contributor chart finishes loading.
  if (loading) {
    return (
      <div
        role="status"
        className="mt-6 flex h-80 items-center justify-center text-gray-500"
      >
        Loading contributor trends…
      </div>
    );
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-6">
      <div className="flex min-w-0 flex-col">
        <ChartHeading className="mb-3">
          Revenue by contributor type
        </ChartHeading>
        <div className="mt-auto">
          <FinancingInstrumentChart
            data={contributorTypeData}
            series={CONTRIBUTOR_TYPE_SERIES}
            accessibleTableLabel="Revenue by contributor type"
            allowNegative
            omitNegativeFromPlot
            showShareToggle
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-col" data-money-chart>
        {/* Title and chips */}
        <div className="space-y-2 pb-3">
          <ChartHeading>Compare contributors</ChartHeading>
          <HierarchicalMultiSelect
            groups={groups}
            selected={selected}
            onChange={setSelected}
            getItemColor={getItemColor}
            addLabel="Add"
          />
        </div>

        {/* Chart - mt-auto pushes to bottom of grid cell */}
        <div
          className={cn(
            "mt-auto w-full shrink-0",
            // Phones: no empty chart-sized box before a selection.
            selected.size === 0 && "max-sm:h-auto!",
          )}
          style={{ height: TREND_CHART_HEIGHT }}
        >
          {selected.size === 0 ? (
            <div className="flex h-full items-center justify-center rounded-md border border-gray-200 px-4 text-center text-sm text-gray-500 max-sm:py-6">
              Select at least one contributor to view trends
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={TREND_CHART_MARGIN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis
                  dataKey="year"
                  interval="preserveEnd"
                  ticks={yearTicks(chartData.map((row) => row.year))}
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: "#e5e7eb" }}
                />
                <YAxis
                  {...trendYAxisProps()}
                  {...niceLineAxis(
                    chartData,
                    lines.map((line) => line.dataKey),
                  )}
                  tickFormatter={formatBudgetTick}
                />
                <Tooltip
                  content={(props) => <FinancialChartTooltip {...props} />}
                />
                {lines.map((line) => (
                  <Line
                    key={line.dataKey}
                    type="monotone"
                    dataKey={line.dataKey}
                    stroke={line.color}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
        <TrendGapNote
          show={
            selected.size > 0 &&
            hasLineGaps(
              chartData,
              lines.map((line) => line.dataKey),
            )
          }
        />
        {[...selected].some((id) => id.startsWith("cat:")) && (
          <p className="mt-2 text-sm text-slate-600">
            Category lines have a gap where the category has no reported
            contributor. From {CONTRIBUTOR_CATEGORY_BREAK_YEAR}, category totals
            also contain amounts that CEB reports by contributor type but does
            not itemize, and Revenue from activities starts. Earlier category
            totals contain only itemized contributors.
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-col">
        <div className="space-y-2 pb-3">
          <ChartHeading>Revenue by financing instrument</ChartHeading>
          <div className="flex flex-wrap items-center gap-2">
            <HierarchicalSingleSelect
              groups={financingSingleSelectGroups}
              selected={financingContributor}
              onChange={setFinancingContributor}
              getLabel={getFinancingLabel}
            />
          </div>
        </div>
        <div className="mt-auto">
          <FinancingInstrumentChart
            data={financingInstrumentData}
            accessibleTableLabel="Revenue by financing instrument"
            allowNegative
            omitNegativeFromPlot
            showShareToggle
            height={TREND_CHART_HEIGHT}
            filterable
          />
        </div>
      </div>
    </div>
  );
}
