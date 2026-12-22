"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { useChartSearch } from "@/hooks/useChartSearch";

import { useCallback, useState } from "react";
import { GroupedTreemap } from "@un-eosg/ui/components/grouped-treemap";
import { CebPeacekeepingTimingNote } from "@/components/CebPeacekeepingTimingNote";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { formatPercent } from "@un-eosg/ui/format-budget";
import { YearNotice } from "@/components/YearNotice";
import { BIG_CHART_HEIGHT_CLASS } from "@/components/charts/treemapSizing";
import { navigateToSidebar, usePanelHashValue } from "@/hooks/useDeepLink";
import { useYearResource } from "@/hooks/useYearResource";
import {
  ASSESSMENT_ORGANIZATIONS_WITHOUT_ROWS,
  ASSESSMENT_EXCLUDED_ORGANIZATIONS,
  assessmentOrganizationGroups,
  assessmentTotals,
  assessmentMeasures,
  CEB_ASSESSMENT_COLORS,
  CEB_ASSESSMENTS_HASH,
  formatAssessmentAmount,
  loadCebAssessments,
} from "@/lib/cebAssessments";
import { formatBudget } from "@/lib/contributors";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { useListOptions } from "@/hooks/useListOptions";
import { useViewParam } from "@/hooks/useViewParam";
import { ASSESSMENT_GROUP } from "@/lib/viewParams";
import { searchListItems } from "@/lib/listFilter";
import { memberStateKeywords } from "@/lib/memberStateTerms";

const colors = CEB_ASSESSMENT_COLORS;

export function CebAssessmentsTreemap() {
  const listOptions = useListOptions(null, { filter: false });
  const { years } = useYearRanges().cebAssessments;
  const year = useGlobalYear();
  const hasYearData = years.includes(year);
  const [view, setView] = useViewParam(ASSESSMENT_GROUP);
  const chartSearch = useChartSearch(
    view === "organizations" ? "organizations" : "contributors",
  );
  const [showCurrent, setShowCurrent] = useState(true);
  const [showPrior, setShowPrior] = useState(true);
  const measures = assessmentMeasures(year);
  const load = useCallback(() => loadCebAssessments(year), [year]);
  const {
    value: data,
    loading,
    error,
  } = useYearResource(String(year), null, !hasYearData, load, null);
  const sourceContributors = data?.contributors ?? [];
  const organizationView = view === "organizations";
  const groups = organizationView
    ? assessmentOrganizationGroups(sourceContributors)
    : sourceContributors.map((contributor) => ({
        id: contributor.id,
        name: contributor.name,
        contributors: [contributor],
      }));
  const matches = groups.map((group) => ({
    ...group,
    ...assessmentTotals(group.contributors),
  }));
  const contributors = matches.flatMap((group) => group.contributors);
  // Organizations without rows in the source this year, and the excluded
  // ones, which are shown as unavailable too.
  const unavailable = [
    ...(ASSESSMENT_ORGANIZATIONS_WITHOUT_ROWS[year] ?? []),
    ...ASSESSMENT_EXCLUDED_ORGANIZATIONS,
  ].sort();
  const totals = assessmentTotals(contributors);
  const unknown = totals.unknownCurrent;
  const open = (id: string) =>
    navigateToSidebar(organizationView ? "entity" : CEB_ASSESSMENTS_HASH, id);
  // The panels live in CebAssessmentSidebars; the URL says which is open.
  const link = usePanelHashValue(
    organizationView ? "entity" : CEB_ASSESSMENTS_HASH,
  );
  // An organization link can end in `@outstanding` (a section marker).
  const selectedId = link?.split("@")[0] || null;
  if (!hasYearData)
    return <YearNotice year={year} years={years} what="Assessment data" />;
  const hasArea = (group: (typeof matches)[number]) =>
    (group.assessed.value ?? 0) > 0 ||
    (showPrior && (group.prior.value ?? 0) > 0);
  const leaves = matches.filter(hasArea).map((contributor) => {
    const assessed = Math.max(0, contributor.assessed.value ?? 0);
    const priorFill = showPrior ? Math.max(0, contributor.prior.value ?? 0) : 0;
    const unknownFill = Math.min(contributor.unknownCurrent, assessed);
    const fill = showCurrent
      ? Math.min(contributor.paidWithinAssessment, assessed - unknownFill)
      : 0;
    const layoutValue = Math.max(assessed, fill + unknownFill + priorFill);
    const darkFillBehindLabel = fill > 0;
    const currentAmount = formatAssessmentAmount(contributor.current);
    const priorAmount = formatAssessmentAmount(contributor.prior);
    const assessedAmount = formatAssessmentAmount(contributor.assessed);
    const paid = contributor.current.value;
    const showRate =
      showCurrent &&
      assessed > 0 &&
      !contributor.assessed.partial &&
      !contributor.current.partial &&
      paid !== null &&
      paid >= 0;
    const valueLabel = showRate
      ? `${formatPercent((paid / assessed) * 100)} of ${assessedAmount} paid in ${year} towards ${year}`
      : contributor.assessed.value === null
        ? "Assessment unknown"
        : `${assessedAmount} assessed`;
    return {
      key: contributor.id,
      label: contributor.name,
      keywords: memberStateKeywords(contributor.name),
      value: assessed,
      layoutValue,
      color: "#fff",
      borderColor: colors.assessed,
      borderWidth: 2,
      borderFraction:
        layoutValue > assessed ? assessed / layoutValue : undefined,
      paleFill: fill < layoutValue,
      // White text gets a halo: it sits on paid-fill segments of several
      // colours, and it can cross into the unpaid white area. The treemap
      // drops the halo on a dimmed tile, whose text is dark.
      labelHalo: darkFillBehindLabel,
      textColor: darkFillBehindLabel ? "#fff" : "var(--color-gray-900)",
      valueLabel,
      listValueLabel: assessedAmount,
      // Short: the row already shows the assessed amount, and the totals
      // above name the payment year.
      listNote: [
        showRate
          ? `${formatPercent((paid / assessed) * 100)} paid towards ${year}`
          : contributor.assessed.value === null
            ? "Assessment unknown"
            : undefined,
        ...(showCurrent && !showRate
          ? [`${currentAmount} paid towards ${year}`]
          : []),
        ...(showPrior ? [`${priorAmount} towards earlier years`] : []),
      ]
        .filter(Boolean)
        .join(" · "),
      accessibleDescription: [
        showCurrent && fill === 0
          ? `${measures.current.label}: ${currentAmount}.`
          : "",
        showPrior && priorFill === 0
          ? `${measures.prior.label}: ${priorAmount}.`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
      data: contributor,
      segments: [
        {
          key: "current",
          label: measures.current.label,
          color: colors.current,
          value: fill,
          valueLabel: currentAmount,
        },
        {
          key: "unknownCurrent",
          label: "Payment status unknown",
          color: colors.unknown,
          value: unknownFill,
        },
        {
          key: "prior",
          label: measures.prior.label,
          color: colors.prior,
          value: priorFill,
          valueLabel: priorAmount,
        },
      ],
      onActivate: () => open(contributor.id),
    };
  });
  return (
    <div aria-busy={loading}>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <SegmentedControl
          label="Group assessments by"
          options={[
            { value: "contributors", label: "By contributor" },
            { value: "organizations", label: "By organization" },
          ]}
          value={view}
          onValueChange={(value) =>
            setView(
              value === "organizations" ? "organizations" : "contributors",
            )
          }
        />
      </div>
      <GroupedTreemap
        search={chartSearch}
        yearControl={<ChartYearSelector />}
        // Filter and colour key: directly above the chart, below search.
        secondaryControls={
          <div
            role="group"
            aria-label="Assessment measures"
            className="mt-3 flex flex-wrap gap-2"
          >
            <LegendLabel
              {...measures.assessed}
              label={`${measures.assessed.label} in ${year}`}
              color={colors.assessed}
              marker={
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 border-2"
                  style={{ borderColor: colors.assessed }}
                />
              }
            />
            <LegendLabel
              {...measures.current}
              color={colors.current}
              selected={showCurrent}
              onToggle={() => setShowCurrent((current) => !current)}
            />
            {unknown > 0 && (
              <LegendLabel
                label="Payment status unknown"
                color={colors.unknown}
              />
            )}
            <LegendLabel
              {...measures.prior}
              color={colors.prior}
              selected={showPrior}
              onToggle={() => setShowPrior((current) => !current)}
            />
          </div>
        }
        narrowView="chart"
        listOptions={listOptions}
        viewControlPlacement="start"
        rows={[{ key: "assessments", label: "Assessments", leaves }]}
        additionalListItems={searchListItems(
          matches
            .filter((group) => !hasArea(group))
            .map((group) => ({
              id: group.id,
              selected: group.id === selectedId,
              label: group.name,
              amount: group.assessed.value ?? 0,
              value: formatAssessmentAmount(group.assessed),
              description: [
                ...(showCurrent
                  ? [
                      `${measures.current.label}: ${formatAssessmentAmount(group.current)}`,
                    ]
                  : []),
                ...(showPrior
                  ? [
                      `${measures.prior.label}: ${formatAssessmentAmount(group.prior)}`,
                    ]
                  : []),
              ].join(". "),
              onOpen: () => open(group.id),
            })),
          chartSearch.value,
        )}
        layout={{ leafGap: 1.5 }}
        showRowLabels={false}
        selectedId={selectedId}
        // Payments fill each tile from the bottom; the fractional assessment
        // outline and the enlarged copy of a small tile follow.
        segmentOrigin="bottom"
        plotClassName={BIG_CHART_HEIGHT_CLASS}
        totalLabel={measures.assessed.label}
        summaries={[
          {
            key: "assessed",
            label: "Assessments payable",
            value: formatAssessmentAmount(totals.assessed),
          },
          {
            key: "current",
            label: `Paid towards ${year}`,
            value: formatAssessmentAmount(totals.current),
          },
          ...(unknown > 0
            ? [
                {
                  key: "unknown",
                  label: "Payment status unknown",
                  value: formatBudget(unknown),
                },
              ]
            : []),
          {
            key: "prior",
            label: "Paid towards earlier years",
            value: formatAssessmentAmount(totals.prior),
          },
        ]}
        showLeafValues
        formatValue={formatBudget}
        footer={
          data ? (
            <div className="space-y-2">
              {unavailable.length > 0 && (
                <p className="text-sm text-gray-600">
                  No data is available for {year} on: {unavailable.join(", ")}.
                </p>
              )}
              <CebPeacekeepingTimingNote className="text-sm" />
            </div>
          ) : undefined
        }
        emptyContent={
          <div className="flex h-full items-center justify-center text-sm text-gray-500">
            {loading
              ? "Loading assessments…"
              : error
                ? "Assessments could not be loaded."
                : showPrior
                  ? "No positive assessments or earlier-year payments are reported."
                  : "No positive assessments are reported."}
          </div>
        }
      />
    </div>
  );
}
