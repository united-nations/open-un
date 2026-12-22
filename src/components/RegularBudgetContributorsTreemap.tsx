"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { budgetRowsAggregate } from "@/lib/sources/budgetSrc";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { SectionHeading } from "@/components/ContentHeading";
import { SHOW_REGULAR_BUDGET_OUTSTANDING } from "@/lib/featureFlags";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { SourceCalculation } from "@/components/SourceCalculation";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { PaymentChartScaleProvider } from "@/components/PaymentChartScale";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useEffect, useMemo, useState } from "react";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { RegularBudgetPaymentTimelineCard } from "@/components/RegularBudgetPaymentTimelineCard";
import { RegularBudgetPaymentStatusTrends } from "@/components/RegularBudgetPaymentStatusTrends";
import { useYearRanges } from "@/lib/useYearRanges";
import type {
  RegularBudgetContributor,
  RegularBudgetContributorsData,
  RegularBudgetPaymentStatus,
} from "@/types";

import {
  REGULAR_BUDGET_STATUS_ORDER as STATUS_ORDER,
  REGULAR_BUDGET_STATUS_STYLES as STATUS_STYLES,
  formatAssessmentCurrency as formatCurrency,
  regularBudgetAssessmentSources,
} from "@/lib/regularBudgetContributors";
import { RegularBudgetContributorSidebar } from "@/components/RegularBudgetContributorSidebar";
import { regularBudgetCreditNote } from "@/lib/regularBudgetCredits";
import {
  OUTSTANDING_CHART,
  RegularBudgetOutstandingView,
} from "@/components/RegularBudgetOutstandingView";
import {
  useDeepLink,
  replaceToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import { useListOptions } from "@/hooks/useListOptions";
import { memberStateKeywords } from "@/lib/memberStateTerms";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

function statusCount(
  data: RegularBudgetContributorsData,
  status: RegularBudgetPaymentStatus,
): number {
  if (status === "paid_on_time") return data.meta.paid_on_time_count;
  if (status === "paid_late") return data.meta.paid_late_count;
  return data.meta.not_paid_in_full_count;
}

const CONTRIBUTORS_CHART = "regular-budget-contributors-chart";

export function RegularBudgetContributorsTreemap() {
  const chartSearch = useChartSearch("Member States");
  const listOptions = useListOptions(null, { filter: false });
  const years = useYearRanges().regularBudgetContributors;
  const selectedYear = useGlobalYear();
  const hasYear = years.years.includes(selectedYear);
  const [hiddenGroups, setHiddenGroups] = useState<string[]>([]);
  const [loadedData, setLoadedData] =
    useState<RegularBudgetContributorsData | null>(null);
  const [loadError, setLoadError] = useState<{
    year: number;
    message: string;
  } | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  /** The chart that the panel was opened from; it owns the panel. */
  const [ownerChart, setOwnerChart] = useState(CONTRIBUTORS_CHART);
  const [pending, setPending] = useDeepLink({
    hashPrefix: "regular-budget-contributor",
    onNavigateAway: () => setSelectedName(null),
  });
  // The panel shows the global year; it stays open without figures.
  const activeName = pending ?? selectedName;
  const data = loadedData;
  const matchingAssessments = (data?.contributors ?? []).filter(
    (item) => !hiddenGroups.includes(item.payment_status),
  );
  const matchingTotal = matchingAssessments.reduce(
    (sum, item) => sum + item.assessment_amount,
    0,
  );
  const printedTotal = data?.meta.assessment_source_control;
  const hasPrintedTotal =
    !hiddenGroups.length && printedTotal?.amount === matchingTotal;
  const error = loadError?.year === selectedYear ? loadError.message : null;
  const loading = data === null && error === null;

  useEffect(() => {
    if (!hasYear) return;
    const controller = new AbortController();
    fetch(`${basePath}/data/regular-budget-contributors-${selectedYear}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(
            `Failed to load regular-budget data for ${selectedYear}`,
          );
        }
        return response.json() as Promise<RegularBudgetContributorsData>;
      })
      .then((payload) => {
        if (!controller.signal.aborted) setLoadedData(payload);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        setLoadError({
          year: selectedYear,
          message:
            reason instanceof Error ? reason.message : "Failed to load data",
        });
      });
    return () => controller.abort();
  }, [selectedYear, hasYear]);

  const rows = useMemo(() => {
    if (!data) return [];
    return STATUS_ORDER.map((status) => ({
      key: status,
      label: STATUS_STYLES[status].label,
      labelColor: STATUS_STYLES[status].textColor,
      color: STATUS_STYLES[status].color,
      data: status,
      leaves: data.contributors
        .filter(
          (contributor) =>
            contributor.payment_status === status &&
            Number.isFinite(contributor.assessment_amount) &&
            contributor.assessment_amount > 0,
        )
        .sort(
          (a, b) =>
            b.assessment_amount - a.assessment_amount ||
            a.name.localeCompare(b.name),
        )
        .map((contributor) => ({
          key: contributor.name,
          label: contributor.name,
          keywords: memberStateKeywords(contributor.name),
          value: contributor.assessment_amount,
          color: STATUS_STYLES[contributor.payment_status].color,
          paleFill: contributor.payment_status === "not_paid_in_full",
          textColor: STATUS_STYLES[contributor.payment_status].textColor,
          borderColor: STATUS_STYLES[contributor.payment_status].borderColor,
          data: contributor,
          onActivate: () => {
            setPending(null);
            setOwnerChart(CONTRIBUTORS_CHART);
            setSelectedName(contributor.name);
            replaceToSidebar("regular-budget-contributor", contributor.name);
          },
        })),
    })).filter((row) => row.leaves.length > 0) satisfies GroupedTreemapRow<
      RegularBudgetPaymentStatus,
      never,
      RegularBudgetContributor,
      never
    >[];
  }, [data, setPending]);

  return (
    <div
      id="regular-budget-contributors"
      className="relative w-full scroll-mt-40"
    >
      <div id={CONTRIBUTORS_CHART}>
        {SHOW_REGULAR_BUDGET_OUTSTANDING && (
          <SectionHeading anchor="regular-budget-contributors" className="mb-3">
            Assessed contributions
          </SectionHeading>
        )}
        {!hasYear && (
          <YearNotice
            year={selectedYear}
            years={years.years}
            what="Regular budget assessment data"
          />
        )}
        {hasYear && (
          <DelayedChartLoading
            pending={loadedData?.meta.year !== selectedYear}
            requestKey={selectedYear}
          />
        )}
        {hasYear && data && (
          <>
            <GroupedTreemap<
              RegularBudgetPaymentStatus,
              never,
              RegularBudgetContributor,
              never
            >
              search={chartSearch}
              yearControl={<ChartYearSelector />}
              narrowView="chart"
              listOptions={listOptions}
              viewControlPlacement="start"
              secondaryControls={
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label="Payment statuses"
                  >
                    {STATUS_ORDER.map((status) => {
                      const style = STATUS_STYLES[status];
                      return (
                        <LegendLabel
                          key={status}
                          label={`${style.label} (${statusCount(data, status)})`}
                          color={style.swatch}
                          selected={!hiddenGroups.includes(status)}
                          onToggle={() =>
                            setHiddenGroups((current) =>
                              current.includes(status)
                                ? current.filter((key) => key !== status)
                                : [...current, status],
                            )
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              }
              rows={rows
                .filter((row) => !hiddenGroups.includes(row.key))
                .map((row) => ({
                  ...row,
                  value: (data?.contributors ?? [])
                    .filter((item) => item.payment_status === row.key)
                    .reduce((sum, item) => sum + item.assessment_amount, 0),
                }))}
              summaries={[
                {
                  key: "net",
                  label: hiddenGroups.length
                    ? "Matching assessments"
                    : "Total assessments",
                  value: (
                    <Tooltip
                      interactive
                      width={380}
                      content={
                        <SourceCalculation
                          amount={matchingTotal}
                          references={
                            hasPrintedTotal && printedTotal
                              ? [
                                  {
                                    ...data.meta.sources.assessment_document,
                                    pdfPage: printedTotal.pdfPage,
                                    pdfPageScope: "row",
                                    rowLabel: "Total",
                                    columnHeader: printedTotal.column,
                                    operand: {
                                      amount: printedTotal.amount,
                                      currency: "USD",
                                    },
                                  },
                                ]
                              : matchingAssessments.flatMap((item) =>
                                  regularBudgetAssessmentSources(item, data),
                                )
                          }
                        />
                      }
                    >
                      <SrcAggregate
                        partsId={partsId(
                          "contributor-rows",
                          "regular-budget",
                          data.meta.year,
                          hiddenGroups.join("+"),
                        )}
                        from={`regular-budget-contributors-${data.meta.year}.json · contributors[].assessment_amount (sum)`}
                        build={() =>
                          budgetRowsAggregate(
                            `Regular budget assessments ${data.meta.year}, as shown`,
                            matchingTotal,
                            matchingAssessments.map((item) => ({
                              label: item.name,
                              amount: item.assessment_amount,
                              references: regularBudgetAssessmentSources(
                                item,
                                data,
                              ),
                            })),
                            !hiddenGroups.length
                              ? {
                                  value: data.meta.assessment_total,
                                  from: `regular-budget-contributors-${data.meta.year}.json · meta.assessment_total`,
                                }
                              : undefined,
                          )
                        }
                      >
                        <span tabIndex={0} className="cursor-help">
                          {formatCurrency(matchingTotal)}
                        </span>
                      </SrcAggregate>
                    </Tooltip>
                  ),
                },
              ]}
              totalLabel="Total assessments"
              layout={{
                rowOrder: "input",
                consolidateSmallRows: false,
                leafGap: 2,
              }}
              plotClassName={BIG_CHART_HEIGHT_CLASS}
              rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
              selectedId={activeName}
              formatValue={(value) => formatCurrency(value)}
              formatAccessibleValue={(value) => formatCurrency(value)}
              showLeafValues
              emptyContent={
                <div className="flex h-full items-center justify-center">
                  <p className="text-sm text-gray-500">
                    No Member States match the selected statuses.
                  </p>
                </div>
              }
            />
            {regularBudgetCreditNote(
              data.meta.year,
              data.meta.assessment_total,
            ) && (
              <p className="mt-2 text-sm text-gray-600" data-assessment-credit>
                {regularBudgetCreditNote(
                  data.meta.year,
                  data.meta.assessment_total,
                )}
              </p>
            )}
          </>
        )}

        {hasYear && loading && (
          <div className="flex h-[650px] items-center justify-center bg-gray-100">
            <p className="text-sm text-gray-500">
              Loading regular-budget assessments…
            </p>
          </div>
        )}
        {hasYear && !loading && error && (
          <div className="flex h-80 items-center justify-center bg-gray-100 px-6 text-center">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}
      </div>
      {activeName && (
        <div className="contents" data-panel-owner={ownerChart}>
          <RegularBudgetContributorSidebar
            key={`${ownerChart}:${activeName}`}
            name={activeName}
            years={years.years}
            onClose={() => {
              setSelectedName(null);
              setPending(null);
              clearSidebarHash();
            }}
          />
        </div>
      )}
      <PaymentChartScaleProvider>
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-x-6 lg:gap-y-0">
          <RegularBudgetPaymentStatusTrends
            headingLevel={SHOW_REGULAR_BUDGET_OUTSTANDING ? "h3" : "h2"}
          />
          <RegularBudgetPaymentTimelineCard
            headingLevel={SHOW_REGULAR_BUDGET_OUTSTANDING ? "h3" : "h2"}
          />
        </div>
      </PaymentChartScaleProvider>
      {SHOW_REGULAR_BUDGET_OUTSTANDING && (
        <RegularBudgetOutstandingView
          onSelect={(name) => {
            setPending(null);
            setOwnerChart(OUTSTANDING_CHART);
            setSelectedName(name);
            replaceToSidebar("regular-budget-contributor", name);
          }}
        />
      )}
    </div>
  );
}
