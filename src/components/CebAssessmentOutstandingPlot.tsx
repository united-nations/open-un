"use client";
import { formatBudgetTick } from "@un-eosg/ui/format-budget";

import {
  CartesianGrid,
  ComposedChart,
  Line,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ResponsiveContainer } from "@/components/charts/ResponsiveContainer";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import {
  outstandingDate,
  outstandingHistory,
  outstandingTrend,
} from "@/lib/cebAssessmentOutstanding";
import { formatBudget } from "@/lib/contributors";
import { OUTSTANDING_TOTAL_COLOR } from "@/lib/regularBudgetOutstanding";
import {
  TREND_CHART_HEIGHT,
  TREND_CHART_MARGIN,
} from "@/components/charts/trendLayout";
import { hasLineGaps } from "@/components/charts/trendCoverage";
import { TrendGapNote } from "@/components/charts/TrendGapNote";

export function CebAssessmentOutstandingPlot({
  history,
  entity,
  height = TREND_CHART_HEIGHT,
}: {
  history: ReturnType<typeof outstandingHistory>;
  entity: string;
  height?: number;
}) {
  const { points, multiple } = outstandingTrend(history);
  const years = history.map(({ data }) => data.year);
  const label = `${entity}: CEB-reported outstanding balances by reporting year`;
  return (
    <div>
      <ResponsiveContainer width="100%" height={height} label={label}>
        <ComposedChart data={points} margin={TREND_CHART_MARGIN}>
          <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
          <XAxis
            type="number"
            dataKey="year"
            ticks={years}
            domain={[years[0], years[years.length - 1]]}
            tick={{ fontSize: 11 }}
            tickFormatter={String}
          />
          <YAxis
            type="number"
            dataKey="amount"
            tickFormatter={formatBudgetTick}
            tick={{ fontSize: 11 }}
            width={58}
          />
          <Tooltip
            shared={false}
            content={({ active, payload }) => {
              const entry: (typeof points)[number] | undefined =
                payload?.[0]?.payload;
              if (!active || !entry?.record) return null;
              const { record, data } = entry;
              return (
                <div className="max-w-sm rounded-md border border-gray-200 bg-white p-3 shadow-lg">
                  <FinancialTooltip
                    title={`${record.label} · ${data.year}`}
                    rows={[
                      {
                        label: "Reported outstanding",
                        value:
                          record.outstanding === null
                            ? "Unavailable"
                            : formatBudget(record.outstanding),
                        color: OUTSTANDING_TOTAL_COLOR,
                      },
                      { label: "As at", value: outstandingDate(record) },
                    ]}
                  />
                </div>
              );
            }}
          />
          {!multiple && (
            <Line
              dataKey="trend"
              stroke={OUTSTANDING_TOTAL_COLOR}
              dot={false}
              activeDot={false}
              connectNulls={false}
              tooltipType="none"
              isAnimationActive={false}
            />
          )}
          <Scatter
            name="Reported outstanding"
            data={points.filter(({ amount }) => amount !== null)}
            fill={OUTSTANDING_TOTAL_COLOR}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <TrendGapNote show={!multiple && hasLineGaps(points, ["trend"])} />
      <div className="sr-only focus-within:not-sr-only focus-within:mt-3 focus-within:max-w-full focus-within:overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption>{label}, nominal US dollars</caption>
          <thead>
            <tr>
              <th>Reporting year</th>
              {multiple && <th>Balance</th>}
              <th>Reported outstanding</th>
              <th>As at</th>
            </tr>
          </thead>
          <tbody>
            {points.map(({ year, record }, index) => (
              <tr key={record?.key ?? `${year}:${index}`}>
                <th scope="row">{year}</th>
                {multiple && <td>{record?.label ?? "Not reported"}</td>}
                <td>
                  {record?.outstanding == null
                    ? record
                      ? "Unavailable"
                      : "Not reported"
                    : formatBudget(record.outstanding)}
                </td>
                <td>{record ? outstandingDate(record) : "Not reported"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
