"use client";

import { PanelNotFound } from "@/components/PanelNotFound";
import { panelHashValue } from "@/lib/panelHistory";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebAggregate, cebFrom } from "@/lib/sources/cebSrc";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import type { LocationView } from "@/components/LocationViewControl";
import { BIG_CHART_HEIGHT_CLASS } from "@/components/charts/treemapSizing";

import { GeographicSidebar } from "./GeographicSidebar";
import {
  OrganizationHierarchySelect,
  organizationHierarchyGroups,
} from "./OrganizationHierarchySelect";
import {
  GEOGRAPHIC_LEVELS,
  geographicStyle,
  geographicSubregion,
  organizationScopeLabels,
  scopedTotalLabel,
  type GeographicExpense,
  type GeographicLevel,
} from "@/lib/geographicExpenses";
import type { Entity } from "@/types";
import {
  useCallback,
  useEffect,
  useState,
  useMemo,
  type ReactNode,
} from "react";
import {
  FinancialBubbleMap,
  MapBubbleLegendCircle,
} from "@/components/FinancialBubbleMap";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { cn } from "@/lib/utils";
import { bubbleRadiusInput } from "@/lib/map-bubbles";
import { CountrySidebar } from "@/components/CountrySidebar";
import {
  CountryTreemap,
  CountryFinancialTooltip,
} from "@/components/CountryTreemap";
import { YearNotice } from "@/components/YearNotice";
import {
  useDeepLink,
  replaceToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import { RegionFilter } from "@/components/RegionFilter";
import { useMapSearch } from "@/components/MapSearch";
import { memberStateKeywords } from "@/lib/memberStateTerms";
import { inRegions, regionOptions } from "@/lib/regions";
import { getRegionStyle } from "@/lib/regionGroupings";
import { RankedDetailList } from "@/components/RankedDetailList";
import { formatBudget } from "@/lib/entities";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { loadYearData } from "@/lib/data";
import { useViewportMapHeight } from "@/hooks/useViewportMapHeight";
import { useListOptions } from "@/hooks/useListOptions";
import { useChartSearch } from "@/hooks/useChartSearch";

type CountryExpense = GeographicExpense;
interface GeographicMapPoint {
  color: GeographicLevel;
  id: string;
  lat: number;
  long: number;
  radius: number;
  label: string;
  data: GeographicExpense;
}

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const BUBBLE_REFERENCE_AMOUNT = 1_000_000_000;
const BUBBLE_REFERENCE_RADIUS = 12;

export function CountryMap({
  active,
  controls,
  view,
  regions,
  setRegions,
  entityMetadata,
  entityFilter,
  setEntityFilter,
}: {
  active: boolean;
  controls: ReactNode;
  view: LocationView;
  /** CEB regions of the rows; empty: all. */
  regions: string[];
  setRegions: (value: string[]) => void;
  entityMetadata: Entity[];
  entityFilter: string;
  setEntityFilter: (selection: string) => void;
}) {
  // One find field for the map, the chart and the list (in the header).
  const chartSearch = useChartSearch("countries and areas");
  const listOptions = useListOptions(null, { filter: false });
  const selectedYear = useGlobalYear();
  const [levels, setLevels] = useState<GeographicLevel[]>(
    GEOGRAPHIC_LEVELS.map((item) => item.key),
  );
  const [selectedGeography, setSelectedGeography] = useState<Pick<
    GeographicExpense,
    "iso3" | "name" | "level"
  > | null>(null);
  const yearRanges = useYearRanges();
  const COUNTRY_YEARS = yearRanges.geographicExpenses.years;
  const hasYearData = COUNTRY_YEARS.includes(selectedYear);

  const [loadedCountryData, setCountryData] = useState<CountryExpense[]>([]);
  const [selectedCountry, setSelectedCountry] = useState<{
    iso3: string;
    name: string;
    total: number;
    entities: Record<string, number>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedYear, setLoadedYear] = useState<number | null>(null);
  const [errorYear, setErrorYear] = useState<number | null>(null);
  const showMap = view === "map";
  const mapHeight = useViewportMapHeight(650);
  const emptyHeight = view === "chart" ? BIG_CHART_HEIGHT_CLASS : "h-80";
  const emptyStyle = showMap ? { height: mapHeight } : undefined;
  const loadError = errorYear === selectedYear;
  const countryData = useMemo(
    () => (loadedYear === selectedYear ? loadedCountryData : []),
    [loadedYear, selectedYear, loadedCountryData],
  );
  /** A link to a location that is not in the data. */
  const [notFound, setNotFound] = useState<string | null>(null);
  const [pendingDeepLink, setPendingDeepLink] = useDeepLink({
    hashPrefix: "country",
    onNavigateAway: () => {
      setSelectedCountry(null);
      setNotFound(null);
      setSelectedGeography(null);
    },
  });

  // A location without data for the page year still opens (its panel shows
  // a year notice): its name comes from the latest country data. A code in
  // neither year is not in the data.
  const openFromLatest = useCallback(
    (iso3: string) => {
      const latest = Math.max(...yearRanges.countryExpenses.years);
      loadYearData<CountryExpense[]>("country-expenses", latest).then(
        (rows) => {
          // The reader may have opened another panel meanwhile.
          if (panelHashValue(window.location.hash, "country") !== iso3) return;
          const country = rows.find((row) => row.iso3 === iso3);
          if (!country) setSelectedCountry(null);
          else
            setSelectedCountry({
              iso3: country.iso3,
              name: country.name,
              total: country.total,
              entities: country.entities,
            });
          setNotFound(country ? null : iso3);
        },
      );
    },
    [yearRanges.countryExpenses.years],
  );

  useEffect(() => {
    if (!active || hasYearData || !pendingDeepLink) return;
    setPendingDeepLink(null);
    openFromLatest(pendingDeepLink);
  }, [
    active,
    hasYearData,
    pendingDeepLink,
    setPendingDeepLink,
    openFromLatest,
  ]);

  // Open sidebar when data is loaded and there's a pending deep link
  useEffect(() => {
    if (!active || !hasYearData) return;
    const frame = requestAnimationFrame(() => {
      if (pendingDeepLink) {
        if (loading || loadedYear !== selectedYear || countryData.length === 0)
          return;
        const country = countryData.find((c) => c.iso3 === pendingDeepLink);
        setPendingDeepLink(null);
        if (country) {
          setNotFound(null);
          setSelectedCountry({
            iso3: country.iso3,
            name: country.name,
            total: country.total,
            entities: country.entities,
          });
        } else openFromLatest(pendingDeepLink);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    openFromLatest,
    active,
    hasYearData,
    loading,
    pendingDeepLink,
    countryData,
    setPendingDeepLink,
    selectedYear,
    loadedYear,
  ]);

  useEffect(() => {
    if (!hasYearData) return;
    let cancelled = false;
    fetch(`${basePath}/data/geographic-expenses-${selectedYear}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: CountryExpense[]) => {
        if (cancelled) return;
        setErrorYear(null);
        setCountryData(data);
        setLoadedYear(selectedYear);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to load country data:", err);
        setErrorYear(selectedYear);
        setCountryData([]);
        setSelectedCountry(null);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasYearData, selectedYear]);

  const entityGroups = useMemo(
    () =>
      organizationHierarchyGroups(
        countryData.flatMap((row) => Object.keys(row.entities)),
        entityMetadata,
      ),
    [countryData, entityMetadata],
  );
  const filterGroup = entityGroups.find((group) => group.id === entityFilter);
  // In some years the geographic "UN" code includes another organization;
  // the filter and its total name that scope (amounts are unchanged).
  const scopeLabels = useMemo(
    () => organizationScopeLabels(countryData),
    [countryData],
  );
  const filterUnavailable =
    entityFilter !== "all" &&
    !filterGroup &&
    !entityGroups.some((group) => group.children.includes(entityFilter));
  const entityScopedData = countryData.map((row) => {
    const entities = Object.fromEntries(
      Object.entries(row.entities).filter(
        ([entity]) =>
          entityFilter === "all" ||
          entity === entityFilter ||
          filterGroup?.children.includes(entity),
      ),
    );
    return {
      ...row,
      entities,
      total: Object.values(entities).reduce((sum, amount) => sum + amount, 0),
    };
  });
  const scopedData = entityScopedData.filter((row) =>
    levels.includes(row.level),
  );
  const filteredData = scopedData.filter((country) =>
    inRegions(regions, country.region),
  );

  // Scale up a selected entity's geographic distribution using its share of
  // all positive expenditure. Region and level filters never change this base.
  // Signed amounts remain unchanged in the data and financial summaries.
  const allPositiveTotal = countryData.reduce(
    (sum, row) => sum + Math.max(0, row.total),
    0,
  );
  const entityPositiveTotal = entityScopedData.reduce(
    (sum, row) => sum + Math.max(0, row.total),
    0,
  );
  const bubbleReferenceAmount =
    entityFilter === "all" || allPositiveTotal <= 0 || entityPositiveTotal <= 0
      ? BUBBLE_REFERENCE_AMOUNT
      : BUBBLE_REFERENCE_AMOUNT *
        Math.min(1, entityPositiveTotal / allPositiveTotal);

  const toMapPoint = (country: GeographicExpense): GeographicMapPoint => ({
    id: country.iso3,
    color: country.level,
    lat: country.lat,
    long: country.long,
    radius: bubbleRadiusInput(
      country.total,
      bubbleReferenceAmount,
      BUBBLE_REFERENCE_RADIUS,
    ),
    label: country.iso3,
    data: country,
  });
  // Global expenditure has no place on the map: a box over the map shows it.
  // Keep marker keys unique even when source classifications repeat a name.
  const mapData: GeographicMapPoint[] = filteredData
    .filter((country) => country.level !== "global" && country.total > 0)
    .map(toMapPoint);
  const globalRow = filteredData.find(
    (row) => row.level === "global" && Object.keys(row.entities).length > 0,
  );
  const globalPoint = globalRow ? toMapPoint(globalRow) : undefined;

  // The find field counts the items of the current view and matches the
  // names, codes, regions and subregions, as the chart does.
  const listRows = filteredData.filter(
    (row) => Object.keys(row.entities).length > 0,
  );
  const searchItems = showMap
    ? globalPoint
      ? [...mapData, globalPoint]
      : mapData
    : (view === "list"
        ? listRows
        : filteredData.filter((row) => row.total > 0)
      ).map(toMapPoint);
  const mapSearch = useMapSearch(
    searchItems,
    (point) => [
      point.data.name,
      point.data.iso3,
      ...memberStateKeywords(point.data.name),
      getRegionStyle(point.data.region || "Unknown").label,
      geographicSubregion(point.data) ?? undefined,
    ],
    "countries and areas",
    chartSearch,
    { filters: view === "list" },
  );
  const matchingIds = mapSearch.matches
    ? new Set(mapSearch.matches.map((point) => point.id))
    : null;

  const handleClose = () => {
    setSelectedCountry(null);
    clearSidebarHash();
  };

  const handleClick = (d: GeographicMapPoint | undefined) => {
    if (d && d.data) {
      if (d.data.level !== "country" || !/^[A-Z]{3}$/.test(d.data.iso3)) {
        // One panel at a time; this one has no link of its own.
        setSelectedCountry(null);
        clearSidebarHash("replace");
        setSelectedGeography({
          iso3: d.data.iso3,
          name: d.data.name,
          level: d.data.level,
        });
        return;
      }
      setSelectedGeography(null);
      setSelectedCountry({
        iso3: d.data.iso3,
        name: d.data.name,
        total: d.data.total,
        entities: d.data.entities,
      });
      replaceToSidebar("country", d.data.iso3);
    }
  };

  const handleTreemapClick = (country: CountryExpense) => {
    if (country.level !== "country" || !/^[A-Z]{3}$/.test(country.iso3)) {
      // One panel at a time; this one has no link of its own.
      setSelectedCountry(null);
      clearSidebarHash("replace");
      setSelectedGeography({
        iso3: country.iso3,
        name: country.name,
        level: country.level,
      });
      return;
    }
    setSelectedGeography(null);
    setSelectedCountry({
      iso3: country.iso3,
      name: country.name,
      total: country.total,
      entities: country.entities,
    });
    replaceToSidebar("country", country.iso3);
  };

  /** The location whose panel is open: only its mark keeps full color. */
  const openLocation = selectedCountry?.iso3 ?? selectedGeography?.iso3;

  const reportingLevels = (
    <div
      role="group"
      aria-label="Reporting level"
      className={
        showMap
          ? // Filter and colour key: the control directly above the map.
            "mb-3 flex min-w-0 flex-wrap items-center gap-2"
          : "flex min-w-0 flex-wrap items-center gap-2 border-l border-gray-200 pl-3"
      }
    >
      {!showMap && (
        <span className="text-xs whitespace-nowrap text-gray-600">
          Reporting level
        </span>
      )}
      {GEOGRAPHIC_LEVELS.map((level) => (
        <LegendLabel
          key={level.key}
          label={level.label}
          color={level.color}
          selected={levels.includes(level.key)}
          onToggle={() =>
            setLevels((current) =>
              current.includes(level.key)
                ? current.filter((key) => key !== level.key)
                : [...current, level.key],
            )
          }
        />
      ))}
    </div>
  );

  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={hasYearData && loadedYear !== selectedYear}
        requestKey={selectedYear}
      />
      <ChartFrame
        header={
          <ChartHeader
            controls={controls}
            search={
              hasYearData && countryData.length && !filterUnavailable
                ? mapSearch.field
                : undefined
            }
            summaries={[
              {
                key: "total",
                label: scopedTotalLabel(
                  regions.length ? "Total in selected regions" : "Total",
                  filterGroup ? filterGroup.children : [entityFilter],
                  scopeLabels,
                  Boolean(filterGroup),
                ),
                value: filteredData.some(
                  (row) => Object.keys(row.entities).length > 0,
                )
                  ? (() => {
                      const total = filteredData.reduce(
                        (sum, country) => sum + country.total,
                        0,
                      );
                      return (
                        <SrcAggregate
                          partsId={partsId(
                            "ceb-countries",
                            "map",
                            selectedYear,
                            entityFilter,
                            levels.join("+"),
                            regions.join("+"),
                          )}
                          from={cebFrom(
                            "geographic-expenses",
                            selectedYear,
                            "[*].entities (sum)",
                          )}
                          build={() =>
                            cebAggregate(
                              "geographic-expenses",
                              selectedYear,
                              `Expenditure ${selectedYear} by location (organizations: ${entityFilter}; levels: ${levels.join(", ")})`,
                              total,
                              filteredData.map((country) => [
                                country.name,
                                country.total,
                                `[iso3=${country.iso3}].entities (${entityFilter === "all" ? "sum" : `filtered: ${entityFilter}`})`,
                              ]),
                            )
                          }
                        >
                          {formatBudget(total)}
                        </SrcAggregate>
                      );
                    })()
                  : "Unavailable",
              },
            ]}
          />
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <OrganizationHierarchySelect
            groups={entityGroups}
            selected={entityFilter}
            onChange={setEntityFilter}
            allLabel="All organizations"
            labels={scopeLabels}
          />
          <RegionFilter
            options={regionOptions(scopedData.map((row) => row.region))}
            selected={regions}
            onChange={setRegions}
          />
          {!showMap && reportingLevels}
        </div>
        {/* Map or Treemap View */}
        {!hasYearData ? (
          <YearNotice
            year={selectedYear}
            years={COUNTRY_YEARS}
            what="Geographic expenditure data"
          />
        ) : !countryData.length ? (
          <p
            className={`flex ${emptyHeight} items-center justify-center text-sm text-gray-500`}
            style={emptyStyle}
          >
            {loadError
              ? `Geographic data could not be loaded for ${selectedYear}.`
              : `Loading geographic data for ${selectedYear}…`}
          </p>
        ) : filterUnavailable ? (
          <p
            className={`flex ${emptyHeight} items-center justify-center text-sm text-gray-500`}
            style={emptyStyle}
          >
            No geographic expenditure is available for this selection in{" "}
            {selectedYear}.
          </p>
        ) : view === "list" ? (
          <RankedDetailList
            {...listOptions}
            label="Expenditure by location"
            empty={
              <p className="text-sm text-gray-500">
                {mapSearch.matches
                  ? "No countries or areas match the search."
                  : "No countries or areas match the selected filters."}
              </p>
            }
            rankAmong={listRows.map((row) => ({
              id: row.iso3,
              amount: row.total,
            }))}
            items={listRows
              .filter((row) => !matchingIds || matchingIds.has(row.iso3))
              .map((row) => {
                const region = row.region || "Unknown";
                const style = getRegionStyle(region);
                const subregion = geographicSubregion(row);
                return {
                  id: row.iso3,
                  selected: row.iso3 === openLocation,
                  label: row.name,
                  description: GEOGRAPHIC_LEVELS.find(
                    (level) => level.key === row.level,
                  )?.label,
                  amount: row.total,
                  value: formatBudget(row.total),
                  group: {
                    key: region,
                    label: style.label,
                    color: style.color,
                  },
                  subgroup: subregion
                    ? { key: subregion, label: subregion }
                    : undefined,
                  color: style.color,
                  onOpen: () => handleTreemapClick(row),
                };
              })}
          />
        ) : showMap ? (
          <div className="relative">
            {reportingLevels}
            {mapData.length === 0 && !globalPoint ? (
              <div
                className="flex w-full items-center justify-center bg-gray-100 px-4 text-center"
                style={emptyStyle}
              >
                <p className="text-sm text-gray-500">
                  No positive expenditure matches the selected filters.
                </p>
              </div>
            ) : (
              <FinancialBubbleMap
                testId="locations-map"
                subject="location"
                ariaLabel={`Map of UN System geographic expenditure in ${selectedYear}`}
                data={mapData}
                highlightedDataPoints={
                  openLocation ? [openLocation] : mapSearch.highlighted
                }
                dimmedOpacity={
                  openLocation ? undefined : mapSearch.dimmedOpacity
                }
                colors={GEOGRAPHIC_LEVELS.map((item) => item.color)}
                colorDomain={GEOGRAPHIC_LEVELS.map((item) => item.key)}
                radius={BUBBLE_REFERENCE_RADIUS}
                tooltip={(d: GeographicMapPoint) => (
                  <CountryFinancialTooltip country={d.data} />
                )}
                onSeriesMouseClick={handleClick}
                overlay={
                  globalPoint &&
                  ((radiusScale) => {
                    const global = globalPoint.data;
                    const selected =
                      selectedGeography?.level === "global" &&
                      selectedGeography.iso3 === global.iso3;
                    // Dimmed like the map bubbles that the selection or the
                    // search leaves out.
                    const dimmed = openLocation
                      ? !selected
                      : mapSearch.highlighted !== undefined &&
                        !mapSearch.highlighted.includes(globalPoint.label);
                    return (
                      <Tooltip
                        interactive
                        touch="activates"
                        width={320}
                        content={<CountryFinancialTooltip country={global} />}
                      >
                        <button
                          type="button"
                          aria-label={`${global.name}, ${formatBudget(global.total)}`}
                          aria-current={selected ? "true" : undefined}
                          data-map-overlay-point=""
                          className={cn(
                            "flex min-h-11 items-center gap-2 rounded-sm border bg-white/95 px-3 py-2 text-start text-xs font-medium text-gray-900 shadow-sm transition-opacity hover:border-gray-400 focus-visible:outline-2 focus-visible:outline-un-blue max-sm:shadow-none",
                            selected
                              ? "border-un-blue outline-2 outline-un-blue"
                              : "border-gray-200",
                            dimmed && "opacity-30",
                          )}
                          onClick={() => handleClick(globalPoint)}
                        >
                          <MapBubbleLegendCircle
                            color={geographicStyle("global").color}
                            radius={
                              BUBBLE_REFERENCE_RADIUS *
                              Math.sqrt(
                                Math.max(0, global.total) /
                                  bubbleReferenceAmount,
                              ) *
                              radiusScale
                            }
                          />
                          {global.name}
                        </button>
                      </Tooltip>
                    );
                  })
                }
              />
            )}
          </div>
        ) : (
          <>
            <CountryTreemap
              selectedId={openLocation ?? null}
              search={chartSearch}
              data={filteredData}
              onCountryClick={(country) =>
                handleTreemapClick(country as GeographicExpense)
              }
            />
          </>
        )}
      </ChartFrame>
      {active && selectedGeography && (
        <GeographicSidebar
          location={selectedGeography}
          row={scopedData.find((row) => row.iso3 === selectedGeography.iso3)}
          years={COUNTRY_YEARS}
          onClose={() => setSelectedGeography(null)}
        />
      )}
      {active && notFound && (
        <PanelNotFound
          value={notFound}
          what="location"
          onClose={() => {
            setNotFound(null);
            clearSidebarHash();
          }}
        />
      )}
      {active && selectedCountry && (
        <CountrySidebar country={selectedCountry} onClose={handleClose} />
      )}
    </div>
  );
}
