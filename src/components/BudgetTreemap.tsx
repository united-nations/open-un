"use client";
import {
  childLayout,
  exceedingParents,
  RESIDUAL_TOLERANCE,
} from "@/lib/budgetResidual";
import { loadYearData } from "@/lib/data";
import { useChartSearch } from "@/hooks/useChartSearch";
import { ColorKeyPanelContext } from "@/components/ColorKeyDisclosure";
import { CONTROL_ROW_CLASS } from "@/lib/controlRow";
import {
  budgetFundingAggregate,
  budgetRowsAggregate,
} from "@/lib/sources/budgetSrc";
import { partsAttrs, partsId } from "@/lib/sources/parts";
import { formatPercent } from "@un-eosg/ui/format-budget";
import { SHOW_ADDITIONAL_TRUST_FUNDS } from "@/lib/featureFlags";
import {
  isTrustFundAccountingNode,
  trustFundReportingData,
  trustFundScheduleGroups,
  type TrustFundGrouping,
} from "@/lib/trustFundReporting";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { SourceCalculation } from "@/components/SourceCalculation";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { budgetTrendSources } from "@/lib/budgetTrendSources";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import {
  TreemapTileInteractionCue,
  activateTreemapTileOnKeyDown,
  treemapTileBaseBorderClassName,
  treemapTileFillInteractionClassName,
  treemapTileInteractionClassName,
} from "@un-eosg/ui/components/treemap-tile-interaction";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import type { RankedDetailItem } from "@un-eosg/ui/components/ranked-detail-list";

// Budget-document treemap for /secretariat, in the layout of ../budget-explorer:
// the groups are stacked as bands whose height is their share of the budget, the
// level below is squarified inside its band, and the tiles are the lowest rows
// the documents print. The band names sit in a column beside the chart rather
// than in a legend below it.
//
//   PPB sections part band -> budget section tile
//   PPB entities part band -> canonical entity tile; published amounts that
//                cannot be assigned without guessing stay explicitly
//                unassigned inside their budget part
//   detailed PKO mission band -> cost class -> cost item, or the same the other
//                way round when the lens is switched
//   audited PKO  mission band -> mission total
//
// Data: public/data/budget-*.json. Python/11 writes the audited trees and
// python/12 writes the programme-budget-data trees. Both use one node contract.

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  GroupedTreemap,
  type GroupedTreemapLeaf,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import {
  ExternalLink,
  SplitSquareHorizontal,
  TriangleAlert,
} from "lucide-react";
import type {
  BudgetData,
  BudgetMetricKey,
  BudgetNode,
  TrustFundSourceGroup,
} from "@/types";
import {
  useDeepLink,
  replaceToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import { formatBudget } from "@/lib/entities";
import {
  formatBudgetNode,
  formatBudgetFunding,
  addChf,
} from "@/lib/budgetFunding";
import {
  hasNegativePart,
  NEGATIVE_PARTS_NOTE,
  signedParts,
} from "@/lib/signedParts";
import {
  collectBudgetNodeSources,
  uniqueBudgetSources,
} from "@/lib/budgetSourceCollection";
import { BudgetSidebar } from "@/components/BudgetSidebar";
import { BudgetChfConversionDetails } from "@/components/BudgetChfConversionDetails";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { BinaryToggle } from "@un-eosg/ui/components/binary-toggle";
import { YearNotice } from "@/components/YearNotice";
import { StageNotice } from "@/components/StageNotice";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { GroupBySelect } from "@/components/GroupBySelect";
import { fundingSources } from "@un-eosg/ui/funding-sources";
import { KEY_ACTIVE_GROUP_COLOR, keyLabelColor } from "@/lib/colorKey";
import { useYearRanges } from "@/lib/useYearRanges";
import {
  peacekeepingCalendarYear,
  peacekeepingKey,
  useGlobalYear,
  type BudgetStage,
} from "@/lib/globalYear";
import {
  layoutGroups,
  squarifyDense,
  type TreemapItem,
} from "@/lib/treemapLayout";
import {
  BUDGET_FUNDING_SOURCES,
  COST_CLASS_BAND_COLORS,
  COST_CLASS_LABELS,
  costClassStyles,
  fiscalYearLabel,
  FUNDING_SHADE_OPACITY,
  FUNDING_SOURCES,
  fundingShade,
  entityRowsBelow,
  unitCaption,
  type BudgetFundingSource,
  type PpbGrouping,
  type PkoLens,
} from "@/lib/budgetGroupings";
import {
  BAND_PALETTE,
  budgetPartStyles,
  PART_BAND_COLORS,
  TRUST_FUND_SOURCE_COLORS,
  TRUST_FUND_GROUP_COLORS,
} from "@/lib/secretariatGroupings";
import { useListOptions } from "@/hooks/useListOptions";
import { searchListItems } from "@/lib/listFilter";
import {
  BUDGET_ROUNDING_TOLERANCE,
  activeBudgetOmissions,
  budgetBreakdownOutcome,
} from "@/lib/budgetDisclosures";

/** Gap between two bands, in pixels. */
const BAND_GAP = 2;
const LABEL_GAP = 2;
const COMPACT_LABEL_HEIGHT = 14;
const STACKED_LABEL_HEIGHT = 31;
const COMPACT_PROGRAMME_PARTS = new Set([
  "IX",
  "X",
  "XI",
  "XII",
  "XIII",
  "XIV",
]);

/** The funding sources that a tile draws: positive amounts only. */
function positiveFundingValues(
  node: BudgetNode,
): [BudgetFundingSource, number][] {
  return BUDGET_FUNDING_SOURCES.map(
    (key) => [key, node.values?.[key] ?? 0] as [BudgetFundingSource, number],
  ).filter(([, amount]) => amount > 0);
}

/**
 * The funding sources that a tooltip prints: every non-zero amount with its
 * sign, so that the printed parts add up to the node's net amount.
 */
function signedFundingValues(
  node: BudgetNode,
): { key: BudgetFundingSource; value: number }[] {
  return signedParts(
    BUDGET_FUNDING_SOURCES.map((key) => ({
      key,
      value: node.values?.[key] ?? 0,
    })),
  );
}

interface Tile {
  node: BudgetNode;
  caption: string;
  variance: number | null;
  appearsInMultipleLocations: boolean;
}

interface Group {
  key: string;
  total: number;
  tiles: Tile[];
}

interface Band {
  key: string;
  /** The numeral of a budget part; empty for a mission or a cost class. */
  caption: string;
  name: string;
  total: number;
  variance: number | null;
  groups: Group[];
  colors: { bg: string; hover: string };
}

interface BandLayout {
  band: Band;
  startY: number;
  height: number;
}

interface BandLabelPosition {
  band: Band;
  y: number;
  compact: boolean;
  height: number;
}

interface EntityProjection {
  nodes: BudgetNode[];
  sidebarNodes: BudgetNode[];
  partNodes: BudgetNode[];
  namedAmount: number;
  unassignedAmount: number;
}

interface SharedBudgetLeafData {
  node: BudgetNode;
  sidebarNodeId: string;
  note?: string;
}

type SharedBudgetRow = GroupedTreemapRow<
  BudgetNode,
  BudgetNode,
  SharedBudgetLeafData,
  BudgetFundingSource
>;

/**
 * Programme budget: by default every tile keeps the hue of its budget part,
 * also under its funding split. While the funding-source key is active, all
 * parts turn neutral and each segment takes its funding-source color (see
 * ColorKeyDisclosure).
 */
function colorForFundingKey(
  row: SharedBudgetRow,
  active: boolean,
): SharedBudgetRow {
  const leaf = (
    item: GroupedTreemapLeaf<SharedBudgetLeafData, BudgetFundingSource>,
  ) => {
    const hue = item.color ?? row.color ?? KEY_ACTIVE_GROUP_COLOR;
    return {
      ...item,
      color: active ? KEY_ACTIVE_GROUP_COLOR : hue,
      // The label sits on the last drawn segment.
      textColor: active
        ? keyLabelColor(
            item.segments?.findLast((segment) => segment.value > 0)?.key,
            ["extrabudgetary"],
          )
        : item.textColor,
      segments: item.segments?.map((segment) => ({
        ...segment,
        color: active
          ? fundingSources[segment.key as BudgetFundingSource].color
          : hue,
      })),
    };
  };
  return {
    ...row,
    color: active ? KEY_ACTIVE_GROUP_COLOR : row.color,
    leaves: row.leaves?.map(leaf),
    subgroups: row.subgroups?.map((group) => ({
      ...group,
      leaves: group.leaves.map(leaf),
    })),
  };
}

const EMPTY_ENTITY_PROJECTION: EntityProjection = {
  nodes: [],
  sidebarNodes: [],
  partNodes: [],
  namedAmount: 0,
  unassignedAmount: 0,
};

function addFundingValues(
  target: Partial<Record<BudgetFundingSource, number>>,
  values: BudgetNode["values"],
) {
  for (const source of BUDGET_FUNDING_SOURCES) {
    if (values?.[source] !== undefined) {
      target[source] = (target[source] ?? 0) + (values[source] ?? 0);
    }
  }
}

function subtractFundingValues(
  parent: BudgetNode,
  children: readonly BudgetNode[],
): Partial<Record<BudgetFundingSource, number>> {
  return Object.fromEntries(
    BUDGET_FUNDING_SOURCES.map((source) => [
      source,
      Math.max(
        0,
        (parent.values?.[source] ?? 0) -
          children.reduce(
            (sum, child) => sum + (child.values?.[source] ?? 0),
            0,
          ),
      ),
    ]).filter(([, amount]) => Number(amount) > 0),
  ) as Partial<Record<BudgetFundingSource, number>>;
}

function remainderNode(
  parent: BudgetNode,
  children: readonly BudgetNode[],
  id: string,
  label: string,
  amount = Math.max(
    0,
    parent.amount - children.reduce((sum, child) => sum + child.amount, 0),
  ),
): BudgetNode {
  const residualValues = subtractFundingValues(parent, children);
  const residualValueTotal = Object.values(residualValues).reduce(
    (sum, value) => sum + value,
    0,
  );
  const values =
    residualValueTotal > 0 && residualValueTotal !== amount
      ? Object.fromEntries(
          Object.entries(residualValues).map(([source, value]) => [
            source,
            (value / residualValueTotal) * amount,
          ]),
        )
      : residualValues;
  return {
    id,
    parentId: parent.id,
    tier: "detail",
    kind: "allocation",
    code: null,
    label,
    amount,
    basis: "derived_entity_projection",
    values,
    completeness: "incomplete",
    isRemainder: true,
    note: [
      "Part of the printed total that the rows below it do not show.",
      ...exceededFundingSources(parent, children).map(
        ([source, excess]) =>
          `For ${fundingSources[source].label.toLowerCase()}, the items exceed the published amount by ${formatBudget(excess)}; this tile does not show that difference.`,
      ),
    ].join(" "),
  };
}

/** Funding sources whose children add up to more than the parent. */
function exceededFundingSources(
  parent: BudgetNode,
  children: readonly BudgetNode[],
): [BudgetFundingSource, number][] {
  return BUDGET_FUNDING_SOURCES.flatMap((source) => {
    const published = parent.values?.[source];
    if (published === undefined || published === null) return [];
    const excess =
      children.reduce((sum, child) => sum + (child.values?.[source] ?? 0), 0) -
      published;
    return excess > RESIDUAL_TOLERANCE
      ? [[source, excess] as [BudgetFundingSource, number]]
      : [];
  });
}

/**
 * Build an entity lens without changing the source hierarchy. Budget parts
 * remain the first level; entity identities are aggregated only within a part.
 *
 * A single-owner section can be assigned in full to its source-evidenced
 * owner. Multi-entity sections use their printed budget units. Anything else,
 * including a lower breakdown that exceeds its authoritative section total,
 * stays explicitly unassigned instead of being relabelled as an entity.
 */
export function buildEntityProjection(
  data: BudgetData | null,
): EntityProjection {
  if (!data) return EMPTY_ENTITY_PROJECTION;

  const children: Record<string, BudgetNode[]> = {};
  for (const node of data.nodes) {
    if (node.parentId) (children[node.parentId] ??= []).push(node);
  }

  const supportingEvidence = (
    roots: BudgetNode[],
  ): Pick<BudgetNode, "supportingSources" | "metricSources"> => {
    const evidenceNodes = new Map<string, BudgetNode>();
    const visit = (node: BudgetNode) => {
      if (evidenceNodes.has(node.id)) return;
      evidenceNodes.set(node.id, node);
      for (const child of children[node.id] ?? []) visit(child);
    };
    roots.forEach(visit);
    return {
      supportingSources: uniqueBudgetSources(
        [...evidenceNodes.values()].flatMap((evidence) =>
          collectBudgetNodeSources(evidence),
        ),
      ),
      metricSources: Object.fromEntries(
        (["approved", "proposed"] as const).map((metric) => [
          metric,
          Object.fromEntries(
            BUDGET_FUNDING_SOURCES.map((funding) => [
              funding,
              uniqueBudgetSources(
                [...evidenceNodes.values()].flatMap((evidence) =>
                  (evidence.metricSources?.[metric]?.[funding] ?? []).map(
                    (source) => ({
                      ...source,
                      budgetItem: source.budgetItem ?? evidence.label,
                    }),
                  ),
                ),
              ),
            ]),
          ),
        ]),
      ),
    };
  };

  interface Aggregate {
    part: BudgetNode;
    entity?: BudgetNode["entity"];
    amount: number;
    values: Partial<Record<BudgetFundingSource, number>>;
    chf?: BudgetNode["chf"];
    sourceRoots: Map<string, BudgetNode>;
    evidenceNodes: Map<string, BudgetNode>;
    sections: Map<
      string,
      {
        section: BudgetNode;
        amount: number;
        values: Partial<Record<BudgetFundingSource, number>>;
      }
    >;
  }

  const aggregates = new Map<string, Aggregate>();
  const aggregateKey = (part: BudgetNode, entity: BudgetNode["entity"]) =>
    `${part.id}::${entity?.id ?? entity?.name ?? "unassigned"}`;
  const add = (
    part: BudgetNode,
    section: BudgetNode,
    entity: BudgetNode["entity"],
    amount: number,
    values: BudgetNode["values"],
    sourceRoot?: BudgetNode,
  ) => {
    if (amount <= 0) return;
    const key = aggregateKey(part, entity);
    const aggregate: Aggregate = aggregates.get(key) ?? {
      part,
      entity,
      amount: 0,
      values: {},
      sourceRoots: new Map(),
      evidenceNodes: new Map(),
      sections: new Map(),
    };
    // The hierarchy root can differ from the row supplying the amount (for
    // example a whole section assigned to its sole owning entity).
    const evidenceNode =
      amount === section.amount ? section : (sourceRoot ?? section);
    aggregate.evidenceNodes.set(evidenceNode.id, evidenceNode);
    if (sourceRoot) aggregate.evidenceNodes.set(sourceRoot.id, sourceRoot);
    aggregate.amount += amount;
    if (amount === evidenceNode.amount)
      aggregate.chf = addChf(aggregate.chf, evidenceNode.chf);
    addFundingValues(aggregate.values, values);
    if (entity && sourceRoot) {
      aggregate.sourceRoots.set(sourceRoot.id, sourceRoot);
    }
    const placement = aggregate.sections.get(section.id) ?? {
      section,
      amount: 0,
      values: {},
    };
    placement.amount += amount;
    addFundingValues(placement.values, values);
    aggregate.sections.set(section.id, placement);
    aggregates.set(key, aggregate);
  };
  const clearPart = (part: BudgetNode) => {
    for (const [key, aggregate] of aggregates) {
      if (aggregate.part.id === part.id) aggregates.delete(key);
    }
  };
  const reduceUnassigned = (
    part: BudgetNode,
    amount: number,
    values: Partial<Record<BudgetFundingSource, number>>,
  ) => {
    const aggregate = aggregates.get(aggregateKey(part, undefined));
    if (!aggregate || aggregate.amount < amount) return false;
    if (
      BUDGET_FUNDING_SOURCES.some(
        (source) => (values[source] ?? 0) > (aggregate.values[source] ?? 0),
      )
    ) {
      return false;
    }

    aggregate.amount -= amount;
    for (const source of BUDGET_FUNDING_SOURCES) {
      let remaining = values[source] ?? 0;
      if (remaining <= 0) continue;
      aggregate.values[source] = (aggregate.values[source] ?? 0) - remaining;
      for (const placement of aggregate.sections.values()) {
        const available = placement.values[source] ?? 0;
        const reduction = Math.min(available, remaining);
        if (reduction <= 0) continue;
        placement.values[source] = available - reduction;
        placement.amount -= reduction;
        remaining -= reduction;
        if (remaining <= 0) break;
      }
    }
    return true;
  };

  const root = data.nodes.find((node) => node.parentId === null);
  const partNodes = data.nodes.filter(
    (node) => node.tier === "part" && node.amount > 0,
  );
  const syntheticPartNodes: BudgetNode[] = [];

  for (const part of partNodes) {
    const sections = (children[part.id] ?? []).filter(
      (node) => node.tier === "section" && node.amount > 0,
    );
    const sectionsTotal = sections.reduce(
      (sum, section) => sum + section.amount,
      0,
    );

    // An authoritative part total takes precedence over a materially larger
    // lower breakdown. Keeping the entire part unassigned avoids inventing a
    // proportional entity allocation.
    if (sectionsTotal - part.amount > 5000) {
      add(part, part, undefined, part.amount, part.values);
      continue;
    }

    const sectionFundingTotals: Partial<Record<BudgetFundingSource, number>> =
      {};
    for (const section of sections) {
      addFundingValues(sectionFundingTotals, section.values);
      if (section.entity?.relationship === "section_owner") {
        const sectionUnits = (children[section.id] ?? []).filter(
          (node) => node.tier === "budget_unit" && node.amount > 0,
        );
        const ownerIdentity = section.entity.id ?? section.entity.name;
        const sourceRoot =
          sectionUnits.find(
            (unit) => (unit.entity?.id ?? unit.entity?.name) === ownerIdentity,
          ) ?? (sectionUnits.length === 1 ? sectionUnits[0] : section);
        add(
          part,
          section,
          section.entity,
          section.amount,
          section.values,
          sourceRoot,
        );
        continue;
      }

      const units = (children[section.id] ?? []).filter(
        (node) => node.tier === "budget_unit" && node.amount > 0,
      );
      const unitsTotal = units.reduce((sum, node) => sum + node.amount, 0);
      if (units.length === 0 || unitsTotal > section.amount) {
        add(part, section, undefined, section.amount, section.values);
        continue;
      }

      const unitFundingTotals: Partial<Record<BudgetFundingSource, number>> =
        {};
      for (const unit of units) {
        addFundingValues(unitFundingTotals, unit.values);
        // Printed rows below a unit without an entity, each naming one
        // (the special political missions), count for their entities.
        const rows = entityRowsBelow(unit, children);
        if (!rows) {
          add(part, section, unit.entity, unit.amount, unit.values, unit);
          continue;
        }
        for (const step of rows) {
          if ("row" in step) {
            add(
              part,
              section,
              step.row.entity,
              step.row.amount,
              step.row.values,
              step.row,
            );
            continue;
          }
          const remainder = remainderNode(
            step.remainderOf,
            step.rows,
            `${step.remainderOf.id}::unassigned-entity`,
            "Not itemized in the source",
          );
          add(part, section, undefined, remainder.amount, remainder.values);
        }
      }
      const residual = section.amount - unitsTotal;
      if (residual > 0) {
        const residualValues = Object.fromEntries(
          BUDGET_FUNDING_SOURCES.map((source) => [
            source,
            Math.max(
              0,
              (section.values?.[source] ?? 0) -
                (unitFundingTotals[source] ?? 0),
            ),
          ]).filter(([, amount]) => Number(amount) > 0),
        ) as Partial<Record<BudgetFundingSource, number>>;
        add(part, section, undefined, residual, residualValues);
      }
    }

    const overrun = sectionsTotal - part.amount;
    if (overrun > 0) {
      // Small source rounding differences are removed only from the explicitly
      // unassigned amount. Named entity figures remain exactly as published.
      const overrunValues = Object.fromEntries(
        BUDGET_FUNDING_SOURCES.map((source) => [
          source,
          Math.max(
            0,
            (sectionFundingTotals[source] ?? 0) - (part.values?.[source] ?? 0),
          ),
        ]).filter(([, amount]) => Number(amount) > 0),
      ) as Partial<Record<BudgetFundingSource, number>>;
      if (!reduceUnassigned(part, overrun, overrunValues)) {
        clearPart(part);
        add(part, part, undefined, part.amount, part.values);
        continue;
      }
    }

    const residual = part.amount - sectionsTotal;
    if (residual > 0) {
      const residualValues = Object.fromEntries(
        BUDGET_FUNDING_SOURCES.map((source) => [
          source,
          Math.max(
            0,
            (part.values?.[source] ?? 0) - (sectionFundingTotals[source] ?? 0),
          ),
        ]).filter(([, amount]) => Number(amount) > 0),
      ) as Partial<Record<BudgetFundingSource, number>>;
      add(part, part, undefined, residual, residualValues);
    }
  }

  const partsTotal = partNodes.reduce((sum, part) => sum + part.amount, 0);
  if (root && root.amount > partsTotal) {
    // Preserve a whole-vs-parts remainder as its own explicit first-level
    // bucket instead of folding it into an actual budget part.
    const residual = root.amount - partsTotal;
    const residualPart: BudgetNode = {
      id: "part-unassigned",
      parentId: root.id,
      tier: "part",
      kind: "part",
      code: null,
      label: "Not assigned to a budget part",
      amount: residual,
      basis: "derived_entity_projection",
      values: {},
      completeness: "incomplete",
      note: "Calculated balance between the published total and the listed budget parts.",
    };
    syntheticPartNodes.push(residualPart);
    add(residualPart, root, undefined, residual, {});
  }

  const nodes: BudgetNode[] = [];
  const sidebarNodes: BudgetNode[] = [];
  let namedAmount = 0;
  let unassignedAmount = 0;
  for (const [key, aggregate] of aggregates) {
    const safeKey = key.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const id = `entity-aggregate-${safeKey}`;
    const named = Boolean(aggregate.entity);
    const node: BudgetNode = {
      id,
      parentId: aggregate.part.id,
      tier: "budget_unit",
      kind: named ? "entity" : "allocation",
      code: aggregate.entity?.acronym ?? null,
      label: aggregate.entity?.name ?? "Not assigned to a single entity",
      amount: aggregate.amount,
      basis: "derived_entity_projection",
      values: aggregate.values,
      chf: aggregate.chf,
      ...supportingEvidence([...aggregate.evidenceNodes.values()]),
      completeness: named ? "complete" : "incomplete",
      entity: aggregate.entity
        ? { ...aggregate.entity, relationship: "entity_aggregate" }
        : undefined,
      note: named
        ? "Sum of the printed amounts that the budget shows under this entity."
        : "Printed amounts that the budget does not show under one entity.",
    };
    nodes.push(node);
    sidebarNodes.push(node);
    if (named) namedAmount += aggregate.amount;
    else unassignedAmount += aggregate.amount;

    if (named && aggregate.sourceRoots.size > 0) {
      const cloneDescendants = (
        sourceParentId: string,
        targetParentId: string,
      ) => {
        for (const child of children[sourceParentId] ?? []) {
          const cloneId = `${id}~entity-detail~${child.id}`;
          sidebarNodes.push({
            ...child,
            id: cloneId,
            parentId: targetParentId,
            basis: "derived_entity_projection",
          });
          cloneDescendants(child.id, cloneId);
        }
      };
      for (const sourceRoot of aggregate.sourceRoots.values()) {
        cloneDescendants(sourceRoot.id, id);
      }
    } else {
      // The unassigned tile has no organizational hierarchy. Its section
      // contributions remain useful evidence for why ownership is unresolved.
      for (const placement of aggregate.sections.values()) {
        sidebarNodes.push({
          id: `${id}~${placement.section.id}`,
          parentId: id,
          tier: "detail",
          kind: "allocation",
          code: placement.section.code,
          label:
            placement.section.tier === "section"
              ? `Section ${placement.section.code}: ${placement.section.label}`
              : "Not assigned to a budget section",
          amount: placement.amount,
          basis: "derived_entity_projection",
          values: placement.values,
          completeness: placement.section.completeness,
          source: placement.section.source,
          sources: placement.section.sources,
          ...supportingEvidence([placement.section]),
          note: "Contribution of this budget section to the unassigned amount.",
        });
      }
    }
  }

  nodes.sort((a, b) => b.amount - a.amount);
  sidebarNodes.unshift(...syntheticPartNodes);
  return {
    nodes,
    sidebarNodes,
    partNodes: [...partNodes, ...syntheticPartNodes],
    namedAmount,
    unassignedAmount,
  };
}

/**
 * Keep every side label legible while preserving its band's vertical anchor.
 * Mission lists use the same compact row as the small programme-budget parts;
 * the three cost-class labels and larger programme parts retain two rows.
 */
function layoutBandLabels(
  bandLayout: BandLayout[],
  canvasHeight: number,
): BandLabelPosition[] {
  const positions = bandLayout.map(({ band, startY }) => {
    const compact =
      COMPACT_PROGRAMME_PARTS.has(band.caption) ||
      (band.caption === "" && bandLayout.length > 3);
    return {
      band,
      y: (startY / 100) * canvasHeight,
      compact,
      height: compact ? COMPACT_LABEL_HEIGHT : STACKED_LABEL_HEIGHT,
    };
  });

  // First move collisions down, then work back from the canvas edge. This
  // gives the same collision rule to PPB, audited PPB and both PKO lenses.
  for (let i = 1; i < positions.length; i++) {
    const minimumY = positions[i - 1].y + positions[i - 1].height + LABEL_GAP;
    positions[i].y = Math.max(positions[i].y, minimumY);
  }
  for (let i = positions.length - 1; i >= 0; i--) {
    const maximumY =
      i === positions.length - 1
        ? canvasHeight - positions[i].height
        : positions[i + 1].y - LABEL_GAP - positions[i].height;
    positions[i].y = Math.min(positions[i].y, maximumY);
  }

  return positions;
}

/** "↗3.2%", with a variation selector so iOS draws an arrow, not an emoji. */
function formatVariance(value: number | null): string {
  if (value === null) return "";
  const arrow = value > 0 ? "↗︎" : value < 0 ? "↘︎" : "→︎";
  return `${arrow}${formatPercent(Math.abs(value), { bounded: false })}`;
}

function percentChange(
  current: number,
  before: number | undefined,
): number | null {
  if (before === undefined || before <= 0) return null;
  return ((current - before) / before) * 100;
}

interface BudgetTreemapProps {
  /** Dataset in public/data: one file per year, `{dataset}-{year}.json`. */
  dataset:
    | "budget-ppb-proposed"
    | "budget-ppb-approved"
    | "budget-ppb-expenditure"
    | "budget-trust-funds";
  /** Hash prefix for deep links, e.g. "secretariat" or "pko". */
  hashPrefix: string;
  /** Funding sources included in the boxes, chart and sidebar. */
  activeFundingSources: BudgetFundingSource[];
  /** PPB value lens; other budget streams continue to use expenditure. */
  metric?: BudgetMetricKey;
  /**
   * Year key of the dataset file, when a parent decides it. Without it, the
   * global year selects the file (peacekeeping budget: the cycle that ends
   * in that year).
   */
  selectedYear?: number;
  /** Years that exist for the selected dataset. */
  availableYears?: number[];
  /**
   * Budget stage pages: the stage of `dataset` and the calendar years of
   * every stage. Without data for the year, the chart and its panel then
   * show a StageNotice instead of a YearNotice.
   */
  stage?: BudgetStage;
  stages?: Record<BudgetStage, number[]>;
  /** Reports the filtered root total to the budget selector. */
  onTotalChange?: (total: number) => void;
  /** Show one source as the only headline total, even when other sources are drawn. */
  headlineFundingSource?: BudgetFundingSource;
  /** Trust-fund pages can draw the individual funds rather than entity totals. */
  trustFundLevel?: "entity" | "fund";
  /** Programme-budget grouping dimension; sections and entities never share tiles. */
  ppbGrouping?: PpbGrouping;
  /** Changes the Programme Budget leaf display without changing its section hierarchy. */
  onPpbGroupingChange?: (grouping: PpbGrouping) => void;
  /** Filters of the chart, in one row below its toolbar. */
  filterRow?: ReactNode;
  /**
   * Measure controls first in the toolbar (the budget stage). Also shown
   * above a missing-year notice and while loading, so they stay reachable.
   */
  toolbarControls?: ReactNode;
  /** Filter pills that are also the color key: the row directly above the chart. */
  legendControls?: ReactNode;
  /** Programme budget: color the tiles by funding source (key open or pointed at). */
  fundingKeyActive?: boolean;
}

export function BudgetTreemap({
  dataset,
  hashPrefix,
  activeFundingSources,
  metric: requestedMetric = "expenditure",
  selectedYear,
  availableYears,
  stage,
  stages,
  onTotalChange,
  headlineFundingSource,
  trustFundLevel = "entity",
  ppbGrouping = "section",
  onPpbGroupingChange,
  filterRow,
  toolbarControls,
  legendControls,
  fundingKeyActive = false,
}: BudgetTreemapProps) {
  const chartSearch = useChartSearch("budget items");
  const listOptions = useListOptions(null, { filter: false });
  const yearRanges = useYearRanges();
  const isTrustFund = dataset === "budget-trust-funds";
  const usesOverviewGroupLayout = isTrustFund && trustFundLevel === "fund";
  const isAlignedPpb = dataset.startsWith("budget-ppb-");
  const isPko = dataset.endsWith("-pko");
  const yearLabel = isPko ? fiscalYearLabel : undefined;
  const range = isTrustFund
    ? yearRanges.budgetTrustFunds
    : isPko
      ? yearRanges.budgetPko
      : yearRanges.budgetPpb;

  const globalYear = useGlobalYear();
  // The budget-document PKO files are keyed by the first year of the cycle.
  const keyedByCycleStart = isPko;
  const year =
    selectedYear ??
    (keyedByCycleStart ? peacekeepingKey(globalYear) : globalYear);
  const years = availableYears ?? range.years;
  const hasYear = years.includes(year);
  const [data, setData] = useState<BudgetData | null>(null);
  // The year before, for the change figures beside the band names.
  const [previous, setPrevious] = useState<BudgetData | null>(null);
  const [lens, setLens] = useState<PkoLens>("mission");
  const [hovered, setHovered] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chosenTrustFundGrouping, setTrustFundGrouping] =
    useState<TrustFundGrouping>("group");
  const [trustFundSources, setTrustFundSources] = useState<
    TrustFundSourceGroup[]
  >(
    SHOW_ADDITIONAL_TRUST_FUNDS
      ? ["volume_i", "separate_entities"]
      : ["volume_i"],
  );
  const [keyPanel, setKeyPanel] = useState<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedRequest, setLoadedRequest] = useState("");
  // A measure switch loads a different annual file. Keep the old measure with
  // its data until the new file arrives, otherwise filtering the old file by
  // the new measure produces zero-valued tiles and destroys the transition.
  const waitingForData = loadedRequest !== `${dataset}-${year}`;
  const loadedMeasure = data?.meta.measure;
  const metric: BudgetMetricKey =
    waitingForData &&
    (loadedMeasure === "proposed" ||
      loadedMeasure === "approved" ||
      loadedMeasure === "expenditure")
      ? loadedMeasure
      : requestedMetric;

  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [canvasHeight, setCanvasHeight] = useState(1200);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    tile: Tile;
  } | null>(null);

  const [loadError, setLoadError] = useState<Error | null>(null);
  // A failed load is an error of the page, not an empty chart.
  if (loadError) throw loadError;

  const [pendingDeepLink, setPendingDeepLink] = useDeepLink({
    hashPrefix,
    onNavigateAway: () => setSelectedId(null),
  });

  useEffect(() => {
    // A year without a file shows a notice instead; nothing to load.
    if (!hasYear) return;
    let current = true;
    setLoading(true);
    // The year before stays on screen until the new one arrives, so that moving
    // the slider does not flash an empty box.
    loadYearData<BudgetData>(dataset, year)
      .then((d) => {
        if (current) {
          setData(trustFundReportingData(d));
          setLoadedRequest(`${dataset}-${year}`);
        }
      })
      .catch((err: unknown) => {
        if (current)
          setLoadError(
            new Error(`Failed to load ${dataset}-${year}.json`, { cause: err }),
          );
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [dataset, hasYear, isAlignedPpb, year]);

  useEffect(() => {
    if (loadedRequest !== `${dataset}-${year}` || !years.includes(year - 1)) {
      setPrevious(null);
      return;
    }
    let current = true;
    loadYearData<BudgetData>(dataset, year - 1)
      .then((d) => {
        if (current) setPrevious(trustFundReportingData(d));
      })
      .catch(() => {
        if (current) setPrevious(null);
      });
    return () => {
      current = false;
    };
  }, [dataset, loadedRequest, year, years]);

  useEffect(() => {
    const updateLayout = () => {
      const width = window.innerWidth;
      setIsMobile(width < 640);
      if (usesOverviewGroupLayout) {
        setCanvasHeight(720);
        return;
      }
      setCanvasHeight(width < 640 ? 2000 : width < 1024 ? 1600 : 1200);
    };
    updateLayout();
    window.addEventListener("resize", updateLayout);
    return () => window.removeEventListener("resize", updateLayout);
  }, [usesOverviewGroupLayout]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeFundingSet = useMemo(
    () => new Set(activeFundingSources),
    [activeFundingSources],
  );

  const filterNode = useCallback(
    (node: BudgetNode): BudgetNode => {
      // The detailed PKO release predates the shared funding-source fields.
      // Its complete tree is separately assessed, so treat every amount as OA.
      const metricValues = node.metricValues?.[metric];
      const sourceValues =
        metricValues && Object.keys(metricValues).length > 0
          ? metricValues
          : !dataset.startsWith("budget-ppb") &&
              node.values &&
              Object.keys(node.values).length > 0
            ? node.values
            : isPko
              ? { other_assessed: node.amount }
              : {};
      const values = Object.fromEntries(
        BUDGET_FUNDING_SOURCES.filter(
          (source) =>
            activeFundingSet.has(source) && sourceValues[source] != null,
        ).map((source) => [source, sourceValues[source] ?? 0]),
      );
      const selectedAmount = Object.values(values).reduce(
        (sum, amount) => sum + amount,
        0,
      );
      const allSourcesSelected = BUDGET_FUNDING_SOURCES.every((source) =>
        activeFundingSet.has(source),
      );
      const selectedBreakdowns = BUDGET_FUNDING_SOURCES.filter(
        (source) =>
          activeFundingSet.has(source) && sourceValues[source] !== undefined,
      )
        .map((source) => node.breakdowns?.[source])
        .filter((item) => item !== undefined);
      const componentDifference = selectedBreakdowns.reduce(
        (sum, item) => sum + (item.difference ?? 0),
        0,
      );
      const componentBreakdown =
        selectedBreakdowns.length > 0 &&
        selectedBreakdowns.length === Object.keys(values).length &&
        selectedBreakdowns.every(
          (item) => item.childAmount !== null && item.difference !== null,
        )
          ? {
              childAmount: selectedBreakdowns.reduce(
                (sum, item) => sum + (item.childAmount ?? 0),
                0,
              ),
              difference: componentDifference,
              // The exporter's rule (B-18): only a zero difference is exact.
              outcome: budgetBreakdownOutcome(
                componentDifference,
                selectedBreakdowns.some(
                  (item) => item.outcome === "printed_source_discrepancy",
                ),
              ),
              completeness: selectedBreakdowns.every(
                (item) => item.completeness === "complete",
              )
                ? "complete"
                : "incomplete",
            }
          : undefined;
      return {
        ...node,
        chf: activeFundingSet.has("extrabudgetary") ? node.chf : undefined,
        // With every PPB funding source selected, keep the producer's parent
        // total.  A subset is a new UI lens and is necessarily the sum of the
        // selected RB/OA/XB values.
        amount:
          metric === "expenditure" &&
          allSourcesSelected &&
          node.allSourcesAmount !== undefined
            ? node.allSourcesAmount
            : selectedAmount,
        values,
        breakdown:
          metric === "expenditure" &&
          allSourcesSelected &&
          node.breakdowns?.selected_funding_sources
            ? node.breakdowns.selected_funding_sources
            : metric === "expenditure"
              ? componentBreakdown
              : undefined,
      };
    },
    [activeFundingSet, dataset, isPko, metric],
  );

  const filteredData = useMemo<BudgetData | null>(() => {
    if (!data) return null;
    const nodes = data.nodes.map(filterNode);
    const root = nodes.find((node) => node.parentId === null);
    const omitted = activeBudgetOmissions(
      data.meta.omitted,
      activeFundingSet,
      nodes,
    );
    return {
      ...data,
      meta: {
        ...data.meta,
        total: root?.amount ?? 0,
        measure: metric,
        fiscalYear: String(
          data.meta.metrics?.[metric]?.dataYear ?? data.meta.fiscalYear,
        ),
        fundingSources: [...activeFundingSources],
        omitted,
      },
      nodes,
    };
  }, [activeFundingSet, activeFundingSources, data, filterNode, metric]);

  const filteredPrevious = useMemo<BudgetData | null>(() => {
    if (!previous) return null;
    return { ...previous, nodes: previous.nodes.map(filterNode) };
  }, [filterNode, previous]);

  const entityProjection = useMemo(
    () =>
      isAlignedPpb && ppbGrouping === "entity"
        ? buildEntityProjection(filteredData)
        : EMPTY_ENTITY_PROJECTION,
    [filteredData, isAlignedPpb, ppbGrouping],
  );
  const previousEntityProjection = useMemo(
    () =>
      isAlignedPpb && ppbGrouping === "entity"
        ? buildEntityProjection(filteredPrevious)
        : EMPTY_ENTITY_PROJECTION,
    [filteredPrevious, isAlignedPpb, ppbGrouping],
  );

  useEffect(() => {
    if (filteredData) onTotalChange?.(filteredData.meta.total);
  }, [filteredData, onTotalChange]);

  const byId = useMemo(() => {
    const map: Record<string, BudgetNode> = {};
    for (const n of filteredData?.nodes ?? []) map[n.id] = n;
    return map;
  }, [filteredData]);

  const childrenOf = useMemo(() => {
    const map: Record<string, BudgetNode[]> = {};
    for (const n of filteredData?.nodes ?? []) {
      if (n.parentId) (map[n.parentId] ??= []).push(n);
    }
    for (const list of Object.values(map))
      list.sort((a, b) => b.amount - a.amount);
    return map;
  }, [filteredData]);

  // The chart responds to the RB/OA/XB controls, but the sidebar is a stable
  // reference view: it always receives every published funding source.
  const sidebarNodes = useMemo(() => {
    const sourceNodes = (data?.nodes ?? []).map((node) => {
      const metricValues = node.metricValues?.[metric];
      if (metricValues && Object.keys(metricValues).length > 0) {
        return {
          ...node,
          values: metricValues,
          amount: Object.values(metricValues).reduce(
            (sum, value) => sum + value,
            0,
          ),
          breakdown: undefined,
        };
      }
      if (dataset.startsWith("budget-ppb")) {
        // No value for this stage: "Not published", never "$0".
        return {
          ...node,
          values: {},
          amount: 0,
          notPublished: true,
          breakdown: undefined,
        };
      }
      return isPko && Object.keys(node.values ?? {}).length === 0
        ? { ...node, values: { other_assessed: node.amount } }
        : node;
    });
    const fullSourceProjection =
      data && isAlignedPpb && ppbGrouping === "entity"
        ? buildEntityProjection({ ...data, nodes: sourceNodes })
        : EMPTY_ENTITY_PROJECTION;
    return [...sourceNodes, ...fullSourceProjection.sidebarNodes];
  }, [data, dataset, isAlignedPpb, isPko, metric, ppbGrouping]);
  const sidebarById = useMemo(
    () =>
      Object.fromEntries(sidebarNodes.map((node) => [node.id, node])) as Record<
        string,
        BudgetNode
      >,
    [sidebarNodes],
  );
  const sidebarChildrenOf = useMemo(() => {
    const map: Record<string, BudgetNode[]> = {};
    for (const node of sidebarNodes) {
      if (node.parentId) (map[node.parentId] ??= []).push(node);
    }
    // Rows below a budget unit follow the printed order of the fascicle, so
    // that Programme of work stays between Executive direction and Programme
    // support, and subprogrammes stay in number order. Other lists, such as
    // the budget units of a section, go by amount.
    // Positions must also be distinct: an entity view can put the rows of
    // several budget units under one row, and their positions then clash.
    for (const list of Object.values(map))
      list.sort(
        list.every((node) => node.order !== undefined) &&
          new Set(list.map((node) => node.order)).size === list.length
          ? (a, b) => a.order! - b.order!
          : (a, b) => b.amount - a.amount,
      );
    return map;
  }, [sidebarNodes]);

  const previousAmounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const n of filteredPrevious?.nodes ?? []) map[n.id] = n.amount;
    for (const n of previousEntityProjection.partNodes) map[n.id] = n.amount;
    for (const n of previousEntityProjection.nodes) map[n.id] = n.amount;
    return map;
  }, [filteredPrevious, previousEntityProjection]);

  const entityPlacements = useMemo(() => {
    const placements: Record<string, Set<string>> = {};
    for (const node of filteredData?.nodes ?? []) {
      if (node.tier !== "budget_unit" || !node.entity || node.amount <= 0)
        continue;
      const key = node.entity.acronym ?? node.entity.name;
      // Catch-all accounting rows are not organizations and must not receive
      // the marker used for real entities funded through several sections.
      if (key.trim().toUpperCase() === "OTHER") continue;
      (placements[key] ??= new Set()).add(node.parentId ?? node.id);
    }
    return placements;
  }, [filteredData]);

  // Resolve only a still-current deep link once its data is there. A closed
  // sidebar must not be reopened by a pending request when the year changes.
  useEffect(() => {
    if (!pendingDeepLink) return;
    const prefix = `#${hashPrefix}=`;
    if (
      !window.location.hash.startsWith(prefix) ||
      decodeURIComponent(window.location.hash.slice(prefix.length)) !==
        pendingDeepLink
    ) {
      setPendingDeepLink(null);
      return;
    }
    // The panel opens at once and follows the global year: an item that the
    // year does not print keeps its panel open with a notice.
    setSelectedId(pendingDeepLink);
    setPendingDeepLink(null);
  }, [pendingDeepLink, setPendingDeepLink, hashPrefix]);

  const { bands } = useMemo(() => {
    const empty = { bands: [] as Band[], drawnTotal: 0 };
    if (!filteredData) return empty;

    const tileOf = (node: BudgetNode, caption: string): Tile => ({
      node,
      caption,
      variance: percentChange(node.amount, previousAmounts[node.id]),
      appearsInMultipleLocations: node.entity
        ? (entityPlacements[node.entity.acronym ?? node.entity.name]?.size ??
            1) > 1
        : false,
    });

    const built: Band[] = [];

    if (!isPko) {
      const root = filteredData.nodes.find((node) => node.parentId === null);
      if (
        root &&
        Math.abs(root.breakdown?.difference ?? 0) > BUDGET_ROUNDING_TOLERANCE
      ) {
        const tile = tileOf(root, root.label);
        return {
          bands: [
            {
              key: root.id,
              caption: "",
              name: root.label,
              total: root.amount,
              variance: tile.variance,
              groups: [{ key: root.id, total: root.amount, tiles: [tile] }],
              colors: BAND_PALETTE[0],
            },
          ],
          drawnTotal: root.amount,
        };
      }
      if (isAlignedPpb && ppbGrouping === "entity") {
        const parts = [...entityProjection.partNodes].sort(
          (a, b) =>
            (budgetPartStyles[a.code ?? ""]?.order ?? 999) -
            (budgetPartStyles[b.code ?? ""]?.order ?? 999),
        );
        for (const [index, part] of parts.entries()) {
          const groups = entityProjection.nodes
            .filter((node) => node.parentId === part.id && node.amount > 0)
            .map((node) => {
              const tile = tileOf(
                node,
                node.entity?.acronym ?? node.entity?.name ?? node.label,
              );
              return { key: node.id, total: node.amount, tiles: [tile] };
            })
            .sort((a, b) => b.total - a.total);
          if (groups.length === 0) continue;
          const total = groups.reduce((sum, group) => sum + group.total, 0);
          const code = part.code ?? "";
          built.push({
            key: part.id,
            caption: code,
            name: part.label,
            total,
            variance: percentChange(part.amount, previousAmounts[part.id]),
            groups,
            colors:
              PART_BAND_COLORS[code] ??
              BAND_PALETTE[index % BAND_PALETTE.length],
          });
        }
        return {
          bands: built,
          drawnTotal: built.reduce((sum, band) => sum + band.total, 0),
        };
      }
      if (isTrustFund && trustFundLevel === "fund") {
        const entityNodes = filteredData.nodes.filter(
          (node) => node.tier === "budget_unit",
        );
        const groups = entityNodes
          .map((entityNode) => {
            const tiles = (childrenOf[entityNode.id] ?? [])
              .filter((node) => node.tier === "detail" && node.amount > 0)
              .map((node) => tileOf(node, node.label))
              .sort((a, b) => b.node.amount - a.node.amount);
            return {
              key: entityNode.id,
              total: tiles.reduce((sum, tile) => sum + tile.node.amount, 0),
              tiles,
            };
          })
          .filter((group) => group.total > 0)
          .sort((a, b) => b.total - a.total);
        const total = groups.reduce((sum, group) => sum + group.total, 0);
        if (total <= 0) return empty;
        return {
          bands: [
            {
              key: "individual-trust-funds",
              caption: "",
              name: "Individual trust funds",
              total,
              variance: null,
              groups,
              colors: BAND_PALETTE[0],
            },
          ],
          drawnTotal: total,
        };
      }
      // Part -> budget section. Section labels and entity labels stay in
      // separate views, so a tile never changes from a section name to an
      // organization acronym merely because another edition has richer entity
      // evidence.
      const parts = filteredData.nodes
        .filter((n) => n.tier === "part")
        .sort(
          (a, b) =>
            (budgetPartStyles[a.code ?? ""]?.order ?? 999) -
            (budgetPartStyles[b.code ?? ""]?.order ?? 999),
        );
      for (const [index, part] of parts.entries()) {
        const groups: Group[] = [];
        if (
          Math.abs(part.breakdown?.difference ?? 0) > BUDGET_ROUNDING_TOLERANCE
        ) {
          const tile = tileOf(part, part.label);
          const code = part.code ?? "";
          built.push({
            key: part.id,
            caption: code,
            name: part.label,
            total: part.amount,
            variance: tile.variance,
            groups: [{ key: part.id, total: part.amount, tiles: [tile] }],
            colors:
              PART_BAND_COLORS[code] ??
              BAND_PALETTE[index % BAND_PALETTE.length],
          });
          continue;
        }
        for (const section of childrenOf[part.id] ?? []) {
          const tiles =
            section.amount > 0 ? [tileOf(section, section.label)] : [];
          if (tiles.length === 0) continue;
          groups.push({
            key: section.id,
            total: tiles.reduce((s, t) => s + t.node.amount, 0),
            tiles: tiles.sort((a, b) => b.node.amount - a.node.amount),
          });
        }
        if (groups.length === 0) continue;
        const total = groups.reduce((s, g) => s + g.total, 0);
        const code = part.code ?? "";
        built.push({
          key: part.id,
          caption: code,
          name: part.label,
          total,
          variance: percentChange(part.amount, previousAmounts[part.id]),
          groups: groups.sort((a, b) => b.total - a.total),
          colors:
            PART_BAND_COLORS[code] ?? BAND_PALETTE[index % BAND_PALETTE.length],
        });
      }
      return {
        bands: built,
        drawnTotal: built.reduce((s, b) => s + b.total, 0),
      };
    }

    // Audited peacekeeping has mission totals but no cost-class hierarchy. Use
    // the same band renderer, with one shaded mission tile in each band.
    const detailedItems = filteredData.nodes.filter(
      (n) => n.kind === "item" && n.amount > 0,
    );
    if (detailedItems.length === 0) {
      const missions = filteredData.nodes
        .filter((n) => n.kind === "mission" && n.amount > 0)
        .sort((a, b) => b.amount - a.amount);
      for (const [index, mission] of missions.entries()) {
        const tile = tileOf(mission, mission.code ?? mission.label);
        built.push({
          key: mission.id,
          caption: "",
          name: mission.code ?? mission.label,
          total: mission.amount,
          variance: tile.variance,
          groups: [{ key: mission.id, total: mission.amount, tiles: [tile] }],
          colors: BAND_PALETTE[index % BAND_PALETTE.length],
        });
      }
      return {
        bands: built,
        drawnTotal: built.reduce((sum, band) => sum + band.total, 0),
      };
    }

    // Detailed peacekeeping: cost items banded by mission or by cost class,
    // and grouped by the other one.
    const items = detailedItems;
    const missionTotals: Record<string, number> = {};
    for (const n of filteredData.nodes) {
      if (n.kind === "mission") missionTotals[n.code ?? n.id] = n.amount;
    }
    const missionOrder = Object.keys(missionTotals).sort(
      (a, b) => missionTotals[b] - missionTotals[a],
    );

    const nest: Record<string, Record<string, Tile[]>> = {};
    for (const item of items) {
      const bandKey = lens === "mission" ? item.mission : item.costClass;
      const groupKey = lens === "mission" ? item.costClass : item.mission;
      if (!bandKey || !groupKey) continue;
      ((nest[bandKey] ??= {})[groupKey] ??= []).push(tileOf(item, item.label));
    }

    const bandKeys =
      lens === "mission" ? missionOrder : Object.keys(costClassStyles);
    for (const [index, bandKey] of bandKeys.entries()) {
      const groupsOf = nest[bandKey];
      if (!groupsOf) continue;
      const groups = Object.entries(groupsOf)
        .map(([key, tiles]) => ({
          key,
          total: tiles.reduce((s, t) => s + t.node.amount, 0),
          tiles: tiles.sort((a, b) => b.node.amount - a.node.amount),
        }))
        .sort((a, b) => b.total - a.total);
      const total = groups.reduce((s, g) => s + g.total, 0);
      if (total <= 0) continue;
      const missionNode = filteredData.nodes.find(
        (n) => n.kind === "mission" && n.code === bandKey,
      );
      built.push({
        key: bandKey,
        caption: "",
        name:
          lens === "mission"
            ? bandKey
            : (costClassStyles[bandKey]?.label ?? bandKey),
        total,
        variance:
          lens === "mission" && missionNode
            ? percentChange(missionNode.amount, previousAmounts[missionNode.id])
            : null,
        groups,
        colors:
          lens === "mission"
            ? BAND_PALETTE[index % BAND_PALETTE.length]
            : (COST_CLASS_BAND_COLORS[bandKey] ??
              BAND_PALETTE[index % BAND_PALETTE.length]),
      });
    }

    return { bands: built, drawnTotal: built.reduce((s, b) => s + b.total, 0) };
  }, [
    filteredData,
    entityProjection.nodes,
    entityProjection.partNodes,
    isAlignedPpb,
    isPko,
    isTrustFund,
    trustFundLevel,
    lens,
    childrenOf,
    previousAmounts,
    entityPlacements,
    ppbGrouping,
  ]);

  // Band heights, in percent of the canvas. The gaps come out of the height
  // before it is shared out, or the bands would add up to more than the canvas.
  const bandLayout = useMemo(() => {
    const total = bands.reduce((s, b) => s + b.total, 0);
    if (total <= 0) return [];
    const gapPercent = (BAND_GAP / canvasHeight) * 100;
    const drawable = 100 - gapPercent * Math.max(0, bands.length - 1);
    let currentY = 0;
    return bands.map((band, i) => {
      const height = (band.total / total) * drawable;
      const startY = currentY;
      currentY += height + (i < bands.length - 1 ? gapPercent : 0);
      return { band, startY, height };
    });
  }, [bands, canvasHeight]);

  const labelPositions = useMemo(
    () => layoutBandLabels(bandLayout, canvasHeight),
    [bandLayout, canvasHeight],
  );

  const openSidebar = useCallback(
    (id: string) => {
      setSelectedId(id);
      replaceToSidebar(hashPrefix, id);
    },
    [hashPrefix],
  );

  const handleTileClick = (tile: Tile) => {
    if (isMobile) {
      // Touch has no hover: the first tap shows the figures, the sheet opens the
      // sidebar.
      setTooltip(
        tooltip?.tile.node.id === tile.node.id
          ? null
          : { x: window.innerWidth / 2, y: window.innerHeight / 2, tile },
      );
      setHovered(tile.node.id);
      return;
    }
    openSidebar(tile.node.id);
  };

  const meta = filteredData?.meta;
  // Years without entity attribution (before the annual report data start)
  // have no entity grouping; they show the schedule groups only.
  const trustFundEntityGrouping = meta?.entityAttribution !== false;
  const trustFundGrouping: TrustFundGrouping = trustFundEntityGrouping
    ? chosenTrustFundGrouping
    : "group";
  let selected = selectedId ? sidebarById[selectedId] : null;
  // UNEP printed groups expand within their entity panel, including when an
  // older group hash is encountered; they do not open standalone sidebars.
  while (selected?.detailGrouping && selected.parentId)
    selected = sidebarById[selected.parentId];
  const usesSharedProgrammeBudget = !isPko && !isTrustFund;
  const resolveYearNodes = useCallback(
    (yearData: BudgetData) => [
      ...yearData.nodes,
      ...buildEntityProjection(yearData).sidebarNodes,
    ],
    [],
  );
  const calendarYear = keyedByCycleStart
    ? peacekeepingCalendarYear(year)
    : year;
  const calendarYears = keyedByCycleStart
    ? years.map(peacekeepingCalendarYear)
    : years;
  const yearKind = isPko ? "peacekeeping" : "calendar";
  // Never substitute another year: name the years (or stages) with data.
  const missingNotice = hasYear ? undefined : stage && stages ? (
    <StageNotice
      year={calendarYear}
      stage={stage}
      stages={stages}
      kind={yearKind}
    />
  ) : (
    <YearNotice
      year={calendarYear}
      years={calendarYears}
      kind={yearKind}
      what={
        isTrustFund
          ? "Trust fund data"
          : isPko
            ? "Peacekeeping budget data"
            : "Programme budget data"
      }
    />
  );
  const panelReady = hasYear && !waitingForData && !!filteredData;
  const closePanel = () => {
    setSelectedId(null);
    setPendingDeepLink(null);
    clearSidebarHash();
  };
  const panel = selectedId && (
    <BudgetSidebar
      id={selected?.id ?? selectedId}
      view={usesSharedProgrammeBudget ? ppbGrouping : undefined}
      node={panelReady ? (selected ?? null) : null}
      parent={
        panelReady && selected?.parentId ? sidebarById[selected.parentId] : null
      }
      childrenByParent={sidebarChildrenOf}
      meta={panelReady ? filteredData.meta : null}
      unavailable={missingNotice}
      hashPrefix={hashPrefix}
      dataset={dataset}
      years={years}
      kind={yearKind}
      toCalendarYear={keyedByCycleStart ? peacekeepingCalendarYear : undefined}
      calendarYear={calendarYear}
      resolveYearNodes={
        usesSharedProgrammeBudget && ppbGrouping === "entity"
          ? resolveYearNodes
          : undefined
      }
      onClose={closePanel}
    />
  );
  const hasCostClassDetail =
    filteredData?.nodes.some((node) => node.kind === "item") ?? true;
  const hasSplitEntities = Object.values(entityPlacements).some(
    (placements) => placements.size > 1,
  );
  const fundingLabel = useCallback(
    (key: string) =>
      meta?.fundingLabels?.[key] ??
      FUNDING_SOURCES[key as BudgetFundingSource]?.label ??
      key,
    [meta?.fundingLabels],
  );
  const metricDefinition = meta?.metrics?.[metric];

  const usesSharedTrustFundExpenses = isTrustFund && trustFundLevel === "fund";
  const usesSharedTreemap =
    usesSharedProgrammeBudget || usesSharedTrustFundExpenses;
  const scheduleGroups = useMemo(
    () =>
      filteredData && usesSharedTrustFundExpenses
        ? trustFundScheduleGroups(filteredData)
        : [],
    [filteredData, usesSharedTrustFundExpenses],
  );

  const exceeding = useMemo(
    () =>
      filteredData && usesSharedProgrammeBudget
        ? exceedingParents(filteredData.nodes)
        : [],
    [filteredData, usesSharedProgrammeBudget],
  );
  const sharedRows = useMemo<SharedBudgetRow[]>(() => {
    if (!filteredData || !usesSharedTreemap) return [];

    const leaf = (
      node: BudgetNode,
      label: string,
      color: string,
      sidebarNodeId = node.id,
      key = node.id,
      note?: string,
    ): GroupedTreemapLeaf<SharedBudgetLeafData, BudgetFundingSource> & {
      layoutValue: number;
    } => ({
      key,
      label,
      listNote: note?.startsWith("Expenses before eliminations")
        ? "Expenses before eliminations."
        : note,
      value: node.amount,
      valueLabel: formatBudgetNode(node),
      layoutValue: node.amount,
      color,
      data: { node, sidebarNodeId, note },
      // Signed: the tooltip lists every source; the tile draws the positive
      // ones only.
      segments: signedFundingValues(node).map(({ key: source, value }) => ({
        key: source,
        label: fundingLabel(source),
        valueLabel: formatBudgetFunding(node, source),
        value,
        color: fundingShade(color, source),
        data: source,
      })),
      onActivate: () => openSidebar(sidebarNodeId),
    });

    if (usesSharedTrustFundExpenses) {
      return (
        filteredData.meta.sourceGroups ?? [
          {
            id: "volume_i",
            label: "UN Secretariat trust-fund schedules",
            amount: filteredData.meta.total,
          },
        ]
      )
        .filter((group) =>
          trustFundSources.includes(group.id as TrustFundSourceGroup),
        )
        .flatMap((group): SharedBudgetRow[] => {
          if (group.id === "volume_i" && trustFundGrouping === "group") {
            return scheduleGroups.map((heading) => {
              const color = TRUST_FUND_GROUP_COLORS[heading.code] ?? "#495057";
              const amount = heading.funds.reduce(
                (sum, fund) => sum + fund.amount,
                0,
              );
              return {
                key: `schedule-group:${heading.code}`,
                label: heading.label,
                value: amount,
                valueLabel: formatBudget(amount),
                color,
                leaves: heading.funds
                  .filter((fund) => fund.amount > 0)
                  .sort((a, b) => b.amount - a.amount)
                  .map((fund) => leaf(fund, fund.label, color)),
              };
            });
          }
          const color =
            TRUST_FUND_SOURCE_COLORS[group.id as TrustFundSourceGroup];
          const entities = filteredData.nodes.filter(
            (node) =>
              node.tier === "budget_unit" &&
              (node.sourceGroup ?? "volume_i") === group.id,
          );
          const subgroups = entities
            .map((entity) => {
              const funds = (childrenOf[entity.id] ?? []).filter(
                (node) => node.tier === "detail" && node.amount > 0,
              );
              const showsFundGroups =
                entity.xbEntity === "UNEP" || entity.xbEntity === "UN-HABITAT";
              const gross = funds.reduce((sum, fund) => sum + fund.amount, 0);
              const leaves = entity.chartAsAggregate
                ? showsFundGroups && gross > 0
                  ? funds.map((fund) => ({
                      ...leaf(
                        fund,
                        fund.label,
                        color,
                        entity.id,
                        fund.id,
                        "Expenses before eliminations. The tile’s relative share divides the entity total.",
                      ),
                      layoutValue: (fund.amount / gross) * entity.amount,
                    }))
                  : [
                      {
                        ...leaf(
                          entity,
                          entity.entity?.acronym ?? entity.label,
                          color,
                        ),
                        textColor: "transparent",
                      },
                    ]
                : funds.map((fund) => leaf(fund, fund.label, color));
              if (
                !entity.chartAsAggregate &&
                funds.reduce((sum, fund) => sum + fund.amount, 0) <
                  entity.amount
              ) {
                const remainder = remainderNode(
                  entity,
                  funds,
                  `${entity.id}::unassigned-funds`,
                  "Not assigned to an individual trust fund",
                );
                leaves.push(
                  leaf(
                    remainder,
                    remainder.label,
                    color,
                    entity.id,
                    remainder.id,
                    remainder.note,
                  ),
                );
              }
              return {
                key: entity.id,
                label: entity.chartAsAggregate
                  ? `${entity.entity?.acronym ?? entity.code ?? entity.label} ${formatBudget(entity.amount)}`
                  : (entity.entity?.acronym ?? entity.code ?? entity.label),
                data: entity,
                // Let small entity headings appear when their displayed group
                // has room. Keep meaningful groups
                // labelled on desktop even when their shape is short.
                labelVisibility:
                  !isMobile && entity.amount >= (group.amount ?? 0) * 0.0125
                    ? ("visible" as const)
                    : ("auto" as const),
                leaves,
              };
            })
            .filter((subgroup) => subgroup.leaves.length > 0)
            .sort(
              (a, b) =>
                b.leaves.reduce((sum, item) => sum + item.value, 0) -
                  a.leaves.reduce((sum, item) => sum + item.value, 0) ||
                a.label.localeCompare(b.label),
            );
          // By entity: each Secretariat entity is a group with its label
          // above its funds, as on the other treemaps. Small entities merge
          // into "Other (n)", which zooms in.
          if (group.id === "volume_i") {
            return subgroups.map((subgroup) => ({
              key: `entity:${subgroup.key}`,
              label: subgroup.label,
              value: subgroup.data.amount,
              color,
              data: subgroup.data,
              leaves: subgroup.leaves,
            }));
          }
          return [
            {
              key: group.id,
              label: group.label,
              value: group.amount ?? 0,
              color,
              subgroups,
            } satisfies SharedBudgetRow,
          ];
        })
        .filter((row) => row.leaves?.length || row.subgroups?.length);
    }

    const root = filteredData.nodes.find((node) => node.parentId === null);
    if (!root || root.amount <= 0) return [];
    if (Math.abs(root.breakdown?.difference ?? 0) > BUDGET_ROUNDING_TOLERANCE) {
      const color = BAND_PALETTE[0].bg;
      return [
        {
          key: root.id,
          label: root.label,
          color,
          data: root,
          leaves: [leaf(root, root.label, color)],
        },
      ];
    }

    const parts = filteredData.nodes
      .filter((node) => node.tier === "part" && node.amount > 0)
      .sort(
        (a, b) =>
          (budgetPartStyles[a.code ?? ""]?.order ?? 999) -
            (budgetPartStyles[b.code ?? ""]?.order ?? 999) ||
          a.label.localeCompare(b.label),
      );
    const rows: SharedBudgetRow[] = [];

    for (const [index, part] of parts.entries()) {
      const color =
        PART_BAND_COLORS[part.code ?? ""]?.bg ??
        BAND_PALETTE[index % BAND_PALETTE.length].bg;
      const sections = (childrenOf[part.id] ?? []).filter(
        (node) => node.tier === "section" && node.amount > 0,
      );
      const sectionTotal = sections.reduce(
        (sum, section) => sum + section.amount,
        0,
      );

      const subgroups = sections.flatMap((section) => {
        const sectionLabel = `Section ${section.code ?? ""}: ${section.label}`;
        if (ppbGrouping === "section") {
          return [
            {
              key: section.id,
              label: sectionLabel,
              data: section,
              labelVisibility: "tooltip-only" as const,
              leaves: [leaf(section, section.label, color)],
            },
          ];
        }

        // A section with an evidenced owner belongs wholly to that entity.
        // Retain the section as the invisible intermediate grouping.
        if (section.entity?.relationship === "section_owner") {
          return [
            {
              key: section.id,
              label: sectionLabel,
              data: section,
              labelVisibility: "tooltip-only" as const,
              leaves: [
                leaf(
                  section,
                  section.entity.acronym ?? section.entity.name,
                  color,
                ),
              ],
            },
          ];
        }

        const units = (childrenOf[section.id] ?? []).filter(
          (node) => node.tier === "budget_unit" && node.amount > 0,
        );
        const unitTotal = units.reduce((sum, unit) => sum + unit.amount, 0);
        type SharedLeaf = ReturnType<typeof leaf>;
        const leaves: SharedLeaf[] = [];
        // A unit without an entity whose printed rows each name one (the
        // special political missions) is drawn as those rows. They form their
        // own block in the section, so they stay together; the block has no
        // visible label, and the tooltip names it.
        const blocks: { unit: BudgetNode; leaves: SharedLeaf[] }[] = [];
        for (const unit of units) {
          const rows = entityRowsBelow(unit, childrenOf);
          if (rows) {
            blocks.push({
              unit,
              leaves: rows.map((step) => {
                if ("row" in step) {
                  return leaf(
                    step.row,
                    unitCaption(step.row, undefined),
                    color,
                    step.row.id,
                    `${section.id}::${step.row.id}`,
                  );
                }
                const remainder = remainderNode(
                  step.remainderOf,
                  step.rows,
                  `${step.remainderOf.id}::unassigned-entity`,
                  "Not itemized in the source",
                );
                return leaf(
                  remainder,
                  remainder.label,
                  color,
                  step.remainderOf.id,
                  `${section.id}::${remainder.id}`,
                  remainder.note,
                );
              }),
            });
            continue;
          }
          leaves.push(
            leaf(
              unit,
              unitCaption(unit, section),
              color,
              unit.id,
              `${section.id}::${unit.id}`,
            ),
          );
        }
        const unitLayout = childLayout(
          section.amount,
          units.map((unit) => unit.amount),
        );
        if (unitLayout.drawResidual) {
          const remainder = remainderNode(
            section,
            units,
            `${section.id}::unassigned-entity`,
            unitTotal === 0
              ? "Not assigned to a single entity"
              : "Not itemized in the source",
          );
          leaves.push(
            leaf(
              remainder,
              remainder.label,
              color,
              section.id,
              remainder.id,
              remainder.note,
            ),
          );
        }
        // Units keep their true share; a residual has its own tile.
        const scaled = (items: SharedLeaf[]) =>
          items.map((item) => ({
            ...item,
            layoutValue: item.data?.node.isRemainder
              ? item.value
              : item.value * unitLayout.scale,
          }));
        return [
          {
            key: section.id,
            label: sectionLabel,
            data: section,
            labelVisibility: "tooltip-only" as const,
            leaves: scaled(leaves),
          },
          ...blocks.map((block) => ({
            key: `${section.id}::${block.unit.id}`,
            label: `${sectionLabel} › ${block.unit.label}`,
            data: section,
            labelVisibility: "tooltip-only" as const,
            leaves: scaled(block.leaves),
          })),
        ].filter((subgroup) => subgroup.leaves.length > 0);
      });

      const sectionLayout = childLayout(
        part.amount,
        sections.map((section) => section.amount),
      );
      if (sectionLayout.drawResidual) {
        const remainder = remainderNode(
          part,
          sections,
          `${part.id}::unassigned-section`,
          sectionTotal === 0
            ? "Not assigned to a budget section"
            : "Not itemized in the source",
        );
        subgroups.push({
          key: remainder.id,
          label: remainder.label,
          data: part,
          labelVisibility: "tooltip-only",
          leaves: [
            leaf(
              remainder,
              remainder.label,
              color,
              part.id,
              remainder.id,
              remainder.note,
            ),
          ],
        });
      }

      rows.push({
        key: part.id,
        label: `${part.code ? `Part ${part.code}: ` : ""}${part.label}`,
        value: part.amount,
        color,
        data: part,
        subgroups: subgroups.map((subgroup) => ({
          ...subgroup,
          leaves: subgroup.leaves.map((item) => ({
            ...item,
            layoutValue:
              item.key === `${part.id}::unassigned-section`
                ? item.layoutValue
                : item.layoutValue * sectionLayout.scale,
          })),
        })),
      });
    }

    return rows;
  }, [
    childrenOf,
    filteredData,
    fundingLabel,
    openSidebar,
    ppbGrouping,
    usesSharedTreemap,
    usesSharedTrustFundExpenses,
    trustFundSources,
    trustFundGrouping,
    scheduleGroups,
    isMobile,
  ]);

  // Programme budget: tile keys are not the panel ids (a unit's tile key
  // names its section too). The open panel marks the tile that opened it:
  // the tile with its id as key, else the tile of its node, else a tile that
  // opens it (such as a residual tile of a section).
  const programmeSelectedKey = useMemo(() => {
    if (!usesSharedProgrammeBudget || !selected) return null;
    const leaves = sharedRows.flatMap((row) => [
      ...(row.leaves ?? []),
      ...(row.subgroups ?? []).flatMap((subgroup) => subgroup.leaves),
    ]);
    return (
      (
        leaves.find((item) => item.key === selected.id) ??
        leaves.find((item) => item.data?.node.id === selected.id) ??
        leaves.find((item) => item.data?.sidebarNodeId === selected.id)
      )?.key ?? null
    );
  }, [usesSharedProgrammeBudget, selected, sharedRows]);

  const accountingNodes = (filteredData?.nodes ?? []).filter((node) =>
    usesSharedTrustFundExpenses
      ? isTrustFundAccountingNode(node) &&
        trustFundSources.includes(node.sourceGroup ?? "volume_i")
      : usesSharedProgrammeBudget
        ? node.tier === "section"
        : node.kind === "mission",
  );
  const signedFundListItems: RankedDetailItem[] = usesSharedTrustFundExpenses
    ? accountingNodes
        .filter((node) => node.amount <= 0)
        .map((node) => {
          const source = node.sourceGroup ?? "volume_i";
          const parent = node.parentId ? sidebarById[node.parentId] : undefined;
          const entity = node.chartAsAggregate ? node : parent;
          const schedule =
            source === "volume_i" && trustFundGrouping === "group"
              ? node.scheduleGroup
              : undefined;
          const entityRow =
            !schedule && source === "volume_i" && entity
              ? {
                  key: `entity:${entity.id}`,
                  label: entity.entity?.acronym ?? entity.code ?? entity.label,
                }
              : undefined;
          const group = schedule
            ? { key: `schedule-group:${schedule.code}`, label: schedule.label }
            : (entityRow ?? {
                key: source,
                label:
                  meta?.sourceGroups?.find((item) => item.id === source)
                    ?.label ?? "UN Secretariat trust-fund schedules",
              });
          return {
            id: node.id,
            selected: node.id === selectedId,
            label: node.label,
            amount: node.amount,
            value: formatBudgetNode(node),
            description: schedule ? parent?.label : undefined,
            group,
            subgroup:
              !schedule && !entityRow && entity
                ? {
                    key: entity.id,
                    label:
                      entity.entity?.acronym ?? entity.code ?? entity.label,
                  }
                : undefined,
            color: schedule
              ? (TRUST_FUND_GROUP_COLORS[schedule.code] ?? "#495057")
              : TRUST_FUND_SOURCE_COLORS[source],
            onOpen: () => openSidebar(node.id),
          };
        })
    : [];
  const signedBudgetTotal = !usesSharedTrustFundExpenses
    ? (filteredData?.meta.total ?? 0)
    : accountingNodes.reduce((sum, node) => sum + node.amount, 0);

  const sharedProgrammeSummaries = (() => {
    if (usesSharedTrustFundExpenses) {
      const groups = (
        meta?.sourceGroups ?? [
          {
            id: "volume_i",
            label: "UN Secretariat trust-fund schedules",
            amount: meta?.total ?? null,
          },
        ]
      ).filter((group) =>
        trustFundSources.includes(group.id as TrustFundSourceGroup),
      );
      const total = accountingNodes.reduce((sum, node) => sum + node.amount, 0);
      return [
        {
          key: "total",
          label:
            "Expenditure" +
            (SHOW_ADDITIONAL_TRUST_FUNDS ? " (unconsolidated)" : ""),
          value:
            groups.length > 0 &&
            groups.every((group) => group.amount === null) ? (
              "Not available"
            ) : (
              <Tooltip
                interactive
                width={380}
                content={
                  <div className="space-y-2 text-start font-normal">
                    <p>
                      Calculated sum of the fund expenses in this view. The
                      source pages show the individual amounts.
                    </p>
                    <SourceReferenceLinks
                      references={accountingNodes.flatMap((node) =>
                        collectBudgetNodeSources(node),
                      )}
                    />
                  </div>
                }
              >
                <span
                  tabIndex={0}
                  className="cursor-help"
                  {...partsAttrs(
                    partsId("budget-node", "trust-fund-view", year, total),
                    () =>
                      budgetRowsAggregate(
                        `Trust fund expenditure ${year}`,
                        total,
                        accountingNodes.map((node) => ({
                          label: node.code
                            ? `${node.code} · ${node.label}`
                            : node.label,
                          amount: node.amount,
                          references: collectBudgetNodeSources(node),
                        })),
                      ),
                  )}
                >
                  {formatBudget(total)}
                </span>
              </Tooltip>
            ),
        },
      ];
    }
    if (!usesSharedProgrammeBudget) return undefined;
    return activeFundingSources.map((source) => {
      const drawnSourceTotal = sharedRows.reduce(
        (rowSum, row) =>
          rowSum +
          (
            row.subgroups ?? [
              {
                key: `${row.key}::implicit`,
                label: row.label,
                leaves: row.leaves ?? [],
              },
            ]
          ).reduce(
            (subgroupSum, subgroup) =>
              subgroupSum +
              subgroup.leaves.reduce((leafSum, item) => {
                return (
                  leafSum +
                  (item.data?.node.values?.[source] ??
                    (source === "regular_budget"
                      ? (item.data?.node.amount ?? 0)
                      : 0))
                );
              }, 0),
            0,
          ),
        0,
      );
      const root = filteredData?.nodes.find((node) => node.parentId === null);
      const evidence = root
        ? budgetTrendSources(filteredData!.nodes, root, metric, [source])
        : uniqueBudgetSources([
            ...sharedRows.flatMap((row) =>
              (
                row.subgroups ?? [
                  {
                    key: row.key,
                    label: row.label,
                    leaves: row.leaves ?? [],
                  },
                ]
              ).flatMap((subgroup) =>
                subgroup.leaves.flatMap((item) =>
                  item.data?.node
                    ? budgetTrendSources(
                        filteredData?.nodes ?? [],
                        item.data.node,
                        metric,
                        [source],
                      )
                    : [],
                ),
              ),
            ),
            ...accountingNodes
              .filter((node) => node.amount <= 0)
              .flatMap((node) =>
                budgetTrendSources(filteredData?.nodes ?? [], node, metric, [
                  source,
                ]),
              ),
          ]);
      const amount = root?.values?.[source] ?? drawnSourceTotal;
      const chf = source === "extrabudgetary" ? root?.chf : undefined;
      const value = !evidence.length ? "Not available" : formatBudget(amount);
      return {
        key: source,
        label: fundingLabel(source),
        value: (
          <Tooltip
            interactive
            width={380}
            content={
              <div className="space-y-2 text-start font-normal">
                <p className="font-medium">
                  {year} · {fundingLabel(source)}
                </p>
                {!evidence.length ? (
                  <p>
                    No page-specific evidence is available for this selection.
                  </p>
                ) : evidence.some((reference) =>
                    reference.label?.includes("calculated total"),
                  ) ? (
                  <p>
                    Calculated sum of the reported rows. The source pages show
                    the component amounts.
                  </p>
                ) : null}
                <SourceCalculation
                  references={
                    chf
                      ? evidence.filter(
                          (source) =>
                            source.operand?.currency !== "CHF" &&
                            source.url !== chf.rateSource.url,
                        )
                      : evidence
                  }
                  amount={amount - (chf?.usdEquivalent ?? 0)}
                />
                {chf && <BudgetChfConversionDetails chf={chf} />}
              </div>
            }
          >
            <span
              tabIndex={0}
              className="cursor-help"
              {...(!evidence.length || !root
                ? {}
                : partsAttrs(
                    partsId(
                      "budget-calculation",
                      "ppb-view",
                      metric,
                      year,
                      source,
                      amount,
                    ),
                    () =>
                      budgetFundingAggregate(root, source, evidence, amount),
                  ))}
            >
              {value}
            </span>
          </Tooltip>
        ),
      };
    });
  })();

  const controls = (
    <div
      className={`${usesOverviewGroupLayout ? "mb-6" : "mb-3"} flex flex-col flex-wrap gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <ChartYearSelector />
        {isAlignedPpb && onPpbGroupingChange && (
          <BinaryToggle
            variant="segmented"
            label="Budget grouping"
            options={[
              { value: "entity", label: "Entities" },
              { value: "section", label: "Sections" },
            ]}
            value={ppbGrouping}
            onValueChange={(value) =>
              onPpbGroupingChange(value === "section" ? "section" : "entity")
            }
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        {!usesOverviewGroupLayout && !isAlignedPpb && (
          <span className="text-sm text-gray-500">
            {metricDefinition?.label ?? "Expenditure"}{" "}
            {metricDefinition?.dataYear ??
              meta?.fiscalYear ??
              (yearLabel ? yearLabel(year) : year)}{" "}
            · USD
          </span>
        )}
        {isPko && hasCostClassDetail && (
          <BinaryToggle
            variant="segmented"
            label="Peacekeeping grouping"
            options={[
              { value: "costClass", label: "By Cost Class" },
              { value: "mission", label: "By Mission" },
            ]}
            value={lens}
            onValueChange={(value) =>
              setLens(value === "mission" ? "mission" : "costClass")
            }
          />
        )}
      </div>
    </div>
  );

  // The year sits next to the stage toggle where the chart has one.
  const standaloneControls = (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {toolbarControls}
        <ChartYearSelector />
      </div>
      {legendControls}
    </div>
  );

  if (!hasYear) {
    return (
      <>
        {standaloneControls}
        {missingNotice}
        {panel}
      </>
    );
  }

  if (!mounted || (loading && !data)) {
    return (
      <div className="relative w-full">
        <DelayedChartLoading
          pending={loadedRequest !== `${dataset}-${year}`}
          requestKey={`${dataset}-${year}`}
        />
        {standaloneControls}
        <div
          className="flex w-full items-center justify-center bg-gray-50"
          style={{ height: `${canvasHeight}px` }}
        >
          <p className="text-sm text-gray-500">Loading…</p>
        </div>
        {panel}
      </div>
    );
  }

  if (!data || !meta) {
    return (
      <>
        <p className="text-sm text-gray-500">No budget data available.</p>
        {panel}
      </>
    );
  }

  const withheldBreakdowns = filteredData.nodes.filter(
    (node) =>
      ["whole", "part", "section"].includes(node.tier) &&
      Math.abs(node.breakdown?.difference ?? 0) > BUDGET_ROUNDING_TOLERANCE,
  ).length;
  const publishedRoot = data.nodes.find((node) => node.parentId === null);
  const headlineSources = headlineFundingSource
    ? [
        headlineFundingSource,
        ...activeFundingSources.filter(
          (source) => source !== headlineFundingSource,
        ),
      ]
    : [];
  const drawnTileCount = bands.reduce(
    (bandTotal, band) =>
      bandTotal +
      band.groups.reduce(
        (groupTotal, group) => groupTotal + group.tiles.length,
        0,
      ),
    0,
  );

  // Programme budget: which year the figures are about and which edition of
  // the proposed programme budget reports them.
  const stageSource = isAlignedPpb ? meta.metrics?.[metric] : undefined;
  const stageSentence =
    stageSource?.sourceEdition && stageSource.sourceDocument ? (
      <>
        {metric === "expenditure"
          ? `Expenditure in ${stageSource.dataYear ?? year}`
          : `${metric === "approved" ? "Approved" : "Proposed"} regular budget for ${stageSource.dataYear ?? year}`}
        , {metric === "proposed" ? "from" : "as reported in"} the proposed
        programme budget for {stageSource.sourceEdition} (
        <a
          className="underline decoration-gray-400 underline-offset-2 hover:text-un-blue"
          href={`https://docs.un.org/${stageSource.sourceDocument}`}
          target="_blank"
          rel="noreferrer"
        >
          {stageSource.sourceDocument}
        </a>
        ).
      </>
    ) : null;

  if (usesSharedTreemap) {
    const reportingSourceFilters =
      usesSharedTrustFundExpenses && SHOW_ADDITIONAL_TRUST_FUNDS ? (
        <div
          role="group"
          aria-label="Reporting source"
          className="flex flex-wrap items-center gap-2"
        >
          {meta.sourceGroups?.map((group) => (
            <LegendLabel
              key={group.id}
              label={group.label}
              color={fundingShade(
                TRUST_FUND_SOURCE_COLORS[group.id],
                "extrabudgetary",
              )}
              selected={trustFundSources.includes(group.id)}
              onToggle={() =>
                setTrustFundSources((current) =>
                  current.includes(group.id)
                    ? current.filter((source) => source !== group.id)
                    : [...current, group.id],
                )
              }
            />
          ))}
        </div>
      ) : undefined;
    const groupingControl =
      usesSharedTrustFundExpenses && trustFundEntityGrouping ? (
        <GroupBySelect<"group" | "entity">
          value={trustFundGrouping}
          options={[
            { value: "group", label: "Groups" },
            { value: "entity", label: "Entities" },
          ]}
          onChange={setTrustFundGrouping}
        />
      ) : undefined;
    // Programme budget (pilot of the site-wide controls): grouping is a
    // "Group by" segmented control after the measure, and Chart / List is a
    // small icon toggle at the very left.
    const ppbGroupingControl =
      isAlignedPpb && onPpbGroupingChange ? (
        <GroupBySelect<PpbGrouping>
          value={ppbGrouping}
          options={[
            { value: "entity", label: "Entities" },
            { value: "section", label: "Sections" },
          ]}
          onChange={onPpbGroupingChange}
        />
      ) : undefined;

    return (
      <div className="relative w-full">
        <DelayedChartLoading
          pending={loadedRequest !== `${dataset}-${year}`}
          requestKey={`${dataset}-${year}`}
        />

        {usesSharedProgrammeBudget &&
          activeFundingSet.has("extrabudgetary") && (
            <p className="mb-3 text-xs text-gray-500">
              USD equivalents; ITC expenditure reported in CHF uses the rate
              that the budget document applies to that year’s expenditure.
              Original amounts and rates are in the details.
            </p>
          )}
        {usesSharedTrustFundExpenses && (
          <div className="mb-3 space-y-1 text-sm text-gray-600">
            {meta.sourceGroups
              ?.filter(
                (group) =>
                  group.amount === null &&
                  trustFundSources.includes(group.id as TrustFundSourceGroup),
              )
              .map((group) => (
                <p key={group.id}>
                  {group.label}: data is unavailable for {year}.
                </p>
              ))}
          </div>
        )}
        <ColorKeyPanelContext.Provider value={keyPanel}>
          <GroupedTreemap<
            BudgetNode,
            BudgetNode,
            SharedBudgetLeafData,
            BudgetFundingSource
          >
            search={chartSearch}
            // With a stage toggle, the year sits next to it.
            yearControl={toolbarControls ? undefined : <ChartYearSelector />}
            narrowView="chart"
            listSegments
            listOptions={listOptions}
            otherRows={isTrustFund ? "list" : undefined}
            rows={sharedRows
              .map((row) =>
                usesSharedProgrammeBudget
                  ? colorForFundingKey(row, fundingKeyActive)
                  : row,
              )
              .map((row) => ({
                ...row,
                valueLabel: row.data
                  ? formatBudgetNode(row.data)
                  : row.valueLabel,
                subgroups: row.subgroups?.map((group) => ({
                  ...group,
                  valueLabel: group.data
                    ? formatBudgetNode(group.data)
                    : undefined,
                })),
              }))}
            additionalListItems={searchListItems(
              signedFundListItems,
              chartSearch.value,
            )}
            showRowLabels
            // Group labels sit above the tiles (row bands). Trust funds: largest
            // group first; small groups merge into "Other (n)", which zooms in.
            // Programme budget: budget parts keep their order in ordered bands.
            rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
            selectedId={
              usesSharedTrustFundExpenses ? selectedId : programmeSelectedKey
            }
            layout={
              usesSharedTrustFundExpenses
                ? { rowOrder: "value-desc", rowGap: 3 }
                : usesSharedProgrammeBudget
                  ? {
                      rowOrder: "input",
                      orderedBands: true,
                      minBandHeight: 28,
                      rowGap: 3,
                    }
                  : undefined
            }
            // One row: Chart / List as a small icon toggle at the very left,
            // then the measure, "Group by" and the filters. An open color key
            // appears below the row; the reporting sources sit below it.
            leadingControls={
              toolbarControls ||
              ppbGroupingControl ||
              groupingControl ||
              filterRow ? (
                <>
                  {toolbarControls}
                  {toolbarControls && <ChartYearSelector />}
                  {ppbGroupingControl}
                  {groupingControl}
                  {filterRow}
                </>
              ) : undefined
            }
            viewControlPlacement="start"
            controlsClassName={CONTROL_ROW_CLASS}
            secondaryControls={
              <>
                {stageSentence && (
                  <p className="mt-2 text-sm text-gray-600">{stageSentence}</p>
                )}
                {legendControls && <div className="mt-3">{legendControls}</div>}
                <div ref={setKeyPanel} />
                {reportingSourceFilters && (
                  <div className="mt-3">{reportingSourceFilters}</div>
                )}
              </>
            }
            summaries={sharedProgrammeSummaries}
            totalLabel="Total"
            plotClassName={BIG_CHART_HEIGHT_CLASS}
            showLeafValues
            formatValue={(value) => formatBudget(value)}
            formatAccessibleValue={(value) => formatBudget(value)}
            emptyContent={
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                {usesSharedTrustFundExpenses && trustFundSources.length === 0
                  ? "Select at least one reporting source."
                  : activeFundingSources.length === 0
                    ? "Select at least one funding source."
                    : "No budget value is available for the selected controls."}
              </div>
            }
          />
        </ColorKeyPanelContext.Provider>
        {exceeding.length > 0 && (
          <p className="mt-2 text-sm text-gray-600">
            In the source, the items of{" "}
            {exceeding
              .map(
                (item) =>
                  `${item.label} (${formatBudget(item.excess)} more than the published total)`,
              )
              .join("; ")}{" "}
            add up to more than the published total. The chart scales these
            items down to the published total.
          </p>
        )}

        {panel}
      </div>
    );
  }

  if (bands.length === 0) {
    return (
      <div className="relative w-full">
        <DelayedChartLoading
          pending={loadedRequest !== `${dataset}-${year}`}
          requestKey={`${dataset}-${year}`}
        />
        {controls}
        <div className="flex h-64 w-full items-center justify-center bg-gray-50">
          <p className="text-sm text-gray-500">
            {activeFundingSources.length === 0
              ? "Select at least one funding source."
              : `No ${metricDefinition?.label.toLowerCase() ?? "budget value"} is available for the selected funding sources.`}
          </p>
        </div>
        {panel}
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={loadedRequest !== `${dataset}-${year}`}
        requestKey={`${dataset}-${year}`}
      />
      {!isAlignedPpb && controls}

      {headlineSources.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-3">
          {headlineSources.map((source) => (
            <div
              key={source}
              className="min-w-48 flex-1 border-l-4 border-un-blue bg-sky-50 px-4 py-3"
            >
              <p className="text-base font-semibold text-gray-900">
                {fundingLabel(source)} total
              </p>
              <p className="mt-1 text-3xl font-bold text-gray-900">
                {formatBudget(
                  publishedRoot?.metricValues?.[metric]?.[source] ??
                    publishedRoot?.values?.[source] ??
                    0,
                )}
              </p>
            </div>
          ))}
        </div>
      )}

      {withheldBreakdowns > 0 && (
        <p className="mb-3 border-l-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Open the marked tiles to see the individual amounts in the source.
          Their areas use the published total.
        </p>
      )}

      {hasSplitEntities && ppbGrouping !== "entity" && (
        <div className="mb-3 flex items-center gap-1.5 text-xs text-gray-500">
          <SplitSquareHorizontal className="h-3 w-3" />
          <span>Entity appears in multiple budget locations</span>
        </div>
      )}

      {usesOverviewGroupLayout && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
          <span>
            {drawnTileCount} tile{drawnTileCount === 1 ? "" : "s"} · tile area
            uses individual trust-fund expenditure
          </span>
        </div>
      )}

      {isAlignedPpb && controls}

      <div className="flex flex-col gap-2 lg:flex-row">
        {/* Narrow screens have no room for the name column, so the bands are
            listed above the chart, with a button that makes them tappable. */}
        <div
          className={`${usesOverviewGroupLayout ? "hidden" : "block"} space-y-2 rounded bg-gray-50 px-2 py-3 lg:hidden`}
        >
          <div>
            <div className="text-xs font-medium text-gray-700">
              {isPko
                ? hasCostClassDetail && lens === "costClass"
                  ? "Cost classes"
                  : "Missions"
                : isTrustFund
                  ? "Trust-fund expenditure"
                  : "Budget parts"}
            </div>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5">
            {bands.map((band) => (
              <div
                key={`mobile-${band.key}`}
                className="flex items-center gap-1.5"
              >
                <div
                  className="h-3 w-3 shrink-0 rounded"
                  style={{ backgroundColor: band.colors.bg }}
                />
                <span className="text-xs" style={{ color: band.colors.bg }}>
                  {band.caption ? `${band.caption}. ` : ""}
                  {band.name}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div
          className="relative w-full overflow-hidden lg:flex-1"
          style={{ height: `${canvasHeight}px` }}
        >
          {bandLayout.map(({ band, startY, height }) => {
            const bandHeightPx = (height / 100) * canvasHeight;
            const groupRects = usesOverviewGroupLayout
              ? layoutGroups(
                  band.groups.map((group) => ({
                    key: group.key,
                    total: group.total,
                  })),
                  100,
                  100,
                  0.4,
                  5,
                ).map((rect) => ({
                  ...rect,
                  data: band.groups.find((group) => group.key === rect.key)!,
                }))
              : squarifyDense<Group>(
                  band.groups.map((g) => ({ value: g.total, data: g })),
                  0,
                  0,
                  100,
                  100,
                  isMobile,
                );

            return (
              <div
                key={band.key}
                className="absolute right-0 left-0"
                style={{ top: `${startY}%`, height: `${height}%` }}
              >
                {groupRects.map((groupRect) => {
                  const group = groupRect.data;
                  const groupIndex = band.groups.findIndex(
                    (candidate) => candidate.key === group.key,
                  );
                  const groupColors = usesOverviewGroupLayout
                    ? BAND_PALETTE[
                        Math.max(0, groupIndex) % BAND_PALETTE.length
                      ]
                    : band.colors;
                  const items: TreemapItem<Tile>[] = group.tiles.map((t) => ({
                    value: t.node.amount,
                    data: t,
                  }));
                  const tileRects = squarifyDense<Tile>(
                    items,
                    0,
                    0,
                    100,
                    100,
                    usesOverviewGroupLayout ? false : isMobile,
                  );
                  const groupHeightPx = (groupRect.height / 100) * bandHeightPx;

                  return (
                    <div
                      key={`${band.key}-${group.key}`}
                      className="absolute"
                      style={{
                        left: `${groupRect.x}%`,
                        top: `${groupRect.y}%`,
                        width: `${groupRect.width}%`,
                        height: `${groupRect.height}%`,
                      }}
                    >
                      {isTrustFund && trustFundLevel === "fund" && (
                        <span
                          className="pointer-events-none absolute top-0 left-0 z-20 max-w-[60%] truncate bg-white/90 px-1.5 py-1 text-[10px] font-bold shadow-sm sm:text-xs"
                          style={{ color: groupColors.bg }}
                        >
                          {byId[group.key]?.entity?.acronym ??
                            byId[group.key]?.code ??
                            byId[group.key]?.label}
                        </span>
                      )}
                      {tileRects.map((rect) => {
                        const tile = rect.data;
                        const isHovered = hovered === tile.node.id;
                        const tileHeightPx =
                          (rect.height / 100) * groupHeightPx;
                        const tileWidthPercent =
                          (groupRect.width * rect.width) / 100;
                        const tileHeightPercent =
                          (height * groupRect.height * rect.height) / 10_000;
                        const showName = usesOverviewGroupLayout
                          ? tileWidthPercent > 4 && tileHeightPercent > 3
                          : tileHeightPx > 13 && rect.width > 2;
                        const showAmount =
                          !usesOverviewGroupLayout &&
                          tileHeightPx > 30 &&
                          rect.width > 4;
                        const caption = tile.caption;
                        const fundingValues = positiveFundingValues(tile.node);
                        const fundingTotal = fundingValues.reduce(
                          (sum, [, amount]) => sum + amount,
                          0,
                        );
                        return (
                          <div
                            key={tile.node.id}
                            data-node={tile.node.id}
                            className={`absolute overflow-hidden ${treemapTileInteractionClassName}`}
                            role="button"
                            tabIndex={0}
                            aria-label={`${caption}: ${formatBudgetNode(tile.node)}`}
                            style={{
                              left: `${rect.x}%`,
                              top: `${rect.y}%`,
                              width: `${rect.width}%`,
                              height: `${rect.height}%`,
                            }}
                            onClick={() => handleTileClick(tile)}
                            onKeyDown={(event) =>
                              activateTreemapTileOnKeyDown(event, () =>
                                openSidebar(tile.node.id),
                              )
                            }
                            onFocus={(event) => {
                              if (isMobile) return;
                              const bounds =
                                event.currentTarget.getBoundingClientRect();
                              setHovered(tile.node.id);
                              setTooltip({
                                x: bounds.left + bounds.width / 2,
                                y: bounds.top,
                                tile,
                              });
                            }}
                            onBlur={() => {
                              if (isMobile) return;
                              setHovered(null);
                              setTooltip(null);
                            }}
                            onMouseEnter={() =>
                              !isMobile && setHovered(tile.node.id)
                            }
                            onMouseMove={(e) =>
                              !isMobile &&
                              setTooltip({ x: e.clientX, y: e.clientY, tile })
                            }
                            onMouseLeave={() => {
                              if (isMobile) return;
                              setHovered(null);
                              setTooltip(null);
                            }}
                          >
                            <div
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-0 ${treemapTileFillInteractionClassName}`}
                              style={{
                                backgroundColor: usesOverviewGroupLayout
                                  ? groupColors.bg
                                  : fundingTotal > 0
                                    ? "#ffffff"
                                    : groupColors.bg,
                                filter: isHovered
                                  ? "brightness(0.9)"
                                  : undefined,
                              }}
                            >
                              {!usesOverviewGroupLayout && fundingTotal > 0 && (
                                <div className="absolute inset-0 flex flex-col">
                                  {fundingValues.map(([key, amount]) => (
                                    <div
                                      key={key}
                                      style={{
                                        height: `${(amount / fundingTotal) * 100}%`,
                                        backgroundColor: groupColors.bg,
                                        opacity:
                                          FUNDING_SHADE_OPACITY[key] ?? 0.35,
                                      }}
                                    />
                                  ))}
                                </div>
                              )}
                              {tile.node.isRemainder && (
                                <div
                                  className="pointer-events-none absolute inset-0"
                                  style={{
                                    backgroundImage:
                                      "repeating-linear-gradient(45deg, rgba(255,255,255,0.16) 0 4px, transparent 4px 8px)",
                                  }}
                                />
                              )}
                            </div>
                            <div
                              className={
                                usesOverviewGroupLayout
                                  ? "relative flex h-full w-full flex-col items-start justify-end overflow-hidden p-1.5 text-[10px] leading-tight drop-shadow-sm sm:p-2 sm:text-xs"
                                  : "relative flex h-full w-full flex-col items-start overflow-hidden px-0.5"
                              }
                            >
                              {showName && (
                                <div
                                  className={`flex w-full items-center gap-1 text-left leading-tight font-semibold text-white ${usesOverviewGroupLayout ? "" : "text-xs"}`}
                                >
                                  <span className="truncate">{caption}</span>
                                  {tile.appearsInMultipleLocations && (
                                    <SplitSquareHorizontal
                                      className="h-3 w-3 shrink-0 opacity-80"
                                      aria-label="Appears in multiple budget locations"
                                    />
                                  )}
                                  {Math.abs(
                                    tile.node.breakdown?.difference ?? 0,
                                  ) > BUDGET_ROUNDING_TOLERANCE && (
                                    <TriangleAlert
                                      className="h-3 w-3 shrink-0 text-amber-200"
                                      aria-label="See the individual amounts in the source"
                                    />
                                  )}
                                </div>
                              )}
                              {showAmount && (
                                <div className="-mt-0.5 w-full truncate text-left text-[10px] leading-tight text-white/95">
                                  {formatBudgetNode(tile.node)}{" "}
                                  {formatVariance(tile.variance)}
                                </div>
                              )}
                            </div>
                            <div
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-0 ${treemapTileBaseBorderClassName}`}
                              style={{
                                boxShadow: usesOverviewGroupLayout
                                  ? "inset 0 0 0 0.5px rgba(255, 255, 255, 0.8)"
                                  : "inset 0 0 0 0.5px rgba(255, 255, 255, 0.6)",
                              }}
                            />
                            <TreemapTileInteractionCue />
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* The band names, beside their band */}
        <div
          className={`relative w-60 shrink-0 ${usesOverviewGroupLayout ? "hidden" : "hidden lg:block"}`}
          style={{ height: `${canvasHeight}px` }}
        >
          {labelPositions.map(({ band, y, compact }) => (
            <div
              key={`label-${band.key}`}
              className={`absolute left-0 flex -translate-y-px text-xs leading-none ${compact ? "whitespace-nowrap" : ""}`}
              style={{ top: `${y}px`, color: band.colors.bg }}
            >
              {band.caption && (
                <span className="w-6 font-medium">{band.caption}.</span>
              )}
              {compact ? (
                <>
                  <span className="font-medium">{band.name}</span>
                  <span className="ml-3">
                    {byId[band.key]
                      ? formatBudgetNode(byId[band.key])
                      : formatBudget(band.total)}{" "}
                    {formatVariance(band.variance)}
                  </span>
                </>
              ) : (
                <div className="leading-tight">
                  <div className="font-medium">{band.name}</div>
                  <div className="mt-0.5">
                    {byId[band.key]
                      ? formatBudgetNode(byId[band.key])
                      : formatBudget(band.total)}{" "}
                    {formatVariance(band.variance)}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {isAlignedPpb && headlineFundingSource && (
        <p className="mt-3 text-xs text-gray-500">
          Source:{" "}
          {meta.documentUrl && meta.documentSymbol ? (
            <a
              href={meta.documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-un-blue hover:underline"
            >
              {meta.sourceEdition ? `PPB ${meta.sourceEdition} · ` : ""}
              {meta.documentSymbol}
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            "budget fascicles"
          )}
        </p>
      )}

      {/* Total, scope caveat and source */}
      {!headlineFundingSource && (
        <div className="mt-3 space-y-1 text-xs text-gray-500">
          <p>
            {meta.title} · {meta.scopeLabel}: {formatBudget(signedBudgetTotal)}
            {Math.abs(signedBudgetTotal - meta.total) > 1000 && (
              <> of {formatBudget(meta.total)} in the published total</>
            )}
            {filteredPrevious && " · the change is against the year before"}
          </p>

          {(meta.omitted ?? []).length > 0 &&
            [
              ...(meta.omitted ?? []).reduce((groups, o) => {
                if (o.includedIn)
                  groups.set(o.includedIn, [
                    ...(groups.get(o.includedIn) ?? []),
                    o.label,
                  ]);
                return groups;
              }, new Map<string, string[]>()),
            ].map(([containerId, labels]) => {
              // An entity without its own amount that a published node
              // includes (ECCC and RSCSL in their combined row) is drawn.
              const container = byId[containerId];
              if (!container)
                throw new Error(
                  `Omitted entities are included in ${containerId}, which is not in the data`,
                );
              return (
                <p key={containerId}>
                  The budget prints no separate total for {labels.join(" and ")}
                  . They are drawn together in “{container.label}”.
                </p>
              );
            })}
          {(meta.omitted ?? []).some((o) => !o.includedIn) && (
            <p>
              Not drawn, because the budget prints no total for them:{" "}
              {(meta.omitted ?? [])
                .filter((o) => !o.includedIn)
                .map(
                  (o) =>
                    o.label +
                    (Object.keys(o.values).length
                      ? ` (only ${Object.entries(o.values)
                          .map(
                            ([key, amount]) =>
                              `${FUNDING_SOURCES[key]?.label ?? key} ${formatBudget(amount)}`,
                          )
                          .join(", ")})`
                      : ""),
                )
                .join("; ")}
              .
            </p>
          )}
        </div>
      )}

      {/* Tooltip: a sheet at the foot of a narrow screen, otherwise at the cursor */}
      {tooltip && isMobile && (
        <div className="fixed inset-x-4 bottom-4 z-50 rounded-lg border border-gray-200 bg-white p-4 shadow-2xl">
          <button
            onClick={() => {
              setTooltip(null);
              setHovered(null);
            }}
            className="absolute top-2 right-2 rounded-full px-2 py-1 text-gray-500 hover:bg-gray-100"
            aria-label="Close"
          >
            ✕
          </button>
          <div className="pr-8">
            <FinancialTooltip
              title={
                isAlignedPpb && ppbGrouping === "section"
                  ? tooltip.tile.caption
                  : (tooltip.tile.node.entity?.name ?? tooltip.tile.caption)
              }
              parents={
                tooltip.tile.node.parentId && byId[tooltip.tile.node.parentId]
                  ? [{ label: byId[tooltip.tile.node.parentId].label }]
                  : []
              }
              total={{
                label:
                  metric === "expenditure"
                    ? "Expenditure"
                    : metric === "approved"
                      ? "Approved budget"
                      : "Proposed budget",
                value: formatBudgetNode(tooltip.tile.node),
              }}
              rows={signedFundingValues(tooltip.tile.node)
                .filter(() => !isTrustFund)
                .map(({ key, value: amount }) => ({
                  label: fundingLabel(key),
                  value: formatBudgetFunding(tooltip.tile.node, key),
                  color: FUNDING_SOURCES[key].color,
                  share:
                    amount >= 0 && tooltip.tile.node.amount > 0
                      ? amount / tooltip.tile.node.amount
                      : undefined,
                }))}
              notes={
                <>
                  {!isTrustFund &&
                    hasNegativePart(signedFundingValues(tooltip.tile.node)) && (
                      <p>{NEGATIVE_PARTS_NOTE}</p>
                    )}
                  {formatVariance(tooltip.tile.variance) && (
                    <p>{formatVariance(tooltip.tile.variance)}</p>
                  )}
                  {tooltip.tile.appearsInMultipleLocations && (
                    <p>
                      This entity also appears elsewhere in the budget
                      hierarchy.
                    </p>
                  )}
                  {isPko && tooltip.tile.node.costClass && (
                    <p>
                      {COST_CLASS_LABELS[tooltip.tile.node.costClass] ??
                        tooltip.tile.node.costClass}
                    </p>
                  )}
                </>
              }
              actionHint="Select to explore details"
            />
            <button
              onClick={() => openSidebar(tooltip.tile.node.id)}
              className="mt-3 w-full rounded bg-un-blue px-4 py-2 text-sm font-medium text-white hover:bg-un-blue/90"
            >
              View details
            </button>
          </div>
        </div>
      )}

      {tooltip && !isMobile && (
        <div
          className="pointer-events-none fixed z-50 max-w-xs rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-lg"
          style={{
            left: Math.min(tooltip.x + 12, window.innerWidth - 320),
            top: Math.min(tooltip.y + 12, window.innerHeight - 200),
          }}
        >
          <FinancialTooltip
            title={
              isAlignedPpb && ppbGrouping === "section"
                ? tooltip.tile.caption
                : (tooltip.tile.node.entity?.name ?? tooltip.tile.caption)
            }
            parents={
              tooltip.tile.node.parentId && byId[tooltip.tile.node.parentId]
                ? [{ label: byId[tooltip.tile.node.parentId].label }]
                : []
            }
            total={{
              label:
                metric === "expenditure"
                  ? "Expenditure"
                  : metric === "approved"
                    ? "Approved budget"
                    : "Proposed budget",
              value: formatBudgetNode(tooltip.tile.node),
            }}
            rows={signedFundingValues(tooltip.tile.node)
              .filter(() => !isTrustFund)
              .map(({ key, value: amount }) => ({
                label: fundingLabel(key),
                value: formatBudgetFunding(tooltip.tile.node, key),
                color: FUNDING_SOURCES[key].color,
                share:
                  amount >= 0 && tooltip.tile.node.amount > 0
                    ? amount / tooltip.tile.node.amount
                    : undefined,
              }))}
            notes={
              <>
                {!isTrustFund &&
                  hasNegativePart(signedFundingValues(tooltip.tile.node)) && (
                    <p>{NEGATIVE_PARTS_NOTE}</p>
                  )}
                {formatVariance(tooltip.tile.variance) && (
                  <p>{formatVariance(tooltip.tile.variance)}</p>
                )}
                {tooltip.tile.appearsInMultipleLocations && (
                  <p>
                    This entity also appears elsewhere in the budget hierarchy.
                  </p>
                )}
                {isPko && tooltip.tile.node.costClass && (
                  <p>
                    {COST_CLASS_LABELS[tooltip.tile.node.costClass] ??
                      tooltip.tile.node.costClass}
                  </p>
                )}
              </>
            }
            actionHint="Select to explore details"
          />
        </div>
      )}

      {panel}
    </div>
  );
}
