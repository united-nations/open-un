"use client";
import manifest from "../../public/data/manifest.json";

import { useState } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { fundingSources } from "@un-eosg/ui/funding-sources";
import { BudgetTreemap } from "@/components/BudgetTreemap";
import {
  FundingSourcePills,
  toggleFundingSource,
} from "@/components/FundingSourcePills";
import {
  BUDGET_FUNDING_SOURCES,
  type BudgetFundingSource,
  type PpbGrouping,
} from "@/lib/budgetGroupings";
import {
  setBudgetStageAndYear,
  useBudgetStage,
  useGlobalYear,
} from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";
import type { BudgetMetricKey } from "@/types";

/**
 * Each stage of a budget year comes from a different edition of the proposed
 * programme budget: the proposal from that year's edition, the approved
 * budget from the next one, and expenditure from the one after that.
 */
const METRICS: Array<{
  key: BudgetMetricKey;
  label: string;
  editionOffset: number;
  description: (year: number, edition: number) => string;
}> = [
  {
    key: "proposed",
    label: "Proposed",
    editionOffset: 0,
    description: (year, edition) =>
      `Proposed regular budget for ${year}, from the proposed programme budget for ${edition}.`,
  },
  {
    key: "approved",
    label: "Approved",
    editionOffset: 1,
    description: (year, edition) =>
      `Approved regular budget for ${year}, as reported in the proposed programme budget for ${edition}.`,
  },
  {
    key: "expenditure",
    label: "Expenditure",
    editionOffset: 2,
    description: (year, edition) =>
      `Expenditure in ${year}, as reported in the proposed programme budget for ${edition}.`,
  },
];

const PAGE_STAGES = pageYears("/secretariat/programme-budget")?.stages;
if (!PAGE_STAGES)
  throw new Error("pageYears: no stages for /secretariat/programme-budget");
/** Calendar years with figures, per stage. */
const METRIC_YEARS: Record<BudgetMetricKey, number[]> = PAGE_STAGES;

const DATASETS: Record<
  BudgetMetricKey,
  "budget-ppb-proposed" | "budget-ppb-approved" | "budget-ppb-expenditure"
> = {
  proposed: "budget-ppb-proposed",
  approved: "budget-ppb-approved",
  expenditure: "budget-ppb-expenditure",
};

const fundingSourcesForYear = (year: number) =>
  BUDGET_FUNDING_SOURCES.filter(
    (source) =>
      (manifest.budgetPpb.fundingSourcesByYear as Record<string, string[]>)[
        String(year)
      ]?.includes(source) ?? true,
  );

export function RegularBudgetView() {
  const [selected, setActive] = useState<BudgetFundingSource[]>([
    "regular_budget",
  ]);
  const metric: BudgetMetricKey = useBudgetStage();
  const year = useGlobalYear();
  // Proposed and approved figures cover the regular budget only; expenditure
  // shows the selected sources that the year reports.
  const yearSources = fundingSourcesForYear(year);
  const available =
    metric === "expenditure"
      ? selected.filter((source) => yearSources.includes(source))
      : [];
  const active: BudgetFundingSource[] = available.length
    ? available
    : ["regular_budget"];
  const [grouping, setGrouping] = useState<PpbGrouping>("entity");
  // One source keeps the colors of the budget parts; with more, every tile
  // shows its funding sources, and the pills are their key.
  const byFundingSource = active.length > 1;

  return (
    <div>
      {/* Without figures for the year and stage, the chart and an open
          panel show a StageNotice; the panel stays open. */}
      <BudgetTreemap
        toolbarControls={
          <SegmentedControl
            label="Budget metric"
            value={metric}
            onValueChange={(value) => {
              const nextMetric = METRICS.find(
                (item) => item.key === value,
              )?.key;
              // The year stays when the stage changes.
              if (nextMetric) setBudgetStageAndYear(nextMetric, year);
            }}
            // A stage without figures for the year stays selectable: the chart
            // then names the years and stages that have figures.
            options={METRICS.map((item) => {
              const missing = !METRIC_YEARS[item.key].includes(year);
              return {
                value: item.key,
                label: missing ? `${item.label} · no data` : item.label,
                description: missing
                  ? `No ${item.label} figures for ${year}.`
                  : item.description(year, year + item.editionOffset),
              };
            })}
          />
        }
        legendControls={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-[0.8125rem] text-gray-700">
              Funding sources
            </span>
            <FundingSourcePills
              neutral={!byFundingSource}
              sources={
                metric === "expenditure"
                  ? fundingSourcesForYear(year)
                  : BUDGET_FUNDING_SOURCES
              }
              selected={active}
              disabled={metric !== "expenditure"}
              onToggle={(source) =>
                setActive(toggleFundingSource(active, source))
              }
              explanations={Object.fromEntries(
                BUDGET_FUNDING_SOURCES.map((source) => [
                  source,
                  metric === "expenditure"
                    ? fundingSources[source].explanation
                    : `${fundingSources[source].explanation} Shown only in the Expenditure view.`,
                ]),
              )}
            />
            {metric !== "expenditure" && (
              <span className="text-xs text-gray-500">
                Proposed and approved figures cover the regular budget only.
              </span>
            )}
          </div>
        }
        dataset={DATASETS[metric]}
        hashPrefix="regular-budget"
        activeFundingSources={active}
        metric={metric}
        selectedYear={year}
        availableYears={METRIC_YEARS[metric]}
        stage={metric}
        stages={METRIC_YEARS}
        headlineFundingSource="regular_budget"
        ppbGrouping={grouping}
        onPpbGroupingChange={setGrouping}
        fundingKeyActive={byFundingSource}
      />
    </div>
  );
}
