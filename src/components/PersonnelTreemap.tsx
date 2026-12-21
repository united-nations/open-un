"use client";
import { useChartSearch } from "@/hooks/useChartSearch";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import {
  createUncategorizedEntity,
  entityShortName,
  normalizeEntityForDisplay,
} from "@/lib/entities";
import {
  getSystemGroupingStyle,
  systemGroupingTrailingRank,
} from "@/lib/systemGroupings";
import { formatPeople, type PersonnelData } from "@/lib/personnel";
import { usePanelHashValue } from "@/hooks/useDeepLink";
import type { Entity } from "@/types";
import { useListOptions } from "@/hooks/useListOptions";

type PersonnelTile = {
  key: string;
  label: string;
  org: string;
  entity?: string;
  count: number;
};
export function PersonnelTreemap({
  data,
  metadata,
  onOpen,
  onOpenEntity,
  controls,
}: {
  data: PersonnelData;
  metadata: Entity[];
  onOpen: (org: string) => void;
  onOpenEntity: (entity: string) => void;
  controls?: React.ReactNode;
}) {
  const chartSearch = useChartSearch("organizations");
  // The header search filters the List view; no second filter field.
  const listOptions = useListOptions(null, { filter: false });
  const personnelLink = usePanelHashValue("personnel");
  const organizations = data.organizations;
  const available = organizations.length > 0;
  const entityFor = (code: string) =>
    normalizeEntityForDisplay(
      metadata.find((item) => item.entity === code) ??
        createUncategorizedEntity(code),
    );
  const groups = new Map<string, PersonnelTile[]>();
  const tiles: PersonnelTile[] = [];
  const add = (group: string, tile: PersonnelTile) => {
    groups.set(group, [...(groups.get(group) ?? []), tile]);
    tiles.push(tile);
  };
  for (const item of organizations) {
    const meta = entityFor(item.org);
    if (item.sourceOrg === "UN") {
      for (const child of item.entities) {
        add(meta.system_grouping, {
          key: `UN:${child.entity}`,
          label:
            child.entity === "NA"
              ? "Entity not reported"
              : entityShortName(child.entity),
          org: item.org,
          entity: child.entity,
          count: child.count,
        });
      }
    } else {
      add(meta.system_grouping, {
        key: item.org,
        label: item.org,
        org: item.org,
        count: item.total,
      });
    }
  }
  const rows: GroupedTreemapRow<string, string, PersonnelTile>[] = [
    ...groups.entries(),
  ]
    // Largest group first, with Other and Uncategorized last, as on the
    // Organizations chart (see `layout` below).
    .sort(
      ([a, membersA], [b, membersB]) =>
        systemGroupingTrailingRank(a) - systemGroupingTrailingRank(b) ||
        membersB.reduce((sum, item) => sum + item.count, 0) -
          membersA.reduce((sum, item) => sum + item.count, 0) ||
        getSystemGroupingStyle(a).order - getSystemGroupingStyle(b).order ||
        a.localeCompare(b),
    )
    .map(([group, members]) => {
      const style = getSystemGroupingStyle(group);
      return {
        key: group,
        label: style.label,
        color: style.hexColor,
        data: group,
        subgroups: [
          {
            key: "Organizations",
            label: "Organizations",
            data: "Organizations",
            labelVisibility: "tooltip-only",
            leaves: members
              .slice()
              .sort((a, b) => b.count - a.count)
              .map((item) => ({
                key: item.key,
                label: item.label,
                value: item.count,
                data: item,
                color: style.hexColor,
                paleFill: style.textColor === "text-black",
                textColor:
                  style.textColor === "text-black"
                    ? "var(--color-un-black)"
                    : "var(--color-un-white)",
                onActivate: () =>
                  item.entity !== undefined
                    ? onOpenEntity(item.entity)
                    : onOpen(item.org),
              })),
          },
        ],
      };
    });
  const total = tiles.reduce((sum, item) => sum + item.count, 0);
  const secretariat = organizations.find((item) => item.sourceOrg === "UN");
  // The panel lives in PersonnelDashboard; the URL says which tile is open.
  const [linkKind, linkKey] = personnelLink?.split("|") ?? [];
  const selectedId =
    linkKind === "org"
      ? linkKey
      : linkKind === "entity"
        ? `UN:${linkKey}`
        : null;
  return (
    <section
      aria-label="Staff by organization"
      className="space-y-3"
      id="personnel-organizations"
    >
      <GroupedTreemap<string, string, PersonnelTile>
        search={chartSearch}
        narrowView="chart"
        // Site-wide controls (pilot): Chart / List is a small icon toggle at
        // the very left, then the measures as segmented controls; filters
        // sit one row below.
        listOptions={listOptions}
        viewControlPlacement="start"
        leadingControls={controls}
        rows={rows}
        plotClassName={BIG_CHART_HEIGHT_CLASS}
        // Every group is its own band, small groups side by side, so that
        // no "Other (n)" band sits next to the group "Other". The rows are
        // sorted by value.
        layout={{
          rowOrder: "input",
          orderedBands: true,
          minBandHeight: 28,
          rowGap: 3,
          subgroupGap: 0,
          leafGap: 0,
        }}
        rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
        selectedId={selectedId}
        totalLabel="Staff"
        showLeafValues
        formatValue={formatPeople}
        formatAccessibleValue={(value) => `${formatPeople(value)} staff`}
        summaries={[
          {
            key: "staff",
            label: `Staff at 31 December ${data.year}`,
            value: available ? formatPeople(total) : "Unavailable",
          },
        ]}
        emptyContent={
          <p
            role="status"
            className="flex h-full items-center justify-center text-sm text-gray-600"
          >
            {!available
              ? `Personnel data is unavailable for ${data.year}.`
              : "No staff are recorded for this selection."}
          </p>
        }
      />
      <p className="max-w-3xl text-sm text-gray-600">
        {secretariat && (
          <button
            type="button"
            className="underline underline-offset-2 hover:text-un-blue"
            onClick={() => onOpen(secretariat.org)}
          >
            Explore UN Secretariat details
          </button>
        )}
      </p>
    </section>
  );
}
