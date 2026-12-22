"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";
import { CONTROL_ROW_CLASS } from "@/lib/controlRow";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebAggregate, cebFrom } from "@/lib/sources/cebSrc";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useGlobalYear } from "@/lib/globalYear";
import { useTreemapZoomParam } from "@/hooks/useTreemapZoomParam";
import { useViewParam } from "@/hooks/useViewParam";
import { ORGANIZATION_MEASURE } from "@/lib/viewParams";
import { ColorKeyDisclosure } from "@/components/ColorKeyDisclosure";
import { KEY_ACTIVE_GROUP_COLOR, keyLabelColor } from "@/lib/colorKey";
import type { ReactNode } from "react";
import { PanelNotFound } from "@/components/PanelNotFound";
import { EntitySidebar } from "@/components/EntitySidebar";
import { YearNotice } from "@/components/YearNotice";
import { BinaryToggle } from "@un-eosg/ui/components/binary-toggle";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import {
  createUncategorizedEntity,
  formatBudget,
  normalizeEntityForDisplay,
} from "@/lib/entities";
import {
  describeSignedBreakdown,
  getFinancingInstrumentLabel,
  getFinancingInstrumentColor,
  FINANCING_INSTRUMENT_TOOLTIPS,
  FINANCING_INSTRUMENT_ORDER,
  type FinancingInstrumentType,
} from "@/lib/financingInstruments";
import {
  getSystemGroupingStyle,
  systemGroupingTrailingRank,
} from "@/lib/systemGroupings";
import { signedParts } from "@/lib/signedParts";
import { useYearRanges } from "@/lib/useYearRanges";
import { loadCebAssessmentOutstanding } from "@/lib/cebAssessmentOutstanding";
import type { BudgetEntry, Entity, EntityRevenue } from "@/types";
import cebSource from "../../public/data/ceb-source.json";
import { useListOptions } from "@/hooks/useListOptions";
import { searchListItems } from "@/lib/listFilter";
import type { RankedDetailItem } from "@un-eosg/ui/components/ranked-detail-list";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const accessibleBudget = sharedFormatBudget;

/** Financing-instrument fills that need dark labels (the lightest blue). */
const LIGHT_FINANCING_INSTRUMENTS = ["Other"];

export function EntitiesTreemap({
  children,
  revenueNote,
  overviewControl,
  active = true,
}: {
  children?: ReactNode;
  /** Shown below the chart in the revenue view. */
  revenueNote?: ReactNode;
  overviewControl?: ReactNode;
  active?: boolean;
}) {
  const chartSearch = useChartSearch("organizations");
  const listOptions = useListOptions(null, { filter: false });
  const yearRanges = useYearRanges();
  const spendingYears = yearRanges.entitySpending.years;
  const revenueYears = yearRanges.entityRevenue.years;

  const [entities, setEntities] = useState<Entity[]>([]);
  const [spendingData, setSpendingData] = useState<Record<string, number>>({});
  const [revenueData, setRevenueData] = useState<Record<string, EntityRevenue>>(
    {},
  );
  const [measure, setMeasure] = useViewParam(ORGANIZATION_MEASURE);
  const showRevenue = measure === "revenue";
  const [keyPanel, setKeyPanel] = useState<HTMLDivElement | null>(null);
  // While the financing key is open or pointed at, tiles are colored by
  // financing instrument instead of by group (see ColorKeyDisclosure).
  const [fundingKeyActive, setFundingKeyActive] = useState(false);
  const byFunding = showRevenue && fundingKeyActive;
  const [hiddenFunding, setHiddenFunding] = useState<FinancingInstrumentType[]>(
    [],
  );
  const [selectedEntity, setSelectedEntity] = useState<Entity | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    year: number;
    revenue: boolean;
    message: string;
  } | null>(null);
  const [loadedSpendingYear, setLoadedSpendingYear] = useState<number | null>(
    null,
  );
  const [loadedRevenueYear, setLoadedRevenueYear] = useState<number | null>(
    null,
  );
  const currentYear = useGlobalYear();
  const [pendingDeepLink, setPendingDeepLink] = useDeepLink({
    hashPrefix: "entity",
    onNavigateAway: () => {
      setSelectedEntity(null);
      setNotFound(null);
    },
  });
  /** A link to an organization that is not in the data. */
  const [notFound, setNotFound] = useState<string | null>(null);

  // ?group= zooms the chart into one group (read before paint).
  const { zoomPath, onZoomPathChange } = useTreemapZoomParam();

  useEffect(() => {
    fetch(`${basePath}/data/entities.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data: Entity[]) => setEntities(data))
      .catch((error) => console.error("Failed to load entities:", error));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!spendingYears.includes(currentYear)) {
      setSpendingData({});
      setLoadedSpendingYear(currentYear);
      setLoading(false);
      return;
    }
    fetch(`${basePath}/data/entity-spending-${currentYear}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((entries: BudgetEntry[]) => {
        if (cancelled) return;
        if (!showRevenue) setErrorState(null);
        setLoadedSpendingYear(currentYear);
        setSpendingData(
          Object.fromEntries(
            entries.map((entry) => [entry.entity, entry.amount]),
          ),
        );
        if (!showRevenue) setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Failed to load expenses data:", error);
        setSpendingData({});
        if (!showRevenue)
          setErrorState({
            year: currentYear,
            revenue: false,
            message: `Expenditure data could not be loaded for ${currentYear}.`,
          });
        if (!showRevenue) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showRevenue, currentYear, spendingYears]);

  useEffect(() => {
    let cancelled = false;
    if (!revenueYears.includes(currentYear)) {
      setRevenueData({});
      setLoadedRevenueYear(currentYear);
      setLoading(false);
      return;
    }
    fetch(`${basePath}/data/entity-revenue-${currentYear}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data: Record<string, EntityRevenue>) => {
        if (cancelled) return;
        if (showRevenue) setErrorState(null);
        setRevenueData(data);
        setLoadedRevenueYear(currentYear);
        if (showRevenue) setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Failed to load revenue data:", error);
        setRevenueData({});
        if (showRevenue)
          setErrorState({
            year: currentYear,
            revenue: true,
            message: `Revenue data could not be loaded for ${currentYear}.`,
          });
        if (showRevenue) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentYear, showRevenue, revenueYears]);

  const loadError =
    errorState?.year === currentYear && errorState.revenue === showRevenue
      ? errorState.message
      : null;
  const dataAvailable = (showRevenue ? revenueYears : spendingYears).includes(
    currentYear,
  );
  const dataReady =
    (showRevenue ? loadedRevenueYear : loadedSpendingYear) === currentYear;

  const budgetData = useMemo(
    () =>
      !dataReady || !dataAvailable
        ? {}
        : showRevenue
          ? Object.fromEntries(
              Object.entries(revenueData).map(([entity, value]) => [
                entity,
                hiddenFunding.length === 0
                  ? value.total
                  : FINANCING_INSTRUMENT_ORDER.filter(
                      (type) => !hiddenFunding.includes(type),
                    ).reduce(
                      (sum, type) => sum + (value.by_type[type] ?? 0),
                      0,
                    ),
              ]),
            )
          : spendingData,
    [
      revenueData,
      showRevenue,
      spendingData,
      hiddenFunding,
      dataReady,
      dataAvailable,
    ],
  );

  const signedEntries = Object.entries(budgetData);

  const activeEntities = useMemo(() => {
    const metadata = new Map(
      entities
        .filter((entity) => entity.entity)
        .map((entity) => [entity.entity, normalizeEntityForDisplay(entity)]),
    );
    return Object.entries(budgetData)
      .filter(([entity, amount]) => entity && amount > 0)
      .map(
        ([entity]) => metadata.get(entity) ?? createUncategorizedEntity(entity),
      );
  }, [budgetData, entities]);

  // Without data for the page year, the panel opens with a year notice.
  useEffect(() => {
    if (!active || !pendingDeepLink || dataAvailable || entities.length === 0)
      return;
    const timer = window.setTimeout(() => {
      // Without data for the year, only the directory knows the item.
      const listed = entities.find(
        (candidate) => candidate.entity === pendingDeepLink,
      );
      setSelectedEntity(listed ? normalizeEntityForDisplay(listed) : null);
      setNotFound(listed ? null : pendingDeepLink);
      setPendingDeepLink(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [active, pendingDeepLink, dataAvailable, entities, setPendingDeepLink]);

  useEffect(() => {
    if (
      !active ||
      loading ||
      !pendingDeepLink ||
      !dataReady ||
      !dataAvailable ||
      loadError
    )
      return;
    let currentRequest = true;
    const timer = window.setTimeout(async () => {
      const requestedEntity = pendingDeepLink;
      // A directory entry alone is not evidence of CEB financial coverage.
      // Keep CEB's explicit non-reporting disclosures reachable as well.
      const nonReporting: Record<string, string[]> = cebSource.nonReporting;
      const hasFinancialRecord =
        Object.hasOwn(budgetData, requestedEntity) ||
        nonReporting[currentYear]?.includes(requestedEntity);
      const hasOutstandingRecord =
        !hasFinancialRecord &&
        yearRanges.cebAssessmentOutstanding.years.includes(currentYear)
          ? await loadCebAssessmentOutstanding(currentYear).then(
              (data) =>
                data.organizations.some(
                  ({ entity }) => entity === requestedEntity,
                ),
              () => false,
            )
          : false;
      if (!currentRequest) return;
      // An organization of the directory opens without a record for the
      // year too (its panel says which years have data), as on the other
      // System pages; a name without a record or entry is not in the data.
      const listed = entities.find(
        (candidate) => candidate.entity === requestedEntity,
      );
      const entity =
        listed || hasFinancialRecord || hasOutstandingRecord
          ? normalizeEntityForDisplay(
              listed ?? createUncategorizedEntity(requestedEntity),
            )
          : null;
      setSelectedEntity(entity);
      setNotFound(entity ? null : requestedEntity);
      setPendingDeepLink(null);
    }, 0);
    return () => {
      currentRequest = false;
      window.clearTimeout(timer);
    };
  }, [
    active,
    budgetData,
    dataReady,
    dataAvailable,
    loadError,
    entities,
    loading,
    pendingDeepLink,
    setPendingDeepLink,
    currentYear,
    yearRanges.cebAssessmentOutstanding.years,
  ]);

  const openEntity = useCallback((entity: Entity) => {
    setNotFound(null);
    setSelectedEntity(entity);
    replaceToSidebar("entity", entity.entity);
  }, []);

  const rows = useMemo(() => {
    const grouped = activeEntities.reduce<Record<string, Entity[]>>(
      (result, entity) => {
        (result[entity.system_grouping] ??= []).push(entity);
        return result;
      },
      {},
    );

    // Largest group first, with Other and Uncategorized last. With ordered
    // bands (see `layout` below), a group too small for its own row sits
    // beside the group above it instead of as a thin full-width strip (e.g.
    // Research and Training beside Related Organizations).
    const groupTotal = (members: Entity[]) =>
      members.reduce(
        (sum, entity) => sum + Math.max(0, budgetData[entity.entity] ?? 0),
        0,
      );
    return Object.entries(grouped)
      .sort(
        ([groupA, membersA], [groupB, membersB]) =>
          systemGroupingTrailingRank(groupA) -
            systemGroupingTrailingRank(groupB) ||
          groupTotal(membersB) - groupTotal(membersA) ||
          getSystemGroupingStyle(groupA).order -
            getSystemGroupingStyle(groupB).order,
      )
      .map(([group, members]) => {
        const style = getSystemGroupingStyle(group);
        return {
          key: group,
          label: style.label,
          color: byFunding ? KEY_ACTIVE_GROUP_COLOR : style.hexColor,
          data: group,
          leaves: members
            .slice()
            .sort(
              (a, b) =>
                (budgetData[b.entity] ?? 0) - (budgetData[a.entity] ?? 0) ||
                a.entity.localeCompare(b.entity),
            )
            .map((entity) => ({
              key: entity.entity,
              label: entity.entity,
              fullLabel: entity.entity_long || undefined,
              listLabel:
                entity.entity_long && entity.entity_long !== entity.entity
                  ? `${entity.entity_long} (${entity.entity})`
                  : undefined,
              value: budgetData[entity.entity] ?? 0,
              color: byFunding ? KEY_ACTIVE_GROUP_COLOR : style.hexColor,
              paleFill: !byFunding && style.textColor === "text-black",
              textColor: byFunding
                ? keyLabelColor(
                    // The label sits on the last drawn segment (the
                    // first in FINANCING_INSTRUMENT_ORDER).
                    FINANCING_INSTRUMENT_ORDER.find(
                      (type) =>
                        !hiddenFunding.includes(type) &&
                        (revenueData[entity.entity]?.by_type[type] ?? 0) > 0,
                    ),
                    LIGHT_FINANCING_INSTRUMENTS,
                  )
                : style.textColor === "text-black"
                  ? "var(--color-un-black)"
                  : "var(--color-un-white)",
              // Tiles draw only the positive instruments, scaled to fill the
              // tile; a negative instrument stays in the signed description.
              accessibleDescription: (() => {
                if (!showRevenue) return undefined;
                const breakdown = FINANCING_INSTRUMENT_ORDER.filter(
                  (type) => !hiddenFunding.includes(type),
                )
                  .map(
                    (type) =>
                      [
                        type,
                        revenueData[entity.entity]?.by_type[type] ?? 0,
                      ] as const,
                  )
                  .filter(([, value]) => value !== 0);
                return breakdown.some(([, value]) => value < 0)
                  ? describeSignedBreakdown(
                      breakdown,
                      budgetData[entity.entity] ?? 0,
                    )
                  : undefined;
              })(),
              data: entity,
              // Every non-zero instrument, signed, so that the tooltip's
              // parts add up to its net total; the tile draws the positive
              // ones only.
              segments: showRevenue
                ? signedParts(
                    [...FINANCING_INSTRUMENT_ORDER]
                      .reverse()
                      .filter((type) => !hiddenFunding.includes(type))
                      .map((type) => ({
                        key: type,
                        label: getFinancingInstrumentLabel(type),
                        value: revenueData[entity.entity]?.by_type[type] ?? 0,
                        // By default the tile keeps its group hue; the split
                        // shows only while the financing key is active.
                        color: byFunding
                          ? getFinancingInstrumentColor(type)
                          : (style.hexColor ?? "var(--color-un-blue)"),
                        data: type,
                      })),
                  )
                : undefined,
              onActivate: () => openEntity(entity),
            })),
        } satisfies GroupedTreemapRow<string, never, Entity, string>;
      });
  }, [
    activeEntities,
    budgetData,
    openEntity,
    revenueData,
    showRevenue,
    hiddenFunding,
    byFunding,
  ]);

  // The chart draws positive amounts only. An organization with a negative
  // amount is a row of the List view, in the group of its tile, and opens
  // the same panel.
  const negativeListItems = useMemo<RankedDetailItem[]>(() => {
    const metadata = new Map(
      entities
        .filter((entity) => entity.entity)
        .map((entity) => [entity.entity, normalizeEntityForDisplay(entity)]),
    );
    return Object.entries(budgetData)
      .filter(([code, amount]) => code && amount < 0)
      .map(([code, amount]) => {
        const entity = metadata.get(code) ?? createUncategorizedEntity(code);
        const style = getSystemGroupingStyle(entity.system_grouping);
        const color = byFunding ? KEY_ACTIVE_GROUP_COLOR : style.hexColor;
        return {
          id: `negative:${code}`,
          selected: active && selectedEntity?.entity === code,
          label:
            entity.entity_long && entity.entity_long !== entity.entity
              ? `${entity.entity_long} (${entity.entity})`
              : entity.entity,
          keywords: entity.entity_long
            ? [entity.entity, entity.entity_long]
            : [entity.entity],
          amount,
          value: formatBudget(amount),
          color,
          group: { key: entity.system_grouping, label: style.label, color },
          onOpen: () => openEntity(entity),
        };
      });
  }, [budgetData, entities, byFunding, openEntity, active, selectedEntity]);
  const measureLabel = showRevenue ? "revenue" : "expenditure";

  if (loading) {
    return (
      <div>
        {overviewControl}
        <div
          className={`flex w-full items-center justify-center bg-gray-100 ${BIG_CHART_HEIGHT_CLASS}`}
        >
          <p className="text-sm text-gray-500">Loading organizations…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={!loadError && dataAvailable && !dataReady}
        requestKey={`${showRevenue}-${currentYear}`}
      />
      <GroupedTreemap<string, never, Entity, string>
        search={chartSearch}
        yearControl={<ChartYearSelector />}
        narrowView="chart"
        listSegments
        listOptions={listOptions}
        layout={{
          rowOrder: "input",
          orderedBands: true,
          minBandHeight: 28,
          rowGap: 3,
        }}
        // One row: Chart / List as a small icon toggle at the very left,
        // then the measures and, for revenue, the financing key. The open
        // key appears below the row.
        viewControlPlacement="start"
        controlsClassName={CONTROL_ROW_CLASS}
        secondaryControls={<div ref={setKeyPanel} />}
        leadingControls={
          <>
            {overviewControl}
            <BinaryToggle
              variant="segmented"
              label="Financial measure"
              options={[
                { value: "funding", label: "Revenue" },
                { value: "spending", label: "Expenditure" },
              ]}
              value={showRevenue ? "funding" : "spending"}
              onValueChange={(value) =>
                setMeasure(value === "funding" ? "revenue" : "expenditure")
              }
            />
            {showRevenue && (
              <ColorKeyDisclosure
                title="Financing instruments"
                label="Color by financing instrument"
                note="Organizations are colored by financing instrument while this key is open. Close it to color them by their group in the UN System Chart again."
                onActiveChange={setFundingKeyActive}
                panelTarget={keyPanel}
                items={FINANCING_INSTRUMENT_ORDER.filter(
                  (type) =>
                    type !== "Unresolved" ||
                    Object.values(revenueData).some(
                      (value) => "Unresolved" in value.by_type,
                    ),
                ).map((type) => ({
                  key: type,
                  label: getFinancingInstrumentLabel(type),
                  explanation: FINANCING_INSTRUMENT_TOOLTIPS[type],
                  color: getFinancingInstrumentColor(type),
                  selected: !hiddenFunding.includes(type),
                  onToggle: () =>
                    setHiddenFunding((current) =>
                      current.includes(type)
                        ? current.filter((item) => item !== type)
                        : [...current, type],
                    ),
                }))}
              />
            )}
          </>
        }
        additionalListItems={searchListItems(
          negativeListItems,
          chartSearch.value,
        )}
        rows={rows.map((row) => ({
          ...row,
          value: signedEntries
            .filter(
              ([code]) =>
                (entities.find((entity) => entity.entity === code)
                  ?.system_grouping || "Uncategorized") === row.key,
            )
            .reduce((sum, [, amount]) => sum + amount, 0),
        }))}
        summaries={[
          {
            key: "net",
            label: `${showRevenue && hiddenFunding.length ? "Matching" : "Total"} ${measureLabel}`,
            value: !dataAvailable ? (
              "Unavailable"
            ) : loadError ? (
              "Unavailable"
            ) : !dataReady ? (
              "Loading…"
            ) : (
              <SrcAggregate
                partsId={partsId(
                  "ceb-entities",
                  showRevenue ? "revenue" : "spending",
                  currentYear,
                )}
                from={cebFrom(
                  showRevenue ? "entity-revenue" : "entity-spending",
                  currentYear,
                  showRevenue ? "[*].total (sum)" : "[*].amount (sum)",
                )}
                build={() =>
                  cebAggregate(
                    showRevenue ? "entity-revenue" : "entity-spending",
                    currentYear,
                    `${showRevenue ? "Revenue" : "Expenditure"} ${currentYear}, organizations shown`,
                    signedEntries.reduce((sum, [, amount]) => sum + amount, 0),
                    signedEntries.map(([code, amount]) => [
                      code,
                      amount,
                      showRevenue
                        ? `[${JSON.stringify(code)}].total`
                        : `[entity=${code}].amount`,
                    ]),
                  )
                }
              >
                {formatBudget(
                  signedEntries.reduce((sum, [, amount]) => sum + amount, 0),
                )}
              </SrcAggregate>
            ),
          },
        ]}
        totalLabel={`Total ${measureLabel}`}
        showLeafValues
        plotClassName={BIG_CHART_HEIGHT_CLASS}
        rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
        selectedId={active && selectedEntity ? selectedEntity.entity : null}
        zoomPath={zoomPath}
        onZoomPathChange={onZoomPathChange}
        formatValue={formatBudget}
        formatAccessibleValue={accessibleBudget}
        emptyContent={
          !dataAvailable ? (
            <div className="flex h-full items-center justify-center px-4">
              <YearNotice
                year={currentYear}
                years={showRevenue ? revenueYears : spendingYears}
                what={showRevenue ? "Revenue data" : "Expenditure data"}
              />
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-gray-500">
              {loadError ||
                (!dataReady
                  ? "Loading data…"
                  : "No organizations match the selected filters.")}
            </div>
          )
        }
      />

      <div className="mt-3 max-w-3xl space-y-2 text-sm leading-relaxed text-gray-600 [&_a]:underline [&_a]:underline-offset-2">
        {children}
      </div>
      {showRevenue && revenueNote}

      {active && notFound && (
        <PanelNotFound
          value={notFound}
          what="organization"
          onClose={() => {
            setNotFound(null);
            clearSidebarHash();
          }}
        />
      )}
      {active && selectedEntity && (
        <EntitySidebar
          key={selectedEntity.entity}
          entity={selectedEntity}
          spending={
            loadedSpendingYear === currentYear
              ? (spendingData[selectedEntity.entity] ?? null)
              : null
          }
          revenue={
            loadedRevenueYear === currentYear
              ? revenueData[selectedEntity.entity] || null
              : null
          }
          initialDataComplete={
            !loadError &&
            loadedSpendingYear === currentYear &&
            loadedRevenueYear === currentYear
          }
          onClose={() => {
            setSelectedEntity(null);
            clearSidebarHash();
          }}
        />
      )}
    </div>
  );
}
