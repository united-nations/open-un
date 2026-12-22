"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";

import type { ReactNode } from "react";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { pooledFundsAggregate } from "@/lib/sources/pooledSrc";

import { GroupedTreemap } from "@un-eosg/ui/components/grouped-treemap";
import { FinancialFlowColumnSelect } from "@/components/FinancialFlowColumnSelect";
import { usePanelHashValue } from "@/hooks/useDeepLink";
import { TREEMAP_ROW_BAND_HEIGHT } from "@/components/charts/treemapSizing";
import { SHARED_FUND_BORDER } from "@/lib/pooledFundsOverlap";
import {
  formatPooledAmount,
  pooledFundColor,
  POOLED_FUND_METRICS,
} from "@/lib/pooledFunds";
import type {
  PooledFundsIndex,
  PooledFundYearSummary,
  PooledFundMetric,
} from "@/types";
import { useListOptions } from "@/hooks/useListOptions";
import { searchListItems } from "@/lib/listFilter";

export function PooledFundsTreemap({
  data,
  annual,
  metric,
  typology,
  onTypology,
  onFund,
  plotHeight,
  sharedIds,
  measureControl,
}: {
  /** The measure switch, first in the toolbar after the view toggle. */
  measureControl?: ReactNode;
  /** Plot height in pixels; the page scales it so areas compare. */
  plotHeight: number;
  /** Funds that OCHA also reports. Their tiles get a marked border. */
  sharedIds: ReadonlySet<string>;
  data: PooledFundsIndex;
  annual: PooledFundYearSummary;
  metric: PooledFundMetric;
  typology: string;
  onTypology: (value: string) => void;
  onFund: (id: string) => void;
}) {
  const chartSearch = useChartSearch("funds");
  const listOptions = useListOptions(null, { filter: false });
  // The panel lives in PooledFundsOverview; the URL says which fund is open.
  const fundLink = usePanelHashValue("mptf-fund");
  const definition = POOLED_FUND_METRICS[metric];
  const types = [
    ...new Set(
      Object.values(annual.funds).map(
        (fund) => fund.typology ?? "Not specified",
      ),
    ),
  ].sort();
  const entries = Object.entries(annual.funds).map(([id, amounts]) => ({
    ...data.funds[id],
    ...amounts,
    category: amounts.category ?? "Not specified",
  }));
  const matching = entries.filter(
    (fund) =>
      typology === "all" || (fund.typology ?? "Not specified") === typology,
  );
  // Annual source observations can be unavailable. Never turn their nulls into zero.
  const reported = matching.filter((fund) => fund[metric] !== null);
  const signedTotal = reported.reduce(
    (sum, fund) => sum + (fund[metric] ?? 0),
    0,
  );
  const groups = [...new Set(matching.map((fund) => fund.category))];
  return (
    <GroupedTreemap
      search={chartSearch}
      yearControl={<ChartYearSelector />}
      narrowView="chart"
      listOptions={listOptions}
      className="[&>div:nth-child(2)]:flow-root"
      controlsClassName="self-start"
      rows={groups.map((category) => ({
        key: category,
        label: category,
        color: pooledFundColor(category),
        leaves: matching
          .filter(
            (fund) => fund.category === category && (fund[metric] ?? 0) > 0,
          )
          .sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0))
          .map((fund) => ({
            key: fund.id,
            label: fund.name,
            value: fund[metric]!,
            color: pooledFundColor(category),
            ...(sharedIds.has(fund.id)
              ? {
                  ...SHARED_FUND_BORDER,
                  accessibleDescription: "Also reported by OCHA",
                  listNote: "Also reported by OCHA",
                }
              : {}),
            onActivate: () => onFund(fund.id),
          })),
      }))}
      additionalListItems={searchListItems(
        matching
          .filter((fund) => fund[metric] === null || fund[metric]! <= 0)
          .map((fund) => ({
            id: fund.id,
            selected: fund.id === fundLink,
            label: fund.name,
            value: formatPooledAmount(fund[metric]),
            amount: fund[metric] ?? 0,
            group: { key: fund.category, label: fund.category },
            description: fund.category,
            onOpen: () => onFund(fund.id),
          })),
        chartSearch.value,
      )}
      showRowLabels
      showLeafValues
      plotStyle={{ height: plotHeight }}
      // Site-wide controls: Chart / List as a small icon toggle at the very
      // left, then the measure; the fund-type filter sits one row below.
      viewControlPlacement="start"
      leadingControls={measureControl}
      rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
      selectedId={fundLink}
      totalLabel={definition.totalLabel}
      summaries={[
        {
          key: "total",
          label: definition.totalLabel,
          value: reported.length ? (
            <SrcAggregate
              partsId={partsId("pooled-funds", annual.year, metric, typology)}
              from={`MPTF Office Gateway snapshot ${annual.snapshotAt} → pooled-funds-${annual.year}.json · funds[].${metric} (sum)`}
              build={() =>
                pooledFundsAggregate(
                  annual.year,
                  metric,
                  annual.snapshotAt,
                  reported.map((fund) => ({
                    id: fund.id,
                    name: fund.name,
                    amount: fund[metric] ?? 0,
                  })),
                  signedTotal,
                  typology === "all" && annual.totals[metric] != null
                    ? {
                        value: annual.totals[metric],
                        from: `pooled-funds-${annual.year}.json · totals.${metric}`,
                      }
                    : undefined,
                )
              }
            >
              {formatPooledAmount(signedTotal)}
            </SrcAggregate>
          ) : (
            formatPooledAmount(null)
          ),
        },
      ]}
      formatValue={formatPooledAmount}
      formatAccessibleValue={formatPooledAmount}
      secondaryControls={
        <div className="mt-3">
          <div role="group" aria-label="Fund typology">
            <FinancialFlowColumnSelect
              label="Fund typology"
              value={typology}
              onChange={onTypology}
              compact
              contentClassName="w-72 max-w-[calc(100vw-2rem)]"
              options={[
                { value: "all", label: "All fund types" },
                ...(typology !== "all" && !types.includes(typology)
                  ? [
                      {
                        value: typology,
                        label: `${typology} (unavailable in ${annual.year})`,
                      },
                    ]
                  : []),
                ...types.map((type) => ({ value: type, label: type })),
              ]}
            />
          </div>
        </div>
      }
      emptyContent={
        <div className="flex h-full items-center justify-center text-sm text-gray-500">
          No positive reported amounts match these filters. Use List to inspect
          other observations.
        </div>
      }
    />
  );
}
