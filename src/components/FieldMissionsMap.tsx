"use client";
import { viewOptionIcons } from "@/components/viewOptionIcons";
import { MapBoundaryDisclaimer } from "@/components/MapBoundaryDisclaimer";
import { missionLocationLabel } from "@/lib/missionLocations";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";

import { useEffect, useMemo, useState } from "react";
import { useNarrowDefault } from "@/hooks/useNarrowDefault";
import { DotDensityMap } from "@undp/data-viz/DotDensityMap";
import { SecretariatGroupBar } from "@/components/SecretariatStackedBar";
import { DetailDrawer } from "@/components/DetailDrawer";
import { PanelTitleRow } from "@/components/PanelTitleRow";
import { SidebarControls } from "@/components/SidebarControls";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { RankedDetailList } from "@/components/RankedDetailList";
import { MapInteraction } from "@/components/MapInteraction";
import {
  clearSidebarHash,
  navigateToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import { useViewportMapHeight } from "@/hooks/useViewportMapHeight";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { loadStaticData, loadYearData } from "@/lib/data";
import { entityShortName, formatBudget } from "@/lib/entities";
import {
  isJulyJuneRecord,
  locationPeriodSentence,
  peacekeepingPeriod,
} from "@/lib/secretariatAmountBasis";
import { useYearRanges } from "@/lib/useYearRanges";
import {
  buildFieldMissionModel,
  type MappedMissionGroup,
} from "@/lib/fieldMissions";
import type {
  SecretariatEntitiesData,
  SecretariatGroup,
  SecretariatMissionLocation,
  SecretariatOverviewData,
} from "@/types";
import { useListOptions } from "@/hooks/useListOptions";
import { useChartSearch } from "@/hooks/useChartSearch";
import { useMapSearch } from "@/components/MapSearch";

type MappedGroup = MappedMissionGroup;
const DEFAULT_MISSION_KINDS: readonly MappedGroup[] = ["spm", "pko"];

interface MissionPoint {
  lat: number;
  long: number;
  radius: number;
  color: MappedGroup;
  label: string;
  data: {
    location: SecretariatMissionLocation;
    amount: number;
    group: MappedGroup;
  };
}

interface FieldMissionModel {
  totals: Record<SecretariatGroup, number>;
  points: MissionPoint[];
  groups: SecretariatOverviewData["meta"]["groups"];
  connectors: ReturnType<typeof buildFieldMissionModel>["connectors"];
}

const MAX_MISSION_RADIUS_PX = 28;
const UNDP_MIN_RADIUS_PX = 0.25;
const DOLLARS_PER_RADIUS_PIXEL_SQUARED = 1_500_000;
const CONNECTOR_FILL = "#d1d5db";
const CONNECTOR_STROKE = "#6b7280";

/**
 * DotDensityMap maps `radius` through a square-root scale with a hard-coded
 * range of [0.25, maxRadius]. Feed it the inverse of that scale so its final
 * SVG radius is exactly sqrt(amount / a fixed dollar scale). The signed value
 * also cancels the library's minimum-radius floor for the smallest missions.
 * Because the dollar scale is fixed, area stays proportional both within a
 * year and when the year changes.
 */
function proportionalAreaRadiusInput(amount: number) {
  const renderedRadius = Math.sqrt(amount / DOLLARS_PER_RADIUS_PIXEL_SQUARED);
  const scalePosition =
    (renderedRadius - UNDP_MIN_RADIUS_PX) /
    (MAX_MISSION_RADIUS_PX - UNDP_MIN_RADIUS_PX);
  return Math.sign(scalePosition) * scalePosition ** 2;
}

export function FieldMissionsMap({
  kinds = DEFAULT_MISSION_KINDS,
}: {
  kinds?: readonly MappedGroup[];
}) {
  // The header find field filters the List view; no second field there.
  const listOptions = useListOptions(null, { filter: false });
  const chartSearch = useChartSearch("missions");
  const mapHeight = useViewportMapHeight(520);
  const years = useYearRanges().secretariatOverview;
  const globalYear = useGlobalYear();
  const [showList, setShowList] = useState(false);
  useNarrowDefault(() => setShowList(true));
  const [selectedMission, setMissionLink] = useDeepLink({
    hashPrefix: "field-mission",
  });
  // The map and its panel show the global year; the hash names only the mission.
  const year = globalYear;
  const hasYear = years.years.includes(year);
  const closeMission = () => {
    setMissionLink(null);
    clearSidebarHash();
  };
  const [entitiesData, setEntitiesData] =
    useState<SecretariatEntitiesData | null>(null);
  const [overview, setOverview] = useState<SecretariatOverviewData | null>(
    null,
  );
  const hasSelectedYear = overview?.meta.year === year;
  const openMission = (code: string) => {
    if (hasSelectedYear) navigateToSidebar("field-mission", code);
  };
  // Years in which the open mission is on the map, for the panel's year
  // control and for its notice when the selected year does not have it.
  const [missionYears, setMissionYears] = useState<{
    code: string;
    years: number[];
  } | null>(null);
  const [missionYearsError, setMissionYearsError] = useState<string | null>(
    null,
  );
  const [locationsError, setLocationsError] = useState<string | null>(null);
  const [overviewFailure, setOverviewFailure] = useState<number | null>(null);
  const overviewError =
    overviewFailure === year
      ? `Failed to load ${year} mission expenditure.`
      : null;

  useEffect(() => {
    let active = true;
    loadStaticData<SecretariatEntitiesData>("secretariat-entities.json")
      .then((data) => {
        if (active) setEntitiesData(data);
      })
      .catch(() => {
        if (active) setLocationsError("Failed to load mission locations.");
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hasYear) return;
    let active = true;
    loadYearData<SecretariatOverviewData>("secretariat-overview", year)
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch(() => {
        if (active) setOverviewFailure(year);
      });
    return () => {
      active = false;
    };
  }, [year, hasYear]);

  useEffect(() => {
    if (!selectedMission || !entitiesData) return;
    let active = true;
    Promise.all(
      years.years.map((item) =>
        loadYearData<SecretariatOverviewData>("secretariat-overview", item),
      ),
    ).then(
      (files) => {
        if (!active) return;
        setMissionYearsError(null);
        setMissionYears({
          code: selectedMission,
          years: files
            .filter((file) =>
              buildFieldMissionModel(
                file,
                entitiesData,
                kinds,
              ).locatedMissions.some(
                (mission) => mission.location.code === selectedMission,
              ),
            )
            .map((file) => file.meta.year),
        });
      },
      () => {
        if (active)
          setMissionYearsError("Failed to load the years of this mission.");
      },
    );
    return () => {
      active = false;
    };
  }, [selectedMission, entitiesData, kinds, years.years]);
  const selectedMissionYears =
    missionYears?.code === selectedMission ? missionYears.years : null;

  const current = overview;
  const model = useMemo<FieldMissionModel | null>(() => {
    if (!current || !entitiesData) return null;

    const financial = buildFieldMissionModel(current, entitiesData, kinds);
    const points = financial.locatedMissions.map(
      ({ location, amount, group }) => ({
        lat: location.lat,
        long: location.long,
        radius: proportionalAreaRadiusInput(amount),
        color: group,
        label: location.code,
        data: { location, amount, group },
      }),
    );

    return { ...financial, points };
  }, [current, entitiesData, kinds]);
  // One find field for the map and the list, as on the other maps: the map
  // highlights the matching missions, the list shows them only. It matches
  // the code, the short name, the location and the mission type.
  const search = useMapSearch(
    model?.points ?? [],
    (point) => [
      point.label,
      entityShortName(point.label),
      point.data.location.name,
      model?.groups[point.data.group].label,
    ],
    "missions",
    chartSearch,
    { filters: showList },
  );
  const matchingCodes = search.matches
    ? new Set(search.matches.map((point) => point.label))
    : null;

  const selectedPoint =
    hasSelectedYear && model
      ? model.points.find((point) => point.label === selectedMission)
      : undefined;
  // The records of a map location say what its amount measures and, for
  // peacekeeping, the July–June period.
  const locationRecords = (code: string) =>
    current && entitiesData
      ? current.records.filter(
          (record) =>
            (entitiesData.aliases[record.code] ?? record.code) === code,
        )
      : [];
  const hasPeacekeeping = !!model?.points.some((point) =>
    locationRecords(point.label).some(isJulyJuneRecord),
  );
  const selectedLocation = entitiesData?.locations.find(
    (location) => location.code === selectedMission,
  );
  const missionBody = (code: string) => {
    if (!hasYear)
      return (
        <YearNotice
          year={year}
          years={years.years}
          what="Field mission expenditure data"
        />
      );
    if (selectedPoint && overview && model) {
      // The period follows each record's financial year: July–June for
      // peacekeeping budget rows, calendar year for the rest (UNTSO and
      // UNMOGIP are calendar-year regular budget).
      const selectedRecords = locationRecords(selectedPoint.label);
      const periodSentence =
        selectedPoint.data.group === "pko" ||
        selectedRecords.some(isJulyJuneRecord)
          ? locationPeriodSentence(overview.meta.year, selectedRecords)
          : null;
      return (
        <>
          <p className="mt-2 text-sm text-gray-600">
            {model.groups[selectedPoint.data.group].label}
          </p>
          <p className="mt-2 text-sm">
            {missionLocationLabel(selectedPoint.data.location)}
          </p>
          <dl className="mt-4">
            <dt>Expenditure in {overview.meta.year}</dt>
            <dd className="text-xl font-bold tabular-nums">
              {formatBudget(selectedPoint.data.amount)}
            </dd>
          </dl>
          {periodSentence && (
            <p className="mt-2 text-sm text-gray-600">{periodSentence}</p>
          )}
        </>
      );
    }
    const error = missionYearsError ?? locationsError ?? overviewError;
    if (error) return <p className="text-sm text-red-700">{error}</p>;
    if (!model || !hasSelectedYear || !selectedMissionYears)
      return (
        <p role="status" className="text-sm text-gray-600">
          Loading mission details…
        </p>
      );
    if (selectedMissionYears.length === 0)
      return (
        <p role="status" className="text-sm text-gray-600">
          No expenditure is shown for {entityShortName(code)} in any year.
        </p>
      );
    return (
      <YearNotice
        year={year}
        years={selectedMissionYears}
        what={`Expenditure of ${entityShortName(code)}`}
      />
    );
  };
  const missionPanel = selectedMission && (
    <DetailDrawer
      titleId="field-mission-title"
      onClose={closeMission}
      className="overflow-y-auto sm:w-[32rem]"
    >
      <div className="p-6">
        <PanelTitleRow
          titleId="field-mission-title"
          className="text-xl font-bold"
          title={
            selectedLocation
              ? `${entityShortName(selectedMission)} · ${selectedLocation.name}`
              : entityShortName(selectedMission)
          }
          controls={
            <>
              <PanelYearSelector years={selectedMissionYears ?? years.years} />
              <SidebarControls
                onClose={closeMission}
                closeLabel="Close mission details"
                shareHash={`field-mission=${encodeURIComponent(selectedMission)}`}
              />
            </>
          }
        />
        <div className="mt-2">{missionBody(selectedMission)}</div>
      </div>
    </DetailDrawer>
  );

  if (!hasYear) {
    return (
      <>
        <YearNotice
          year={year}
          years={years.years}
          what="Field mission expenditure data"
        />
        {missionPanel}
      </>
    );
  }
  if (!model || !entitiesData) {
    return (
      <>
        <div className="flex h-[36rem] items-center justify-center bg-gray-50 text-gray-500">
          {locationsError ?? overviewError ?? "Loading field mission data…"}
        </div>
        {missionPanel}
      </>
    );
  }

  const showComposition = kinds.includes("spm") && kinds.includes("pko");
  const kindColors = kinds.map((group) => model.groups[group].color);

  return (
    <div className="relative w-full">
      <DelayedChartLoading pending={!hasSelectedYear} requestKey={year} />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SegmentedControl
          label="Field mission view"
          iconOnly
          options={[
            { value: "map", label: "Map", icon: viewOptionIcons.map },
            { value: "list", label: "List", icon: viewOptionIcons.list },
          ]}
          value={showList ? "list" : "map"}
          onValueChange={(value) => setShowList(value === "list")}
        />
        <ChartYearSelector />
        {search.field}
      </div>

      {showComposition && (
        <SecretariatGroupBar groups={model.groups} amounts={model.totals} />
      )}

      {showComposition && (
        // Phones: no funnel lines; at that width they read as stray strokes.
        <div className="relative h-14 max-sm:h-3" aria-hidden="true">
          <svg
            viewBox="0 0 100 56"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full max-sm:hidden"
          >
            {model.connectors.map((connector) => (
              <g key={connector.group}>
                <polygon
                  points={`${connector.start},0 ${connector.end},0 ${connector.expandedEnd},56 ${connector.expandedStart},56`}
                  fill={CONNECTOR_FILL}
                  fillOpacity="0.3"
                />
                <line
                  x1={connector.start}
                  y1="0"
                  x2={connector.expandedStart}
                  y2="56"
                  stroke={CONNECTOR_STROKE}
                  strokeOpacity="0.55"
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1={connector.end}
                  y1="0"
                  x2={connector.expandedEnd}
                  y2="56"
                  stroke={CONNECTOR_STROKE}
                  strokeOpacity="0.55"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </svg>
        </div>
      )}

      {showList ? (
        <RankedDetailList
          {...listOptions}
          label="Field mission expenditure"
          empty={
            <p className="text-sm text-gray-500">
              {search.matches
                ? "No missions match the search."
                : "No missions match the selected filters."}
            </p>
          }
          rankAmong={model.points.map((point) => ({
            id: point.label,
            amount: point.data.amount,
          }))}
          items={model.points
            .filter((point) => !matchingCodes || matchingCodes.has(point.label))
            .map((point) => ({
              id: point.label,
              selected: point.label === selectedMission,
              label: point.data.location.name,
              description: entityShortName(point.label),
              amount: point.data.amount,
              value: formatBudget(point.data.amount),
              group: {
                key: point.data.group,
                label: model.groups[point.data.group].label,
                color: model.groups[point.data.group].color,
              },
              color: model.groups[point.data.group].color,
              onOpen: () => openMission(point.label),
            }))}
        />
      ) : (
        <MapInteraction subject="mission">
          <div
            className="relative border border-gray-200 bg-white"
            data-focus-map=""
          >
            <MapBoundaryDisclaimer />
            <div
              className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-sm border border-gray-200 bg-white/95 px-3 py-2 text-xs text-gray-700 shadow-sm max-sm:static max-sm:m-2 max-sm:w-fit max-sm:shadow-none"
              aria-label="Mission type legend"
            >
              {kinds.map((group) => (
                <span key={group} className="flex items-center gap-1.5">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: model.groups[group].color }}
                    aria-hidden="true"
                  />
                  {model.groups[group].label}
                </span>
              ))}
            </div>
            <DotDensityMap
              data={model.points}
              colorDomain={[...kinds]}
              colors={kindColors}
              radius={MAX_MISSION_RADIUS_PX}
              maxRadiusValue={1}
              mapProjection="equalEarth"
              scale={1.15}
              centerPoint={[0, 6]}
              zoomInteraction="button"
              mapBorderWidth={0.5}
              mapBorderColor="#d1d5db"
              mapNoDataColor="#f3f4f6"
              height={mapHeight}
              padding="0px"
              showAntarctica={false}
              isWorldMap
              showColorScale={false}
              showLabels={false}
              highlightedDataPoints={
                selectedMission ? [selectedMission] : search.highlighted
              }
              dimmedOpacity={selectedMission ? undefined : search.dimmedOpacity}
              footNote=""
              ariaLabel={
                kinds.includes("spm") && kinds.includes("pko")
                  ? `Map of special political mission and peacekeeping operation expenditure in ${year}`
                  : kinds.includes("pko")
                    ? `Map of peacekeeping operation expenditure in ${year}`
                    : `Map of special political mission expenditure in ${year}`
              }
              onSeriesMouseClick={(point: MissionPoint | undefined) => {
                if (point) openMission(point.label);
              }}
              tooltip={(point: MissionPoint) => (
                <FinancialTooltip
                  title={`${entityShortName(point.data.location.code)} · ${point.data.location.name}`}
                  actionHint="Select to explore details"
                  parents={[{ label: model.groups[point.data.group].label }]}
                  context={missionLocationLabel(point.data.location)}
                  total={{
                    label: "Expenditure",
                    value: formatBudget(point.data.amount),
                  }}
                />
              )}
              styles={{
                tooltip: {
                  backgroundColor: "white",
                  border: "1px solid #e2e8f0",
                  borderRadius: "6px",
                  padding: "8px 12px",
                  boxShadow:
                    "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)",
                },
              }}
            />
          </div>
        </MapInteraction>
      )}

      {missionPanel}

      <div className="mt-3 text-xs leading-relaxed text-gray-500">
        <p className="mb-2 max-w-2xl">
          Groups cover all Secretariat expenditure. The map shows positive
          expenditure for mission entities with geographic locations.
          {hasPeacekeeping &&
            ` Peacekeeping budget amounts cover ${peacekeepingPeriod(year, [])}.`}{" "}
          Support offices and bodies without a geographic location are outside
          this map.
        </p>
        <div className="max-w-2xl space-y-2" data-map-notes>
          <p>{entitiesData.map_notes.placement}</p>
        </div>
      </div>
    </div>
  );
}
