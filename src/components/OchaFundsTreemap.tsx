"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";

import type { ReactNode } from "react";
import { GroupedTreemap } from "@un-eosg/ui/components/grouped-treemap";
import { FinancialFlowColumnSelect } from "@/components/FinancialFlowColumnSelect";
import { TREEMAP_ROW_BAND_HEIGHT } from "@/components/charts/treemapSizing";
import { usePanelHashValue } from "@/hooks/useDeepLink";
import { SHARED_FUND_BORDER } from "@/lib/pooledFundsOverlap";
import { formatPooledAmount } from "@/lib/pooledFunds";
import { OCHA_TYPES, OCHA_METRICS, sumOchaAmounts } from "@/lib/ochaFunds";
import type { OchaAnnual, OchaIndex, OchaMetric } from "@/types/ocha";
import { useListOptions } from "@/hooks/useListOptions";
import { searchListItems } from "@/lib/listFilter";

export function OchaFundsTreemap({
  data,
  annual,
  metric,
  fundType,
  onFundType,
  onFund,
  plotHeight,
  sharedIds,
  measureControl,
}: {
  /** The measure switch, first in the toolbar after the view toggle. */
  measureControl?: ReactNode;
  /** Plot height in pixels; the page scales it so areas compare. */
  plotHeight: number;
  /** Funds that the MPTF Office also reports. Their tiles get a marked border. */
  sharedIds: ReadonlySet<string>;
  data: OchaIndex;
  annual: OchaAnnual;
  metric: OchaMetric;
  fundType: string;
  onFundType: (value: string) => void;
  onFund: (id: string) => void;
}) {
  const chartSearch = useChartSearch("funds");
  const listOptions = useListOptions(null, { filter: false });
  const fundLink = usePanelHashValue("ocha-fund");
  const definition = OCHA_METRICS[metric];
  const matching = Object.entries(annual.funds)
    .map(([id, amounts]) => ({ ...data.funds[id], ...amounts }))
    .filter((fund) => fundType === "all" || fund.type === fundType);
  return (
    <GroupedTreemap
      search={chartSearch}
      yearControl={<ChartYearSelector />}
      narrowView="chart"
      listOptions={listOptions}
      className="[&>div:nth-child(2)]:flow-root"
      controlsClassName="self-start"
      rows={(["CERF", "CBPF"] as const).map((type) => ({
        key: type,
        label: OCHA_TYPES[type].label,
        color: OCHA_TYPES[type].color,
        leaves: matching
          .filter((fund) => fund.type === type && (fund[metric] ?? 0) > 0)
          .sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0))
          .map((fund) => ({
            key: fund.id,
            label: fund.name,
            value: fund[metric]!,
            color: OCHA_TYPES[type].color,
            ...(sharedIds.has(fund.id)
              ? {
                  ...SHARED_FUND_BORDER,
                  accessibleDescription: "Also reported by the MPTF Office",
                  listNote: "Also reported by the MPTF Office",
                }
              : {}),
            onActivate: () => onFund(fund.id),
          })),
      }))}
      additionalListItems={searchListItems(
        matching
          .filter((fund) => fund[metric] == null || fund[metric]! <= 0)
          .map((fund) => ({
            id: fund.id,
            selected: fund.id === fundLink,
            label: fund.name,
            value: formatPooledAmount(fund[metric]),
            amount: fund[metric] ?? 0,
            group: { key: fund.type, label: OCHA_TYPES[fund.type].label },
            description: OCHA_TYPES[fund.type].label,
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
      selectedId={fundLink}
      rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
      totalLabel={definition.label}
      summaries={[
        {
          key: "total",
          label: definition.label,
          value: formatPooledAmount(
            sumOchaAmounts(matching.map((fund) => fund[metric])),
          ),
        },
      ]}
      formatValue={formatPooledAmount}
      formatAccessibleValue={formatPooledAmount}
      secondaryControls={
        <div className="mt-3">
          <FinancialFlowColumnSelect
            label="OCHA fund type"
            value={fundType}
            onChange={onFundType}
            compact
            options={[
              { value: "all", label: "All fund types" },
              { value: "CERF", label: "CERF" },
              { value: "CBPF", label: "Country-based and regional funds" },
            ]}
          />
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
