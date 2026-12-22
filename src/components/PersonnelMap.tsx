"use client";

import { useMemo, type ReactNode } from "react";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import { GroupedTreemap } from "@un-eosg/ui/components/grouped-treemap";
import type { LocationView } from "@/components/LocationViewControl";
import {
  FinancialBubbleMap,
  MapBubbleLegendCircle,
  mapBubbleLegendClassName,
} from "@/components/FinancialBubbleMap";
import { RankedDetailList } from "@/components/RankedDetailList";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { RegionFilter } from "@/components/RegionFilter";
import { inRegions, regionOptions } from "@/lib/regions";
import { bubbleRadiusInput } from "@/lib/map-bubbles";
import { getRegionStyle } from "@/lib/regionGroupings";
import { formatPeople, type PersonnelData } from "@/lib/personnel";
import { useViewportMapHeight } from "@/hooks/useViewportMapHeight";
import { usePanelHashValue } from "@/hooks/useDeepLink";
import { useListOptions } from "@/hooks/useListOptions";
import { useChartSearch } from "@/hooks/useChartSearch";
import { useMapSearch } from "@/components/MapSearch";
import { memberStateKeywords } from "@/lib/memberStateTerms";

const staffColor = "#009edb";
const referenceCount = 1000;
const referenceRadius = 12;

export function PersonnelMap({
  data,
  year,
  loadError,
  onRetry,
  org,
  controls,
  view,
  regions,
  onRegionsChange,
  organizationControl,
  organizationCodes,
  onOpen,
}: {
  data: PersonnelData | null;
  year: number;
  loadError: boolean;
  onRetry: () => void;
  org: string;
  controls: ReactNode;
  view: LocationView;
  /** Regions of the duty stations (CEB HR data); empty: all. */
  regions: string[];
  onRegionsChange: (regions: string[]) => void;
  organizationControl: ReactNode;
  organizationCodes?: readonly string[];
  onOpen: (iso3: string) => void;
}) {
  // One find field for the map, the chart and the list (in the header).
  const chartSearch = useChartSearch("countries");
  const listOptions = useListOptions(null, { filter: false });
  const mapHeight = useViewportMapHeight(650);
  // The panel lives in LocationStaffMap; the URL says which country is open.
  const [linkKind, linkKey] = usePanelHashValue("personnel")?.split("|") ?? [];
  const selectedIso3 = linkKind === "duty" ? linkKey : null;
  const emptyHeight = view === "chart" ? BIG_CHART_HEIGHT_CLASS : "h-80";
  const allCountries = useMemo(() => {
    const grouped = new Map<
      string,
      {
        iso3: string;
        label: string;
        region: string;
        subregion: string;
        lat: number | null;
        long: number | null;
        count: number;
      }
    >();
    for (const row of data?.dutyStations ?? []) {
      if (
        organizationCodes
          ? !organizationCodes.includes(row.org)
          : org !== "all" && row.org !== org
      )
        continue;
      const item = grouped.get(row.iso3) ?? {
        iso3: row.iso3,
        label: row.country === "NA" ? "Not reported" : row.country,
        region: row.region || "Unknown",
        subregion: row.subregion,
        lat: row.lat,
        long: row.long,
        count: 0,
      };
      item.count += row.count;
      grouped.set(row.iso3, item);
    }
    return [...grouped.values()].sort((a, b) => b.count - a.count);
  }, [data, org, organizationCodes]);
  const regionChoices = regionOptions(allCountries.map((row) => row.region));
  const countries = allCountries.filter((row) =>
    inRegions(regions, row.region),
  );
  const total = countries.reduce((sum, row) => sum + row.count, 0);
  const unmapped = countries
    .filter((row) => row.lat === null || row.long === null)
    .reduce((sum, row) => sum + row.count, 0);
  const points = countries.flatMap((row) =>
    row.lat === null || row.long === null || row.count <= 0
      ? []
      : [
          {
            ...row,
            lat: row.lat,
            long: row.long,
            color: "Staff",
            id: row.iso3,
            radius: bubbleRadiusInput(
              row.count,
              referenceCount,
              referenceRadius,
            ),
          },
        ],
  );
  // The map names its points by label. A country without a point fades all.
  const selectedPoint =
    selectedIso3 &&
    (points.find((point) => point.iso3 === selectedIso3)?.label ??
      selectedIso3);
  // The find field counts the items of the current view and matches the
  // names, codes and regions, as the chart does.
  const search = useMapSearch(
    view === "map"
      ? points
      : view === "chart"
        ? countries.filter((row) => row.count > 0)
        : countries,
    (row) => [
      row.label,
      row.iso3,
      ...memberStateKeywords(row.label),
      getRegionStyle(row.region).label,
    ],
    "countries",
    chartSearch,
    { filters: view === "list" },
  );
  const matchingIso3 = search.matches
    ? new Set(search.matches.map((row) => row.iso3))
    : null;
  const groups = new Map<string, typeof countries>();
  for (const country of countries) {
    const members = groups.get(country.region) ?? [];
    members.push(country);
    groups.set(country.region, members);
  }
  return (
    <section id="personnel-geography" aria-label="Staff by duty station">
      <ChartFrame
        header={
          <ChartHeader
            controls={controls}
            search={data && countries.length ? search.field : undefined}
            summaries={[
              {
                key: "total",
                label: regions.length
                  ? "Staff in selected regions"
                  : "Total staff",
                value: loadError
                  ? "Unavailable"
                  : !data
                    ? "Loading…"
                    : countries.length
                      ? formatPeople(total)
                      : "Unavailable",
              },
            ]}
          />
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {organizationControl}
          <RegionFilter
            options={regionChoices}
            selected={regions}
            onChange={onRegionsChange}
          />
        </div>
        {!data || countries.length === 0 ? (
          <div
            role={loadError ? "alert" : "status"}
            className={`flex ${emptyHeight} items-center justify-center gap-2 px-4 text-center text-sm text-gray-500`}
            style={view === "map" ? { height: mapHeight } : undefined}
          >
            {loadError ? (
              <p>
                CEB duty station data could not be loaded for {year}.{" "}
                <button type="button" className="underline" onClick={onRetry}>
                  Try again
                </button>
              </p>
            ) : !data ? (
              `Loading CEB duty station data for ${year}…`
            ) : (
              `No duty station records match these filters in ${year}.`
            )}
          </div>
        ) : view === "list" ? (
          <RankedDetailList
            {...listOptions}
            label="Staff by country"
            empty={
              <p className="text-sm text-gray-500">
                {search.matches
                  ? "No countries match the search."
                  : "No countries match the selected filters."}
              </p>
            }
            rankAmong={countries.map((row) => ({
              id: row.iso3,
              amount: row.count,
            }))}
            items={countries
              .filter((row) => !matchingIso3 || matchingIso3.has(row.iso3))
              .map((row) => ({
                id: row.iso3,
                selected: row.iso3 === selectedIso3,
                label: row.label,
                amount: row.count,
                value: `${formatPeople(row.count)} staff`,
                group: {
                  key: row.region,
                  label: getRegionStyle(row.region).label,
                  color: getRegionStyle(row.region).color,
                },
                subgroup: row.subregion
                  ? { key: row.subregion, label: row.subregion }
                  : undefined,
                color: getRegionStyle(row.region).color,
                onOpen: () => onOpen(row.iso3),
              }))}
          />
        ) : view === "chart" ? (
          <GroupedTreemap
            search={chartSearch}
            narrowView="chart"
            listOptions={listOptions}
            viewControlPlacement="start"
            hideHeader
            hideList
            rows={[...groups].map(([region, members]) => {
              const style = getRegionStyle(region);
              return {
                key: region,
                label: style.label,
                color: style.color,
                leaves: members.map((row) => ({
                  key: row.iso3,
                  label: row.label,
                  keywords: [row.iso3, ...memberStateKeywords(row.label)],
                  value: row.count,
                  color: style.color,
                  onActivate: () => onOpen(row.iso3),
                })),
              };
            })}
            totalLabel="Staff"
            plotClassName={BIG_CHART_HEIGHT_CLASS}
            rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
            selectedId={selectedIso3}
            showLeafValues
            formatValue={formatPeople}
            formatAccessibleValue={(value) => `${formatPeople(value)} staff`}
          />
        ) : (
          <div className="relative">
            <FinancialBubbleMap
              data={points}
              highlightedDataPoints={
                selectedPoint ? [selectedPoint] : search.highlighted
              }
              dimmedOpacity={selectedPoint ? undefined : search.dimmedOpacity}
              colors={[staffColor]}
              colorDomain={["Staff"]}
              radius={referenceRadius}
              testId="personnel-map"
              boundaryNote={
                <p>
                  References to Kosovo shall be understood in the context of
                  Security Council resolution 1244 (1999).
                </p>
              }
              subject="country"
              ariaLabel={`Staff by country of duty station in ${data.year}`}
              tooltip={(point) => (
                <div className="text-sm">
                  <strong>{point.label}</strong>
                  <p>{formatPeople(point.count)} staff</p>
                  <p className="mt-1 text-xs text-gray-500">
                    Select to explore organizations and duty stations
                  </p>
                </div>
              )}
              onSeriesMouseClick={(point) => {
                if (point) onOpen(point.iso3);
              }}
            />
            <span
              className={`${mapBubbleLegendClassName} inline-flex items-center gap-1.5`}
            >
              <MapBubbleLegendCircle
                color={staffColor}
                radius={referenceRadius}
              />
              1,000 staff
            </span>
          </div>
        )}
      </ChartFrame>
      {view === "map" && countries.length > 0 && (
        <>
          {unmapped > 0 && (
            <p className="text-xs text-gray-500">
              {formatPeople(unmapped)} staff have no reported country coordinate
              and are not plotted.
            </p>
          )}
        </>
      )}
    </section>
  );
}
