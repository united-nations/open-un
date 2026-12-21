"use client";
import { niceLineAxis, yearTicks } from "@/components/charts/niceTicks";
import { formatBudgetTick } from "@un-eosg/ui/format-budget";

import { useCallback } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ResponsiveContainer } from "@/components/charts/ResponsiveContainer";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import {
  TREND_CHART_HEIGHT,
  TREND_CHART_MARGIN,
} from "@/components/charts/trendLayout";
import { hasLineGaps } from "@/components/charts/trendCoverage";
import { TrendGapNote } from "@/components/charts/TrendGapNote";
import { useYearResource } from "@/hooks/useYearResource";
import {
  ASSESSMENT_EXCLUDED_ORGANIZATIONS,
  assessmentMeasures,
  CEB_ASSESSMENT_COLORS,
  formatAssessmentAmount,
  loadCebAssessments,
  MAX_UNKNOWN_PAYMENT_SHARE,
  maxUnknownPaymentShare,
  systemAssessmentTrendPoint,
  type AssessmentAmount,
} from "@/lib/cebAssessments";
import { CEB_ASSESSMENT_TREND_YEARS } from "@/lib/useYearRanges";
import Link from "next/link";

export interface AssessmentTrendPoint {
  year: number;
  assessed: AssessmentAmount;
  current: AssessmentAmount;
  prior: AssessmentAmount;
  unknownCurrent: number;
  notes?: string[];
}

const colors = CEB_ASSESSMENT_COLORS;
const measures = assessmentMeasures();

export function CebAssessmentTrendsChart({
  data,
  height = 225,
  accessibleTableLabel = "Assessments and payments by year",
}: {
  data: AssessmentTrendPoint[];
  height?: number;
  /** Names the chart and caption of its table for screen readers. */
  accessibleTableLabel?: string;
}) {
  // Blank payments are left out (no "unknown" area): they are a small share
  // of each year, which the note under the chart gives.
  const plot = data.map(({ year, assessed, current, prior }) => ({
    year,
    assessed: assessed.value,
    current: current.value,
    prior: prior.value,
  }));
  // Receipts stack with stackOffset="sign": positive and negative parts
  // stack apart, so the axis covers both stacked extents and the assessed line.
  const axis = niceLineAxis(
    plot.map((row) => {
      const parts = [row.current, row.prior].map((value) => value ?? 0);
      return {
        assessed: row.assessed,
        top: parts.reduce((sum, value) => sum + Math.max(0, value), 0),
        bottom: parts.reduce((sum, value) => sum + Math.min(0, value), 0),
      };
    }),
    ["assessed", "top", "bottom"],
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <LegendLabel {...measures.assessed} color={colors.assessed} />
        <LegendLabel {...measures.current} color={colors.current} />
        <LegendLabel {...measures.prior} color={colors.prior} />
      </div>
      <ResponsiveContainer
        width="100%"
        height={height}
        label={accessibleTableLabel}
      >
        <ComposedChart
          data={plot}
          margin={TREND_CHART_MARGIN}
          stackOffset="sign"
        >
          <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
          <XAxis
            dataKey="year"
            interval="preserveEnd"
            ticks={yearTicks(plot.map((row) => row.year))}
            tick={{ fontSize: 11 }}
          />
          <YAxis
            {...axis}
            tickFormatter={formatBudgetTick}
            tick={{ fontSize: 11 }}
            width={58}
          />
          <Tooltip
            content={({ active, label }) => {
              const point = data.find(({ year }) => year === Number(label));
              if (!active || !point) return null;
              const pointMeasures = assessmentMeasures(point.year);
              return (
                <div className="max-w-sm rounded-md border border-gray-200 bg-white px-3 py-2 shadow-lg">
                  <FinancialTooltip
                    title={String(point.year)}
                    rows={[
                      {
                        label: pointMeasures.assessed.label,
                        color: colors.assessed,
                        value: formatAssessmentAmount({
                          ...point.assessed,
                          partial: false,
                        }),
                      },
                      {
                        label: pointMeasures.current.label,
                        color: colors.current,
                        value: formatAssessmentAmount({
                          ...point.current,
                          partial: false,
                        }),
                      },
                      {
                        label: pointMeasures.prior.label,
                        color: colors.prior,
                        value: formatAssessmentAmount({
                          ...point.prior,
                          partial: false,
                        }),
                      },
                    ]}
                  />
                </div>
              );
            }}
          />
          <Area
            dataKey="current"
            name={measures.current.label}
            stackId="receipts"
            stroke={colors.current}
            fill={colors.current}
            fillOpacity={0.5}
            dot={{ r: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Area
            dataKey="prior"
            name={measures.prior.label}
            stackId="receipts"
            stroke={colors.prior}
            fill={colors.prior}
            fillOpacity={0.5}
            dot={{ r: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="assessed"
            name={measures.assessed.label}
            stroke={colors.assessed}
            strokeWidth={2}
            dot={{ r: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <TrendGapNote
        show={hasLineGaps(plot, ["assessed", "current", "prior"])}
      />
      <div className="sr-only focus-within:not-sr-only focus-within:mt-3 focus-within:max-w-full focus-within:overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption>{accessibleTableLabel}, nominal US dollars</caption>
          <thead>
            <tr>
              <th>Year</th>
              <th>{measures.assessed.label}</th>
              <th>{measures.current.label}</th>
              <th>{measures.prior.label}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.year}>
                <th scope="row">{point.year}</th>
                <td>{formatAssessmentAmount(point.assessed)}</td>
                <td>{formatAssessmentAmount(point.current)}</td>
                <td>{formatAssessmentAmount(point.prior)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CebSystemAssessmentTrends() {
  const years = CEB_ASSESSMENT_TREND_YEARS;
  const load = useCallback(async () => {
    const datasets = await Promise.all(years.map(loadCebAssessments));
    return datasets.map(systemAssessmentTrendPoint);
  }, [years]);
  const { value, loading, error } = useYearResource(
    years.join(","),
    null,
    false,
    load,
    null,
  );

  if (loading || error) {
    return (
      <p role="status" className="text-sm text-gray-600">
        {loading
          ? "Loading assessment trends…"
          : "Assessment trends could not be loaded."}
      </p>
    );
  }
  if (!value?.length)
    return (
      <p className="text-sm text-gray-600">No assessment trends available.</p>
    );
  const share = maxUnknownPaymentShare(value);
  if (share > MAX_UNKNOWN_PAYMENT_SHARE)
    throw new Error(
      `CEB assessments: blank payments reach ${(share * 100).toFixed(2)}% of a year's assessments`,
    );
  return (
    <div className="space-y-2">
      <CebAssessmentTrendsChart
        data={value}
        height={TREND_CHART_HEIGHT}
        accessibleTableLabel="Reported assessments and payments by year"
      />
      <p className="text-sm text-gray-600">
        Excludes {ASSESSMENT_EXCLUDED_ORGANIZATIONS.join(", ")}. The
        organizations covered vary slightly between years. Some payment amounts
        are not reported; they concern less than {formatShareCeiling(share)} of
        the assessments in each year.{" "}
        <Link
          href="/about/#ceb-assessments"
          className="underline underline-offset-2"
        >
          About the data
        </Link>
      </p>
    </div>
  );
}

/** Rounds up to one decimal: 0.0056 gives "0.6%". */
function formatShareCeiling(share: number) {
  return `${(Math.ceil(share * 1000) / 10).toFixed(1)}%`;
}
