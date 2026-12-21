"use client";
import { niceLineAxis, yearTicks } from "@/components/charts/niceTicks";
import { formatBudgetTick } from "@un-eosg/ui/format-budget";
import { useState } from "react";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import {
  TREND_CHART_MARGIN,
  trendYAxisProps,
} from "@/components/charts/trendLayout";
import { FinancialChartTooltip } from "./FinancialChartTooltip";
import { formatBudget } from "@un-eosg/ui/format-budget";
import { isolatedDot } from "./isolatedDot";
import { SingleYearFigure } from "./SingleYearFigure";
import { hasLineGaps, isReported, yearsWithData } from "./trendCoverage";
import { TrendGapNote } from "./TrendGapNote";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts";
import { ResponsiveContainer } from "@/components/charts/ResponsiveContainer";

export interface EntityTrendDataPoint {
  year: string;
  revenue: number | null;
  expenses: number | null;
}

interface EntityTrendChartProps {
  data: EntityTrendDataPoint[];
  height?: number;
  compact?: boolean;
}

const SERIES = [
  { key: "revenue", label: "Revenue", color: "#009edb" },
  { key: "expenses", label: "Expenditure", color: "#4a7c7e" },
] as const;

export function EntityTrendChart({
  data,
  height = 180,
  compact = true,
}: EntityTrendChartProps) {
  const [visible, setVisible] = useState({ revenue: true, expenses: true });

  if (data.length === 0) return null;

  // Filter to only show years with data
  const validData = data.filter(
    (d) => d.revenue !== null || d.expenses !== null,
  );
  if (validData.length === 0) return null;
  const shown = SERIES.filter(({ key }) => visible[key]);
  const reportedYears = yearsWithData(
    validData,
    shown.map(({ key }) => key),
  );
  const singleYear = reportedYears.length === 1 ? reportedYears[0] : null;
  const singleRow = validData.find((row) => row.year === singleYear);

  return (
    <div className="w-full" data-money-chart>
      <div
        className="mb-2 flex flex-wrap gap-2"
        role="group"
        aria-label="Revenue and expenditure"
      >
        {SERIES.map(({ key, label, color }) => (
          <LegendLabel
            key={key}
            label={label}
            color={color}
            selected={visible[key]}
            onToggle={() =>
              setVisible((previous) => ({ ...previous, [key]: !previous[key] }))
            }
          />
        ))}
      </div>
      {singleYear && singleRow ? (
        <SingleYearFigure
          year={singleYear}
          items={shown.flatMap(({ key, label, color }) => {
            const value = singleRow[key];
            return isReported(value) ? [{ key, label, color, value }] : [];
          })}
          formatValue={formatBudget}
        />
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={validData} margin={TREND_CHART_MARGIN}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis
                dataKey="year"
                interval="preserveEnd"
                ticks={yearTicks(validData.map((row) => row.year))}
                tick={{ fontSize: compact ? 10 : 12 }}
                tickLine={false}
                axisLine={{ stroke: "#e5e7eb" }}
              />
              <YAxis
                {...trendYAxisProps(compact ? 9 : 11)}
                {...niceLineAxis(validData, ["revenue", "expenses"])}
                tickFormatter={formatBudgetTick}
              />
              <RechartsTooltip
                content={(props) => <FinancialChartTooltip {...props} />}
              />
              <Line
                type="monotone"
                hide={!visible.revenue}
                dataKey="revenue"
                name="Revenue"
                stroke="#009edb"
                strokeWidth={2}
                dot={isolatedDot(validData, "revenue", "#009edb")}
                activeDot={{ r: 3, strokeWidth: 0 }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                hide={!visible.expenses}
                dataKey="expenses"
                name="Expenditure"
                stroke="#4a7c7e"
                strokeWidth={2}
                dot={isolatedDot(validData, "expenses", "#4a7c7e")}
                activeDot={{ r: 3, strokeWidth: 0 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <TrendGapNote
        show={
          !singleYear &&
          hasLineGaps(
            validData,
            shown.map(({ key }) => key),
          )
        }
      />
    </div>
  );
}
