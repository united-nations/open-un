"use client";

import { PanelOwnPageLink } from "@/components/PanelOwnPageLink";
import { usePanelLink } from "@/hooks/usePanelLink";
import { useSidebarSectionScroll } from "@/hooks/useSidebarSectionScroll";
import { useYearResource } from "@/hooks/useYearResource";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { CebAssessmentOutstandingSidebarContent } from "@/components/CebAssessmentOutstandingSidebarContent";
import {
  CebAssessmentSidebarContent,
  useCebAssessmentHistory,
} from "@/components/CebAssessmentSidebarContent";

import { ArrowRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { SidebarControls } from "@/components/SidebarControls";
import { ExpandableText } from "@/components/ExpandableText";
import { useCallback, useEffect, useRef, useMemo, useState } from "react";
import { useGlobalYear } from "@/lib/globalYear";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { YearNotice } from "@/components/YearNotice";
import {
  Entity,
  Impact,
  EntityRevenue,
  CountryExpense,
  EntitySpendingBreakdown,
  BudgetEntry,
} from "@/types";
import { formatBudget } from "@/lib/entities";
import { getContributionTypeOrder } from "@/lib/contributors";
import { FinancingInstrumentLabel } from "@/components/FinancingInstrumentLabel";
import {
  getFinancingInstrumentColor,
  getFinancingInstrumentLabel,
} from "@/lib/financingInstruments";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import {
  FinancialPanelHeading,
  FinancialPanelTotalRow,
  FinancialPanelBreakdownRow,
  FinancialPanelBar,
  FinancialPanelRankedRow,
  FinancialPanelGoalBadge,
} from "@un-eosg/ui/components/financial-panel-parts";
import { useYearRanges, generateYearRange } from "@/lib/useYearRanges";
import {
  EntityTrendChart,
  EntityTrendDataPoint,
} from "@/components/charts/EntityTrendChart";
import {
  FinancingInstrumentChart,
  FinancingInstrumentDataPoint,
} from "@/components/charts/FinancingInstrumentChart";
import cebSource from "../../public/data/ceb-source.json";
import { loadStaticData, loadYearData } from "@/lib/data";
import {
  includedLocationsText,
  organizationScopeLabels,
} from "@/lib/geographicExpenses";
import type { FlowSpendingData } from "@/lib/systemFlows";
import { financingTypePoint } from "@/lib/financingTypeTrend";
import { EntityFunctions } from "@/components/EntityFunctions";
import { getSDGNumber, getSDGLabel, getSDGColor } from "@/lib/sdgs";
import { Tooltip } from "@un-eosg/ui/components/tooltip";

interface EntityTrendsData {
  meta: { years: number[] };
  entities: Record<
    string,
    { year: number; revenue: number | null; expenses: number | null }[]
  >;
}

interface EntitySidebarProps {
  entity: Entity | null;
  /** Expenditure of the entity in the page year, when the caller has it. */
  spending?: number | null;
  /** Revenue of the entity in the page year, when the caller has it. */
  revenue?: EntityRevenue | null;
  /**
   * True only when `spending` and `revenue` are the data of the page year.
   * Otherwise the panel loads the year itself.
   */
  initialDataComplete?: boolean;
  initialSection?: "assessments" | "outstanding";
  onClose: () => void;
}

import {
  SHOW_ACTIVITIES,
  SHOW_ENTITY_IMPACTS,
  SHOW_POOLED_FUNDS,
} from "@/lib/featureFlags";
import { IATI_ORGANIZATIONS } from "@/lib/iatiActivities";
import { ActivitiesLink } from "@/components/ActivitiesLink";
import { PooledFundsProfileSection } from "@/components/PooledFundsProfileSection";
import { Src, SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebFrom, entityRevenueAggregate } from "@/lib/sources/cebSrc";

const formatBudgetFixed = sharedFormatBudget;

export function EntitySidebar({
  entity,
  spending = null,
  revenue = null,
  initialDataComplete = false,
  initialSection,
  onClose,
}: EntitySidebarProps) {
  const panelLink = usePanelLink();
  const [impactResult, setImpactResult] = useState<{
    entity: string;
    data: Impact[];
  } | null>(null);
  const impacts =
    SHOW_ENTITY_IMPACTS && impactResult?.entity === entity?.entity
      ? (impactResult?.data ?? [])
      : [];
  // Failed loads are shown in the panel; they never become empty data.
  const [loadErrors, setLoadErrors] = useState<
    { entity: string; part: string }[]
  >([]);
  const reportLoadError = useCallback(
    (entityName: string, part: string, error: unknown) => {
      console.error(`Failed to load ${part} data for ${entityName}:`, error);
      setLoadErrors((current) => [...current, { entity: entityName, part }]);
    },
    [],
  );
  const failedParts = loadErrors
    .filter((item) => item.entity === entity?.entity)
    .map((item) => item.part);
  const loadingImpacts =
    SHOW_ENTITY_IMPACTS &&
    !!entity &&
    impactResult?.entity !== entity.entity &&
    !failedParts.includes("impacts");
  const [showAllDonors, setShowAllDonors] = useState(false);
  const [showAllCountries, setShowAllCountries] = useState(false);
  const [breakdownResult, setBreakdownResult] = useState<{
    key: string;
    data: EntitySpendingBreakdown;
  } | null>(null);

  // Year selection
  const yearRanges = useYearRanges();
  const availableYears = [
    ...new Set([
      ...(initialSection
        ? [
            ...yearRanges.cebAssessments.years,
            ...yearRanges.cebAssessmentOutstanding.years,
          ]
        : [
            ...yearRanges.entitySpending.years,
            ...yearRanges.entityRevenue.years,
          ]),
    ]),
  ].sort((a, b) => b - a);
  const selectedYear = useGlobalYear();
  const hasYearData = availableYears.includes(selectedYear);
  const assessmentHistory = useCebAssessmentHistory(
    undefined,
    undefined,
    entity?.entity,
  );
  const nonReporting: Record<string, string[]> = cebSource.nonReporting;
  const didNotReport =
    !!entity &&
    (nonReporting[String(selectedYear)] ?? []).includes(entity.entity);
  const sdgYearAvailable = yearRanges.sdgExpenses.years.includes(selectedYear);
  const initialYearData = useMemo(
    () => ({ spending, revenue }),
    [spending, revenue],
  );
  const emptyYearData = useMemo(
    () => ({
      spending: null as number | null,
      revenue: null as EntityRevenue | null,
    }),
    [],
  );
  const loadYear = useCallback(async () => {
    const [revenues, expenses] = await Promise.all([
      yearRanges.entityRevenue.years.includes(selectedYear)
        ? loadYearData<Record<string, EntityRevenue>>(
            "entity-revenue",
            selectedYear,
          )
        : Promise.resolve(null),
      yearRanges.entitySpending.years.includes(selectedYear)
        ? loadYearData<BudgetEntry[]>("entity-spending", selectedYear)
        : Promise.resolve(null),
    ]);
    return {
      revenue: (entity ? revenues?.[entity.entity] : null) ?? null,
      spending:
        expenses?.find((row) => row.entity === entity?.entity)?.amount ?? null,
    };
  }, [
    selectedYear,
    entity,
    yearRanges.entityRevenue.years,
    yearRanges.entitySpending.years,
  ]);
  const {
    value: yearData,
    loading: loadingYear,
    error: yearError,
  } = useYearResource(
    `${entity?.entity}-${selectedYear}`,
    initialYearData,
    !entity || !hasYearData || initialDataComplete,
    loadYear,
    emptyYearData,
  );
  const yearSpending = yearData.spending;
  const yearRevenue = yearData.revenue;

  // Trend data for charts
  const [trendData, setTrendData] = useState<EntityTrendDataPoint[]>([]);
  const [financingTrendData, setFinancingTrendData] = useState<
    FinancingInstrumentDataPoint[]
  >([]);

  const focusTrapRef = useRef<HTMLDivElement>(null);
  useSidebarSectionScroll(
    focusTrapRef,
    initialSection,
    !loadingYear && !assessmentHistory.loading,
  );

  // Fetch entity trends data on mount
  useEffect(() => {
    if (!entity?.entity) return;
    loadStaticData<EntityTrendsData>("entity-trends.json")
      .then((data) => {
        const entityData = data.entities[entity.entity];
        if (entityData) {
          setTrendData(
            entityData.map((item) => ({
              year: item.year.toString(),
              revenue: item.revenue,
              expenses: item.expenses,
            })),
          );
        }
      })
      .catch((error: unknown) =>
        reportLoadError(entity.entity, "revenue and expenditure trend", error),
      );
  }, [entity?.entity, reportLoadError]);

  // Fetch financing instrument timeline data (from multiple entity-revenue files)
  useEffect(() => {
    if (!entity?.entity) return;
    const years = generateYearRange(
      yearRanges.entityRevenue.min,
      yearRanges.entityRevenue.max,
    );
    Promise.all(
      years.map((year) =>
        loadYearData<Record<string, EntityRevenue>>(
          "entity-revenue",
          year,
        ).then((data) => ({ year, data: data[entity.entity] })),
      ),
    )
      .then((results) => {
        // A financing type that the source does not report stays a gap.
        const fiData: FinancingInstrumentDataPoint[] = results.flatMap(
          ({ year, data }) =>
            data?.by_type ? [financingTypePoint(year, data.by_type)] : [],
        );
        setFinancingTrendData(fiData);
      })
      .catch((error: unknown) =>
        reportLoadError(entity.entity, "financing instrument trend", error),
      );
  }, [
    reportLoadError,
    entity?.entity,
    yearRanges.entityRevenue.min,
    yearRanges.entityRevenue.max,
  ]);

  useEffect(() => {
    if (!SHOW_ENTITY_IMPACTS || !entity?.entity) return;
    let active = true;
    loadStaticData<Impact[]>("impact.json")
      .then((data) => {
        if (active)
          setImpactResult({
            entity: entity.entity,
            data: data.filter((impact) => impact.entity === entity.entity),
          });
      })
      .catch((error: unknown) => {
        if (active) reportLoadError(entity.entity, "impacts", error);
      });
    return () => {
      active = false;
    };
  }, [entity?.entity, reportLoadError]);

  const breakdownKey = `${entity?.entity}-${selectedYear}`;
  const spendingBreakdown =
    breakdownResult?.key === breakdownKey ? breakdownResult.data : null;
  const loadingSpending =
    !!entity &&
    breakdownResult?.key !== breakdownKey &&
    !failedParts.includes(`expenditure breakdown ${selectedYear}`);
  // Fetch spending breakdown by country and SDG
  useEffect(() => {
    if (!entity?.entity) return;
    let active = true;
    Promise.all([
      yearRanges.countryExpenses.years.includes(selectedYear)
        ? loadYearData<CountryExpense[]>("country-expenses", selectedYear)
        : Promise.resolve([]),
      sdgYearAvailable
        ? loadYearData<
            Record<string, { total: number; entities: Record<string, number> }>
          >("sdg-expenses", selectedYear)
        : Promise.resolve({}),
    ])
      .then(
        async ([countryData, sdgData]: [
          CountryExpense[],
          Record<string, { total: number; entities: Record<string, number> }>,
        ]) => {
          // In some years CEB's geographic "UN" code includes another
          // organization: its rows carry a scope label, and the included
          // organization's locations are reported within it.
          const scopeLabels = organizationScopeLabels(countryData);
          const countryScope = scopeLabels[entity.entity] ?? null;
          const countryIncludedIn =
            !countryScope && Object.keys(scopeLabels).length > 0
              ? ((
                  await loadStaticData<FlowSpendingData["data"][number]>(
                    `system-flow-spending/${selectedYear}.json`,
                  )
                ).entities[entity.entity]?.geographyIncludedIn ?? null)
              : null;
          const byCountry = countryData
            .filter((country) => country.entities[entity.entity])
            .map((country) => ({
              name: country.name,
              iso3: country.iso3,
              amount: country.entities[entity.entity],
            }))
            .sort((a, b) => b.amount - a.amount);

          const bySDG = Object.entries(sdgData)
            .filter(([, data]) => data.entities[entity.entity])
            .map(([sdg, data]) => ({
              sdg: getSDGNumber(sdg),
              amount: data.entities[entity.entity],
            }))
            .sort(
              (a, b) =>
                (a.sdg > 0 ? a.sdg : 18 - a.sdg) -
                (b.sdg > 0 ? b.sdg : 18 - b.sdg),
            );

          if (active)
            setBreakdownResult({
              key: breakdownKey,
              data: { byCountry, bySDG, countryScope, countryIncludedIn },
            });
        },
      )
      .catch((error: unknown) => {
        if (active)
          reportLoadError(
            entity.entity,
            `expenditure breakdown ${selectedYear}`,
            error,
          );
      });
    return () => {
      active = false;
    };
  }, [
    reportLoadError,
    entity?.entity,
    selectedYear,
    breakdownKey,
    sdgYearAvailable,
    yearRanges.countryExpenses.years,
  ]);

  if (!entity) return null;

  const description = entity.entity_description || entity.entity_long || "";
  const budgetLink = entity.budget_financial_reporting_link;
  const internalBudgetLink =
    budgetLink?.startsWith("/") && !budgetLink.startsWith("//")
      ? budgetLink
      : null;

  // Process revenue breakdown by financing instrument (use year-specific data)
  const revenueByType = yearRevenue?.by_type
    ? Object.entries(yearRevenue.by_type).sort(
        (a, b) =>
          getContributionTypeOrder(a[0]) - getContributionTypeOrder(b[0]),
      )
    : [];

  // Process revenue breakdown by donor
  const donorContributions = yearRevenue?.by_donor || [];
  const displayedDonors = showAllDonors
    ? donorContributions
    : donorContributions.slice(0, 10);
  const maxDonorTotal =
    donorContributions.length > 0
      ? Math.max(...donorContributions.map((d) => d.total))
      : 0;

  const sidebarTitleId = `entity-sidebar-title`;
  const assessmentContent = (
    <>
      {assessmentHistory.value?.some(({ rows }) => rows.length) && (
        <CebAssessmentSidebarContent
          resource={assessmentHistory}
          year={selectedYear}
          breakdown="contributors"
        />
      )}
      <CebAssessmentOutstandingSidebarContent
        entity={entity.entity}
        year={selectedYear}
      />
    </>
  );

  return (
    <DetailDrawer
      titleId={sidebarTitleId}
      onClose={onClose}
      ref={focusTrapRef}
      swipeToClose
      className="overflow-hidden sm:w-2/3 sm:min-w-[400px] md:w-1/2 lg:w-1/3 lg:min-w-[500px]"
    >
      <FinancialDetailPanel
        contentClassName="sidebar-scroll-content"
        title={<DrawerTitle>{entity.entity}</DrawerTitle>}
        subtitle={entity.entity_long}
        titleId={sidebarTitleId}
        className="sm:w-full"
        controls={
          <>
            <PanelYearSelector years={availableYears} />
            <SidebarControls
              shareHash={`entity=${encodeURIComponent(`${entity.entity}${initialSection === "outstanding" ? "@outstanding" : ""}`)}`}
              onClose={onClose}
              closeLabel="Close sidebar"
            />
          </>
        }
      >
        <PanelOwnPageLink
          drawer="organization"
          value={entity.entity}
          name={entity.entity}
        />
        {/* Content */}
        <div className="relative space-y-6">
          <DelayedChartLoading
            pending={loadingYear && !initialSection}
            requestKey={selectedYear}
          />
          {failedParts.length > 0 && (
            <p role="alert" className="text-sm text-red-700">
              Some data could not be loaded (
              {[...new Set(failedParts)].join(", ")}).
            </p>
          )}
          {yearError && (
            <p role="status" className="text-sm text-gray-500">
              Data could not be loaded for {selectedYear}.
            </p>
          )}
          {/* Overview Section */}
          <div>
            {description && (
              <ExpandableText
                key={`${entity.entity}:${description}`}
                className="text-sm leading-relaxed text-gray-700"
              >
                <p>{description}</p>
              </ExpandableText>
            )}

            {/* Budget or System Chart link */}
            <div className="mt-4">
              {internalBudgetLink ? (
                <Link
                  href={internalBudgetLink}
                  className="inline-flex items-center gap-1.5 text-sm text-un-blue hover:underline"
                >
                  View budget
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <a
                  href={`https://systemchart.un.org/?entity=${entity.entity?.toLowerCase()}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-un-blue hover:underline"
                >
                  View in UN System Chart
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>

          {!hasYearData && (
            <YearNotice
              year={selectedYear}
              years={availableYears}
              what={
                initialSection
                  ? "Assessment data"
                  : "Expenditure and revenue data"
              }
            />
          )}

          {/* Financials Section */}
          {hasYearData && (
            <div>
              <FinancialPanelTotalRow
                label="Total expenditure"
                value={
                  loadingYear ? (
                    "Loading…"
                  ) : yearError || didNotReport || yearSpending === null ? (
                    "Unavailable"
                  ) : (
                    <Src
                      kind="data"
                      from={cebFrom(
                        "entity-spending",
                        selectedYear,
                        `[entity=${entity.entity}].amount`,
                      )}
                    >
                      {formatBudget(yearSpending)}
                    </Src>
                  )
                }
              />
              {!loadingYear &&
                !yearError &&
                !didNotReport &&
                yearSpending === null && (
                  <p className="mt-2 text-sm text-gray-500" role="status">
                    Expenditure data unavailable for this entity and year.
                  </p>
                )}
              <div className="mt-3">
                <FinancialPanelTotalRow
                  label="Total revenue"
                  value={
                    yearRevenue ? (
                      <SrcAggregate
                        partsId={partsId(
                          "ceb-entities",
                          "revenue",
                          entity.entity,
                          selectedYear,
                        )}
                        from={cebFrom(
                          "entity-revenue",
                          selectedYear,
                          `[${JSON.stringify(entity.entity)}].total`,
                        )}
                        build={() =>
                          entityRevenueAggregate(
                            entity.entity,
                            selectedYear,
                            yearRevenue,
                          )
                        }
                      >
                        {formatBudget(yearRevenue.total)}
                      </SrcAggregate>
                    ) : (
                      "—"
                    )
                  }
                />
                {!yearRevenue && (
                  <p className="mt-1 text-sm text-gray-500">
                    {didNotReport
                      ? `CEB reports that ${entity.entity} did not submit data for ${selectedYear}.`
                      : "Revenue data unavailable for this organization and year."}
                  </p>
                )}
              </div>
              {/* Revenue by financing instrument */}
              {(yearRevenue && revenueByType.length > 0) ||
              financingTrendData.length > 0 ? (
                <div className="mt-4">
                  <FinancialPanelHeading subheading>
                    Revenue by financing instrument
                  </FinancialPanelHeading>
                  {yearRevenue && revenueByType.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {revenueByType.map(([type, amount]) => (
                        <FinancialPanelBreakdownRow
                          key={type}
                          label={
                            <FinancingInstrumentLabel
                              type={type}
                              showMarker={false}
                            />
                          }
                          value={
                            <Src
                              kind="data"
                              from={cebFrom(
                                "entity-revenue",
                                selectedYear,
                                `[${JSON.stringify(entity.entity)}].by_type[${JSON.stringify(type)}]`,
                              )}
                            >
                              {formatBudget(amount)}
                            </Src>
                          }
                          color={getFinancingInstrumentColor(type)}
                          percent={
                            (Math.max(0, amount) /
                              Math.max(
                                1,
                                ...revenueByType.map(([, value]) =>
                                  Math.max(0, value),
                                ),
                              )) *
                            100
                          }
                        />
                      ))}
                    </div>
                  )}
                  {financingTrendData.length > 0 && (
                    <div className="mt-3">
                      <FinancingInstrumentChart
                        yearSelect
                        data={financingTrendData}
                        compact
                        showLegend={false}
                      />
                    </div>
                  )}
                </div>
              ) : null}

              {/* Revenue and expenditure Trend */}
              {trendData.length > 0 && (
                <div className="mt-4">
                  <FinancialPanelHeading subheading>
                    Revenue and expenditure
                  </FinancialPanelHeading>
                  <div className="mt-2">
                    <EntityTrendChart data={trendData} compact />
                  </div>
                </div>
              )}

              {/* Revenue by contributor */}
              {yearRevenue && donorContributions.length > 0 && (
                <div className="mt-4">
                  <FinancialPanelHeading subheading>
                    Revenue by contributor
                  </FinancialPanelHeading>
                  <div className="mt-2 space-y-1.5">
                    {displayedDonors.map((contrib) => {
                      const typeEntries = Object.entries(contrib)
                        .filter(
                          ([key, value]) =>
                            [
                              "Assessed",
                              "Voluntary un-earmarked",
                              "Voluntary earmarked",
                              "Other",
                              "Unresolved",
                            ].includes(key) && typeof value === "number",
                        )
                        .sort(
                          (a, b) =>
                            getContributionTypeOrder(a[0]) -
                            getContributionTypeOrder(b[0]),
                        ) as [string, number][];
                      const normalizedWidth =
                        (contrib.total / maxDonorTotal) * 100;

                      return (
                        <FinancialPanelRankedRow
                          key={contrib.donor}
                          title={contrib.donor}
                          label={contrib.donor}
                          value={formatBudgetFixed(contrib.total)}
                          {...panelLink({
                            drawer: "donor",
                            value: contrib.donor,
                          })}
                        >
                          <Tooltip
                            interactive
                            touch="activates"
                            width={280}
                            content={
                              <>
                                <div className="space-y-1 text-xs">
                                  <p className="font-medium">{contrib.donor}</p>
                                  {typeEntries.map(([type, amount]) => (
                                    <div
                                      key={type}
                                      className="flex items-center justify-between gap-4"
                                    >
                                      <span className="flex items-center gap-1.5">
                                        <span
                                          className="h-2 w-2 rounded-full"
                                          style={{
                                            backgroundColor:
                                              getFinancingInstrumentColor(type),
                                          }}
                                        />
                                        {getFinancingInstrumentLabel(type)}
                                      </span>
                                      <span className="font-medium">
                                        {formatBudgetFixed(amount)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </>
                            }
                          >
                            <div className="flex flex-1 cursor-help flex-col gap-px">
                              <FinancialPanelBar
                                percent={normalizedWidth}
                                segments={typeEntries
                                  .filter(([, amount]) => amount > 0)
                                  .map(([type, amount]) => ({
                                    id: type,
                                    percent: (amount / contrib.total) * 100,
                                    color: getFinancingInstrumentColor(type),
                                  }))}
                              />
                            </div>
                          </Tooltip>
                        </FinancialPanelRankedRow>
                      );
                    })}

                    {!showAllDonors && donorContributions.length > 10 && (
                      <button
                        onClick={() => setShowAllDonors(true)}
                        className="mt-2 text-xs text-gray-600 underline hover:text-gray-900"
                      >
                        Show all {donorContributions.length} contributors
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Spending by Country Section */}
          {spendingBreakdown &&
            (spendingBreakdown.byCountry.length > 0 ||
              spendingBreakdown.countryIncludedIn) && (
              <div className="mt-4">
                <FinancialPanelHeading subheading>
                  Expenditure by country
                </FinancialPanelHeading>
                {spendingBreakdown.countryScope && (
                  <p className="mt-1 text-xs text-gray-500">
                    Reported as {spendingBreakdown.countryScope}.
                  </p>
                )}
                {spendingBreakdown.countryIncludedIn && (
                  <p className="mt-1 text-xs text-gray-500">
                    {includedLocationsText(
                      entity.entity,
                      spendingBreakdown.countryIncludedIn,
                      selectedYear,
                    )}
                  </p>
                )}
                {loadingSpending ? (
                  <p className="mt-2 text-sm text-gray-500">
                    Loading expenditure data…
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {(showAllCountries
                      ? spendingBreakdown.byCountry
                      : spendingBreakdown.byCountry.slice(0, 10)
                    ).map((country) => {
                      const maxAmount =
                        spendingBreakdown.byCountry[0]?.amount || 1;
                      const normalizedWidth =
                        (country.amount / maxAmount) * 100;

                      return (
                        <FinancialPanelRankedRow
                          key={country.iso3}
                          label={country.name}
                          value={formatBudgetFixed(country.amount)}
                          {...panelLink({
                            drawer: "country",
                            value: country.iso3,
                          })}
                        >
                          <FinancialPanelBar
                            percent={normalizedWidth}
                            color="var(--color-un-blue)"
                          />
                        </FinancialPanelRankedRow>
                      );
                    })}

                    {!showAllCountries &&
                      spendingBreakdown.byCountry.length > 10 && (
                        <button
                          onClick={() => setShowAllCountries(true)}
                          className="mt-2 text-xs text-gray-600 underline hover:text-gray-900"
                        >
                          Show all {spendingBreakdown.byCountry.length}{" "}
                          countries
                        </button>
                      )}
                  </div>
                )}
              </div>
            )}

          <EntityFunctions entity={entity.entity} year={selectedYear} />

          {/* Spending by SDG Section */}
          {!sdgYearAvailable && (
            <p className="text-sm text-gray-500">
              SDG expenditure breakdown unavailable for {selectedYear}. Latest
              CEB SDG data: {yearRanges.sdgExpenses.max}.
            </p>
          )}
          {spendingBreakdown && spendingBreakdown.bySDG.length > 0 && (
            <div className="mt-4">
              <FinancialPanelHeading subheading>
                Expenditure by SDG
              </FinancialPanelHeading>
              <p className="mt-1 text-xs text-gray-500">
                Non-SDG is reported by CEB. Not specified is a calculated
                remainder for missing SDG reporting and signed differences.
              </p>
              {loadingSpending ? (
                <p className="mt-2 text-sm text-gray-500">
                  Loading expenditure data…
                </p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {spendingBreakdown.bySDG.map((item) => {
                    const maxAmount = Math.max(
                      ...spendingBreakdown.bySDG.map((s) => s.amount),
                    );
                    const normalizedWidth = (item.amount / maxAmount) * 100;

                    return (
                      <FinancialPanelRankedRow
                        key={item.sdg}
                        label={getSDGLabel(item.sdg)}
                        value={formatBudgetFixed(item.amount)}
                        {...panelLink({
                          drawer: "goal",
                          value: String(item.sdg),
                        })}
                        badge={
                          <FinancialPanelGoalBadge
                            label={item.sdg <= 0 ? "—" : String(item.sdg)}
                            color={getSDGColor(item.sdg) ?? "#777777"}
                          />
                        }
                      >
                        <FinancialPanelBar
                          percent={normalizedWidth}
                          color={getSDGColor(item.sdg) ?? "#777777"}
                        />
                      </FinancialPanelRankedRow>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {assessmentContent}
          {SHOW_POOLED_FUNDS && (
            <PooledFundsProfileSection
              kind="organization"
              name={entity.entity}
              year={selectedYear}
            />
          )}
          {SHOW_ACTIVITIES && IATI_ORGANIZATIONS.includes(entity.entity) && (
            <ActivitiesLink
              filter={{ organization: entity.entity }}
              name={entity.entity}
              year={selectedYear}
            />
          )}
          {/* Retained for a later, explicitly enabled impact view. */}
          {SHOW_ENTITY_IMPACTS && (
            <div>
              <FinancialPanelHeading className="mb-3">
                Impact
              </FinancialPanelHeading>
              {loadingImpacts ? (
                <p className="text-sm text-gray-500">Loading impacts…</p>
              ) : impacts.length > 0 ? (
                <>
                  <div className="space-y-3">
                    {impacts.map((impact) => (
                      <div
                        key={impact.id}
                        className="flex items-stretch gap-3 rounded-md bg-gray-50 p-3"
                      >
                        <div className="w-1.5 flex-shrink-0 rounded-sm bg-un-blue" />
                        <ExpandableText className="min-w-0 text-sm leading-relaxed text-gray-700">
                          <p>{impact.impact}</p>
                        </ExpandableText>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-gray-400">
                    Impacts extracted from 2024 annual report.
                  </p>
                </>
              ) : (
                <p className="text-sm text-gray-500 italic">
                  No impact data available for this entity.
                </p>
              )}
            </div>
          )}
        </div>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
