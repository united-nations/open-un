"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";
import { viewOptionIcons } from "@/components/viewOptionIcons";

import { SectionHeading, ChartHeading } from "@/components/ContentHeading";
import { useEffect, useMemo, useState } from "react";
import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { TableHead } from "@un-eosg/ui/components/data-table";
import { ChevronDown, ChevronUp } from "lucide-react";
import { RankedDetailList } from "@/components/RankedDetailList";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { HierarchicalMultiSelect } from "@/components/ui/hierarchical-multi-select";
import { TREND_CHART_HEIGHT } from "@/components/charts/trendLayout";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import {
  RegularBudgetOutstandingTrendsChart,
  type AssessmentFiles,
} from "@/components/RegularBudgetOutstandingTrendsChart";
import {
  EstimateChip,
  RegularBudgetVintageChart,
} from "@/components/RegularBudgetVintageChart";
import { useRegularBudgetOutstanding } from "@/hooks/useRegularBudgetOutstanding";
import { useYearRanges } from "@/lib/useYearRanges";
import { SHOW_REGULAR_BUDGET_OUTSTANDING_ESTIMATE } from "@/lib/featureFlags";
import { loadYearData } from "@/lib/data";
import {
  formatAssessmentCurrency as money,
  formatAssessmentDate as date,
} from "@/lib/regularBudgetContributors";
import {
  formatOutstandingPercent as percent,
  formatReportedOutstandingTotal,
  outstandingAmount,
  outstandingChange,
  percentageOf,
  OUTSTANDING_TOTAL_COLOR,
  assignOutstandingCountryColors,
} from "@/lib/regularBudgetOutstanding";
import type {
  RegularBudgetContributorsData,
  RegularBudgetOutstandingContributor,
} from "@/types";
import { useListOptions } from "@/hooks/useListOptions";
import { useMapSearch } from "@/components/MapSearch";
import { memberStateKeywords } from "@/lib/memberStateTerms";
import { usePanelHashValue } from "@/hooks/useDeepLink";

type SortKey = "name" | "amount" | "share" | "relative" | "change" | "percent";
const TABLE_COLUMNS = "28% 13% 14% 21% 12% 12%";

/** The balances chart; it owns the panels opened from it. */
export const OUTSTANDING_CHART = "regular-budget-outstanding-chart";

export function RegularBudgetOutstandingView({
  onSelect,
}: {
  onSelect: (name: string, year: number) => void;
}) {
  // One find field for the chart, the table and the list (in the header).
  const chartSearch = useChartSearch("Member States");
  const listOptions = useListOptions(null, { filter: false });
  // The panel lives in RegularBudgetContributorsTreemap; the URL says which
  // Member State is open.
  const openName = usePanelHashValue("regular-budget-contributor");
  const { rows, error } = useRegularBudgetOutstanding();
  const range = useYearRanges().regularBudgetOutstanding;
  const assessmentYears = useYearRanges().regularBudgetContributors.years;
  const year = useGlobalYear();
  const hasYear = range.years.includes(year);
  const [view, setView] = useState("treemap");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(["all"]));
  const selectedCountries = [...selected].filter((name) => name !== "all");
  const vintageNames = useMemo(
    () =>
      selected.has("all") ? [] : [...selected].filter((name) => name !== "all"),
    [selected],
  );
  const [countryColors, setCountryColors] = useState<Record<string, string>>(
    {},
  );
  const [assessments, setAssessments] = useState<AssessmentFiles>({});
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({
    key: "amount",
    ascending: false,
  });
  useEffect(() => {
    let active = true;
    Promise.all(
      assessmentYears.map(async (value) => {
        try {
          return [
            value,
            await loadYearData<RegularBudgetContributorsData>(
              "regular-budget-contributors",
              value,
            ),
          ] as const;
        } catch {
          return [value, null] as const;
        }
      }),
    ).then((entries) => {
      if (active) setAssessments(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [assessmentYears]);
  const snapshot = rows?.find((row) => row.meta.year === year);
  const previous = rows?.find((row) => row.meta.year === year - 1);
  const tableRows = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.contributors
      .map((row) => {
        const change = outstandingChange(
          row.outstanding_amount,
          outstandingAmount(previous, [row.name]),
        );
        const assessment =
          assessments[year]?.contributors.find((item) => item.name === row.name)
            ?.assessment_amount ?? null;
        return {
          ...row,
          amount: row.outstanding_amount,
          share: percentageOf(
            row.outstanding_amount,
            outstandingAmount(snapshot),
          ),
          relative: percentageOf(row.outstanding_amount, assessment),
          change: change.amount,
          percent: change.percent,
          newBalance: change.newBalance,
        };
      })
      .sort((a, b) => {
        if (sort.key === "name")
          return a.name.localeCompare(b.name) * (sort.ascending ? 1 : -1);
        const left = a[sort.key];
        const right = b[sort.key];
        if (left === null)
          return right === null ? a.name.localeCompare(b.name) : 1;
        if (right === null) return -1;
        return (
          (left - right) * (sort.ascending ? 1 : -1) ||
          a.name.localeCompare(b.name)
        );
      });
  }, [snapshot, previous, assessments, year, sort]);
  // The chart draws positive balances only; the table and the list show all.
  const searchItems = useMemo(
    () =>
      tableRows
        .filter((row) => view !== "treemap" || row.amount > 0)
        .map((row) => ({ label: row.name })),
    [tableRows, view],
  );
  const search = useMapSearch(
    searchItems,
    (item) => [item.label, ...memberStateKeywords(item.label)],
    "Member States",
    chartSearch,
    { filters: view !== "treemap" },
  );
  const matchingNames = search.matches
    ? new Set(search.matches.map((item) => item.label))
    : null;
  const shownRows = matchingNames
    ? tableRows.filter((row) => matchingNames.has(row.name))
    : tableRows;
  if (error)
    return (
      <section className="mt-12 text-sm text-red-700" role="alert">
        {error}
      </section>
    );
  if (rows && hasYear && !snapshot)
    throw new Error(`Outstanding contributions: no snapshot for ${year}`);
  if (!rows)
    return (
      <section className="mt-12 text-sm text-gray-500" role="status">
        Loading outstanding contributions…
      </section>
    );
  const treemapRows: GroupedTreemapRow<
    string,
    never,
    RegularBudgetOutstandingContributor,
    never
  >[] = tableRows
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .map((row) => ({
      key: row.name,
      label: row.name,
      color: "var(--color-au-chico)",
      leaves: [
        {
          key: row.name,
          label: row.name,
          keywords: memberStateKeywords(row.name),
          value: row.amount,
          color: "var(--color-au-chico)",
          data: row,
          accessibleDescription: `${percent(row.share)} of reported total. Balance at ${snapshot?.meta.as_of}`,
          onActivate: () => onSelect(row.name, year),
        },
      ],
    }));
  const sortColumn = (key: SortKey, label: string) => (
    <TableHead
      numeric={key !== "name"}
      className="py-3"
      aria-sort={
        sort.key === key
          ? sort.ascending
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button
        type="button"
        className="inline-flex items-center gap-0.5 whitespace-nowrap transition-colors hover:text-foreground"
        aria-label={`Sort ${label} ${sort.key === key ? (sort.ascending ? "descending" : "ascending") : key === "name" ? "ascending" : "descending"}`}
        title={
          {
            name: "Sort by Member State",
            amount:
              "Balance the Committee reports as outstanding on this date, including earlier years",
            share:
              "Country balance divided by the reported total at this snapshot",
            relative:
              "Accumulated outstanding balance divided by the annual assessment; can exceed 100%",
            change:
              "Balance minus the preceding year’s autumn balance; not cash paid",
            percent:
              "Change divided by the preceding year’s balance; undefined when that balance was zero",
          }[key]
        }
        onClick={() =>
          setSort({
            key,
            ascending: sort.key === key ? !sort.ascending : key === "name",
          })
        }
      >
        {label}
        {sort.key === key && sort.ascending ? (
          <ChevronUp
            aria-hidden="true"
            className="size-3.5 shrink-0 text-un-blue-text"
          />
        ) : (
          <ChevronDown
            aria-hidden="true"
            className={`size-3.5 shrink-0 ${sort.key === key ? "text-un-blue-text" : "opacity-40"}`}
          />
        )}
      </button>
    </TableHead>
  );
  return (
    <section
      className="mt-8 scroll-mt-40 space-y-3 border-t border-gray-200 pt-4"
      aria-labelledby="outstanding-heading"
      id="regular-budget-outstanding"
    >
      <div>
        <SectionHeading
          id="outstanding-heading"
          anchor="regular-budget-outstanding"
        >
          Outstanding contributions
        </SectionHeading>
        <p className="mt-2 text-gray-600">
          The UN Secretariat reports these balances in its financial situation
          presentation on the date shown. They include earlier years.
        </p>
      </div>
      <div id={OUTSTANDING_CHART}>
        {!snapshot ? (
          <YearNotice
            year={year}
            years={range.years}
            what="Outstanding contributions data"
          />
        ) : (
          <ChartFrame
            header={
              <div
                className="flex flex-wrap items-center gap-4"
                data-outstanding-controls
              >
                <SegmentedControl
                  label="Outstanding contributions display"
                  iconOnly
                  options={[
                    {
                      value: "treemap",
                      label: "Chart",
                      icon: viewOptionIcons.chart,
                    },
                    {
                      value: "table",
                      label: "Table",
                      icon: viewOptionIcons.table,
                    },
                    {
                      value: "list",
                      label: "List",
                      icon: viewOptionIcons.list,
                    },
                  ]}
                  value={view}
                  onValueChange={setView}
                />
                <ChartYearSelector />
                {search.field}
                <p className="text-sm text-gray-600" data-outstanding-as-of>
                  Outstanding at{" "}
                  <span className="font-medium whitespace-nowrap text-gray-900">
                    {date(snapshot.meta.as_of)}
                  </span>
                </p>
                <dl
                  className="ml-auto flex items-center gap-6 text-right"
                  data-outstanding-summary
                >
                  <div>
                    <dt className="text-sm text-gray-600">Member States</dt>
                    <dd className="text-2xl font-medium">
                      {tableRows.filter((row) => row.amount > 0).length}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-600">Reported total</dt>
                    <dd className="text-2xl font-medium">
                      {formatReportedOutstandingTotal(snapshot)}
                    </dd>
                  </div>
                </dl>
              </div>
            }
          >
            {view === "treemap" ? (
              <GroupedTreemap<
                string,
                never,
                RegularBudgetOutstandingContributor,
                never
              >
                search={chartSearch}
                narrowView="chart"
                listOptions={listOptions}
                viewControlPlacement="start"
                rows={treemapRows}
                plotClassName="h-[460px] sm:h-[560px]"
                showLeafValues
                totalLabel="Outstanding"
                formatValue={money}
                formatAccessibleValue={money}
                hideHeader
                hideList
                selectedId={openName}
                showRowLabels={false}
                layout={{ rowGap: 2, leafGap: 2 }}
                emptyContent={
                  <p className="p-6 text-sm text-gray-500">
                    No positive outstanding balances. Use the table to see zero
                    balances.
                  </p>
                }
              />
            ) : view === "list" ? (
              <RankedDetailList
                {...listOptions}
                label="Outstanding balances by Member State"
                empty={
                  <p className="text-sm text-gray-500">
                    {tableRows.length
                      ? "No Member States match the search."
                      : "No Member States are reported."}
                  </p>
                }
                rankAmong={tableRows.map((row) => ({
                  id: row.name,
                  amount: row.amount,
                }))}
                items={shownRows.map((row) => ({
                  id: row.name,
                  selected: row.name === openName,
                  label: row.name,
                  amount: row.amount,
                  value: money(row.amount),
                  color: "var(--color-au-chico)",
                  onOpen: () => onSelect(row.name, year),
                }))}
              />
            ) : (
              <div className="overflow-x-auto rounded border border-gray-200">
                <table
                  className="block w-full min-w-[60rem] text-sm"
                  data-outstanding-table
                >
                  <caption className="sr-only">
                    Outstanding contributions at {date(snapshot.meta.as_of)}.
                    Balances include earlier years and can exceed one year’s
                    assessment.
                  </caption>
                  <thead className="block overflow-y-hidden bg-gray-50 [scrollbar-gutter:stable]">
                    <tr
                      className="grid"
                      style={{ gridTemplateColumns: TABLE_COLUMNS }}
                    >
                      {sortColumn("name", "Member State")}
                      {sortColumn("amount", "Outstanding")}
                      {sortColumn("share", "Share of reported total")}
                      {sortColumn("relative", "Balance / assessment (%)")}
                      {sortColumn("change", "Change ($)")}
                      {sortColumn("percent", "Change (%)")}
                    </tr>
                  </thead>
                  <tbody className="block max-h-[560px] overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]">
                    {shownRows.map((row) => (
                      <tr
                        key={row.name}
                        data-list-row=""
                        aria-current={
                          row.name === openName ? "true" : undefined
                        }
                        className="grid border-t border-gray-100"
                        style={{ gridTemplateColumns: TABLE_COLUMNS }}
                      >
                        <th
                          scope="row"
                          className="px-3 py-2 text-left font-normal"
                        >
                          <button
                            type="button"
                            className="text-left text-un-blue hover:underline"
                            onClick={() => onSelect(row.name, year)}
                          >
                            {row.name}
                          </button>
                        </th>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {money(row.amount)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {percent(row.share)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {percent(row.relative)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {row.change === null
                            ? "Unavailable"
                            : `${row.change > 0 ? "+" : ""}${money(row.change)}`}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {row.newBalance
                            ? "New balance"
                            : row.percent === null && row.change === 0
                              ? "–"
                              : percent(row.percent, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!shownRows.length && (
                  <p className="p-4 text-sm text-gray-500">
                    {tableRows.length
                      ? "No Member States match the search."
                      : "No Member States are reported."}
                  </p>
                )}
              </div>
            )}
          </ChartFrame>
        )}
      </div>
      <div
        className={`grid grid-cols-1 gap-8 pt-4 lg:gap-6 ${SHOW_REGULAR_BUDGET_OUTSTANDING_ESTIMATE ? "lg:grid-cols-2" : ""}`}
      >
        <div className="min-w-0 space-y-3" data-outstanding-comparison>
          <ChartHeading as="h3">
            Outstanding contributions over time
          </ChartHeading>
          <HierarchicalMultiSelect
            groups={[
              {
                id: "all",
                label: "All Member States",
                bgColor: "bg-au-chico",
                // Without a snapshot for the year: every Member State
                // with a reported balance in any year.
                children: snapshot
                  ? snapshot.contributors.map((row) => row.name)
                  : [
                      ...new Set(
                        rows.flatMap((row) =>
                          row.contributors.map((item) => item.name),
                        ),
                      ),
                    ].sort((a, b) => a.localeCompare(b)),
              },
            ]}
            selected={selected}
            onChange={(next) => {
              setSelected(next);
              setCountryColors((current) =>
                assignOutstandingCountryColors(
                  current,
                  [...next].filter((name) => name !== "all"),
                ),
              );
            }}
            getItemColor={(id) =>
              id === "all" ? OUTSTANDING_TOTAL_COLOR : countryColors[id]
            }
            addLabel="Add"
          />
          {selected.size > 0 ? (
            <RegularBudgetOutstandingTrendsChart
              rows={rows}
              names={selectedCountries}
              includeTotal={selected.has("all")}
              countryColors={countryColors}
              assessments={assessments}
              variant="line"
              showLegend={false}
            />
          ) : (
            <div
              className="flex items-center justify-center text-sm text-gray-500"
              style={{ height: TREND_CHART_HEIGHT }}
            >
              Select Member States to view the trend.
            </div>
          )}
        </div>
        {SHOW_REGULAR_BUDGET_OUTSTANDING_ESTIMATE && (
          <div className="min-w-0 space-y-3" data-outstanding-vintage-panel>
            <ChartHeading as="h3">
              <span className="inline-flex flex-wrap items-baseline gap-2">
                Outstanding by assessment year
                <EstimateChip />
              </span>
            </ChartHeading>
            <p className="text-sm text-gray-600" data-outstanding-vintage-note>
              Estimate made by this site with the oldest-first rule. The UN does
              not publish this split.
            </p>
            {selected.size > 0 ? (
              <RegularBudgetVintageChart names={vintageNames} />
            ) : (
              <div
                className="flex items-center justify-center text-sm text-gray-500"
                style={{ height: TREND_CHART_HEIGHT }}
              >
                Select Member States to view the estimate.
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
