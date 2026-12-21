"use client";
import { ChartYearSelector } from "@/components/ChartYearSelector";
import { formatPercent } from "@un-eosg/ui/format-budget";
import { ChartHeading } from "@/components/ContentHeading";

import { useCallback, useState, useSyncExternalStore } from "react";
import { navigateToSidebar } from "@/hooks/useDeepLink";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { FunctionInfo } from "@/components/FunctionDefinitionsHint";
import { YearNotice } from "@/components/YearNotice";
import { useYearResource } from "@/hooks/useYearResource";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { loadYearData } from "@/lib/data";
import { formatBudget } from "@/lib/entities";
import {
  FUNCTION_GEOGRAPHY_LEVELS,
  functionGeographyColumns,
  type FunctionGeographyData,
} from "@/lib/functionGeography";

/** Tailwind `lg`: below it the section is hidden (see below). */
const WIDE_QUERY = "(min-width: 1024px)";
function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
/** True on screens where the chart is shown; false on the server. */
function useWideScreen() {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );
}

const percent = (share: number | null) =>
  share === null ? "Unavailable" : formatPercent(share * 100);

export function FunctionGeographyChart() {
  const years = useYearRanges().functionGeography;
  const year = useGlobalYear();
  const hasYearData = years.years.includes(year);
  // The hidden section does not load its data.
  const wide = useWideScreen();
  const [retry, setRetry] = useState(0);
  const load = useCallback(
    () => loadYearData<FunctionGeographyData>("function-geography", year),
    [year],
  );
  const {
    value: data,
    loading,
    error,
  } = useYearResource<FunctionGeographyData | null>(
    `${year}-${retry}`,
    null,
    !hasYearData || !wide,
    load,
    null,
  );
  const columns = data ? functionGeographyColumns(data) : [];
  // The chart needs the full width of a large screen. On smaller screens
  // the section is not shown at all, instead of a reduced version.
  return (
    <section
      id="function-geography"
      className="mt-12 hidden scroll-mt-40 space-y-3 lg:block"
    >
      <ChartHeading>Expenditure by function and geographic level</ChartHeading>
      <p className="max-w-3xl text-sm text-gray-600">
        Column widths show each function’s share of reported expenditure. Within
        each column, the stacked areas show where that expenditure is reported.
      </p>

      {!hasYearData ? (
        <YearNotice
          year={year}
          years={years.years}
          what="Function and geographic expenditure data"
        />
      ) : (
        <ChartFrame
          header={
            <ChartHeader
              yearControl={<ChartYearSelector />}
              summaries={[
                {
                  key: "total",
                  label: "Total expenditure",
                  value: data
                    ? formatBudget(data.total)
                    : error
                      ? "Unavailable"
                      : "Loading…",
                },
              ]}
            />
          }
        >
          <div
            className="mb-4 flex flex-wrap gap-x-5 gap-y-1"
            aria-label="Geographic levels"
          >
            {FUNCTION_GEOGRAPHY_LEVELS.map((level) => (
              <LegendLabel
                key={level.key}
                label={level.label}
                color={level.color}
                variant="inline"
              />
            ))}
          </div>
          {loading ? (
            <div
              role="status"
              className="flex min-h-96 items-center justify-center text-sm text-gray-600"
            >
              Loading function and geographic expenditure…
            </div>
          ) : error ? (
            <div role="alert" className="py-12 text-sm">
              The chart could not be loaded.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => setRetry((value) => value + 1)}
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto pb-2">
                <div
                  className="flex min-w-[720px] gap-2"
                  role="group"
                  aria-label={`Expenditure by function and geographic level in ${year}`}
                >
                  {columns
                    .filter((column) => column.area > 0)
                    .map((column) => (
                      <div
                        key={column.key}
                        className="min-w-0"
                        style={{ flexGrow: column.area, flexBasis: 0 }}
                        data-function={column.key}
                      >
                        <div className="h-28 border-l border-gray-200 pl-2">
                          <h3 className="text-sm leading-5 font-semibold">
                            {column.key === "unreported" ? (
                              column.label
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateToSidebar("function", column.key)
                                  }
                                  className="text-left hover:text-un-blue hover:underline"
                                >
                                  {column.label}
                                </button>
                                <FunctionInfo functionKey={column.key} />
                              </>
                            )}
                          </h3>
                          <p className="mt-1 text-sm tabular-nums">
                            {percent(column.share)} of total
                          </p>
                          <p className="text-xs text-gray-600 tabular-nums">
                            {formatBudget(column.total)}
                          </p>
                        </div>
                        <div className="relative h-80">
                          {column.cells
                            .filter((cell) => cell.height > 0)
                            .map((cell) => (
                              <Tooltip
                                key={cell.level}
                                interactive
                                touch="toggles"
                                width={320}
                                content={
                                  <>
                                    <FinancialTooltip
                                      title={cell.label}
                                      parents={[{ label: column.label }]}
                                      total={{
                                        label: "Expenditure",
                                        value: formatBudget(cell.amount),
                                      }}
                                      rows={[
                                        {
                                          label: "Share of function",
                                          value: percent(cell.share),
                                        },
                                        {
                                          label:
                                            "Share of all geographic expenditure",
                                          value: percent(
                                            data && data.total > 0
                                              ? cell.amount / data.total
                                              : null,
                                          ),
                                        },
                                        ...(cell.negativeAdjustments < 0
                                          ? [
                                              {
                                                label:
                                                  "Negative source amounts included",
                                                value: formatBudget(
                                                  cell.negativeAdjustments,
                                                ),
                                              },
                                            ]
                                          : []),
                                      ]}
                                    />
                                  </>
                                }
                              >
                                <button
                                  type="button"
                                  data-level={cell.level}
                                  data-amount={cell.amount}
                                  data-share={cell.share}
                                  aria-label={`${column.label}, ${cell.label}: ${formatBudget(cell.amount)}, ${percent(cell.share)} of function expenditure`}
                                  className="absolute left-0 w-full overflow-hidden text-white shadow-[inset_0_0_0_1px_white] hover:brightness-110 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
                                  style={{
                                    top: `${cell.top * 100}%`,
                                    height: `${cell.height * 100}%`,
                                    backgroundColor: cell.color,
                                    color: cell.textColor,
                                  }}
                                >
                                  {cell.height >= 0.09 &&
                                    column.width >= 0.08 && (
                                      <span className="text-sm font-semibold tabular-nums">
                                        {percent(cell.share)}
                                      </span>
                                    )}
                                </button>
                              </Tooltip>
                            ))}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </>
          )}
        </ChartFrame>
      )}
    </section>
  );
}
