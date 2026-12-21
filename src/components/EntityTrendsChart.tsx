"use client";
import { distinctLineColors } from "@/lib/lineColors";
import { niceLineAxis, yearTicks } from "@/components/charts/niceTicks";
import { cn } from "@/lib/utils";
import { formatBudgetTick } from "@un-eosg/ui/format-budget";
import { ChartHeading } from "@/components/ContentHeading";
import {
  TREND_CHART_HEIGHT,
  TREND_CHART_MARGIN,
  trendYAxisProps,
} from "@/components/charts/trendLayout";
import { FinancialChartTooltip } from "./charts/FinancialChartTooltip";
import { isolatedDot } from "./charts/isolatedDot";
import { SingleYearFigure } from "./charts/SingleYearFigure";
import { hasLineGaps, isReported } from "./charts/trendCoverage";
import { TrendGapNote } from "./charts/TrendGapNote";
import { formatBudget } from "@un-eosg/ui/format-budget";

import { LegendLabel } from "@un-eosg/ui/components/legend-label";

import * as React from "react";
import { loadStaticData } from "@/lib/data";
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
  getSortedSystemGroupings,
  getSystemGroupingStyle,
} from "@/lib/systemGroupings";

// Colors for the revenue vs expenses chart
const METRIC_COLORS = {
  revenue: "#009edb", // UN blue
  expenses: "#2d6a7e", // UN blue dark
};

// UN Blue for "all entities"
const UN_BLUE = "#009edb";

// Type for entity trends data
interface EntityYearData {
  year: number;
  revenue: number | null;
  expenses: number | null;
}

interface EntityTrendsData {
  meta: {
    years: number[];
    systemGroups: string[];
    entitiesByGroup: Record<string, string[]>;
  };
  aggregates: Record<string, EntityYearData[]>;
  entities: Record<string, EntityYearData[]>;
}

export function EntityTrendsChart() {
  const [data, setData] = React.useState<EntityTrendsData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState(false);

  const [showRevenue, setShowRevenue] = React.useState(true);
  const [showExpenses, setShowExpenses] = React.useState(true);
  // Left chart: single selection for revenue vs expenses
  const [selectedEntity, setSelectedEntity] = React.useState<string>("all");

  // Right chart: multi-selection for comparing expenses (default set after data loads)
  const [compareSelected, setCompareSelected] = React.useState<Set<string>>(
    new Set(),
  );
  const [hasSetDefaultSelection, setHasSetDefaultSelection] =
    React.useState(false);

  // Only expose categories that contain entities in this CEB dataset. Keep the
  // shared taxonomy order so the treemap, selectors, and legends read alike.
  const availableSystemGroups = React.useMemo(() => {
    if (!data) return [];

    const presentGroups = new Set(
      Object.entries(data.meta.entitiesByGroup)
        .filter(([, entities]) => entities.length > 0)
        .map(([group]) => group),
    );
    const orderedGroups = getSortedSystemGroupings()
      .map(([group]) => group)
      .filter((group) => presentGroups.delete(group));
    const additionalGroups = [...presentGroups].sort((a, b) =>
      a.localeCompare(b),
    );

    return [...orderedGroups, ...additionalGroups];
  }, [data]);

  const getItemSystemGroup = React.useCallback(
    (id: string): string | null => {
      if (!data || id === "all") return null;
      if (availableSystemGroups.includes(id)) return id;

      return (
        availableSystemGroups.find((group) =>
          data.meta.entitiesByGroup[group]?.includes(id),
        ) ?? null
      );
    },
    [availableSystemGroups, data],
  );

  const getItemCategoryColor = React.useCallback(
    (id: string) => {
      if (id === "all") return UN_BLUE;
      const group = getItemSystemGroup(id);
      return group
        ? (getSystemGroupingStyle(group).hexColor ?? "#6b7280")
        : "#6b7280";
    },
    [getItemSystemGroup],
  );

  // Load data on mount
  React.useEffect(() => {
    loadStaticData<EntityTrendsData>("entity-trends.json")
      .then(setData)
      .catch((error: unknown) => {
        console.error("Failed to load entity trends:", error);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  // Set default selection to top 4 system groups by expenses (once data loads)
  // Exclude catch-all categories like "Other Entities"
  React.useEffect(() => {
    if (data && !hasSetDefaultSelection) {
      // Categories to exclude from default selection
      const excludeFromDefault = new Set([
        "Other Entities",
        "Other Bodies",
        "Intergovernmental and Expert Bodies",
        "Other",
        "Uncategorized",
      ]);

      // Calculate total expenses for each system group (sum of latest year or all years)
      const groupExpenses: Array<{ group: string; total: number }> = [];

      for (const group of availableSystemGroups) {
        if (excludeFromDefault.has(group)) continue;

        const groupData = data.aggregates[group];
        if (groupData) {
          // Sum all non-null expenses
          const total = groupData.reduce(
            (sum, d) => sum + (d.expenses || 0),
            0,
          );
          groupExpenses.push({ group, total });
        }
      }

      // Sort by total expenses descending and take top 4
      groupExpenses.sort((a, b) => b.total - a.total);
      const top4 = groupExpenses.slice(0, 4).map((g) => g.group);

      setCompareSelected(new Set(top4));
      setHasSetDefaultSelection(true);
    }
  }, [availableSystemGroups, data, hasSetDefaultSelection]);

  // Build hierarchical groups for left chart (single select)
  const singleSelectGroups: SingleSelectGroup[] = React.useMemo(() => {
    if (!data) return [];

    // "All entities" as a top-level option (no children)
    const result: SingleSelectGroup[] = [
      {
        id: "all",
        label: "All organizations",
        children: [],
        color: UN_BLUE,
      },
    ];

    // System groups with their entities as children
    availableSystemGroups.forEach((group) => {
      result.push({
        id: group,
        label: getSystemGroupingStyle(group).label,
        children: data.meta.entitiesByGroup[group] || [],
        color: getSystemGroupingStyle(group).hexColor ?? "#6b7280",
      });
    });

    return result;
  }, [availableSystemGroups, data]);

  // Get label for selected entity
  const getSelectedLabel = React.useCallback(
    (id: string) => {
      if (id === "all") return "All organizations";
      if (availableSystemGroups.includes(id)) {
        return getSystemGroupingStyle(id).label;
      }
      return id;
    },
    [availableSystemGroups],
  );

  // Build hierarchical groups for right chart (multi-select)
  const compareGroups: HierarchicalGroup[] = React.useMemo(() => {
    if (!data) return [];

    // "All entities" as a top-level option
    const result: HierarchicalGroup[] = [
      {
        id: "all",
        label: "All organizations",
        bgColor: "bg-un-blue",
        children: [],
      },
    ];

    // System groups with their entities as children
    availableSystemGroups.forEach((group) => {
      result.push({
        id: group,
        label: getSystemGroupingStyle(group).label,
        bgColor: getSystemGroupingStyle(group).bgColor,
        children: data.meta.entitiesByGroup[group] || [],
      });
    });

    return result;
  }, [availableSystemGroups, data]);

  // Data for left chart (revenue vs expenses for selected entity)
  const revenueExpensesData = React.useMemo(() => {
    if (!data) return [];

    const entityData =
      selectedEntity === "all" || availableSystemGroups.includes(selectedEntity)
        ? data.aggregates[selectedEntity]
        : data.entities[selectedEntity];

    if (!entityData) return [];

    return entityData.map((item) => ({
      year: item.year.toString(),
      Revenue: item.revenue,
      Expenditure: item.expenses,
    }));
  }, [availableSystemGroups, data, selectedEntity]);

  // Data for right chart (compare expenses)
  const compareData = React.useMemo(() => {
    if (!data) return [];

    return data.meta.years.map((year) => {
      const point: Record<string, number | string | null> = {
        year: year.toString(),
      };

      Array.from(compareSelected).forEach((id) => {
        // Get the year data
        const entityData =
          id === "all" || availableSystemGroups.includes(id)
            ? data.aggregates[id]
            : data.entities[id];

        if (entityData) {
          const yearData = entityData.find((d) => d.year === year);
          const displayName = getSelectedLabel(id);
          point[displayName] = yearData?.expenses ?? null;
        }
      });

      return point;
    });
  }, [availableSystemGroups, data, compareSelected, getSelectedLabel]);

  // Get line configurations for compare chart
  const { compareLines, colorMap } = React.useMemo(() => {
    const result: { dataKey: string; color: string }[] = [];
    const colors = distinctLineColors(
      Array.from(compareSelected),
      getItemCategoryColor,
    );
    Array.from(compareSelected).forEach((id) => {
      const displayName = getSelectedLabel(id);
      const color = colors[id];

      result.push({
        dataKey: displayName,
        color,
      });
    });

    return { compareLines: result, colorMap: colors };
  }, [compareSelected, getItemCategoryColor, getSelectedLabel]);

  // Get color for a selected item (for legend chips)
  const getItemColor = React.useCallback(
    (id: string) => colorMap[id],
    [colorMap],
  );

  // Recharts draws no line for a single year, so one year gets a figure.
  const singleSeries = [
    ...(showRevenue ? [{ key: "Revenue", color: METRIC_COLORS.revenue }] : []),
    ...(showExpenses
      ? [{ key: "Expenditure", color: METRIC_COLORS.expenses }]
      : []),
  ];
  const singleOnlyYear = onlyYear(
    revenueExpensesData,
    singleSeries.map((series) => series.key),
  );
  const compareOnlyYear = onlyYear(
    compareData,
    compareLines.map((line) => line.dataKey),
  );

  return (
    <>
      {/* Charts container - grid for aligned columns */}
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-6">
        {/* Chart A: Revenue vs Expenses (single selection) */}
        <div className="flex flex-col" data-money-chart>
          {/* Title and selector */}
          <div className="space-y-2 pb-3">
            <ChartHeading>Revenue and expenditure over time</ChartHeading>
            <div className="flex flex-wrap items-center gap-2">
              <HierarchicalSingleSelect
                groups={singleSelectGroups}
                selected={selectedEntity}
                onChange={setSelectedEntity}
                getLabel={getSelectedLabel}
              />

              <LegendLabel
                label="Revenue"
                color={METRIC_COLORS.revenue}
                selected={showRevenue}
                onToggle={() => setShowRevenue((current) => !current)}
              />
              <LegendLabel
                label="Expenditure"
                color={METRIC_COLORS.expenses}
                selected={showExpenses}
                onToggle={() => setShowExpenses((current) => !current)}
              />
            </div>
          </div>

          {/* Chart - mt-auto pushes to bottom of grid cell */}
          <div
            className={cn(
              "mt-auto w-full shrink-0",
              !loading && compareSelected.size === 0 && "max-sm:h-auto!",
            )}
            style={{ height: TREND_CHART_HEIGHT }}
          >
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                Loading trends…
              </div>
            ) : loadError ? (
              <div
                className="flex h-full items-center justify-center text-red-700"
                role="alert"
              >
                Trend data could not be loaded.
              </div>
            ) : !showRevenue && !showExpenses ? (
              <div
                className="flex h-full items-center justify-center text-gray-500"
                role="status"
              >
                Select Revenue or Expenditure to show the trend.
              </div>
            ) : revenueExpensesData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                No data available for {getSelectedLabel(selectedEntity)}
              </div>
            ) : singleOnlyYear ? (
              <SingleYearFigure
                year={singleOnlyYear.year}
                items={figureItems(singleOnlyYear.row, singleSeries)}
                formatValue={formatBudget}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={revenueExpensesData}
                  margin={TREND_CHART_MARGIN}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis
                    dataKey="year"
                    interval="preserveEnd"
                    ticks={yearTicks(
                      revenueExpensesData.map((row) => row.year),
                    )}
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={{ stroke: "#e5e7eb" }}
                  />
                  <YAxis
                    {...trendYAxisProps()}
                    {...niceLineAxis(revenueExpensesData, [
                      "Revenue",
                      "Expenditure",
                    ])}
                    tickFormatter={formatBudgetTick}
                  />
                  <Tooltip
                    content={(props) => <FinancialChartTooltip {...props} />}
                  />
                  {showRevenue && (
                    <Line
                      type="monotone"
                      dataKey="Revenue"
                      stroke={METRIC_COLORS.revenue}
                      strokeWidth={2}
                      dot={isolatedDot(
                        revenueExpensesData,
                        "Revenue",
                        METRIC_COLORS.revenue,
                      )}
                      activeDot={{ r: 4, strokeWidth: 0 }}
                      connectNulls={false}
                    />
                  )}
                  {showExpenses && (
                    <Line
                      type="monotone"
                      dataKey="Expenditure"
                      stroke={METRIC_COLORS.expenses}
                      strokeWidth={2}
                      dot={isolatedDot(
                        revenueExpensesData,
                        "Expenditure",
                        METRIC_COLORS.expenses,
                      )}
                      activeDot={{ r: 4, strokeWidth: 0 }}
                      connectNulls={false}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
          <TrendGapNote
            show={
              !loading &&
              !loadError &&
              !singleOnlyYear &&
              hasLineGaps(
                revenueExpensesData,
                singleSeries.map((series) => series.key),
              )
            }
          />
        </div>

        {/* Chart B: Compare expenses (multi-selection) */}
        <div className="flex flex-col" data-money-chart>
          {/* Title and chips */}
          <div className="space-y-2 pb-3">
            <ChartHeading>Compare expenditure over time</ChartHeading>
            <HierarchicalMultiSelect
              groups={compareGroups}
              selected={compareSelected}
              onChange={setCompareSelected}
              getItemColor={getItemColor}
              addLabel="Add"
            />
          </div>

          {/* Chart - mt-auto pushes to bottom of grid cell */}
          <div
            className={cn(
              "mt-auto w-full shrink-0",
              !loading && compareSelected.size === 0 && "max-sm:h-auto!",
            )}
            style={{ height: TREND_CHART_HEIGHT }}
          >
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                Loading trends…
              </div>
            ) : loadError ? (
              <div
                className="flex h-full items-center justify-center text-red-700"
                role="alert"
              >
                Trend data could not be loaded.
              </div>
            ) : compareSelected.size === 0 ? (
              <div className="flex h-full items-center justify-center text-gray-500 max-sm:py-6">
                Select at least one organization to view trends
              </div>
            ) : compareOnlyYear ? (
              <SingleYearFigure
                year={compareOnlyYear.year}
                items={figureItems(
                  compareOnlyYear.row,
                  compareLines.map((line) => ({
                    key: line.dataKey,
                    color: line.color,
                  })),
                )}
                formatValue={formatBudget}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={compareData} margin={TREND_CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis
                    dataKey="year"
                    interval="preserveEnd"
                    ticks={yearTicks(compareData.map((row) => row.year))}
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={{ stroke: "#e5e7eb" }}
                  />
                  <YAxis
                    {...trendYAxisProps()}
                    {...niceLineAxis(
                      compareData,
                      compareLines.map((line) => line.dataKey),
                    )}
                    tickFormatter={formatBudgetTick}
                  />
                  <Tooltip
                    content={(props) => <FinancialChartTooltip {...props} />}
                  />
                  {compareLines.map((line) => (
                    <Line
                      key={line.dataKey}
                      type="monotone"
                      dataKey={line.dataKey}
                      stroke={line.color}
                      strokeWidth={2}
                      dot={isolatedDot(compareData, line.dataKey, line.color)}
                      activeDot={{ r: 4, strokeWidth: 0 }}
                      connectNulls={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
          <TrendGapNote
            show={
              !loading &&
              !loadError &&
              !compareOnlyYear &&
              hasLineGaps(
                compareData,
                compareLines.map((line) => line.dataKey),
              )
            }
          />
        </div>
      </div>
    </>
  );
}

type YearRow = Readonly<Record<string, unknown>>;

/** The year and row when exactly one year has a value for the keys. */
function onlyYear(
  rows: readonly YearRow[],
  keys: readonly string[],
): { year: string; row: YearRow } | null {
  const reported = rows.filter((row) =>
    keys.some((key) => isReported(row[key])),
  );
  return reported.length === 1
    ? { year: String(reported[0].year), row: reported[0] }
    : null;
}

function figureItems(
  row: YearRow,
  series: readonly { key: string; color: string }[],
) {
  return series.flatMap(({ key, color }) => {
    const value = row[key];
    return isReported(value) ? [{ key, label: key, color, value }] : [];
  });
}
