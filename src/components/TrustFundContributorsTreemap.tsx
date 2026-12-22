"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { budgetRowsAggregate } from "@/lib/sources/budgetSrc";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TrustFundContributorSidebar } from "@/components/TrustFundContributorSidebar";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import { useYearRanges } from "@/lib/useYearRanges";
import { TRUST_FUND_CONTRIBUTOR_GROUP_STYLES as GROUP_STYLES } from "@/lib/trustFundReporting";
import type {
  TrustFundContributor,
  TrustFundContributorsData,
  TrustFundFlow,
} from "@/types";
import { useListOptions } from "@/hooks/useListOptions";
import { searchListItems } from "@/lib/listFilter";
import { memberStateKeywords } from "@/lib/memberStateTerms";
import type { RankedDetailItem } from "@un-eosg/ui/components/ranked-detail-list";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

type ContributorGroup = TrustFundFlow["group"];
type ContributorTile = {
  contributor: TrustFundContributor;
  flow: TrustFundFlow;
};

const currency = sharedFormatBudget;

export function TrustFundContributorsTreemap() {
  const chartSearch = useChartSearch("contributors");
  const listOptions = useListOptions(null, { filter: false });
  const years = useYearRanges().trustFundContributors;
  const year = useGlobalYear();
  const hasYear = years.years.includes(year);
  const [hiddenGroups, setHiddenGroups] = useState<string[]>([]);
  const [data, setData] = useState<TrustFundContributorsData | null>(null);
  const [loadError, setLoadError] = useState<{
    year: number;
    message: string;
  } | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [pending, setPending] = useDeepLink({
    hashPrefix: "trust-fund-contributor",
    onNavigateAway: () => setSelectedName(null),
  });

  useEffect(() => {
    if (!hasYear) return;
    const controller = new AbortController();
    fetch(`${basePath}/data/trust-fund-contributors-${year}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load ${year} data`);
        return response.json() as Promise<TrustFundContributorsData>;
      })
      .then((payload) => {
        if (!controller.signal.aborted) setData(payload);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        setLoadError({
          year,
          message:
            reason instanceof Error ? reason.message : "Failed to load data",
        });
      });
    return () => controller.abort();
  }, [year, hasYear]);

  const current = data;
  const error = loadError?.year === year ? loadError.message : null;
  // The panel follows the global year; it stays open without figures.
  const openName = pending ?? selectedName;
  const panelData = current?.meta.year === year ? current : null;

  const open = useCallback(
    (contributor: TrustFundContributor) => {
      setPending(null);
      setSelectedName(contributor.name);
      replaceToSidebar("trust-fund-contributor", contributor.name);
    },
    [setPending],
  );
  const tiles = useMemo(
    () =>
      (current?.contributors ?? []).flatMap((contributor) =>
        (contributor.flows ?? []).map((flow) => ({ contributor, flow })),
      ),
    [current],
  );
  const rows = useMemo(() => {
    const result = (Object.keys(GROUP_STYLES) as ContributorGroup[]).map(
      (key) => {
        const members = tiles
          .filter((tile) => tile.flow.group === key && tile.flow.amount_usd > 0)
          .sort(
            (a, b) =>
              b.flow.amount_usd - a.flow.amount_usd ||
              a.contributor.name.localeCompare(b.contributor.name),
          );
        return {
          key,
          label: GROUP_STYLES[key].label,
          color: GROUP_STYLES[key].color,
          data: key,
          subgroups: members.map(({ contributor, flow }) => ({
            key: `${key}:${contributor.name}`,
            label: contributor.name,
            labelVisibility: "tooltip-only" as const,
            data: contributor.name,
            leaves: [
              {
                // One contributor can have tiles in several groups; the same
                // leaf key marks all of them as selected.
                key: contributor.name,
                label: contributor.name,
                keywords: memberStateKeywords(contributor.name),
                value: flow.amount_usd,
                color: GROUP_STYLES[key].color,
                textColor: GROUP_STYLES[key].textColor,
                data: { contributor, flow },
                onActivate: () => open(contributor),
              },
            ],
          })),
        } satisfies GroupedTreemapRow<
          ContributorGroup,
          string,
          ContributorTile,
          never
        >;
      },
    );
    return result
      .filter((row) => row.subgroups.length > 0)
      .sort(
        (a, b) =>
          b.subgroups.reduce((sum, group) => sum + group.leaves[0].value, 0) -
          a.subgroups.reduce((sum, group) => sum + group.leaves[0].value, 0),
      );
  }, [open, tiles]);
  const signedTiles = tiles.filter(
    ({ flow }) => !hiddenGroups.includes(flow.group),
  );
  // The chart draws positive flows only. Negative flows are rows of the
  // List view, in the group of their flow, and open the same panel.
  const negativeListItems: RankedDetailItem[] = signedTiles
    .filter(({ flow }) => flow.amount_usd < 0)
    .map(({ contributor, flow }) => ({
      id: `negative:${flow.group}:${contributor.name}`,
      selected: contributor.name === openName,
      label: contributor.name,
      amount: flow.amount_usd,
      value: currency(flow.amount_usd),
      color: GROUP_STYLES[flow.group].color,
      group: {
        key: flow.group,
        label: GROUP_STYLES[flow.group].label,
        color: GROUP_STYLES[flow.group].color,
      },
      onOpen: () => open(contributor),
    }));
  const visibleTotal = signedTiles.reduce(
    (sum, { flow }) => sum + flow.amount_usd,
    0,
  );

  const panel = openName && (
    <TrustFundContributorSidebar
      key={openName}
      name={openName}
      data={hasYear ? panelData : null}
      error={error}
      onClose={() => {
        setSelectedName(null);
        setPending(null);
        clearSidebarHash();
      }}
    />
  );

  if (!hasYear)
    return (
      <>
        <YearNotice
          year={year}
          years={years.years}
          what="Trust fund contributor data"
        />
        {panel}
      </>
    );
  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={data?.meta.year !== year}
        requestKey={year}
      />
      {current && (
        <>
          <GroupedTreemap<ContributorGroup, string, ContributorTile, never>
            search={chartSearch}
            yearControl={<ChartYearSelector />}
            narrowView="chart"
            listOptions={listOptions}
            viewControlPlacement="start"
            // Every group is its own band, small groups side by side, so that
            // no "Other (n)" band sits next to the source category "Others".
            // The rows are sorted by value.
            layout={{
              rowOrder: "input",
              orderedBands: true,
              minBandHeight: 28,
              rowGap: 3,
            }}
            additionalListItems={searchListItems(
              negativeListItems,
              chartSearch.value,
            )}
            secondaryControls={
              <div
                className="mt-3 flex flex-wrap gap-2"
                role="group"
                aria-label="Contributor groups"
              >
                {(Object.keys(GROUP_STYLES) as ContributorGroup[])
                  .filter(
                    (key) =>
                      (key !== "unitemized" && key !== "category_unknown") ||
                      tiles.some(({ flow }) => flow.group === key),
                  )
                  .map((key) => (
                    <LegendLabel
                      key={key}
                      label={GROUP_STYLES[key].label}
                      color={GROUP_STYLES[key].color}
                      selected={!hiddenGroups.includes(key)}
                      onToggle={() =>
                        setHiddenGroups((current) =>
                          current.includes(key)
                            ? current.filter((item) => item !== key)
                            : [...current, key],
                        )
                      }
                    />
                  ))}
              </div>
            }
            rows={rows
              .filter((row) => !hiddenGroups.includes(row.key))
              .map((row) => ({
                ...row,
                value: signedTiles
                  .filter((item) => item.flow.group === row.key)
                  .reduce((sum, item) => sum + item.flow.amount_usd, 0),
              }))}
            summaries={[
              {
                key: "visible-total",
                label: hiddenGroups.length ? "Matching total" : "Total",
                value: signedTiles.length ? (
                  <Tooltip
                    interactive
                    width={380}
                    content={
                      <div className="space-y-2 text-start font-normal">
                        <p>
                          Calculated sum of the signed contributor rows matching
                          the selected categories. The source pages show the
                          component amounts.
                        </p>
                        <SourceReferenceLinks
                          references={signedTiles.flatMap(
                            ({ flow }) => flow.supportingSources ?? [],
                          )}
                        />
                      </div>
                    }
                  >
                    <SrcAggregate
                      partsId={partsId(
                        "contributor-rows",
                        "trust-funds",
                        data.meta.year,
                        hiddenGroups.join("+"),
                      )}
                      from={`trust-fund-contributors-${data.meta.year}.json · contributors[].flows[].amount_usd (sum)`}
                      build={() =>
                        budgetRowsAggregate(
                          `Trust fund contributions ${data.meta.year}, as shown`,
                          visibleTotal,
                          signedTiles.map(({ contributor, flow }) => ({
                            label: `${contributor.name} · ${flow.label}`,
                            amount: flow.amount_usd,
                            references: flow.supportingSources ?? [],
                          })),
                          !hiddenGroups.length
                            ? {
                                value: data.meta.contributor_total_usd,
                                from: `trust-fund-contributors-${data.meta.year}.json · meta.contributor_total_usd`,
                              }
                            : undefined,
                        )
                      }
                    >
                      <span tabIndex={0} className="cursor-help">
                        {currency(visibleTotal)}
                      </span>
                    </SrcAggregate>
                  </Tooltip>
                ) : (
                  "Not available"
                ),
              },
            ]}
            totalLabel="Total"
            showLeafValues
            plotClassName={BIG_CHART_HEIGHT_CLASS}
            rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
            selectedId={openName}
            formatValue={(value) => currency(value)}
            formatAccessibleValue={(value) => currency(value)}
            emptyContent={
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                No positive contributors match the selected groups.
              </div>
            }
          />
        </>
      )}

      {!current && !error && (
        <div className="flex h-[650px] items-center justify-center bg-gray-100 text-sm text-gray-500">
          Loading trust-fund contributions…
        </div>
      )}
      {error && (
        <div className="flex h-80 items-center justify-center bg-gray-100 text-sm text-red-700">
          {error}
        </div>
      )}
      {panel}
    </div>
  );
}
