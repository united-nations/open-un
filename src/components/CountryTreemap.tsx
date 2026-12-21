"use client";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
  type GroupedTreemapSearch,
} from "@un-eosg/ui/components/grouped-treemap";
import { formatBudget } from "@/lib/entities";
import { usePanelHashValue } from "@/hooks/useDeepLink";
import {
  geographicStyle,
  geographicSubregion,
  tooltipNotes,
} from "@/lib/geographicExpenses";
import { getRegionStyle } from "@/lib/regionGroupings";
import { memberStateKeywords } from "@/lib/memberStateTerms";

interface CountryExpense {
  level?: import("@/lib/geographicExpenses").GeographicLevel;
  notes?: string[];
  iso3: string;
  name: string;
  region: string;
  lat: number;
  long: number;
  total: number;
  entities: Record<string, number>;
}

/**
 * The treemap view of the Locations chart. The chart that holds it draws the
 * header and the List view; `search` is its find field, one field for the
 * map, this chart and the list.
 */
interface CountryTreemapProps {
  data: CountryExpense[];
  search: GroupedTreemapSearch;
  onCountryClick: (country: CountryExpense) => void;
}

const formatAccessibleBudget = sharedFormatBudget;

export function CountryFinancialTooltip({
  country,
  colorBy = "level",
}: {
  colorBy?: "level" | "region";
  country: {
    name: string;
    iso3?: string;
    region?: string;
    total: number;
    level?: import("@/lib/geographicExpenses").GeographicLevel;
    notes?: string[];
  };
}) {
  const region = getRegionStyle(country.region || "Unknown");
  return (
    <FinancialTooltip
      title={country.name}
      parents={[
        {
          label:
            country.level && colorBy === "level"
              ? geographicStyle(country.level).label
              : region.label,
          color:
            country.level && colorBy === "level"
              ? geographicStyle(country.level).color
              : region.color,
        },
      ]}
      context={
        colorBy === "region" && country.iso3 && country.region
          ? geographicSubregion({
              ...country,
              iso3: country.iso3,
              region: country.region,
            })
          : undefined
      }
      notes={tooltipNotes(country.notes).join(" ") || undefined}
      total={{
        label: "Expenditure",
        value: formatAccessibleBudget(country.total),
      }}
      actionHint="Select to explore details"
    />
  );
}

export function CountryTreemap({
  data,
  search,
  onCountryClick,
}: CountryTreemapProps) {
  const positiveCountries = data.filter(
    (country) => Number.isFinite(country.total) && country.total > 0,
  );
  const regionGroups = positiveCountries.reduce<
    Record<string, CountryExpense[]>
  >((groups, country) => {
    const region = country.region || "Unknown";
    (groups[region] ??= []).push(country);
    return groups;
  }, {});
  const rows = Object.entries(regionGroups)
    .sort(([regionA], [regionB]) => {
      const orderDifference =
        getRegionStyle(regionA).order - getRegionStyle(regionB).order;
      return orderDifference || regionA.localeCompare(regionB);
    })
    .map(([region, countries]) => {
      const style = getRegionStyle(region);
      const subregions = new Map<string, CountryExpense[]>();
      for (const country of countries) {
        const subgroup = geographicSubregion(country) ?? "";
        const members = subregions.get(subgroup) ?? [];
        members.push(country);
        subregions.set(subgroup, members);
      }
      const leaves = (members: CountryExpense[]) =>
        members
          .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
          .map((country) => ({
            key: country.iso3,
            label: country.name,
            keywords: [country.iso3, ...memberStateKeywords(country.name)],
            value: country.total,
            color: style.color,
            data: country,
            onActivate: () => onCountryClick(country),
          }));
      return {
        key: region,
        label: style.label,
        color: style.color,
        data: region,
        leaves: leaves(subregions.get("") ?? []),
        subgroups: [...subregions]
          .filter(([name]) => name !== "")
          .sort(
            ([a, membersA], [b, membersB]) =>
              membersB.reduce((sum, item) => sum + item.total, 0) -
                membersA.reduce((sum, item) => sum + item.total, 0) ||
              a.localeCompare(b),
          )
          .map(([name, members]) => ({
            key: name,
            label: name,
            data: name,
            labelVisibility: "tooltip-only" as const,
            leaves: leaves(members),
          })),
      } satisfies GroupedTreemapRow<string, string, CountryExpense, never>;
    });
  // The panel lives in CountryMap; the URL says which country is open.
  const selectedIso3 = usePanelHashValue("country");

  return (
    <>
      <GroupedTreemap<string, string, CountryExpense, never>
        search={search}
        narrowView="chart"
        rows={rows.map((row) => ({
          ...row,
          value: data
            .filter((item) => (item.region || "Unknown") === row.key)
            .reduce((sum, item) => sum + item.total, 0),
        }))}
        hideHeader
        hideList
        totalLabel="Total"
        layout={{
          rowOrder: "value-desc",
          consolidateSmallRows: true,
        }}
        plotClassName={BIG_CHART_HEIGHT_CLASS}
        formatValue={formatBudget}
        showLeafValues
        rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
        selectedId={selectedIso3}
        formatAccessibleValue={formatAccessibleBudget}
        emptyContent={
          <div className="flex h-full items-center justify-center text-sm text-gray-500">
            No countries match the selected filters.
          </div>
        }
      />
    </>
  );
}
