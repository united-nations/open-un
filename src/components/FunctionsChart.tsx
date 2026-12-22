"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";

import { PanelOwnPageLink } from "@/components/PanelOwnPageLink";

import { PanelNotFound } from "@/components/PanelNotFound";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebFrom, functionsAggregate } from "@/lib/sources/cebSrc";
import { ChartHeading } from "@/components/ContentHeading";
import { FunctionInfo } from "@/components/FunctionDefinitionsHint";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { useCallback, useState } from "react";
import { GroupedTreemap } from "@un-eosg/ui/components/grouped-treemap";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelBar,
  FinancialPanelHeading,
  FinancialPanelRankedRow,
  FinancialPanelTotalRow,
} from "@un-eosg/ui/components/financial-panel-parts";
import { YearNotice } from "@/components/YearNotice";
import { SidebarControls } from "@/components/SidebarControls";
import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { useFunctionExpenses } from "@/hooks/useFunctionExpenses";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import {
  clearSidebarHash,
  navigateToSidebar,
  useDeepLink,
  usePanelHashValue,
} from "@/hooks/useDeepLink";
import {
  UN_FUNCTIONS,
  FUNCTION_SERIES,
  type FunctionExpenses,
  type UnFunctionKey,
} from "@/lib/functions";
import { formatBudget } from "@/lib/entities";
import { useGlobalYear } from "@/lib/globalYear";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { useListOptions } from "@/hooks/useListOptions";
import { useChartSearch } from "@/hooks/useChartSearch";
import { searchListItems } from "@/lib/listFilter";
import type { RankedDetailItem } from "@un-eosg/ui/components/ranked-detail-list";

export function FunctionsChart() {
  const chartSearch = useChartSearch("organizations");
  const listOptions = useListOptions(null, { filter: false });
  const { data, error } = useFunctionExpenses();
  const year = useGlobalYear();
  const [pending, setSelected] = useDeepLink({
    hashPrefix: "function",
    onNavigateAway: (): void => setSelected(null),
  });
  const selected =
    UN_FUNCTIONS.find((item) => item.key === pending)?.key ?? null;
  // The organization panel is opened by the page's panel host; its tiles in
  // every function are marked as selected.
  const openEntity = usePanelHashValue("entity");
  const close = useCallback(() => {
    setSelected(null);
    clearSidebarHash();
  }, [setSelected]);
  if (!data)
    return (
      <div
        role="status"
        className={`flex items-center justify-center text-sm text-gray-500 ${BIG_CHART_HEIGHT_CLASS}`}
      >
        {error
          ? "Function expenditure could not be loaded. Please reload to try again."
          : "Loading expenditure by function…"}
      </div>
    );
  const row = data.data.find((item) => item.year === year);
  const sidebar = selected ? (
    <FunctionSidebar
      key={selected}
      functionKey={selected}
      data={data}
      onClose={close}
    />
  ) : (
    pending !== null && (
      <PanelNotFound value={pending} what="function" onClose={close} />
    )
  );
  if (!row)
    return (
      <>
        <YearNotice
          year={year}
          years={data.meta.years}
          what="Function expenditure data"
        />
        {sidebar}
      </>
    );
  // Largest function first; the legacy Other category last.
  const rows = UN_FUNCTIONS.map((item) => ({
    key: item.key,
    label: item.label,
    labelAddon: <FunctionInfo functionKey={item.key} className="p-0.5" />,
    value: row.functions[item.key] ?? 0,
    color: item.color,
    leaves: Object.entries(row.entities)
      .map(([entity, amounts]) => ({
        // One organization has a tile in several functions; the same leaf
        // key marks all of them as selected.
        key: entity,
        label: entity,
        value: amounts[item.key] ?? 0,
        color: item.color,
        onActivate: () => navigateToSidebar("entity", entity),
      }))
      .filter((leaf) => leaf.value > 0)
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)),
  }))
    .filter((group) => group.leaves.length > 0)
    .sort(
      (a, b) =>
        Number(a.key === "legacy-other") - Number(b.key === "legacy-other") ||
        b.value - a.value,
    );
  // The chart draws positive amounts only. A negative amount of an
  // organization in a function is a row of the List view, in its function,
  // and opens the same panel.
  const negativeListItems: RankedDetailItem[] = UN_FUNCTIONS.flatMap((item) =>
    Object.entries(row.entities)
      .filter(([, amounts]) => (amounts[item.key] ?? 0) < 0)
      .map(([entity, amounts]) => ({
        id: `negative:${item.key}:${entity}`,
        selected: entity === openEntity,
        label: entity,
        amount: amounts[item.key] ?? 0,
        value: formatBudget(amounts[item.key] ?? 0),
        color: item.color,
        group: {
          key: item.key,
          label: item.label,
          color: item.color,
          labelAddon: <FunctionInfo functionKey={item.key} className="p-0.5" />,
        },
        onOpen: () => navigateToSidebar("entity", entity),
      })),
  );
  return (
    <>
      <GroupedTreemap
        search={chartSearch}
        yearControl={<ChartYearSelector />}
        narrowView="chart"
        listOptions={listOptions}
        viewControlPlacement="start"
        className="[&>div:first-child]:flex [&>div:first-child]:min-h-24 [&>div:first-child]:items-end [&>div:first-child>div]:w-full [&>div:nth-child(2)]:flow-root"
        rows={rows}
        additionalListItems={searchListItems(
          negativeListItems,
          chartSearch.value,
        )}
        // Every function is its own band, small functions side by side, so
        // that no "Other (n)" band sits next to the function "Other". The
        // rows are sorted by value.
        layout={{
          rowOrder: "input",
          orderedBands: true,
          minBandHeight: 28,
          rowGap: 3,
        }}
        showRowLabels
        showLeafValues
        rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
        plotClassName={BIG_CHART_HEIGHT_CLASS}
        plotStyle={{ marginTop: 10 }}
        selectedId={openEntity}
        totalLabel="Total expenditure"
        summaries={[
          {
            key: "total",
            label: "Total expenditure",
            value: (
              <SrcAggregate
                partsId={partsId("ceb-functions", row.year)}
                from={cebFrom(
                  "function-expenses",
                  row.year,
                  `data[year=${row.year}].total`,
                )}
                build={() => functionsAggregate(row)}
              >
                {formatBudget(row.total)}
              </SrcAggregate>
            ),
          },
        ]}
        formatValue={formatBudget}
        formatAccessibleValue={formatBudget}
        emptyContent={
          <div className="flex h-full items-center justify-center text-sm text-gray-500">
            No positive expenditure by function is reported for {row.year}.
          </div>
        }
      />
      {row.year < data.meta.classificationStartYear && (
        <p className="mt-3 text-sm text-gray-600">
          Before 2018, CEB used a different classification. The legacy Other
          category is retained separately; comparisons across 2018 are limited.
        </p>
      )}
      {sidebar}
    </>
  );
}

export function FunctionsTrendsChart() {
  const { data, error } = useFunctionExpenses();
  if (!data)
    return (
      <p role="status" className="text-sm text-gray-500">
        {error
          ? "Function expenditure could not be loaded."
          : "Loading expenditure by function…"}
      </p>
    );
  return (
    <section className="min-w-0 space-y-3">
      <ChartHeading>Expenditure by function over time</ChartHeading>
      <FinancingInstrumentChart
        height={240}
        legendClassName="content-end items-start"
        data={data.data.map((item) => ({
          year: String(item.year),
          ...item.functions,
        }))}
        series={FUNCTION_SERIES.map((item) => ({
          ...item,
          info: <FunctionInfo functionKey={item.key} className="ms-0.5 p-1" />,
        }))}
        // The legacy category is not in the current classification: a gap, not 0.
        outsideClassification={Object.fromEntries(
          data.data
            .filter((item) => item.year >= data.meta.classificationStartYear)
            .map((item) => [String(item.year), ["legacy-other"]]),
        )}
        accessibleTableLabel="Expenditure by function"
        filterable
        showShareToggle
      />
      <p className="text-sm text-slate-600">
        Classification changes in 2018; earlier years retain legacy Other.
        Amounts are nominal US dollars. Reporting coverage can change between
        years.
      </p>
    </section>
  );
}

export function FunctionSidebar({
  functionKey,
  data,
  onClose,
}: {
  functionKey: UnFunctionKey;
  data: FunctionExpenses;
  onClose: () => void;
}) {
  const year = useGlobalYear();
  const [showAll, setShowAll] = useState(false);
  const definition = UN_FUNCTIONS.find((item) => item.key === functionKey)!;
  const row = data.data.find((item) => item.year === year);
  const entities = Object.entries(row?.entities ?? {})
    .map(([name, amounts]) => ({ name, amount: amounts[functionKey] ?? 0 }))
    .filter((item) => item.amount !== 0)
    .sort((a, b) => b.amount - a.amount);
  const maximum = Math.max(1, ...entities.map((item) => Math.abs(item.amount)));
  const trends = data.data.map((item) => ({
    year: String(item.year),
    // An organization-year without this function stays a gap, not 0.
    [functionKey]: item.functions[functionKey] ?? null,
  }));
  return (
    <DetailDrawer
      titleId="function-panel-title"
      onClose={onClose}
      className="overflow-hidden sm:w-2/3 sm:min-w-[400px] md:w-1/2 lg:w-1/3 lg:min-w-[500px]"
    >
      <FinancialDetailPanel
        titleId="function-panel-title"
        className="sm:w-full"
        title={<DrawerTitle>{definition.label}</DrawerTitle>}
        controls={
          <>
            <PanelYearSelector years={data.meta.years} />
            <SidebarControls
              shareHash={`function=${functionKey}`}
              onClose={onClose}
              closeLabel="Close function details"
            />
          </>
        }
      >
        <PanelOwnPageLink
          drawer="function"
          value={functionKey}
          name={definition.label}
        />
        <div className="space-y-6">
          <p className="text-sm">{definition.description}</p>
          {!row && (
            <YearNotice
              year={year}
              years={data.meta.years}
              what="Function expenditure data"
            />
          )}
          {row && (
            <FinancialPanelTotalRow
              label="Total expenditure"
              value={
                row.functions[functionKey] == null
                  ? "Not reported"
                  : formatBudget(row.functions[functionKey])
              }
            />
          )}
          {row && (
            <section className="space-y-3">
              <FinancialPanelHeading>
                Expenditure by organization
              </FinancialPanelHeading>
              {(showAll ? entities : entities.slice(0, 10)).map((item) => (
                <FinancialPanelRankedRow
                  key={item.name}
                  label={item.name}
                  value={formatBudget(item.amount)}
                  onClick={() => navigateToSidebar("entity", item.name)}
                >
                  <FinancialPanelBar
                    percent={(Math.max(0, item.amount) / maximum) * 100}
                    color={definition.color}
                  />
                </FinancialPanelRankedRow>
              ))}
              {entities.length > 10 && (
                <button
                  className="text-sm text-un-blue hover:underline"
                  onClick={() => setShowAll(!showAll)}
                >
                  {showAll
                    ? "Show fewer"
                    : `Show all ${entities.length} organizations`}
                </button>
              )}
            </section>
          )}
          <section className="space-y-3">
            <FinancialPanelHeading>Expenditure over time</FinancialPanelHeading>
            <FinancingInstrumentChart
              yearSelect
              data={trends}
              series={FUNCTION_SERIES.filter(
                (item) => item.key === functionKey,
              )}
              showLegend={false}
            />
          </section>
        </div>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
