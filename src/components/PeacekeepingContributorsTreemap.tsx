"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { budgetRowsAggregate } from "@/lib/sources/budgetSrc";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { BIG_CHART_HEIGHT_CLASS } from "@/components/charts/treemapSizing";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PeacekeepingContributorSidebar } from "@/components/PeacekeepingContributorSidebar";
import { YearNotice } from "@/components/YearNotice";
import {
  peacekeepingCalendarYear,
  peacekeepingKey,
  useGlobalYear,
} from "@/lib/globalYear";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import { useYearRanges } from "@/lib/useYearRanges";
import type {
  PeacekeepingContributor,
  PeacekeepingContributorsData,
} from "@/types";

import { peacekeepingContributorSources } from "@/lib/peacekeepingSources";
import { PEACEKEEPING_ASSESSMENT_COLOR } from "@/lib/peacekeepingBudget";
import { useListOptions } from "@/hooks/useListOptions";
import { searchListItems } from "@/lib/listFilter";
import { memberStateKeywords } from "@/lib/memberStateTerms";
import type { RankedDetailItem } from "@un-eosg/ui/components/ranked-detail-list";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const currency = sharedFormatBudget;

export function PeacekeepingContributorsTreemap() {
  const chartSearch = useChartSearch("Member States");
  const listOptions = useListOptions(null, { filter: false });
  const years = useYearRanges().peacekeepingContributors;
  // The global calendar year selects the cycle that ends in it.
  const calendarYear = useGlobalYear();
  const year = peacekeepingKey(calendarYear);
  const hasYear = years.years.includes(year);
  const [data, setData] = useState<PeacekeepingContributorsData | null>(null);
  const [loadError, setLoadError] = useState<{
    year: number;
    message: string;
  } | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [pending, setPending] = useDeepLink({
    hashPrefix: "peacekeeping-contributor",
    onNavigateAway: () => setSelectedName(null),
  });

  useEffect(() => {
    if (!hasYear) return;
    const controller = new AbortController();
    fetch(`${basePath}/data/peacekeeping-contributors-${year}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load peacekeeping data for ${year}`);
        }
        return response.json() as Promise<PeacekeepingContributorsData>;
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
  // The panel follows the global cycle; it stays open without figures.
  const openName = pending ?? selectedName;
  const panelData = current?.meta.cycle_year === year ? current : null;

  const open = useCallback(
    (contributor: PeacekeepingContributor) => {
      setPending(null);
      setSelectedName(contributor.name);
      replaceToSidebar("peacekeeping-contributor", contributor.name);
    },
    [setPending],
  );
  const positiveContributors = useMemo(
    () =>
      current?.contributors.filter(
        (contributor) => contributor.net_assessment > 0,
      ) ?? [],
    [current],
  );
  const rows = useMemo(
    () => [
      {
        key: "member-states",
        label: "Member States",
        color: PEACEKEEPING_ASSESSMENT_COLOR,
        data: "member-states" as const,
        subgroups: positiveContributors
          .slice()
          .sort(
            (a, b) =>
              b.net_assessment - a.net_assessment ||
              a.name.localeCompare(b.name),
          )
          .map((contributor) => ({
            key: contributor.name,
            label: contributor.name,
            labelVisibility: "tooltip-only" as const,
            leaves: [
              {
                key: contributor.name,
                label: contributor.name,
                keywords: memberStateKeywords(contributor.name),
                value: contributor.net_assessment,
                color: PEACEKEEPING_ASSESSMENT_COLOR,
                textColor: "var(--color-un-white)",
                data: contributor,
                onActivate: () => open(contributor),
              },
            ],
          })),
      } satisfies GroupedTreemapRow<
        "member-states",
        never,
        PeacekeepingContributor,
        never
      >,
    ],
    [open, positiveContributors],
  );
  const signedContributors = current?.contributors ?? [];
  // The chart draws positive net assessments only. A Member State with a
  // negative net assessment (credits above its assessment) is a row of the
  // List view and opens the same panel; the total includes it.
  const negativeListItems: RankedDetailItem[] = signedContributors
    .filter((contributor) => contributor.net_assessment < 0)
    .map((contributor) => ({
      id: `negative:${contributor.name}`,
      selected: contributor.name === openName,
      label: contributor.name,
      amount: contributor.net_assessment,
      value: currency(contributor.net_assessment),
      color: PEACEKEEPING_ASSESSMENT_COLOR,
      group: {
        key: "member-states",
        label: "Member States",
        color: PEACEKEEPING_ASSESSMENT_COLOR,
      },
      onOpen: () => open(contributor),
    }));
  // Printed section totals can include an amount that has no Member State
  // row in the source. It counts only in the total of all Member States.
  const unitemized = current?.meta.verification.unitemized_in_source ?? [];
  const visibleTotal =
    signedContributors.reduce(
      (sum, contributor) => sum + contributor.net_assessment,
      0,
    ) + unitemized.reduce((sum, item) => sum + item.net, 0);

  const panel = openName && (
    <PeacekeepingContributorSidebar
      key={openName}
      name={openName}
      calendarYear={calendarYear}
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
          year={calendarYear}
          years={years.years.map(peacekeepingCalendarYear)}
          kind="peacekeeping"
          what="Peacekeeping assessment data"
        />
        {panel}
      </>
    );
  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={data?.meta.cycle_year !== year}
        requestKey={year}
      />
      {current && (
        <>
          <GroupedTreemap<
            "member-states",
            never,
            PeacekeepingContributor,
            never
          >
            search={chartSearch}
            yearControl={<ChartYearSelector />}
            narrowView="chart"
            listOptions={listOptions}
            viewControlPlacement="start"
            controls={undefined}
            showRowLabels={false}
            selectedId={openName}
            additionalListItems={searchListItems(
              negativeListItems,
              chartSearch.value,
            )}
            rows={rows.map((row) => ({ ...row, value: visibleTotal }))}
            summaries={[
              {
                key: "visible-total",
                label: "Total net assessments",
                value: (
                  <Tooltip
                    interactive
                    width={380}
                    content={
                      <div className="space-y-2 text-start font-normal">
                        <p>
                          Calculated sum of signed net assessments in this view.
                          Assessment sections are added and credits subtracted;
                          source pages show the component amounts. Open a
                          contributor for its specific rows.
                        </p>
                        <SourceReferenceLinks
                          references={signedContributors.flatMap(
                            (contributor) =>
                              peacekeepingContributorSources(
                                contributor.missions,
                                current.meta,
                                contributor.name,
                              ),
                          )}
                        />
                      </div>
                    }
                  >
                    <SrcAggregate
                      partsId={partsId(
                        "contributor-rows",
                        "peacekeeping",
                        current.meta.cycle_year,
                      )}
                      from={`peacekeeping-contributors-${current.meta.cycle_year}.json · contributors[].net_assessment (sum)`}
                      build={() =>
                        budgetRowsAggregate(
                          `Peacekeeping net assessments ${current.meta.fiscal_year}, as shown`,
                          visibleTotal,
                          [
                            ...signedContributors.map((contributor) => ({
                              label: contributor.name,
                              amount: contributor.net_assessment,
                              references: peacekeepingContributorSources(
                                contributor.missions,
                                current.meta,
                                contributor.name,
                              ),
                            })),
                            ...unitemized.map((item) => ({
                              label: `Not itemized in the source (${item.symbol}, section ${item.section})`,
                              amount: item.net,
                              references: [],
                            })),
                          ],
                          {
                            value: current.meta.total_net_assessment,
                            from: `peacekeeping-contributors-${current.meta.cycle_year}.json · meta.total_net_assessment`,
                          },
                        )
                      }
                    >
                      <span tabIndex={0}>{currency(visibleTotal)}</span>
                    </SrcAggregate>
                  </Tooltip>
                ),
              },
            ]}
            totalLabel="Total net assessments"
            showLeafValues
            plotClassName={BIG_CHART_HEIGHT_CLASS}
            formatValue={(value) => currency(value)}
            formatAccessibleValue={(value) => currency(value)}
            emptyContent={
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                No Member State has a positive net assessment.
              </div>
            }
          />
        </>
      )}

      {!current && !error && (
        <div className="flex h-[650px] items-center justify-center bg-gray-100 text-sm text-gray-500">
          Loading peacekeeping assessments…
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
