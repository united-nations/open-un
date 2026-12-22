"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";
import { SHOW_SECRETARIAT_ENTITY_CATEGORIES } from "@/lib/featureFlags";
import { CONTROL_ROW_CLASS } from "@/lib/controlRow";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { secretariatAggregate } from "@/lib/sources/secretariatSrc";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";

import {
  GroupedTreemap,
  type GroupedTreemapLeaf,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toggleFundingSource } from "@/components/FundingSourcePills";
import { ColorKeyDisclosure } from "@/components/ColorKeyDisclosure";
import { KEY_ACTIVE_GROUP_COLOR, keyLabelColor } from "@/lib/colorKey";
import { fundingSources } from "@un-eosg/ui/funding-sources";
import { SecretariatEntitySidebar } from "@/components/SecretariatEntitySidebar";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import { entityShortName, formatBudget } from "@/lib/entities";
import {
  BUDGET_FUNDING_SOURCES,
  type BudgetFundingSource,
} from "@/lib/budgetGroupings";
import { priorityAreaColor } from "@/lib/secretariatGroupings";
import { useYearRanges } from "@/lib/useYearRanges";
import { useTreemapZoomParam } from "@/hooks/useTreemapZoomParam";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import type {
  Entity,
  SecretariatGroup,
  SecretariatOverviewCell,
  SecretariatOverviewData,
  SecretariatOverviewEntity,
} from "@/types";
import { useListOptions } from "@/hooks/useListOptions";
import { searchListItems } from "@/lib/listFilter";
import type { RankedDetailItem } from "@un-eosg/ui/components/ranked-detail-list";
import { signedParts } from "@/lib/signedParts";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

function sumCells(cells: SecretariatOverviewCell[]) {
  return cells.reduce((sum, cell) => sum + cell.amount, 0);
}

const OVERVIEW_LAYOUT = {
  rowOrder: "input",
  orderedBands: true,
  minBandHeight: 28,
  rowGap: 3,
} as const;

/** Sum of the positive tiles of a row: its drawn area. */
function drawnValue(
  row: GroupedTreemapRow<string, SecretariatGroup, OverviewTile, never>,
) {
  // Rows hold leaves directly, or subgroups of leaves when the entity
  // categories are shown.
  const leaves =
    row.leaves ?? (row.subgroups ?? []).flatMap((subgroup) => subgroup.leaves);
  return leaves.reduce(
    (sum, leaf) => sum + (leaf.value > 0 ? leaf.value : 0),
    0,
  );
}

interface OverviewTile {
  id: string;
  entity: SecretariatOverviewEntity;
  placement: string;
  value: number;
  /** The cells of the tile, for its funding-source split. */
  cells: SecretariatOverviewCell[];
}

export function SecretariatOverview() {
  const chartSearch = useChartSearch("entities");
  const listOptions = useListOptions(null, { filter: false });
  const [entityNames, setEntityNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    fetch(`${basePath}/data/entities.json`)
      .then((response) => {
        if (!response.ok) throw new Error("Entity names unavailable");
        return response.json() as Promise<Entity[]>;
      })
      .then((entities) => {
        if (active)
          setEntityNames(
            Object.fromEntries(
              entities
                .filter((entity) => entity.entity_long)
                .map((entity) => [entity.entity, entity.entity_long]),
            ),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const years = useYearRanges().secretariatOverview;
  const year = useGlobalYear();
  const hasYear = years.years.includes(year);
  // ?group= zooms the chart into one priority area.
  const { zoomPath, onZoomPathChange } = useTreemapZoomParam();
  const [data, setData] = useState<SecretariatOverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeFunding, setActiveFunding] = useState<BudgetFundingSource[]>([
    ...BUDGET_FUNDING_SOURCES,
  ]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  // While the funding key is open (or previewed), tiles are colored by
  // funding source instead of by priority area.
  const [byFunding, setByFunding] = useState(false);
  const [keyPanel, setKeyPanel] = useState<HTMLDivElement | null>(null);
  // An entity split across priority areas has one tile per area: outline
  // the tile that was used.
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [pending, setPending] = useDeepLink({
    hashPrefix: "secretariat-entity",
    onNavigateAway: () => setSelectedCode(null),
  });

  useEffect(() => {
    if (!hasYear) return;
    const controller = new AbortController();
    fetch(`${basePath}/data/secretariat-overview-${year}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load ${year} data`);
        return response.json() as Promise<SecretariatOverviewData>;
      })
      .then((overview) => {
        setError(null);
        setData(overview);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        setError(
          reason instanceof Error ? reason.message : "Failed to load data",
        );
      });
    return () => controller.abort();
  }, [year, hasYear]);

  const current = data?.meta.year === year ? data : null;
  // The panel follows the global year; it stays open without figures.
  const openCode = pending ?? selectedCode;
  const selectedEntity = current?.entities.find(
    (entity) => entity.code === openCode,
  );

  const fundingSet = useMemo(() => new Set(activeFunding), [activeFunding]);
  const openEntity = useCallback(
    (entity: SecretariatOverviewEntity) => {
      setPending(null);
      setSelectedCode(entity.code);
      replaceToSidebar("secretariat-entity", entity.code);
    },
    [setPending],
  );

  const signedAmounts = (current?.entities ?? []).flatMap((entity) => {
    const cells = entity.cells.filter((cell) =>
      fundingSet.has(cell.funding_source),
    );
    return entity.split_across_priorities
      ? (current?.meta.priorities ?? []).map((priority) => ({
          group: priority,
          label: entityShortName(entity.code),
          amount: sumCells(
            cells.filter((cell) => cell.priority_area === priority),
          ),
        }))
      : [
          {
            group: entity.primary_priority,
            label: entityShortName(entity.code),
            amount: sumCells(cells),
          },
        ];
  });
  const tiles = useMemo<OverviewTile[]>(() => {
    if (!current) return [];
    const built: OverviewTile[] = [];
    for (const entity of current.entities) {
      const baseCells = entity.cells.filter((cell) =>
        fundingSet.has(cell.funding_source),
      );
      const total = sumCells(baseCells);
      if (!baseCells.length) continue;

      if (entity.split_across_priorities) {
        for (const placement of current.meta.priorities) {
          const value = sumCells(
            baseCells.filter((cell) => cell.priority_area === placement),
          );
          if (value > 0) {
            built.push({
              id: `${entity.code}-${placement}`,
              entity,
              placement,
              value,
              cells: baseCells.filter(
                (cell) => cell.priority_area === placement,
              ),
            });
          }
        }
      } else {
        built.push({
          id: entity.code,
          entity,
          placement: entity.primary_priority,
          value: total,
          cells: baseCells,
        });
      }
    }
    return built;
  }, [current, fundingSet]);

  // By default a tile keeps its priority-area hue; the funding-source split
  // shows only while the funding key is active. Every non-zero source is a
  // segment, signed, so that the tooltip's parts add up to its net total;
  // the tile draws the positive sources only.
  const fundingSplit = useCallback(
    (tile: OverviewTile, color: string) => {
      const segments = signedParts(
        BUDGET_FUNDING_SOURCES.map((source) => ({
          key: source,
          label: fundingSources[source].label,
          value: sumCells(
            tile.cells.filter((cell) => cell.funding_source === source),
          ),
          color: byFunding ? fundingSources[source].color : color,
        })),
      );
      return {
        color: byFunding ? KEY_ACTIVE_GROUP_COLOR : undefined,
        // The label sits on the last drawn (positive) segment.
        textColor: byFunding
          ? keyLabelColor(
              segments.filter((segment) => segment.value > 0).at(-1)?.key,
              ["extrabudgetary"],
            )
          : undefined,
        segments,
      };
    },
    [byFunding],
  );

  const rows = useMemo(() => {
    if (!current) return [];
    const builtRows: GroupedTreemapRow<
      string,
      SecretariatGroup,
      OverviewTile,
      never
    >[] = [];
    const grouped = new Map<string, OverviewTile[]>();
    for (const tile of tiles) {
      const list = grouped.get(tile.placement) ?? [];
      list.push(tile);
      grouped.set(tile.placement, list);
    }
    for (const name of current.meta.priorities) {
      const groupTiles = grouped.get(name) ?? [];
      if (groupTiles.length === 0) continue;
      const sortedTiles = [...groupTiles].sort(
        (a, b) => b.value - a.value || a.id.localeCompare(b.id),
      );
      const color = priorityAreaColor(name);
      const toLeaf = (
        tile: OverviewTile,
      ): GroupedTreemapLeaf<OverviewTile, never> => ({
        key: tile.id,
        label:
          tile.entity.code === "STA"
            ? "Staff Assessment"
            : entityShortName(tile.entity.code),
        fullLabel:
          tile.entity.name || entityNames[tile.entity.code] || undefined,
        listLabel:
          tile.entity.name &&
          tile.entity.name !== entityShortName(tile.entity.code)
            ? `${tile.entity.name} (${entityShortName(tile.entity.code)})`
            : undefined,
        value: tile.value,
        data: tile,
        ...fundingSplit(tile, color),
        onActivate: () => {
          setSelectedTileId(tile.id);
          openEntity(tile.entity);
        },
      });
      const base = {
        key: name,
        label: name,
        color: byFunding ? KEY_ACTIVE_GROUP_COLOR : color,
        data: name,
      };

      const subgroupOrder = (
        Object.keys(current.meta.groups) as SecretariatGroup[]
      ).sort(
        (a, b) => current.meta.groups[a].order - current.meta.groups[b].order,
      );
      if (!SHOW_SECRETARIAT_ENTITY_CATEGORIES) {
        builtRows.push({ ...base, leaves: sortedTiles.map(toLeaf) });
        continue;
      }
      builtRows.push({
        ...base,
        subgroups: subgroupOrder.flatMap((key) => {
          const subgroupTiles = sortedTiles.filter(
            (tile) => tile.entity.group === key,
          );
          return subgroupTiles.length > 0
            ? [
                {
                  key,
                  label: current.meta.groups[key].label,
                  data: key,
                  labelVisibility: "tooltip-only" as const,
                  leaves: subgroupTiles.map(toLeaf),
                },
              ]
            : [];
        }),
      });
    }
    return builtRows;
  }, [current, entityNames, openEntity, tiles, byFunding, fundingSplit]);
  // The chart draws positive tiles only. An entity amount below zero (per
  // priority area for a split entity) is a row of the List view, in the
  // priority area (and entity category) of its tile, and opens the same
  // panel.
  const negativeListItems = useMemo<RankedDetailItem[]>(() => {
    if (!current) return [];
    return current.entities.flatMap((entity) => {
      const cells = entity.cells.filter((cell) =>
        fundingSet.has(cell.funding_source),
      );
      if (!cells.length) return [];
      const placements = entity.split_across_priorities
        ? current.meta.priorities.map((placement) => ({
            id: `${entity.code}-${placement}`,
            placement,
            amount: sumCells(
              cells.filter((cell) => cell.priority_area === placement),
            ),
          }))
        : [
            {
              id: entity.code,
              placement: entity.primary_priority,
              amount: sumCells(cells),
            },
          ];
      const shortName =
        entity.code === "STA"
          ? "Staff Assessment"
          : entityShortName(entity.code);
      const fullName = entity.name || entityNames[entity.code] || undefined;
      return placements
        .filter(({ amount }) => amount < 0)
        .map(({ id, placement, amount }) => {
          const color = byFunding
            ? KEY_ACTIVE_GROUP_COLOR
            : priorityAreaColor(placement);
          return {
            id: `negative:${id}`,
            selected: entity.code === openCode,
            label:
              entity.name && entity.name !== entityShortName(entity.code)
                ? `${entity.name} (${entityShortName(entity.code)})`
                : shortName,
            keywords: fullName ? [fullName, shortName] : [shortName],
            amount,
            value: formatBudget(amount),
            color,
            group: { key: placement, label: placement, color },
            subgroup: SHOW_SECRETARIAT_ENTITY_CATEGORIES
              ? {
                  key: entity.group,
                  label: current.meta.groups[entity.group].label,
                }
              : undefined,
            onOpen: () => {
              setSelectedTileId(id);
              openEntity(entity);
            },
          };
        });
    });
  }, [current, entityNames, fundingSet, byFunding, openEntity, openCode]);
  const selectedTileKey =
    tiles.find(
      (tile) => tile.id === selectedTileId && tile.entity.code === openCode,
    )?.id ?? tiles.find((tile) => tile.entity.code === openCode)?.id;

  const selectedCells = selectedEntity?.cells.filter((cell) =>
    fundingSet.has(cell.funding_source),
  );
  const panel = openCode && (
    <SecretariatEntitySidebar
      key={openCode}
      code={openCode}
      year={year}
      entity={
        hasYear && selectedEntity && selectedCells
          ? {
              ...selectedEntity,
              cells: selectedCells,
              total: sumCells(selectedCells),
            }
          : null
      }
      error={hasYear ? error : null}
      selectionScope={
        activeFunding.length < BUDGET_FUNDING_SOURCES.length
          ? "Treemap expenditure selection · " + year
          : undefined
      }
      activeFundingSources={activeFunding}
      records={
        current?.records.filter((record) => record.code === openCode) ?? []
      }
      source={hasYear ? (current?.meta.source ?? null) : null}
      selectedPriority={null}
      onClose={() => {
        setSelectedCode(null);
        setPending(null);
        clearSidebarHash();
      }}
    />
  );

  if (!hasYear) {
    return (
      <>
        <YearNotice
          year={year}
          years={years.years}
          what="Secretariat expenditure data"
        />
        {panel}
      </>
    );
  }
  if (!current && !error) {
    return (
      <>
        <div className="flex h-[650px] items-center justify-center bg-gray-50 text-sm text-gray-500">
          Loading Secretariat expenditure…
        </div>
        {panel}
      </>
    );
  }
  if (!current) {
    return (
      <>
        <div className="flex h-80 items-center justify-center bg-red-50 text-sm text-red-700">
          {error}
        </div>
        {panel}
      </>
    );
  }

  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={data?.meta.year !== year}
        requestKey={year}
      />
      <GroupedTreemap<string, SecretariatGroup, OverviewTile, never>
        search={chartSearch}
        yearControl={<ChartYearSelector />}
        narrowView="chart"
        listSegments
        // One row: Chart / List as a small icon toggle at the very left,
        // then the funding key. The open key appears below the row.
        listOptions={listOptions}
        viewControlPlacement="start"
        controlsClassName={CONTROL_ROW_CLASS}
        leadingControls={
          <ColorKeyDisclosure
            title="Funding sources"
            label="Color by funding source"
            note="Entities are colored by funding source while this key is open. Close it to color them by priority area again."
            onActiveChange={setByFunding}
            panelTarget={keyPanel}
            items={BUDGET_FUNDING_SOURCES.map((source) => ({
              key: source,
              label: fundingSources[source].label,
              explanation: fundingSources[source].explanation,
              color: fundingSources[source].color,
              selected: activeFunding.includes(source),
              onToggle: () =>
                setActiveFunding((currentSources) =>
                  toggleFundingSource(currentSources, source),
                ),
            }))}
          />
        }
        secondaryControls={<div ref={setKeyPanel} />}
        additionalListItems={searchListItems(
          negativeListItems,
          chartSearch.value,
        )}
        rows={rows
          .map((row) => ({
            ...row,
            value: signedAmounts
              .filter((item) => item.group === row.key)
              .reduce((sum, item) => sum + item.amount, 0),
          }))
          // Largest area first; the small areas share the last strip.
          .sort(
            (a, b) =>
              drawnValue(b) - drawnValue(a) || a.key.localeCompare(b.key),
          )}
        // Group labels sit above the tiles, as on the other treemaps. The
        // small priority areas keep their own labels side by side.
        rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
        layout={OVERVIEW_LAYOUT}
        zoomPath={zoomPath}
        onZoomPathChange={onZoomPathChange}
        selectedId={selectedEntity ? selectedTileKey : null}
        summaries={[
          {
            key: "net",
            label:
              activeFunding.length < BUDGET_FUNDING_SOURCES.length
                ? "Matching expenditure"
                : "Total expenditure",
            value: (
              <SrcAggregate
                partsId={partsId(
                  "secretariat-records",
                  "overview",
                  current?.meta.year,
                  activeFunding.join("+"),
                )}
                from={`secretariat-overview-${current?.meta.year}.json · records[].amount (sum, filters applied)`}
                build={() => {
                  const codes = new Set(
                    signedAmounts.map((item) => item.label),
                  );
                  return secretariatAggregate(
                    `Secretariat expenditure ${current?.meta.year}, as shown`,
                    (current?.records ?? []).filter(
                      (record) =>
                        codes.has(record.code) &&
                        fundingSet.has(record.funding_source),
                    ),
                    signedAmounts.reduce((sum, item) => sum + item.amount, 0),
                    current &&
                      activeFunding.length === BUDGET_FUNDING_SOURCES.length
                      ? {
                          value: current.meta.total,
                          from: `secretariat-overview-${current.meta.year}.json · meta.total`,
                        }
                      : undefined,
                  );
                }}
              >
                {formatBudget(
                  signedAmounts.reduce((sum, item) => sum + item.amount, 0),
                )}
              </SrcAggregate>
            ),
          },
        ]}
        totalLabel="Total expenditure"
        showLeafValues
        plotClassName={BIG_CHART_HEIGHT_CLASS}
        formatValue={formatBudget}
        formatAccessibleValue={formatBudget}
        emptyContent={
          <div className="flex h-full items-center justify-center text-sm text-gray-500">
            No entities match the active filters.
          </div>
        }
      />

      {panel}
    </div>
  );
}
