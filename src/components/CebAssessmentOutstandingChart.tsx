"use client";
import { ChartHeading } from "@/components/ContentHeading";

import { useCallback, useState } from "react";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { formatPercent } from "@un-eosg/ui/format-budget";
import { YearNotice } from "@/components/YearNotice";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { CebAssessmentOutstandingNotes } from "@/components/CebAssessmentOutstandingNotes";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { navigateToSidebar, usePanelHashValue } from "@/hooks/useDeepLink";
import { useYearResource } from "@/hooks/useYearResource";
import {
  loadCebAssessmentOutstanding,
  outstandingDate,
  outstandingRows,
  annualAssessmentReferences,
  outstandingAssessmentPercent,
} from "@/lib/cebAssessmentOutstanding";
import { loadCebAssessments } from "@/lib/cebAssessments";
import { formatBudget } from "@/lib/contributors";
import { OUTSTANDING_TOTAL_COLOR } from "@/lib/regularBudgetOutstanding";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";

function mostCommon(values: readonly string[]): string | null {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: string | null = null;
  for (const [value, count] of counts)
    if (best === null || count > (counts.get(best) ?? 0)) best = value;
  return best;
}

export function CebAssessmentOutstandingChart() {
  const { years } = useYearRanges().cebAssessmentOutstanding;
  const year = useGlobalYear();
  const hasYearData = years.includes(year);
  const openPanel = usePanelHashValue("entity");
  const [showAll, setShowAll] = useState(false);
  const [shownYear, setShownYear] = useState(year);
  if (shownYear !== year) {
    // A new year starts with the short list.
    setShownYear(year);
    setShowAll(false);
  }
  const load = useCallback(async () => {
    const [outstanding, assessments] = await Promise.all([
      loadCebAssessmentOutstanding(year),
      loadCebAssessments(year).catch(() => null),
    ]);
    return {
      outstanding,
      annual: assessments
        ? annualAssessmentReferences(assessments)
        : new Map<string, { amount: number | null; complete: boolean }>(),
    };
  }, [year]);
  const {
    value: loaded,
    loading,
    error,
  } = useYearResource(String(year), null, !hasYearData, load, null);
  const data = loaded?.outstanding;
  const rows = data
    ? outstandingRows(data).sort((a, b) =>
        a.outstanding === null
          ? b.outstanding === null
            ? a.label.localeCompare(b.label)
            : 1
          : b.outstanding === null
            ? -1
            : b.outstanding - a.outstanding,
      )
    : [];
  const min = Math.min(0, ...rows.map(({ outstanding }) => outstanding ?? 0));
  const max = Math.max(0, ...rows.map(({ outstanding }) => outstanding ?? 0));
  const span = max - min || 1;
  const zero = (-min / span) * 100;
  const visible = showAll ? rows : rows.slice(0, 10);
  // The date of most balances goes under the list; rows with another date
  // show their own.
  const commonDate = mostCommon(rows.map(outstandingDate));
  return (
    <section
      aria-labelledby="ceb-outstanding-title"
      className="min-w-0 space-y-3"
      aria-busy={loading}
    >
      <ChartHeading as="h3" id="ceb-outstanding-title">
        Reported outstanding assessments
      </ChartHeading>
      <ChartYearSelector />
      {!hasYearData && (
        <YearNotice
          year={year}
          years={years}
          what="Outstanding assessment data"
        />
      )}
      {loading && (
        <p role="status" className="text-sm text-gray-600">
          Loading outstanding assessments…
        </p>
      )}
      {error && (
        <p role="status" className="text-sm text-gray-600">
          Outstanding assessments could not be loaded.
        </p>
      )}
      {data && (
        <>
          <ol
            className="space-y-2"
            aria-label={`Reported outstanding balances in ${year}`}
          >
            <li
              aria-hidden="true"
              className="grid grid-cols-[minmax(0,1fr)_4.5rem_4rem] items-end gap-2 text-right text-[11px] leading-tight text-gray-600 max-[359px]:grid-cols-[minmax(0,1fr)_3.5rem_3.25rem] max-[359px]:text-[10px] sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_4.5rem_4rem]"
            >
              <span className="sm:col-span-2" />
              <span>Outstanding</span>
              <span>% of annual assessment</span>
            </li>
            {visible.map((record) => {
              const position = (((record.outstanding ?? 0) - min) / span) * 100;
              const value =
                record.outstanding === null
                  ? "Unavailable"
                  : formatBudget(record.outstanding);
              const annual = loaded?.annual.get(record.entity);
              const relative = outstandingAssessmentPercent(
                record.outstanding,
                annual,
              );
              const percent =
                relative === null ? "Unavailable" : formatPercent(relative);
              return (
                <li key={record.key}>
                  <Tooltip
                    width={320}
                    content={
                      <FinancialTooltip
                        title={record.label}
                        rows={[
                          {
                            label: "Reported outstanding",
                            value,
                            color: OUTSTANDING_TOTAL_COLOR,
                          },
                          { label: "As at", value: outstandingDate(record) },
                          {
                            label: `Annual assessments (${year})`,
                            value:
                              annual?.amount !== null &&
                              annual?.amount !== undefined
                                ? formatBudget(annual.amount) +
                                  (annual.complete ? "" : " (incomplete)")
                                : "Unavailable",
                          },
                          {
                            label: "Balance / annual assessments",
                            value: percent,
                          },
                        ]}
                      />
                    }
                  >
                    <button
                      type="button"
                      onClick={() =>
                        navigateToSidebar(
                          "entity",
                          `${record.entity}@outstanding`,
                        )
                      }
                      aria-current={
                        openPanel === `${record.entity}@outstanding`
                          ? "true"
                          : undefined
                      }
                      data-list-row=""
                      className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_4.5rem_4rem] items-center gap-2 rounded-sm text-left hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-un-blue max-[359px]:grid-cols-[minmax(0,1fr)_3.5rem_3.25rem] sm:min-h-0 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_4.5rem_4rem]"
                      aria-label={`${record.label}: ${value}. ${percent} of annual assessments. ${outstandingDate(record)}. Open organization details`}
                    >
                      <span className="min-w-0 text-sm font-medium break-words hyphens-auto max-[359px]:text-[13px] sm:text-xs">
                        <span className="block sm:truncate">
                          {record.label}
                        </span>
                        {commonDate &&
                          outstandingDate(record) !== commonDate && (
                            <span className="block font-normal text-gray-600">
                              at {outstandingDate(record)}
                            </span>
                          )}
                      </span>
                      <span
                        className="relative hidden h-2 sm:block"
                        aria-hidden="true"
                      >
                        {min < 0 && (
                          <span
                            className="absolute inset-y-0 w-px bg-gray-300"
                            style={{ left: `${zero}%` }}
                          />
                        )}
                        {record.outstanding !== null && (
                          <span
                            className="absolute inset-y-0 rounded-sm"
                            style={{
                              left: `${Math.min(zero, position)}%`,
                              width: `${Math.abs(position - zero)}%`,
                              minWidth:
                                record.outstanding === 0 ? 1 : undefined,
                              backgroundColor: OUTSTANDING_TOTAL_COLOR,
                            }}
                          />
                        )}
                      </span>
                      <span className="text-right text-xs text-gray-600 tabular-nums">
                        {value}
                      </span>
                      <span className="text-right text-xs text-gray-600 tabular-nums">
                        {relative === null ? (
                          <>
                            <span aria-hidden="true">—</span>
                            <span className="sr-only">
                              Annual assessment comparison unavailable
                            </span>
                          </>
                        ) : (
                          percent
                        )}
                      </span>
                    </button>
                  </Tooltip>
                </li>
              );
            })}
          </ol>
          {!showAll && rows.length > visible.length && (
            <button
              type="button"
              className="text-xs text-gray-600 underline"
              onClick={() => setShowAll(true)}
            >
              Show all {rows.length} reported balances
            </button>
          )}
          {commonDate && (
            <p className="text-xs text-gray-600" data-outstanding-date>
              Balances at {commonDate}, unless another date is shown.
            </p>
          )}
          <CebAssessmentOutstandingNotes data={data} />
        </>
      )}
    </section>
  );
}
