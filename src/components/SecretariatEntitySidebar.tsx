"use client";
import { formatPercent } from "@un-eosg/ui/format-budget";

import { useMemo } from "react";
import {
  FinancialDetailPanel,
  type FinancialDetailPanelFundingBreakdown,
} from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelBar,
  FinancialPanelRankedRow,
  FinancialPanelSection,
} from "@un-eosg/ui/components/financial-panel-parts";
import { SidebarControls } from "@/components/SidebarControls";
import {
  FUNDING_SOURCE_TREND_SERIES,
  type FinancingInstrumentDataPoint,
} from "@/components/SidebarStackedTrend";
import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { yearsWithData } from "@/components/charts/trendCoverage";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { SecretariatViewLinks } from "@/components/SecretariatViewLinks";
import { ProgrammeLinks } from "@/components/ProgrammeLinks";
import { entityProgrammeLinks } from "@/lib/programmeLinks";
import { Src } from "@/components/sources/Sourced";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { useYearFiles } from "@/hooks/useYearFiles";
import { YearNotice } from "@/components/YearNotice";
import { entityShortName, formatBudget } from "@/lib/entities";
import { fundingSources } from "@un-eosg/ui/funding-sources";
import { FundingSourceLabel } from "@un-eosg/ui/components/funding-source-label";
import {
  PRIORITY_AREA_DISPLAY_ORDER,
  priorityAreaColor,
} from "@/lib/secretariatGroupings";
import {
  convertedAmount,
  cebPerimeterLine,
  reportedFundingAmounts,
  type AmountRecord,
} from "@/lib/secretariatPerimeter";
import { peacekeepingPeriod } from "@/lib/secretariatAmountBasis";
import { useYearRanges } from "@/lib/useYearRanges";
import type {
  SecretariatFundingSource,
  SecretariatOverviewData,
  SecretariatOverviewEntity,
} from "@/types";

const FUNDING_SOURCES: readonly SecretariatFundingSource[] = [
  "regular_budget",
  "other_assessed",
  "extrabudgetary",
];

interface SecretariatEntitySidebarProps {
  code: string;
  /** The global year; the panel has no year of its own. */
  year: number;
  /** The entity in the page data of `year`; null while it loads or when it has none. */
  entity: SecretariatOverviewEntity | null;
  source: SecretariatOverviewData["meta"]["source"] | null;
  /** The page data of `year` failed to load. */
  error?: string | null;
  selectedPriority: string | null;
  selectionScope?: string;
  /** The funding sources in `entity` (the treemap pills). */
  activeFundingSources?: readonly SecretariatFundingSource[];
  /** The year's overview records of this entity: they say where amounts come from. */
  records?: readonly AmountRecord[];
  showFundingBreakdown?: boolean;
  onClose: () => void;
}

interface DisplayedEntity {
  entity: SecretariatOverviewEntity;
  year: number;
  source: SecretariatOverviewData["meta"]["source"];
  records: readonly AmountRecord[];
}

function amountRows(
  entity: SecretariatOverviewEntity,
  key: "priority_area" | "funding_source",
) {
  const values = new Map<string, number>();
  for (const cell of entity.cells) {
    const label = cell[key];
    values.set(label, (values.get(label) ?? 0) + cell.amount);
  }
  return [...values.entries()].sort((a, b) => b[1] - a[1]);
}

export function SecretariatEntitySidebar({
  code,
  year,
  entity,
  source,
  error,
  selectedPriority,
  selectionScope,
  activeFundingSources = FUNDING_SOURCES,
  records = [],
  showFundingBreakdown = true,
  onClose,
}: SecretariatEntitySidebarProps) {
  const years = useYearRanges().secretariatOverview.years;
  const hasYear = years.includes(year);
  const files = useYearFiles<SecretariatOverviewData>(
    "secretariat-overview",
    years,
  );
  const itemYears = files.files
    ?.filter(({ data }) => data.entities.some((item) => item.code === code))
    .map(({ key }) => key);
  const anyEntity = files.files
    ?.flatMap(({ data }) => data.entities)
    .find((item) => item.code === code);
  const titleId = "secretariat-entity-sidebar-title";
  const controls = (
    <>
      {!selectionScope && <PanelYearSelector years={itemYears ?? years} />}
      <SidebarControls
        shareHash={
          selectionScope
            ? undefined
            : `secretariat-entity=${encodeURIComponent(code)}`
        }
        onClose={onClose}
        closeLabel="Close entity details"
      />
    </>
  );
  if (hasYear && !error && entity && source)
    return (
      <SecretariatEntityDetails
        displayed={{ entity, year, source, records }}
        trendFiles={files}
        selectedPriority={selectedPriority}
        selectionScope={selectionScope}
        activeFundingSources={activeFundingSources}
        showFundingBreakdown={showFundingBreakdown}
        controls={controls}
        onClose={onClose}
      />
    );
  const loading = hasYear && !error && !files.error && (!entity || !itemYears);
  const waitingForPage = hasYear && !error && !entity && !source;
  return (
    <DetailDrawer titleId={titleId} onClose={onClose} className="sm:w-[32rem]">
      <FinancialDetailPanel
        title={
          <DrawerTitle>{anyEntity?.name || entityShortName(code)}</DrawerTitle>
        }
        titleId={titleId}
        controls={controls}
        busy={loading}
        notice={
          !hasYear
            ? undefined
            : error || files.error
              ? { tone: "error", description: error ?? files.error }
              : waitingForPage || !itemYears
                ? { tone: "empty", description: "Loading entity details…" }
                : itemYears.length === 0
                  ? {
                      tone: "empty",
                      description: `No expenditure is published for ${entityShortName(code)} in any year.`,
                    }
                  : undefined
        }
        className="bg-white sm:w-full"
      >
        {!hasYear && (
          <YearNotice
            year={year}
            years={years}
            what="Secretariat expenditure data"
          />
        )}
        {hasYear &&
          !error &&
          !waitingForPage &&
          itemYears &&
          itemYears.length > 0 && (
            <YearNotice
              year={year}
              years={itemYears}
              what={`Expenditure of ${anyEntity?.name || entityShortName(code)}`}
            />
          )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}

function SecretariatEntityDetails({
  displayed,
  trendFiles,
  selectedPriority,
  selectionScope,
  activeFundingSources,
  showFundingBreakdown,
  controls,
  onClose,
}: {
  displayed: DisplayedEntity;
  trendFiles: {
    files: { key: number; data: SecretariatOverviewData }[] | null;
    error: string | null;
  };
  selectedPriority: string | null;
  selectionScope?: string;
  activeFundingSources: readonly SecretariatFundingSource[];
  showFundingBreakdown: boolean;
  controls: React.ReactNode;
  onClose: () => void;
}) {
  const entityCode = displayed.entity.code;
  const fundingTrend: FinancingInstrumentDataPoint[] | null =
    trendFiles.files?.map(({ key, data }) => {
      const match = data.entities.find((item) => item.code === entityCode);
      return {
        year: String(key),
        ...(match
          ? reportedFundingAmounts(match.cells)
          : {
              regular_budget: null,
              other_assessed: null,
              extrabudgetary: null,
            }),
      };
    }) ?? null;
  const trendIncomplete =
    trendFiles.files?.some(
      ({ data }) => !data.entities.some((item) => item.code === entityCode),
    ) ?? false;

  const priorities = useMemo(() => {
    // Only the priority areas that the entity reports an amount for.
    const values = amountRows(displayed.entity, "priority_area").filter(
      ([, amount]) => amount !== 0,
    );
    return values.sort(([a], [b]) => {
      const rank = (name: string) => {
        const index = PRIORITY_AREA_DISPLAY_ORDER.indexOf(name);
        return index < 0 ? PRIORITY_AREA_DISPLAY_ORDER.length : index;
      };
      return rank(a) - rank(b) || a.localeCompare(b);
    });
  }, [displayed.entity]);
  const maxPriorityAmount = Math.max(
    0,
    ...priorities.map(([, amount]) => amount),
  );
  const amounts = useMemo(
    () => reportedFundingAmounts(displayed.entity.cells),
    [displayed.entity],
  );
  const breakdownTotal = FUNDING_SOURCES.reduce(
    (sum, fundingSource) => sum + (amounts[fundingSource] ?? 0),
    0,
  );
  const breakdownDifference = displayed.entity.total - breakdownTotal;
  const breakdownComplete = Math.abs(breakdownDifference) < 0.5;
  const selectedAmount = selectedPriority
    ? (priorities.find(([label]) => label === selectedPriority)?.[1] ?? 0)
    : null;

  const titleId = "secretariat-entity-sidebar-title";
  const hasTrend =
    fundingTrend !== null &&
    // The panel already shows the selected year: count years with data.
    yearsWithData(
      fundingTrend,
      FUNDING_SOURCE_TREND_SERIES.map((series) => series.key),
    ).length >= 2 &&
    FUNDING_SOURCE_TREND_SERIES.some((series) =>
      fundingTrend.some(
        (point) =>
          typeof point[series.key] === "number" &&
          Number(point[series.key]) !== 0,
      ),
    );

  const fundingBreakdown: FinancialDetailPanelFundingBreakdown = {
    heading: "Expenditure by funding source",
    state:
      displayed.entity.cells.length === 0
        ? "empty"
        : breakdownComplete
          ? "ready"
          : "incomplete",
    status:
      displayed.entity.cells.length === 0
        ? `No funding-source breakdown is available for ${displayed.year}.`
        : breakdownComplete
          ? `Funding-source breakdown for ${displayed.year} is ready.`
          : `The funding-source breakdown differs from the displayed total by ${formatBudget(Math.abs(breakdownDifference))}.`,
    items: FUNDING_SOURCES.map((fundingSource) => ({
      id: fundingSource,
      label: (
        <FundingSourceLabel
          source={fundingSource}
          variant="inline"
          showMarker={false}
        />
      ),
      // No cell for this source: not reported, not zero.
      value:
        amounts[fundingSource] === null
          ? "Not reported"
          : formatBudget(amounts[fundingSource]),
      marker: null,
      color: fundingSources[fundingSource].color,
      percent:
        (Math.max(0, amounts[fundingSource] ?? 0) /
          Math.max(
            1,
            ...Object.values(amounts).map((amount) => Math.max(0, amount ?? 0)),
          )) *
        100,
    })),
    content: selectionScope ? (
      <p>{selectionScope}</p>
    ) : (
      <div aria-busy={fundingTrend === null || undefined}>
        {hasTrend && fundingTrend && (
          <FinancingInstrumentChart
            yearSelect
            data={fundingTrend}
            series={FUNDING_SOURCE_TREND_SERIES}
            compact
            allowNegative
            showLegend={false}
          />
        )}
        <p
          aria-live="polite"
          className={
            hasTrend && !trendIncomplete
              ? "sr-only"
              : "mt-2 text-sm text-gray-500"
          }
        >
          {trendFiles.error
            ? trendFiles.error
            : fundingTrend === null
              ? "Loading funding-source trend."
              : !hasTrend
                ? "No multi-year funding-source trend is available."
                : trendIncomplete
                  ? "Some years are unavailable; gaps do not represent zero expenditure."
                  : "Funding-source trend is ready."}
        </p>
      </div>
    ),
    note: breakdownComplete
      ? undefined
      : `The published total and funding-source rows differ by ${formatBudget(Math.abs(breakdownDifference))}; the total is shown as published.`,
  };

  const perimeter = cebPerimeterLine(displayed.entity.code);
  // The July–June period from the records' financial years.
  const peacekeepingRecords = displayed.records.filter(
    (record) => record.funding_source === "other_assessed",
  );
  const fiscalYear =
    displayed.entity.group === "pko"
      ? `Peacekeeping expenditure for ${peacekeepingPeriod(displayed.year, peacekeepingRecords)}.`
      : undefined;
  const totalLabel = selectionScope
    ? "Selected expenditure"
    : "Total expenditure";
  const estimate = activeFundingSources.includes("extrabudgetary")
    ? convertedAmount(displayed.records, displayed.entity.code)
    : null;

  return (
    <DetailDrawer titleId={titleId} onClose={onClose} className="sm:w-[32rem]">
      <FinancialDetailPanel
        title={
          <DrawerTitle>
            {displayed.entity.name || entityShortName(displayed.entity.code)}
          </DrawerTitle>
        }
        titleId={titleId}
        subtitle={showFundingBreakdown ? undefined : selectionScope}
        controls={controls}
        total={{
          label: totalLabel,
          value: formatBudget(displayed.entity.total),
          details: (
            <>
              {selectedPriority && selectedAmount !== null && (
                <p>
                  {formatBudget(selectedAmount)} (
                  {displayed.entity.total > 0
                    ? formatPercent(
                        (selectedAmount / displayed.entity.total) * 100,
                      )
                    : "Unavailable"}
                  ) was expenditure on {selectedPriority}.
                </p>
              )}
              {/* Mandates and results of the entity's programme-budget unit. */}
              <div className="mt-3 empty:hidden">
                <ProgrammeLinks
                  find={(links) => entityProgrammeLinks(links, entityCode)}
                />
              </div>
            </>
          ),
        }}
        fundingBreakdown={showFundingBreakdown ? fundingBreakdown : undefined}
        className="bg-white sm:w-full"
      >
        {(perimeter || estimate || fiscalYear) && (
          <ul className="mt-4 space-y-1 text-sm text-gray-600">
            {fiscalYear && <li>{fiscalYear}</li>}
            {perimeter && <li>{perimeter}</li>}
            {estimate && (
              <li>
                <span className="font-medium text-gray-800">
                  Converted amount:
                </span>{" "}
                the extrabudgetary amount,{" "}
                <Src
                  kind="data"
                  from={`secretariat-overview-${displayed.year}.json records[code=${displayed.entity.code}, extrabudgetary].amount · ${estimate.reference}`}
                >
                  {formatBudget(estimate.amount)}
                </Src>
                {/^A\/\d+\/6\b/.test(estimate.reference)
                  ? `, is the expenditure that ${estimate.reference} reports in Swiss francs, divided by the rate that the document applies to the same year’s expenditure.`
                  : `, is an estimate (${estimate.reference}).`}{" "}
                The organization’s own report in US dollars can differ.
              </li>
            )}
          </ul>
        )}
        <FinancialPanelSection heading="Priority areas">
          <div className="space-y-3">
            {priorities.map(([label, amount]) => (
              <FinancialPanelRankedRow
                key={label}
                label={label}
                labelClassName="w-1/2"
                value={formatBudget(amount)}
              >
                <FinancialPanelBar
                  percent={
                    maxPriorityAmount > 0
                      ? Math.max(0, amount / maxPriorityAmount) * 100
                      : 0
                  }
                  color={priorityAreaColor(label)}
                />
              </FinancialPanelRankedRow>
            ))}
          </div>
        </FinancialPanelSection>
        <SecretariatViewLinks
          from={{ page: "overview", code: displayed.entity.code }}
          year={displayed.year}
        />
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
