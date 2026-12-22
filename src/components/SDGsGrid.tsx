"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";

import { PanelNotFound } from "@/components/PanelNotFound";
import { viewOptionIcons } from "@/components/viewOptionIcons";
import { isNarrowScreen } from "@/hooks/useNarrowDefault";
import { BIG_CHART_HEIGHT_CLASS } from "@/components/charts/treemapSizing";
import { TreemapLabel } from "@/components/charts/TreemapLabel";
import styles from "./SDGsGrid.module.css";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebAggregate, cebFrom } from "@/lib/sources/cebSrc";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import {
  MagnifiedTile,
  TileCueMark,
  TreemapTileInteractionCue,
  activateTreemapTileOnKeyDown,
  estimateWrappedLines,
  tileCueInSpace,
  treemapTileFillInteractionClassName,
  treemapTileInteractionClassName,
  treemapTileLayoutTransitionClassName,
  treemapTileBaseBorderClassName,
  type MagnifiedLeaf,
  type TileCue,
} from "@un-eosg/ui/components/treemap-tile-interaction";
import { foldForFilter } from "@un-eosg/ui/components/ranked-detail-list";
import { useChartSearch } from "@/hooks/useChartSearch";
import { useMapSearch } from "@/components/MapSearch";
import { squarifyDense } from "@/lib/treemapLayout";

import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import SDGModal from "./SDGModal";
import { RankedDetailList } from "@/components/RankedDetailList";
import { YearNotice } from "@/components/YearNotice";
import {
  useDeepLink,
  replaceToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import {
  OrganizationHierarchySelect,
  organizationHierarchyGroups,
} from "@/components/OrganizationHierarchySelect";
import { loadStaticData } from "@/lib/data";
import type { Entity } from "@/types";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { formatBudget } from "@/lib/entities";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import {
  SDG,
  SDGExpensesData,
  getSDGKey,
  getSDGLabel,
  getSDGColor,
  getSDGDetail,
  getSDGNumber,
  sdgGroupTotal,
} from "@/lib/sdgs";
import { useListOptions } from "@/hooks/useListOptions";

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface TreemapItem {
  value: number;
  name: string;
}

// Match the shared treemap's group gutter: 0.4% of plot height.
// Convert horizontal gaps by the aspect ratio to keep both axes equal in pixels.
const SDG_GAP = 0.4;
const SDG_LABEL_INSET = 1;
const SDG_TRANSITION_MS = 1400;
const ITEMS_PER_ROW = 6;
/** Text of the "opens details" cue, as on the shared treemap tiles. */
const SEE_DETAILS = "See details";
/** Call to action in the larger copy of a small tile, as on GroupedTreemap. */
const MAGNIFIED_OPEN = "Click to see details";
/** Container width of the `@4xl` heading (larger text beside the number). */
const WIDE_HEADING_MIN_WIDTH = 896;

/**
 * Estimated height in px of the goal heading at the top of a tile (number,
 * title and amount; the amount keeps its line in the overview, where it is
 * transparent). Infinity when a word of the title does not fit the width.
 * - "chart": 8px padding, the number beside a 12px title (15px lines).
 * - "grid": 6px padding, the number above the 12px title.
 * - "grid-wide": 16px padding, a larger number beside a 14px title.
 */
function goalHeadingHeight(
  title: string,
  width: number,
  layout: "chart" | "grid" | "grid-wide",
): number {
  const amountLine = 2 + 20;
  if (layout === "chart") {
    const lines = estimateWrappedLines(title, width - 16 - 32);
    return 1 + 16 + 2 + lines * 15 + amountLine;
  }
  if (layout === "grid") {
    const lines = estimateWrappedLines(title, width - 12);
    return 12 + 20 + 2 + 2 + lines * 15 + amountLine;
  }
  // 14px text is about 8/6.8 as wide as the 12px text of the estimate.
  const lines = estimateWrappedLines(title, ((width - 32 - 44) * 6.8) / 8);
  return 32 + Math.max(30, 2 + lines * 17.5 + amountLine);
}

/**
 * The "opens details" cue of a goal tile, centred in the space below its
 * heading (as `tileCueInSpace`). Null when the heading is cut off or no
 * cue fits: the tile then opens a larger copy of itself under the pointer,
 * as small tiles of the other treemaps do.
 */
function goalCue(
  title: string,
  rect: { width: number; height: number },
  layout: "chart" | "grid" | "grid-wide",
  cueLabel: string | null,
): TileCue | null {
  if (rect.width < 64 || rect.height < 48) return null;
  const heading = goalHeadingHeight(title, rect.width, layout);
  if (!(heading <= rect.height)) return null;
  return tileCueInSpace(
    rect.width,
    { top: heading, height: rect.height - heading },
    cueLabel,
  );
}

// Grid layout: equal squares with room for names on phones.
// Positions are percentages of the container, so cellHeight must be scaled by
// the container's width/height for the tiles to paint as squares.
function gridLayout(
  items: TreemapItem[],
  containerAspect: number,
  perRow = ITEMS_PER_ROW,
  stackLabels = false,
): (Rect & { data: TreemapItem })[] {
  if (items.length === 0 || !(containerAspect > 0)) return [];
  const columnGap = SDG_GAP / containerAspect;
  const numRows = Math.ceil(items.length / perRow);
  const cols = Math.min(perRow, items.length);
  const totalColGaps = (cols - 1) * columnGap;
  const totalRowGaps = (numRows - 1) * SDG_GAP;

  let cellWidth = (100 - (perRow - 1) * columnGap) / perRow;
  let cellHeight = cellWidth * containerAspect * (stackLabels ? 1.25 : 1);
  const unscaledHeight = numRows * cellHeight + totalRowGaps;
  if (unscaledHeight > 100) {
    cellHeight = (100 - totalRowGaps) / numRows;
    if (!stackLabels) cellWidth = cellHeight / containerAspect;
  }

  const gridWidth = cols * cellWidth + totalColGaps;
  const xOffset = (100 - gridWidth) / 2;

  return items.map((item, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    return {
      x: xOffset + col * (cellWidth + columnGap),
      y: row * (cellHeight + SDG_GAP),
      width: cellWidth,
      height: cellHeight,
      data: item,
    };
  });
}

// Treemap layout: sizes proportional to value
function treemapLayout(
  items: TreemapItem[],
  containerAspect: number,
  height = 100,
): (Rect & { data: TreemapItem })[] {
  if (items.length === 0 || !(containerAspect > 0)) return [];
  const columnGap = SDG_GAP / containerAspect;
  const totalValue = items.reduce((sum, item) => sum + item.value, 0);
  if (totalValue === 0) return gridLayout(items, containerAspect);

  const rows: TreemapItem[][] = [];
  for (let i = 0; i < items.length; i += ITEMS_PER_ROW) {
    rows.push(items.slice(i, i + ITEMS_PER_ROW));
  }
  const rowTotals = rows.map((row) =>
    row.reduce((sum, item) => sum + item.value, 0),
  );
  const grandTotal = rowTotals.reduce((sum, t) => sum + t, 0);
  const totalRowGaps = (rows.length - 1) * SDG_GAP;
  const availableHeight = height - totalRowGaps;

  const results: (Rect & { data: TreemapItem })[] = [];
  let currentY = 0;

  rows.forEach((row, rowIndex) => {
    const rowTotal = rowTotals[rowIndex];
    const rowHeight = (rowTotal / grandTotal) * availableHeight;
    const totalItemGaps = (row.length - 1) * columnGap;
    const availableWidth = 100 - totalItemGaps;
    let currentX = 0;

    row.forEach((item) => {
      const itemWidth = (item.value / rowTotal) * availableWidth;
      results.push({
        x: currentX,
        y: currentY,
        width: itemWidth,
        height: rowHeight,
        data: item,
      });
      currentX += itemWidth + columnGap;
    });
    currentY += rowHeight + SDG_GAP;
  });
  return results;
}

/**
 * The find field matches a goal (not one of its organizations) by its
 * number or by its name. A number query ("1", "SDG 1", "Goal 1") matches
 * that goal only, not goals 10 to 17; other text is found in "SDG n name".
 * `query` is folded (`foldForFilter`).
 */
function goalMatchesQuery(sdgNumber: number, query: string): boolean {
  if (!query) return false;
  const number = /^(?:sdg|goal)?\s*(\d+)$/.exec(query);
  if (number) return sdgNumber > 0 && Number(number[1]) === sdgNumber;
  return foldForFilter(
    sdgNumber > 0
      ? `SDG ${sdgNumber} ${getSDGLabel(sdgNumber)}`
      : getSDGLabel(sdgNumber),
  ).includes(query);
}

export default function SDGsGrid({
  treemapOnly = false,
}: {
  treemapOnly?: boolean;
}) {
  // The header find field filters the List view; no second field there.
  const listOptions = useListOptions(null, { filter: false });
  const chartSearch = useChartSearch("goals and organizations");
  const yearRanges = useYearRanges();
  const SDG_YEARS = yearRanges.sdgExpenses.years;

  const [sdgs, setSdgs] = useState<SDG[]>([]);
  const [selectedSDG, setSelectedSDG] = useState<SDG | null>(null);
  const [view, setView] = useState(treemapOnly ? "spending" : "goals");
  const showList = view === "list";
  const showSpending = view === "spending";
  const [hasScrollRevealed, setHasScrollRevealed] = useState<boolean>(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const containerAspect =
    containerSize.height > 0 ? containerSize.width / containerSize.height : 0;
  const [expensesData, setExpensesData] = useState<SDGExpensesData | null>(
    null,
  );
  // "all", "group:<system grouping>" or one organization.
  const [organization, setOrganization] = useState("all");
  const [entityMetadata, setEntityMetadata] = useState<Entity[] | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  if (loadError) throw loadError;
  const [loadedYear, setLoadedYear] = useState<number | null>(null);
  // The larger copy of a small goal tile under the pointer or focus.
  const [magnified, setMagnified] = useState<MagnifiedLeaf | null>(null);
  const lastPointerType = useRef<string | null>(null);
  const descriptionPrefix = useId();
  const selectedYear = useGlobalYear();
  const hasYearData = SDG_YEARS.includes(selectedYear);

  // Derive the immediate phase; only the delayed transition needs state.
  const [settledSpending, setSettledSpending] = useState(treemapOnly);
  const showEntities = showSpending || settledSpending;
  useEffect(() => {
    const timer = setTimeout(
      () => setSettledSpending(showSpending),
      showSpending ? 800 : SDG_TRANSITION_MS,
    );
    return () => clearTimeout(timer);
  }, [showSpending]);

  // Scroll-triggered reveal: transition when grid top reaches 40% from viewport top
  useEffect(() => {
    // Phones keep the overview of the 17 goals: the treemap is too small.
    if (treemapOnly || hasScrollRevealed || isNarrowScreen()) return;
    let ticking = false;
    const handleScroll = () => {
      if (ticking || !gridRef.current) return;
      ticking = true;
      requestAnimationFrame(() => {
        if (
          gridRef.current &&
          gridRef.current.getBoundingClientRect().top < window.innerHeight * 0.4
        ) {
          setHasScrollRevealed(true);
          setView((current) => (current === "goals" ? "spending" : current));
        }
        ticking = false;
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [hasScrollRevealed, treemapOnly]);

  const parseSDGNumber = useCallback((link: string) => {
    if (!link.trim()) return null;
    const num = getSDGNumber(link);
    return Number.isInteger(num) && num >= -1 && num <= 17 ? num : null;
  }, []);

  // The link as written, to say when it names no goal.
  const [goalLink, setGoalLink] = useDeepLink({ hashPrefix: "sdg" });
  const [pendingDeepLink, setPendingDeepLink] = useDeepLink<number | null>({
    hashPrefix: "sdg",
    transform: parseSDGNumber,
    onNavigateAway: () => setSelectedSDG(null),
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (pendingDeepLink !== null && sdgs.length > 0) {
        const sdg = getSDGDetail(pendingDeepLink, sdgs);
        if (sdg) setSelectedSDG(sdg);
        setPendingDeepLink(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingDeepLink, sdgs, setPendingDeepLink]);

  useEffect(() => {
    loadStaticData<SDG[]>("sdgs.json").then(setSdgs, (error: unknown) =>
      setLoadError(
        new Error("Goals data could not be loaded", { cause: error }),
      ),
    );
  }, []);

  useEffect(() => {
    if (!hasYearData) return;
    let cancelled = false;
    loadStaticData<SDGExpensesData>(`sdg-expenses-${selectedYear}.json`).then(
      (data) => {
        if (cancelled) return;
        setExpensesData(data);
        setLoadedYear(selectedYear);
      },
      (error: unknown) => {
        if (!cancelled)
          setLoadError(
            new Error(`Goals data for ${selectedYear} could not be loaded`, {
              cause: error,
            }),
          );
      },
    );
    return () => {
      cancelled = true;
    };
  }, [hasYearData, selectedYear]);

  useEffect(() => {
    let active = true;
    loadStaticData<Entity[]>("entities.json").then(
      (entities) => {
        if (active) setEntityMetadata(entities);
      },
      (error: unknown) => {
        if (active)
          setLoadError(
            new Error("Organization data could not be loaded", {
              cause: error,
            }),
          );
      },
    );
    return () => {
      active = false;
    };
  }, []);

  // The organizations of the year, grouped as on the other UN System pages.
  const organizationGroups =
    expensesData && entityMetadata
      ? organizationHierarchyGroups(
          Object.values(expensesData).flatMap((goal) =>
            Object.keys(goal?.entities ?? {}),
          ),
          entityMetadata,
        )
      : [];
  const filterGroup = organizationGroups.find(
    (group) => group.id === organization,
  );
  const filtering = organization !== "all";
  const inFilter = (entity: string) =>
    !filtering ||
    entity === organization ||
    Boolean(filterGroup?.children.includes(entity));

  const filterEntities = (entities: {
    [entity: string]: number;
  }): { [entity: string]: number } =>
    filtering
      ? Object.fromEntries(
          Object.entries(entities).filter(([entity]) => inFilter(entity)),
        )
      : entities;

  // Each goal; with an organization filter, only its expenditure.
  const filteredSDGData: {
    sdgNumber: number;
    total: number;
    entities: { [entity: string]: number };
  }[] = [];
  if (expensesData) {
    for (const i of [...Array.from({ length: 17 }, (_, n) => n + 1), 0, -1]) {
      const data = expensesData[getSDGKey(i)];
      // A group without source observations is unavailable, not 0.
      if (!data || sdgGroupTotal(data) === null) continue;
      if (!filtering) {
        filteredSDGData.push({
          sdgNumber: i,
          total: data.total,
          entities: data.entities,
        });
      } else {
        const filteredEntities = filterEntities(data.entities);
        const filteredTotal = Object.values(filteredEntities).reduce(
          (sum, val) => sum + val,
          0,
        );
        if (Object.keys(filteredEntities).length > 0) {
          filteredSDGData.push({
            sdgNumber: i,
            total: filteredTotal,
            entities: filteredEntities,
          });
        }
      }
    }
  }

  const sdgTotal = filteredSDGData.reduce((sum, item) => sum + item.total, 0);
  const sdgDataYear = loadedYear ?? selectedYear;
  const sdgTotalValue = (
    <SrcAggregate
      partsId={partsId("ceb-sdgs", "total", sdgDataYear, organization)}
      from={cebFrom("sdg-expenses", sdgDataYear, "[goal].total (sum)")}
      build={() =>
        cebAggregate(
          "sdg-expenses",
          sdgDataYear,
          `Expenditure ${sdgDataYear} by goal${filtering ? ` (organizations: ${organization})` : ""}`,
          sdgTotal,
          filteredSDGData.map((item) => [
            getSDGKey(item.sdgNumber),
            item.total,
            `[${JSON.stringify(getSDGKey(item.sdgNumber))}].${filtering ? `entities (filtered: ${organization}, sum)` : "total"}`,
          ]),
        )
      }
    >
      {formatBudget(sdgTotal)}
    </SrcAggregate>
  );

  // Both totals include Non-SDG and Not specified; only the money view draws them.
  const visibleSDGData = filteredSDGData.filter(
    (row) => showSpending || showList || row.sdgNumber > 0,
  );
  // The find field matches the goals by number and name, and the goals of
  // the organizations it matches. The goal and each organization are tested
  // one by one, so a kept goal always has a marked goal or organization
  // tile. The chart draws the organizations with positive amounts; the list
  // keeps the goals of all organizations with an amount. It counts the
  // goals of the current view.
  const goalOrganizations = (row: (typeof visibleSDGData)[number]) =>
    Object.keys(row.entities).filter((entity) =>
      showList
        ? (row.entities[entity] ?? 0) !== 0
        : (row.entities[entity] ?? 0) > 0,
    );
  const search = useMapSearch(
    visibleSDGData.map((row) => ({ label: String(row.sdgNumber), row })),
    ({ row }) => [getSDGLabel(row.sdgNumber), ...goalOrganizations(row)],
    "goals and organizations",
    chartSearch,
    {
      filters: showList,
      matches: ({ row }, folded) =>
        goalMatchesQuery(row.sdgNumber, folded) ||
        goalOrganizations(row).some((entity) =>
          foldForFilter(entity).includes(folded),
        ),
    },
  );
  const query = foldForFilter(chartSearch.value);
  const matchingGoals = search.matches
    ? new Set(search.matches.map((item) => item.row.sdgNumber))
    : null;
  /** The goal itself matches (not only one of its organizations). */
  const goalMatches = (sdgNumber: number) => goalMatchesQuery(sdgNumber, query);

  const items: TreemapItem[] = filteredSDGData
    .filter((d) => d.total > 0)
    .map((d) => ({
      name: d.sdgNumber.toString(),
      value: d.total,
    }));

  useLayoutEffect(() => {
    const element = gridRef.current;
    if (!element) return;
    const update = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width > 0 && height > 0)
        setContainerSize((current) =>
          current.width === width && current.height === height
            ? current
            : { width, height },
        );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [visibleSDGData.length, showList, hasYearData]);

  const allocatedItems = items.filter((item) => Number(item.name) > 0);
  const remainderItems = items.filter((item) => Number(item.name) <= 0);
  const gridRects = gridLayout(
    allocatedItems,
    containerAspect,
    containerSize.width < 592 ? 3 : ITEMS_PER_ROW,
    containerSize.width < 896,
  );
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const gapCount =
    Math.max(0, remainderItems.length - 1) +
    (allocatedItems.length && remainderItems.length ? 1 : 0);
  const availableHeight = 100 - gapCount * SDG_GAP;
  const allocatedHeight = total
    ? (availableHeight *
        allocatedItems.reduce((sum, item) => sum + item.value, 0)) /
      total
    : 0;
  const treemapRects = treemapLayout(
    allocatedItems,
    containerAspect,
    allocatedHeight,
  );
  let nextY =
    allocatedHeight +
    (allocatedItems.length && remainderItems.length ? SDG_GAP : 0);
  for (const item of remainderItems) {
    const height = (availableHeight * item.value) / total;
    treemapRects.push({ x: 0, y: nextY, width: 100, height, data: item });
    nextY += height + SDG_GAP;
  }
  const rects = showSpending ? treemapRects : gridRects;

  // Create lookup by SDG number for positions
  const positionLookup: Record<string, Rect> = {};
  rects.forEach((r) => {
    positionLookup[r.data.name] = r;
  });
  // Keep both non-goal groups mounted for the full bidirectional transition.
  if (!showSpending) {
    for (const item of remainderItems) {
      positionLookup[item.name] = { x: 0, y: 100, width: 100, height: 0 };
    }
  }

  // The cue of each goal tile that opens details. In the overview all goals
  // have the same size, so they all show the same cue: the pill when it
  // fits every goal, else the arrow when it fits every goal, else none (all
  // magnify). In the chart, each goal takes the cue that fits its size.
  const cueLayout = showSpending
    ? "chart"
    : containerSize.width >= WIDE_HEADING_MIN_WIDTH
      ? "grid-wide"
      : "grid";
  const tilePx = (rect: Rect) => ({
    width: (rect.width * containerSize.width) / 100,
    height: (rect.height * containerSize.height) / 100,
  });
  const openable = filteredSDGData.filter(
    (row) =>
      getSDGDetail(row.sdgNumber, sdgs) &&
      positionLookup[row.sdgNumber.toString()] &&
      (showSpending || row.sdgNumber > 0),
  );
  const cueFor = (sdgNumber: number, cueLabel: string | null) =>
    goalCue(
      getSDGLabel(sdgNumber),
      tilePx(positionLookup[sdgNumber.toString()]),
      cueLayout,
      cueLabel,
    );
  const gridCues = showSpending
    ? []
    : openable.map((row) => cueFor(row.sdgNumber, SEE_DETAILS));
  const gridCueLabel = gridCues.every((cue) => cue?.kind === "pill")
    ? SEE_DETAILS
    : null;
  const gridMagnifies = gridCues.some((cue) => cue === null);
  const goalCues = new Map<number, TileCue | null>(
    openable.map((row) => [
      row.sdgNumber,
      showSpending
        ? cueFor(row.sdgNumber, SEE_DETAILS)
        : gridMagnifies
          ? null
          : cueFor(row.sdgNumber, gridCueLabel),
    ]),
  );
  const clearMagnified = (key?: string) =>
    setMagnified((current) =>
      key === undefined || current?.key === key ? null : current,
    );

  const viewControl = (
    <SegmentedControl
      label="Goals view"
      iconOnly
      options={[
        ...(!treemapOnly
          ? [
              {
                value: "goals",
                label: "SDG overview",
                icon: viewOptionIcons.overview,
              },
            ]
          : []),
        { value: "spending", label: "Chart", icon: viewOptionIcons.chart },
        { value: "list", label: "List", icon: viewOptionIcons.list },
      ]}
      value={view}
      onValueChange={(value) => {
        setHasScrollRevealed(true);
        setView(value);
      }}
    />
  );

  const organizationControl = (
    <OrganizationHierarchySelect
      groups={organizationGroups}
      selected={organization}
      onChange={setOrganization}
      allLabel="All organizations"
    />
  );

  const goalNotFound =
    !selectedSDG &&
    goalLink !== null &&
    sdgs.length > 0 &&
    (parseSDGNumber(goalLink) === null ||
      !getSDGDetail(parseSDGNumber(goalLink)!, sdgs));
  const modal = goalNotFound ? (
    <PanelNotFound
      value={goalLink!}
      what="goal"
      onClose={() => {
        setGoalLink(null);
        clearSidebarHash();
      }}
    />
  ) : (
    selectedSDG && (
      <SDGModal
        key={selectedSDG.number}
        sdg={selectedSDG}
        onClose={() => {
          setSelectedSDG(null);
          clearSidebarHash();
        }}
        color={getSDGColor(selectedSDG.number)}
        entityExpenses={
          loadedYear === selectedYear
            ? expensesData?.[getSDGKey(selectedSDG.number)]?.entities
            : undefined
        }
      />
    )
  );

  if (!hasYearData)
    return (
      <>
        <YearNotice
          year={selectedYear}
          years={SDG_YEARS}
          what="Goals expenditure data"
        />
        {modal}
      </>
    );

  if (visibleSDGData.length === 0) {
    return (
      <>
        <div className="mb-3">
          <ChartHeader
            controls={
              <>
                {viewControl}
                {organizationControl}
              </>
            }
            yearControl={<ChartYearSelector />}
            summaries={[
              {
                key: "total",
                label: "Total",
                value: sdgTotalValue,
              },
            ]}
          />
        </div>
        <div
          ref={gridRef}
          className={`flex w-full items-center justify-center bg-gray-100 ${BIG_CHART_HEIGHT_CLASS}`}
        >
          <p className="text-sm text-gray-500">
            No goal expenditure is reported for this selection.
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <ChartFrame
        className="relative"
        header={
          <ChartHeader
            controls={
              <>
                {viewControl}
                {organizationControl}
              </>
            }
            yearControl={<ChartYearSelector />}
            search={search.field}
            summaries={[
              {
                key: "total",
                label: "Total",
                value: sdgTotalValue,
              },
            ]}
          />
        }
      >
        <DelayedChartLoading
          pending={loadedYear !== selectedYear}
          requestKey={selectedYear}
        />
        {showList ? (
          <RankedDetailList
            {...listOptions}
            label="Expenditure by Sustainable Development Goal"
            empty={
              <p className="text-sm text-gray-500">
                {matchingGoals
                  ? "No goals or organizations match the search."
                  : "No goals match the selected filters."}
              </p>
            }
            rankAmong={filteredSDGData.map((row) => ({
              id: String(row.sdgNumber),
              amount: row.total,
            }))}
            items={filteredSDGData.flatMap((row) => {
              const sdg = getSDGDetail(row.sdgNumber, sdgs);
              return sdg && (!matchingGoals || matchingGoals.has(row.sdgNumber))
                ? [
                    {
                      id: String(sdg.number),
                      label: getSDGLabel(sdg.number),
                      selected: selectedSDG?.number === sdg.number,
                      amount: row.total,
                      value: formatBudget(row.total),
                      color: getSDGColor(sdg.number),
                      onOpen: () => {
                        setSelectedSDG(sdg);
                        replaceToSidebar("sdg", sdg.number);
                      },
                    },
                  ]
                : [];
            })}
          />
        ) : (
          <div
            ref={gridRef}
            className={`@container relative w-full ${BIG_CHART_HEIGHT_CLASS}`}
          >
            {filteredSDGData.map((sdgData) => {
              const sdgNumber = sdgData.sdgNumber;
              const sdg = getSDGDetail(sdgNumber, sdgs);
              const color = getSDGColor(sdgNumber);
              const shortTitle = getSDGLabel(sdgNumber);
              const pos = positionLookup[sdgNumber.toString()];
              if (!pos) return null;
              const activate = sdg
                ? () => {
                    setSelectedSDG(sdg);
                    replaceToSidebar("sdg", sdg.number);
                  }
                : undefined;

              // Entity sub-treemap (render while visible OR fading out)
              const entityRects =
                showSpending || showEntities
                  ? squarifyDense(
                      Object.entries(sdgData.entities)
                        .filter(([, value]) => value > 0)
                        .map(([name, value]) => ({ value, data: { name } }))
                        .sort((a, b) => b.value - a.value),
                      0,
                      0,
                      100,
                      100,
                    )
                  : [];

              const selected = selectedSDG?.number === sdgNumber;
              // Another goal is open: a lighter fill with dark text, as on
              // the other treemaps (DIMMED_FILL_OPACITY there).
              const dimmed = selectedSDG !== null && !selected;
              // A goal that opens details shows a centred cue, or, when it
              // is too small for its heading and a cue, a larger copy of
              // itself. Only a goal without details keeps a tooltip.
              const cue = activate ? (goalCues.get(sdgNumber) ?? null) : null;
              const magnifies = Boolean(activate) && cue === null;
              const magnifiedKey = String(sdgNumber);
              const headingTitle =
                sdgNumber <= 0 ? shortTitle : `SDG ${sdgNumber}: ${shortTitle}`;
              const startMagnify = (
                event:
                  | React.MouseEvent<HTMLElement>
                  | React.FocusEvent<HTMLElement>,
              ) => {
                if (!magnifies) return;
                // A tap opens the details at once: no preview.
                if (
                  event.type === "mouseenter" &&
                  lastPointerType.current === "touch"
                )
                  return;
                const bounds = event.currentTarget.getBoundingClientRect();
                setMagnified({
                  key: magnifiedKey,
                  opens: true,
                  anchor:
                    "clientX" in event
                      ? { x: event.clientX, y: event.clientY }
                      : { x: bounds.left + bounds.width / 2, y: bounds.top },
                  name: headingTitle,
                  value: formatBudget(sdgData.total),
                  color,
                });
              };
              const descriptionId = `${descriptionPrefix}-goal-${sdgNumber}`;
              const searchMiss =
                matchingGoals !== null && !matchingGoals.has(sdgNumber);
              // A match by organization marks the organization's tiles (in
              // the chart); a match by goal marks the goal.
              const goalHit =
                matchingGoals !== null &&
                !searchMiss &&
                (goalMatches(sdgNumber) || !showEntities);
              const entityHit = (name: string) =>
                matchingGoals !== null &&
                !searchMiss &&
                !goalMatches(sdgNumber) &&
                foldForFilter(name).includes(query);

              return (
                <Tooltip
                  key={sdgNumber}
                  disabled={Boolean(activate)}
                  interactive
                  touch={activate ? "activates" : "toggles"}
                  width={320}
                  content={
                    <FinancialTooltip
                      title={headingTitle}
                      total={{
                        label: "Expenditure",
                        value: formatBudget(sdgData.total),
                      }}
                    />
                  }
                >
                  <div
                    className={`absolute overflow-hidden ${dimmed ? "text-un-black" : "text-white"} ${treemapTileLayoutTransitionClassName} ${activate ? treemapTileInteractionClassName : "focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"} ${selected || goalHit ? "z-10" : ""} ${searchMiss ? "opacity-60" : ""}`}
                    role={activate ? "button" : undefined}
                    tabIndex={sdgNumber <= 0 && !showSpending ? -1 : 0}
                    aria-hidden={
                      sdgNumber <= 0 && !showSpending ? true : undefined
                    }
                    data-goal-tile=""
                    aria-current={selected ? "true" : undefined}
                    aria-label={headingTitle}
                    aria-describedby={activate ? descriptionId : undefined}
                    style={{
                      left: `${pos.x}%`,
                      top: `${pos.y}%`,
                      width: `${pos.width}%`,
                      height: `${pos.height}%`,
                      transitionDuration: `${SDG_TRANSITION_MS}ms`,
                      pointerEvents:
                        sdgNumber <= 0 && !showSpending ? "none" : undefined,
                    }}
                    onClick={
                      activate
                        ? () => {
                            clearMagnified();
                            activate();
                          }
                        : undefined
                    }
                    onKeyDown={
                      activate
                        ? (event) => {
                            lastPointerType.current = null;
                            activateTreemapTileOnKeyDown(event, () => {
                              clearMagnified();
                              activate();
                            });
                          }
                        : undefined
                    }
                    onPointerEnter={(event) => {
                      lastPointerType.current = event.pointerType;
                    }}
                    onPointerDown={(event) => {
                      lastPointerType.current = event.pointerType;
                    }}
                    onMouseEnter={magnifies ? startMagnify : undefined}
                    onFocus={magnifies ? startMagnify : undefined}
                    onMouseMove={
                      magnifies
                        ? (event) => {
                            const anchor = {
                              x: event.clientX,
                              y: event.clientY,
                            };
                            setMagnified((current) =>
                              current?.key === magnifiedKey
                                ? { ...current, anchor }
                                : current,
                            );
                          }
                        : undefined
                    }
                    onMouseLeave={() => clearMagnified(magnifiedKey)}
                    onBlur={() => clearMagnified(magnifiedKey)}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 ${activate ? treemapTileFillInteractionClassName : "motion-safe:transition-[background-color] motion-reduce:transition-none"}`}
                      style={{
                        backgroundColor: color,
                        opacity: searchMiss ? 0.35 : dimmed ? 0.45 : undefined,
                        transitionDuration: `${SDG_TRANSITION_MS}ms,150ms`,
                      }}
                    />
                    {/* Entity sub-treemap with fade */}
                    <div
                      className="absolute inset-0 transition-opacity"
                      style={{
                        opacity: showEntities ? 1 : 0,
                        transitionDuration: "1000ms",
                      }}
                    >
                      {entityRects.map((rect, i) => (
                        <div
                          key={`${sdgNumber}-entity-${i}`}
                          className={styles.entityTile}
                          style={
                            {
                              "--tile-left": `${rect.x}%`,
                              "--tile-top": `${rect.y}%`,
                              "--tile-right": `${rect.x + rect.width}%`,
                              "--tile-bottom": `${rect.y + rect.height}%`,
                            } as React.CSSProperties
                          }
                        >
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 ${activate ? treemapTileFillInteractionClassName : ""}`}
                            style={{
                              // The fill of the goal is enough when dimmed.
                              backgroundColor: dimmed ? "transparent" : color,
                              opacity:
                                query &&
                                !searchMiss &&
                                !goalMatches(sdgNumber) &&
                                !entityHit(rect.data.name)
                                  ? 0.35
                                  : undefined,
                            }}
                          />
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 z-[1] ${entityHit(rect.data.name) ? "shadow-[inset_0_0_0_3px_var(--color-un-black)]" : "shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.8)]"}`}
                          />
                          <TreemapLabel
                            data-entity-label
                            minWidth={Math.max(40, containerSize.width * 0.04)}
                            minHeight={Math.max(
                              28,
                              containerSize.height * 0.03,
                            )}
                            className="relative z-[2] flex h-full items-end overflow-hidden p-1.5"
                          >
                            <div className="text-xs leading-tight font-medium whitespace-nowrap">
                              {rect.data.name}
                            </div>
                          </TreemapLabel>
                        </div>
                      ))}
                    </div>

                    {/* SDG label - full cell in grid mode, corner overlay in spending mode */}
                    <TreemapLabel
                      data-sdg-heading
                      fit={false}
                      className="absolute z-10 overflow-hidden transition-all"
                      style={{
                        left: showSpending ? SDG_LABEL_INSET : 0,
                        top: showSpending ? SDG_LABEL_INSET : 0,
                        maxWidth: showSpending
                          ? `max(0px, calc(100% - ${2 * SDG_LABEL_INSET}px))`
                          : undefined,
                        maxHeight: showSpending
                          ? `max(0px, calc(100% - ${2 * SDG_LABEL_INSET}px))`
                          : undefined,
                        transitionDuration: `${SDG_TRANSITION_MS}ms`,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 -z-10 ${activate ? treemapTileFillInteractionClassName : ""}`}
                        style={{
                          // Dimmed: the same color, but solid, so that the
                          // organization tiles below stay hidden.
                          backgroundColor: !showSpending
                            ? "transparent"
                            : dimmed
                              ? `color-mix(in srgb, ${color} 45%, white)`
                              : color,
                        }}
                      />
                      <div
                        className={
                          showSpending
                            ? "flex p-2"
                            : "flex flex-col gap-0.5 p-1.5 @4xl:flex-row @4xl:gap-0 @4xl:p-4"
                        }
                      >
                        <span className="mr-2 shrink-0 text-xl leading-none font-bold @4xl:text-3xl">
                          {sdgNumber > 0 ? sdgNumber : ""}
                        </span>
                        <div className="flex flex-col pt-0.5">
                          <span className="text-left text-xs leading-tight font-semibold break-words @4xl:text-sm">
                            {shortTitle}
                          </span>
                          <span
                            className="mt-0.5 text-xs opacity-90 transition-opacity sm:text-sm"
                            style={{
                              opacity: showSpending ? 1 : 0,
                              transitionDuration: "600ms",
                            }}
                          >
                            {formatBudget(sdgData.total)}
                          </span>
                        </div>
                      </div>
                    </TreemapLabel>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 z-[1] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.8)] ${activate ? treemapTileBaseBorderClassName : ""}`}
                    />
                    {activate && <TreemapTileInteractionCue />}
                    {/* The open goal needs no cue: its panel is open. */}
                    {!selected && <TileCueMark cue={cue} label={SEE_DETAILS} />}
                    {activate && (
                      <span id={descriptionId} className="sr-only">
                        {`Expenditure: ${formatBudget(sdgData.total)}. ${selected ? "" : `${SEE_DETAILS}.`}`.trim()}
                      </span>
                    )}
                    {(selected || goalHit) && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 z-30 ${selected ? "shadow-[inset_0_0_0_3px_var(--color-un-black),inset_0_0_0_4px_var(--color-un-white)]" : "shadow-[inset_0_0_0_3px_var(--color-un-black)]"}`}
                      />
                    )}
                  </div>
                </Tooltip>
              );
            })}
          </div>
        )}
      </ChartFrame>
      {magnified &&
        !showList &&
        goalCues.has(Number(magnified.key)) &&
        goalCues.get(Number(magnified.key)) === null && (
          <MagnifiedTile leaf={magnified} openLabel={MAGNIFIED_OPEN} />
        )}

      {modal}
    </>
  );
}
