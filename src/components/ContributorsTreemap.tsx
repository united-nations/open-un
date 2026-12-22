"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";
import { CONTROL_ROW_CLASS } from "@/lib/controlRow";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebAggregate, cebFrom } from "@/lib/sources/cebSrc";
import { revenueCoverage } from "@/lib/revenueCoverage";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { CEB_ASSESSMENTS_HASH } from "@/lib/cebAssessments";
import { ColorKeyDisclosure } from "@/components/ColorKeyDisclosure";
import { KEY_ACTIVE_GROUP_COLOR, keyLabelColor } from "@/lib/colorKey";
import {
  OrganizationHierarchySelect,
  organizationHierarchyGroups,
} from "@/components/OrganizationHierarchySelect";
import { useYearResource } from "@/hooks/useYearResource";
import { loadStaticData, loadYearData } from "@/lib/data";
import type { Entity } from "@/types";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PanelNotFound } from "@/components/PanelNotFound";
import { panelHashValue } from "@/lib/panelHistory";
import { ContributorSidebar } from "@/components/ContributorSidebar";
import { YearNotice } from "@/components/YearNotice";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import {
  contributorCategoryViews,
  availableContributionTypes,
  CONTRIBUTION_TYPES,
  type Contributor,
  type ContributorData,
  formatBudget,
  getContributionTypeOrder,
  getDisplayName,
  getTotalContributions,
  isGovernmentBand,
  isGovernmentDonor,
  isUnattributed,
} from "@/lib/contributors";
import {
  describeSignedBreakdown,
  FINANCING_INSTRUMENT_TOOLTIPS,
  getFinancingInstrumentLabel,
  getFinancingInstrumentColor,
} from "@/lib/financingInstruments";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { useListOptions } from "@/hooks/useListOptions";
import { searchListItems } from "@/lib/listFilter";
import { memberStateKeywords } from "@/lib/memberStateTerms";
import type { RankedDetailItem } from "@un-eosg/ui/components/ranked-detail-list";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const emptyMetadata: Entity[] = [];
const loadMetadata = () => loadStaticData<Entity[]>("entities.json");

type ContributorRow = "government" | "non-government" | "unattributed";

/** Financing instruments with a light fill: dark labels on them. */
const LIGHT_FINANCING_INSTRUMENTS = ["Other"];

const ROWS: Record<
  ContributorRow,
  { label: string; color: string; textColor: string }
> = {
  government: {
    label: "Government",
    color: "var(--color-un-blue)",
    textColor: "#ffffff",
  },
  "non-government": {
    label: "Non-Government",
    color: "var(--color-smoky)",
    textColor: "#ffffff",
  },
  unattributed: {
    label: "Unattributed",
    color: "var(--color-dusty-gray)",
    textColor: "#ffffff",
  },
};

function getContributionBreakdown(
  contributions: Record<string, Record<string, number>>,
): Record<string, number> {
  const breakdown: Record<string, number> = {};
  Object.values(contributions).forEach((entityContributions) => {
    Object.entries(entityContributions).forEach(([type, amount]) => {
      breakdown[type] = (breakdown[type] ?? 0) + amount;
    });
  });
  return breakdown;
}

export function ContributorsTreemap() {
  const chartSearch = useChartSearch("contributors");
  const listOptions = useListOptions(null, { filter: false });
  const yearRanges = useYearRanges();
  const years = yearRanges.donors.years;
  const [contributors, setContributors] = useState<Contributor[]>([]);
  const [selectedContributor, setSelectedContributor] =
    useState<Contributor | null>(null);
  const [loading, setLoading] = useState(true);
  const [organization, setOrganization] = useState("all");
  // While the financing key is open (or previewed), tiles are colored by
  // financing instrument instead of by contributor group.
  const [byFunding, setByFunding] = useState(false);
  const { value: metadata, loading: loadingMetadata } = useYearResource(
    "contributor-organization-metadata",
    emptyMetadata,
    false,
    loadMetadata,
    emptyMetadata,
  );
  const [selectedFunding, setSelectedFunding] = useState<string[]>(() =>
    CONTRIBUTION_TYPES.map(({ type }) => type),
  );
  const selectedYear = useGlobalYear();
  const hasYearData = years.includes(selectedYear);
  const [loadedYear, setLoadedYear] = useState<number | null>(null);
  const [pendingDeepLink, setPendingDeepLink] = useDeepLink({
    hashPrefix: "donor",
    onNavigateAway: () => {
      setSelectedContributor(null);
      setNotFound(null);
    },
  });
  /** A link to a contributor that is not in the data. */
  const [notFound, setNotFound] = useState<string | null>(null);
  const [assessmentLink, setAssessmentLink] = useDeepLink({
    hashPrefix: CEB_ASSESSMENTS_HASH,
  });
  const assessmentId = assessmentLink ?? undefined;

  // A contributor without data for the page year still opens (its panel
  // shows a year notice), as on the other System pages: its identity comes
  // from the latest year. A name in neither year is not in the data.
  const openFromLatest = useCallback(
    (name: string) => {
      loadYearData<Record<string, ContributorData>>(
        "donors",
        Math.max(...years),
      ).then((data) => {
        // The reader may have opened another panel meanwhile.
        if (panelHashValue(window.location.hash, "donor") !== name) return;
        const info = Object.hasOwn(data, name) ? data[name] : undefined;
        if (!info) setSelectedContributor(null);
        else
          setSelectedContributor({
            ...info,
            name,
            category:
              info.category ||
              (isGovernmentDonor(info.status)
                ? "Government"
                : "Non-Government"),
          });
        setNotFound(info ? null : name);
      });
    },
    [years],
  );

  useEffect(() => {
    if (hasYearData || !pendingDeepLink) return;
    setPendingDeepLink(null);
    openFromLatest(pendingDeepLink);
  }, [hasYearData, pendingDeepLink, setPendingDeepLink, openFromLatest]);

  useEffect(() => {
    if (!loading && pendingDeepLink && contributors.length > 0) {
      if (loadedYear !== selectedYear) return;
      const contributor = contributors.find(
        (candidate) => candidate.name === pendingDeepLink,
      );
      setPendingDeepLink(null);
      if (contributor) {
        setNotFound(null);
        setSelectedContributor(contributor);
      } else openFromLatest(pendingDeepLink);
    }
  }, [
    openFromLatest,
    contributors,
    loading,
    pendingDeepLink,
    setPendingDeepLink,
    selectedYear,
    loadedYear,
  ]);

  useEffect(() => {
    if (!hasYearData) {
      setContributors([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetch(`${basePath}/data/donors-${selectedYear}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok)
          throw new Error(`Failed to load ${selectedYear} data`);
        return response.json() as Promise<Record<string, ContributorData>>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setContributors(
          Object.entries(data).map(([name, info]) => ({
            ...info,
            name,
            status: info.status,
            category:
              info.category ||
              (isGovernmentDonor(info.status)
                ? "Government"
                : "Non-Government"),
            contributions: info.contributions,
            is_other: info.is_other,
          })),
        );
        setLoadedYear(selectedYear);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        console.error("Failed to load donors data:", reason);
        setContributors([]);
        setLoading(false);
      });
    return () => controller.abort();
  }, [hasYearData, selectedYear]);

  const open = useCallback(
    (contributor: Contributor) => {
      setAssessmentLink(null);
      setNotFound(null);
      setSelectedContributor(
        contributors.find((item) => item.name === contributor.name) ??
          contributor,
      );
      replaceToSidebar("donor", contributor.name);
    },
    [contributors, setAssessmentLink],
  );

  const organizationGroups = useMemo(
    () =>
      organizationHierarchyGroups(
        contributors.flatMap((contributor) =>
          Object.keys(contributor.contributions),
        ),
        metadata,
      ),
    [contributors, metadata],
  );
  const organizationGroup = organizationGroups.find(
    (group) => group.id === organization,
  );
  const organizationUnavailable =
    organization !== "all" &&
    !organizationGroup &&
    !organizationGroups.some((group) => group.children.includes(organization));

  const signedContributors = useMemo(
    () =>
      contributors.flatMap(contributorCategoryViews).map((contributor) => ({
        ...contributor,
        contributions: Object.fromEntries(
          Object.entries(contributor.contributions)
            .filter(
              ([entity]) =>
                organization === "all" ||
                entity === organization ||
                organizationGroup?.children.includes(entity),
            )
            .map(([entity, amounts]) => [
              entity,
              Object.fromEntries(
                Object.entries(amounts).filter(([type]) =>
                  selectedFunding.includes(type),
                ),
              ),
            ]),
        ),
      })),
    [contributors, selectedFunding, organization, organizationGroup],
  );

  const positiveContributors = useMemo(
    () =>
      signedContributors.filter(
        (item) => getTotalContributions(item.contributions) > 0,
      ),
    [signedContributors],
  );
  const availableFunding = availableContributionTypes(contributors);

  const toLeaf = useCallback(
    (contributor: Contributor) => {
      const breakdown = getContributionBreakdown(contributor.contributions);
      const breakdownEntries = Object.entries(breakdown)
        .filter(([, value]) => value !== 0)
        .sort(
          ([left], [right]) =>
            getContributionTypeOrder(left) - getContributionTypeOrder(right),
        );
      const row = isUnattributed(contributor)
        ? ROWS.unattributed
        : isGovernmentBand(contributor)
          ? ROWS.government
          : ROWS["non-government"];
      const hasNegativeAdjustment = breakdownEntries.some(
        ([, value]) => value < 0,
      );
      // Tiles draw only the positive instruments, scaled to fill the tile.
      const positiveEntries = breakdownEntries.filter(([, value]) => value > 0);
      const netTotal = getTotalContributions(contributor.contributions);
      return {
        key: `${contributor.name}:${contributor.category}`,
        label: getDisplayName(contributor.name),
        fullLabel: contributor.name,
        keywords: memberStateKeywords(contributor.name),
        value: netTotal,
        color: byFunding ? KEY_ACTIVE_GROUP_COLOR : row.color,
        textColor:
          byFunding && !isUnattributed(contributor)
            ? keyLabelColor(
                // The label sits on the last drawn segment, the first
                // financing instrument in order.
                positiveEntries[0]?.[0],
                LIGHT_FINANCING_INSTRUMENTS,
              )
            : row.textColor,
        accessibleDescription: hasNegativeAdjustment
          ? describeSignedBreakdown(breakdownEntries, netTotal)
          : undefined,
        data: contributor,
        // Every non-zero instrument, signed, so that the tooltip's parts add
        // up to its net total; the tile draws the positive ones only.
        segments: !isUnattributed(contributor)
          ? [...breakdownEntries].reverse().map(([type, value]) => ({
              key: type,
              label: getFinancingInstrumentLabel(type),
              value,
              // By default the tile keeps its group hue; the split shows
              // only while the financing key is active.
              color: byFunding ? getFinancingInstrumentColor(type) : row.color,
              data: type,
            }))
          : undefined,
        onActivate: () => open(contributor),
      };
    },
    [open, byFunding],
  );

  const rows = useMemo(() => {
    const government = positiveContributors
      .filter(
        (contributor) =>
          isGovernmentBand(contributor) && !isUnattributed(contributor),
      )
      .sort(
        (left, right) =>
          getTotalContributions(right.contributions) -
            getTotalContributions(left.contributions) ||
          left.name.localeCompare(right.name),
      );
    const nonGovernment = positiveContributors.filter(
      (contributor) =>
        !isGovernmentBand(contributor) && !isUnattributed(contributor),
    );
    const unattributed = positiveContributors
      .filter(isUnattributed)
      .sort(
        (left, right) =>
          getTotalContributions(right.contributions) -
            getTotalContributions(left.contributions) ||
          left.name.localeCompare(right.name),
      );

    const groupedCategories = nonGovernment.reduce<
      Record<string, Contributor[]>
    >((result, contributor) => {
      const category = contributor.category || "Other";
      (result[category] ??= []).push(contributor);
      return result;
    }, {});
    const categories = Object.entries(groupedCategories)
      .map(([category, members]) => ({
        key: category,
        label: category,
        data: category,
        labelVisibility: "tooltip-only" as const,
        leaves: members
          .sort(
            (left, right) =>
              getTotalContributions(right.contributions) -
                getTotalContributions(left.contributions) ||
              left.name.localeCompare(right.name),
          )
          .map(toLeaf),
      }))
      .sort(
        (left, right) =>
          right.leaves.reduce((sum, leaf) => sum + leaf.value, 0) -
            left.leaves.reduce((sum, leaf) => sum + leaf.value, 0) ||
          left.label.localeCompare(right.label),
      );

    return [
      {
        key: "government",
        label: ROWS.government.label,
        color: byFunding ? KEY_ACTIVE_GROUP_COLOR : ROWS.government.color,
        data: "government" as const,
        subgroups: government.map((contributor) => ({
          key: contributor.name,
          label: getDisplayName(contributor.name),
          data: contributor.name,
          labelVisibility: "tooltip-only" as const,
          leaves: [toLeaf(contributor)],
        })),
      },
      {
        key: "non-government",
        label: ROWS["non-government"].label,
        color: byFunding
          ? KEY_ACTIVE_GROUP_COLOR
          : ROWS["non-government"].color,
        data: "non-government" as const,
        subgroups: categories,
      },
      {
        key: "unattributed",
        label: ROWS.unattributed.label,
        color: byFunding ? KEY_ACTIVE_GROUP_COLOR : ROWS.unattributed.color,
        data: "unattributed" as const,
        leaves: unattributed.map(toLeaf),
      },
    ].filter(
      (row) => (row.leaves?.length ?? row.subgroups?.length ?? 0) > 0,
    ) satisfies GroupedTreemapRow<
      ContributorRow,
      string,
      Contributor,
      string
    >[];
  }, [positiveContributors, toLeaf, byFunding]);

  // The chart draws positive totals only. Contributors with a negative net
  // total are rows of the List view, in the group and category of their
  // tile, and open the same panel.
  const negativeListItems = useMemo<RankedDetailItem[]>(
    () =>
      signedContributors.flatMap((contributor) => {
        const total = getTotalContributions(contributor.contributions);
        if (total >= 0) return [];
        const rowKey: ContributorRow = isUnattributed(contributor)
          ? "unattributed"
          : isGovernmentBand(contributor)
            ? "government"
            : "non-government";
        const row = ROWS[rowKey];
        const color = byFunding ? KEY_ACTIVE_GROUP_COLOR : row.color;
        const category = contributor.category || "Other";
        return [
          {
            id: `negative:${contributor.name}:${contributor.category}`,
            selected:
              !assessmentId &&
              contributor.name === selectedContributor?.name &&
              contributor.category === selectedContributor.category,
            label: getDisplayName(contributor.name),
            keywords: [
              contributor.name,
              ...memberStateKeywords(contributor.name),
            ],
            amount: total,
            value: formatBudget(total),
            color,
            group: { key: rowKey, label: row.label, color },
            subgroup:
              rowKey === "non-government"
                ? { key: category, label: category }
                : undefined,
            onOpen: () => open(contributor),
          },
        ];
      }),
    [signedContributors, byFunding, open, assessmentId, selectedContributor],
  );

  const [keyPanel, setKeyPanel] = useState<HTMLDivElement | null>(null);
  const filtered =
    organization !== "all" ||
    !availableFunding.every(({ type }) => selectedFunding.includes(type));

  return (
    <div className="relative w-full" aria-busy={loading}>
      <DelayedChartLoading pending={loading} requestKey={selectedYear} />
      {!hasYearData && (
        <YearNotice year={selectedYear} years={years} what="Contributor data" />
      )}
      {contributors.length > 0 && (
        <>
          <GroupedTreemap<ContributorRow, string, Contributor, string>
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
            // then the organization filter and the financing key. The open
            // key appears below the row.
            viewControlPlacement="start"
            controlsClassName={CONTROL_ROW_CLASS}
            leadingControls={
              <>
                {!loadingMetadata && (
                  <OrganizationHierarchySelect
                    groups={organizationGroups}
                    selected={organization}
                    onChange={setOrganization}
                    allLabel="All organizations"
                  />
                )}
                <ColorKeyDisclosure
                  title="Financing instruments"
                  label="Color by financing instrument"
                  note="Contributors are colored by financing instrument while this key is open. Close it to color them by contributor group again."
                  onActiveChange={setByFunding}
                  panelTarget={keyPanel}
                  items={availableFunding.map(({ type }) => ({
                    key: type,
                    label: getFinancingInstrumentLabel(type),
                    explanation: FINANCING_INSTRUMENT_TOOLTIPS[type],
                    color: getFinancingInstrumentColor(type),
                    selected: selectedFunding.includes(type),
                    onToggle: () =>
                      setSelectedFunding((current) =>
                        current.includes(type)
                          ? current.filter((item) => item !== type)
                          : [...current, type],
                      ),
                  }))}
                />
              </>
            }
            secondaryControls={<div ref={setKeyPanel} />}
            additionalListItems={searchListItems(
              negativeListItems,
              chartSearch.value,
            )}
            rows={rows.map((row) => ({
              ...row,
              value: signedContributors
                .filter(
                  (item) =>
                    (isUnattributed(item)
                      ? "unattributed"
                      : isGovernmentBand(item)
                        ? "government"
                        : "non-government") === row.key,
                )
                .reduce(
                  (sum, item) =>
                    sum + getTotalContributions(item.contributions),
                  0,
                ),
            }))}
            summaries={[
              {
                key: "net",
                label:
                  revenueCoverage(selectedYear)?.controls === false
                    ? "Partial reported revenue"
                    : filtered
                      ? "Matching revenue"
                      : "Total revenue",
                value: organizationUnavailable ? (
                  "Unavailable"
                ) : (
                  <SrcAggregate
                    partsId={partsId(
                      "ceb-contributors",
                      "treemap",
                      selectedYear,
                      signedContributors.length,
                    )}
                    from={cebFrom(
                      "donors",
                      selectedYear,
                      "[contributor].contributions (sum, filters applied)",
                    )}
                    build={() =>
                      cebAggregate(
                        "donors",
                        selectedYear,
                        `Revenue ${selectedYear} by contributor, as shown`,
                        signedContributors.reduce(
                          (sum, item) =>
                            sum + getTotalContributions(item.contributions),
                          0,
                        ),
                        signedContributors.map((item) => [
                          item.name,
                          getTotalContributions(item.contributions),
                          `[${JSON.stringify(item.name)}].contributions (filtered)`,
                        ]),
                      )
                    }
                  >
                    {formatBudget(
                      signedContributors.reduce(
                        (sum, item) =>
                          sum + getTotalContributions(item.contributions),
                        0,
                      ),
                    )}
                  </SrcAggregate>
                ),
              },
            ]}
            totalLabel="Total revenue"
            plotClassName={BIG_CHART_HEIGHT_CLASS}
            showLeafValues
            rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
            selectedId={
              selectedContributor && !assessmentId
                ? `${selectedContributor.name}:${selectedContributor.category}`
                : null
            }
            formatValue={formatBudget}
            formatAccessibleValue={formatBudget}
            emptyContent={
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                {organizationUnavailable
                  ? `No contribution data is available for this organization selection in ${selectedYear}.`
                  : !availableFunding.some(({ type }) =>
                        selectedFunding.includes(type),
                      )
                    ? "Select a financing instrument to show revenue."
                    : "No contributors match the selected organization and financing instruments."}
              </div>
            }
          />
        </>
      )}

      {loading && contributors.length === 0 && (
        <div
          className={`flex w-full items-center justify-center bg-gray-100 ${BIG_CHART_HEIGHT_CLASS}`}
        >
          <p className="text-sm text-gray-500">Loading contributors…</p>
        </div>
      )}

      {hasYearData && !loading && contributors.length === 0 && (
        <div
          className={`flex w-full items-center justify-center bg-gray-100 ${BIG_CHART_HEIGHT_CLASS}`}
        >
          <p className="text-sm text-gray-500">No revenue data is available.</p>
        </div>
      )}

      {notFound && !assessmentId && (
        <PanelNotFound
          value={notFound}
          what="contributor"
          onClose={() => {
            setNotFound(null);
            clearSidebarHash();
          }}
        />
      )}
      {(selectedContributor || assessmentId) && (
        <ContributorSidebar
          key={assessmentLink ?? selectedContributor?.name}
          contributor={
            assessmentId ? undefined : (selectedContributor ?? undefined)
          }
          assessmentId={assessmentId}
          initialSection={assessmentId ? "assessments" : undefined}
          onClose={() => {
            setSelectedContributor(null);
            setAssessmentLink(null);
            clearSidebarHash();
          }}
        />
      )}
    </div>
  );
}
